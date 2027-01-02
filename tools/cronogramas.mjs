// Páginas públicas "cronograma de estudos": um modelo por carreira, com a semana pronta em 10, 20 e 30 horas, e o índice.
// Quem monta a semana é o próprio app (mesmo motor, mesmos pesos), então a página nunca promete o que o app não faz.
// Uso: node tools/cronogramas.mjs   (depois de tools/paginas.mjs, que grava catalogo/paginas.json)
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { chromium } from 'playwright';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..'), SAI = path.join(ROOT, 'cronograma-de-estudos'), SITE = 'https://centralconcurseira.com.br', PORTA = 8799;
const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const num = n => String(n).replace('.', ','), pct = p => p < .01 ? 'menos de 1%' : Math.round(p * 100) + '%', hh = m => `${Math.floor(m / 60) % 24}h${m % 60 ? String(m % 60).padStart(2, '0') : ''}`;
const dur = m => { m = Math.round(m / 5) * 5; const h = Math.floor(m / 60), r = m % 60; return h ? h + 'h' + (r ? String(r).padStart(2, '0') : '') : r + ' min'; };
const curto = (s, n = 74) => s.length > n ? s.slice(0, s.lastIndexOf(' ', n)).replace(/[;:,.(]+$/, '') + '…' : s;
const LOGO = fs.readFileSync(path.join(ROOT, 'conheca.html'), 'utf8').match(/<svg viewBox="0 0 64 64"[\s\S]*?<\/svg>/)[0];
const PAG = fs.existsSync(path.join(ROOT, 'catalogo/paginas.json')) ? JSON.parse(fs.readFileSync(path.join(ROOT, 'catalogo/paginas.json'), 'utf8')).filter(p => p.id !== 'agu-juntas-2026') : []; // o plano das 4 provas da AGU repete os quatro editais: não entra na média da carreira

// k: modelo do app; h: onde o botão entra (tela de estado já com o cargo escolhido)
const CAR = [
  { k: 'dele', s: 'delegado-de-policia', n: 'Delegado de Polícia', c: 'delegado', h: '/conheca.html#dele', g: 'Polícias' },
  { k: 'inv', s: 'escrivao-investigador-e-agente-de-policia', n: 'Escrivão, investigador e agente de polícia', c: 'escrivão, investigador e agente', h: '/conheca.html#inv', g: 'Polícias' },
  { k: 'juiz', s: 'juiz-de-direito', n: 'Juiz de Direito', c: 'magistratura estadual', h: '/conheca.html#juiz', g: 'Carreiras jurídicas' },
  { k: 'prom', s: 'promotor-de-justica', n: 'Promotor de Justiça', c: 'Ministério Público', h: '/conheca.html#prom', g: 'Carreiras jurídicas' },
  { k: 'defe', s: 'defensor-publico', n: 'Defensor Público', c: 'defensoria', h: '/conheca.html#defe', g: 'Carreiras jurídicas' },
  { k: 'proc', pf: ['pest', 'pmun', 'agu'], s: 'procurador', n: 'Procurador do estado e do município', c: 'procuradoria', h: '/conheca.html#proc', g: 'Carreiras jurídicas' },
  { k: 'aj', org: /^(?!TRT)/, s: 'analista-judiciario-e-oficial-de-justica', n: 'Analista judiciário e oficial de justiça (TJ, TRF e TRE)', c: 'analista judiciário da área de Direito', h: '/conheca.html#ana', g: 'Tribunais' },
  { k: 'tec', org: /^(?!TRT)/, s: 'tecnico-judiciario', n: 'Técnico judiciário (TJ, TRF e TRE)', c: 'técnico judiciário', h: '/conheca.html#tec', g: 'Tribunais' },
  { k: 'ajt', pf: ['aj'], org: /^TRT/, s: 'analista-judiciario-trt', n: 'Analista judiciário do TRT', c: 'analista do TRT', h: '/conheca.html#ana', g: 'Tribunais' },
  { k: 'tect', pf: ['tec'], org: /^TRT/, s: 'tecnico-judiciario-trt', n: 'Técnico judiciário do TRT', c: 'técnico do TRT', h: '/conheca.html#tec', g: 'Tribunais' },
  { k: 'afis', pf: ['fis'], s: 'auditor-fiscal', n: 'Auditor fiscal', c: 'auditor da Receita, Sefaz e ISS', h: '/conheca.html#fis', g: 'Fiscal' },
];
const trab = (i, f, a = 40, p = 60) => ({ nome: 'Trabalho', cat: 'Trabalho', ini: i, fim: f, pre: a, pos: p, rec: { t: 'sem', dias: [1, 2, 3, 4, 5] } }), alm = { nome: 'Almoço', cat: 'Outro', ini: '12:00', fim: '13:00', pre: 0, pos: 0, rec: { t: 'sem', dias: [0, 1, 2, 3, 4, 5, 6] } };
const PERFIL = [
  { h: 10, t: '10 horas por semana, para quem trabalha o dia todo', d: 'Trabalho das 8h às 17h, de segunda a sexta. O estudo entra à noite e rende mais no fim de semana.', f: [trab('08:00', '17:00'), alm], turno: 'pos' },
  { h: 20, t: '20 horas por semana, para quem trabalha meio período', d: 'Trabalho das 13h às 18h, de segunda a sexta. O estudo ocupa a manhã.', f: [trab('13:00', '18:00'), alm], turno: 'manha' },
  { h: 30, t: '30 horas por semana, para quem só estuda', d: 'Dias livres, com almoço, pausas e domingo mais leve.', f: [alm], turno: 'manha' },
];

const srv = http.createServer((q, s) => { const f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0]).replace(/^\/+/, '') || 'index.html'); fs.readFile(f, (e, d) => { s.writeHead(e ? 404 : 200, { 'Content-Type': /\.html$/.test(f) ? 'text/html' : /\.js(on)?$/.test(f) ? 'text/javascript' : 'application/octet-stream' }); s.end(e ? '' : d); }); }).listen(PORTA, '127.0.0.1');
const nav = await chromium.launch(), ctx = await nav.newContext({ locale: 'pt-BR', timezoneId: 'America/Sao_Paulo', serviceWorkers: 'block' }), pg = await ctx.newPage();
pg.on('pageerror', e => console.log('  [app] ' + e.message));
const app = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8').replace('window.__cc={', 'window.__cc={discOf,setVER:()=>VER++,titBl,');
await pg.route(/supabase|cdnjs/, r => r.abort()); await pg.route('**/index.html*', r => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: app }));
await pg.clock.install({ time: new Date('2027-01-04T05:00:00-03:00') });
await pg.goto(`http://127.0.0.1:${PORTA}/index.html#inicio`); await pg.waitForFunction(() => window.__cc && window.__cc.modeloEd && window.__cc.COBW);

