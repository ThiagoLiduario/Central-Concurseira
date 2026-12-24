// Limpa o texto dos assuntos lidos dos PDFs: ligaduras perdidas, palavra partida no fim da linha, cabeçalho e rodapé
// que entraram no meio do assunto, links e contatos. Só mexe na escrita; não junta, não separa nem reordena assuntos.
// Uso direto: node tools/polir.mjs  (limpa catalogo/editais e acerta a contagem em catalogo/index.json)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const L = 'A-Za-zÀ-ÖØ-öø-ÿ';
// ligaduras: em alguns PDFs "ti", "fi", "fl" viram um caractere sem significado
const LIG = [[new RegExp(`(?<=[${L}])\\u0000(?=[${L}])|\\u019f`, 'g'), 'ti'], [/\u01a1/g, 'tí'], [/\u0130(?=[a-zà-ÿ])/g, 'fí'], [/\ufb01|\ue05f/g, 'fi'], [/\ufb02|\ue060/g, 'fl'], [/\ufb00/g, 'ff'], [/[\u0000-\u0008\u000b-\u001f\u00ad\u200b-\u200f\ue000-\uf8ff\ufffd]/g, ' ']];
const PREF = /^(ante|anti|auto|co|contra|entre|ex|extra|inter|intra|infra|macro|micro|mini|multi|neo|não|pan|para|pós|pré|pró|proto|pseudo|recém|semi|sem|sobre|sócio|sub|super|supra|técnico|tele|ultra|vice|além)$/i;

