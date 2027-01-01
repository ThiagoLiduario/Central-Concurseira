// Radar de concursos: olha todo dia as páginas públicas das bancas, encontra concursos de carreiras jurídicas e policiais, lê o edital com o
// mesmo leitor do app e, se a leitura passar no controle de qualidade, coloca na biblioteca.
// O que não deu para ler entra em catalogo/radar.json só com órgão, datas e endereço oficial.
import { lerNovo } from './ler.mjs';
import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..'), CAT = path.join(ROOT, 'catalogo');
const DUMP = path.join(ROOT, 'radar-bastidores'); fs.mkdirSync(DUMP, { recursive: true });
const J = (f, d) => { try { return JSON.parse(fs.readFileSync(path.join(CAT, f), 'utf8')); } catch { return d; } };
const fontes = J('fontes.json', []), radar = J('radar.json', { visto: {}, itens: [] });
const HOJE = new Date().toISOString().slice(0, 10), dias = n => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10);
const FIM = Date.now() + (+(process.argv[2] || 45)) * 60e3;
const UA = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36 CentralConcurseira/1.0';
const sleep = ms => new Promise(r => setTimeout(r, ms)), deac = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, ''), low = s => deac(s).toLowerCase().replace(/\s+/g, ' ').trim();

const BANCAS = {
  Cebraspe: { seeds: ['https://www.cebraspe.org.br/concursos/inscricoes-abertas', 'https://www.cebraspe.org.br/concursos/novos', 'https://www.cebraspe.org.br/concursos/em-andamento'], conc: /cebraspe\.org\.br\/concursos\/[a-z0-9_]+$/i },
  FGV: { seeds: ['https://conhecimento.fgv.br/concursos'], conc: /conhecimento\.fgv\.br\/(concursos?|exames)\/[a-z0-9._\/-]+$|conhecimento\.fgv\.br\/[a-z]+\d+$/i },
  FCC: { seeds: ['https://www.concursosfcc.com.br/concursoInscricaoAberta.html', 'https://www.concursosfcc.com.br/concursoNovo.html', 'https://www.concursosfcc.com.br/concursoAndamento.html'], conc: /concursosfcc\.com\.br\/concursos\/[a-z0-9]+\/index\.html/i },
  Vunesp: { seeds: ['https://www.vunesp.com.br/'], conc: /vunesp\.com\.br\/[A-Z]{3,6}\d{4}$/ },
  'Instituto AOCP': { seeds: ['https://www.institutoaocp.org.br/concursos', 'https://www.institutoaocp.org.br/'], conc: /institutoaocp\.org\.br\/concursos?\/[a-z0-9-]*\d+/i },
  IBFC: { seeds: ['https://www.ibfc.org.br/', 'https://concursos.ibfc.org.br/'], conc: /ibfc\.org\.br\/[^?#]*(concurso|informacoes)[^?#]*\d+/i },
  Idecan: { seeds: ['https://idecan.org.br/', 'https://idecan.selecao.net.br/'], conc: /idecan\.[^?#]*(concurso|informacoes|edital)[^?#]*\/[a-z0-9-]+/i },
  Cesgranrio: { seeds: ['https://www.cesgranrio.org.br/concursos/'], conc: /cesgranrio\.org\.br\/concursos?\/[a-z0-9-]+\/?$/i },
  Consulplan: { seeds: ['https://www.institutoconsulplan.org.br/'], conc: /institutoconsulplan\.org\.br\/[^?#]*(concurso)[^#]*\d+/i },
  Fundatec: { seeds: ['https://www.fundatec.org.br/portal/concursos/index.php'], conc: /fundatec\.org\.br\/portal\/concursos\/[^#]*concurso=\d+/i },
  Quadrix: { seeds: ['https://www.quadrix.org.br/'], conc: /quadrix\.[^?#]*(informacoes|concurso)[^?#]*\/\d+/i },
  Legalle: { seeds: ['https://portal.institutolegalle.org.br/', 'https://www.institutolegalle.org.br/'], conc: /legalle[^?#]*\/(edital|informacoes|concurso)[^?#]*\d+/i },
  Fafipa: { seeds: ['https://www.fundacaofafipa.org.br/concursos', 'https://fafipa.selecao.net.br/'], conc: /fafipa[^?#]*(concurso|informacoes)[^?#]*\d+/i },
};
const ORG = /pol[ií]cia (civil|federal|rodovi|penal)|\bpc[\s_-]?[a-z]{2}\b|\bprf\b|tribunal|\btj[\s_-]?[a-z]{2}|\btrf|\btrt|\btre\b|minist[eé]rio p[uú]blico|\bmp[\s_-]?[a-z]{2}\b|defensor|\bdpe|procurador|\bpg[em][\s_-]?|\bagu(?![a-z])|advocacia|\benap(?![a-z])|prefeitura|munic[ií]p|c[aâ]mara|assembleia|delegad|juiz|magistrat|promotor|cart[oó]r|not[aá]ri|enam|enac|banco central|\bbcb|\bbacen|receita (federal|estadual)|\brfb|sefaz|secretaria (de estado )?d[ae] (fazenda|economia)|\bfisco|auditor|controladoria|\bcg[eu][\s_-]|\btc[eu][\s_-]|tesouro nacional|ag[eê]ncia (nacional|reguladora|brasileira de intelig)|\b(anpd|anatel|aneel|anvisa|anac|antt|antaq|ancine|abin|cvm|susep|previc|inss|ibama|icmbio)(?![a-z])|\ban[psma]_\d\d|diplomata|instituto rio branco|senado|\b(dpu|mpu|mpt|mpm|mpf|cnmp|cnj|stf|stj|tst|tse|stm|cjf|tjdft|mpdft|dpdf|pgdf|pcdf|pgfn)(?![a-z])/i;
const FORA = /heteroidentific|guarda (civil )?municipal|bombeiro|pol[ií]cia militar|peniten|vestibular|resid[eê]ncia|professor|educa[cç][aã]o|(?<!ag[eê]ncia nacional de )sa[uú]de|processo seletivo simplificado|est[aá]gi|conselho regional|conselho federal/i;
const CARGO = /delegad|escriv|investigador|agente (de|da) policia|inspetor de policia|oficial (investigador|de justica|de policia)|papiloscop|perito|policial (penal|rodoviari)|promotor|procurador|defensor|\bjuiz|magistrat|analista (judici|do ministerio|ministerial|juridic|process|de promotor)|tecnico (judici|do ministerio|ministerial)|escrevente|advogad|assessor juridic|cartorio|serventias|analista de procuradoria/i;
// carreiras federais, fiscais e de controle: valem fora das prefeituras, onde "analista" e "fiscal" são dezenas de cargos sem relação com o app
const FED = /auditor|especialista em regula|(analista|tecnico).{0,60}(banco central|receita|tribut|controle|regula|financas|seguro social|ambiental|legislativ)|\bfiscal d|diplomata|oficial (tecnico )?de inteligencia|agente de inteligencia/i;
const interessa = (n, ar) => CARGO.test(low(n)) || ar !== 'municipio' && FED.test(low(n)) || ar === 'defensoria' && /\b(analista|tecnico|agente administrativo)\b/.test(low(n));

const srv = http.createServer((q, s) => { const f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0]).replace(/^\/+/, '') || 'index.html'); fs.readFile(f, (e, d) => { s.writeHead(e ? 404 : 200); s.end(e ? '' : d); }); }).listen(8797);
const browser = await chromium.launch(), ctx = await browser.newContext({ userAgent: UA, locale: 'pt-BR' }), pg = await ctx.newPage(), app = await (await browser.newContext()).newPage();
await app.goto('http://127.0.0.1:8797/index.html'); await app.waitForFunction(() => window.__cc && window.__cc.lerEdital);
const log = []; const L = (...a) => { const t = a.join(' '); console.log(t); log.push(t); };

async function links(url) {
  await pg.goto(url, { waitUntil: 'domcontentloaded', timeout: 45000 }); await pg.waitForTimeout(1800);
  for (let i = 0; i < 5; i++) { await pg.mouse.wheel(0, 4000); await pg.waitForTimeout(250); }
  return pg.evaluate(() => [...document.querySelectorAll('a[href]')].map(a => ({ u: a.href, t: (a.innerText || a.title || '').replace(/\s+/g, ' ').trim().slice(0, 220), c: (a.closest('li,tr,article,.card,.row') || a).innerText.replace(/\s+/g, ' ').trim().slice(0, 400) })));
}
const nota = p => { const t = low(p.t), u = low(decodeURIComponent(p.u)); let s = 0; if (!/\.pdf(\?|$)/.test(u) && !/\/arquivos\//.test(u)) return -999;
  if (/abertura/.test(t)) s += 50; if (/^edital( \(?(retificad|consolidad|atualizad)| de abertura|$| n.{0,5}0?1(\/\d{4})?\b)/.test(t)) s += 40; if (/(ed|edital)_?0?1_|abertura/.test(u)) s += 15; if (/edital/.test(t + u)) s += 8; if (/atualizad|consolidad|compilad|retificad[oa]\b/.test(t)) s += 12; if (/libras/.test(t)) s -= 8;
  if (/reabertura|prorroga|retificacao|resultado|convoca|gabarito|comunicado|impugna|sessao|homolog|termo|aviso|cronograma|demanda|prova|local|isen|inscric|relacao|lista|recurso|espelho|padrao/.test(t)) s -= 100; return s; };
async function baixar(url) { const r = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/pdf,*/*' }, redirect: 'follow', signal: AbortSignal.timeout(90000) }); if (!r.ok) throw new Error('HTTP ' + r.status); const b = Buffer.from(await r.arrayBuffer()); if (b.slice(0, 5).toString() !== '%PDF-') throw new Error('não é PDF'); if (b.length > 25e6) throw new Error('grande demais'); return b; }
const texto = b => app.evaluate(async b64 => window.__cc.pdfText(Uint8Array.from(atob(b64), c => c.charCodeAt(0))), b.toString('base64'));
const UFN = { acre: 'AC', alagoas: 'AL', amazonas: 'AM', amapa: 'AP', bahia: 'BA', ceara: 'CE', 'distrito federal': 'DF', 'espirito santo': 'ES', goias: 'GO', maranhao: 'MA', 'minas gerais': 'MG', 'mato grosso do sul': 'MS', 'mato grosso': 'MT', para: 'PA', paraiba: 'PB', pernambuco: 'PE', piaui: 'PI', parana: 'PR', 'rio de janeiro': 'RJ', 'rio grande do norte': 'RN', rondonia: 'RO', roraima: 'RR', 'rio grande do sul': 'RS', 'santa catarina': 'SC', sergipe: 'SE', 'sao paulo': 'SP', tocantins: 'TO' };
const uf = t => { const m = t.match(/[\/–-]\s?([A-Z]{2})\b/); if (m && Object.values(UFN).includes(m[1])) return m[1]; const d = low(t); const k = Object.keys(UFN).sort((a, b) => b.length - a.length).find(n => new RegExp('\\b' + n + '\\b').test(d)); return k ? UFN[k] : ''; };
const area = (t, c) => { const d = low(t + ' ' + c); return /juiz|magistrat/.test(d) ? 'magistratura' : /policia|delegad|\bpc[ _-]?[a-z]{2}(?![a-z])/.test(d) ? 'policia' : /defensor|\bdp(u|e|df)(?![a-z])/.test(d) ? 'defensoria' : /ministerio publico|promotor|\bmp(u|f|t|m|dft)(?![a-z])/.test(d) ? 'mp' : /prefeitura|municip|camara/.test(d) ? 'municipio' : /procurador/.test(d) ? 'procuradoria' : /tribunal de contas|\btc[eu](?![a-z])|controladoria|\bcg[eu](?![a-z])|receita|sefaz|fazenda|auditor.fiscal/.test(d) ? 'fiscal' : /tribunal|judiciari|\b(st[fjm]|ts[te]|cnj|cjf|tj[ _-]?[a-z]{2}|tr[fte][ _-]?([a-z]{2}|\d{1,2}))(?![a-z])/.test(d) ? 'tribunal' : 'federal'; };
// órgão que existe um só: a sigla já diz tudo ("DPU 27 DEFENSOR")
const UNICO = { AGU: 'Advocacia-Geral da União', DPU: 'Defensoria Pública da União', MPU: 'Ministério Público da União', MPT: 'Ministério Público do Trabalho', MPF: 'Ministério Público Federal', STF: 'Supremo Tribunal Federal', STJ: 'Superior Tribunal de Justiça', TST: 'Tribunal Superior do Trabalho', TSE: 'Tribunal Superior Eleitoral', STM: 'Superior Tribunal Militar', TJDFT: 'Tribunal de Justiça do Distrito Federal e dos Territórios', MPDFT: 'Ministério Público do Distrito Federal e Territórios', DPDF: 'Defensoria Pública do Distrito Federal', PGDF: 'Procuradoria-Geral do Distrito Federal', PCDF: 'Polícia Civil do Distrito Federal' };
// nome legível: "PC TO 26 PERITO" vira PC/TO; "Concurso Público para a Procuradoria..." perde o prefixo
const limpa = t => { const x = t.replace(/^FCC\s*-\s*/i, '').replace(/^concurso p[uú]blico (nacional )?para (o |a |provimento de |as |os )?/i, '').replace(/\s*edital n.*$/i, '').replace(/^governo do estado d[aeo] [^-]+-\s*(secretaria [^-]+-\s*)?/i, '').replace(/\s+/g, ' ').trim(); const so = x.match(/^(AGU|DPU|MPU|MPT|MPF|STF|STJ|TST|TSE|STM|TJDFT|MPDFT|DPDF|PGDF|PCDF)(?![A-Za-z])/); if (so) return { sigla: so[1], orgao: UNICO[so[1]] }; const m = x.match(/^(PC|TJ|MP|DPE|PGE|PGM|TRF|TRT|TRE|TCE|SEFAZ)\s?(\d{1,2}|[A-Z]{2})\b(?:\s\d{2}\b)?/); return m ? { sigla: m[1] + (/\d/.test(m[2]) ? m[2] : '/' + m[2]), orgao: ({ PC: 'Polícia Civil', TJ: 'Tribunal de Justiça', MP: 'Ministério Público', DPE: 'Defensoria Pública', PGE: 'Procuradoria-Geral do Estado', PGM: 'Procuradoria-Geral do Município', TRF: 'Tribunal Regional Federal', TRT: 'Tribunal Regional do Trabalho', TRE: 'Tribunal Regional Eleitoral', TCE: 'Tribunal de Contas', SEFAZ: 'Secretaria da Fazenda' })[m[1]] + (/\d/.test(m[2]) ? ' ' + m[2] + 'ª Região' : ' ' + m[2]) } : { sigla: '', orgao: x.slice(0, 90) }; };
const slug = s => low(s).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 56);
const chave = u => u.replace(/^https?:\/\/(www\.)?/, '').replace(/[#].*$/, '').replace(/\/$/, '').toLowerCase();
const conhecidas = new Set(fontes.flatMap(f => [f.pagina, ...[].concat(f.url || []), ...(f.tb || [])]).filter(Boolean).map(chave));

const lidoNovo = async (t, nome, area) => { try {
  const C = lerNovo({ ler: {}, nome }, t, null).cargos, kn = await app.evaluate(L => L.map(ds => ds.filter(n => window.__cc.canon(n)).length), C.map(c => c.discs.map(d => d.nome)));
  const ok = C.filter((c, i) => c.nome && c.nome.length < 140 && c.discs.length >= 3 && kn[i] >= Math.min(3, c.discs.length * .4) && c.discs.reduce((a, d) => a + d.topicos.length, 0) >= 25);
  if (!ok.length || ok.length < C.length * .6) return null;
  // edital de prefeitura com dezenas de cargos: só os que interessam
  const foco = ok.filter(c => interessa(c.nome, area)), corta = C.length > 45 || area === 'municipio'; if (corta && !foco.length) return null;
  const esc = n => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return { ler: corta && foco.length < C.length ? { so: '^(?:' + foco.map(c => esc(c.nome)).join('|') + ')$' } : {}, nome: C.length === 1 ? C[0].nome : '', txt: (corta ? foco : ok).slice(0, 6).map(c => `${c.nome} ${c.discs.length}d`).join(' | ') };
} catch (e) { L('    leitor novo: ' + e.message.split('\n')[0]); return null; } };
const novos = [], itens = [];
for (const [banca, B] of Object.entries(BANCAS)) {
  const conc = new Map();
  for (const s of B.seeds) { try { const R = await links(s); let n = 0; R.forEach(l => { const u = l.u.replace(/#.*$/, ''); if (B.conc.test(u) && !conc.has(u)) { conc.set(u, l); n++; } }); L(`${banca} ${s}: ${R.length} links, ${n} concursos`); } catch (e) { L(`${banca} ${s}: falhou ${e.message.split('\n')[0]}`); } }
  for (const [u, l] of conc) { // o mapa cresce durante a volta: subpáginas entram no fim da fila
    const rot = (l.t.length > 12 ? l.t : l.c).slice(0, 200), k = chave(u), v = radar.visto[k];
    if (!ORG.test(rot + ' ' + l.c + ' ' + u) || FORA.test(rot)) continue;
    if (conhecidas.has(k)) continue;
    if (v && (v.r === 'fora' || v.r === 'lido' || v.d > dias(3))) continue;
    if (Date.now() > FIM) { L('tempo esgotado'); break; }
    try {
      const R = await links(u), tit = await pg.evaluate(() => ((document.querySelector('h1') || document.querySelector('h2') || {}).innerText || document.title || '').replace(/\s+/g, ' ').trim().slice(0, 200));
      const nome = /\/\d+$/.test(u) ? rot : tit.length > 8 && !/^(concursos?|inicio|home|fgv)/i.test(tit) ? tit : rot;
      const P = R.map(x => { const m = x.u.match(/[?&]file=([^&]+)/); return m ? { ...x, u: decodeURIComponent(m[1]) } : x; }).map(p => ({ ...p, s: nota(p) })).filter(p => p.s > 0).sort((a, b) => b.s - a.s);
      if (!P.length && !/\/\d+$/.test(u)) for (const x of R) { const w = x.u.replace(/#.*$/, ''); if (w.startsWith(u + '/') && /\/\d+$/.test(w) && !conc.has(w)) conc.set(w, { u: w, t: nome + ' - ' + x.t.replace(/^\W+/, '').replace(/^edital( de abertura)?( n[º°o.]*)?\s*[\d\/]+\s*[-–]?\s*/i, ''), c: l.c }); }
      if (!P.length) { radar.visto[k] = { r: 'sem-pdf', d: HOJE, t: nome }; L(`  - ${nome} · sem edital na página · ${R.filter(x => /pdf|edital|arquivo|download/i.test(x.u + x.t)).slice(0, 6).map(x => x.t.slice(0, 50) + ' <' + x.u.slice(-60) + '>').join(' ; ')}`); continue; }
      if (conhecidas.has(chave(P[0].u))) { radar.visto[k] = { r: 'lido', d: HOJE, t: nome }; continue; }
      const t = await texto(await baixar(P[0].u)); fs.writeFileSync(path.join(DUMP, slug(nome) + '.txt'), t);
      const R2 = await app.evaluate(t => { const r = window.__cc.lerEdital(t), f = c => ({ nome: c.nome, nd: c.discs.length, nk: c.discs.filter(d => window.__cc.canon(d.nome)).length, nt: c.discs.reduce((a, d) => a + d.topicos.length, 0) }); return { prova: r.prova, insc: r.insc, banca: r.banca, cargos: r.cargos.map(f), multi: r.cargos.length > 1, guess: window.__cc.edCargo(t) }; }, t);
      if (R2.insc > dias(-400)) R2.insc = ''; // data de outra coisa (validade, posse): inscrição não abre com mais de um ano
      R2.cargos.forEach(c => { if (!c.nome) c.nome = R2.guess; }); const ar0 = area(nome, ''), alvo = R2.cargos.filter(c => c.nome && interessa(c.nome, ar0));
      if (!alvo.length && !interessa(nome + ' ' + R2.guess, ar0)) { radar.visto[k] = { r: 'fora', d: HOJE, t: nome }; L(`  - ${nome} · fora do foco`); continue; }
      if (R2.prova && R2.prova < HOJE) { radar.visto[k] = { r: 'fora', d: HOJE, t: nome }; L(`  - ${nome} · prova já passou (${R2.prova})`); continue; }
      const bons = alvo.filter(c => c.nd >= 3 && c.nk >= 3 && c.nk >= c.nd * .4 && c.nt >= 25);
      const cg = (alvo[0] || R2.cargos[0] || {}).nome || R2.guess, N = limpa(nome), base = { orgao: N.orgao, sigla: N.sigla, uf: uf(N.sigla ? N.sigla.replace(/^\w+(?=\/)/, '') : nome), area: area(nome, cg), banca, insc: R2.insc, prova: R2.prova, pagina: u, url: P[0].u };
      // o mesmo cargo do mesmo órgão já está na biblioteca com prova por vir: é outra página do mesmo concurso
      if (N.sigla && fontes.some(f => f.sigla === N.sigla && f.prova >= HOJE && f.nome && low(f.nome) === low(cg))) { radar.visto[k] = { r: 'lido', d: HOJE, t: nome }; L(`  = ${nome} · já está na biblioteca`); continue; }
      // nome que ficou em código da banca ("XYZ 26 CARGO") não vai para o ar sem conferência
      if (!N.sigla && /^[A-Z]{2,}( [A-Z]+)* \d{2}\b/.test(N.orgao)) { radar.visto[k] = { r: 'conferir', d: HOJE, t: nome }; L(`  ? ${nome} · nome em código, conferir`); continue; }
      // leitor novo primeiro (o mesmo da biblioteca). Só vale quando a leitura sai boa; senão, fica a do leitor antigo
      const nv = await lidoNovo(t, cg, base.area);
      if (nv || bons.length) { const id = slug(nome + ' ' + (R2.prova || HOJE).slice(0, 4)); if (!fontes.some(f => f.id === id)) { fontes.push({ id, orgao: base.orgao, sigla: base.sigla, uf: base.uf, area: base.area, ano: +(HOJE.slice(0, 4)), banca, url: P[0].u, pagina: u, radar: true, cargos: [], ...(nv ? { ler: nv.ler, ...(nv.nome ? { nome: nv.nome } : {}) } : { so: bons.map(c => c.nome) }) }); novos.push(id); } radar.visto[k] = { r: 'lido', d: HOJE, t: nome }; L(`  + ${nome} · ${nv ? 'leitor novo: ' + nv.txt : bons.map(c => `${c.nome} ${c.nd}d/${c.nt}t`).join(' | ')} · insc ${R2.insc} prova ${R2.prova}`); }
      else { itens.push({ ...base, cargo: cg }); radar.visto[k] = { r: 'so-link', d: HOJE, t: nome }; L(`  ~ ${nome} · leitura fraca (${R2.cargos.slice(0, 4).map(c => `${c.nome} ${c.nd}d/${c.nk}k/${c.nt}t`).join(' | ')}) · insc ${R2.insc} prova ${R2.prova}`); }
    } catch (e) { radar.visto[k] = { r: 'erro', d: HOJE, t: rot }; L(`  ! ${rot} · ${e.message.split('\n')[0]}`); }
    await sleep(700);
  }
}
const velhos = (radar.itens || []).filter(x => (!x.prova || x.prova >= HOJE) && x.d > dias(120) && !itens.some(y => y.pagina === x.pagina) && !conhecidas.has(chave(x.pagina)));
for (const k of Object.keys(radar.visto)) if (radar.visto[k].d < dias(400)) delete radar.visto[k];
fs.writeFileSync(path.join(CAT, 'radar.json'), JSON.stringify({ atualizado: HOJE, itens: velhos.concat(itens.map(x => ({ ...x, d: HOJE }))), visto: radar.visto }));
if (novos.length) fs.writeFileSync(path.join(CAT, 'fontes.json'), '[\n' + fontes.map(f => JSON.stringify(f, null, 0)).join(',\n') + '\n]\n');
fs.writeFileSync(path.join(DUMP, '_log.txt'), log.join('\n') + '\nnovos: ' + novos.join(', ') + '\n');
await browser.close(); srv.close();
