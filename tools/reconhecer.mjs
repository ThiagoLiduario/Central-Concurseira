// Abre uma lista de páginas e guarda todos os links (texto + endereço), para estudar a estrutura dos sites.
// Uso: node tools/reconhecer.mjs urls.txt  → catalogo-reconhecimento/paginas.json
import { chromium } from 'playwright';
import fs from 'node:fs';
const urls = fs.readFileSync(process.argv[2], 'utf8').split('\n').map(s => s.trim()).filter(s => s && !s.startsWith('#'));
const browser = await chromium.launch();
const ctx = await browser.newContext({ userAgent: 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36', locale: 'pt-BR' });
const out = [];
for (const u of urls) {
  const page = await ctx.newPage();
  const limite = new Promise((_, rej) => setTimeout(() => rej(new Error('tempo esgotado')), 90000));
  try {
   await Promise.race([limite, (async () => {
    const r = await page.goto(u, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await page.waitForTimeout(3000);
    for (let i = 0; i < 8; i++) { await page.mouse.wheel(0, 5000); await page.waitForTimeout(400); }
    const d = await page.evaluate(() => ({ title: document.title, text: document.body.innerText.slice(0, 3000), links: [...document.querySelectorAll('a[href]')].map(a => ({ t: (a.innerText || a.title || '').replace(/\s+/g, ' ').trim().slice(0, 160), u: a.href })) }));
    out.push({ url: u, final: page.url(), status: r && r.status(), ...d });
    console.log(u, r && r.status(), d.links.length);
   })()]);
  } catch (e) { out.push({ url: u, erro: e.message }); console.log(u, 'ERRO', e.message); }
  page.close().catch(() => {});
  fs.mkdirSync('catalogo-reconhecimento', { recursive: true });
  fs.writeFileSync('catalogo-reconhecimento/paginas.json', JSON.stringify(out, null, 1));
}
process.exit(0);
fs.mkdirSync('catalogo-reconhecimento', { recursive: true });
fs.writeFileSync('catalogo-reconhecimento/paginas.json', JSON.stringify(out, null, 1));
