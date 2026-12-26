// Procura editais na web (Yahoo), baixa os PDFs candidatos, lê com o leitor do app e escolhe o melhor por alvo.
// Uso: node tools/buscar.mjs tools/alvos.json  → catalogo-busca/achados.json
import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const todos = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const PARTE = +(process.argv[3] || 0), PARTES = +(process.argv[4] || 1);
const alvos = todos.filter((a, i) => i % PARTES === PARTE);
const UA = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const deac = s => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const srv = http.createServer((q, s) => { const f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0]).replace(/^\/+/, '') || 'index.html'); fs.readFile(f, (e, d) => { if (e) { s.writeHead(404); s.end(); } else { s.writeHead(200); s.end(d); } }); }).listen(8798);
const browser = await chromium.launch();
const ctx = await browser.newContext({ userAgent: UA, locale: 'pt-BR' });
const app = await ctx.newPage();
await app.goto('http://127.0.0.1:8798/index.html'); await app.waitForFunction(() => window.__cc && window.__cc.pdfText);
async function buscaEm(motor, q) {
  const ctx2 = await browser.newContext({ userAgent: UA, locale: 'pt-BR' });
  const pg = await ctx2.newPage(); const res = [];
  try {
    const url = motor === 'mojeek' ? 'https://www.mojeek.com/search?q=' + encodeURIComponent(q) : motor === 'bing' ? 'https://www.bing.com/search?q=' + encodeURIComponent(q) + '&count=30&setlang=pt-BR&cc=BR'
      : 'https://search.yahoo.com/search?p=' + encodeURIComponent(q) + '&n=30';
    await pg.goto(url, { waitUntil: 'domcontentloaded', timeout: 45000 });
    await pg.waitForTimeout(2000);
    const L = await pg.evaluate(() => [...document.querySelectorAll('li.b_algo h2 a, #web h3 a, .algo a, #b_results a, ul.results-standard a.ob, .results-standard h2 a')].map(a => ({ t: a.innerText.replace(/\s+/g, ' ').trim(), u: a.href })));
    for (const l of L) {
      let u = l.u; let m = u.match(/\/RU=([^/]+)\//); if (m) u = decodeURIComponent(m[1]);
      m = u.match(/bing\.com\/ck\/a\?.*?[&?]u=a1([^&]+)/); if (m) { try { u = Buffer.from(m[1].replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString(); } catch {} }
      if (!/^https?:/.test(u) || /yahoo\.com|bing\.com|microsoft\.com|msn\.com/.test(u)) continue; if (!res.some(r => r.u === u)) res.push({ t: l.t, u });
    }
  } catch (e) { console.log('  busca falhou (' + motor + '):', e.message); }
  await ctx2.close(); return res;
}
async function buscar(q) {
  let r = await buscaEm('mojeek', q); console.log(`  mojeek ${r.length}: ${q}`);
  if (r.filter(x => /\.pdf/i.test(x.u)).length < 2) { await sleep(3000); const b = await buscaEm('bing', q); console.log(`  bing ${b.length}`); b.forEach(x => { if (!r.some(z => z.u === x.u)) r.push(x); }); }
  if (r.filter(x => /\.pdf/i.test(x.u)).length < 2) { await sleep(4000); const y = await buscaEm('yahoo', q); console.log(`  yahoo ${y.length}`); y.forEach(x => { if (!r.some(z => z.u === x.u)) r.push(x); }); }
  return r;
}
async function baixar(url) {
  const r = await fetch(url, { headers: { 'User-Agent': UA }, redirect: 'follow', signal: AbortSignal.timeout(60000) });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  const b = Buffer.from(await r.arrayBuffer()); if (b.slice(0, 5).toString() !== '%PDF-') throw new Error('não é PDF'); if (b.length > 25e6) throw new Error('grande demais'); return b;
}
const out = [];
for (const A of alvos) {
  console.log('== ' + A.id);
  const vistos = new Map();
  for (const q of A.buscas) { for (const r of await buscar(q)) if (!vistos.has(r.u)) vistos.set(r.u, r); await sleep(12000); }
  const eh = u => /\.pdf(\?|$)/i.test(u) || /\/arquivos?\/|download|uploads/i.test(u);
  const pdfs = [...vistos.values()].filter(r => eh(r.u)).slice(0, 14);
  // páginas de notícia sobre o concurso: abre as primeiras e segue os links que falam em edital
  for (const r of [...vistos.values()].filter(r => !eh(r.u)).slice(0, 8)) {
    try {
      const h = await (await fetch(r.u, { headers: { 'User-Agent': UA }, redirect: 'follow', signal: AbortSignal.timeout(30000) })).text(); let n = 0;
      for (const m of h.matchAll(/<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]{0,300}?)<\/a>/gi)) {
        let u = m[1].replace(/&amp;/g, '&'); try { u = new URL(u, r.u).href; } catch { continue; }
        const tx = m[2].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
        if (!(/\.pdf(\?|$)/i.test(u) && /edital|abertura|concurso/i.test(u + ' ' + tx)) && !(/edital/i.test(tx) && /arquivo|download|uploads|regulamento/i.test(u))) continue;
        if (/gabarito|resultado|convoca|homolog/i.test(u + ' ' + tx) || pdfs.some(x => x.u === u) || ++n > 6) continue;
        pdfs.push({ t: tx.slice(0, 120), u, de: r.u });
      }
    } catch (e) { console.log('  pagina x ' + r.u.slice(0, 90) + ' ' + e.message); }
  }
  pdfs.splice(34);
  const cand = [];
  for (const r of pdfs) {
    try {
      const b = await baixar(r.u);
      const t = await app.evaluate(async b64 => window.__cc.pdfText(Uint8Array.from(atob(b64), c => c.charCodeAt(0))), b.toString('base64'));
      const ini = deac(t.slice(0, 8000)).toLowerCase(), tudo = deac(t).toLowerCase();
      const org = A.orgao.every(w => ini.includes(deac(w).toLowerCase()));
      const cargo = !A.cargo || A.cargo.some(w => ini.includes(deac(w).toLowerCase()));
      const abertura = /abertura|torna publica a realizacao|estarao abertas as inscricoes|ficam abertas|abertas as inscricoes/.test(ini);
      const cp = /conteudos? programatico|objetos? de avaliacao|programa das provas/.test(tudo);
      const ruim = /resultado|convocacao|gabarito|homologa/.test(ini.slice(0, 600)) && !abertura;
      const ano = +((ini.match(/edital[^\n]{0,40}?n[º°o.]*\s*\d+\s*[\/-]\s*(20[12]\d)/) || ini.match(/\b(202[0-7]|201[5-9])\b/) || [])[1] || 0);
      const sc = (org ? 40 : 0) + (cargo ? 25 : -40) + (abertura ? 20 : 0) + (cp ? 30 : 0) - (ruim ? 50 : 0) + (ano ? (ano - 2015) * 3 : 0) + Math.min(t.length / 20000, 10);
      cand.push({ u: r.u, t: r.t, de: r.de, ano, org, cargo, abertura, cp, ruim, chars: t.length, sc: Math.round(sc) });
      console.log(`  ${Math.round(sc)} ano=${ano} org=${org} cp=${cp} ab=${abertura} ${r.u.slice(0, 110)}`);
    } catch (e) { console.log('  x ' + e.message + ' ' + r.u.slice(0, 100)); }
    await sleep(800);
  }
  cand.sort((a, b) => b.sc - a.sc);
  out.push({ id: A.id, fonte: A.fonte || null, escolhido: cand[0] && cand[0].org && cand[0].cp ? cand[0] : null, candidatos: cand, resultados: [...vistos.values()].slice(0, 40) });
  fs.mkdirSync('catalogo-busca', { recursive: true });
  fs.writeFileSync('catalogo-busca/achados-' + PARTE + '.json', JSON.stringify(out, null, 1));
}
console.log('fim'); process.exit(0);
