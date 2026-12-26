// Questões e valor de cada matéria, na ordem do que é mais certo:
// 1. quadro do edital com uma linha por matéria, quando a soma fecha; 2. número por matéria já conferido na leitura anterior;
// 3. quadro lido em texto corrido pelo app; 4. quadro só com o total das gerais e das específicas; 5. total que a leitura anterior tinha;
// 6. total de um cargo parecido do mesmo edital. Sem nada disso fica sem número, e o app usa a média da carreira.
import fs from 'node:fs';
import { quadro, doCargo, tabelas, tabela, casa, lim } from './quadro.mjs';
const APR = JSON.parse(fs.readFileSync(new URL('./pesos_materia.json', import.meta.url), 'utf8')).m;
const nk = x => String(x).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const mesma = x => nk(x).replace(/\b(nocoes|conhecimentos) (de|sobre|basicos de|gerais de) (o |a )?/g, '').replace(/\bno servico publico\b/, '').trim();
const meio = x => Math.max(.5, Math.round(2 * x) / 2), grupos = c => [c.discs.filter(d => !d.g), c.discs.filter(d => d.g)];
const FIXA = /^(port|rlm|inf|ing|eti|x:atualidades|x:lingua (inglesa|espanhola|estrangeira).*|x:.*(sustentab|acessibilidade|deficiencia|regimento interno|historia d|geografia d|realidade|etnic|igualdade racial|codigo de etica|gestao no servico).*)$/;

// número por matéria só vale inteiro e com uma soma que o edital diz ("80 questões", "Total 80")
const somaBoa = (q, texto) => { const s = q.reduce((a, x) => a + x, 0); return q.every(x => x >= 1 && Number.isInteger(x)) && s % 5 === 0 && s >= 40 && s <= 260 && new RegExp('\\b' + s + '\\s*(?:\\([^)]{3,40}\\)\\s*)?(?:quest[õo]es|itens)|total[^0-9]{0,60}\\b' + s + '\\b', 'i').test(texto); };
/* quadro escrito à mão em fontes.json, para o edital cujo quadro sai embaralhado do PDF: "Língua Portuguesa 10; Direito Civil 8 x2; * 30 x2".
   * é o total das matérias que o quadro não separa; "=" no começo tira do cargo a matéria que o quadro não tem */
const lerQuad = (F, lim) => (F.quad || []).map(([re, t]) => { const so = /^=/.test(t), T = { it: [], e: 0, ev: 0, pt: 1, g: 0, n: '', ns: [], antes: '', exc: '', so }; t.replace(/^=\s*/, '').split(/;\s*/).filter(Boolean).forEach(x => { const m = x.match(/^(.*?)\s+(\d+)(?:\s*x([\d.]+))?$/); if (!m) throw new Error('quad de ' + F.id + ': ' + x); if (m[1] === '*') { T.e = +m[2]; T.ev = +(m[3] || 0); } else { const y = [lim(m[1]), +m[2], m[1]]; y.v = +(m[3] || 0); T.it.push(y); T.g += y[1]; } }); return { re: new RegExp(re, 'i'), T }; });

