"""Mapa das leis para o app: endereço de cada artigo no Planalto, títulos com a faixa de artigos e os artigos de cada assunto.
Entrada: textos de tools/leis_texto.py (pasta t), páginas sem marcação (pasta b) e as âncoras das páginas (ancoras.txt).
Uso: python tools/lei_mapa.py pasta_t pasta_b ancoras.txt    grava marca/lei.js a partir de tools/lei.src.js"""
import sys, os, re, json, unicodedata, collections
AQ = os.path.dirname(os.path.abspath(__file__)); T, B, AN = sys.argv[1:4]
J = json.load(open(os.path.join(AQ, '..', 'catalogo', 'artigos.json'), encoding='utf8')); A = json.load(open(AN, encoding='utf8'))
deac = lambda s: ''.join(c for c in unicodedata.normalize('NFD', s) if not unicodedata.combining(c)).lower()
num = lambda n: int(re.match(r'\d+', n)[0]); chave = lambda n: (num(n), n)
TOT = {'L14133': 194, 'L14382': 21, 'L13146': 127, 'L12850': 27, 'L14344': 34, 'CC': 2046, 'CP': 361}
NOME = {'CF': 'Constituição Federal', 'CP': 'Código Penal', 'CPP': 'Código de Processo Penal', 'CC': 'Código Civil', 'CPC': 'Código de Processo Civil', 'CTN': 'Código Tributário Nacional', 'CLT': 'Consolidação das Leis do Trabalho', 'CDC': 'Código de Defesa do Consumidor', 'ECA': 'Estatuto da Criança e do Adolescente', 'CTB': 'Código de Trânsito', 'LEP': 'Lei de Execução Penal', 'LRF': 'Lei de Responsabilidade Fiscal', 'CADH': 'Pacto de São José da Costa Rica', 'ADCT': 'Disposições transitórias da Constituição', 'LINDB': 'Lei de Introdução às normas do Direito', 'CE': 'Lei 4.737/1965', 'EOAB': 'Lei 8.906/1994', 'L6015': 'Registros públicos', 'L11343': 'Lei de Drogas', 'L11340': 'Lei Maria da Penha', 'L10826': 'Estatuto do Desarmamento', 'L8072': 'Crimes hediondos', 'L12850': 'Organizações criminosas', 'L13869': 'Abuso de autoridade', 'L9455': 'Tortura', 'L9296': 'Interceptação telefônica', 'L9613': 'Lavagem de dinheiro', 'L9605': 'Crimes ambientais', 'L7716': 'Racismo', 'L9099': 'Juizados especiais', 'L8112': 'Servidores federais', 'L14133': 'Licitações e contratos', 'L8429': 'Improbidade administrativa', 'L9784': 'Processo administrativo federal', 'L12846': 'Lei Anticorrupção', 'L8987': 'Concessões', 'L11101': 'Recuperação e falência', 'L6404': 'Sociedades por ações', 'L12016': 'Mandado de segurança', 'L6830': 'Execução fiscal', 'L10741': 'Pessoa idosa', 'L13146': 'Pessoa com deficiência', 'L12527': 'Acesso à informação', 'L13709': 'LGPD', 'L7960': 'Prisão temporária', 'L12037': 'Identificação criminal', 'L13260': 'Terrorismo', 'DL3688': 'Contravenções penais', 'L8213': 'Benefícios da Previdência', 'L8212': 'Custeio da Previdência', 'L4320': 'Direito financeiro', 'L12651': 'Código Florestal', 'L10257': 'Estatuto da Cidade', 'L12830': 'Investigação pelo delegado', 'L13303': 'Empresas estatais'}
arts = lambda c: json.load(open(f'{T}/{c}.json', encoding='utf8'))['a'] if os.path.exists(f'{T}/{c}.json') else []
# --- endereço de cada artigo: o nome que a página já tem; sem ele, um trecho do texto que só aparece ali primeiro
def palavras(a, k):
    t = re.sub(r'\s+', ' ', a['u'][0][1]).strip(); w = t.split(' ')[:k]; s = ' '.join(w); return re.sub(r'[\s,;:.(–-]+$', '', s)
