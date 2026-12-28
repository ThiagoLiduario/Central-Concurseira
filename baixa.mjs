// baixa editais de teste e extrai o texto com o mesmo código do app (index.html do main, em app/)
import { chromium } from 'playwright'; import fs from 'node:fs'; import http from 'node:http'; import path from 'node:path';
const UA = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36 CentralConcurseira/1.0 (+https://centralconcurseira.com.br/)';
http.createServer((q, s) => fs.readFile(path.join('app', decodeURIComponent(q.url.split('?')[0]).replace(/^\/+/, '') || 'index.html'), (e, d) => { s.writeHead(e ? 404 : 200); s.end(e ? '' : d); })).listen(8799);
const b = await chromium.launch(), p = await b.newPage(); await p.goto('http://127.0.0.1:8799/index.html'); await p.waitForFunction(() => window.__cc && window.__cc.pdfText);
fs.mkdirSync('saida', { recursive: true }); const log = [];
for (const l of fs.readFileSync('urls.txt', 'utf8').trim().split('\n')) { const [id, u] = l.split(' ');
  try { const r = await fetch(u, { headers: { 'User-Agent': UA, Accept: 'application/pdf,*/*' }, signal: AbortSignal.timeout(90000) }); if (!r.ok) throw new Error('HTTP ' + r.status); const B = Buffer.from(await r.arrayBuffer()); if (B.slice(0, 5).toString() !== '%PDF-') throw new Error('não é PDF');
    const t = await p.evaluate(async x => window.__cc.pdfText(Uint8Array.from(atob(x), c => c.charCodeAt(0))), B.toString('base64')); fs.writeFileSync(`saida/${id}.txt`, t); log.push(id + ' ' + t.length); } catch (e) { log.push(id + ' ERRO ' + e.message.slice(0, 120)); } }
try { const r = await fetch('https://conhecimento.fgv.br/concursos/bcb26', { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(60000) }), h = await r.text(); fs.writeFileSync('saida/_links.txt', [...h.matchAll(/<a[^>]+href="([^"]+\.pdf[^"]*)"[^>]*>([\s\S]*?)<\/a>/gi)].map(m => m[1] + ' | ' + m[2].replace(/<[^>]+>/g, ' ').trim()).join('\n') + '\n'); } catch (e) { log.push('pagina ERRO ' + e.message); }
fs.writeFileSync('saida/_log.txt', log.join('\n') + '\n'); console.log(log.join('\n')); process.exit(0);
