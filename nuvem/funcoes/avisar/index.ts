// Central Concurseira: envio das notificações do site (Supabase Edge Function, Web Push).
// Quem chama é o próprio banco (nuvem/avisos.sql), com um segredo que só os dois conhecem. Publique com "Verify JWT" desligado.
// Nenhum segredo para configurar: a chave de envio (VAPID) nasce aqui na primeira chamada e fica guardada no banco.
// O que sai: o tipo do aviso e o horário. O texto é montado no aparelho da pessoa.

const URL_ = Deno.env.get("SUPABASE_URL") ?? "";
const CHAVE = "sb_publishable_2tBtGRIJSsfH89KVLJ1DGw_eCt3Dz0x"; // a mesma chave pública de config.js
const CONTATO = "mailto:appcentralconcurseira@gmail.com";
type Alvo = { e: string; p: string; a: string; k: string; q: number };
type Cofre = { pub: string | null; priv: JsonWebKey | null };

const te = new TextEncoder();
const b64 = (b: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(b as ArrayBuffer))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const de64 = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
const junta = (...L: Uint8Array[]) => { const r = new Uint8Array(L.reduce((a, x) => a + x.length, 0)); let i = 0; for (const x of L) { r.set(x, i); i += x.length; } return r; };
const diz = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { "Content-Type": "application/json" } });

async function banco(f: string, b: unknown): Promise<any> {
  const r = await fetch(`${URL_}/rest/v1/rpc/${f}`, { method: "POST", headers: { apikey: CHAVE, "Content-Type": "application/json" }, body: JSON.stringify(b) });
  if (!r.ok) throw new Error(`banco ${f} ${r.status}`);
  return r.json();
}

async function novaChave(s: string): Promise<boolean> {
  const k = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]) as CryptoKeyPair;
  return await banco("aviso_guarda", { p_s: s, p_pub: b64(await crypto.subtle.exportKey("raw", k.publicKey)), p_priv: await crypto.subtle.exportKey("jwk", k.privateKey) });
}

// Assinatura do remetente (RFC 8292), uma por serviço de envio, válida por 12 horas
const JWT = new Map<string, { t: string; ate: number }>();
async function assina(aud: string, c: Cofre): Promise<string> {
  const agora = Math.floor(Date.now() / 1000), j = JWT.get(aud + c.pub);
  if (j && j.ate > agora + 3600) return j.t;
  const ate = agora + 43200, x = b64(te.encode(JSON.stringify({ typ: "JWT", alg: "ES256" }))) + "." + b64(te.encode(JSON.stringify({ aud, exp: ate, sub: CONTATO })));
  const k = await crypto.subtle.importKey("jwk", { ...c.priv!, key_ops: ["sign"] }, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const t = x + "." + b64(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, k, te.encode(x)));
  JWT.set(aud + c.pub, { t, ate });
  return t;
}

async function hkdf(sal: Uint8Array, ikm: Uint8Array, info: Uint8Array, n: number): Promise<Uint8Array> {
  const k = await crypto.subtle.importKey("raw", ikm, "HKDF", false, ["deriveBits"]);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt: sal, info }, k, n * 8));
}
// Mensagem cifrada para aquele navegador (RFC 8291, aes128gcm)
export async function cifra(p256: string, aut: string, texto: string): Promise<Uint8Array> {
  const deles = de64(p256), meu = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]) as CryptoKeyPair;
  const eu = new Uint8Array(await crypto.subtle.exportKey("raw", meu.publicKey));
  const pub = await crypto.subtle.importKey("raw", deles, { name: "ECDH", namedCurve: "P-256" }, false, []);
  const seg = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: pub }, meu.privateKey, 256));
  const ikm = await hkdf(de64(aut), seg, junta(te.encode("WebPush: info\0"), deles, eu), 32), sal = crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdf(sal, ikm, te.encode("Content-Encoding: aes128gcm\0"), 16), non = await hkdf(sal, ikm, te.encode("Content-Encoding: nonce\0"), 12);
  const k = await crypto.subtle.importKey("raw", cek, "AES-GCM", false, ["encrypt"]);
  const c = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv: non }, k, junta(te.encode(texto), new Uint8Array([2]))));
  return junta(sal, new Uint8Array([0, 0, 16, 0, eu.length]), eu, c);
}

async function envia(x: Alvo, c: Cofre): Promise<number> {
  const u = new URL(x.e), curto = x.k === "f" || x.k === "p", corpo = await cifra(x.p, x.a, JSON.stringify({ k: x.k, q: x.q }));
  const r = await fetch(x.e, {
    method: "POST", signal: AbortSignal.timeout(10000), body: corpo,
    headers: { Authorization: `vapid t=${await assina(u.origin, c)}, k=${c.pub}`, "Content-Encoding": "aes128gcm", "Content-Type": "application/octet-stream", TTL: x.k === "m" ? "43200" : curto ? "300" : "1200", Urgency: x.k === "l" ? "normal" : "high" },
  });
  await r.body?.cancel();
  return r.status;
}

export async function atende(req: Request): Promise<Response> {
  if (req.method !== "POST") return diz({ erro: "so POST" }, 405);
  const s = req.headers.get("x-segredo") ?? "";
  if (s.length !== 64) return diz({ erro: "nao autorizado" }, 401);
  try {
    let c = await banco("aviso_cofre", { p_s: s }) as Cofre | null;
    if (!c) return diz({ erro: "nao autorizado" }, 401);
    const b = await req.json();
    if (b.a === "chave") return diz({ chave: c.pub ? "ja existe" : await novaChave(s) ? "criada" : "ja existe" });
    if (!c.pub || !c.priv) return diz({ erro: "sem chave" }, 409);
    const L = (Array.isArray(b.l) ? b.l : []) as Alvo[], morto: string[] = [], n: Record<string, number> = {};
    let i = 0;
    const fila = async () => {
      while (i < L.length) {
        const x = L[i++];
        let st = 0;
        try { st = await envia(x, c!); } catch (_) { /* conta como falha */ }
        n[st] = (n[st] ?? 0) + 1;
        if (st === 404 || st === 410) morto.push(x.e);
      }
    };
    await Promise.all(Array.from({ length: Math.min(25, L.length) }, fila));
    if (morto.length) await banco("aviso_morto", { p_s: s, p_fins: morto });
    return diz({ enviados: n });
  } catch (e) {
    return diz({ erro: String((e as Error).message).slice(0, 80) }, 500);
  }
}
Deno.serve(atende);
