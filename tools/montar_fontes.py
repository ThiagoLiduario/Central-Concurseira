"""Gera entradas de catalogo/fontes.json a partir da varredura das bancas (achados.json).
Uso: python3 tools/montar_fontes.py achados.json catalogo/fontes.json
Mantém as entradas já existentes (curadoria manual) e acrescenta as novas."""
import json, re, sys, unicodedata
from urllib.parse import unquote

def deac(s): return ''.join(c for c in unicodedata.normalize('NFD', s) if unicodedata.category(c) != 'Mn')
UF = {'ACRE':'AC','ALAGOAS':'AL','AMAPA':'AP','AMAZONAS':'AM','BAHIA':'BA','CEARA':'CE','DISTRITO FEDERAL':'DF','ESPIRITO SANTO':'ES','GOIAS':'GO','MARANHAO':'MA','MATO GROSSO DO SUL':'MS','MATO GROSSO':'MT','MINAS GERAIS':'MG','PARA':'PA','PARAIBA':'PB','PARANA':'PR','PERNAMBUCO':'PE','PIAUI':'PI','RIO DE JANEIRO':'RJ','RIO GRANDE DO NORTE':'RN','RIO GRANDE DO SUL':'RS','RONDONIA':'RO','RORAIMA':'RR','SANTA CATARINA':'SC','SAO PAULO':'SP','SERGIPE':'SE','TOCANTINS':'TO'}
CAPITAIS = {'SAO PAULO':'SP','BELO HORIZONTE':'MG','FORTALEZA':'CE','RECIFE':'PE','MANAUS':'AM','NATAL':'RN','JOAO PESSOA':'PB','CAMPO GRANDE':'MS','BOA VISTA':'RR','CUIABA':'MT','ARACAJU':'SE','PORTO VELHO':'RO','SALVADOR':'BA','CURITIBA':'PR','PORTO ALEGRE':'RS','GOIANIA':'GO','BELEM':'PA','TERESINA':'PI','SAO LUIS':'MA','MACEIO':'AL','FLORIANOPOLIS':'SC','VITORIA':'ES','RIO DE JANEIRO':'RJ','PALMAS':'TO','MACAPA':'AP','RIO BRANCO':'AC'}
SIG = {v: k for k, v in UF.items()}
POL = '^(?!.*perit)(?=.*(delegad|escriv|investigador|agente|oficial investigador|oficial de pol|inspetor|papilosc))'
SERV = r'^(?!.*especialidade\s*[:–-]?\s*(?=[A-Za-z])(?!tecnologia|oficial|execu|direito|processual)).*((analista|tecnico).*(judiciari|administrativ|sem especialidade|oficial de justi|processual|direito|juridic|tecnologia da inform|ministerial|apoio juridico)|oficial de justi)'

def uf_de(T):
    for k in sorted(UF, key=len, reverse=True):
        if re.search(r'\b(DO|DA|DE|DOS)\s+(ESTADO\s+(DO|DA|DE)\s+)?' + k + r'\b', T): return UF[k]
    m = re.search(r'\b(?:PC|TJ|MP|MPE|DPE|PGE|TRE|PC_|TJ_|MP_|DPE_|PGE_)[\s_/-]*([A-Z]{2})\b', T)
    if m and m.group(1) in SIG: return m.group(1)
    return ''

def ano_de(x, pdf):
    slug = x['pagina'].rstrip('/').split('/')[-1]
    if x['banca'] == 'fcc':
        slug = x['pagina'].rstrip('/').split('/')[-2]
        m = re.search(r'\d(\d{2})$', slug)
        if m: return 2000 + int(m.group(1))
    for src in (slug, x['titulo']):
        m = re.search(r'(?:^|[_\s-]|[a-z])(2\d)(?:[_\s-]|$)', src)
        if m and 15 <= int(m.group(1)) <= 27: return 2000 + int(m.group(1))
        m = re.search(r'(20[12]\d)', src)
        if m: return int(m.group(1))
    m = re.search(r'(20[12]\d)', unquote(pdf))
    if m: return int(m.group(1))
    m = re.search(r'[_/](1[5-9]|2[0-7])_', pdf)
    return 2000 + int(m.group(1)) if m else 0

