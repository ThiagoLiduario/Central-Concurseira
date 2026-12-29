// âncoras de cada lei no Planalto: o nome que leva direto ao artigo
import fs from 'node:fs';
const UA = 'Mozilla/5.0 (X11; Linux x86_64) CentralConcurseira/1.0 (+https://centralconcurseira.com.br/)', log = []; fs.mkdirSync('saida', { recursive: true });
const dorme = n => new Promise(r => setTimeout(r, n)), out = {};
for (const l of fs.readFileSync('urls.txt', 'utf8').trim().split('\n')) { const [c, u] = l.split(' '); let er = '';
  for (let k = 0; k < 4; k++) try { const r = await fetch(u, { headers: { 'User-Agent': UA, 'Accept-Language': 'pt-BR,pt;q=0.9' }, signal: AbortSignal.timeout(60000) }); if (!r.ok) throw new Error('HTTP ' + r.status); let b = Buffer.from(await r.arrayBuffer()), h = b[0] === 255 && b[1] === 254 || b.subarray(0, 400).filter(x => !x).length > 100 ? b.toString('utf16le') : /charset=["']?utf-?8/i.test(b.subarray(0, 3000).toString('latin1')) ? b.toString('utf8') : b.toString('latin1');
    const A = []; for (const m of h.matchAll(/<[a-z0-9]+\b[^>]*?\b(name|id)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))[^>]*>/gi)) { const n = (m[2] ?? m[3] ?? m[4] ?? '').trim(); if (!/^a/i.test(n) || !/\d/.test(n)) continue; const t = h.slice(m.index, m.index + 700).replace(/<[^>]*>/g, ' ').replace(/&nbsp;|&#160;/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 34); A.push([n, t]); }
    out[c] = { u: r.url, t: h.length, a: A }; log.push(`${c} ${A.length}`); er = ''; break; } catch (e) { er = e.message; await dorme(3000 * (k + 1)); }
  if (er) log.push(`${c} ERRO ${er} ${u}`); await dorme(500); }
fs.writeFileSync('saida/ancoras.txt', JSON.stringify(out)); fs.writeFileSync('saida/_log.txt', log.join('\n') + '\n'); console.log(log.join('\n')); process.exit(0);
