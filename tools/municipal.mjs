// Edital de prefeitura e câmara: dezenas de cargos, as matérias gerais escritas uma vez por escolaridade e o específico de cada cargo depois.
// Separa o texto por cargo antes de chamar o leitor: cada cargo fica com as gerais do nível dele e com o seu específico, e nada mais.
// Só entra no edital que a pessoa envia, e só quando rende mais cargos bons do que a leitura comum (tools/leitor_app.mjs).
import { lerNovo } from './ler.mjs';
import { nomeCargo } from './nome_cargo.mjs';
import { ajeita, juntaBase } from './ajeita.mjs';
const R = globalThis.CCLeitor, nk = R.nk;
const LIXO = /^(?:pcimarkpci\b.*|www\.pciconcursos\.com\.br|p[áa]gina\s+\d+(?:\s+de(?:\s+\d+)?)?|_{3,}|\d{1,3}|\d{1,3}\s*\|\s*p[áa]gina.*|p[áa]gina\s*\|\s*\d+)$/i;
const OFIC = new RegExp('^(?:' + 'administrador|advogad[oa]|profissional|comunicador|entrevistador|ouvidor|redator|cerimonialista|fotografo|cinegrafista|designer|musico|instalador|executor|leiturista|tecnologo|sociologo|antropologo|estatistico|atuario|taquigrafo|revisor|tradutor|capoeirista|oficineiro|brinquedista|chefe|gerente|lider|agente|ajudante|almoxarife|analista|arquitet[oa]|arquiv(?:ista|ologista)|assessor|assistente|atendente|auditor|auxiliar|bibliotecari[oa]|biologo|biomedico|bioquimico|borracheiro|calceteiro|carpinteiro|cirurgi[ao]o?|condutor|contador|contabilista|controlador|coordenador|copeir[oa]|coveiro|cozinheir[oa]|cuidador|dentista|desenhista|digitador|diretor|economista|educador|eletricista|encanador|encarregado|enfermeir[oa]|engenheir[oa]|escriturari[oa]|especialista|farmaceutic[oa]|faxineir[oa]|fiscal|fisioterapeuta|fonoaudiolog[oa]|gari|geologo|gestor|guarda|historiador|inspetor|instrutor|interprete|jardineiro|jornalista|lavador|lixeiro|maestro|maqueiro|marceneiro|mecanico|medic[oa]|merendeir[oa]|monitor|motorista|museologo|nutricionista|odontolog[oa]|oficial|operador|operario|orientador|padeiro|pedagog[oa]|pedreiro|pintor|porteiro|procurador|professor|programador|psicolog[oa]|psicopedagog[oa]|psiquiatra|ptb|pteb|publicitario|recepcionista|salva vidas|secretari[oa]|servente|servicos gerais|soldador|supervisor|tecnic[oa]|telefonista|terapeuta|tesoureiro|topografo|tradutor|tratorista|treinador|turismologo|veterinari[oa]|vigia|vigilante|visitador|zelador|zootecnista' + ')(?: |$)');
const SUP = /^(?:administrador|advogad|analista|arquitet|arquivista|assistente social|auditor|bibliotecari|biolog|biomedic|bioquimic|cirurgi|contador|controlador|dentista|economista|enfermeir|engenheir|farmaceutic|fisioterapeuta|fonoaudiolog|geolog|historiador|jornalista|medic|museolog|nutricionista|odontolog|pedagog|procurador|professor|psicolog|psicopedagog|psiquiatra|terapeuta|turismolog|veterinari|zootecnista)/;
const FUN = /^(?:ajudante|auxiliar de (?:servicos|limpeza|cozinha|pedreiro)|borracheiro|calceteiro|carpinteiro|copeir|coveiro|cozinheir|encanador|faxineir|gari|jardineiro|lavador|lixeiro|marceneiro|merendeir|operario|padeiro|pedreiro|pintor|porteiro|servente|servicos gerais|tratorista|vigia|zelador)/;
const TEC = /^(?:tecnic|auxiliar (?:administrativ|de enfermagem|em saude|de saude)|agente|assistente|escriturari|fiscal|guarda|recepcionista|telefonista|secretari|almoxarife|topografo)/;
const NIVEL = 'f(?:undamental)|medio|superior|tecnico|alfabetizad[oa]';
const reNiv = new RegExp(`^(?:cargos? )?(?:de |do |com |para )*(?:(?:nivel|escolaridade) )?(?:de )?(?:(?:ensino|escolaridade) )?(?:fundamental|medio|superior|tecnico|alfabetizad[oa])(?: (?:completo|incompleto|e|ou|tecnico|medio|superior|fundamental|nivel|ensino|profissionalizante|de|do))*$`);
const niv = s => { const x = nk(s), o = new Set(); if (/\btodos\b|\btodas\b/.test(x)) return new Set('fms'); if (/fundamental|alfabetiz|elementar|primari/.test(x)) o.add('f'); if (/medio|tecnico/.test(x)) o.add('m'); if (/superior|graduacao/.test(x)) o.add('s'); return o; };
const NUM = /^\d{1,2}(?:\.\d{1,2}){0,4}\s*[.)–-]?\s+(?=\S)/, SGL = /^\[[A-Z]{2}\]\s*/;
const tira = l => l.replace(NUM, '').replace(SGL, '').trim();
const fimP = s => /[.;:!?)]$/.test(s);
const GER = /^(?:conhecimentos? (?:gerais|geriais|basicos|comuns)|(?:parte|nucleo) (?:geral|comum)|conteudos? (?:geral|gerais|comum|comuns|basicos?))$/, ESP = /^(?:conhecimentos?|conteudos?|parte) especific[oa]s?$/;