def escolhe_pdf(x):
    P = x['pdfs']
    def sc(p):
        t = deac(p['t']).lower(); u = deac(unquote(p['u'])).lower()
        s = 0
        if re.search(r'abertura', t): s += 50
        if re.search(r'^edital( \(retificad| de abertura|$| n.{0,5}0?1(/\d{4})?( |$))', t): s += 40
        if re.search(r'(ed|edital)_?0?1_', u) or 'abertura' in u: s += 15
        if re.search(r'atualizad|consolidad|compilad|retificad[oa] em|retificado', t): s += 12
        if 'vlibras' in t or 'libras' in t: s -= 8
        if 'minuta' in u and 'rfb' not in u: s -= 60
        if re.search(r'reclassifica|resultado|convocac|sub_?judice', u): s -= 100
        if re.search(r'reabertura|prorroga|retificacao d|resultado|reclassifica|convoca|gabarito|comunicado|impugna|sessao|homolog|termo|aviso|cronograma|demanda|prova', t): s -= 100
        return s
    best = max(P, key=sc, default=None)
    return best['u'] if best and sc(best) > 0 else None

def classifica(x):
    slug = x['pagina'].rstrip('/').split('/')[-1]
    if slug == 'index.html': slug = x['pagina'].rstrip('/').split('/')[-2]
    T = deac(' '.join([x['titulo'], x.get('lista', ''), slug, unquote(x.get('_pdf', '')).split('/')[-1]])).upper().replace('_', ' ')
    if re.search(r'NOTARI|CARTORI|SERVENTIA|OUTORGA|ESTAGI|CONCILIADOR|JUIZ LEIGO|CONTAS|TPAG|\bADM\b|PERITO|CENTRO BRASILEIRO|DEFESA SOCIAL|TEFC|PROCESSO SELETIVO|PSS', T): return None
    if re.search(r'POLICIA CIVIL|POLICIA JUDICIARIA CIVIL|\bPC[ /]?[A-Z]{2}\b|\bPC [A-Z]{2} \d', T):
        cg = re.search(r'DELEGAD|ESCRIV|INVESTIGADOR|AGENTE|OFICIAL|INSPETOR|PAPILOSC', T.split('POLICIA')[-1] if 'POLICIA' in T else T)
        cg = cg or re.search(r'DELEGAD|ESCRIV|INVESTIGADOR|AGENTE|OFICIAL|INSPETOR|PAPILOSC', T)
        nm = {'DELEGAD':'Delegado de Polícia','ESCRIV':'Escrivão de Polícia','INVESTIGADOR':'Investigador de Polícia','AGENTE':'Agente de Polícia','OFICIAL':'Oficial Investigador','INSPETOR':'Inspetor de Polícia','PAPILOSC':'Papiloscopista'}
        return dict(area='policia', tipo='pol-' + (cg.group(0).lower() if cg else 'geral'), filtro=POL, nome=nm[cg.group(0)] if cg else 'Policial civil')
    if re.search(r'POLICIA RODOVIARIA FEDERAL|\bPRF\b', T): return dict(area='federal', tipo='prf', filtro='policial rodoviario', nome='Policial Rodoviário Federal')
    if re.search(r'POLICIA FEDERAL|\bPF \d', T): return dict(area='federal', tipo='pf', filtro=POL, nome='Policial federal')
    if re.search(r'TRIBUNAL|\bTJ|\bTRF|\bTRT|\bTRE|\bSTJ\b|\bSTM\b|\bTST\b|\bSTF\b|\bTSE\b', T):
        if re.search(r'JUIZ|MAGISTRATURA', T):
            n = 'Juiz Federal Substituto' if re.search(r'REGIONAL FEDERAL|\bTRF', T) else 'Juiz do Trabalho Substituto' if re.search(r'TRABALHO|TRT', T) else 'Juiz de Direito Substituto'
            return dict(area='magistratura', tipo='juiz', filtro='juiz', nome=n)
        return dict(area='tribunal', tipo='serv', filtro=SERV, nome='Analista Judiciário')
    if re.search(r'MINISTERIO PUBLICO|\bMP[ _/]|\bMPE|\bMPU\b|\bMPF\b', T):
        if re.search(r'PROMOTOR|PROCURADOR DA REPUBLICA|MEMBRO', T): return dict(area='mp', tipo='membro', filtro='promotor|procurador', nome='Promotor de Justiça Substituto')
        return dict(area='mp', tipo='serv', filtro=SERV.replace('judiciari', 'judiciari|ministerial|do ministerio'), nome='Analista do Ministério Público')
    if re.search(r'DEFENSORIA|\bDPE|\bDPU\b|\bDP[ _]', T):
        if re.search(r'SERVIDOR|ANALISTA|TECNICO|APOIO', T): return dict(area='defensoria', tipo='serv', filtro=SERV.replace('judiciari', 'judiciari|defensoria|juridic'), nome='Analista da Defensoria')
        return dict(area='defensoria', tipo='membro', filtro='defensor', nome='Defensor Público' + (' Federal' if re.search(r'UNIAO|DPU', T) else ''))
    if re.search(r'PROCURADORIA.{0,8}GERAL DO (ESTADO|DISTRITO)|\bPGE\b|PGDF', T):
        if 'SERVIDOR' in T: return None
        return dict(area='procuradoria', tipo='membro', filtro='procurador', nome='Procurador do Estado' if 'DISTRITO' not in T else 'Procurador do Distrito Federal')
    if re.search(r'MUNICIPIO|\bPGM\b|PREF', T) and re.search(r'PROCURADOR', T):
        for c in CAPITAIS:
            if c in T: return dict(area='municipio', tipo='membro', filtro='procurador', nome='Procurador do Município', cidade=c)
        return None
    if re.search(r'ADVOCACIA.GERAL DA UNIAO|\bAGU\b', T):
        n = 'Procurador da Fazenda Nacional' if 'FAZENDA' in T else 'Procurador Federal' if 'PROCURADOR FEDERAL' in T else 'Advogado da União'
        return dict(area='federal', tipo='agu-' + n, filtro='advogado|procurador', nome=n)
    if re.search(r'SEGURO SOCIAL|\bINSS\b', T): return dict(area='federal', tipo='inss', filtro='tecnico|analista', nome='Técnico do Seguro Social')
    if re.search(r'TRIBUNAL DE CONTAS DA UNIAO|\bTCU\b', T): return dict(area='federal', tipo='tcu', filtro='auditor|tecnico', nome='Auditor Federal de Controle Externo')
    if re.search(r'\bCGU\b|CONTROLADORIA', T): return dict(area='federal', tipo='cgu', filtro='auditor|tecnico', nome='Auditor Federal de Finanças e Controle')
    if re.search(r'RECEITA FEDERAL|\bRFB\b', T): return dict(area='federal', tipo='rfb', filtro='auditor|analista', nome='Auditor-Fiscal da Receita Federal')
    return None