const D = {};
for (const c of CAR) {
  // prazos: mediana dos editais mais recentes da carreira, porque o modelo enxuto daria um número otimista demais
  const reais = PAG.filter(p => (c.pf || [c.k]).includes(p.pf) && (!c.org || c.org.test(p.org))).sort((a, b) => b.ano - a.ano).filter((p, i, L) => L.findIndex(q => q.id === p.id) === i).slice(0, 9).map(p => [p.id, p.i]);
  D[c.k] = await pg.evaluate(async ([k, P, R]) => {
    const C = __cc, S = C.S, base = JSON.parse(JSON.stringify(S.cfg)), o = { sem: [] };
    S.editais = [C.modeloEd(k)]; S.discs = []; S.topicos = []; S.sess = []; S.cfg.area = ({ dele: 'pol', inv: 'pol', aj: 'trib', tec: 'trib', ajt: 'tra', tect: 'tra', afis: 'fis' })[k] || 'jur'; C.rebuild(); C.setVER();
    o.n = S.editais[0].mod.n; o.mats = C.shares().map(x => { const T = S.topicos.filter(t => t.disc === x.D.id).sort((a, b) => C.incOf(b) - C.incOf(a)); return { n: x.D.nome, c: x.D.cor, p: x.prn, t: T.length, top: T.slice(0, 3).map(t => t.nome), inc: T.map(t => [t.nome, C.incOf(t)]) }; }).sort((a, b) => b.p - a.p);
    for (const p of P) {
      S.fixos = p.f.map((f, i) => ({ id: 'f' + i, ...f })); Object.assign(S.cfg, { onb: true, tour: 1, horas: p.h, unid: 'semana', hTok: 1, turno: p.turno, prep: 30, acorda: '06:30', dorme: '23:00', prova: '', modo: 'inc' }); C.setVER();
      const dias = []; for (let i = 0; i < 7; i++) { const d = new Date(2027, 0, 4 + i), s = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); dias.push(C.planFor(s).filter(b => b.s != null && !b.leve).map(b => ({ s: b.s, e: b.e, m: (C.discOf(b.disc) || {}).nome || 'Revisões', c: (C.discOf(b.disc) || {}).cor || '#223f9f', tp: b.tipo, t: b.topic || '' }))); }
      const PJ = C.projecao('inc'); o.sem.push({ dias, s80: PJ.s80, n12: PJ.n12, tot: S.topicos.length });
    }
    const Z = P.map(() => []), A = [];
    for (const [id, i] of R) {
      try { const e = await C.bibPega(id, i); S.editais = [{ ...e, id: 'pub', on: true }]; S.discs = []; S.topicos = []; C.rebuild(); A.push(S.topicos.length); } catch (x) { continue; }
      P.forEach((p, j) => { S.fixos = p.f.map((f, n) => ({ id: 'f' + n, ...f })); S.cfg.horas = p.h; S.cfg.turno = p.turno; C.setVER(); const q = C.projecao('inc'); if (q) Z[j].push(q.s80); });
    }
    const med = L => { L = L.slice().sort((a, b) => a - b); return L.length ? L[Math.floor((L.length - 1) / 2)] : null; };
    o.z = Z.map(med); o.nz = Z[0].length; o.na = med(A);
    for (const x in S.cfg) delete S.cfg[x]; Object.assign(S.cfg, base); S.fixos = []; return o;
  }, [c.k, PERFIL, reais]);
}
await nav.close(); srv.close();