def enderecos(c, L):
    D = {}
    for n, t in A.get(c, {}).get('a', []): D.setdefault(n, t)
    P = [re.sub(r'\s+', ' ', x).strip() for x in open(f'{B}/{c}.txt', encoding='utf8')]; ini, pos = [], 0
    PD = [deac(x) for x in P] # sem acento, com as posições medidas no próprio texto sem acento
    for x in PD: ini.append(pos); pos += len(x) + 1
    J1 = ' '.join(PD); r = {}
    def acha(s):
        m = re.search(r'(?<![a-z0-9])' + re.escape(deac(s)) + r'(?![a-z0-9])', J1); return m.start() if m else -1
    if c == 'ADCT': k = next(i for i, l in enumerate(P) if re.match(r'ATO DAS DISPOSI', l)); base = ini[k]
    else: base = 0
    for a in L:
        n = a['n']; nu, let = (n.split('-') + [''])[:2]; nd = re.sub(r'^(\d+)(\d{3})$', r'\1\\.?\2', nu)
        rx = re.compile(r'^\W*art(?:igo)?\s*\.?\s*0*' + nd + r'\s*\.?\s*[ºo°.]*\s*' + ((r'[-–]\s?' + let + r'\b') if let else r'(?!\d|[-–][A-Z]\b)'), re.I)
        b0 = 'art' + nu + let.lower(); nm = [x for x in D if rx.match(D[x]) and re.match(r'^%s(?![a-z0-9])' % b0, x + ' ')] if c != 'ADCT' else []
        if b0 in nm: r[n] = '='; continue
        if nm: r[n] = '#' + min(nm, key=len); continue
        ks = [i for i, x in enumerate(P) if rx.match(x) and ini[i] >= base]
        if not ks: r[n] = None; continue
        lo, hi = ini[ks[0]], ini[ks[-1]] + len(PD[ks[-1]]) + 260; dt = re.sub(r'^(\d+)(\d{3})$', r'\1.\2', nu)
        cand = [(g, g.replace('N', nu).replace('D', dt)) for g in (('Art. N.', 'Art. N -', 'Art. N', 'ARTIGO N') + (('Art. D.', 'Art. D -', 'Art. D') if dt != nu else ()) if int(nu) >= 10 and not let else ())]
        if a['u'] and re.match(r'(?i)artigo', P[ks[0]]): cand.append(('ARTIGO N', 'ARTIGO ' + nu))
        cand += [('w', palavras(a, k)) for k in (5, 7, 9, 12)] if a['u'] else []
        r[n] = next(((g if g != 'w' else ':' + s) for g, s in cand if len(s) > (0 if g != 'w' else 14) and lo <= acha(s) <= hi), None)
    return r
# conferidos à mão: a página escreve o artigo de um jeito que a regra não acha
MAO = {'CLT': {'154': ':A observância, em todos os locais de trabalho', '198': ':o peso máximo que um empregado pode remover individualmente'}, 'CP': {'107': ':Extingue-se a punibilidade'}}
LEI, END = {}, {}
for c, (s, ap, u) in zip(J['cod'], J['leis']):
    L = arts(c); tot = TOT.get(c)
    if not tot and L:
        tot = 0
        for a in L:
            if num(a['n']) - tot > 40: break
            tot = num(a['n'])
    L = [a for a in L if num(a['n']) <= (tot or 0) or c == 'CP']
    LEI[c] = [s, NOME.get(c) or (ap[:1].upper() + ap[1:] if ap else ''), tot or 0, u.split('#')[0].replace('https://www.planalto.gov.br/ccivil_03/', '')]
    if not L or 'planalto' not in u: continue
    E = {**enderecos(c, L), **MAO.get(c, {})}; pads = []
    for lim in (lambda n: num(n) < 1000, lambda n: num(n) >= 1000):
        g = collections.Counter(v for n, v in E.items() if v and v[0] not in '#:' and lim(n)); pads.append(g.most_common(1)[0][0] if g else '=')
    pd = lambda n: pads[num(n) >= 1000]
    END[c] = [pads[0] if pads[0] != '=' else 0, {n: (v if v else 0) if v != '=' else '#' for n, v in E.items() if v != pd(n)}] + ([pads[1]] if pads[1] not in ('=', pads[0]) else [])
