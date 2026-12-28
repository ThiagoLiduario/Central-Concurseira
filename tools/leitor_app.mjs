// O leitor da biblioteca, para o edital que a pessoa envia. tools/mk_leitor.mjs junta tudo em marca/leitor.js, que o app só baixa quando alguém envia um arquivo.
import { lerNovo } from './ler.mjs';
import { questoes } from './questoes.mjs';
import { marca } from './marca.mjs';
import { ajeita, juntaBase } from './ajeita.mjs';
const pag = { evaluate: async (f, a) => f(a) };
// devolve os cargos com matérias, assuntos e questões; `nome` vale para o edital de um cargo só, que não traz o cargo como título
async function ler(txt, nome, banca) {
  const cargos = juntaBase(lerNovo({ id: '', nome: nome || 'Cargo' }, ajeita(txt), null).cargos.filter(c => c.discs.length));
  await questoes({ id: '' }, txt, cargos, banca || '', pag);
  return cargos.map(c => ({ nome: c.nome, qo: c.qo || '', discs: c.discs.map(d => ({ nome: d.nome, q: d.q || 10, ...(d.v ? { v: d.v } : {}), topicos: d.topicos })) }));
}
window.CCLer = { ler, marca };
