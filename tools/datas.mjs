// Confere se a prova ou a inscrição dos concursos abertos mudou de dia.
// Abre a página oficial de cada concurso com data pela frente, lê os arquivos novos com cara de retificação ou de novo cronograma
// e grava a mudança em catalogo/retificacoes.json. O catalogo.mjs leva para o edital, e o app avisa quem tem aquele concurso no plano.
// Uso (no GitHub Actions): node tools/datas.mjs [--ver] [--tudo] [--so=id,id]   --ver só mostra; --tudo relê arquivos já vistos; --so limita aos concursos citados
import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..'), CAT = path.join(ROOT, 'catalogo'), VER = process.argv.includes('--ver'), TUDO = process.argv.includes('--tudo'), SO = ((process.argv.find(a => a.startsWith('--so=')) || '').slice(5) || '').split(',').filter(Boolean);
const J = (f, d) => { try { return JSON.parse(fs.readFileSync(path.join(CAT, f), 'utf8')); } catch { return d; } };
const HOJE = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Sao_Paulo' }).format(new Date()), dias = (a, b) => Math.round((new Date(b + 'T12:00Z') - new Date(a + 'T12:00Z')) / 864e5);
const low = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(), hash = s => crypto.createHash('sha1').update(s).digest('hex').slice(0, 10);
const UA = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36 CentralConcurseira/1.0 (+https://centralconcurseira.com.br/)';
const fontes = J('fontes.json', []), ret = J('retificacoes.json', { visto: {}, mudou: {} });
const abertos = fontes.map(F => ({ F, e: J('editais/' + F.id + '.json', null) })).filter(x => x.e && (x.F.pagina || x.e.pagina) && (x.e.prova >= HOJE || x.e.insc >= HOJE || x.e.cargos.some(c => c.prova >= HOJE)));

const srv = http.createServer((q, s) => { const f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0]).replace(/^\/+/, '') || 'index.html'); fs.readFile(f, (e, d) => { s.writeHead(e ? 404 : 200); s.end(e ? '' : d); }); }).listen(8796);
const browser = await chromium.launch(), pg = await (await browser.newContext({ userAgent: UA, locale: 'pt-BR' })).newPage(), app = await (await browser.newContext()).newPage();
await app.goto('http://127.0.0.1:8796/index.html'); await app.waitForFunction(() => window.__cc && window.__cc.edDatas);
// alguns sites só entregam o arquivo a quem veio da página do concurso: na segunda tentativa vai com os cookies e a origem dela
const baixar = async (u, de) => { try { return await baixa1(u); } catch (x) { if (!de) throw x; await new Promise(r => setTimeout(r, 2500)); const r = await pg.context().request.get(u, { headers: { Referer: de, Accept: 'application/pdf,*/*' }, timeout: 60000 }), b = await r.body(); if (b.slice(0, 5).toString() !== '%PDF-') throw new Error('não é PDF: ' + r.status() + ' ' + b.slice(0, 60).toString().replace(/\s+/g, ' ')); return b; } };
const baixa1 = async u => { const r = await fetch(u, { headers: { 'User-Agent': UA, Accept: 'application/pdf,*/*' }, redirect: 'follow', signal: AbortSignal.timeout(60000) }); if (!r.ok) throw new Error('HTTP ' + r.status); const b = Buffer.from(await r.arrayBuffer()); if (b.slice(0, 5).toString() !== '%PDF-') throw new Error('não é PDF'); if (b.length > 15e6) throw new Error('grande demais'); return b; };
// alguns comunicados da Cebraspe são uma página comum, e não um PDF
const pagTexto = async (u, de) => { let h = ''; try { const r = await fetch(u, { headers: { 'User-Agent': UA, Referer: de, Accept: 'text/html' }, signal: AbortSignal.timeout(60000) }); if (r.ok) h = await r.text(); } catch {} if (!/inscri|edital|concurso/i.test(h)) { const p = await pg.context().newPage(); try { await p.goto(u, { waitUntil: 'commit', timeout: 45000 }).catch(() => 0); await p.waitForTimeout(3000); h = await p.content(); } finally { await p.close(); } } return h.replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ').replace(/<br\s*\/?>|<\/(p|div|tr|li|h\d)>/gi, '\n').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&([a-z])(acute|grave|circ|tilde|cedil);/gi, (_, c, k) => (c + { acute: '\u0301', grave: '\u0300', circ: '\u0302', tilde: '\u0303', cedil: '\u0327' }[k.toLowerCase()]).normalize('NFC')).replace(/&ordm;/g, 'º').replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)); };
const eHtml = u => /\/arquivos\/[^?]+\.html?(\?|$)/i.test(u);
// o pedaço do documento em que a data aparece, para dar para conferir no registro
const trecho = (t, iso) => { const d = low(t).replace(/\s+/g, ' '), [y, m, x] = iso.split('-'), re = new RegExp(`(?<!\\d)0?${+x}[ºo°]?(?: ?[/.] ?0?${+m}(?!\\d)(?: ?[/.] ?(?:20)?${y.slice(2)})?|(?: de)? ${MES[+m - 1]})`, 'g'); let b = ''; for (const h of d.matchAll(re)) { const p = d.slice(Math.max(0, h.index - 170), h.index + 90); if (!b || (/inscri/.test(p) && !/inscri/.test(b))) b = p; } return b; };
const ler = b => app.evaluate(async b64 => window.__cc.pdfText(Uint8Array.from(atob(b64), c => c.charCodeAt(0))), b.toString('base64'));
const MES = ['janeiro', 'fevereiro', 'marco', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
// dia em que o documento foi assinado: a data por extenso mais recente que já passou, no começo ou no fim
const assinado = t => { const d = low(t).replace(/\s+/g, ' '), P = d.slice(0, 2500) + ' ' + d.slice(-2500); let m = ''; for (const x of P.matchAll(/(\d{1,2})[ºo°]? de ([a-z]+) de (20\d\d)/g)) { const k = MES.indexOf(x[2]); if (k < 0) continue; const s = `${x[3]}-${String(k + 1).padStart(2, '0')}-${x[1].padStart(2, '0')}`; if (s <= HOJE && s > m) m = s; } return m; };
// "prorroga ... até as 18 horas do dia 21 de dezembro de 2026": vale a última data da frase que fala em inscrição
const prorroga = t => { const d = low(t).replace(/\s+/g, ' '); let m = ''; for (const f of d.matchAll(/(prorrog|reabert|reabre|estend)[^;]{0,420}/g)) { if (!/inscric/.test(d.slice(Math.max(0, f.index - 700), f.index + 260)) || /documentacao|isencao/.test(f[0].slice(0, 60))) continue; for (const x of f[0].matchAll(/(\d{1,2})[ºo°]?(?: de ([a-z]+) de |[\/.](\d{1,2})[\/.])(20\d\d)/g)) { const k = x[2] ? MES.indexOf(x[2]) + 1 : +x[3]; if (k < 1 || k > 12) continue; const s = `${x[4]}-${String(k).padStart(2, '0')}-${x[1].padStart(2, '0')}`; if (s > m) m = s; } if (m) break; } return m; };
const SIM = /retific|retifica|prorrog|reabert|cronograma|altera|adia|novas? datas?|edital n|comunicado|aditivo|aviso/, NAO = /resultado|gabarito|locais? de prova|homolog|convoca|relacao|lista|justificativa|impugna|heteroident|isencao|demanda|libras|espelho|padrao|recurso|ensalamento|conteudo/;
const L = []; const diz = (...a) => { const t = a.join(' '); console.log(t); L.push(t); };

for (const { F, e } of abertos.filter(x => !SO.length || SO.includes(x.F.id))) {
  const url = F.pagina || e.pagina, V = new Set(ret.visto[F.id] || []), at = { prova: e.prova || '', insc: e.insc || '' };
  try {
    await pg.goto(url, { waitUntil: 'domcontentloaded', timeout: 45000 }); await pg.waitForTimeout(2200); for (let i = 0; i < 6; i++) { await pg.mouse.wheel(0, 4000); await pg.waitForTimeout(250); }
    const A = await pg.evaluate(() => [...document.querySelectorAll('a[href]')].map(a => ({ u: a.href, t: ((a.innerText || a.title || '') + ' ' + ((a.closest('li,tr') || {}).innerText || '')).replace(/\s+/g, ' ').trim().slice(0, 260) })));
    // a FCC abre o PDF dentro de um leitor: o endereço do arquivo vem no parâmetro file
    for (const p of A) { const m = p.u.match(/[?&]file=([^&]+)/); if (m) try { p.u = new URL(decodeURIComponent(m[1]), p.u).href; } catch {} }
    const P = A.filter((p, i) => (/\.pdf(\?|$)/i.test(p.u) || /cdn\.cebraspe\.org\.br\/.+\/arquivos\//i.test(p.u)) && A.findIndex(q => q.u === p.u) === i);
    const novo = P.filter(p => { const t = low(p.t + ' ' + decodeURIComponent(p.u).split('/').pop()); if (/privacidade|cookies|isencao/.test(t)) return false; return SIM.test(t) && !NAO.test(low(p.t)) && (TUDO || !V.has(hash(p.u))); }).slice(0, 10), R = [];
    for (const p of novo) {
      try { const t = eHtml(p.u) ? await pagTexto(p.u, url) : await ler(await baixar(p.u, url)), d = await app.evaluate(x => window.__cc.edDatas(x.replace(/[\ue000-\uf8ff]/g, ' ')), t); if (/prorrog|reabert/.test(low(p.t))) { const g = prorroga(t); if (g && !d.insc) d.insc = g; if (VER) diz('   > ' + low(t).replace(/\s+/g, ' ').replace(/^.*?(.{160})(prorrog|reabert)/, '$1$2').slice(0, 1300)); } R.push({ ...d, em: assinado(t), t: p.t.slice(0, 80), u: p.u, tx: t }); V.add(hash(p.u)); await new Promise(r => setTimeout(r, 900)); } catch (x) { diz('   ~ ' + p.t.slice(0, 60) + ': ' + x.message); }
    }
    P.forEach(p => { if (!novo.includes(p)) V.add(hash(p.u)); });
    R.sort((a, b) => a.em.localeCompare(b.em)); const fim = { ...at }, de = {};
    for (const r of R) for (const k of ['prova', 'insc']) if (r[k] && r.em) { fim[k] = r[k]; de[k] = r; }
    diz(`${F.id} · ${P.length} arquivos, ${novo.length} lidos · prova ${at.prova || '-'} · inscrição ${at.insc || '-'}`); R.forEach(r => diz(`   ${r.em || 'sem data'} prova ${r.prova || '-'} insc ${r.insc || '-'} · ${r.t}`));
    for (const k of ['prova', 'insc']) {
      if (fim[k] === at[k] || !de[k]) continue; const x = fim[k], ok = x >= HOJE && (!at[k] || Math.abs(dias(at[k], x)) <= 270) && !(k === 'prova' && e.cargos.some(c => c.prova));
      diz(`   ${ok ? 'MUDOU' : 'conferir'} ${k}: ${at[k] || '-'} -> ${x} (${de[k].u})`); diz('      “' + trecho(de[k].tx, x) + '”'); if (ok) ret.mudou[F.id] = { ...(ret.mudou[F.id] || {}), [k]: x, fonte: de[k].u, em: HOJE, antes: { ...((ret.mudou[F.id] || {}).antes || {}), [k]: at[k] } };
    }
    ret.visto[F.id] = [...V];
  } catch (x) { diz(`${F.id} · página não abriu: ${String(x.message).split('\n')[0]}`); }
}
// concurso que já passou sai da lista
for (const o of ['visto', 'mudou']) for (const id of Object.keys(ret[o])) if (!abertos.some(x => x.F.id === id)) delete ret[o][id];
if (!VER) fs.writeFileSync(path.join(CAT, 'retificacoes.json'), JSON.stringify(ret));
if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, '```\n' + L.join('\n') + '\n```\n');
await browser.close(); srv.close();
