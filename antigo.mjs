import http from 'http';import fs from 'fs';import path from 'path';import { createRequire } from 'module';
const { webkit } = createRequire(import.meta.url)('playwright');
const [, , DIR, ROT] = process.argv, MT = { html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', css: 'text/css', json: 'application/json', svg: 'image/svg+xml', woff2: 'font/woff2', png: 'image/png', webmanifest: 'application/json' };
const sv = http.createServer((q, r) => { let p = decodeURIComponent(q.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html'; const f = path.join(DIR, p); if (!fs.existsSync(f)) { r.writeHead(404); r.end(); return } r.writeHead(200, { 'content-type': MT[f.split('.').pop()] || 'application/octet-stream' }); r.end(fs.readFileSync(f)) }).listen(8123);
const B = 'http://127.0.0.1:8123/', log = [], out = process.env.SAIDA || '/w/saida'; fs.mkdirSync(out, { recursive: true });
const b = await webkit.launch(); log.push('WebKit ' + b.version());
const c = await b.newContext({ viewport: { width: 390, height: 780 }, isMobile: true, hasTouch: true, locale: 'pt-BR', timezoneId: 'America/Sao_Paulo', colorScheme: process.env.ESC ? 'dark' : 'light' });
await c.route('**/*supabase*/**', r => r.abort());
const p = await c.newPage(); p.on('pageerror', e => log.push('ERRO ' + String(e.message).slice(0, 200)));
const foto = n => p.screenshot({ path: out + '/' + ROT + '-' + n + '.png' }).catch(e => log.push('foto ' + e.message.slice(0, 80)));
const tx = async (s = '#main') => (await p.innerText(s).catch(() => '(nada)')).replace(/\s+/g, ' ');
const passo = async (n, f) => { try { await f() } catch (e) { log.push(n + ' FALHOU ' + e.message.split('\n')[0].slice(0, 160)) } };
log.push('suporta ' + JSON.stringify(await p.evaluate(() => { let lb = true; try { new RegExp('(?<=a)b') } catch (e) { lb = false } return { lookbehind: lb, lightdark: CSS.supports('color', 'light-dark(#000,#fff)'), colormix: CSS.supports('color', 'color-mix(in srgb,#000 50%,#fff)'), container: CSS.supports('container-type', 'inline-size'), at: !![].at } })));
await passo('site', async () => { await p.goto(B); await p.waitForTimeout(2500); log.push('site: ' + p.url().slice(21) + ' | ' + (await tx('body')).slice(0, 90)); await foto('1-site') });
await passo('app', async () => { await p.goto(B + 'index.html'); await p.waitForTimeout(6000); log.push('app: ' + (await tx()).slice(0, 160)); await foto('2-app') });
await passo('prova', async () => { await p.goto(B + 'index.html?prova=tjsp-serv-2026&cargo=0'); await p.waitForTimeout(4000); log.push('prova: ' + (await tx()).slice(0, 160)); await foto('3-prova') });
await passo('monta', async () => {
  await p.click('[data-ro=trab]', { timeout: 5000 }); await p.click('#wn'); await p.waitForTimeout(2500); await foto('4-plano'); await p.click('#wn'); await p.waitForTimeout(1500); await p.click('#cxDep'); await p.waitForTimeout(3500);
  log.push('agora: ' + (await tx()).slice(0, 260)); await foto('5-agora');
  log.push('cores ' + JSON.stringify(await p.evaluate(() => { const g = (s, k) => { const e = document.querySelector(s); return e ? getComputedStyle(e)[k] : '-' }; return { fundo: g('body', 'backgroundColor'), botao: g('#tgo', 'backgroundColor'), textoBotao: g('#tgo', 'color'), cartao: g('.hero', 'backgroundColor'), barra: g('#bna i', 'backgroundColor') } })));
  await p.click('#tgo'); await p.waitForTimeout(1500); log.push('estudando: ' + (await tx()).slice(0, 200)); await foto('6-estudo'); await p.click('#tfim'); await p.waitForTimeout(700); await foto('7-registro'); log.push('registro: ' + (await tx('#mdb')).slice(0, 100)); if (await p.isVisible('#mdok')) await p.click('#mdok'); await p.waitForTimeout(1200)
});
for (const h of ['cronograma', 'revisoes', 'edital', 'erros/novo', 'lei', 'painel', 'grupos', 'biblioteca/links', 'rotina', 'ajustes', 'ajustes/aparencia', 'ajustes/notificacoes']) await passo(h, async () => { const n = log.length; await p.evaluate(x => { const o = document.querySelector('#ov'); if (o && !o.hidden) document.querySelector('#mdx').click(); location.hash = x }, h); await p.waitForTimeout(900); const t = await tx(); log.push(h + ': ' + t.length + ' letras' + (log.length > n ? ' COM ERRO' : '')); if (/cronograma|edital|aparencia/.test(h)) await foto('8-' + h.replace('/', '-')) });
await passo('leitor', async () => { await p.addScriptTag({ url: B + 'marca/leitor.js' }); log.push('leitor de PDF: ' + await p.evaluate(() => typeof window.CCLer)) });
fs.writeFileSync(out + '/_' + ROT + '.txt', log.join('\n') + '\n'); console.log(log.join('\n')); await b.close(); sv.close(); process.exit(0);