export function vocabulario(editais) {
  const V = new Map(), re = new RegExp(`[${L}]+(?:-[${L}]+)*`, 'g');
  for (const e of editais) for (const c of e.cargos) for (const d of c.discs) for (const t of d.topicos) for (const [k, r] of [[t, 0]]) for (const m of k.matchAll(re)) { if (/^- [a-zà-ÿ]/.test(k.slice(m.index + m[0].length))) continue; const w = m[0].toLowerCase(); V.set(w, (V.get(w) || 0) + 1); }
  return V;
}
const junta = V => (_, a, b) => { const A = a.toLowerCase(), B = b.toLowerCase(), u = V.get(A + B) || 0, h = V.get(A + '-' + B) || 0; if (u && u >= h) return a + b; if (h || PREF.test(a)) return a + '-' + b; return (V.get(A) || 0) > 20 && (V.get(B) || 0) > 20 ? a + '-' + b : a + b; };
// cabeçalho repetido: trecho longo em maiúsculas que aparece, com outro número de página, várias vezes no mesmo edital
const MAI = /[A-ZÀ-ÖØ-Þ][A-ZÀ-ÖØ-Þ0-9ªº°./-]*(?![a-zà-öø-ÿ])(?:\s+(?:[A-ZÀ-ÖØ-Þ][A-ZÀ-ÖØ-Þ0-9ªº°./-]*(?![a-zà-öø-ÿ])|\||–|-|\d{1,4}[ªº]?(?![\d./\wà-ÿ]))){3,}/g;
const chave = s => s.replace(/\d+/g, '#').replace(/[\s|–-]+/g, ' ').trim();
function cabecalhos(cargos) {
  const n = new Map();
  for (const c of cargos) for (const d of c.discs) for (const t of d.topicos) for (const m of t.matchAll(MAI)) if (m[0].length >= 22 && /[A-ZÀ-Þ]{3,}.*[A-ZÀ-Þ]{4,}/.test(m[0]) && !(m.index === 0 && m[0].length === t.length)) { const k = chave(m[0]); n.set(k, (n.get(k) || 0) + 1); }
  return new Set([...n].filter(([k, v]) => v >= 3 && /#|CONCURSO|EDITAL/.test(k) && /TRIBUNAL|MINIST[ÉE]RIO|DEFENSORIA|PROCURADORIA|PREFEITURA|MUNIC[ÍI]PIO|SECRETARIA|POL[ÍI]CIA|ESTADO|CONCURSO|EDITAL|FUNDA[ÇC][ÃA]O|GOVERNO|C[ÂA]MARA|ASSEMBLEIA|AUDITOR|PODER JUDICI/.test(k)).map(x => x[0]).sort((a, b) => b.length - a.length).map(k => new RegExp(k.replace(/[.*+?^${}()\\/]/g, '\\$&').replace(/ /g, '[\\s|–-]+').replace(/#/g, '\\d+') + '(?![\\d./]|[a-zà-ÿ])', 'g')));
}
const RUIDO = [
  /(?:\b[A-Z]{2,6} - )?\bDi[áa]rio (?:da Justi[çc]a|Oficial)(?: Eletr[ôo]nico)?\b[^;]{0,120}?P[áa]gina \d+(?:\s*A autenticidade deste documento pode ser verificada no endere[çc]o(?: https?:\S+)?)?/gi, /\bEdital - Retificado em [^/]{5,80}\/ ?pg\. ?\d+/gi, /\b\d\d\/20\d\d – ABERTURA DO [IVXL]+ CONCURSO P[ÚU]BLICO.*$/g,
  /\(?\s*(?:dispon[íi]ve(?:l|is) (?:em|no (?:site|endere[çc]o))|acess[eo] em|link)?\s*:?\s*<?\bhttps?:\/\/[^\s)>]+[)>]?/gi, /\bwww\.[^\s)]+/gi,
  /\s*[|–-]?\s*\bEdital [^.;]{3,70}?[–|-]\s*p[áa]g(?:ina)?\.?\s*\d+(?:\s*(?:de|\/)\s*\d+)?/gi, /\bEdital N[º°o]? ?[\w./-]+ atualizado \(\d+\)\s*SEI [\w./-]+\s*\/\s*pg\. ?\d+/gi, /\bSEI [\d./-]{10,}\s*\/\s*pg\. ?\d+/gi,
  /\s*-?\s*\bEdital (?:de [\wà-ÿ ]{3,40}|[A-Z]{2,8}) \(?\d{6,}\)?/g, /\d\d\/\d\d\/\d{4} Publica[çc][ãa]o no Di[áa]rio Oficial[^.;]*?(?:\s\d+\/\d+|$)/g, /\(?Inclu[íi]d[oa] por meio d[oe] Edital.*$/g, /[^.;]*\bvagas (?:regionalizadas|reservadas)\b.*$/gi,
  // aviso da banca colado no fim do assunto
  /\s*\*\s*Observa[çc][ãa]o comum aos pontos.*$/gi,
  /\bP[áa]gina \d+ (?:de|\/) \d+(?:\s+\d+\/\d+)?/gi, /\bp[áa]g\. ?\d+\s*(?:de|\/)\s*\d+/gi, /\|\s*CONCURSO P[ÚU]BLICO\s*(?:20\d\d)?\s*\|?\s*\d{0,3}/g,
];
export function polirTexto(t, V, cab) {
  let s = t; for (const [r, x] of LIG) s = s.replace(r, x);
  // letras espaçadas ("A n a l o g i a") e til solto ("Combinaç õ es")
  s = s.replace(/([a-zà-ÿ])ç ([ãõ]) ?(o|es|os)\b/g, '$1ç$2$3').replace(new RegExp(`(?<![${L}])(?:[${L}] ){4,}[${L}](?![${L}])`, 'g'), m => m.replace(/ /g, '').replace(/(d[aoe]s?|e)?(?=[A-ZÀ-Ý])/g, (x, a) => a ? ' ' + a + ' ' : ' ').replace(/ {2,}/g, ' ').trim());
  // frase de abertura da banca: "As questões desta prova poderão tratar das seguintes áreas: estruturas lógicas" vira "Estruturas lógicas"
  s = s.replace(/^\s*(?:As )?quest[õo]es (?:desta|dessa|da) (?:prova|disciplina)[^:;]{0,90}:\s*/i, '').replace(/^\s*A prova de ([^;:]{3,40}?) objetiva testar[^:]*:\s*/i, '$1: ');
  if (cab) for (const r of cab) s = s.replace(r, (m, i) => i === 0 && m.length === s.length ? m : ' ');
  for (const r of RUIDO) s = s.replace(r, ' ');
  s = s.replace(new RegExp(`([${L}]{2,})- (?!(?:e|ou|a|o|de|do|da|em)\\b)([a-zà-ÿ]{2,})`, 'g'), junta(V)).replace(/\.;/g, ';').replace(/:\s*;/g, ':').replace(/;\s*;/g, ';').replace(/(?<!\.)\.\.(?!\.)/g, '.').replace(/\s+([,;:.)])/g, '$1').replace(/\(\s+/g, '(').replace(/\(\s*\)/g, '').replace(/\s{2,}/g, ' ').trim();
  s = s.replace(/^(?:[-–•·*;:,.)]+\s*)+/, '').replace(/^\d{1,2}\s*[-–)]\s+(?=[A-ZÀ-Ý])/, '').replace(/^\d{1,2}\s+[a-z]\)\s*/, '').replace(/^\d{1,2}\s+(?=[A-ZÀ-Ý][a-zà-ÿ]{3,})/, '');
  s = s.replace(/([.;)])\s+\d{1,2}(?:\s*\.?\s*[a-z])?$/, (m, p, i) => /\b(?:arts?|n|n[ºo°]|cap|inc|al|s[úu]m|t[íi]t|vol|ver|v|p|pp|ed)$/i.test(s.slice(0, i)) ? m : p);
  if (!/…$/.test(s)) s = s.replace(/(?:\s+(?:e|ou|de|da|do|das|dos|com|para|em|a|o|\d{1,2}|[a-h]))+$/, m => /^\s+(?:[a-z]|\d+)$/i.test(m) && !/^\s+(?:e|o|a|\d{1,2})$/.test(m) ? m : / \d{1,2}$/.test(m) && /(?:art|arts|lei|cap[íi]tulo|t[íi]tulo|parte|n[º°.]|emenda|anexo|livro|vers[ãa]o|windows|office|word|excel|iso|nbr|nbc|cpc|ta|tg|s[úu]mula|l[íi]nguagem|c|itil|cobit|scrum|raid|html|css|ipv|usb|sql|java|python|angular|php|agenda|covid)\.?\s*\d{1,2}$/i.test(s) ? m : / \d{1,2}$/.test(m) ? m : '');
  s = s.replace(/[\s;:,–-]+$/, '').replace(/([^.])\.$/, '$1').trim();
  return s.replace(/^[a-zà-ÿ]/, c => c.toUpperCase());
}
// regra do concurso, comissão, anexo ou contato que a leitura trouxe junto com o conteúdo
const LIXO = [/@|endere[çc]o eletr[ôo]nico\s*(?:https?:\S+)?\s*[.)]*$|^dispon[íi]ve(?:l|is)\b|Data de Nascimento|_{6,}|\bCEP:? ?\d{2}|\bfone\b|telefone e e-?mail|\(\d{2}\) ?\d{4,5}-\d{4}/i,
  /Publicad[oa]s? no Di[áa]rio Oficial|(?:^|\W)A N E X O|D E C L A R A|\bPresidente d[oa] (?:Col[ée]gio|Comiss)|\((?:vice-)?presidente\)|\(membros?\)|constitu[íi]da pelos? (?:professor|membro)|^ACADEMIA DE POL[ÍI]CIA|^A Academia de Pol[íi]cia|Concurso P[úu]blico de Provas|^CAP[ÍI]TULO [IVXL]+ [-–] D[AO]S? (?:VAGAS|INSCRI|PROVAS|CONCURSO|REQUISITOS|DISPOSI[ÇC][ÕO]ES FINAIS)|^Estas instru[çc][õo]es|\bprovimento de \d+|cargos ser[ãa]o providos|\bcargos vagos\b/i,
  /Fazem parte deste edital|^Anexo [IVXL\d]+ ?[–-] ?(?:Modelo|Cargo|Das? |Disciplinas|Endere[çc]|Conte[úu]do|Cronograma|Requerimento|Formul[áa]rio|Declara)|deste (?:edital|certame)\b(?!.*\bLei\b)|do presente edital|constantes? do edital|itens deste edital|\bsubite(?:m|ns)\b|gabarito (?:oficial|preliminar|definitivo)|segunda chamada para|teste de aptid[ãa]o f[íi]sica|exame toxicol[óo]gico|percentual de \d+% .*vagas|incide nas vagas|(?:quadro|n[úu]mero|tabela) de vagas|vagas (?:regionalizad|existentes|previstas)|vagas reservadas (?:a|aos|às|para) (?:candidat|pessoas)|reserva de vagas (?:para|aos) candidat|banca examinadora|uso e a guarda de todo|n[ãa]o ser[áã]o? permitid|nota final|pontua[çc][ãa]o m[íi]nima|dura[çc][ãa]o da prova/i,
  /\b(?:ao|aos|o|os|a|do|dos|pelo|pelos|todos os)(?:\(s\))? candidat[oa](?:s|\(a\)|\(s\)|\(as\))* (?:que |deve|poder|ser[áã]|inscrit|habilitad|aprovad|classificad|convocad|concorrer|dispor|interferir|na |no )|candidatos?(?:\(as?\))? (?:inscrit|habilitad|aprovad|classificad|convocad|com defici|negros|da ampla|deve|poder[áã])|ampla concorr[êe]ncia|horas-aula|institui[çc][ãa]o de ensino superior|reconhecid[oa]s? pelo MEC|(?:cart[ãa]o|folha|caderno)s? de (?:respostas?|quest[õo]es)|comiss[ãa]o (?:do|de) concurso|homologa[çc][ãa]o das? inscri|taxa de inscri/i,
  // recado sobre a prova, e não assunto
  /^De responsabilidade da empresa organizadora|^Bem como o conte[úu]do program[áa]tico|estágio probat[óo]rio; na forma d|^MATERIAIS (?:PERMITIDOS|PROIBIDOS) PARA|^Observa[çc][ãa]o:? (?:A mat[ée]ria de|As quest[õo]es)|identifica[çc][ãa]o especial ser[áa] exigida|^Nas provas, ser[ãa]o avaliad|^[\d.]+ ?-? ?A prova de [^:]{3,60}de car[áa]ter (?:classificat|eliminat)/i,
];
const ehLixo = t => LIXO.some(r => r.test(t));
export function polir(cargos, V) {
  const cab = cabecalhos(cargos);
  return cargos.map(c => {
    const D = c.discs.map(d => {
      const T = [], ja = new Set(); let lx = 0;
      for (const t of d.topicos) { if (ehLixo(t)) { lx++; continue; } const s = polirTexto(t, V, cab), k = s.toLowerCase(); if (s.length < 3 || /^[\W\d]+$/.test(s) || ja.has(k)) continue; if (ehLixo(s)) { lx++; continue; } ja.add(k); T.push(s); }
      // matéria que era só o preâmbulo ou o fim do edital
      if (lx >= 6 && lx >= d.topicos.length * .5 && T.length < 6) return null;
      const O = T.length ? T : d.topicos.map(t => polirTexto(t, V, cab)).filter(t => t.length > 3 && !/endere[çc]o eletr[ôo]nico$|^dispon/i.test(t)); return { ...d, topicos: O.length ? O : [d.nome] };
    });
    const F = D.filter(Boolean); return { ...c, discs: F.length >= 3 || F.length === D.length ? F : c.discs.map((d, i) => D[i] || d) };
  });
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const R = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'catalogo'), D = path.join(R, 'editais'), F = fs.readdirSync(D).filter(f => f.endsWith('.json')).sort(), E = F.map(f => JSON.parse(fs.readFileSync(path.join(D, f), 'utf8'))), V = vocabulario(E), I = JSON.parse(fs.readFileSync(path.join(R, 'index.json'), 'utf8')); let n = 0, m = 0, x = 0;
  const J = C => C.flatMap(a => a.discs.flatMap(d => d.topicos));
  E.forEach((e, i) => { const c = polir(e.cargos, V), A = J(e.cargos), B = J(c), S = new Set(A); x += A.length - B.length; m += B.filter(t => !S.has(t)).length; e.cargos.forEach((a, j) => { if (a.discs.length !== c[j].discs.length) console.log('matéria retirada:', e.id, a.nome, a.discs.filter(d => !c[j].discs.some(z => z.nome === d.nome)).map(d => `${d.nome} (${d.topicos.length})`).join(', ')); }); if (JSON.stringify(c) === JSON.stringify(e.cargos)) return; e.cargos = c; fs.writeFileSync(path.join(D, F[i]), JSON.stringify(e).normalize('NFC')); n++; const y = I.editais.find(z => z.id === e.id); if (y) y.cargos.forEach((q, j) => { q.nd = c[j].discs.length; q.nt = c[j].discs.reduce((a, d) => a + d.topicos.length, 0); }); });
  fs.writeFileSync(path.join(R, 'index.json'), JSON.stringify(I).normalize('NFC')); console.log(`${n} editais ajustados, ${m} assuntos reescritos, ${x} retirados.`);
}
