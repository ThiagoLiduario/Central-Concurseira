// deixa o nome do cargo curto e bem escrito: "Analista Judiciário – Área: Judiciária – Especialidade: Oficial de Justiça Avaliador Federal" vira "Analista Judiciário, Oficial de Justiça"
export function nomeCargo(n) {
  n = String(n).normalize('NFC').replace(/\s*\((affc|ace|oce)\)/ig, '').replace(/;\s*[A-Z]\d{2}\b.*$/, '').replace(/\s*\d+ª Posi[çc][ãa]o.*$/i, '').replace(/([a-zà-ÿ])\s+\d{1,3}$/, '$1').replace(/\s+/g, ' ').trim();
  if (/^Analista Judici[áa]rio\b.*Oficial de Justi[çc]a/i.test(n) && !/ e Oficial/i.test(n)) return 'Analista Judiciário, Oficial de Justiça';
  n = n.replace(/;/g, ' –').replace(/\s*[–-]\s*(?:[ÁA]rea|Especialidade)\s*[–:-]?\s*(?=[A-ZÀ-Ý])/g, (m, i, s) => /Especialidade/i.test(m) ? ', ' : ', Área ').replace(/, Área de Atuação:\s*/i, ', ').replace(/\s*–\s*[ÁA]rea de Atua[çc][ãa]o:\s*/i, ', ').replace(/,\s*Área ([a-z])/g, (m, a) => ', Área ' + a.toUpperCase());
  n = n.replace(/\s*[–-]\s*Área:administrativa/i, ', Área Administrativa').replace(/\bAo\b/g, 'ao').replace(/T[ée]cnico- Administrativo/, 'Técnico-Administrativo').replace(/,\s*,/g, ',').replace(/\s+(E|Da|De|Do)$/, '').replace(/\s*,\s*/g, ', ');
  n = n.replace(/\s*[,–-]\s*Sem Especialidade$/i, m => /Judici[áa]rio\s*[,–-]\s*Sem/i.test(n) ? ', Sem Especialidade' : '').replace(/, Área Apoio Técnico-Administrativo, /, ', ').replace(/\bMpu\b/g, 'MPU').replace(/, Área (?=Direito|Ciências|Engenharia|Informática|Psicologia|Geral$)/, ', ').replace(/, Tecnologia$/, ', Tecnologia da Informação').replace(/Administração de Banco$/, 'Administração de Banco de Dados').replace(/(Ministerial Especializado, Administração)$/, '$1 de Infraestrutura de TI').replace(/Administração e Segurança$/, 'Administração e Segurança de Redes').replace(/Ci[êe] Ncia da Computa[çc] [ÃA] O/i, 'Ciência da Computação').replace(/ – Apoio Especializado, Direito$/, ', Apoio Especializado, Direito');
  return n.trim();
}

const SIG = { ti: 'TI', tic: 'TIC', ia: 'IA', cgu: 'CGU', mpu: 'MPU', cnmp: 'CNMP', mpes: 'MPES', mpto: 'MPTO', mppr: 'MPPR', trt: 'TRT', tre: 'TRE', tjsc: 'TJSC', stf: 'STF', stj: 'STJ', sgbd: 'SGBD', sus: 'SUS', lgpd: 'LGPD', afo: 'AFO', devops: 'DevOps', 'lgbtqiapn+': 'LGBTQIAPN+', pjsc: 'PJSC', df: 'DF', ceaf: 'CEAF' };
const MIN = new Set('a o as os e ou de da do das dos em na no nas nos para por pelo pela com sem sobre ao aos à às entre contra'.split(' '));
// pedaços que a leitura às vezes toma por matéria
const RESTO = /^(O Procurador-Geral .*|Legislativo( e Judici[áa]rio\)?)?|Remo[çc][ãa]o|Avaliador\)?|Penal\)|Grande do Norte|E da Pol[íi]tica|Administrativa( e Cargo \d+| – Especialidade)|Ensino Superior Completo|Prefeitura Municipal .*|Se[çc][ãa]o [IVX]+ - .*|\d+º .*|As Atualiza[çc][õo]es Vigentes.*|Dados Tcp,.*|Processos|Defici[êe]ncia|Delibera[çc][ãa]o .*|Di[áa]rio Oficial .*|Cargo: .*|Informa[çc][ãa]o|Oficial Criminal – Cargos.*|.*, Deficientes e Idosos\))$/i;
// deixa o nome da matéria limpo; devolve '' quando não é nome de matéria
export function nomeMateria(n) {
  n = String(n).normalize('NFC').replace(/\s+/g, ' ').trim();
  n = n.replace(/ç\s*Ã\s*[oO]\b/g, 'ção').replace(/ç\s*Õ\s*es\b/g, 'ções').replace(/,? e da Pessoa( Em)?$/, '').replace(/\(ingl/, '(Ingl').replace(/Cons tu/g, 'Constitu').replace(/Constitucional/g, 'Constitucional').replace(/Administra vo/g, 'Administrativo').replace(/Previdenci[áa] Rio|Previd[êe]nci[áa]rio/g, 'Previdenciário').replace(/El Eitoral/g, 'Eleitoral').replace(/Regist Ral/g, 'Registral').replace(/Portguesa/g, 'Portuguesa').replace(/Inidividuais/g, 'Individuais').replace(/([a-zç])[çc] Ões\b/g, '$1ções').replace(/ç Ões\b/g, 'ções').replace(/ç Ã [oO]\b/g, 'ção').replace(/^Direito Humanos$/, 'Direitos Humanos');
  n = n.replace(/^\(stf e stj\)\.\s*/i, '').replace(/^Procon\.\s*/, '').replace(/^\d+(\.\d+)*\.?\s+(?=[A-ZÀ-Ý])/, '').replace(/^(I{1,3}|IV|Iv|V|VI)\s+(?=[a-zà-ÿ]{4})/, '').replace(/\.\s*\d+(\.\d+)*$/, '').replace(/^Conhecimentos (?=Direito )/, '').replace(/^(Noções Gerais de Direito e Formação Humanística)\s+(A\)|Sociologia).*$/, '$1').replace(/^(Auditoria)\. \d.*$/, '$1');
  n = n.replace(/\s*\((exceto|apenas|somente|comum a|fonte de|t[ée]cnico da)\b[^)]*\)?\s*$/i, '').replace(/\s+[-–]\s+para Os Cargos$/i, '').replace(/\s+(E|Em|Da|De|Do|O)$/, '').replace(/[.,;:]$/, '');
  const m = n.match(/^(.{8,}) \1$/); if (m) n = m[1];
  if (RESTO.test(n)) return '';
  const P = n.split(' '); const minus = P.length > 1 && P.slice(1).every(w => !/^[A-ZÀ-Ý]/.test(w)) && P.slice(1).some(w => w.length > 3) && n.length < 90;
  n = P.map((w, i) => { const k = w.toLowerCase().replace(/^\(|[),]$/g, ''); if (SIG[k]) return w.replace(new RegExp(k.replace('+', '\\+'), 'i'), SIG[k]); if (MIN.has(k)) return i ? w.toLowerCase() : w[0].toUpperCase() + w.slice(1); return minus || i === 0 ? w[0].toUpperCase() + w.slice(1) : w; }).join(' ');
  return n;
}