export function partes(txt) {
  const T = String(txt).split('\n').map(l => l.replace(/\s+/g, ' ').replace(/CONHECIMENTOS(?=GERAIS|ESPEC)/, 'CONHECIMENTOS ').replace(/^((?:\d{1,2}\.)*\d{1,2}\.? \[[A-Z]{2}\] [A-ZÀ-Þ ]+:)(?=\d)/, '$1 ').trim()), ct = new Map(); T.forEach(l => l && ct.set(l, (ct.get(l) || 0) + 1));
  const L = T.filter(l => l && !LIXO.test(l) && !(ct.get(l) >= 4 && l.length > 9 && /concurso|edital|prefeitura|c[âa]mara municipal|munic[íi]pio de|estado d|cnpj|\bcep\b|\bfone\b|avenida|\brua\b/i.test(l)));
  // onde começa o conteúdo: o último título "conteúdo programático" com Português logo depois
  const reC = /^(?:\d{1,2}[.)]?\s*)?(?:anexo\s+\S{1,5}\s*[-–:.]*\s*)?(?:d[oa]s?\s+)?(?:conte[úu]dos?\s+program[áa]ticos?|programas?(?:\s+das\s+provas)?)\W*\d?$/i; let ini = -1;
  L.forEach((l, i) => { if (l.length < 80 && reC.test(l) && L.slice(i + 1, i + 70).some(x => /^(?:l[íi]ngua\s+)?portugu[êe]sa?\b/i.test(tira(x)))) ini = ini >= 0 && i - ini < 25 ? ini : i; }); if (ini < 0) { const k = L.findIndex((x, i) => i > L.length * .3 && x.length < 60 && /^(?:l[íi]ngua\s+)?portugu[êe]sa?\b/i.test(tira(x)) && !/\d/.test(x) && L.slice(i, i + 400).some(y => ESP.test(nk(tira(y)))) && L.slice(i + 1, i + 4).join(' ').length > 120); if (k > 0) ini = k - 1; }
  if (ini < 0) return null;
  let fim = L.length; for (let i = ini + 20; i < L.length; i++) if (/^(?:\d{1,2}[.)]?\s*)?anexo\s+[ivx\d]+\b/i.test(L[i]) && L[i].length < 110 && !/conte[úu]do|program/i.test(L[i]) && !/^anexo\s+[ivx\d]+\s+(?:d[aeo]|à)\s+(?:lei|resolu|decreto|portaria)/i.test(L[i])) { fim = i; break; }
  const fora = [...L.slice(0, ini), ...L.slice(fim)], C = L.slice(ini + 1, fim).filter(l => !(l.length < 80 && reC.test(l))), FN = fora.map(nk), FJ = ' ' + FN.join(' ') + ' ', FS = new Set(FN);
  const DEP = /^(?:\d|cr\b|cadastro|ensino|nivel|superior|medio|fundamental|curso|vaga|reserva|formacao|diploma|graduacao|r )/, INI = new Map(); FN.forEach(x => { const w = x.split(' ')[0]; (INI.get(w) || INI.set(w, []).get(w)).push(x); });
  const semNum = x => x.replace(/^(?:\d+ )+/, ''), FS2 = new Set(FN.map(semNum));
  const forte = n => FS.has(n) || FS2.has(n) || (INI.get(n.split(' ')[0]) || []).some(x => x.startsWith(n + ' ') && DEP.test(x.slice(n.length + 1)));
  const tabela = n => (INI.get(n.split(' ')[0]) || []).some(x => x.startsWith(n + ' ') && /^(?:\d|cr\b|cadastro|ensino|nivel|superior|medio|fundamental)/.test(x.slice(n.length + 1)));
  const fraca = n => FJ.includes(' ' + n + ' ');
  const tit = i => { const l = C[i]; if (l === undefined) return ''; const s = tira(l), c = s.split(/:\s/)[0]; return (/^[A-ZÀ-Þ]/.test(s) && (R.ehMat(s.replace(/:$/, '')) && s.length < 90 && !/[.;,]$/.test(s) && (s === s.toUpperCase() || NUM.test(l) || !i || fimP(C[i - 1]) || C[i - 1].length < 60) || c !== s && c.length < 70 && R.ehMat(c))) ? c.replace(/:$/, '') : ''; };
  // nome de cargo sozinho na linha
  const nomeDe = i => { const l = C[i]; if (!l) return ''; const num = NUM.test(l), s = tira(l).replace(/:$/, '').trim(); if (s.length < 4 || s.length > 95 || /[.;!?,]$/.test(s) || /\d{3,}/.test(s) || !/^[A-ZÀ-Þ]/.test(s)) return ''; const n = nk(s); if (n.split(' ').length > 13 || GER.test(n) || ESP.test(n) || reNiv.test(n) || /^(?:anexo|capitulo|cronograma|conteudo|observac|atribuic|requisit|sugest|bibliograf|referenc)/.test(n)) return '';
    const cx = s === s.toUpperCase(), of = OFIC.test(n); if (!of && R.ehMat(s)) return ''; if (i && !cx && !num && !fimP(C[i - 1]) && C[i - 1].length > 60) return '';
    if (cx || num) return of ? (forte(n) || fraca(n) ? s : '') : tabela(n) && !/^(?:ministerio|departamento|direcao|secretaria|prefeitura|camara|estado|municipio|governo|conhecimentos|especialidade|area|para|cargo|quadro)\b/.test(n) ? s : ''; return (forte(n) || of && fraca(n)) && of && (!!tit(i + 1) || /^conhecimentos? especificos?\b/.test(nk(tira(C[i + 1] || ''))) || GER.test(nk(C[i + 1] || ''))) ? s : ''; };
  const nivTit = l => { const m = l.match(/^(.{4,70}?)\s*(?:[\/–(-]|\bpara\b|(?=n[íi]vel\b))\s*((?:os\s+)?(?:todos\s+os\s+(?:n[íi]veis|cargos)|(?:cargos\s+)?(?:de\s+|com\s+)?(?:n[íi]vel|ensino)\s+[^.;:]{4,50}?))\)?\s*:?$/i); if (!m || l.length > 125) return null; const s = tira(m[1]).replace(/[\s–-]+$/, ''), N = niv(m[2]), r = nk(m[2]); if (!N.size || !/^(?:os )?todos os (?:niveis|cargos)$/.test(r) && !reNiv.test(r)) return null; return R.ehMat(s) || GER.test(nk(s)) ? { nome: s, niv: N } : null; };
  const cod = C.filter(l => SGL.test(l.replace(NUM, ''))).length > 2, reEdu = /^conte[úu]dos?\s+(?:comum\s+|b[áa]sico\s+)?para\s+(?:todos\s+)?(?:os\s+)?(?:profissionais|cargos|professores|servidores)\s+(?:d[ae]\s+)?(?:[áa]rea\s+d[ae]\s+)?(educa|sa[úu]de)/i;
  const S = [], nova = N => { const s = { niv: N || new Set(), nomes: [], ger: [], cg: [], com: [] }; S.push(s); return s; }; let sec = nova(), cur = null, g = null, onde = 'ger';
  const abreGer = (nome, N) => { if (!sec.est) sec.est = nome === nome.toUpperCase() ? 'cx' : 'min'; g = { nome, niv: N, tx: [] }; sec.ger.push(g); onde = 'ger'; cur = null; bib = 0; };
  let avulsas = 0, bib = 0;
  for (let i = 0; i < C.length; i++) {
    const l = C[i], s = tira(l), n = nk(s); if (/^\*{2,}$/.test(l)) continue;
    if (s.length < 75 && reNiv.test(n) && !/[.;,]$/.test(s) && (i === 0 || fimP(C[i - 1]) || /^\*/.test(C[i - 1]) || C[i - 1].length < 75)) { sec = nova(niv(s)); g = null; cur = null; onde = 'ger'; continue; }
    const pg = s.match(/^[–-]?\s*(?:conte[úu]do\s+|conhecimentos\s+)?para\s+(?:os?\s+|as?\s+)?(?:cargos?\s+(?:de\s+|d[oa]\s+)?)?([^.;]{4,240}):$/i); if (pg) { const X = pg[1].split(/,\s*|\s+e\s+(?=[A-ZÀ-Þ])/).map(x => x.trim()).filter(Boolean); if (X.length && X.every(x => fraca(nk(x)))) { const N = sec.niv; sec = nova(N); sec.nomes = X; g = null; cur = null; onde = 'ger'; continue; } }
    const ge = s.length < 110 && s.match(reEdu); if (ge) { if (sec.cg.length) sec = nova(); abreGer('CONHECIMENTOS ' + (/educa/i.test(ge[1]) ? 'PEDAGÓGICOS' : 'DE SAÚDE'), null); g.grupo = /educa/i.test(ge[1]) ? 'e' : 's'; continue; }
    if (/^(?:sugest\S+|refer[êe]ncias?|indica\S+)\s+(?:de\s+)?bibliogr[áa]fic|^bibliografia\b/i.test(s)) { bib = 1; continue; }
    const nt = nivTit(l); if (nt) { if (sec.cg.length) sec = nova(); abreGer(nt.nome, nt.niv); avulsas++; continue; }
    if (GER.test(n) && (tit(i + 1) || nivTit(C[i + 1] || '') || reNiv.test(nk(tira(C[i + 1] || ''))) || nomeDe(i + 1))) { if (cur && cur.inteiro) { cur.tx.push(l); continue; } if (sec.cg.length) sec = nova(sec.niv); cur = null; onde = 'ger'; g = null; continue; }
    if (ESP.test(n)) { if (cur && cur.inteiro) { cur.tx.push(l); continue; } if (cur) continue; onde = 'esp'; cur = null; g = null; continue; }
    const nm = nomeDe(i); if (nm) { let j = i; const X = [nm]; while (nomeDe(j + 1)) X.push(nomeDe(++j)); const dp = C[j + 1] || '', ast = /^\*{2,}$/.test(dp), t2 = tit(j + 1), ger2 = t2 && /portugues|^conhecimentos? gerais/.test(nk(t2)) || GER.test(nk(dp));
      // "Assistente de Informática, Assistente de RH e Motorista": um conteúdo para vários cargos
      const X2 = X.flatMap(x => { const p = x.split(/\s*[,;\/]\s*|\s+e\s+/i); return p.length > 1 && p.every(y => OFIC.test(nk(y))) ? p : [x]; });
      const junto = X2.length > 1 && ger2 && !ast && sec.cg.some(c => c.inteiro); // no edital em que cada cargo traz tudo, dois nomes seguidos: o conteúdo é do último, salvo cargos irmãos
      if (!junto && X.length > 1 && (ast || ger2) || X.length === 1 && ast) { if (sec.ger.length || sec.cg.length) sec = nova(); sec.nomes.push(...X); i = j + (ast ? 1 : 0); onde = 'ger'; g = null; cur = null; continue; }
      bib = 0; cur = { nomes: junto && new Set(X2.map(x => nk(x).split(' ')[0])).size > 1 ? X2.slice(-1) : X2, tx: [], inteiro: !!ger2 && (X.length === 1 || junto) }; sec.cg.push(cur); onde = 'esp'; i = j; continue; }
    if (cur && !cur.inteiro && /^(?:lingua )?portugues/.test(nk(tit(i))) && (s === s.toUpperCase() || NUM.test(l) || SGL.test(s) || sec.est === 'min' && sec.ger.some(x => /portugues/.test(nk(x.nome))))) { const N = sec.niv; sec = nova(N); }
    else if (cur) { if (!bib) cur.tx.push(l); continue; }
    if (onde === 'esp') { sec.com.push(l); continue; }
    const t = tit(i); if (t && !(sec.est === 'cx' && t !== t.toUpperCase() && !SGL.test(l.replace(NUM, ''))) && (!cod || SGL.test(l.replace(NUM, ''))) && (!bib || s === s.toUpperCase()) && !(g && g.grupo && s !== s.toUpperCase()) && (/^\d/.test(l) || SGL.test(s) || s === s.toUpperCase() || C[i].includes(':') || !g || !g.niv) ) { const up = s.replace(/^([^:]{3,90}?):\s*/, ''); abreGer(t, null); if (up !== s) g.tx.push(up); continue; }
    if (g && !bib) g.tx.push(l);
  }
  return { S, avulsas, FN, forte };
}
// nível do cargo pelo quadro de vagas, quando o conteúdo não diz: a linha do cargo, as de baixo e o título de cima
const reQ = /\b(?:(?:ensino|nivel|escolaridade|curso) (?:de )?(fundamental|medio|superior|tecnico|alfabetizad)|(superior|fundamental|medio) (?:completo|incompleto|em\b|na area)|(alfabetizad)|(graduacao) (?:em|completa)|(diploma) )/;
function nivelDe(nome, FN) {
  const n = nk(nome), c = {}, J = ' ' + FN.join(' ') + ' ', k = SUP.test(n) ? 's' : FUN.test(n) ? 'f' : TEC.test(n) ? 'm' : ''; let p = -1;
  while ((p = J.indexOf(' ' + n + ' ', p + 1)) >= 0) { const d = J.slice(p + n.length + 1, p + n.length + 260), m = d.match(reQ), a = J[p - 1]; if (!m || !/\d|^ (?:ensino|nivel|superior|medio|fundamental)/.test(d.slice(0, m.index + 1)) || m.index > 130) continue; const w = m[1] || m[2] || m[3] || m[4] || m[5], v = /fund|alfab/.test(w) ? 'f' : /medio|tecnico/.test(w) ? 'm' : 's'; c[v] = (c[v] || 0) + 1; }
  const O = Object.entries(c).sort((x, y) => y[1] - x[1]); if (O.length && (O.length === 1 || O[0][1] > O[1][1])) return O[0][0];
  // quadro dividido por nível: o título de escolaridade logo acima
  const T = new Set(); FN.forEach((x, i) => { const y = x.replace(/^(?:\d+ )+/, ''); if (y !== n && !y.startsWith(n + ' ')) return; for (let j = i - 1; j > Math.max(0, i - 160); j--) if (reNiv.test(FN[j].replace(/^(?:\d+ )+/, ''))) { const v = niv(FN[j]); if (v.size === 1) T.add([...v][0]); return; } });
  if (T.size === 1) return [...T][0]; return O.length ? (O.some(x => x[0] === k) ? k : '') : k;
}
// as gerais vão em uma linha só: "Estatísticas:" no começo de uma linha de Matemática não é outra matéria
const junta = L => L.reduce((a, l) => !a ? l : /[a-zà-ÿ]-$/.test(a) && /^[a-zà-ÿ]/.test(l) ? a.slice(0, -1) + l : a + ' ' + l, '');
const NN = { f: 'Ensino Fundamental', m: 'Ensino Médio', s: 'Ensino Superior' };
export function municipal(txt) {
  let P; try { P = partes(txt); } catch (e) { return []; } if (!P) return [];
  const { S, FN } = P, comCg = S.filter(s => s.cg.length), porSec = comCg.length > 1 || comCg.length === 1 && comCg[0].ger.length && S.filter(s => s.ger.length).length === 1, O = [];
  const soltas = S.flatMap(s => s.ger.map(x => ({ ...x, niv: x.grupo ? null : x.niv || (s.niv.size ? s.niv : null), sec: s })));
  const EDU = /^(?:professor|pedagog|psicopedagog|educador|monitor|diretor|coordenador ped|supervisor|orientador|pteb|ptb|cuidador)/, SAU = /medic|enferm|saude|dentista|odonto|farmac|fisio|fono|nutri|psicolog|veterin|bioqu|biomed|terapeuta|endemias|sanitari|radiolog/;
  const tem = new Set(soltas.flatMap(x => x.niv && x.niv.size < 3 ? [...x.niv] : []));
  // cada parte é lida sozinha: as gerais uma vez por nível, e o específico com o nome do cargo. Assim uma não entra na outra
  const M = new Map(), le = (cg, ge, X) => { try { return lerNovo({ id: '', nome: 'x' }, ['CONTEÚDO PROGRAMÁTICO', 'CONHECIMENTOS BÁSICOS', ...ge, ...(X.length ? ['CONHECIMENTOS ESPECÍFICOS', 'CARGO 1: ' + cg, ...X] : [])].join('\n'), null).cargos.flatMap(c => c.discs); } catch (e) { return []; } };
  const tem1 = (L, t) => { const z = nk(t).slice(0, 24); return L.some(d => d.topicos.some(y => nk(y).includes(z))); };
  const gerais = g => { const ch = JSON.stringify(g); if (M.has(ch)) return M.get(ch); const solto = typeof g[0] === 'string', L = le('', solto ? g : g.map(x => x.nome.toUpperCase() + ': ' + x.tx), []).map(d => ({ ...d, g: 1 }));
    // matéria que o leitor não segurou ("Conhecimentos Gerais: História, turismo…") entra assim mesmo
    if (!solto) g.forEach((x, k) => { if (x.tx.length < 40) return; const T = R.assuntos(x.tx), a = nk(x.nome); if (T.length && !L.some(d => nk(d.nome) === a) && !tem1(L, T[0])) L.splice(Math.min(k, L.length), 0, { nome: R.titulo(x.nome), g: 1, topicos: T }); }); M.set(ch, L); return L; };
  const FIC = 'LÍNGUA PORTUGUESA: Crase. Pontuação.', especificos = (cg, X0, ch) => { const k0 = ch && ch + X0.length + X0[0]; if (k0 && M.has(k0)) return M.get(k0); const X = [X0[0].replace(/^\d{1,2}(?:\.\d{1,2}){1,4}\.?\s+(?=conhecimentos)/i, '').replace(/^conhecimentos? espec[íi]ficos?\s*:\s*/i, ''), ...X0.slice(1)], T = R.assuntos(junta(X)); let r = [];
    for (const n of [cg.toUpperCase(), 'TÉCNICO']) { const L = le(n, [FIC], X), f = L.find(d => /portugues/.test(nk(d.nome)) && d.topicos.length === 2 && /^crase$/i.test(d.topicos[0])); r = L.filter(d => d !== f).map(d => ({ ...d, g: 0 })); if (f && r.length && T.length && (tem1(r, T[0]) || tem1(r, T[T.length - 1]))) break; r = []; }
    // o leitor só segura o que tem nome de matéria: se mais de um terço do trecho ficou de fora, vale o trecho inteiro
    const tam = L => L.reduce((a, t) => a + nk(t).length, 0), cob = tam(r.flatMap(d => [d.nome, ...d.topicos])) / (tam(X) || 1), cobT = tam(T) / (tam(X) || 1); if (r.length && cob < .65 && cobT > cob + .15) r = [];
    if (!r.length && T.length) r = [{ nome: 'Conhecimentos Específicos', g: 0, topicos: T }]; if (k0) M.set(k0, r); return r; };
  const poe = (nome, s, tx) => { let G; const doG = x => !x.grupo || (x.grupo === 'e' ? EDU : SAU).test(nk(nome));
    if (s.ger.length && porSec) G = s.ger; else G = null;
    if (!G || G.some(x => x.niv)) { const nv = [...(s.cg.length && s.niv.size === 1 && porSec ? s.niv : [])][0] || (k => tem.has(k) ? k : '')(nivelDe(nome, FN)), base = (G || soltas).filter(x => !x.niv || x.niv.size === 3), com = (G || soltas).filter(x => x.niv && x.niv.size < 3); G = [...com.filter(x => nv ? x.niv.has(nv) : true).map(x => nv ? x : { ...x, nome: x.nome + ' (' + [...x.niv].map(k => NN[k]).join(' e ') + ')' }), ...base]; }
    G = G.filter(doG); while (tx.length && !nk(tx[0])) tx = tx.slice(1);
    let own = null; const g0 = G.map(x => ({ nome: x.nome, tx: junta(x.tx) })); let X = tx; if (s.inteiro) { const q = tx.findIndex(l => ESP.test(nk(tira(l)))); own = q > 0 ? tx.slice(0, q) : tx; X = q > 0 ? tx.slice(q + 1) : []; }
    const D = [], entra = L => L.forEach(d => { if (!D.some(y => nk(y.nome) === nk(d.nome))) D.push({ ...d, topicos: [...d.topicos] }); });
    if (own) entra(gerais(own)); if (g0.length) { const B = gerais(g0); if (!own) entra(B); else for (const d of [...B].reverse()) { const y = D.find(z => nk(z.nome) === nk(d.nome)); if (y) y.topicos = [...d.topicos, ...y.topicos.filter(t => !tem1([d], t))]; else D.unshift({ ...d, topicos: [...d.topicos] }); } } if (junta(s.com).length > 60) entra(especificos('TÉCNICO', s.com, 'com')); if (X.length) for (const d of especificos(nome, X)) { const y = D.find(z => !z.g && nk(z.nome) === nk(d.nome)); if (y) y.topicos.push(...d.topicos.filter(t => !tem1([y], t))); else if (D.some(z => nk(z.nome) === nk(d.nome))) D.push({ ...d, nome: d.nome + ' (específica)' }); else D.push({ ...d, topicos: [...d.topicos] }); }
    D.forEach(d => { const m = d.nome.match(/^.{3,60}?\s(Conhecimentos? (?:na [ÁA]rea|Espec[íi]ficos?).*)$/i); if (m) d.nome = m[1]; });
    if (!D.length || O.some(o => nk(o.nome) === nk(nome) && o.sx === X.length)) return;
    O.push({ nome: nome === nome.toUpperCase() ? nomeCargo(R.titulo(nome)) : nome, discs: D, mu: 1, sx: X.length }); };
  for (const s of S) { for (const c of s.cg) for (const nome of c.nomes) c.inteiro ? poe(nome, { ...s, com: [], inteiro: 1 }, c.tx) : poe(nome, s, c.tx); if (!s.cg.length && s.nomes.length && s.ger.length && comCg.length) for (const nome of s.nomes) if (!S.some(z => z.cg.some(c => c.nomes.some(x => nk(x) === nk(nome))))) poe(nome, { ...s, cg: [1] }, []); }
  return O;
}
// cargo que dá para usar: nome de cargo, português e mais duas matérias, nenhuma repetida por escolaridade, nenhuma com o edital inteiro dentro
const bom = c => { const N = c.discs.map(d => nk(d.nome)); return c.nome.length > 3 && !/^cargo$| d[eao]$/i.test(c.nome) && N.length >= 3 && N.length <= 26 && N.some(x => /portugues/.test(x)) && !N.some(x => /\bnivel\b|ensino (?:fundamental|medio|superior)|^\d+ |\b(?:lp|ce|cg|ma) |^cargo/.test(x)) && N.filter(x => /portugues/.test(x)).length === 1 && (c.sx === 0 || c.discs.some(d => !d.g)) && !c.discs.some(d => d.topicos.length > 220); };
// a leitura comum e a de prefeitura, a que render mais cargos bons
export function lerMelhor(txt, nome) {
  const soUm = L => new Set(L.filter(bom).map(c => nk(c.nome))).size;
  const A = juntaBase(lerNovo({ id: '', nome: nome || 'Cargo' }, ajeita(txt), null).cargos.filter(c => c.discs.length)), a = soUm(A);
  const B = municipal(txt), b = soUm(B); return b > 1 && b > a * (A.length && a >= A.length * .9 ? 1.35 : 1) && b >= B.length * .75 ? B : A;
}
// o que fica fora do conteúdo (onde está o quadro de questões) e o nível de cada cargo
export function contexto(txt) { let P = null; try { P = partes(txt); } catch (e) {} const FN = P ? P.FN : String(txt).split('\n').map(l => l.replace(/\s+/g, ' ').trim()).filter(Boolean).map(nk); return { linhas: String(txt).split('\n').map(l => l.trim()).filter(Boolean), nivel: n => nivelDe(n, FN) }; }
// arquivo sem o conteúdo programático: a retificação, ou o edital que deixa as matérias em anexo separado
export const semConteudo = (txt, C) => { const t = nk(txt); return txt.length > 12000 && ['ortografia', 'crase', 'concordancia', 'regencia', 'pontuacao', 'interpretacao de texto', 'coesao', 'acentuacao'].filter(x => t.includes(x)).length < 2 && !C.some(c => c.discs.filter(d => d.topicos.length >= 4).length >= 3); };
// o edital tem Português como título e nenhum cargo lido ficou com ele: a leitura perdeu as gerais
export const semGerais = (txt, C) => C.length && !C.some(c => c.discs.some(d => /portugues/.test(nk(d.nome)))) && String(txt).split('\n').slice(-Math.ceil(String(txt).split('\n').length * .6)).some(l => l.length < 60 && /^[\s\d.)–-]*(?:\[LP\]\s*)?l[íi]ngua\s+portuguesa\s*:?\s*$/i.test(l));