falta = {c: [n for n, v in e[1].items() if v == 0] for c, e in END.items()}
print('leis', len(LEI), 'com endereço', len(END), 'artigos sem endereço', sum(map(len, falta.values())), {c: v[:6] for c, v in falta.items() if v})
# --- títulos da lei, com a faixa que cada um cobre
VAZ = re.compile(r'^(?:d[aeo]s? )?(disposic\w+.*|parte|geral|especial|introducao|titulo.*|capitulo.*|secao.*|penalidades?|sanco?es|vigencia|sentenca|finalidade|recursos?|outras? penalidades|principios gerais|objeto.*|definic\w+|instrumentos?|objetivos?|pedidos?|partes?|outras.*|crimes contra(?: as?| os?)?|processo|secretaria.*|inicio.*|conceitos?|direitos?|deveres?|competencias?|valor|forma|crimes|infracoes penais|crimes em especie|l|uniao|municipios|crime|distrito federal|estados|acusado.*|assistentes|juiz|ofendido|documentos|tempo|lugar|deveres.*|prova|prazos?|pagamento|procedimentos|cartas|acao|dissidios.*|multa|autoridade|interessados|contratos|edital|vencimento|atribuicoes|decisao|instrucao|julgamento|execucao|receita|despesa|registro|especies|resposta.*|extensao.*|composicao|organizacao|autuacao)$')
SO = {'L12305': 'politica nacional', 'L11340': 'violencia domestica', 'L9433': 'politica nacional', 'L9985': 'sistema nacional', 'L10826': 'sistema nacional', 'L12850': 'organizacao criminosa', 'L11343': 'sistema nacional', 'L12594': 'sistema nacional'} # títulos que só repetem o nome da lei
COD = ['CF', 'CP', 'CPP', 'CC', 'CPC', 'CTN', 'CLT', 'CDC', 'ECA', 'CTB', 'LEP', 'L8112', 'L14133', 'L9784', 'L8429', 'L8213', 'L11101', 'L6404', 'L9279', 'L6015', 'LRF', 'L4320', 'L12651', 'L9985', 'L10257', 'L9605', 'L11343', 'L10826', 'L11340', 'L12850', 'L13869', 'L9099', 'CE', 'L10741', 'L13146', 'L9433', 'L12305']
TIT = {}
for c in COD:
    L = [a for a in arts(c) if num(a['n']) <= LEI[c][2] or c == 'CP']; o, ab = [], {}
    for a in L:
        for i, s in enumerate(a['s']):
            k = tuple(a['s'][:i + 1])
            if k in ab: ab[k][2] = a['n']
            else: ab[k] = [deac(re.sub(r'\([^)]*\)', ' ', s)), a['n'], a['n'], i]
        for r in ([a['r']] if a.get('r') and c in ('CP',) else []): o.append([re.sub(r'\s+vigencia$', '', deac(re.sub(r'\([^)]*\)', ' ', r))), a['n'], a['n']])
    o = [v[:3] for v in ab.values()] + o; q = []
    for p, a, b in o:
        p = re.sub(r'[^a-z0-9 ]+', ' ', p); p = re.sub(r'\s+', ' ', p).strip(); p = re.sub(r'^(d[aeo]s?|[ao]s?) ', '', p)
        if len(p) < 4 or VAZ.match(p) or c in SO and p.startswith(SO[c]) or re.match(r'^(forma|formas) qualificada|aumento de pena|acao penal$|disposicoes', p) and c == 'CP' and num(a) > 107 or re.search(r' (d[aeo]s?|e|ou|contra|com|por|para|cometidos|estatuidos)$', p): continue
        q.append([p, a, b])
    TIT[c] = q
