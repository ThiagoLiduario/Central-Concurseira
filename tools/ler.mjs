// Lê um edital com o leitor novo (tools/leitor.js) e devolve os cargos na ordem que os links e os planos salvos já usam.
// F.ler (em catalogo/fontes.json) traz os ajustes de cada edital: troca, ini, fim, fora, nomes, divide, soNome, semFim e
//   so / sem: expressão com os cargos que entram ou ficam de fora;  mapa: {"0": "expressão"} liga o cargo 0 de antes ao cargo novo;
//   chama: {"expressão": "nome"} troca o nome de um cargo.
import './leitor.js';
import { nomeCargo, nomeMateria } from './nome_cargo.mjs';
const R = globalThis.CCLeitor, nk = R.nk;
const SOLTA = new Set('de da do das dos e em a o ao na no nas nos com para area especialidade cargo funcao estado publico publica'.split(' '));
const pal = x => new Set(nk(x).split(' ').filter(w => w.length > 1 && !SOLTA.has(w)).map(w => w.length > 7 ? w.slice(0, 7) : w));
const simNome = (a, b) => { if (nk(a) === nk(b)) return 1.2; const p = pal(a), q = pal(b), n = [...p].filter(x => q.has(x)).length; return 2 * n / ((p.size + q.size) || 1); };
const tops = c => new Set(c.discs.flatMap(d => d.topicos).map(t => nk(t).slice(0, 26)).filter(x => x.length > 7));
// cada cargo de antes fica com um cargo novo só, pelo nome e, no empate, pelos assuntos
export function mapa(V, N, exp) {
  // "Área Judiciária e Oficial de Justiça" virou dois cargos: o número antigo fica com a Área Judiciária
  const junto = N.some(n => /, Oficial de Justiça$/.test(n.nome)); V = V.map(v => junto && / e Oficial de Justiça$/.test(v.nome) ? { ...v, nome: v.nome.replace(/ e Oficial de Justiça$/, '') } : v);
  const TV = V.map(tops), TN = N.map(tops), P = [];
  V.forEach((v, i) => N.forEach((n, j) => { const it = [...TV[i]].filter(x => TN[j].has(x)).length, c = it / (TV[i].size || 1), m = simNome(v.nome, n.nome); P.push({ i, j, m, c, s: m * 2 + c + (exp && exp[i] && new RegExp(exp[i], 'i').test(n.nome) ? 10 : 0) }); }));
  P.sort((x, y) => y.s - x.s || x.j - y.j); const de = V.map(() => null), us = new Set();
  for (const p of P) { if (de[p.i] || us.has(p.j)) continue; de[p.i] = p; us.add(p.j); }
  return de;
}
const GERAL = /^(?:analista|t[ée]cnico|agente|auditor|promotor|perito|assistente|procurador|auxiliar|especialista)(?: (?:do|da|de|judici[áa]rio|minist[ée]rio|p[úu]blico|legislativo|estadual|federal|municipal|estado|controle|externo|interno|tribunal|contas))*$/i;
// as linhas do quadro escrito à mão também dizem como o edital chama as matérias
export const doQuad = F => (F.quad || []).flatMap(q => q[1].replace(/^=\s*/, '').split(/;\s*/)).map(x => x.replace(/\s+\d+(?:\s*x[\d.]+)?$/, '').trim()).filter(x => x.length > 4);
// assinatura no fim do conteúdo ("FULANO DE TAL Procurador-Geral do Estado") não é assunto
// sem lookbehind em nada que vai para o app: o Safari só entende a partir do iOS 16.4 e, antes disso, o arquivo inteiro deixa de rodar
const ASSINA = /(?:[A-ZÀ-Ý][\wÀ-ÿ/ ]{2,40}, \d{1,2} de [a-zç]+ de \d{4}(?:\.?\s*(?:Ministr[ao]|Desembargadora?)\s+|\.\s*|\s+)|(?:Ministr[ao]|Desembargadora?)\s+|(^|[^\wÀ-ÿ]))[A-ZÀ-Ý]{2,}(?:\s+[A-ZÀ-Ý]{1,}\.?){1,9}\s+(?:Presidente|Secret[áa]ri[oa]|Procurador|Desembargador|Defensor|Ministr[ao]|Promotor|Diretor|Governador|Corregedor|Prefeit[oa])[^]*$/;
const DATA = /(?:^|[.:;]\s*)[A-ZÀ-Þ][A-Za-zÀ-ÿ ]{3,25},\s*\d{1,2}[º°]? de [a-zç]+ de 20\d\d\s*$/; // "São Paulo, 29 de agosto de 2024" no fim do edital
export const semAssina = LL => { const z = LL.findIndex((t, i) => i >= LL.length - 4 && DATA.test(t)), L0 = z >= 0 ? LL.slice(0, z + 1) : LL, f = L0[L0.length - 1], fx = f && DATA.test(f) ? f.replace(DATA, '').replace(/[\s,;:.]+$/, '').trim() : f, L = fx === f ? L0 : fx.length > 12 && !L0.slice(0, -1).some(t => t.startsWith(fx)) ? [...L0.slice(0, -1), fx] : L0.slice(0, -1), u = L[L.length - 1]; if (!u || !ASSINA.test(u)) return L; const x = u.replace(ASSINA, '$1').replace(/[\s,;:.]+$/, '').trim(); return x.length > 5 ? [...L.slice(0, -1), x] : L.slice(0, -1); };
export function lerNovo(F, texto, velho) {
  const o = { ...(F.ler || {}) }; o.mat = [...new Set([...(o.mat || []), ...doQuad(F)])]; const V = velho ? velho.cargos : [], r = R.ler(texto, { ...o, nome: (V[0] || {}).nome || F.nome || '' });
  let N = r.cargos.filter(c => c.discs.length && c.nome && (!o.so || new RegExp(o.so, 'i').test(c.nome)) && !(o.sem && new RegExp(o.sem, 'i').test(c.nome)));
  // cargo lido quase sem nada ao lado de outros completos é sobra de tabela
  const cheio = Math.max(0, ...N.map(c => c.discs.length)); N = N.filter(c => c.discs.length >= 2 || cheio < 2);
  N.forEach(c => { c.nome = nomeCargo(c.nome).replace(/\s*–\s*,/g, ',').replace(/, Área De /, ', ').replace(/^((?:Analista|T[ée]cnico) Judici[áa]rio(?: Especial)?), Área (?!Judici|Administrativa|Fim|Meio|TI\b|de Atividades)/i, '$1, ').replace(/^((?:Analista|Técnico) do MPU) \/ /, '$1, ').replace(/\s*\([^)]*retifica[^)]*\)?/i, '').replace(/Técnicoadministrativo/i, 'Técnico-Administrativo').replace(/Área Do Conhecimento /i, ''); for (const [de, para] of Object.entries(o.chama || {})) if (new RegExp(de, 'i').test(c.nome)) c.nome = para; });
  const de = mapa(V, N, o.mapa), us = new Set(de.filter(Boolean).map(p => p.j)), O = [];
  // nome: o de antes continua quando é o mesmo cargo; o novo entra quando diz mais (a especialidade, por exemplo)
  V.forEach((v, i) => { const p = de[i]; if (!p) return; const n = N[p.j]; const outros = N.filter(x => nk(x.nome).startsWith(nk(v.nome))).length; const novo = o.chama || / e Oficial de Justiça$/.test(v.nome) && p.m >= 1 || p.m < .5 && N.length > 1 || (outros > 1 || GERAL.test(v.nome)) && N.length > 1 && n.nome.length > v.nome.length; O.push({ ...n, nome: novo ? n.nome : v.nome, velho: v }); });
  N.forEach((n, j) => { if (!us.has(j)) O.push(n); });
  // dois cargos com o mesmo nome: o segundo leva o número do edital
  const c0 = {}; O.forEach(c => { const k = nk(c.nome); if (c0[k]) c.nome += c.n ? ` (cargo ${c.n})` : ` (${++c0[k]})`; else c0[k] = 1; });
  return { sobrou: V.filter((v, i) => !de[i]).map(v => v.nome), cargos: O.map(c => ({ nome: c.nome, velho: c.velho, discs: c.discs.map(d => ({ nome: nomeMateria(d.nome) || d.nome, g: d.geral ? 1 : 0, topicos: semAssina(d.topicos) })).filter(d => d.topicos.length) })) };
}
