// Jeitos diferentes de escrever a mesma coisa, postos na forma que o leitor entende. Só para edital sem ajuste à mão (o que a pessoa envia):
// "CONHECIMENTOS ESPECÍFICOS: AUDITOR – ENGENHARIA", "Conhecimentos Específicos para o Cargo de X" e "Módulo II: Conhecimentos Específicos – Especialidade: X" abrem um cargo.
const CG = '(?:analista|t[ée]cnic[oa]|auditor|oficial|agente|assistente|auxiliar|perito|procurador|advogad[oa]|escriv[ãa]o|investigador|delegad[oa]|inspetor|fiscal|consultor|assessor|professor|m[ée]dic[oa]|enfermeir[oa]|engenheir[oa]|contador|motorista|operador|guarda|defensor|promotor|juiz|papiloscopista|especialista|gestor)';
export function ajeita(t) {
  const L = String(t).split('\n'), prox = i => { for (let j = i + 1; j < Math.min(L.length, i + 4); j++) if (L[j].trim()) return j; return -1; };
  for (let i = 0; i < L.length; i++) {
    let l = L[i].trim(); if (l.length < 18 || l.length > 260 || !/conhecimentos?\s/i.test(l.slice(0, 60))) continue;
    const l0 = l; l = l.replace(/^m[óo]dulo\s+[ivx\d]{1,4}\s*[:–-]\s*(?=conhecimentos)/i, '');
    let m = l.match(new RegExp('^(conhecimentos?\\s+espec[íi]ficos)\\s*(?:[:–-]|\\(|para\\s+(?:o|a)\\s+(?:cargo|fun[çc][ãa]o|emprego)(?:\\s+de)?\\s*:?)\\s*(?:(?:cargo|fun[çc][ãa]o)(?:\\s+de)?\\s*:?\\s*)?(' + CG + '\\b.*|especialidade\\s*:.*)$', 'i'));
    if (m && !/[;.]\s*\S/.test(m[2]) && m[2].length < 170) {
      let x = m[2].replace(/\)\s*$/, m[2].includes('(') ? ')' : '').trim(); const j = prox(i);
      if (/(?:\b[eE]|[-–,])$/.test(x) && j > 0 && L[j].trim().length < 60) { x += ' ' + L[j].trim(); L[j] = ''; }
      x = x.replace(/^especialidade\s*:\s*/i, 'ANALISTA – ');
      L[i] = 'CONHECIMENTOS ESPECÍFICOS – ' + x.replace(/[:.]$/, '').toUpperCase(); continue;
    }
    m = l.match(new RegExp('^(conhecimentos?\\s+(?:gerais|b[áa]sicos|comuns))\\s*[:–-]\\s*(' + CG + '\\b[^.;,]{0,80})$', 'i'));
    if (m) { L[i] = m[1].toUpperCase() + ' PARA OS CARGOS DE ' + m[2].toUpperCase(); continue; }
    if (/^conhecimentos?\s+(?:gerais|b[áa]sicos|comuns)\s*[:–-]\s*(?=[A-Z]\d{2}\s*[–-])/i.test(l)) l = l.replace(/^(conhecimentos?\s+\S+)\s*[:–-]\s*/i, '$1 - Para os cargos: ');
    if (l !== l0) L[i] = l;
  }
  // "Analista da Defensoria Pública/Psicólogo", "Analista da Defensoria Pública/Contador"…: três ou mais com o mesmo começo são cargos
  const B = new Map(), re1 = new RegExp('^(' + CG + '\\b[^/;:.]{3,60})\\s*/\\s*([A-Za-zÀ-ÿ][^/;:.]{3,60})$', 'i');
  L.forEach((l, i) => { const m = l.trim().match(re1); if (m && !/\d/.test(m[2]) && m[2].split(' ')[0].toLowerCase() !== m[1].split(' ')[0].toLowerCase()) { const k = m[1].trim().toLowerCase(); (B.get(k) || B.set(k, []).get(k)).push([i, m]); } });
  for (const X of B.values()) if (new Set(X.map(x => x[1][2].toLowerCase())).size >= 3) X.forEach(([i, m]) => { L[i] = 'CARGO: ' + (m[1].trim() + ' – ' + m[2].trim()).toUpperCase(); });
  // "ANALISTA (NÍVEL SUPERIOR)" e, dentro dele, "ÁREA DE APOIO ESPECIALIZADO - CONTABILIDADE", "ÁREA JURÍDICA - PROCESSUAL"…
  const A = []; let base = ''; L.forEach((l0, i) => { const l = l0.trim(), b = l.match(new RegExp('^(' + CG.toUpperCase() + '[A-ZÀ-Þ ]{0,40}?)\\s*\\((?:N[ÍI]VEL|ENSINO)[^)]*\\)$')); if (b) { base = b[1].trim(); return; } const m = l.match(/^ÁREA\s*:?\s+(?:(?:DE\s+)?APOIO\s+ESPECIALIZADO|ADMINISTRATIVA|JUR[ÍI]DICA|JUDICI[ÁA]RIA|[A-ZÀ-Þ]+)\s*[–-]\s*(?:ESPECIALIDADE\s*:?\s*)?([A-ZÀ-Þ][A-ZÀ-Þ ,–-]{3,70})$/); if (base && m) A.push([i, base, m[1], l]); });
  if (new Set(A.map(x => x[2])).size >= 3) { A.forEach(([i, b, x]) => { L[i] = 'CARGO: ' + b + ' – ' + x; }); L.forEach((l, i) => { if (new RegExp('^' + CG + '[A-ZÀ-Þ ]{0,40}\\s*\\((?:N[ÍI]VEL|ENSINO)[^)]*\\)$', 'i').test(l.trim())) L[i] = ''; }); }
  // "2. CONHECIMENTOS ESPECÍFICOS" com "2.1. ADMINISTRAÇÃO", "2.8. ARQUITETURA", "2.18. PSICOLOGIA": cada item é um cargo
  const PF = /PSICOLOG|SERVI[ÇC]O SOCIAL|ENGENHARIA|ARQUITETURA|MEDICINA|M[ÉE]DIC|ENFERMAG|ODONTOLOG|BIBLIOTECONOM|ARQUIVOLOG|PEDAGOG|JORNALIS|COMUNICA[ÇC][ÃA]O SOCIAL|BIOLOG|ESTAT[ÍI]STICA|CONT[ÁA]BE|CONTABILIDADE|ECON[ÔO]MIC|FARM[ÁA]CIA|NUTRI[ÇC]|FONOAUDIOLOG/, N = new Map();
  L.forEach((l, i) => { const m = l.trim().match(/^(\d)\.(\d{1,2})\.?\s+([A-ZÀ-Þ][A-ZÀ-Þ ,()\/–-]{4,80})$/); if (m) (N.get(m[1]) || N.set(m[1], []).get(m[1])).push([i, m[3]]); });
  for (const [p, X] of N) if (X.length >= 6 && new Set(X.filter(x => PF.test(x[1])).map(x => x[1])).size >= 5 && L.some(l => new RegExp('^\\s*' + p + '\\.\\s+(?:CONTE[ÚU]DO\\S*\\s+|PROGRAMA\\S*\\s+)?(?:DE\\s+)?CONHECIMENTOS?\\s+ESPEC').test(l))) X.forEach(([i, x]) => { L[i] = 'CARGO: ' + (new RegExp('^' + CG + '\\b', 'i').test(x) ? '' : 'ANALISTA – ') + x; });
  return L.join('\n');
}
// "CARGOS: ANALISTA E AUDITOR" traz só as gerais, e "ANALISTA (ÁREA: X)" só as específicas: junta as duas partes
const nk = x => String(x).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
export function juntaBase(C) {
  const port = c => c.discs.some(d => /portugues/.test(nk(d.nome))); let O = C;
  for (const P of C) { const n = nk(P.nome); if (n.split(' ').length < 2 || !port(P)) continue; const F = C.filter(x => x !== P && nk(x.nome).startsWith(n + ' ') && !port(x)); if (F.length < 2) continue;
    F.forEach(x => { const ja = new Set(x.discs.map(d => nk(d.nome))); x.discs = [...P.discs.filter(d => !ja.has(nk(d.nome))).map(d => ({ ...d, g: 1 })), ...x.discs]; }); O = O.filter(x => x !== P); }
  return O;
}
