// Páginas públicas: um edital verticalizado por cargo da biblioteca, o índice com busca e o sitemap.
// Abre o próprio app para calcular incidência e peso, então a página mostra os mesmos números que a pessoa vê depois.
// Uso: node tools/paginas.mjs   (roda no fim do radar e da leitura de editais)
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { chave } from './notas.mjs';
import { chromium } from 'playwright';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..'), SAI = path.join(ROOT, 'edital-verticalizado'), SITE = 'https://centralconcurseira.com.br';
const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const slug = s => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 90).replace(/-$/, '');
const num = n => String(n).replace('.', ','), pl = (n, a, b) => `${n} ${n === 1 ? a : b}`, pct = p => p > 0 && p < .01 ? 'menos de 1%' : Math.round(p * 100) + '%';
const AREA = { policia: 'Polícias', tribunal: 'Tribunais', magistratura: 'Magistratura', mp: 'Ministério Público', defensoria: 'Defensorias', procuradoria: 'Procuradorias', fiscal: 'Fisco e controle', municipio: 'Municípios', cartorio: 'Cartórios', federal: 'Federais' };
const LOGO = fs.readFileSync(path.join(ROOT, 'conheca.html'), 'utf8').match(/<svg viewBox="0 0 64 64"[\s\S]*?<\/svg>/)[0];
// linha que ainda parece regra do concurso, e não conteúdo: sai da página; se forem muitas, a leitura não serve para publicar
const REGRA = /\b(?:o|a|ao|os|todos os)(?:\(a\))? candidat|subitem|item; deste|gabarito|teste de aptid|prova (?:discursiva|objetiva|oral|did[áa]tica)|edital de (?:abertura|convoca)|inscri[çc][ãa]o (?:definitiva|preliminar)|interposi[çc][ãa]o de recursos e demais|^\W*§/i;

const srv = http.createServer((q, s) => { const f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0]).replace(/^\/+/, '') || 'index.html'); fs.readFile(f, (e, d) => { s.writeHead(e ? 404 : 200, { 'Content-Type': /\.html$/.test(f) ? 'text/html' : /\.js(on)?$/.test(f) ? 'text/javascript' : 'application/octet-stream' }); s.end(e ? '' : d); }); }).listen(8798);
const nav = await chromium.launch(), pg = await nav.newPage();
pg.on('pageerror', e => console.log('  [app] ' + e.message));
await pg.route(/supabase|cdnjs/, r => r.abort());
await pg.goto('http://127.0.0.1:8798/index.html#inicio'); await pg.waitForFunction(() => window.__cc && window.__cc.vtPub);

const topo = (d = '') => `<header class="w topo"><a class="m" href="/conheca.html">${LOGO}Central Concurseira</a><a class="b s" href="${d || '/'}">${d ? 'Ver outros' : 'Abrir o app'}</a></header>`;
const pe = `<footer class="w pe"><a href="/concursos-abertos/">Concursos com prova marcada</a><a href="/edital-verticalizado/">Editais verticalizados</a><a href="/cronograma-de-estudos/">Cronogramas por carreira</a><a href="/cronograma-de-estudos/para-imprimir/">Cronograma para imprimir</a><a href="/artigos-mais-cobrados/">Artigos que mais caem</a><a href="/conheca.html">Conheça a Central</a><a href="/metodo.html">Método</a><a href="/privacidade.html">Privacidade</a><a href="/termos.html">Termos</a></footer>`;
const cabeca = (t, d, url, extra = '') => `<!DOCTYPE html>
<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(t)}</title><meta name="description" content="${esc(d)}"><link rel="canonical" href="${url}"><meta name="theme-color" content="#101b3b">
<link rel="icon" href="/icons/logo.svg" type="image/svg+xml"><link rel="stylesheet" href="/marca/site.css"><link rel="stylesheet" href="/marca/edital.css">
<meta property="og:type" content="article"><meta property="og:title" content="${esc(t)}"><meta property="og:description" content="${esc(d)}"><meta property="og:url" content="${url}"><meta property="og:image" content="${SITE}/marca/capa.png">${extra}</head>`;