DE = {'AC':'do Acre','AL':'de Alagoas','AP':'do Amapá','AM':'do Amazonas','BA':'da Bahia','CE':'do Ceará','DF':'do Distrito Federal','ES':'do Espírito Santo','GO':'de Goiás','MA':'do Maranhão','MT':'de Mato Grosso','MS':'de Mato Grosso do Sul','MG':'de Minas Gerais','PA':'do Pará','PB':'da Paraíba','PR':'do Paraná','PE':'de Pernambuco','PI':'do Piauí','RJ':'do Rio de Janeiro','RN':'do Rio Grande do Norte','RS':'do Rio Grande do Sul','RO':'de Rondônia','RR':'de Roraima','SC':'de Santa Catarina','SP':'de São Paulo','SE':'de Sergipe','TO':'do Tocantins'}
FED = {'STJ':'Superior Tribunal de Justiça','STM':'Superior Tribunal Militar','TST':'Tribunal Superior do Trabalho','STF':'Supremo Tribunal Federal','TSE':'Tribunal Superior Eleitoral','MPU':'Ministério Público da União','DPU':'Defensoria Pública da União','PF':'Polícia Federal','PRF':'Polícia Rodoviária Federal','INSS':'Instituto Nacional do Seguro Social','TCU':'Tribunal de Contas da União','CGU':'Controladoria-Geral da União','Receita Federal':'Receita Federal do Brasil','AGU':'Advocacia-Geral da União','TJDFT':'Tribunal de Justiça do Distrito Federal e dos Territórios','PCDF':'Polícia Civil do Distrito Federal','DPDF':'Defensoria Pública do Distrito Federal','PGDF':'Procuradoria-Geral do Distrito Federal'}
def org_pad(sg, C, uf):
    if sg in FED: return FED[sg]
    m = re.match(r'(TRF|TRT)(\d+)', sg)
    if m: return ('Tribunal Regional Federal da ' if m.group(1) == 'TRF' else 'Tribunal Regional do Trabalho da ') + m.group(2) + 'ª Região'
    pre = {'PC':'Polícia Civil','TJ':'Tribunal de Justiça','TRE':'Tribunal Regional Eleitoral','MP':'Ministério Público','DPE':'Defensoria Pública','PGE':'Procuradoria-Geral do Estado'}.get(sg.split('/')[0])
    if pre and uf: return pre + (' ' + DE[uf] if pre != 'Procuradoria-Geral do Estado' else ' ' + DE[uf].split(' ',1)[0] + ' ' + DE[uf].split(' ',1)[1])
    if sg.startswith('PGM'): return 'Procuradoria-Geral do Município de ' + C.get('cidade','').title().replace(' De ',' de ')
    return ''
