// Central Concurseira: pagamento da assinatura no site (Supabase Edge Function + Mercado Pago, Checkout Pro).
// NÃO PUBLIQUE ANTES DE DECIDIR COBRAR. Passo a passo em PUBLICAR.md, seção "Assinatura".
//   POST /pagamento/criar     pessoa com conta   -> { url } da página de pagamento (Pix ou cartão)
//   POST /pagamento/aviso     Mercado Pago       -> confere a assinatura do aviso, consulta o pagamento e libera ou retira os dias
//   POST /pagamento/devolver  pessoa com conta   -> devolve tudo se pagou há até 7 dias
// Segredos (Supabase, Edge Functions, Secrets): MP_TOKEN (Access Token de produção) e MP_SEGREDO (assinatura secreta do webhook).
// O preço mora aqui, no servidor: o app só diz "ano", "tri" ou "mes".

const PRECOS: Record<string, { nome: string; valor: number; dias: number }> = {
  ano: { nome: "Central Concurseira, plano completo por 1 ano", valor: 99.9, dias: 365 },
  tri: { nome: "Central Concurseira, plano completo por 3 meses", valor: 39.9, dias: 91 },
  mes: { nome: "Central Concurseira, plano completo por 1 mês", valor: 19.9, dias: 30 },
};
const SITE = "https://centralconcurseira.com.br";
const MP = "https://api.mercadopago.com";
const env = (k: string) => Deno.env.get(k) ?? "";
const cors = {
  "Access-Control-Allow-Origin": SITE,
  "Access-Control-Allow-Headers": "authorization, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const diz = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...cors, "Content-Type": "application/json" } });

// Quem está pedindo: o próprio Supabase confere o token da pessoa
async function quem(req: Request): Promise<{ id: string; email: string } | null> {
  const t = req.headers.get("authorization") ?? "";
  if (!t.startsWith("Bearer ")) return null;
  const r = await fetch(`${env("SUPABASE_URL")}/auth/v1/user`, { headers: { Authorization: t, apikey: env("SUPABASE_ANON_KEY") } });
  if (!r.ok) return null;
  const u = await r.json();
  return u?.id && u?.email ? { id: u.id, email: u.email } : null;
}

// Funções do banco que só a chave do servidor pode chamar
async function banco(f: string, b: unknown): Promise<any> {
  const k = env("SUPABASE_SERVICE_ROLE_KEY");
  const r = await fetch(`${env("SUPABASE_URL")}/rest/v1/rpc/${f}`, {
    method: "POST",
    headers: { apikey: k, Authorization: `Bearer ${k}`, "Content-Type": "application/json" },
    body: JSON.stringify(b),
  });
  if (!r.ok) throw new Error(`banco ${f} ${r.status}`);
  return r.json();
}

async function mp(path: string, o: { b?: unknown; chave?: string } = {}): Promise<any> {
  const r = await fetch(MP + path, {
    method: o.b === undefined ? "GET" : "POST",
    headers: { Authorization: `Bearer ${env("MP_TOKEN")}`, "Content-Type": "application/json", ...(o.chave ? { "X-Idempotency-Key": o.chave } : {}) },
    body: o.b === undefined ? undefined : JSON.stringify(o.b),
  });
  if (!r.ok) throw new Error(`mercado pago ${r.status}`);
  return r.json();
}

// Aviso falso não passa: o Mercado Pago assina id, request-id e hora com o segredo combinado
export async function avisoValido(req: Request, id: string): Promise<boolean> {
  const h = req.headers.get("x-signature") ?? "", rid = req.headers.get("x-request-id") ?? "", seg = env("MP_SEGREDO");
  const P = Object.fromEntries(h.split(",").map((x) => x.split("=").map((y) => y.trim())).filter((x) => x.length === 2));
  if (!seg || !P.ts || !P.v1 || !id) return false;
  const txt = `id:${id.toLowerCase()};${rid ? `request-id:${rid};` : ""}ts:${P.ts};`, e = new TextEncoder();
  const k = await crypto.subtle.importKey("raw", e.encode(seg), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const m = [...new Uint8Array(await crypto.subtle.sign("HMAC", k, e.encode(txt)))].map((x) => x.toString(16).padStart(2, "0")).join("");
  if (m.length !== P.v1.length) return false;
  let d = 0;
  for (let i = 0; i < m.length; i++) d |= m.charCodeAt(i) ^ P.v1.charCodeAt(i);
  return d === 0;
}

async function criar(req: Request) {
  const u = await quem(req);
  if (!u) return diz({ erro: "entre na sua conta" }, 401);
  const { tipo } = await req.json().catch(() => ({}));
  const p = PRECOS[tipo];
  if (!p) return diz({ erro: "plano inválido" }, 400);
  const j = await mp("/checkout/preferences", {
    chave: crypto.randomUUID(),
    b: {
      items: [{ id: tipo, title: p.nome, description: "Pagamento único, sem renovação automática", category_id: "services", quantity: 1, currency_id: "BRL", unit_price: p.valor }],
      payer: { email: u.email },
      external_reference: `${u.id}|${tipo}`,
      back_urls: { success: `${SITE}/?pago=ok`, pending: `${SITE}/?pago=espera`, failure: `${SITE}/?pago=nao` },
      auto_return: "approved",
      notification_url: `${env("SUPABASE_URL")}/functions/v1/pagamento/aviso?source_news=webhooks`,
      statement_descriptor: "CENTRALCONC",
      payment_methods: { installments: tipo === "mes" ? 1 : 12, excluded_payment_types: [{ id: "ticket" }] },
    },
  });
  return j?.init_point ? diz({ url: j.init_point }) : diz({ erro: "sem página de pagamento" }, 502);
}

async function aviso(req: Request) {
  const q = new URL(req.url).searchParams, b = await req.json().catch(() => ({})), id = String(q.get("data.id") ?? b?.data?.id ?? ""), tipo = String(q.get("type") ?? b?.type ?? "");
  if (tipo !== "payment") return diz({ ok: true });
  if (!(await avisoValido(req, id)) || !/^\d{1,30}$/.test(id)) return diz({ erro: "assinatura" }, 401);
  // o aviso só diz qual pagamento mudou; valor, situação e dono vêm da consulta ao Mercado Pago
  const p = await mp(`/v1/payments/${id}`), [user, plano] = String(p?.external_reference ?? "").split("|"), pr = PRECOS[plano];
  if (!pr || !/^[0-9a-f-]{36}$/.test(user ?? "")) return diz({ ok: true });
  if (p.status === "approved") {
    if (p.currency_id !== "BRL" || +p.transaction_amount + 0.001 < pr.valor) return diz({ ok: true, ignorado: "valor" });
    await banco("registrar_pagamento", { p_loja: "web", p_numero: id, p_user: user, p_tipo: plano, p_dias: pr.dias, p_valor: +p.transaction_amount });
  } else if (["refunded", "charged_back", "cancelled"].includes(p.status)) await banco("registrar_devolucao", { p_loja: "web", p_numero: id });
  return diz({ ok: true });
}

async function devolver(req: Request) {
  const u = await quem(req);
  if (!u) return diz({ erro: "entre na sua conta" }, 401);
  const n = await banco("pagamento_devolvivel", { p_user: u.id });
  if (!n) return diz({ ok: false, erro: "fora do prazo de 7 dias" });
  await mp(`/v1/payments/${n}/refunds`, { b: {}, chave: `devolucao-${n}` });
  await banco("registrar_devolucao", { p_loja: "web", p_numero: String(n) });
  return diz({ ok: true });
}

export async function atende(req: Request): Promise<Response> {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  if (req.method !== "POST") return diz({ erro: "método" }, 405);
  const rota = new URL(req.url).pathname.split("/").pop();
  try {
    if (rota === "criar") return await criar(req);
    if (rota === "aviso") return await aviso(req);
    if (rota === "devolver") return await devolver(req);
    return diz({ erro: "rota" }, 404);
  } catch (e) {
    console.error(String(e)); // sem dado da pessoa: só a etapa e o código
    return diz({ erro: "tente de novo" }, 500); // 500 faz o Mercado Pago reenviar o aviso
  }
}
Deno.serve(atende);
