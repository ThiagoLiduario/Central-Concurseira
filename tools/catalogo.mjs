// Monta a biblioteca de editais (catalogo/) a partir de catalogo/fontes.json.
// Baixa cada PDF, extrai o texto e lê com o mesmo leitor do app (index.html), separando por cargo.
// Uso (no GitHub Actions): node tools/catalogo.mjs [--force] [--only=id1,id2]
import { chromium } from 'playwright';
import { polir, vocabulario } from './polir.mjs';
import http from 'node:http';
import { nomeCargo, nomeMateria } from './nome_cargo.mjs';
import { lerNovo } from './ler.mjs';
import { questoes } from './questoes.mjs';
import { marca } from './marca.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { poeNotas, confereEtapas } from './notas.mjs';
import crypto from 'node:crypto';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const OUT = path.join(ROOT, 'catalogo');
const TXT = path.join(ROOT, 'catalogo-textos'); // vai como artefato, não para o repositório
const args = process.argv.slice(2);
const FORCE = args.includes('--force');
// --textos=pasta: relê textos já extraídos (de uma rodada anterior) em vez de baixar os PDFs de novo
const TX = (args.find(a => a.startsWith('--textos=')) || '').slice(9);
const ONLY = (args.find(a => a.startsWith('--only=')) || '').slice(7).split(',').filter(Boolean);
fs.mkdirSync(path.join(OUT, 'editais'), { recursive: true });
fs.mkdirSync(TXT, { recursive: true });

const fontes = JSON.parse(fs.readFileSync(path.join(OUT, 'fontes.json'), 'utf8'));
// datas que mudaram por retificação (tools/datas.mjs); o que foi escrito à mão em fontes.json vale mais
try { const R = JSON.parse(fs.readFileSync(path.join(OUT, 'retificacoes.json'), 'utf8')).mudou; for (const F of fontes) for (const k of ['prova', 'insc']) if (R[F.id] && R[F.id][k] && !F[k]) F[k] = R[F.id][k]; } catch {}
const UA = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36 CentralConcurseira/1.0 (+https://centralconcurseira.com.br/)';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const hash = s => crypto.createHash('sha1').update(s).digest('hex').slice(0, 12);

async function baixar(url) {
  let last;
  for (let t = 0; t < 5; t++) {
    try {
      const r = await fetch(url, { headers: { 'User-Agent': UA, 'Accept': 'application/pdf,*/*' }, redirect: 'follow', signal: AbortSignal.timeout(90000) });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const b = Buffer.from(await r.arrayBuffer());
      if (b.slice(0, 5).toString() !== '%PDF-') throw new Error('não é PDF (' + (r.headers.get('content-type') || '?') + ')');
      return b;
    } catch (e) { last = e; await sleep(8000 * (t + 1)); }
  }
  throw last;
}

// servidor local para abrir o app
const srv = http.createServer((q, s) => {
  const f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0]).replace(/^\/+/, '') || 'index.html');
  fs.readFile(f, (e, d) => { if (e) { s.writeHead(404); s.end(); } else { s.writeHead(200); s.end(d); } });
}).listen(8799);

const browser = await chromium.launch();
const page = await browser.newPage();
page.on('pageerror', e => console.log('  [página] ' + e.message));
await page.goto('http://127.0.0.1:8799/index.html');
await page.waitForFunction(() => window.__cc && window.__cc.parseEdital);