const IDX = JSON.parse(fs.readFileSync(path.join(ROOT, 'catalogo/index.json'), 'utf8')).editais, P = [], FORA = [];
// edital com muitas especialidades: página só para as áreas mais procuradas (as outras continuam no app, na biblioteca)
const PROCURADA = /judici[áa]ria|administrativ|administra[çc][ãa]o|oficial de just|tecnologia da inform|contab|contador|direito|jur[íi]dic|seguran[çc]a (?:judici|institu)|pol[íi]cia|agente|escriv|investig|delegado|controle externo|fiscal|tribut|auditor/i;
const rara = (e, c) => e.cargos.length > 6 && !PROCURADA.test(c.nome.split(', ').length > 1 ? c.nome.split(', ').slice(1).join(', ').replace(/^Área Administrativa, /, '') : c.nome);
for (const e of IDX) {
  if (e.un) continue; // concurso unificado: a página é a do edital original
  const E = JSON.parse(fs.readFileSync(path.join(ROOT, 'catalogo/editais', e.id + '.json'), 'utf8'));
  for (const [i, c] of e.cargos.entries()) {
    if (rara(e, c)) { FORA.push([e.id, c.nome, 'especialidade: só na biblioteca']); continue; }
    if (await pg.evaluate(c => window.__cc.edFraco(c), { ...c, lv: c.lv || e.lv })) { FORA.push([e.id, c.nome, 'leitura parcial']); continue; }
    const d = await pg.evaluate(([a, b, x]) => window.__cc.vtPub(a, b, x), [e.id, i, e.area]); let r = 0, n = 0;
    d.mats.forEach(m => { m.t = m.t.filter(t => { n++; if (REGRA.test(t.n)) { r++; return false; } return true; }); }); d.mats = d.mats.filter(m => m.t.length); const s = d.mats.reduce((a, m) => a + m.p, 0) || 1; d.mats.forEach(m => m.p /= s);
    if (r > n * .02 || d.soma || d.mats.length < 4 || d.mats.some(m => m.p > .75)) { FORA.push([e.id, c.nome, `${r} de ${n} linhas não são conteúdo`]); continue; }
    P.push({ e, i, c, d, lido: E.lido || '', pagina: E.pagina || '', jt: (E.cargos[i] || {}).jt, qx: (E.cargos[i] || {}).qx, ob: (E.cargos[i] || {}).ob || [], ca: (E.cargos[i] || {}).ca, caa: (E.cargos[i] || {}).caa, nt: d.mats.reduce((a, m) => a + m.t.length, 0) });
  }
}
await nav.close(); srv.close();

// endereço estável: o edital mais novo do cargo fica sem o ano, para a página não mudar de lugar quando sair outro
const usados = new Set();
[...P].sort((a, b) => b.e.ano - a.e.ano || a.e.id.localeCompare(b.e.id)).forEach(p => { const o = p.e.sigla || p.e.orgao, k = slug(`${o} ${p.c.nome}`); p.slug = [k, `${k}-${p.e.ano}`, `${k}-${p.e.id}`].find(x => !usados.has(x)); usados.add(p.slug); p.org = o; p.url = `${SITE}/edital-verticalizado/${p.slug}/`; });
// endereço que já existiu e mudou de nome: leva para a página do mesmo cargo, do mesmo edital ou do mesmo órgão, e o link antigo não quebra
const leJ = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return d; } }, ANT = path.join(SAI, 'antigas.json');
const antigas = [...leJ(ANT, []), ...leJ(path.join(ROOT, 'catalogo/paginas.json'), []).map(x => [x.u.split('/')[2], x.id, x.i, x.org])].filter((x, i, L) => !usados.has(x[0]) && L.findIndex(y => y[0] === x[0]) === i);
fs.rmSync(SAI, { recursive: true, force: true }); fs.mkdirSync(SAI, { recursive: true });
for (const [k, id, i, org] of antigas) {
  const p = P.find(q => q.e.id === id && q.i === i) || P.find(q => q.e.id === id) || P.find(q => q.org === org), u = p ? `/edital-verticalizado/${p.slug}/` : '/edital-verticalizado/', d = path.join(SAI, k); fs.mkdirSync(d, { recursive: true });
  fs.writeFileSync(path.join(d, 'index.html'), `<!DOCTYPE html>\n<html lang="pt-BR"><head><meta charset="utf-8"><title>Esta página mudou de endereço</title><link rel="canonical" href="${SITE}${u}"><meta http-equiv="refresh" content="0;url=${u}"></head><body><p>Esta página mudou de endereço. <a href="${u}">Abrir a página nova</a></p></body></html>\n`);
}
fs.writeFileSync(ANT, JSON.stringify(antigas));

