// O leitor da biblioteca, para o edital que a pessoa envia. tools/mk_leitor.mjs junta tudo em marca/leitor.js, que o app só baixa quando alguém envia um arquivo.
import { lerMelhor, contexto, semConteudo, semGerais } from './municipal.mjs';
import { poeQuadroMun } from './quadro_mun.mjs';
import { questoes } from './questoes.mjs';
import { marca } from './marca.mjs';
const pag = { evaluate: async (f, a) => f(a) };
// devolve os cargos com matérias, assuntos e questões; `nome` vale para o edital de um cargo só, que não traz o cargo como título
async function ler(txt, nome, banca) {
  const cargos = lerMelhor(txt, nome);
  if (semConteudo(txt, cargos)) { const v = []; v.semc = 1; return v; }
  // prefeitura com dezenas de cargos: o quadro simples resolve quase todos, e o resto passa pela leitura completa. Nos outros, a completa vem primeiro
  let X = null; const quadro = () => { try { X = X || contexto(txt); poeQuadroMun(X.linhas, cargos, X.nivel); } catch (e) {} };
  if (cargos.some(c => c.mu)) quadro(); const falta = cargos.filter(c => !c.qo); if (falta.length) { await questoes({ id: '' }, txt, falta, banca || '', pag); quadro(); }
  const fr = semGerais(txt, cargos); // o app avisa que a leitura pode ter erros
  return cargos.map(c => ({ nome: c.nome, qo: c.qo || '', ...(fr ? { fr: 1 } : {}), discs: c.discs.map(d => ({ nome: d.nome, q: d.q || 10, ...(d.v ? { v: d.v } : {}), topicos: d.topicos })) }));
}
window.CCLer = { ler, marca };