for c, L in {'CP': [['homicidio', '121', '121'], ['aborto', '124', '128'], ['suicidio', '122', '122'], ['corrupcao', '317', '317'], ['dos crimes contra a organizacao do trabalho', '197', '207'], ['crimes praticados por funcionario publico', '312', '327'], ['crimes praticados por particular contra a administracao', '328', '337-D'], ['crimes funcionais', '312', '327'], ['tentativa', '14', '14'], ['crime consumado', '14', '14'], ['nexo causal', '13', '13'], ['culpabilidade', '26', '28'], ['imputabilidade', '26', '28'], ['ilicitude', '23', '25'], ['antijuridicidade', '23', '25'], ['excludentes de ilicitude', '23', '25'], ['prescricao', '109', '119'], ['sursis', '77', '82'], ['estupro de vulneravel', '217-A', '217-A'], ['violacao sexual mediante fraude', '215', '215'], ['assedio sexual', '216-A', '216-A'], ['stalking', '147-A', '147-A'], ['crimes contra o respeito aos mortos', '209', '212'], ['crimes contra as instituicoes democraticas', '359-L', '359-M'], ['golpe de estado', '359-M', '359-M'], ['crimes contra a administracao publica', '312', '359-H'], ['crimes contra o estado democratico de direito', '359-I', '359-T'], ['concurso de crimes', '69', '76'], ['erro de tipo', '20', '20'], ['erro de proibicao', '21', '21'], ['dosimetria', '59', '68'], ['aplicacao da lei penal', '1', '12'], ['extincao da punibilidade', '107', '120'], ['receptacao', '180', '180-A'], ['estelionato', '171', '171-A'], ['latrocinio', '157', '157'], ['associacao criminosa', '288', '288'], ['milicia privada', '288-A', '288-A'], ['moeda falsa', '289', '291']],
             'CPP': [['prisao', '282', '350'], ['prisao temporaria', '', ''], ['acareacao', '229', '230'], ['cadeia de custodia', '158-A', '158-F'], ['exame de corpo de delito', '158', '184'], ['pericias em geral', '158', '184'], ['fianca', '321', '350'], ['prisao em flagrante', '301', '310-A'], ['audiencia de custodia', '310', '310-A'], ['tribunal do juri', '406', '497'], ['juri', '406', '497'], ['procedimento do juri', '406', '497'], ['juiz das garantias', '3-A', '3-F'], ['acordo de nao persecucao penal', '28-A', '28-A'], ['anpp', '28-A', '28-A'], ['prova testemunhal', '202', '225'], ['prova documental', '231', '238'], ['procedimento ordinario', '394', '405'], ['procedimento comum', '394', '405'], ['procedimento sumario', '531', '538'], ['recurso em sentido estrito', '581', '592'], ['embargos infringentes', '609', '609'], ['revisao criminal', '621', '631'], ['excecao de suspeicao', '96', '107'], ['citacao', '351', '369'], ['intimacao', '370', '372'], ['crimes contra a honra', '519', '523'], ['busca e apreensao', '240', '250'], ['busca pessoal', '240', '250'], ['busca domiciliar', '240', '250'], ['interrogatorio', '185', '196'], ['competencia', '69', '91'], ['da prisao medidas cautelares e liberdade provisoria', '282', '350'], ['medidas cautelares diversas da prisao', '319', '320'], ['sujeitos processuais', '251', '281'], ['sujeitos do processo', '251', '281'], ['prova', '155', '250'], ['provas em especie', '158', '250'], ['identificacao criminal', '', '']],
             'CC': [['capacidade', '1', '10'], ['capacidade civil', '1', '10'], ['personalidade', '1', '10'], ['compra e venda', '481', '532'], ['responsabilidade civil', '927', '954'], ['usucapiao', '1238', '1244'], ['alimentos', '1694', '1710'], ['bem de familia', '1711', '1722'], ['guarda', '1583', '1590'], ['tutela', '1728', '1766'], ['curatela', '1767', '1783'], ['parentesco', '1591', '1595'], ['relacoes de parentesco', '1591', '1595'], ['regime de separacao de bens', '1687', '1688'], ['regime de bens', '1639', '1688'], ['regimes de bens', '1639', '1688'], ['divorcio', '1571', '1582'], ['condominio', '1314', '1358-A'], ['testamento', '1857', '1990'], ['direitos de vizinhanca', '1277', '1313'], ['atos ilicitos', '186', '188'], ['erro ou ignorancia', '138', '144'], ['direitos da personalidade', '11', '21'], ['sociedade simples', '997', '1038'], ['adjudicacao compulsoria', '1417', '1418'], ['desconsideracao da personalidade juridica', '49-A', '50'], ['obrigacoes solidarias', '264', '285'], ['solidariedade', '264', '285'], ['novacao', '360', '367']],
             'CPC': [['formacao', '312', '312'], ['suspensao', '313', '315'], ['formacao suspensao e extincao do processo', '312', '317'], ['despesas', '82', '97'], ['honorarios advocaticios', '82', '97'], ['gratuidade da justica', '98', '102'], ['justica gratuita', '98', '102'], ['desconsideracao da personalidade juridica', '133', '137'], ['tutela provisoria', '294', '311'], ['tutela antecipada', '300', '304'], ['tutela de urgencia', '300', '310'], ['tutela cautelar', '305', '310'], ['coisa julgada', '502', '508'], ['embargos de declaracao', '1022', '1026'], ['acoes possessorias', '554', '568'], ['jurisdicao voluntaria', '719', '770'], ['mandado de seguranca', '', ''], ['recurso especial', '1029', '1041'], ['recurso extraordinario', '1029', '1041'], ['competencia', '42', '66'], ['provas', '369', '484'], ['sentenca', '485', '495'], ['penhora', '831', '869'], ['agravo de instrumento', '1015', '1020'], ['remessa necessaria', '496', '496'], ['prazos', '218', '235'], ['citacao', '238', '259'], ['intimacao', '269', '275'], ['agravos', '1015', '1021']],
             'CF': [['remedios constitucionais', '', ''], ['administracao publica', '37', '43'], ['conselho nacional de justica', '103-B', '103-B'], ['sumula vinculante', '103-A', '103-A'], ['reforma constitucional', '60', '60'], ['emendas a constituicao', '60', '60'], ['comissoes parlamentares de inquerito', '58', '58'], ['imunidades parlamentares', '53', '56'], ['estatuto dos congressistas', '53', '56'], ['direitos e garantias fundamentais', '5', '17'], ['defesa do estado e das instituicoes democraticas', '136', '144-B'], ['estado de defesa', '136', '136'], ['estado de sitio', '137', '139'], ['ordem social', '193', '232'], ['ordem economica', '170', '192'], ['seguranca publica', '144', '144-B'], ['forcas armadas', '142', '143'], ['processo legislativo', '59', '69'], ['familia crianca adolescente jovem e idoso', '226', '230'], ['sistema tributario nacional', '145', '162'], ['financas publicas', '163', '169'], ['ministerio publico', '127', '130-A'], ['advocacia publica', '131', '132'], ['justica do trabalho', '111', '116'], ['justica federal', '106', '110'], ['reparticao de competencias', '21', '24'], ['meio ambiente', '225', '225']],
             'CLT': [['sindicatos', '511', '610'], ['convencao e acordo coletivo', '611', '625'], ['convencoes e acordos coletivos', '611', '625'], ['negociacao coletiva', '611', '625'], ['insalubridade', '189', '197'], ['periculosidade', '193', '197'], ['aviso previo', '487', '491'], ['equiparacao salarial', '461', '461'], ['justa causa', '482', '483'], ['ferias', '129', '153'], ['grupo economico', '2', '2'], ['trabalho intermitente', '443', '452-A'], ['aprendizagem', '424', '433'], ['aprendiz', '424', '433'], ['procedimento sumarissimo', '852-A', '852-I'], ['rito sumarissimo', '852-A', '852-I'], ['custas', '789', '790-B'], ['jornada de trabalho', '57', '75'], ['duracao do trabalho', '57', '75-F']],
             'LEP': [['remicao', '126', '130'], ['faltas disciplinares', '49', '52'], ['progressao de regime', '112', '112'], ['regime disciplinar diferenciado', '52', '52'], ['saida temporaria', '122', '125'], ['livramento condicional', '131', '146']],
             'CTB': [['crimes de transito', '291', '312-B'], ['infracoes', '161', '255'], ['processo administrativo', '280', '290-A'], ['veiculos', '96', '117'], ['sistema nacional de transito', '5', '25-A']],
             'L8112': [['processo administrativo disciplinar', '143', '182'], ['regime disciplinar', '116', '142'], ['provimento', '5', '32'], ['vacancia', '33', '35']],
             'L11101': [['falencia', '75', '160'], ['recuperacao judicial e extrajudicial', '47', '167'], ['recuperacao judicial extrajudicial e falencia', '47', '167'], ['recuperacao judicial', '47', '74']], 'L8429': [['enriquecimento ilicito', '9', '9'], ['prejuizo ao erario', '10', '10'], ['principios da administracao', '11', '11']],
             'CTN': [['suspensao da exigibilidade', '151', '155-A'], ['suspensao da exigibilidade do credito tributario', '151', '155-A'], ['itbi', '35', '42'], ['iptu', '32', '34'], ['itr', '29', '31'], ['imposto de renda', '43', '45'], ['ipi', '46', '51'], ['iof', '63', '67'], ['suspensao', '151', '155-A'], ['extincao', '156', '174'], ['exclusao', '175', '182'], ['decadencia', '173', '173'], ['prescricao', '174', '174'], ['taxas', '77', '80'], ['lancamento', '142', '150'], ['responsabilidade tributaria', '128', '138'], ['limitacoes ao poder de tributar', '9', '15']], 'ECA': [['medidas socioeducativas', '112', '125'], ['conselho tutelar', '131', '140'], ['ato infracional', '103', '128'], ['guarda', '33', '35'], ['tutela', '36', '38'], ['adocao', '39', '52-D']],
             'L14133': [['licitacoes e contratos administrativos', '1', '154'], ['licitacoes e contratos', '1', '154'], ['licitacao e contratos administrativos', '1', '154'], ['dispensa', '75', '75'], ['inexigibilidade', '74', '74'], ['contratacao direta', '72', '75'], ['modalidades', '28', '32'], ['sistema de registro de precos', '82', '86'], ['contratos administrativos', '89', '154'], ['modalidades de licitacao', '28', '32'], ['criterios de julgamento', '33', '39'], ['pregao', '28', '32']]}.items():
    tem = {x[0] for x in L}; TIT[c] = L + [x for x in TIT[c] if x[0] not in tem]