// datas pela frente: o radar confere as páginas oficiais todo dia, e estas páginas são refeitas em seguida
const HJ = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Sao_Paulo' }).format(new Date()), br = d => d.split('-').reverse().join('/'), dPr = p => { const x = p.c.prova || p.e.prova || ''; return x >= HJ ? x : ''; }, dIn = p => p.e.insc >= HJ ? p.e.insc : '';
// concurso em que a mesma inscrição vale para várias provas (AGU 2026): página própria, com os horários, o que é comum e a escolha das provas
const JTS = { A: 'Advogado da União', P: 'Procurador Federal', F: 'Fazenda Nacional', B: 'Banco Central' }, JTC = { A: 'Adv. da União', P: 'Proc. Federal', F: 'Fazenda', B: 'Banco Central' }, eLis = L => L.join(', ').replace(/, ([^,]*)$/, ' e $1');
const JUNTO = P.find(p => p.jt), ehJunto = p => JUNTO && p !== JUNTO && JUNTO.jt.some(x => x.id === p.e.id);
// de tudo o que a prova b pede, quanto já é estudado por quem se prepara para a prova a
const JX = JUNTO ? JUNTO.d.mats.flatMap(m => m.t.map(t => t.x)) : [], jn = k => JX.filter(x => x.includes(k)).length, jcob = (a, b) => Math.round(100 * JX.filter(x => x.includes(a) && x.includes(b)).length / jn(b));
const javiso = p => { const k = JUNTO.jt.find(x => x.id === p.e.id).k, L = JUNTO.jt.filter(x => x.k !== k).map(x => [jcob(k, x.k), x.n]).sort((a, b) => b[0] - a[0]); return `<b>A mesma inscrição vale para outras três provas.</b> Ao estudar para esta, você já cobre ${L[0][0]}% dos assuntos de ${esc(L[0][1])}. <a href="/edital-verticalizado/${JUNTO.slug}/">Ver o que se repete</a>`; };
const tagJ = (p, t) => !p.jt || !t.x ? '' : `<small>${t.x.length === p.jt.length ? 'Cai nas ' + p.jt.length : (t.x.length === 1 ? 'Só ' : '') + esc(eLis([...t.x].map(k => JTS[k])))}</small>`;
function miolo(p, bts) {
  const J = p.jt, M = [...p.d.mats].sort((a, b) => b.p - a.p), T = p.d.mats.flatMap(m => m.t), c = n => T.filter(t => t.x.length === n).length, tot = T.length, q = m => p.qx[m.n] || {}, sm = Object.fromEntries(J.map(x => [x.k, M.reduce((a, m) => a + (q(m)[x.k] || 0), 0)])), pc = (m, k) => q(m)[k] ? pct(q(m)[k] / sm[k]).replace('menos de 1%', '&lt;1%') : '<i>não cai</i>';
  return `<h2>Quais provas você vai fazer?</h2>
<form class="jtp" id="jtp">${J.map(x => `<label><input type="checkbox" value="${x.k}" checked><span><b>${esc(x.n)}</b><small>${br(x.d)}, ${esc(x.h)}</small></span></label>`).join('')}<label class="jtk" id="jtk"><b>Prova principal</b><select id="jtpr"><option value="">Nenhuma, todas com o mesmo peso</option>${J.map(x => `<option value="${x.k}">${esc(x.n)}</option>`).join('')}</select></label></form>
<div class="jtr" role="status"><p id="jtx"><b>${tot} assuntos.</b> ${c(4)} caem nas quatro provas, ${c(3) + c(2)} em duas ou três e ${c(1)} em uma só.</p><div class="jtb" aria-hidden="true"><i style="flex:${c(4)}"></i><i style="flex:${c(3) + c(2)}"></i><i style="flex:${c(1)}"></i></div></div>
${bts}<h2>Quanto uma prova cobre das outras</h2>
<div class="evt jtt jtc"><table><thead><tr><th>Quem estuda para</th>${J.map(x => `<th class="n">${esc(JTS[x.k])}</th>`).join('')}</tr></thead><tbody>${J.map(a => `<tr><td><b>${esc(a.n)}</b> <small>${jn(a.k)} assuntos</small></td>${J.map(b => `<td class="n${a === b ? ' eu' : ''}" data-l="${JTC[b.k]}">${a === b ? '' : jcob(a.k, b.k) + '%'}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
<p class="evm">A conta é por número de assuntos, não pela profundidade de cada um. Os totais são menores que os de cada edital porque unimos os assuntos repetidos.</p>
<h2>Vale a pena fazer mais de uma?</h2>
<p class="jtv">Depende do seu tempo. As quatro juntas somam ${tot} assuntos, e uma sozinha tem de ${Math.min(...J.map(x => jn(x.k)))} a ${Math.max(...J.map(x => jn(x.k)))}. Com poucas horas por semana, fique com a principal. Com folga, acrescente a que mais se repete.</p>
<h2>Como fica o estudo</h2>
<ul class="evo"><li>Cada assunto repetido aparece uma vez só. Estudou, vale para todas as provas em que ele cai.</li><li>Com uma prova principal, o que cai nela vem primeiro. O que é só das outras entra como complemento.</li><li>Sem principal, o plano começa pelo que cai em mais provas.</li><li>Se você fizer as quatro, depois de 25/07 ele segue só com Fazenda Nacional e Banco Central, até 01/08.</li></ul>
<h2>Quanto cada matéria pesa em cada prova</h2>
<div class="evt jtt"><table><thead><tr><th>Matéria</th>${J.map(x => `<th class="n" data-k="${x.k}">${esc(JTS[x.k])}</th>`).join('')}</tr></thead><tbody>${M.map(m => `<tr data-m="${esc(m.n)}"><td><a href="#m${p.d.mats.indexOf(m) + 1}">${esc(m.n)}</a></td>${J.map(x => `<td class="n" data-k="${x.k}" data-l="${JTC[x.k]}">${pc(m, x.k)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
<p class="evm">O edital dá só o total de questões por grupo. A divisão entre as matérias é uma estimativa, com as provas de 2022 da AGU e o tamanho do conteúdo de cada uma.</p>
`;
}
for (const p of P) {
  const { e, c, d } = p, junto = p.org.replace(/[\/\s-]/g, ''), nm = `${p.org}, ${c.nome}`, abre = `/?prova=${encodeURIComponent(e.id)}&amp;cargo=${p.i}${p.jt ? '&amp;so=' + p.jt.map(x => x.k).join('') : ''}`, M = [...d.mats].sort((a, b) => b.p - a.p);
  const top = m => m.t.reduce((a, t) => t.i > a.i ? t : a, m.t[0]), curto = s => s.length > 90 ? s.slice(0, s.lastIndexOf(' ', 88)).replace(/[;:,.]+$/, '') + '…' : s;
  const irmaos = [...P.filter(q => q !== p && q.e.id === e.id), ...P.filter(q => q !== p && q.e.id !== e.id && q.org === p.org)].slice(0, 8), carreira = d.pf ? P.filter(q => q !== p && q.d.pf === d.pf && q.org !== p.org).sort((a, b) => b.e.ano - a.e.ano || a.org.localeCompare(b.org)).slice(0, 8) : [];
  const lista = L => `<ul class="evl">${L.map(q => `<li><a href="/edital-verticalizado/${q.slug}/">${esc(q.org)}, ${esc(q.c.nome)}</a> <span>${q.e.ano}</span></li>`).join('')}</ul>`;
  const cont = m => m.med || p.ca && m.t.some(t => p.ca[chave(m.n, t.n)]), est = d.mats.filter(m => !cont(m)).map(m => m.n), trunc = d.mats.some(m => m.t.some(t => /…$/.test(t.n)));
  const nota = d.med ? `Incidência medida em ${d.med}${p.ca && p.caa ? ` e na prova de ${p.caa} deste cargo` : ''}${est.length ? `; estimada em ${est.length > 3 ? est.length + ' matérias sem medição própria' : est.join(', ').replace(/, ([^,]*)$/, ' e $1')}` : ''}.` : 'Incidência estimada pelo que é comum na área.';
  // sem nenhuma matéria medida (Banco Central, ANPD, contador), a página fala do peso das matérias, não de incidência
  const inc = d.mats.some(cont);
  // `reg`: o regulamento já saiu e o edital ainda não; a página diz isso em vez de falar em edital
  const reg = e.reg ? `${e.reg === 'regulamento' ? 'o' : 'a'} ${e.reg} de ${e.ano}` : '';
  const desc = `Edital verticalizado ${junto} ${c.nome} ${e.ano}: ${d.mats.length} matérias e ${p.nt} assuntos${reg ? `, conforme ${reg}` : ''}, com ${inc ? 'a incidência de cada um' : 'o peso de cada matéria'}. Baixe em PDF e planilha, grátis e sem cadastro.`;
  const bts = `<div class="bs"><a class="b p" href="${abre}" rel="nofollow">Montar meu cronograma</a><button class="b" data-bx="planilha">Baixar planilha</button><button class="b" data-bx="pdf">Baixar PDF</button></div>
<p class="evm" id="st" role="status">Tudo grátis. O cronograma já abre com ${reg ? 'estas matérias' : 'este edital'}, antes de criar conta. Os arquivos não pedem cadastro.</p>
`;
  const html = cabeca(p.jt ? 'AGU 2026: o que se repete nas 4 provas, edital verticalizado' : `Edital verticalizado ${p.org} ${c.nome} (${e.ano}${reg ? ', antes do edital' : ''}): PDF e planilha`, p.jt ? `Uma inscrição, quatro provas. Os editais de Advogado da União, Procurador Federal, Fazenda Nacional e Banco Central unidos em ${p.nt} assuntos, com a prova em que cada um cai.` : desc, p.url, `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: 'Editais verticalizados', item: SITE + '/edital-verticalizado/' }, { '@type': 'ListItem', position: 2, name: nm }] })}</script>`) + `<body>
${topo('/edital-verticalizado/')}
<main class="w ev" data-t="${esc(`${nm} (${e.ano})`)}" data-nota="${esc(nota)}" data-ano="${e.ano}" data-url="${p.url}">
<h1>${p.jt ? 'AGU 2026: foque em uma prova e aproveite as outras' : `Edital verticalizado ${esc(p.org)}: ${esc(c.nome)}`}</h1>
<p class="evs">${p.jt ? `Uma inscrição vale para as quatro provas objetivas, e muito do conteúdo se repete. Escolha a sua prova principal e veja quanto das outras você já estuda.</p>` : `${d.mats.length} matérias e ${pl(p.nt, 'assunto', 'assuntos')}${reg ? `, conforme ${esc(reg)}. <b>O edital ainda não saiu.</b> Vem` : ` do edital de ${e.ano}${e.banca ? ` (${esc(e.banca)})` : ''},`} com ${inc ? 'a incidência de cada um: quanto ele costuma cair nas provas' : 'a parte de cada matéria na prova'}.</p>`}
${ehJunto(p) ? `<p class="evj">${javiso(p)}</p>\n` : ''}${dPr(p) || dIn(p) ? `<p class="evdt">${p.jt ? '<b>Provas em 25/07/2027 e 01/08/2027.</b> ' : dPr(p) ? `<b>Prova em ${br(dPr(p))}.</b> ` : ''}${dIn(p) ? `Inscrições até ${br(dIn(p))}. ` : ''}${p.pagina ? `<a href="${esc(p.pagina)}" rel="noopener nofollow" target="_blank">Confira na página oficial</a>.` : 'Confira no edital oficial.'}</p>\n` : ''}${p.jt ? '' : bts}${p.jt ? miolo(p, bts) : `<h2>O que mais pesa nesta prova</h2>
<div class="evt"><table><thead><tr><th>Matéria</th><th class="n">Parte da prova</th><th class="n">Assuntos</th>${inc ? '<th>O que mais cai</th>' : ''}</tr></thead><tbody>${M.map(m => `<tr><td><a href="#m${d.mats.indexOf(m) + 1}">${esc(m.n)}</a></td><td class="n">${pct(m.p)}</td><td class="n">${m.t.length}</td>${!inc ? '' : `<td>${cont(m) ? esc(curto(top(m).n)) : '<span class="evm">Sem medição própria</span>'}</td>`}</tr>`).join('')}</tbody></table></div>
<p class="evm">${esc(d.peso || (reg ? `A parte de cada matéria vem d${reg}.` : 'A parte de cada matéria vem do quadro de questões do edital.'))} ${esc(nota)}</p>
`}${p.ob.length ? `<h2>Sobre este concurso</h2>
<ul class="evo">${p.ob.map(x => `<li>${esc(x)}</li>`).join('')}</ul>
` : ''}<div class="evc"><h2>Conteúdo por matéria</h2><button class="b s" id="todas" aria-expanded="false">Abrir todas</button></div>
${d.mats.map((m, k) => `<details class="evd" id="m${k + 1}" data-n="${esc(m.n)}" data-p="${Math.round(m.p * 1e4) / 1e4}"${p.jt ? ` data-q="${p.jt.map(x => (p.qx[m.n] || {})[x.k] || 0).join(' ')}"` : ''} data-c="${m.c}"${k ? '' : ' open'}><summary><i style="background:${m.c}"></i><b>${esc(m.n)}</b><span>${pl(m.t.length, 'assunto', 'assuntos')}${m.med ? '' : ', estimada'}</span></summary><ol>${m.t.map(t => `<li${p.jt ? ` data-x="${t.x}"` : ''}>${esc(t.n)}<b${t.i >= 8 ? ' class="a"' : ''}>${num(t.i)}</b>${tagJ(p, t)}</li>`).join('')}</ol></details>`).join('\n')}
<h2>Do edital ao que estudar hoje</h2>
<p>A planilha e o PDF trazem colunas de teoria, questões, acertos e revisões para você marcar. Se preferir não preencher nada, a Central Concurseira faz isso sozinha: encaixa estes assuntos no seu horário de trabalho, começa pelo que mais cai, abre o seu curso e marca cada revisão antes de você esquecer.</p>
<p><a class="b p" href="${abre}" rel="nofollow">Montar meu cronograma</a></p>
${irmaos.length ? `<h2>Outros editais ${esc(p.org)}</h2>${lista(irmaos)}` : ''}${carreira.length ? `<h2>O mesmo tipo de cargo em outros lugares</h2>${lista(carreira)}` : ''}
<p class="evm">${p.jt ? `Os assuntos iguais foram unidos por nós, e os nomes podem mudar em relação ao texto oficial. ${eLis(p.jt.map(x => { const q = P.find(y => y.e.id === x.id); return q ? `<a href="/edital-verticalizado/${q.slug}/">${esc(x.n)}</a>` : esc(x.n); }))} têm página própria, com o texto de cada edital. ` : ''}${reg ? `Página feita a partir d${esc(reg)}, <a href="${esc(d.fonte)}" rel="noopener nofollow" target="_blank">neste documento</a>. Quando o edital sair, confira nele o texto completo.` : `Página feita a partir do <a href="${esc(p.pagina || d.fonte)}" rel="noopener nofollow" target="_blank">edital oficial</a>. Confira nele o texto completo e as retificações.`}${trunc ? ' Assuntos muito longos aparecem resumidos, com reticências.' : ''} A Central Concurseira não tem vínculo com o órgão nem com a banca.</p>
</main>
${pe}<script src="/marca/vertical.js" defer></script><script src="/marca/edital.js" defer></script><script src="/config.js"></script><script src="/marca/conta.js" data-conta="pag"></script></body></html>`;
  fs.mkdirSync(path.join(SAI, p.slug)); fs.writeFileSync(path.join(SAI, p.slug, 'index.html'), html.normalize('NFC'));
}

// índice
const orgs = new Set(P.map(p => p.e.id)).size, G = Object.keys(AREA).map(a => [a, P.filter(p => p.e.area === a).sort((x, y) => x.org.localeCompare(y.org, 'pt') || y.e.ano - x.e.ano || x.c.nome.localeCompare(y.c.nome, 'pt'))]).filter(g => g[1].length);
const perg = [['O que é edital verticalizado?', 'É o conteúdo programático do edital reescrito em lista, um assunto por linha, com espaço para marcar o que você já estudou. Fica fácil ver o que falta e nenhum tópico passa despercebido.'], ['O que muda no da Central?', 'Cada assunto traz a incidência, de 1 a 10: quanto ele costuma cair nas provas da carreira. Assim você sabe por onde começar. Quando a matéria não tem medição própria, a página avisa que o número é estimado.'], ['Preciso me cadastrar para baixar?', 'Não. A planilha e o PDF são gerados no seu aparelho, sem formulário e sem e-mail.'], ['E se a minha prova não estiver aqui?', 'Abra a Central e envie o PDF do edital: o app separa as matérias e monta o mesmo quadro para você. Também dá para começar só pelo cargo, sem edital.']];
const url0 = SITE + '/edital-verticalizado/';
fs.writeFileSync(path.join(SAI, 'index.html'), (cabeca('Edital verticalizado grátis em PDF e planilha: polícias, tribunais, MP e mais', `Editais verticalizados de ${P.length} cargos, com a incidência de cada assunto nas provas. Baixe em PDF e planilha, grátis e sem cadastro.`, url0, `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: perg.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) })}</script>`) + `<body>
${topo()}
<main class="w ev"><h1>Edital verticalizado, com o que mais cai</h1>
<p class="evs">${P.length} cargos de ${orgs} concursos, assunto por assunto e com a incidência de cada um. Baixe em PDF ou planilha, ou monte o seu cronograma direto do edital.</p>
<label class="evb">Procure a sua prova<input type="search" id="q" placeholder="órgão, cargo ou estado" autocomplete="off"></label><p class="evm" id="qn" role="status"></p>
${G.map(([a, L]) => `<section class="evg"><h2>${AREA[a]}</h2><ul class="evl">${L.map(p => `<li data-b="${esc([p.org, p.org.replace(/[\/\s-]/g, ''), p.e.orgao, p.e.uf, p.c.nome, p.e.banca, p.e.ano].join(' ').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase())}"><a href="/edital-verticalizado/${p.slug}/">${esc(p.org)}, ${esc(p.c.nome)}</a> <span>${p.e.ano}</span></li>`).join('')}</ul></section>`).join('\n')}
<p id="qz" hidden>Não tenho essa prova pronta. <a href="/#inicio">Abra a Central</a> e envie o PDF do edital, ou comece só pelo cargo.</p>
<section class="perg"><h2>Perguntas frequentes</h2>${perg.map(([q, a]) => `<details><summary>${q}</summary><p>${a}</p></details>`).join('')}</section>
</main>
${pe}<script src="/marca/edital.js" defer></script><script src="/config.js"></script><script src="/marca/conta.js" data-conta="pag"></script></body></html>`).normalize('NFC'));
const ult = P.map(p => p.lido).sort().pop();

// concursos com prova marcada: uma página só, na ordem em que o prazo acaba
const AB = [...new Set(P.filter(p => dPr(p) || dIn(p)).map(p => p.e.id))].map(id => P.filter(p => p.e.id === id)), url1 = SITE + '/concursos-abertos/';
if (AB.length) {
  const prim = L => L.map(dPr).filter(Boolean).sort()[0] || '9999', ins = AB.filter(L => dIn(L[0])).sort((a, b) => dIn(a[0]).localeCompare(dIn(b[0]))), fec = AB.filter(L => !dIn(L[0])).sort((a, b) => prim(a).localeCompare(prim(b))), anos = [...new Set(AB.map(prim).filter(x => x < '9999').map(x => x.slice(0, 4)))].join(' e ');
  const item = L => { const e = L[0].e, D = [...new Set(L.map(dPr).filter(Boolean))].sort(), nome = e.orgao.startsWith(L[0].org) ? e.orgao : `${L[0].org}, ${e.orgao}`;
    return `<li><h3>${esc(nome)}</h3><p>${D.length ? `<b>Prova em ${D.length > 1 ? D.map(x => x.slice(8) + '/' + x.slice(5, 7)).join(' e ') : br(D[0])}.</b> ` : ''}${dIn(L[0]) ? `Inscrições até ${br(dIn(L[0]))}. ` : ''}${e.banca ? `Banca ${esc(e.banca)}. ` : ''}${L[0].pagina ? `<a href="${esc(L[0].pagina)}" rel="noopener nofollow" target="_blank">Página oficial</a>` : ''}</p><ul>${L.map(p => `<li><span>${esc(p.c.nome)}${D.length > 1 && dPr(p) ? `, ${dPr(p).slice(8)}/${dPr(p).slice(5, 7)}` : ''}</span><span class="abl"><a class="b s p" href="/?prova=${encodeURIComponent(e.id)}&amp;cargo=${p.i}" rel="nofollow">Montar cronograma</a><a href="/edital-verticalizado/${p.slug}/">Ver o edital</a></span></li>`).join('')}</ul></li>`; };
  const pq = [['As datas podem mudar?', 'Podem. Bancas adiam prova e prorrogam inscrição com frequência. Conferimos as páginas oficiais todos os dias, mas vale sempre a última publicação da banca.'], ['Como fico sabendo se a prova mudou de dia?', 'Monte o cronograma do concurso na Central. Quando a data muda, o app avisa e refaz o plano com o prazo novo. Ele também lembra o fim da inscrição.'], ['Ainda dá tempo de começar?', 'Com poucas semanas, o plano muda: entra primeiro o que mais cai, com questões e lei seca, e o que não cabe fica para o fim. A conta aparece no app antes de você criar conta.']];
  const DAB = path.join(ROOT, 'concursos-abertos'); fs.mkdirSync(DAB, { recursive: true });
  fs.writeFileSync(path.join(DAB, 'index.html'), (cabeca(`Concursos com prova marcada${anos ? ` em ${anos}` : ''}: datas, inscrições e cronograma`, `${AB.length} concursos de polícia, tribunais, defensorias e fisco com prova marcada: data, prazo de inscrição, edital verticalizado e cronograma de estudos grátis.`, url1, `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: pq.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) })}</script>`) + `<body>
${topo()}
<main class="w ev"><h1>Concursos com prova marcada</h1>
<p class="evs">${AB.length} concursos com o edital já lido. Escolha o seu, e o cronograma sai pronto até o dia da prova. Atualizado em ${br(HJ)}.</p>
${ins.length ? `<section><h2>Inscrições abertas</h2><ul class="ab">${ins.map(item).join('')}</ul></section>` : ''}
${fec.length ? `<section><h2>Inscrição encerrada, falta a prova</h2><ul class="ab">${fec.map(item).join('')}</ul></section>` : ''}
<p class="evm">Só entram concursos que a Central conseguiu ler por inteiro. Não achou o seu? <a href="/#inicio">Envie o PDF do edital</a> ou <a href="/cronograma-de-estudos/">comece pelo cronograma da carreira</a>. As datas vêm dos editais e das páginas das bancas; confira sempre a publicação oficial.</p>
<section class="perg"><h2>Perguntas frequentes</h2>${pq.map(([q, a]) => `<details><summary>${q}</summary><p>${a}</p></details>`).join('')}</section>
</main>
${pe}<script src="/config.js"></script><script src="/marca/conta.js" data-conta="pag"></script></body></html>`).normalize('NFC'));
}
// lista enxuta para tools/cronogramas.mjs, e as páginas de cronograma entram no mapa do site
fs.writeFileSync(path.join(ROOT, 'catalogo/paginas.json'), JSON.stringify(P.map(p => ({ u: `/edital-verticalizado/${p.slug}/`, org: p.org, cargo: p.c.nome, ano: p.e.ano, pf: p.d.pf || '', id: p.e.id, i: p.i }))));
const CRO = path.join(ROOT, 'cronograma-de-estudos'), cro = fs.existsSync(CRO) ? [CRO, ...fs.readdirSync(CRO, { withFileTypes: true }).filter(x => x.isDirectory()).map(x => path.join(CRO, x.name))].map(x => [SITE + '/' + path.relative(ROOT, x) + '/']) : [];
fs.writeFileSync(path.join(ROOT, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${[[SITE + '/'], [SITE + '/sobre/'], ...(AB.length ? [[url1, HJ]] : []), [url0, ult], [SITE + '/metodo.html'], [SITE + '/artigos-mais-cobrados/'], ...cro, ...P.map(p => [p.url, p.lido]).sort((a, b) => a[0].localeCompare(b[0]))].map(([u, l]) => `<url><loc>${u}</loc>${l ? `<lastmod>${l}</lastmod>` : ''}</url>`).join('\n')}\n</urlset>\n`);
fs.writeFileSync(path.join(ROOT, 'robots.txt'), `# /auth/ e /rest/ são trechos do código do login, não páginas\nUser-agent: *\nAllow: /\nDisallow: /auth/\nDisallow: /rest/\n\nSitemap: ${SITE}/sitemap.xml\n`);
console.log(`${P.length} páginas de ${orgs} editais. Fora: ${FORA.length}`); FORA.forEach(f => console.log('  ' + f.join(' | ')));