ORG = {'policia':'Polícia Civil', 'tribunal':'', 'magistratura':'', 'mp':'Ministério Público', 'defensoria':'Defensoria Pública', 'procuradoria':'Procuradoria-Geral', 'municipio':'Procuradoria-Geral do Município'}
def nome_orgao(x, C):
    t = x.get('lista') if x['banca'] == 'fgv' else x['titulo']
    t = re.sub(r'^FCC\s*-\s*', '', t or '')
    t = re.sub(r'^(XX?[IVX]*\s+)?(Concurso P[uú]blico|Processo Seletivo)( para( o| a)?( provimento de cargos de [^,]+ d[oa])?)?\s*', '', t or '', flags=re.I).strip()
    t = re.sub(r'\s*[-–]\s*(PROCURADOR|PROMOTOR|DELEGADO|20\d\d).*$', '', t, flags=re.I)
    if re.match(r'^[A-Z0-9_ /]+$', t) and ('_' in t or re.search(r'\d', t)):  # slug
        return ''
    t = t.strip(' -–')
    if t.isupper():
        t = ' '.join(w.capitalize() if w.lower() not in ('do','da','de','dos','das','e') else w.lower() for w in t.lower().split())
        t = re.sub(r'\b(Mpgo|Pge/pa|Pc/pe|Pge/rr|Stj)\b', lambda m: m.group(1).upper(), t)
    return t

SIGLA = {'policia':'PC','tribunal':'','mp':'MP','defensoria':'DPE','procuradoria':'PGE','municipio':'PGM'}
def sigla(C, uf, T, orgao):
    T = deac(T).upper()
    if C['area'] == 'policia': return 'PCDF' if uf == 'DF' else 'PC/' + uf
    if C['area'] in ('tribunal', 'magistratura'):
        for k, rx in (('TRF', r'REGIONAL FEDERAL DA (\d)|TRF ?(\d)'), ('TRT', r'TRABALHO D[AO] (\d+)|TRT ?(\d+)'), ('TRE', r'ELEITORAL')):
            m = re.search(rx, T)
            if m:
                if k == 'TRE': return 'TRE/' + uf
                return k + next(g for g in m.groups() if g)
        for s in ('STJ', 'STM', 'TST', 'STF', 'TSE'):
            if s in T or {'STJ':'SUPERIOR TRIBUNAL DE JUSTICA','STM':'SUPERIOR TRIBUNAL MILITAR','TST':'SUPERIOR DO TRABALHO','STF':'SUPREMO','TSE':'SUPERIOR ELEITORAL'}[s] in T: return s
        return 'TJDFT' if uf == 'DF' else 'TJ/' + uf
    if C['area'] == 'mp': return 'MPU' if 'UNIAO' in T or 'MPU' in T else 'MP/' + uf
    if C['area'] == 'defensoria': return 'DPU' if 'UNIAO' in T or 'DPU' in T else ('DPDF' if uf == 'DF' else 'DPE/' + uf)
    if C['area'] == 'procuradoria': return 'PGDF' if uf == 'DF' else 'PGE/' + uf
    if C['area'] == 'municipio': return 'PGM ' + C['cidade'].title()
    return {'pf':'PF','prf':'PRF','inss':'INSS','tcu':'TCU','cgu':'CGU','rfb':'Receita Federal'}.get(C['tipo'], 'AGU')