for c, L in TIT.items():
    N = {a['n'] for a in arts(c)}
    for p, a, b in L:
        if a and (a not in N or b not in N): print('título com artigo que não existe:', c, p, a, b)
# --- assuntos medidos
TEM = {}
for l in open(os.path.join(AQ, 'lei_temas.txt'), encoding='utf8'):
    if l.strip() and l[0] != '#': k, n, s = l.strip().split('|'); TEM.setdefault(k, {})[n.split(' (')[0]] = re.sub(r'\s*([;,])\s*', r'\1', s)
js = lambda o: json.dumps(o, ensure_ascii=False, separators=(',', ':'))
src = open(os.path.join(AQ, 'lei.src.js'), encoding='utf8').read()
out = src.replace('/*LEI*/', js(LEI)).replace('/*END*/', js(END)).replace('/*TIT*/', js({c: '|'.join(','.join(x) for x in L) for c, L in TIT.items()})).replace('/*TEM*/', js(TEM))
open(os.path.join(AQ, '..', 'marca', 'lei.js'), 'w', encoding='utf8').write(out); print('marca/lei.js', len(out) // 1024, 'KB', {k: len(js(v)) // 1024 for k, v in dict(lei=LEI, end=END, tem=TEM).items()}, 'títulos', sum(map(len, TIT.values())))
print({c: len(js(e)) for c, e in END.items() if len(js(e)) > 3000})