// versão do leitor: muda quando o código de leitura do app muda (relê tudo)
const IDX = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const LEITOR = hash(IDX.slice(IDX.indexOf('function cpClean'), IDX.indexOf('let CAT=null;')));
// fonte só com a página do concurso: abre a página e escolhe o edital de abertura
async function pdfDaPagina(url) {
  const pg = await browser.newPage();
  try {
    await pg.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 }); await pg.waitForTimeout(2500);
    for (let i = 0; i < 6; i++) { await pg.mouse.wheel(0, 4000); await pg.waitForTimeout(300); }
    const L = await pg.evaluate(() => [...document.querySelectorAll('a[href]')].map(a => ({ u: a.href, t: (a.innerText || a.title || '').replace(/\s+/g, ' ').trim() })));
    const sc = p => { const t = p.t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(), u = decodeURIComponent(p.u).toLowerCase(); let s = 0;
      if (!/\.pdf(\?|$)/i.test(p.u) && !/cdn\.cebraspe\.org\.br\/.+\/arquivos\//i.test(p.u)) return -999;
      if (/abertura/.test(t)) s += 50; if (/^edital( \(retificad| de abertura|$| n.{0,5}0?1(\/\d{4})?( |$))/.test(t)) s += 40; if (/(ed|edital)_?0?1_|abertura/.test(u)) s += 15;
      if (/atualizad|consolidad|compilad|retificad/.test(t)) s += 12; if (/libras/.test(t)) s -= 8;
      if (/reabertura|prorroga|retificacao d|resultado|convoca|gabarito|comunicado|impugna|sessao|homolog|termo|aviso|cronograma|demanda|prova/.test(t)) s -= 100; return s; };
    const best = L.map(p => ({ ...p, s: sc(p) })).sort((a, b) => b.s - a.s)[0];
    if (!best || best.s <= 0) throw new Error('edital de abertura não encontrado na página');
    return best.u;
  } finally { await pg.close(); }
}
const DO = { AC: 'do Acre', AL: 'de Alagoas', AM: 'do Amazonas', AP: 'do Amapá', BA: 'da Bahia', CE: 'do Ceará', DF: 'do Distrito Federal', ES: 'do Espírito Santo', GO: 'de Goiás', MA: 'do Maranhão', MG: 'de Minas Gerais', MS: 'de Mato Grosso do Sul', MT: 'de Mato Grosso', PA: 'do Pará', PB: 'da Paraíba', PE: 'de Pernambuco', PI: 'do Piauí', PR: 'do Paraná', RJ: 'do Rio de Janeiro', RN: 'do Rio Grande do Norte', RO: 'de Rondônia', RR: 'de Roraima', RS: 'do Rio Grande do Sul', SC: 'de Santa Catarina', SE: 'de Sergipe', SP: 'de São Paulo', TO: 'do Tocantins' };
// impressão digital de cada texto lido: é por ela que o app reconhece o edital que a pessoa envia
let MARCAS = {}; try { MARCAS = JSON.parse(fs.readFileSync(path.join(OUT, 'marcas.json'), 'utf8')); } catch {}
const relatorio = [];
const idx = [];
// leitura com o leitor novo: matérias e assuntos vêm de lá; questões e valor, do quadro do edital
async function novo(F, texto, dest, urls, sig) {
  let velho = null; try { velho = JSON.parse(fs.readFileSync(dest, 'utf8')); } catch {}
  const { cargos, sobrou } = lerNovo(F, texto, velho); if (sobrou.length) console.log('  sem par: ' + sobrou.join(' | '));
  if (!cargos.length || cargos.every(c => c.discs.length < 2)) throw new Error('nenhum cargo de interesse ou conteúdo programático não reconhecido');
  const banca = F.banca || (velho && velho.banca) || await page.evaluate(t => window.__cc.lerEdital(t).banca, texto) || '';
  await questoes(F, texto, cargos, banca, page);
  for (const c of cargos) { const Q = (F.qs || []).find(q => new RegExp(q[0], 'i').test(c.nome)); if (Q && c.discs.every(d => Q[2].some(x => new RegExp(x[0], 'i').test(d.nome)))) { c.discs.forEach(d => { d.q = Q[2].find(x => new RegExp(x[0], 'i').test(d.nome))[1]; }); c.qo = Q[1]; } }
  for (const [r, v] of F.val || []) for (const c of cargos) for (const d of c.discs) if (new RegExp(r, 'i').test(d.nome)) { if (v > 1) d.v = v; else delete d.v; }
  const dt = await page.evaluate(t => window.__cc.edDatas(t), texto), CC = [];
  for (const c of cargos) { const d = cargos.length > 1 ? await page.evaluate(([t, n]) => window.__cc.edDatas(t, n), [texto, c.nome]) : dt, pv = F.prova || (velho && velho.prova) || dt.prova; CC.push({ nome: c.nome, ...(c.qo ? { qo: c.qo } : {}), ...(c.qo && F.pwa ? { pwa: F.pwa } : {}), ...(c.qo && F.pwv ? { pwv: F.pwv } : {}), ...(c.qo && F.pwi ? { pwi: 1 } : {}), ...(d.prova && d.prova !== pv && !F.prova ? { prova: d.prova } : {}), discs: c.discs.map(({ g, ...d }) => ({ nome: d.nome, q: d.q || 10, ...(d.v ? { v: d.v } : {}), topicos: d.topicos })) }); }
  const ano = F.ano || (velho && velho.ano) || +((texto.slice(0, 6000).match(/edital\s+n[º°o.]*\s*\d+\s*\/\s*(20[12]\d)/i) || texto.slice(0, 6000).match(/\b(20[12]\d)\b/) || [])[1] || 0);
  return { id: F.id, sig, lv: 2, orgao: F.orgao, sigla: F.sigla || '', uf: F.uf || '', area: (velho && velho.area) || F.area, ano, banca, status: F.status || 'ultimo', fonte: urls, pagina: F.pagina || '', insc: F.insc || (velho && velho.insc) || dt.insc || '', prova: F.prova || (velho && velho.prova) || dt.prova || '', cargos: CC, lido: new Date().toISOString().slice(0, 10) };
}
for (const F of fontes) {
  if (F.fora || ONLY.length && !ONLY.includes(F.id)) { continue; } // fora: edital conhecido que não dá para ler direito (muitas especialidades misturadas)
  const dest = path.join(OUT, 'editais', F.id + '.json');
  let urls = [].concat(F.url || []);
  // `ler`: lido com o leitor novo (tools/leitor.js), com os ajustes de cada edital. A versão do leitor não entra na conta:
  // a leitura foi conferida e só muda quando alguém mexe em `ler`, em `v` ou no endereço (ou com --force).
  const sig = F.ler ? hash(JSON.stringify([2, urls, F.ler, F.nome || '', F.pagina || '', F.v || 0, F.qs || 0, F.val || 0, ...(F.tot ? [F.tot] : []), ...(F.quad ? [F.quad] : [])])) : hash(JSON.stringify([urls, F.cargos || [], F.filtro || '', F.nome || '', F.pagina || '', F.v || 0, ...(F.guia ? [F.guia] : []), ...(F.qs || F.tira ? [F.qs || 0, F.tira || 0] : []), LEITOR]));
  // `monta`: concurso com regulamento publicado e edital ainda não. As matérias são as do regulamento; os assuntos vêm de editais já lidos,
  // [matéria, [[edital, matéria de lá, só estes, menos estes, prefixo], ...], [assuntos a mais]]. `reg` diz de que documento é a regra
  if (F.monta) {
    const S2 = hash(JSON.stringify([3, urls, F.monta, F.quad || 0, F.qs || 0, F.nome, F.pagina || '', F.reg, F.v || 0]));
    try { if (!FORCE && !ONLY.length && JSON.parse(fs.readFileSync(dest, 'utf8')).sig === S2) continue; } catch {}
    const discs = F.monta.map(([nome, de, mais]) => { const T = de.flatMap(([id, mat, so, sem, pre]) => { const D = JSON.parse(fs.readFileSync(path.join(OUT, 'editais', id + '.json'), 'utf8')).cargos.flatMap(c => c.discs).find(d => d.nome === mat); if (!D) throw new Error(`${F.id}: ${id} não tem ${mat}`); const L = D.topicos.filter(t => (!so || new RegExp(so, 'i').test(t)) && !(sem && new RegExp(sem, 'i').test(t))); if (!L.length) throw new Error(`${F.id}: nada de ${mat} em ${id}`); return L.map(t => (pre || '') + t); }); return { nome, topicos: [...new Set([...T, ...(mais || [])])] }; });
    const c = { nome: F.nome, discs }; if (F.qs) { const Q = F.qs[0]; c.discs.forEach(d => { const m = Q[2].find(x => new RegExp(x[0], 'i').test(d.nome)); if (!m) throw new Error('qs: faltou ' + d.nome); d.q = m[1]; }); c.qo = Q[1]; } else await questoes(F, '', [c], F.banca || '', page);
    const ed = poeNotas({ id: F.id, sig: S2, lv: 2, orgao: F.orgao, sigla: F.sigla || '', uf: F.uf || '', area: F.area, ano: F.ano, banca: F.banca || '', status: 'ultimo', reg: F.reg, fonte: urls, pagina: F.pagina || '', insc: '', prova: '', cargos: [{ nome: c.nome, ...(c.qo ? { qo: c.qo } : {}), ...(F.pwa ? { pwa: F.pwa } : {}), reg: F.reg, discs: c.discs.map(d => ({ nome: d.nome, q: d.q || 10, topicos: d.topicos })) }], lido: new Date().toISOString().slice(0, 10) });
    fs.writeFileSync(dest, JSON.stringify(ed).normalize('NFC')); console.log(`• ${F.id} montado: ${c.discs.length} disc/${c.discs.reduce((a, d) => a + d.topicos.length, 0)} tóp ${c.qo || ''}`); continue;
  }
  if (F.fixo && fs.existsSync(dest) && !TX) continue; // texto do PDF fora de ordem: montado à mão, o robô não relê
  if (!FORCE && fs.existsSync(dest)) {
    // o edital não mudou: só leva as datas e a página que foram corrigidas em fontes.json (retificação de cronograma)
    try { const old = JSON.parse(fs.readFileSync(dest, 'utf8')); if (old.sig === sig) { const K = ['insc', 'prova', 'pagina'].filter(k => F[k] && old[k] !== F[k]); if (K.length) { K.forEach(k => { old[k] = F[k]; }); if (K.includes('prova')) old.cargos.forEach(c => { delete c.prova; }); fs.writeFileSync(dest, JSON.stringify(old).normalize('NFC')); console.log('datas: ' + F.id + ' ' + K.map(k => old[k]).join(' ')); } continue; } } catch {}
  }
  process.stdout.write(`• ${F.id} … `);
  try {
    let texto = '';
    const local = TX && path.join(TX, F.id + '.txt');
    if (local && !fs.existsSync(local)) { console.log('sem texto local'); continue; }
    if (local) { texto = fs.readFileSync(local, 'utf8'); if (!urls.length) try { urls = [].concat(JSON.parse(fs.readFileSync(dest, 'utf8')).fonte || []); } catch {} }
    else {
      if (!urls.length && F.pagina) urls = [await pdfDaPagina(F.pagina)];
      if (!urls.length) throw new Error('sem endereço');
      for (const u of urls) {
        const pdf = await baixar(u);
        texto += await page.evaluate(async b64 => {
          const bin = Uint8Array.from(atob(b64), c => c.charCodeAt(0));
          return await window.__cc.pdfText(bin);
        }, pdf.toString('base64'));
        texto += '\n';
        await sleep(1500);
      }
    }
    fs.writeFileSync(path.join(TXT, F.id + '.txt'), texto);
    if (texto.replace(/\s/g, '').length < 2000) throw new Error('PDF sem texto (escaneado?)');
    if (F.tx) { console.log('só o texto, para conferir antes de entrar na biblioteca'); continue; } // tx: edital em preparo, ainda fora do site
    MARCAS[F.id] = marca(texto).map(x => x.toString(36)).join(' ');
    if (F.ler) { const ed = confereEtapas(poeNotas(await novo(F, texto, dest, urls, sig)), texto); fs.writeFileSync(dest, JSON.stringify(ed).normalize('NFC')); const m = `${ed.cargos.length} cargos: ` + ed.cargos.slice(0, 4).map(c => `${c.nome} ${c.discs.length} disc/${c.discs.reduce((a, d) => a + d.topicos.length, 0)} tóp${c.qo ? ' ' + c.qo : ''}`).join(' | '); console.log('ok ' + m); relatorio.push(`OK   ${F.id} · ${m}`); continue; }
    const ini = texto.slice(0, 6000);
    let area = F.area, nome = F.nome, filtro = F.filtro;
    const mj = ini.match(/ju[ií]z(a)?\s+(de\s+direito\s+|federal\s+|do\s+trabalho\s+)?substitut/i);
    if (mj && area === 'tribunal') { area = 'magistratura'; filtro = 'juiz'; nome = /federal/i.test(mj[0]) ? 'Juiz Federal Substituto' : /trabalho/i.test(mj[0]) ? 'Juiz do Trabalho Substituto' : 'Juiz de Direito Substituto'; }
    const ano = F.ano || +((ini.match(/edital\s+n[º°o.]*\s*\d+\s*\/\s*(20[12]\d)/i) || ini.match(/\b(20[12]\d)\b/) || [])[1] || 0);
    texto = texto.replace(/[\ue000-\uf8ff]/g, ' '); // marcadores de lista de fontes de símbolos
    if (F.corta) texto = texto.replace(new RegExp(F.corta, 'gm'), '\n'); // trecho repetido que não é conteúdo
    // leitura guiada: fontes.json diz onde começa e termina cada cargo e quais são as matérias (com o número de questões do quadro)
    const marcos = F.guia && F.guia.flatMap(G => (G.partes || [G]).flatMap(p => [].concat(p.de, p.ate || [], p.mat.map(m => { const [n, , re] = [].concat(m); return '^\\s*' + (re || n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+')); }))));
    const limpo = F.guia && await page.evaluate(([t, R]) => { const r = R.map(x => new RegExp(x, 'i')); return window.__cc.cpClean(t, l => r.some(x => x.test(l))); }, [F.guia.flatMap(G => (G.partes || [G]).flatMap(p => p.mat.map(m => [].concat(m)[0]))).reduce((t, n) => t.replace(new RegExp('([.;)])\\s+(' + [n, n.toUpperCase()].map(z => z.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+')).join('|') + ')\\s*:', 'g'), (_, a, b) => a + '\n' + b.replace(/\s+/g, ' ') + ':'), texto), marcos]);
    const guiada = F.guia && F.guia.map(G => { const D = [];
      for (const Pt of G.partes || [G]) { // de: um ou mais trechos procurados em sequência; total: questões do bloco, divididas por igual
        let i0 = -1; for (const r of [].concat(Pt.de)) { i0 = limpo.findIndex((l, i) => i > i0 && new RegExp(r, 'i').test(l)); if (i0 < 0) throw new Error('guia: não achei ' + r); }
        const i1 = Pt.ate ? limpo.findIndex((l, i) => i > i0 && new RegExp(Pt.ate, 'i').test(l)) : -1, T = limpo.slice(i0, i1 > 0 ? i1 : limpo.length), P = []; let k = 0;
        for (const m of Pt.mat) { const [n, q, re, lista] = [].concat(m), r = new RegExp('^\\s*' + (re || n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+')) + (Pt.total ? '\\s*:\\s*' : '\\s*[:.–-]?\\s*'), 'i'), j = T.findIndex((l, i) => i >= k && r.test(l)); if (j < 0) throw new Error('guia: não achei ' + n); P.push([n, q, j, r, lista]); k = j + 1; }
        P.forEach(([n, q, j, r, lista], i) => D.push({ nome: n, lista, val: Pt.valor, q: q || (Pt.total ? Math.round(2 * Pt.total / P.length) / 2 : 0), corpo: T.slice(j, i + 1 < P.length ? P[i + 1][2] : T.length).join('\n').replace(r, '') }));
      }
      return { nome: G.nome, qo: G.qo || G.partes && G.partes.some(p => p.total) ? 'igual' : D.every(d => d.q) ? 'edital' : '', discs: D }; });
    const res = guiada ? { banca: F.banca, cargos: await page.evaluate(C => C.map(c => ({ nome: c.nome, qo: c.qo, discs: c.discs.map(d => ({ nome: d.nome, q: d.q || 10, ...(d.val ? { val: d.val } : {}), topicos: d.lista || window.__cc.cpTopics(window.__cc.cpClean(d.corpo).join('\n').replace(/^\d+ quest[õo]es[^:\n]*:\s*/i, '').replace(/\s*BLOCO [IVX]+\s*[:–-][\s\S]*$/, '')) })) })), guiada) } : F.radar ? await page.evaluate(([t, so]) => { const r = window.__cc.lerEdital(t); const c = r.cargos.filter(x => so.includes(x.nome)); return { banca: r.banca, cargos: c.length ? c : r.cargos.slice(0, 1) }; }, [texto, F.so || []]) : await page.evaluate(([t, cargos, o]) => window.__cc.lerCatalogo(t, cargos, o), [texto, F.cargos || [], { filtro, nome }]);
    // leitura fraca: tenta de novo com o outro leitor e fica com a melhor
    if (!guiada && res.cargos.length === 1) res.cargos[0].discs = await page.evaluate(([t, d, tit]) => tit ? window.__cc.lerTit(t) : window.__cc.edMelhor(t, d), [texto, res.cargos[0].discs, !!F.tit]); // tit: escolhido à mão
    if (!guiada) for (const c of res.cargos) { c.discs = await page.evaluate(d => window.__cc.edLimpa(d), c.discs); if (await page.evaluate(d => window.__cc.edRuim(d), c.discs)) { const alt = await page.evaluate(([t, n]) => { const r = window.__cc.lerEdital(t, n).cargos[0], p = window.__cc.edLimpa(window.__cc.parseEdital(t).discs); return [r ? r.discs : [], p].sort((a, b) => window.__cc.edNota(b) - window.__cc.edNota(a))[0]; }, [texto, c.nome]); if (await page.evaluate(([a, b]) => window.__cc.edNota(a) > window.__cc.edNota(b) && !window.__cc.edRuim(a), [alt, c.discs])) c.discs = alt; } }
    // título que não é nome de matéria (sigla, nome de gente, lei solta) volta para dentro da matéria anterior
    const ehMat = /direito|legisl|process|pena[li]|humanos|portugu|l[óo]gic|matem|inform|medicina|crimin|contab|admin|or[çc]ament|finan|econ[ôo]m|estat|audit|[ée]tica|hist[óo]ria|geogr|atualid|instituc|tutela|sociolog|filosof|psicolog|human[íi]st|ingl|espanh|estrang|tecnolog|dados|digital|discrim|pragmat|teoria|difus|coletiv|consumidor|crian|idoso|defici|urban|ambient|eleitor|previd|trabalh|tribut|notar|registr|gest[ãa]o|controle|pol[íi]tica|seguran|regimento|normas|estatuto|princ[íi]p|arquiv|f[íi]sica|qu[íi]mica|biolog|forense|redes|banco|software|sistemas|engenh|obras|execu|conhecimentos|realidade|racioc|proje|governan|infra|sa[úu]de|social|jur[íi]d|g[êe]nero|racial|constitu|respons|atos|contrat|servi[çc]|l[íi]ngua|legal|comunica|comput|intelig|linguag|recursos|com[ée]rcio|transit|tr[âa]nsito|sustent|media[çc]|direitos|agr[áa]ri|sanit|bem-estar|\blei\b|c[óo]digo/i;
    if (!guiada && ['magistratura', 'mp', 'defensoria', 'procuradoria', 'policia', 'cartorio', 'municipio', 'tribunal'].includes(area)) for (const c of res.cargos) c.discs = c.discs.reduce((o, d) => { if (o.length && d.topicos.length < 60 && !ehMat.test(d.nome)) o[o.length - 1].topicos.push(...d.topicos); else o.push(d); return o; }, []);
    // nome que começa em minúscula é resto de frase, não matéria
    if (!guiada) for (const c of res.cargos) c.discs = c.discs.reduce((o, d) => { if (o.length && /^[a-zà-ÿ]/.test(d.nome)) o[o.length - 1].topicos.push(...d.topicos); else o.push({ ...d, nome: d.nome.replace(/^Conhecimentos (Complementares|Espec[íi]ficos|B[áa]sicos|Gerais) (?=[A-ZÀ-Ý])/, '') }); return o; }, []);
    if (F.tira) res.cargos = res.cargos.filter(c => !new RegExp(F.tira, 'i').test(c.nome));
    // qs: números conferidos à mão no quadro do edital, [cargo, origem, [[matéria, questões], ...]]
    for (const c of res.cargos) { const Q = (F.qs || []).find(q => new RegExp(q[0], 'i').test(c.nome)); if (!Q) continue; c.discs.forEach(d => { const m = Q[2].find(x => new RegExp(x[0], 'i').test(d.nome)); if (!m) throw new Error('qs: faltou ' + d.nome); d.q = m[1]; }); c.qo = Q[1]; }
    // número de questões por matéria: quadro do edital, ou o que foi conferido à mão em fontes.json (qs)
    for (const c of res.cargos) { if (c.qo) continue; const r = await page.evaluate(([t, d, n, b, a]) => { const o = window.__cc.edPesos(t, d, n, b, a); return [o, d]; }, [texto, c.discs, c.nome, F.banca || res.banca, area]); c.discs = r[1]; if (r[0]) c.qo = r[0]; }
    // valor da questão de cada parte: o que o edital diz, ou `valor` na guia; `semvalor` desliga onde a leitura não separa as partes
    if (F.semvalor) {} else for (const c of res.cargos) c.discs = c.discs.some(d => d.val) ? c.discs.map(({ val, ...d }) => val > 1 ? { ...d, v: val } : d) : await page.evaluate(([t, d, n]) => { window.__cc.edValor(t, d, n); return d; }, [texto, c.discs, c.nome]);
    // val: valor da questão conferido à mão, [[matéria, valor], ...]
    for (const [r, v] of F.val || []) for (const c of res.cargos) for (const d of c.discs) if (new RegExp(r, 'i').test(d.nome)) { if (v > 1) d.v = v; else delete d.v; }
    if (!res.cargos.length || res.cargos.every(c => c.discs.length < 2)) throw new Error('nenhum cargo de interesse ou conteúdo programático não reconhecido');
    res.cargos = res.cargos.filter(c => c.discs.length >= 2);
    for (const c of res.cargos) c.discs = c.discs.reduce((o, d) => { const n = nomeMateria(d.nome); if (!n && o.length) o[o.length - 1].topicos.push(...d.topicos); else o.push({ ...d, nome: n || d.nome }); return o; }, []);
    // nomes curtos e bem escritos; `nomes` vale quando o edital quebra o nome no meio
    const nomeLido = res.cargos.map(c => c.nome); if (!guiada) res.cargos.forEach((c, i) => { c.nome = (F.nomes || [])[i] || nomeCargo(c.nome); });
    const dt = await page.evaluate(t => window.__cc.edDatas(t), texto);
    const ed = { id: F.id, sig, orgao: F.orgao, sigla: F.sigla || '', uf: F.uf || '', area, ano, banca: F.banca || res.banca || '', status: F.status || 'ultimo', fonte: urls, pagina: F.pagina || '', insc: F.insc || dt.insc || '', prova: F.prova || dt.prova || '', cargos: await Promise.all(res.cargos.map(async (c, i) => { const d = res.cargos.length > 1 ? await page.evaluate(([t, n]) => window.__cc.edDatas(t, n), [texto, nomeLido[i]]) : dt; return d.prova && d.prova !== dt.prova && !F.prova ? { ...c, prova: d.prova } : c; })), lido: new Date().toISOString().slice(0, 10) };
    fs.writeFileSync(dest, JSON.stringify(confereEtapas(poeNotas(ed), texto)).normalize('NFC'));
    const resumo = ed.cargos.map(c => `${c.nome}: ${c.discs.length} disc/${c.discs.reduce((a, d) => a + d.topicos.length, 0)} tóp/${c.discs.reduce((a, d) => a + (+d.q || 0), 0)}q`).join(' | ');
    console.log('ok ' + resumo);
    relatorio.push(`OK   ${F.id} · ${resumo}`);
  } catch (e) {
    console.log('ERRO ' + e.message);
    if (!/fetch failed|HTTP \d|timeout|aborted|não é PDF/i.test(e.message) && fs.existsSync(dest)) fs.unlinkSync(dest); // leitura errada sai; falha de rede mantém a anterior
    relatorio.push(`ERRO ${F.id} · ${e.message}`);
  }
}
// índice leve com tudo o que já foi lido; datas só dos concursos recentes (o app decide se está aberto)
const limite = new Date(Date.now() - 60 * 864e5).toISOString().slice(0, 10);
const ARQ = fs.readdirSync(path.join(OUT, 'editais')).filter(f => f.endsWith('.json')).sort();
const VOC = vocabulario(ARQ.flatMap(f => { try { return [JSON.parse(fs.readFileSync(path.join(OUT, 'editais', f), 'utf8'))]; } catch { return []; } }));
for (const f of ARQ) {
  try {
    const e = JSON.parse(fs.readFileSync(path.join(OUT, 'editais', f), 'utf8'));
    if (!fontes.some(F => F.id === e.id && !F.fora)) { fs.unlinkSync(path.join(OUT, 'editais', f)); continue; }
    const lim = polir(e.lv === 2 || fontes.find(F => F.id === e.id).guia ? e.cargos : await page.evaluate(cs => cs.map(c => ({ ...c, discs: window.__cc.edLimpa(c.discs) })), e.cargos), VOC);
    if (JSON.stringify(lim) !== JSON.stringify(e.cargos)) { e.cargos = lim; fs.writeFileSync(path.join(OUT, 'editais', f), JSON.stringify(e).normalize('NFC')); }
    idx.push({ id: e.id, orgao: e.orgao, sigla: e.sigla, uf: e.uf, area: e.area, ano: e.ano, banca: e.banca, status: e.status, ...(e.reg ? { reg: e.reg } : {}), ...(e.lv === 2 ? { lv: 2 } : {}), ...(e.prova >= limite ? { prova: e.prova } : {}), ...(e.insc >= limite ? { insc: e.insc } : {}), cargos: await Promise.all(e.cargos.map(async c => ({ nome: c.nome, ...((e.lv === 2 ? c.discs.length < 3 || c.discs.reduce((a, d) => a + d.topicos.length, 0) < 15 : await page.evaluate(d => window.__cc.edRuim(d), c.discs)) ? { fr: 1 } : {}), ...(c.prova >= limite ? { prova: c.prova } : {}), nd: c.discs.length, nt: c.discs.reduce((a, d) => a + d.topicos.length, 0) }))) });
    // concurso unificado (TSE com os TREs, MPU com o MPDFT): a mesma prova aparece em cada órgão, com `un` dizendo de onde veio
    for (const v of fontes.find(F => F.id === e.id).vale || []) { const u = v === 'MPDFT' ? 'DF' : v.slice(-2); idx.push({ ...idx.find(x => x.id === e.id && !x.un), sigla: v, uf: u, orgao: v === 'MPDFT' ? 'Ministério Público do Distrito Federal e Territórios' : /^Cart/.test(v) ? 'Tribunal de Justiça ' + DO[u] + ', Cartórios' : 'Tribunal Regional Eleitoral ' + DO[u], un: e.sigla }); }
  } catch {}
}
// só os concursos com prova ou inscrição pela frente: o app confere uma vez por dia e avisa quem tem aquele concurso no plano
const HJ = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Sao_Paulo' }).format(new Date()), DT = {};
for (const e of idx) {
  const c = {}; e.cargos.forEach((x, i) => { if (x.prova >= HJ) c[i] = x.prova; });
  if (!(e.prova >= HJ || e.insc >= HJ || Object.keys(c).length)) continue;
  let u = ''; try { u = JSON.parse(fs.readFileSync(path.join(OUT, 'editais', e.id + '.json'), 'utf8')).pagina || ''; } catch {}
  DT[e.id] = { ...(e.prova >= HJ ? { p: e.prova } : {}), ...(e.insc >= HJ ? { i: e.insc } : {}), ...(Object.keys(c).length ? { c } : {}), ...(u ? { u } : {}) };
}
fs.writeFileSync(path.join(OUT, 'datas.json'), JSON.stringify(DT));
fs.writeFileSync(path.join(OUT, 'marcas.json'), '{\n' + Object.keys(MARCAS).filter(k => idx.some(e => e.id === k)).sort().map(k => JSON.stringify(k) + ':' + JSON.stringify(MARCAS[k])).join(',\n') + '\n}\n');
fs.writeFileSync(path.join(OUT, 'index.json'), JSON.stringify({ atualizado: new Date().toISOString().slice(0, 10), editais: idx }).normalize('NFC'));
fs.writeFileSync(path.join(TXT, '_relatorio.txt'), relatorio.join('\n') + '\n');
console.log(`\n${idx.length} editais no índice.`);
await browser.close();
srv.close();