def main(achados, fontes_path):
    A = json.load(open(achados)); F = json.load(open(fontes_path))
    EXCL = {'pge-pe-membro-2017', 'pge-rj-membro-2022', 'pc-pb-pol-geral-2021', 'mp-rj-membro-2026', 'dpe-rj-membro-2026'}
    have = {f['id'] for f in F}; cand = {}
    for x in A:
        if not x['pdfs']: continue
        x['_pdf'] = escolhe_pdf(x) or ''
        C = classifica(x)
        if not C: continue
        pdf = escolhe_pdf(x)
        if not pdf: print('sem edital de abertura:', x['titulo'][:60], x['pagina']); continue
        T = ' '.join([x['titulo'], x.get('lista', ''), x['pagina']]).replace('_', ' ')
        uf = uf_de(deac(T).upper()) if C['area'] not in ('federal',) else ''
        if C['area'] == 'municipio': uf = CAPITAIS[C['cidade']]
        ano = ano_de(x, pdf)
        sg = sigla(C, uf, T, '')
        if (C['area'] not in ('federal',) and not uf and not sg.startswith(('ST', 'TS', 'TRF', 'TRT', 'MPU', 'DPU'))): print('sem UF:', x['titulo'][:60]); continue
        org = org_pad(sg, C, uf) or nome_orgao(x, C) or sg
        key = (sg, C['tipo'])
        e = dict(id=re.sub(r'[^a-z0-9]+', '-', deac(f"{sg}-{C['tipo']}-{ano}").lower()).strip('-'), orgao=org, sigla=sg, uf=uf, area=C['area'], ano=ano,
                 banca={'cebraspe':'Cebraspe','fgv':'FGV','fcc':'FCC'}.get(x['banca'], x['banca']), url=pdf, pagina=x['pagina'], cargos=[], filtro=C['filtro'], nome=C['nome'], auto=True)
        if e['id'] in EXCL: continue
        if key not in cand or e['ano'] > cand[key]['ano']: cand[key] = e
    novos = [e for e in cand.values() if e['id'] not in have and not any(f.get('sigla') == e['sigla'] and f.get('area') == e['area'] and f.get('ano', 0) >= e['ano'] and (e['area'] != 'policia') for f in F)]
    # polícias já curadas manualmente: não duplicar o mesmo órgão
    cur = {(f.get('sigla','').replace('/',''), (f.get('cargos') or [{}])[0].get('nome','')[:6].lower()) for f in F if not f.get('auto')}
    novos = [e for e in novos if not (e['area'] == 'policia' and e['nome'] == 'Policial civil' and any(f.get('sigla','').replace('/','') == e['sigla'].replace('/','') and f.get('ano',0) >= e['ano'] for f in F if not f.get('auto')))]
    novos = [e for e in novos if e['area'] != 'policia' or (e['sigla'].replace('/',''), e['nome'][:6].lower()) not in cur]
    F2 = [f for f in F if not f.get('auto')] + sorted(novos + [f for f in F if f.get('auto')], key=lambda e: (e['area'], e['sigla'], e['id']))
    # entre os automáticos, fica só o mais recente de cada órgão/cargo
    best = {}
    for f in F2:
        if not f.get('auto'): continue
        k = (f['sigla'], f['area'], f.get('nome'))
        if k not in best or f.get('ano', 0) > best[k].get('ano', 0): best[k] = f
    F2 = [f for f in F2 if not f.get('auto') or best[(f['sigla'], f['area'], f.get('nome'))] is f]
    seen = set(); out = []
    for f in F2:
        if f['id'] in seen: continue
        seen.add(f['id']); out.append(f)
    json.dump(out, open(fontes_path, 'w'), ensure_ascii=False, indent=0)
    print(len(out), 'fontes;', len(novos), 'novas')
    for e in novos: print(' ', e['area'][:5], e['sigla'], e['ano'], e['nome'], '|', e['orgao'][:50], '|', unquote(e['url'])[-60:])

if __name__ == '__main__': main(sys.argv[1], sys.argv[2])