const topo = `<header class="w topo"><a class="m" href="/conheca.html">${LOGO}Central Concurseira</a><a class="b s" href="/cronograma-de-estudos/">Carreiras</a></header>`;
const pe = `<footer class="w pe"><a href="/concursos-abertos/">Concursos com prova marcada</a><a href="/cronograma-de-estudos/">Cronogramas por carreira</a><a href="/cronograma-de-estudos/para-imprimir/">Cronograma para imprimir</a><a href="/artigos-mais-cobrados/">Artigos que mais caem</a><a href="/edital-verticalizado/">Editais verticalizados</a><a href="/conheca.html">Conheça a Central</a><a href="/metodo.html">Método</a><a href="/privacidade.html">Privacidade</a><a href="/termos.html">Termos</a></footer>`;
const cabeca = (t, d, url, ld) => `<!DOCTYPE html>
<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(t)}</title><meta name="description" content="${esc(d)}"><link rel="canonical" href="${url}"><meta name="theme-color" content="#101b3b">
<link rel="icon" href="/icons/logo.svg" type="image/svg+xml"><link rel="stylesheet" href="/marca/site.css"><link rel="stylesheet" href="/marca/edital.css"><link rel="stylesheet" href="/marca/cronograma.css">
<meta property="og:type" content="article"><meta property="og:title" content="${esc(t)}"><meta property="og:description" content="${esc(d)}"><meta property="og:url" content="${url}"><meta property="og:image" content="${SITE}/marca/capa.png">${ld.map(x => `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', ...x })}</script>`).join('')}</head>`;
const faqLd = P => ({ '@type': 'FAQPage', mainEntity: P.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) }), faq = P => `<section class="perg"><h2>Perguntas frequentes</h2>${P.map(([q, a]) => `<details><summary>${q}</summary><p>${a}</p></details>`).join('')}</section>`;
const DW = ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado', 'Domingo'], mes = w => { const m = Math.max(1, Math.round(w / 4.345)); return m > 48 ? `${num(Math.round(m / 6) / 2)} anos` : `${m} ${m === 1 ? 'mês' : 'meses'}`; };
const acao = b => b.tp === 'Teoria' ? 'Teoria' : b.tp;

