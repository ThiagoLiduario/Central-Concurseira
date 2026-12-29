import fs from 'node:fs';import { chromium } from 'playwright';
fs.mkdirSync('saida', { recursive: true });const b = await chromium.launch(), c = await b.newContext({ viewport: { width: 412, height: 607 }, deviceScaleFactor: 2.7, locale: 'pt-BR', isMobile: true, hasTouch: true, userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Mobile Safari/537.36' });const p = await c.newPage(), log = [];
await p.goto('https://www.planalto.gov.br/ccivil_03/constituicao/constituicao.htm', { waitUntil: 'load', timeout: 90000 });await p.waitForTimeout(1500);
log.push(await p.evaluate(() => document.documentElement.scrollWidth + ' ' + innerWidth + ' ' + [...document.querySelectorAll('a[name]')].map(a => a.name).filter(n => /^(art)?5\b|art5/i.test(n)).slice(0, 8).join(',')));
await p.setViewportSize({ width: 412, height: 1500 });await p.waitForTimeout(500);
log.push(await p.evaluate(() => { const e = [...document.querySelectorAll('p')].find(x => /^\s*Art\.?\s*5\s*º/.test(x.textContent)); if (!e) return 'nao achou'; const r = e.getBoundingClientRect(); scrollTo(0, r.top + scrollY - 26); return e.textContent.slice(0, 90) + ' ' + scrollY; }));
await p.waitForTimeout(400);await p.screenshot({ path: 'saida/cf5.png' });fs.writeFileSync('saida/_log.txt', log.join('\n'));console.log(log.join('\n'));await b.close();process.exit(0);
