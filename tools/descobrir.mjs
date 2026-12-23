// Varre as páginas das bancas e lista concursos de interesse com os PDFs de edital de abertura.
// Saída: catalogo-descoberta/achados.json (artefato para curadoria). Uso: node tools/descobrir.mjs [banca1,banca2]
import { chromium } from 'playwright';
import fs from 'node:fs';

const BANCAS = {
  cebraspe: { seeds: ['https://www.cebraspe.org.br/concursos/encerrado', 'https://www.cebraspe.org.br/concursos/inscricoes-abertas', 'https://www.cebraspe.org.br/concursos/em-andamento', 'https://www.cebraspe.org.br/concursos'], conc: /cebraspe\.org\.br\/concursos\/[A-Za-z0-9_]+$/i },
  fgv: { seeds: [...Array(9)].map((_, i) => 'https://conhecimento.fgv.br/concursos?page=' + i), conc: /conhecimento\.fgv\.br\/concursos\/[a-z0-9-]+$/i },
  exames: { seeds: [], fixos: ['enam/2exame', 'enam/3exame', 'enam/4exame', 'enam/5exame', 'enam/6exame', 'enam/enam', 'enac/1exame', 'enac/2exame', 'enac/3exame', 'enac/4exame', 'exame-nacional-dos-cartorios-enac', 'exame-nacional-da-magistratura-enam', 'enam-2024-1', 'enam-2024-2'].map(x => 'https://conhecimento.fgv.br/exames/' + x).concat([...Array(16)].map((_, i) => 'https://oab.fgv.br/home.aspx?key=' + (636 + i))), conc: /^$/ },
  fcc: { seeds: ['https://www.concursosfcc.com.br/concursoOutraSituacao.html', 'https://www.concursosfcc.com.br/concursoAndamento.html', 'https://www.concursosfcc.com.br/concursoInscricaoAberta.html', 'https://www.concursosfcc.com.br/concursoNovo.html'], conc: /concursosfcc\.com\.br\/concursos\/[a-z0-9]+\/index\.html$/i },
  vunesp: { seeds: ['https://www.vunesp.com.br/', 'https://www.vunesp.com.br/busca'], conc: /vunesp\.com\.br\/[A-Z0-9]{4,}$/ },
  aocp: { seeds: ['https://www.institutoaocp.org.br/concursos', 'https://www.institutoaocp.org.br/concursos/encerrados'], conc: /institutoaocp\.org\.br\/concursos\/\d+/i },
  ibfc: { seeds: ['https://www.ibfc.org.br/', 'https://www.ibfc.org.br/concursos-encerrados'], conc: /ibfc\.org\.br\/concurso\/\d+/i },
  ibade: { seeds: ['https://www.portal.ibade.selecao.site/edital/ver/todos', 'https://www.ibade.org.br/'], conc: /ibade[^\s]*\/edital\/ver\/\d+/i },
  consulplan: { seeds: ['https://www.institutoconsulplan.org.br/', 'https://www.institutoconsulplan.org.br/concursos-encerrados'], conc: /institutoconsulplan\.org\.br\/[^?#]*\d+/i },
  fundatec: { seeds: ['https://www.fundatec.org.br/portal/concursos/index.php', 'https://www.fundatec.org.br/portal/concursos/encerrados.php'], conc: /fundatec\.org\.br\/portal\/concursos\/edital\.php\?concurso=\d+/i },
  cesgranrio: { seeds: ['https://www.cesgranrio.org.br/concursos/', 'https://www.cesgranrio.org.br/concursos-encerrados/'], conc: /cesgranrio\.org\.br\/concursos?\/[a-z0-9-]+\/?$/i },
  idecan: { seeds: ['https://idecan.org.br/', 'https://idecan.org.br/concursos-encerrados'], conc: /idecan\.org\.br\/concursos\/[a-z0-9-]+/i },
  acesso: { seeds: ['https://www.institutoacesso.org.br/', 'https://www.institutoacesso.org.br/concursos-encerrados'], conc: /institutoacesso\.org\.br\/[^?#]*concurso/i },
  selecon: { seeds: ['https://selecon.org.br/', 'https://selecon.org.br/concursos-encerrados/'], conc: /selecon\.org\.br\/concurso\/[a-z0-9-]+/i },
  quadrix: { seeds: ['https://www.quadrix.org.br/', 'https://www.quadrix.org.br/concursos-encerrados.aspx'], conc: /quadrix\.org\.br\/[^?#]*(todos|concurso)/i },
  fumarc: { seeds: ['https://www.fumarc.com.br/concursos', 'https://www.fumarc.com.br/concursos/encerrados'], conc: /fumarc\.com\.br\/concursos\/[a-z0-9-]+/i },
  iades: { seeds: ['https://www.iades.com.br/inscricao/', 'https://www.iades.com.br/inscricao/encerrados.aspx'], conc: /iades\.com\.br\/inscricao\/[^?#]*ProcessoSeletivo/i },
};
const INTERESSE = /enam|enac|fiscal|fazenda|sefaz|receita (federal|estadual)|\brfb|tribunal de contas|\btc[eum]|controladoria|\bcg[eu]|cart[oó]rio|notari|\bnot[aá]ri|serventia|delega[cç][aã]o de|\biss\b|auditor|c[aâ]mara|senado|assembleia|legislativ|pol[ií]cia|pol[ií]cia civil|\bpc[\s_-]?[a-z]{2}\b|delegad|escriv|investigador|inspetor de pol|agente de pol|oficial (investigador|de pol)|tribunal|\btj[\s_-]?[a-z]{2}\b|\btrf|\btrt|\btre[\s_-]?[a-z]{2}|\btse\b|\bstj\b|\bstf\b|\btst\b|\bstm\b|minist[eé]rio p[uú]blico|\bmp[\s_-]?[a-z]{2}\b|\bmpu\b|\bmpf\b|promotor|defensoria|\bdp[eu][\s_-]?[a-z]{0,2}\b|defensor|procuradoria|\bpge[\s_-]?[a-z]{2}|procurador|magistratura|juiz|juiz substituto|prefeitura (de|do|da) (s[aã]o paulo|rio de janeiro|belo horizonte|salvador|fortaleza|recife|curitiba|porto alegre|manaus|bel[eé]m|goi[aâ]nia|bras[ií]lia|campinas|florian[oó]polis|vit[oó]ria|natal|jo[aã]o pessoa|macei[oó]|aracaju|teresina|s[aã]o lu[ií]s|cuiab[aá]|campo grande|porto velho|rio branco|macap[aá]|boa vista|palmas)|unificado|\bcnu\b|pol[ií]cia federal|\bpf\b|\bprf\b|receita federal|\binss\b|\bagu\b|\bcgu\b|\btcu\b|tribunal de contas/i;
const isPdf = u => /\.pdf(\?|$)/i.test(u) || /cdn\.cebraspe\.org\.br\/.+\/arquivos\//i.test(u);
const sel = (process.argv[2] || '').split(',').filter(Boolean);

const browser = await chromium.launch();
const ctx = await browser.newContext({ userAgent: 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/124 Safari/537.36 CentralConcurseira/1.0' });
const page = await ctx.newPage();
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function links(url) {
  try {
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 45000 });
    await page.waitForTimeout(1500);
    for (let i = 0; i < 6; i++) { await page.mouse.wheel(0, 4000); await page.waitForTimeout(300); }
    return await page.evaluate(() => [...document.querySelectorAll('a[href]')].map(a => ({ u: a.href, t: (a.innerText || a.title || '').replace(/\s+/g, ' ').trim().slice(0, 200), c: (a.closest('li,tr,article,div') || a).innerText.replace(/\s+/g, ' ').trim().slice(0, 300) })));
  } catch (e) { console.log('  falhou ' + url + ': ' + e.message); return []; }
}
const out = [];
for (const [b, B] of Object.entries(BANCAS)) {
  if (sel.length && !sel.includes(b)) continue;
  console.log('== ' + b);
  const conc = new Map(); (B.fixos || []).forEach(u => conc.set(u, { u, t: 'exame tribunal', c: '' }));
  for (const s of B.seeds) {
    const L = await links(s);
    console.log(`  ${s}: ${L.length} links`);
    L.forEach(l => { if (B.conc.test(l.u.replace(/[#?].*$/, (m) => m.startsWith('?concurso') || m.startsWith('?page') ? m : '')) || B.conc.test(l.u)) { const k = l.u; if (!conc.has(k)) conc.set(k, l); } });
    await sleep(1500);
  }
  const alvo = [...conc.values()].filter(l => INTERESSE.test(l.t + ' ' + l.c + ' ' + l.u));
  console.log(`  ${conc.size} concursos, ${alvo.length} de interesse`);
  for (const l of alvo.slice(0, 400)) {
    const L = await links(l.u);
    const pdfs = L.map(x => { const m = x.u.match(/[?&]file=([^&]+)/); return m ? { t: x.t, u: decodeURIComponent(m[1]) } : x; }).filter(x => isPdf(x.u)).map(x => ({ t: x.t, u: x.u }));
    const titulo = await page.title().catch(() => '');
    const h = await page.evaluate(() => (document.querySelector('h1,h2') || {}).innerText || '').catch(() => '');
    out.push({ banca: b, pagina: l.u, titulo: (h || titulo || l.t).replace(/\s+/g, ' ').trim(), lista: l.t, pdfs });
    await sleep(300);
  }
  fs.mkdirSync('catalogo-descoberta', { recursive: true });
  fs.writeFileSync('catalogo-descoberta/achados.json', JSON.stringify(out, null, 1));
}
await browser.close();
console.log('total', out.length);