fs.rmSync(SAI, { recursive: true, force: true }); fs.mkdirSync(SAI, { recursive: true });
for (const c of CAR) {
  const d = D[c.k], url = `${SITE}/cronograma-de-estudos/${c.s}/`, M = d.mats, dois = M.slice(0, 3).map(m => m.n), eds = PAG.filter(p => (c.pf || [c.k]).includes(p.pf) && (!c.org || c.org.test(p.org))).sort((a, b) => b.ano - a.ano || a.org.localeCompare(b.org, 'pt')).slice(0, 14);
  const topo12 = M.flatMap(m => m.inc.filter(x => x[1] >= 6).slice(0, 4).map(([n, i]) => ({ n, i, m: m.n, v: i * m.p }))).sort((a, b) => b.v - a.v).slice(0, 12);
  const PF = [
    [`Quantas horas por semana preciso estudar para ${c.c}?`, `Depende do prazo. Nos ${d.nz} editais mais recentes da carreira, a conta da Central para cobrir 80% do que mais cai dá cerca de ${mes(d.z[0])} com 10 horas por semana, ${mes(d.z[1])} com 20 e ${mes(d.z[2])} com 30. É uma estimativa para quem começa do zero, somando teoria, lei, questões, revisões e reforço.`],
    ['Dá para começar sem edital aberto?', `Dá. As matérias de maior peso quase não mudam de um edital para outro. ${dois[0]}, ${dois[1]} e ${dois[2]} abrem o plano porque aparecem com mais questões nos ${d.n} editais usados aqui. Quando o seu sair, ajuste o que for diferente.`],
    ['Já faço cursinho. Como encaixo as aulas?', 'Siga a ordem das matérias desta página e assista à aula do assunto do dia no bloco de teoria. Logo depois, faça questões do mesmo assunto. O curso ensina; o cronograma diz o que abrir e quando voltar.'],
  ];
  const t = `Cronograma de estudos para ${c.n.replace(/ \(.*\)$/, '')}: semana pronta de 10, 20 e 30 horas`, desc = `Cronograma de estudos para ${c.c}, com o tempo de cada matéria calculado em ${d.n} editais e a semana pronta para quem trabalha. Grátis, em PDF para imprimir.`;
  const html = cabeca(t.length > 68 ? `Cronograma de estudos: ${c.n.replace(/ \(.*\)$/, '')} (10h, 20h e 30h)` : t, desc, url, [{ '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: 'Cronogramas de estudo', item: `${SITE}/cronograma-de-estudos/` }, { '@type': 'ListItem', position: 2, name: c.n, item: url }] }, faqLd(PF)]) + `<body>
${topo}
<main class="w ev cr" data-cr="${esc(c.s)}">
<h1>Cronograma de estudos para ${esc(c.n)}</h1>
<p class="evs">O tempo de cada matéria sai do peso dela em ${d.n} editais da carreira. Abaixo, a primeira semana pronta em três versões: 10, 20 e 30 horas.</p>
<div class="bs"><a class="b p" href="${c.h}">Montar com o meu horário</a><button class="b" data-sem="${c.s}">Semana em PDF, para imprimir</button><button class="b" data-cx="csv">Baixar planilha</button></div>
<p class="evm" id="st" role="status">Grátis e sem cadastro. No app, o mesmo plano se ajusta ao seu trabalho e se refaz quando você perde um dia.</p>
<h2>Quanto tempo dar a cada matéria</h2>
<div class="evt"><table data-tb="Tempo por matéria"><thead><tr><th>Matéria</th><th class="n">Parte do tempo</th><th class="n">Em 10h por semana</th><th>Comece por</th></tr></thead><tbody>${M.map(m => `<tr><td><i class="crc" style="background:${m.c}"></i>${esc(m.n)}</td><td class="n">${pct(m.p)}</td><td class="n">${dur(m.p * 600)}</td><td>${esc(curto(m.top[0] || ''))}</td></tr>`).join('')}</tbody></table></div>
<p class="evm">Média de ${d.n} editais da carreira. No seu edital, os pesos podem mudar um pouco: é ele que manda.</p>
<h2>O que mais cai, para estudar primeiro</h2>
<ol class="crt">${topo12.map(x => `<li><b>${esc(curto(x.n, 96))}</b><span>${esc(x.m)}</span></li>`).join('')}</ol>
<h2>A semana pronta</h2>
<p>Cada assunto começa com teoria curta ou lei e volta logo depois em questões. As revisões vão ficando mais espaçadas: na Central, quem lembra sempre revê depois de 2, 11 e 46 dias.</p>
${PERFIL.map((p, i) => `<details class="evd crs"${i ? '' : ' open'} data-h="${p.h}"><summary><b>${p.t}</b></summary><p class="crp">${p.d}</p>${d.sem[i].dias.map((L, j) => `<div class="crd"><b>${DW[j]}</b>${L.length ? `<ol>${L.map(b => `<li style="--c:${b.c}"><span class="h">${hh(b.s)}</span><span><b>${esc(b.m)}</b><span>${esc(acao(b))}${b.tp === 'Revisão' ? ' do que você estudou' : ': ' + esc(curto(b.t.replace(/^.*?: (?=Direito|Lei)/, ''), 80))}, ${b.e - b.s} min</span></span></li>`).join('')}</ol>` : '<p>Folga</p>'}</div>`).join('')}<p class="crp"><button class="b s" data-sem="${c.s}" data-h="${p.h}">Baixar esta semana em PDF</button></p><p class="crp">${d.z[i] ? `Neste ritmo, cobrir 80% do que mais cai leva cerca de ${mes(d.z[i])}, para quem começa do zero.` : ''}</p></details>`).join('\n')}
<h2>Como adaptar à sua rotina</h2>
<ol class="crn"><li><b>Marque primeiro o que não muda:</b> trabalho, trajeto, filhos, almoço. O estudo entra no que sobra, com 15 minutos de folga.</li><li><b>Troque os horários, não as matérias.</b> A proporção é o que faz o plano cobrir a prova.</li><li><b>Perdeu um dia? Siga em frente.</b> Empurrar tudo para amanhã é o que derruba o cronograma na segunda semana.</li><li><b>Depois de 30 dias, olhe o acerto.</b> Dê mais tempo às matérias em que você erra mais e que pesam na prova.</li></ol>
<p>A Central Concurseira faz esses ajustes sozinha: lê o seu edital, encaixa os blocos no seu horário e diz, a cada dia, o que estudar agora.</p>
<p><a class="b p" href="${c.h}">Montar com o meu horário</a></p>
${eds.length ? `<h2>Editais da carreira, assunto por assunto</h2><ul class="evl">${eds.map(q => `<li><a href="${q.u}">${esc(q.org)}, ${esc(q.cargo)}</a> <span>${q.ano}</span></li>`).join('')}</ul>` : ''}
${faq(PF)}
<h2>Cronogramas de outras carreiras</h2><ul class="evl">${CAR.filter(x => x !== c).map(x => `<li><a href="/cronograma-de-estudos/${x.s}/">${esc(x.n)}</a></li>`).join('')}</ul>
<p class="evm">Modelo de estudo, sem vínculo com órgãos ou bancas. A incidência vem da contagem de questões por matéria em provas anteriores e de estimativa quando não há contagem. <a href="/metodo.html#prazos">Como a conta é feita</a>.</p>
</main>
${pe}<script src="/marca/cronograma.js" defer></script><script src="/config.js"></script><script src="/marca/conta.js" data-conta="pag"></script></body></html>`;
  fs.mkdirSync(path.join(SAI, c.s)); fs.writeFileSync(path.join(SAI, c.s, 'index.html'), html.normalize('NFC'));
}

// as mesmas semanas em dados, para o PDF de uma folha montado no aparelho
fs.writeFileSync(path.join(SAI, 'semanas.json'), JSON.stringify(Object.fromEntries(CAR.map(c => [c.s, { n: c.n.replace(/ \(.*\)$/, ''), e: D[c.k].n, h: Object.fromEntries(PERFIL.map((p, i) => [p.h, D[c.k].sem[i].dias.map(L => L.map(b => [b.s, b.e, b.m, b.c, acao(b), b.tp === 'Revisão' ? 'o que você estudou' : curto(b.t.replace(/^.*?: (?=Direito|Lei)/, ''), 80)]))])) }]))));

// índice
const QB = D.tec.sem[0].dias.map(L => L.length), NB = ['nenhum', 'um', 'dois', 'três', 'quatro', 'cinco', 'seis'];
const CURTO = { tec: 'Técnico judiciário', tect: 'Técnico do TRT', inv: 'Escrivão, investigador e agente', aj: 'Analista judiciário', ajt: 'Analista do TRT', proc: 'Procurador' };
const PI = [
  ['Como montar um cronograma de estudos para concurso?', 'Em quatro passos: liste as matérias do edital, veja quanto cada uma vale na prova, some as horas que sobram na sua semana e divida essas horas pelo peso. Dentro de cada matéria, comece pelos assuntos que mais caem, com teoria curta e questões logo depois.'],
  ['Cronograma ou ciclo de estudos: qual usar?', 'O cronograma marca dia e hora e combina com rotina fixa. O ciclo é uma sequência de matérias que continua de onde parou, sem dia marcado, e combina com quem trabalha em escala. A Central aceita os dois.'],
  ['Quem trabalha 8 horas consegue estudar para concurso?', 'Consegue, com menos horas e mais foco. Uma hora por noite e um bloco maior no fim de semana somam cerca de 10 horas. Nesse ritmo, a ordem importa mais: o que mais cai vem primeiro.'],
  ['O cronograma é grátis?', 'É. Cada semana pode ser baixada em PDF ou planilha sem cadastro, e o app monta a versão com o seu edital e o seu horário de graça.'],
], url0 = `${SITE}/cronograma-de-estudos/`;
fs.writeFileSync(path.join(SAI, 'index.html'), (cabeca('Cronograma de estudos para concurso: modelos prontos por carreira', 'Cronogramas de estudo prontos para delegado, escrivão, tribunais, magistratura, MP, defensoria e fiscal, com 10, 20 e 30 horas por semana. Grátis, para imprimir ou adaptar.', url0, [faqLd(PI)]) + `<body>
${topo.replace('href="/cronograma-de-estudos/">Carreiras', 'href="/">Abrir o app')}
<main class="w ev cr"><h1>Cronograma de estudos para concurso</h1>
<p class="evs">Modelos prontos por carreira, com a semana de 10, 20 e 30 horas. O tempo de cada matéria sai do peso dela nos editais, e não de palpite.</p>
<div class="bs"><a class="b p" href="/conheca.html">Montar o meu em 1 minuto</a><a class="b" href="/cronograma-de-estudos/para-imprimir/">Baixar em PDF, para imprimir</a></div>
<h2>Escolha a carreira</h2>
<p>Toque para abrir a semana pronta. Ao lado, quantos meses leva para cobrir 80% do que mais cai, com 10, 20 e 30 horas por semana.</p>
<div class="crw"><table class="crm"><thead><tr><th>Carreira</th><th>10 h</th><th>20 h</th><th>30 h</th></tr></thead><tbody>${CAR.filter(c => D[c.k].z[0]).sort((a, b) => D[a.k].z[0] - D[b.k].z[0]).map(c => { const d = D[c.k], m = w => Math.max(1, Math.round(w / 4.345)); return `<tr><td><a href="/cronograma-de-estudos/${c.s}/">${esc(CURTO[c.k] || c.n)}</a><span>${d.na} assuntos</span></td>${d.z.map(w => `<td>${m(w)}<i> ${m(w) === 1 ? 'mês' : 'meses'}</i></td>`).join('')}</tr>`; }).join('')}</tbody></table></div>
<p class="evm">Assuntos e meses são o valor do meio entre os 9 editais mais recentes de cada carreira no catálogo da Central. É uma estimativa para quem começa do zero, somando teoria, lei, questões, revisões e reforço. Quem já estudou parte do edital leva menos. <a href="/metodo.html#prazos">Como a conta é feita</a>.</p>
<h2>Para quem trabalha o dia todo</h2>
<p>Dez horas por semana cabem assim, em blocos de 50 minutos: ${NB[QB[0]]} em cada noite de segunda a sexta, ${NB[QB[5]]} no sábado e ${NB[QB[6]]} no domingo. O erro comum é copiar o cronograma de quem estuda 40 horas. Use a versão de 10 horas da sua carreira e aumente só depois de cumprir três semanas seguidas.</p>
<h2>Para quem está na reta final</h2>
<p>Nos últimos 30 dias, a teoria nova dá lugar a questões, lei seca e revisão do que você errou. Procure a sua prova nos <a href="/edital-verticalizado/">editais verticalizados</a>, ordene pelo que mais cai e feche primeiro os assuntos com nota de 8 a 10.</p>
${faq(PI)}
</main>
${pe}<script src="/config.js"></script><script src="/marca/conta.js" data-conta="pag"></script></body></html>`).normalize('NFC'));

// para imprimir: folha em branco e semanas prontas em PDF
const IMP = path.join(SAI, 'para-imprimir'), urlI = `${url0}para-imprimir/`, PM = [
  ['Quantos blocos de estudo colocar por dia?', 'Para quem trabalha o dia todo, comece com um bloco de 50 minutos por noite, de segunda a sexta, quatro no sábado e três no domingo: são 10 horas. Se for muito, corte antes de começar. É mais fácil acrescentar um bloco na segunda semana do que recuperar uma semana inteira.'],
  ['O que escrever em cada bloco?', 'Três coisas: a hora, a matéria e um assunto só. "Direito Penal" é vago. "Crimes contra o patrimônio, 20 questões" diz exatamente o que fazer quando você se sentar.'],
  ['Papel ou aplicativo?', 'O papel fica à vista e não tem notificação. O aplicativo refaz a conta: quando você perde um dia, erra um assunto ou a prova muda de data, ele muda o resto da semana. Dá para usar os dois. Na Central, abra Cronograma e toque em Semana em PDF.'],
  ['Em que papel imprimir?', 'Em folha A4 comum, na horizontal, uma página. Os blocos têm pouca tinta, e a folha continua legível em preto e branco.'],
  ['Preciso pagar ou me cadastrar?', 'Não. Os PDFs desta página são montados no seu aparelho, sem cadastro.'],
];
fs.mkdirSync(IMP, { recursive: true });
fs.writeFileSync(path.join(IMP, 'index.html'), (cabeca('Cronograma de estudos para imprimir, em PDF: em branco e pronto', 'Baixe grátis a semana de estudos em PDF, uma folha A4 com espaço para marcar cada bloco. Em branco ou pronta para delegado, tribunais, magistratura, MP e fiscal.', urlI, [{ '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: 'Cronogramas de estudo', item: url0 }, { '@type': 'ListItem', position: 2, name: 'Para imprimir', item: urlI }] }, faqLd(PM)]).replace(`${SITE}/marca/capa.png`, `${SITE}/marca/folha.png`) + `<body>
${topo}
<main class="w ev cr"><h1>Cronograma de estudos para imprimir</h1>
<p class="evs">Uma folha A4 por semana, com um quadradinho para marcar cada bloco. Em branco, para preencher à mão, ou já pronta para a sua carreira.</p>
<div class="bs"><button class="b p" data-bran="5">Folha em branco, 5 blocos por dia</button><button class="b" data-bran="7">Folha em branco, 7 blocos por dia</button></div>
<p class="evm" id="st" role="status">PDF grátis e sem cadastro.</p>
<figure class="crf"><img src="/marca/folha.png" width="1170" height="827" alt="Semana de estudos em uma folha A4: sete colunas, com hora, matéria, assunto e um quadradinho para marcar cada bloco"><figcaption>A folha da carreira de escrivão, com 10 horas por semana.</figcaption></figure>
<h2>Semanas prontas, por carreira</h2>
<p>Escolha quantas horas você tem por semana. O tempo de cada matéria sai do peso dela nos editais da carreira.</p>
<div class="crw"><table class="crm cri"><thead><tr><th>Carreira</th><th>Baixar em PDF</th></tr></thead><tbody>${CAR.map(c => `<tr><td><a href="/cronograma-de-estudos/${c.s}/">${esc(CURTO[c.k] || c.n)}</a></td><td>${PERFIL.map(p => `<button class="b s" data-sem="${c.s}" data-h="${p.h}" aria-label="${p.h} horas por semana, ${esc(CURTO[c.k] || c.n)}">${p.h} h</button>`).join('')}</td></tr>`).join('')}</tbody></table></div>
<h2>A folha com o seu edital e o seu horário</h2>
<p>Os modelos acima usam um horário de exemplo. No app, a folha sai com o seu edital, as horas em que você pode estudar e quantos dias faltam para a prova. Leva 1 minuto para montar.</p>
<p><a class="b p" href="/conheca.html">Montar o meu e imprimir</a></p>
<h2>Como preencher a folha em branco</h2>
<ol class="crn"><li><b>Risque o que já tem dono:</b> trabalho, trajeto, filhos, almoço. O estudo entra no que sobra.</li><li><b>Divida os blocos pelo peso das matérias.</b> A que tem mais questões na prova ganha mais blocos. Os pesos de cada concurso estão nos <a href="/edital-verticalizado/">editais verticalizados</a>.</li><li><b>Um assunto por bloco.</b> Teoria curta no primeiro contato e questões do mesmo assunto no bloco seguinte.</li><li><b>Deixe um bloco vazio na semana.</b> Ele recebe o que atrasar.</li><li><b>No domingo, anote questões e acertos.</b> As matérias com menos acertos ganham um bloco a mais na folha seguinte.</li></ol>
${faq(PM)}
</main>
${pe}<script src="/config.js"></script><script src="/marca/conta.js" data-conta="pag"></script><script src="/marca/cronograma.js" defer></script></body></html>`).normalize('NFC'));
console.log(CAR.map(c => `${c.s}: ${D[c.k].mats.length} matérias, 80% em ${D[c.k].z.join('/')} semanas (${D[c.k].nz} editais; modelo ${D[c.k].sem.map(x => x.s80).join('/')}), blocos ${D[c.k].sem.map(x => x.dias.map(L => L.length).join('')).join(' ')}`).join('\n'));
