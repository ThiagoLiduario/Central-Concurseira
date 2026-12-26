// Quadro de provas que só traz o total das gerais e das específicas: acha os números de cada cargo.
// quadro(texto) → [{g, e, pg?, pe?, it?: {matéria: questões}}]; doCargo(lista, nome) → o quadro daquele cargo, ou null quando há dúvida.
export const lim = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[–—]/g, '-').replace(/[ºª°]/g, '').replace(/\s+/g, ' ');
const NIV = 'analista|tecnic[oa]|auditor|agente|oficial|assistente|assessor|escriva[oa]|investigador|perit[oa]|delegad[oa]|procurador|promotor|defensor|juiz|enfermeir[oa]|medic[oa]|engenheir[oa]|contador|psicolog[oa]|pedagog[oa]|economista|estatistic[oa]|administrador|arquitet[oa]|bibliotecari[oa]|papiloscopista|inspetor|motorista|nivel superior|nivel medio';
const GER = 'conhecimentos (?:gerais|basicos|comuns)', ESP = 'conhecimentos (?:especificos|especializados)';
const MAT = /portugu|logic|matem|inform|legisla|direito|etica|atualid|administr|regiment|nocoes|historia|geograf|ingles|estatut|sustent|defici|human|govern|gestao|realidade|interpreta|lingua|codigo de|acessib|estrateg|orcament|lei org|raciocin|digital|controle|auditoria|normas|contab|econom|estat/;
export function quadro(texto) {
  const t = lim(texto), P = [], G = [...t.matchAll(new RegExp(`\\b${GER}\\b`, 'g'))].map(m => [m.index, m.index + m[0].length]);
  G.forEach(([i, f], n) => {
    const fim = Math.min(f + 1000, n + 1 < G.length ? G[n + 1][0] : Infinity), z = t.slice(f, fim), m = z.match(new RegExp(`\\b${ESP}\\b`)); if (!m) return;
    const c = z.slice(0, m.index).replace(/(?:prova ?\/ ?tipo )?area de conhecimento (?:numero|n[.o]*) de itens (?:(?:numero|n[.o]*) de itens )?por disciplina|\bitens\b(?= [a-z])/g, ' ').replace(/\btrt ?-? ?\d{1,2}\b|\b\d{1,2}a? regiao\b|\bn? ?\d[\d.]*\/\d{4}\b|\b(?:19|20)\d\d\b|\b\d{1,2}\.\d{1,2}(?:\.\d+)*\b/g, ' '), r = z.slice(m.index + m[0].length, m.index + m[0].length + 420), a = t.slice(Math.max(0, i - 90), i);
    if (/acert|minim|÷|\bnp1|nota (?:da|na|obtida)|\bmedia\b|habilitad|aprovad|desempate|\bidade|maior\b/.test(a.slice(-60) + ' ' + c + ' ' + r.slice(0, 40))) return;
    const it = []; for (const x of c.matchAll(/([a-z][^0-9]{3,130}?)[ (]+0?(\d{1,2})\)?(?= |$|[.;,)-])/g)) if (MAT.test(x[1])) it.push([x[1].replace(/^[^a-z]+|[^a-z]+$/g, '').replace(/^(?:disciplinas? |quantidade de |numero de |questoes |total )+/, ''), +x[2]]);
    const sr = it.reduce((q, x) => q + x[1], 0), tt = +((c.match(/\btotal (?:de questoes |das questoes )?(\d{2,3})\b/) || [])[1] || 0), s = tt > sr ? tt : sr; if (tt && tt !== sr) it.length = Math.min(it.length, 1);
    if ([...r.matchAll(/([a-z][^0-9]{3,90}?)[ (]+0?(\d{1,2})\)?(?= |$|[.;,)-])/g)].filter(x => MAT.test(x[1]) && !/analista|tecnic|auditor|agente|oficial|cargo/.test(x[1])).length > 1) return; // específicas com número por matéria: é outro quadro
    const tr = r.match(/^[^0-9]{0,70}?\b(\d{2,3}) (\d{2,3}) (\d{2,3})\b/), d = tr && +tr[1] === +tr[2] + +tr[3] ? [0, tr[2], tr[3]] : r.match(/^[^0-9]{0,360}?\b(\d{2,3}) (\d{2,3}) (\d) (\d)\b(?![.,h])/) || r.match(/^[^0-9]{0,60}?\b(\d{2,3}) (\d{2,3})\b(?: (\d) (\d)\b(?![.,h]))?/), u = r.match(/^[^0-9]{0,150}?\b(\d{2,3})\b(?![,.\/%]\d|%| ?pontos| ?minutos| ?linhas)(?: (?:quest\w+ )?(\d)\b(?![.,h]))?/), so = c.match(/^[^0-9]{0,70}?\(?(\d{2,3})\)?(?![\d,.\/%])(?: (?:quest\w+ )?(\d)\b(?![.,h]))?/), o = { i };
    if (d && (!it.length && !/\d\d/.test(c) || it.length && s === +d[1])) { o.g = +d[1]; o.e = +d[2]; if (d[3]) { o.pg = +d[3]; o.pe = +d[4]; } }
    else if (it.length && u && (it.length > 1 || s >= 10)) { o.g = s; o.e = +u[1]; }
    else if (!it.length && so && u) { o.g = +so[1]; o.e = +u[1]; if (so[2] && u[2]) { o.pg = +so[2]; o.pe = +u[2]; } }
    else return;
    if (o.g < 5 || o.e < 15 || o.g + o.e < 30 || o.g + o.e > 205 || (o.g + o.e) % 5) return;
    if (it.length > 1) o.it = it; const y = t.slice(Math.max(0, i - 700), i), w = [...y.matchAll(new RegExp(`\\b(${NIV})(?:es|s)?\\b`, 'g'))]; const nv = x => /^nivel/.test(x) ? x.slice(6) : x.slice(0, 6); o.n = w.length ? nv(w[w.length - 1][1]) : ''; o.ns = w.filter(x => x.index > y.length - 220).map(x => nv(x[1])); o.antes = y.slice(-460); P.push(o);
  });
  return P;
}
const par = p => p.g + '/' + p.e;
const nivel = n => /^(superi|analis|audito|procur|promot|defens|juiz|delega|perit|medic|engenh|contad|psicol|assess|especi|admini|arquit|econom|jornal|enferm|fisiot|pedago|biblio|progra)/.test(n) ? 'superior' : /^(medio|tecnic|agente|assist|escrev|auxili)/.test(n) ? 'medio' : '';
export function doCargo(P, nome) {
  if (!P.length) return null; if (new Set(P.map(par)).size === 1) return P[0];
  const k = lim(nome).split(/[^a-z]+/).filter(w => w.length > 3 && !/^(area|para|especialidade|judiciario|apoio|especializado|controle|externo)$/.test(w)), n0 = k[0] ? k[0].slice(0, 6) : '';
  const g0 = /^(analis|audito|procur|promot|defens|juiz|delega|perit|medic|engenh|contad|psicol|assess|especi)/.test(n0) ? 'superior' : /^(tecnic|agente|assist|oficia|escrev|auxili)/.test(n0) ? 'medio' : '';
  let C = P.filter(p => p.n && p.n === n0); if (!C.length) C = P.filter(p => p.ns.includes(n0)); if (!C.length && g0) C = P.filter(p => p.n === g0); if (!C.length) return null; if (new Set(C.map(par)).size === 1) return C[0];
  const S = C.map(p => { let s = 0; k.slice(1).forEach(w => { const j = p.antes.lastIndexOf(w); if (j >= 0) s += 1 + j / 460; }); return [s, p]; }).sort((a, b) => b[0] - a[0]);
  if (S[0][0] < 1) { const c = {}; C.forEach(p => { c[par(p)] = (c[par(p)] || 0) + 1; }); const o = Object.entries(c).sort((a, b) => b[1] - a[1]); return o[0][1] >= C.length * .75 ? C.find(p => par(p) === o[0][0]) : null; }
  return S.filter(x => S[0][0] - x[0] < .15).every(x => par(x[1]) === par(S[0][1])) ? S[0][1] : null;
}
// Quadro com uma linha por matéria: fica no leitor (tools/leitor.js), que também usa os nomes das linhas para reconhecer os títulos.
import './leitor.js';
export const tabelas = t => globalThis.CCLeitor.tabelas(t);
const semN = x => x.replace(/^(?:itens |disciplinas |topicos de )?(?:nocoes (?:gerais )?(?:de |sobre |do )?|conhecimentos (?:de |sobre )?|elementos de )/, '').replace(/ no servico publico$/, '').trim();
const pals = x => new Set(x.split(/[^a-z]+/).filter(w => w.length > 3 && !/^(direito|nocoes|geral|gerais|publica|publico|para|sobre|conhecimentos)$/.test(w)).map(w => w.slice(0, 7)));
// liga cada matéria lida a uma linha do quadro. canon: nome da matéria → código, para "Português" valer "Língua Portuguesa"
export function casa(T, discs, canon) {
  const I = T.it.map(x => ({ n: x[0], q: x[1], v: x.v || 0, k: canon(x[0]), p: pals(x[0]), d: [] })), solta = [];
  discs.forEach((d, i) => { const a = semN(lim(d.nome)), a2 = a.replace(/^direitos? (?:d[aeo]s? )?/, ''), k = canon(d.nome), p = pals(a), tem = (n, z) => (' ' + n.replace(/[^a-z0-9]+/g, ' ') + ' ').includes(' ' + z.replace(/[^a-z0-9]+/g, ' ').trim() + ' '); let b = null;
    I.forEach(x => { const n = semN(x.n), igual = n === a; const c = p.size && x.p.size ? [...p].filter(z => x.p.has(z)).length : 0, dc = c ? 2 * c / (p.size + x.p.size) : 0, varios = /,| e |\/|direito .*direito /.test(x.n);
      let s = igual ? 100 : a.length > 9 && tem(x.n, a) ? 88 + a.length / 20 : varios && a2 !== a && a2.length > 5 && tem(x.n, a2) ? 84 : dc > .99 && c > 1 ? 86 : k && x.k === k ? (varios ? 66 : 80) : a.length > 4 && !/^legislacao$/.test(a) && tem(x.n, a) ? 62 + a.length / 4 : n.length > 6 && tem(a, n) ? 50 + n.length / 4 : dc >= .6 && (c > 1 || p.size === 1) ? 20 + dc * 20 + c : 0; if (s && (!b || s > b.s)) b = { s, x }; });
    if (b) b.x.d.push([i, b.s]); else solta.push(i); });
  // uma linha só com um nome não divide as questões com matéria de nome parecido quando há uma igual
  I.forEach(x => { if (x.d.length > 1 && x.d.some(z => z[1] >= 80) && !/,| e |\/|direito .*direito /.test(x.n)) { const m = Math.max(...x.d.map(z => z[1])); x.d.filter(z => z[1] < m - 15).forEach(z => solta.push(z[0])); x.d = x.d.filter(z => z[1] >= m - 15); } });
  // linha do quadro que o programa junta com outra ("Direito Penal e Criminologia"): as questões vão para a matéria que tem o nome dela
  I.forEach(x => { if (x.d.length) return; const n = semN(x.n); if (n.length < 7) return; const i = discs.findIndex(d => (' ' + lim(d.nome).replace(/[^a-z0-9]+/g, ' ') + ' ').includes(' ' + n + ' ')); if (i >= 0) { x.d = [[i, 60]]; x.junto = 1; } });
  const tq = I.reduce((a, x) => a + x.q, 0) || 1, cq = I.filter(x => x.d.length).reduce((a, x) => a + x.q, 0); return { I, solta: solta.sort((a, b) => a - b), cob: cq / tq, disc: 1 - solta.length / discs.length };
}
// o quadro que melhor descreve o cargo: pelas matérias e, no empate, pelo nome. Provas 1 e 2 do mesmo cargo, em quadros seguidos, valem juntas.
export function tabela(P, nome, discs, canon) {
  if (!P.length) return null; const k = lim(nome).split(/[^a-z]+/).filter(w => w.length > 3 && !/^(area|para|especialidade|judiciario|apoio|especializado)$/.test(w)), n0 = k[0] ? k[0].slice(0, 6) : '', C = [...P];
  P.forEach((p, i) => { const q = P[i + 1]; if (q && !p.e && !(p.n && q.n && p.n !== q.n && q.ns.length) && !p.it.some(x => q.it.some(y => semN(y[0]) === semN(x[0]))) && p.g + q.g <= 205) C.push({ ...p, it: [...p.it, ...q.it], g: p.g + q.g, e: q.e, ev: q.ev, pt: p.pt && q.pt, dois: 1 }); });
  // palavra do nome que aparece antes de todos os quadros ("agente fazendário") não diz de qual cargo ele é
  const raro = k.slice(1).filter(w => P.length < 2 || P.filter(p => p.antes.includes(w)).length < P.length * .7);
  const nn = lim(nome) + (/^analista.*oficial de justica/.test(lim(nome)) ? ' judiciaria' : '');
  const S = C.map(p => { const fora = (p.exc || '').split(/[^a-z]+/).filter(w => w.length > 4 && !/^(cargos?|areas?|analista|tecnico|judiciario|especialidades?|ministerio|publico)$/.test(w)); if (fora.some(w => new RegExp('\\b' + w).test(nn))) return null; const m = casa(p, discs, canon), esp = m.solta.length; if (m.cob < .75 || (p.e ? !esp : m.disc < .8)) return null; let s = 2 * m.cob + (p.e ? 1.2 + .8 * m.disc : 2 * m.disc); if (n0 && (p.n === n0 || p.ns.includes(n0))) s += .5; else { const a = nivel(n0), b = nivel(p.n); if (a && b) s += a === b ? .3 : -.3; } const h = raro.filter(w => p.antes.includes(w)).length; s += Math.min(1.2, h * .5); if ((/demais|todas as|todos os/.test(p.antes) || p.exc) && !h) s += .2; if (p.ns.some(w => !lim(nome).includes(w) && !/^(superi|medio|oficia)/.test(w))) s -= .3; return { s, p, m }; }).filter(Boolean).sort((a, b) => b.s - a.s);
  if (!S.length) return null; const a = S[0], num = z => z.m.I.map(x => x.q + ':' + x.d.map(y => y[0])).join('|') + '/' + z.p.e; if (S.some(z => z !== a && a.s - z.s < .06 && num(z) !== num(a))) return null; return { ...a.p, m: a.m };
}
