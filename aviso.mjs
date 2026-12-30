import fs from 'node:fs';import { chromium } from 'playwright';
fs.mkdirSync('saida', { recursive: true });const log = [], L = x => { log.push(x); console.log(x); }, S = 'https://centralconcurseira.com.br/', esp = n => new Promise(r => setTimeout(r, n));
const c = await chromium.launchPersistentContext('/tmp/perfil', { channel: 'chrome', headless: false, viewport: { width: 412, height: 860 }, locale: 'pt-BR', timezoneId: 'America/Sao_Paulo', ignoreDefaultArgs: ['--disable-background-networking', '--disable-component-update'] });
c.setDefaultTimeout(9000);
const NT = p => p.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(); return (await r.getNotifications()).map(n => [n.title, n.body, n.tag]); });
let p;
try {
  for (let i = 0; i < 24; i++) { const t = await (await c.request.get(S + 'sw.js?x=' + Date.now())).text(); if (/cc-v87/.test(t)) { L('sw cc-v87 na tentativa ' + i); break; } await esp(15000); }
  const F = 'https://qusztxsvuvtdfhfsyjal.supabase.co/functions/v1/avisar';
  let r = await c.request.post(F, { data: { a: 'chave' } }); L('função sem chave: ' + r.status());
  r = await c.request.post(F, { data: { l: [] }, headers: { 'x-segredo': 'a'.repeat(64) } }); L('função com chave errada: ' + r.status());
  await c.grantPermissions(['notifications'], { origin: S.slice(0, -1) });
  p = await c.newPage(); const er = [], falha = []; p.on('pageerror', e => er.push(e.message)); p.on('response', async x => { if (/rpc\/aviso/.test(x.url())) falha.push(x.url().split('/').pop() + ' ' + x.status()); });
  await p.goto(S + '?prova=tjsp-serv-2026&cargo=0&x=' + Date.now()); await p.waitForTimeout(4000); L('VS ' + ((await p.content()).match(/const VS=(\d+)/) || [])[1]);
  await p.click('[data-ro=trab]'); await p.click('#wn'); await p.waitForTimeout(1800); await p.click('#wn'); await p.waitForTimeout(900); await p.click('#cxDep').catch(() => {}); await p.waitForTimeout(1500);
  await p.goto(S + 'index.html?y=1#ajustes/notificacoes'); await p.waitForTimeout(2500); await p.screenshot({ path: 'saida/av1.png' });
  await p.click('#avLi'); await p.waitForTimeout(6000); await p.screenshot({ path: 'saida/av2.png' });
  L('ligou: ' + /Ligadas neste aparelho/.test(await p.innerText('#main')) + ' | três tons: ' + /Descontraído[\s\S]*Sério[\s\S]*Tóxico/.test(await p.innerText('#main'))); L('destino: ' + await p.evaluate(() => { const a = JSON.parse(localStorage.getItem('cc-av') || '{}'); return a.fim ? new URL(a.fim).host : 'nenhum'; }));
  const t0 = Date.now(); await p.click('#avTe'); let N = []; for (let i = 0; i < 40 && !N.length; i++) { await esp(1000); N = await NT(p); } L('teste em ' + Math.round((Date.now() - t0) / 1000) + ' s: ' + JSON.stringify(N)); L('chamadas: ' + falha.join(', '));
  /* fim do bloco de 10 minutos com o site fechado: passa pela rotina de cada minuto */
  await p.goto(S + 'index.html?y=2#agora'); await p.waitForTimeout(3000); await p.click('.du summary'); await p.click('[data-du="10"]'); await p.waitForTimeout(600); await p.click('#tgo'); await p.waitForTimeout(5000); const ini = Date.now(); L('estudando: ' + (await p.innerText('#main')).replace(/\s+/g, ' ').slice(0, 120));
  const b = await c.newPage(); await b.goto('about:blank'); await p.close(); await esp(9 * 60000); p = await c.newPage(); await p.goto(S + 'privacidade.html?z=1'); 
  await p.waitForTimeout(1000); L('antes da hora: ' + JSON.stringify((await NT(p)).filter(x => x[2] === 'fim'))); await p.goto('about:blank'); await esp(110000); await p.goto(S + 'privacidade.html?z=2'); await p.waitForTimeout(1500); L('depois de ' + Math.round((Date.now() - ini) / 60000 * 10) / 10 + ' min: ' + JSON.stringify(await NT(p)));
  await p.goto(S + 'index.html?y=3#ajustes/notificacoes'); await p.waitForTimeout(4000); await p.click('#avDe'); await p.waitForTimeout(3000); L('desligou: ' + /Ligar notificações/.test(await p.innerText('#main'))); L('erros ' + er.length + ' ' + er.join(' | ').slice(0, 300)); L('chamadas: ' + falha.join(', '));
} catch (e) { L('falhou ' + String(e).slice(0, 400)); try { await p.screenshot({ path: 'saida/falha.png' }); } catch (_) {} }
fs.writeFileSync('saida/_log.txt', log.join('\n')); await c.close(); process.exit(0);