export async function questoes(F, texto, cargos, banca, page) {
  const QD = lerQuad(F, lim);
  const Q = quadro(texto), TB = tabelas(texto), nomes = [...new Set([...QD.flatMap(q => q.T.it.map(x => x[0])), ...TB.flatMap(p => p.it.map(x => x[0])), ...Q.flatMap(p => (p.it || []).map(x => x[0])), ...cargos.flatMap(c => c.discs.map(d => d.nome))])];
  const KN = new Map(await page.evaluate(L => L.map(n => [n, window.__cc.mk(n) || '']), nomes)), canon = n => KN.get(n) || '';
  // peso médio de cada matéria nas provas da carreira (0 quando não foi medida) e a chave dela
  const medias = async c => { const r = await page.evaluate(([D, nome, area, b]) => { const C = window.__cc, M = C.chaves(D), p = C.cobPf({ cargo: nome, nome: area || '' }); return [C.pesosNome(D.map(d => [M.get(d), d.nome]), (p && C.cobSel(C.COBW, p, b)) || {}), D.map(d => M.get(d) || '')]; }, [c.discs.map(d => ({ nome: d.nome, topicos: [] })), c.nome, F.area, banca]); const M = r[0]; M.k = r[1].map((k, i) => k && !k.startsWith('x:') ? k : 'x:' + nk(c.discs[i].nome).replace(/\b(nocoes|conhecimentos|fundamentos)( basic\w+| gerais)? (de|sobre|do|da|em)\b/g, '').replace(/\s+/g, ' ').trim().slice(0, 28)); return M; };
  // o quanto a matéria costuma ter a mais ou a menos que as outras do bloco, nos editais que trazem o número por matéria
  // Trabalho e Processo do Trabalho: os editais medidos são de outros órgãos, e num TRT elas são o centro da prova; ficam na média do bloco
  const trt = /^(TRT|TST)/i.test(F.sigla || F.id);
  const costume = (k, g) => { if (trt && /^p?trab$/.test(k)) return 0; const x = APR[k]; if (!x) return 0; const a = g ? 'g' : 'e', b = g ? 'e' : 'g', y = x[a + ':' + F.area] ?? x[a]; return y ?? (x[b] || 0) * .7; };
  /* divide `tot` questões entre as matérias L. Junta três contas: a média da carreira (só quando serve para aquele edital: Direito do Trabalho
     num TRT quase não aparece na média dos tribunais), o costume dos editais que trazem o número por matéria e, nas específicas, o tamanho do
     conteúdo. Medido em 95 editais com o número por matéria: erra menos que cada conta sozinha e bem menos que dividir por igual. */
  const reparte = (c, M, L, tot, q, min, ger) => {
    if (!L.length) return 0; const m = L.map(i => M[i]), s = m.reduce((a, x) => a + x, 0) || 1, usa = L.length > 1 && m.filter(Boolean).length >= Math.max(2, L.length * min) && (ger || L.every((i, z) => c.discs[i].topicos.length < 15 || m[z] / s >= .3 / L.length));
    const um = w => { const t = w.reduce((a, x) => a + x, 0); return w.map(x => x / t); }, n = L.map(i => Math.max(1, c.discs[i].topicos.length)), ml = n.reduce((a, x) => a + Math.log(x), 0) / n.length;
    const a = um(L.map((i, z) => 1 / L.length + (usa ? m[z] / s : 0))), b = um(L.map((i, z) => Math.exp(costume(M.k[i], ger) + .25 * (Math.log(n[z]) - ml)))), d = um(n.map(Math.sqrt)), w0 = L.map((i, z) => a[z] + b[z] + (ger ? 0 : d[z]));
    // cargo de especialidade: as "Noções de Direito…" do bloco específico valem bem menos que a área da pessoa
    const noc = i => /^no[cç][oõ]es de (?:direito|administra)/i.test(c.discs[i].nome), area = !ger && L.some(i => c.discs[i].topicos.length >= 8 && !/^(?:no[cç][oõ]es de |direito |legisla|processo )/i.test(c.discs[i].nome)), w = um(w0.map((x, z) => area && noc(L[z]) ? x * .45 : x));
    L.forEach((i, z) => { q[i] = meio(tot * w[z]); }); return L.length > 1 ? 1 : 0; };
  const valor = async (c, T) => { const v = T.v || await page.evaluate(([t, d, n]) => window.__cc.edValor(t, d, n), [texto, c.discs.map(({ nome, q, topicos }) => ({ nome, q, topicos })), c.nome]) || (T.pg && banca === 'FCC' ? Math.round(100 * T.pe * T.g / (T.pg * T.e)) / 100 : 0); c.discs.forEach(d => { delete d.v; if (!d.g && v >= 1.15 && v <= 6) d.v = v; }); };

  const porTabela = async c => {
    const mao = QD.find(q => q.re.test(c.nome)); let T = null;
    if (mao) { let m = casa(mao.T, c.discs, canon); if (mao.T.so && m.solta.length && !mao.T.e) { c.discs = c.discs.filter((d, i) => !m.solta.includes(i)); m = casa(mao.T, c.discs, canon); } T = { ...mao.T, m }; const F0 = m.I.filter(x => !x.d.length).map(x => x.n + ' ' + x.q); if (F0.length || m.solta.length && !mao.T.e) console.log('  quadro à mão, sem par em ' + c.nome + ': ' + F0.join(' | ') + (mao.T.e ? '' : ' ‖ ' + m.solta.map(i => c.discs[i].nome).join(' | '))); }
    else T = tabela(TB, c.nome, c.discs, canon); if (!T) return 0; const { I, solta } = T.m, M = await medias(c), q = c.discs.map(() => 0), v = c.discs.map(() => 0); let media = 0, resto = 0;
    I.forEach(x => { const L = x.d.map(y => y[0]); if (!L.length) { resto += x.q; return; } if (x.junto) { q[L[0]] += x.q; return; } if (L.length === 1) q[L[0]] += x.q; else media += reparte(c, M, L, x.q, q, .6, T.e && !L.some(i => solta.includes(i)) ? 1 : 0); L.forEach(i => { v[i] = x.v; }); });
    if (T.e) { media += reparte(c, M, solta, T.e, q, .6); solta.forEach(i => { v[i] = T.ev; }); c.discs.forEach((d, i) => { d.g = solta.includes(i) ? 0 : 1; }); } else if (solta.length) solta.forEach(i => { q[i] = resto ? meio(resto / solta.length) : 1; });
    c.discs.forEach((d, i) => { d.q = q[i]; delete d.v; if (v[i]) d.v = v[i]; }); if (!T.pt && c.discs.some(d => d.g) && c.discs.some(d => !d.g)) await valor(c, T); c.qo = media ? 'bloco' : T.e && solta.length > 1 ? 'igual' : 'edital'; return 1; }; // o quadro dá o total do grupo, e a divisão entre as matérias é estimativa

  const porMateria = c => {
    const v = c.velho, [e0, g0] = grupos(c); if (!v || !/^(edital|igual)$/.test(v.qo || '')) return 0; const us = new Set(), M = new Map(v.discs.map(d => [mesma(d.nome), d]));
    // total dividido por igual na leitura anterior: não é número por matéria (só vale se as matérias da mesma parte têm números diferentes)
    if (v.qo === 'igual') { const G = [new Set(), new Set()]; v.discs.forEach(d => { const x = c.discs.find(y => mesma(y.nome) === mesma(d.nome)); if (x) G[x.g].add(+d.q); }); if (v.discs.length !== c.discs.length || e0.length && g0.length && G[0].size < 2 && G[1].size < 2) return 0; }
    const A = c.discs.map(d => { const k = mesma(d.nome), x = M.get(k) || [...M].filter(([z, y]) => !us.has(y) && z.length > 6 && (z.startsWith(k) || k.startsWith(z))).map(y => y[1])[0]; if (x && !us.has(x)) { us.add(x); return x; } return null; });
    let sobra = v.discs.filter(d => !us.has(d)); if (sobra.length === 1 && A.filter(x => !x).length === 1) { A[A.indexOf(null)] = sobra[0]; sobra = []; }
    const n = A.filter(Boolean).length; if (v.qo === 'igual' && n < c.discs.length || n < Math.min(3, c.discs.length) || n < c.discs.length * .5 && n < v.discs.length * .7) return 0;
    const val = (v.discs.find(d => d.v) || {}).v, med = g => { const L = c.discs.flatMap((d, i) => A[i] && d.g === g ? [+A[i].q] : []).sort((a, b) => a - b); return L[L.length >> 1] || 5; };
    // matéria que a leitura anterior juntava ou chamava de outro nome: as questões que sobraram vão para as que não têm par
    const falta = c.discs.length - n, resto = sobra.reduce((a, d) => a + +d.q, 0);
    c.discs.forEach((d, i) => { d.q = A[i] ? A[i].q : resto ? Math.max(1, Math.round(resto / falta)) : med(d.g); const w = A[i] ? A[i].v : !d.g && val; if (w) d.v = w; }); c.qo = v.qo; return 1; };

  // edital que põe as gerais dentro do cargo: separa pelo que o quadro lista ou pelas matérias que são sempre gerais
  const separa = (c, T) => {
    if (grupos(c).every(x => x.length)) return 1; if (!T) return 0;
    const G = c.discs.map(d => { const k = canon(d.nome) || 'x:' + nk(d.nome), a = mesma(d.nome); return FIXA.test(k) || (T.it || []).some(t => { const b = mesma(t[0]); return a === b || b.length > 8 && a.startsWith(b) || a.length > 8 && b.startsWith(a) || canon(t[0]) && canon(t[0]) === k; }) ? 1 : 0; });
    if (!G.includes(0) || !G.includes(1)) return 0; c.discs.forEach((d, i) => { d.g = G[i]; }); return 1; };
  const porParte = async (c, T) => {
    const M = await medias(c), q = c.discs.map(() => 0); let media = 0, fixo = 0;
    for (const g of [1, 0]) { let L = c.discs.map((d, i) => i).filter(i => c.discs[i].g === g), tot = g ? T.g : T.e; if (!L.length) continue;
      if (g && T.it) { const us = new Set(), P = []; for (const i of L) { const a = mesma(c.discs[i].nome), k = canon(c.discs[i].nome), z = T.it.findIndex((t, y) => { if (us.has(y)) return false; const b = mesma(t[0]); return b === a || b.startsWith(a) || a.startsWith(b) || k && canon(t[0]) === k; }); if (z >= 0) { us.add(z); P.push([i, T.it[z][1]]); } }
        if (P.length >= Math.min(2, L.length)) { P.forEach(([i, x]) => { q[i] = x; tot -= x; }); L = L.filter(i => !P.some(x => x[0] === i)); fixo += P.length; if (!L.length) continue; if (tot <= 0) tot = L.length; } }
      if (L.length === 1) fixo++; media += reparte(c, M, L, tot, q, g ? .3 : .6, g); }
    c.discs.forEach((d, i) => { d.q = q[i]; }); await valor(c, T); c.qo = media ? 'bloco' : fixo === c.discs.length ? 'edital' : 'igual'; };
  // total de cada parte na leitura anterior, que dividia por igual
  const antes = c => { const v = c.velho, [e, g] = grupos(c); if (!v || v.qo !== 'igual' || !g.length || !e.length) return null; const ge = new Map(c.discs.map(d => [mesma(d.nome), d.g])), val = (v.discs.find(d => d.v) || {}).v; let u = 1; const T = { g: 0, e: 0, v: val };
    v.discs.forEach(d => { const x = ge.get(mesma(d.nome)); u = x !== undefined ? x : d.v ? 0 : val ? 1 : u; T[u ? 'g' : 'e'] += +d.q || 0; }); return T.g && T.e ? { ...T, g: Math.round(T.g), e: Math.round(T.e) } : null; };

  for (const c of cargos) {
    const T0 = (F.tot || []).find(x => new RegExp(x[0], 'i').test(c.nome));
    if (!T0 && await porTabela(c)) { c.lev = 1; c.de = 'tabela'; continue; }
    if (!T0 && porMateria(c) && (c.qo !== 'edital' || somaBoa(c.discs.map(d => +d.q), texto))) { c.lev = 1; c.de = 'antes'; continue; }
    c.qo = ''; c.discs.forEach(d => { d.q = 10; delete d.v; });
    const r = await page.evaluate(([t, d, n, b, a]) => { const o = window.__cc.edPesos(t, d, n, b, a); if (o) window.__cc.edValor(t, d, n); return [o, d]; }, [texto, c.discs, c.nome, banca, F.area]);
    let T = T0 ? { g: T0[1], e: T0[2], v: T0[3] } : doCargo(Q, c.nome) || antes(c);
    // o leitor em texto corrido junta linhas de quadros diferentes: o número por matéria dele só vale inteiro e com a soma que o edital dá
    if (r[0] === 'edital') { const q = r[1].map(d => +d.q), t = q.reduce((a, x) => a + x, 0), bom = somaBoa(q, texto) && (!T || Math.abs(t - T.g - T.e) < 1); if (bom && !T0) T = null; else r[0] = ''; }
    if (T && separa(c, T)) { await porParte(c, T); c.lev = 1; c.de = 'partes'; continue; }
    r[1].forEach((d, i) => { c.discs[i].q = d.q; if (d.v) c.discs[i].v = d.v; }); if (r[0] && r[0] !== 'lido') { c.qo = r[0]; c.lev = r[0] === 'edital'; c.de = 'app'; } else c.discs.forEach(d => { d.q = 10; delete d.v; });
  }
  const soma = c => { const [e, g] = grupos(c), t = L => L.reduce((a, d) => a + +d.q, 0); return g.length && e.length ? { g: Math.round(t(g)), e: Math.round(t(e)), v: (e.find(d => d.v) || {}).v } : null; };
  for (const c of cargos) { if (c.qo) continue; const [e, g] = grupos(c), p = nk(c.nome).split(' ')[0]; if (!g.length || !e.length) continue; const ref = cargos.find(x => x.lev && nk(x.nome).split(' ')[0] === p && soma(x)); if (ref) { await porParte(c, soma(ref)); c.de = 'parecido'; } }
}
