// O que foi conferido à mão sobre um cargo e não está no edital: o que caiu na última prova dele, questão por questão,
// a nota do assunto que só existe naquele lugar (lei municipal), os pontos da discursiva e o que vale saber do concurso.
// Também corrige o que o edital traz resumido demais (o CTB em um assunto só) ou em dobro, e as questões por matéria contadas na prova.
// Fonte: tools/notas.json. O app lê `ca`, `df`, `ob` do cargo em catalogo/editais/<id>.json.
// Etapas do concurso que pedem preparo (objetiva, discursiva, sentenças, teste físico, oral), na ordem do edital, e os índices do
// teste físico: tools/etapas.json. "+" junta o que é no mesmo dia. O app lê `et` e `tf` do cargo.
// Uso: node tools/notas.mjs   (reaplica nos editais; catalogo.mjs chama sozinho quando relê um deles)
import fs from 'node:fs';
import path from 'node:path';
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
let N = null; const ler = () => N || (N = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools/notas.json'), 'utf8')));
// iguais aos do app (index.html): se mudar lá, muda aqui
export const norm = s => String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9.\/ ]+/g, ' ').replace(/\s+/g, ' ').trim();
export const chave = (d, t) => { let h = 5381; for (const c of norm(d) + '|' + norm(t)) h = (h * 33 ^ c.charCodeAt(0)) >>> 0; return h.toString(36); };
let ET = null; const etapas = () => ET || (ET = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools/etapas.json'), 'utf8')));
function poeEtapas(ed) {
  const x = etapas()[ed.id];
  // só entra etapa lida por alguém no edital que está no ar: se o endereço mudou (retificação ou concurso novo), sai até conferir de novo
  const mudou = x && x.u && ![].concat(ed.fonte || []).includes(x.u); if (mudou) console.log(`  etapas de ${ed.id}: o edital mudou de endereço, conferir de novo`);
  if (!x || mudou) { for (const c of ed.cargos) { delete c.et; delete c.tf; } return ed; }
  for (const c of ed.cargos) { const m = typeof x.et === 'string' ? x.et : (x.et.find(([r]) => new RegExp(r, 'i').test(c.nome)) || [])[1], discs = c.discs; delete c.discs; delete c.et; delete c.tf; if (m) c.et = m; if (x.tf && /taf/.test(m || '')) c.tf = x.tf; c.discs = discs; }
  return ed;
}
// quando o robô relê um edital, cada etapa precisa continuar aparecendo no texto; a que sumiu tira o caminho inteiro do cargo
const PROVA = { obj: /objetiv|preambular/gi, dis: /discursiv|dissertativ|subjetiv|escrita|reda[çc][ãa]o|especializada/gi, sen: /senten[çc]a/gi, taf: /(aptid|capaci)\S+ f[íi]sica|biof[íi]sic/gi, dig: /digita[çc][ãa]o|operador de micro/gi, ora: /provas? ora(l|is)/gi, tri: /tribuna/gi, pra: /prova pr[áa]tica/gi };
export function confereEtapas(ed, texto) {
  if ((etapas()[ed.id] || {}).n) return ed; // as fases estão em outro documento, conferido à mão (campo n)
  const t = String(texto).replace(/\s+/g, ' ');
  for (const c of ed.cargos) { if (!c.et) continue; const f = c.et.split(/[ +]/).filter(k => (t.match(PROVA[k]) || []).length < 2); if (f.length) { console.log(`  etapas de ${ed.id}, ${c.nome}: não achei ${f.join(', ')} no texto novo, conferir`); delete c.et; delete c.tf; } }
  return ed;
}
export function poeNotas(ed) {
  poeEtapas(ed);
  const x = ler()[ed.id]; if (!x) return ed;
  for (const c of ed.cargos) {
    if (x.cargo && !new RegExp(x.cargo, 'i').test(c.nome)) continue;
    // matéria que é a mesma de outra (as duas línguas à escolha), assuntos reescritos à mão e questões contadas na prova
    // `nomes`: matéria que o edital abre com o nome de duas e separa logo depois
    for (const [a, b] of Object.entries(x.nomes || {})) if (!c.discs.some(d => d.nome === b)) for (const d of c.discs) if (d.nome === a) d.nome = b;
    if (x.sai) c.discs = c.discs.filter(d => !x.sai.includes(d.nome));
    for (const [d, L] of Object.entries(x.assuntos || {})) { const D = c.discs.find(y => y.nome === d); if (D) D.topicos = [...L]; else console.log(`  notas de ${ed.id}: sem a matéria ${d}`); }
    if (x.questoes) { for (const D of c.discs) { if (x.questoes[D.nome]) D.q = x.questoes[D.nome]; else console.log(`  notas de ${ed.id}: sem questões de ${D.nome}`); } const r = c.discs; delete c.discs; c.qo = 'prova'; c.pwa = x.ano; c.discs = r; }
    const ca = {}, tem = (d, t) => { const D = c.discs.find(y => y.nome === d); if (!D || !D.topicos.includes(t)) console.log(`  notas de ${ed.id}: sem par, ${d}: ${t.slice(0, 60)}`); return chave(d, t); };
    for (const [d, L] of Object.entries(x.caiu || {})) for (const [t, q] of Object.entries(L)) ca[tem(d, t)] = [q.length];
    for (const [d, L] of Object.entries(x.nota || {})) for (const [t, n] of Object.entries(L)) { const k = tem(d, t); (ca[k] = ca[k] || [0])[1] = n; }
    const discs = c.discs; delete c.discs;
    if (Object.keys(ca).length) { c.ca = ca; c.caa = x.ano; }
    if (x.discursiva) c.df = Object.fromEntries(Object.entries(x.discursiva).map(([d, p]) => [norm(d), p]));
    if (x.sobre) c.ob = x.sobre;
    c.discs = discs;
  }
  return ed;
}
if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname)) for (const id of new Set([...Object.keys(ler()), ...Object.keys(etapas()), ...fs.readdirSync(path.join(ROOT, 'catalogo/editais')).filter(f => /"et":"/.test(fs.readFileSync(path.join(ROOT, 'catalogo/editais', f), 'utf8'))).map(f => f.replace(/\.json$/, ''))])) {
  const f = path.join(ROOT, 'catalogo/editais', id + '.json'); if (!fs.existsSync(f)) { console.log('sem edital: ' + id); continue; }
  fs.writeFileSync(f, JSON.stringify(poeNotas(JSON.parse(fs.readFileSync(f, 'utf8')))).normalize('NFC')); console.log('notas: ' + id);
}
