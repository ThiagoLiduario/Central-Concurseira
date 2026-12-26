"""Mede o que as provas cobram, por carreira e banca. Baixa os cadernos publicados pelas bancas, separa as
questões, identifica matéria e assunto e grava SÓ CONTAGENS (nunca o texto das questões).
Uso: python tools/provas.py tools/provas.json saida/   (textos ficam em cache/, fora do repositório)"""
import sys, os, re, json, time, subprocess, hashlib, collections, glob, random, urllib.request
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from assuntos import carrega, deac, nota
RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LISTA, SAI = sys.argv[1], sys.argv[2]
CACHE = os.environ.get('CACHE', 'cache'); os.makedirs(CACHE, exist_ok=True); os.makedirs(SAI, exist_ok=True)
UA = 'Mozilla/5.0 (X11; Linux x86_64) CentralConcurseira/1.0 (+https://centralconcurseira.com.br/)'
M = carrega(termos=False)
# ---------- 1. textos ----------
def baixa(u):
    h = os.path.join(CACHE, hashlib.sha1(u.encode()).hexdigest()[:16] + '.pdf')
    if os.path.exists(h): return h
    if os.path.exists(h + '.no'): return None
    for t in range(2):
        try:
            r = urllib.request.urlopen(urllib.request.Request(urllib.request.quote(u, safe=':/?&=%#+,;@()'), headers={'User-Agent': UA}), timeout=45); b = r.read()
            if b[:5] != b'%PDF-': raise ValueError('não é PDF')
            open(h, 'wb').write(b); time.sleep(1.2); return h
        except Exception as e:
            erro = e; time.sleep(4 * (t + 1))
    open(h + '.no', 'w').write(str(erro)); print('  x', u[-80:], erro, flush=True); return None
def linhas(pg, x0, x1):
    """linhas de uma faixa da página, de cima para baixo; o número na margem fica na mesma linha do texto"""
    W = [w for w in pg.get_text('words') if x0 <= (w[0] + w[2]) / 2 < x1 and 36 < w[1] < pg.rect.height - 30]; W.sort(key=lambda w: ((w[1] + w[3]) / 2, w[0])); L = []
    for w in W:
        y = (w[1] + w[3]) / 2
        if L and abs(y - L[-1][0]) < 4.5: L[-1][1].append(w); L[-1][0] = (L[-1][0] * (len(L[-1][1]) - 1) + y) / len(L[-1][1])
        else: L.append([y, [w]])
    return [' '.join(w[4] for w in sorted(l[1], key=lambda w: w[0])) for l in L]
def texto(u):
    h = baixa(u)
    if not h: return ''
    z = h[:-4] + '.v3.txt'
    if not os.path.exists(z): open(z, 'w', encoding='utf8').write(extrai(h, u))
    return open(z, encoding='utf8').read()
def extrai(h, u):
    import fitz
    out = []
    try: doc = fitz.open(h)
    except Exception as e: print('  x', u[-60:], e); return ''
    for pg in doc:
        r = pg.rect; m = r.width / 2; W = pg.get_text('words')
        if not W: continue
        # duas colunas quando quase nenhuma palavra cruza o meio da página
        cruza = sum(1 for w in W if w[0] < m - 3 and w[2] > m + 3 and 60 < w[1] < r.height - 50); esq = sum(1 for w in W if w[2] <= m); dirt = len(W) - esq
        out += linhas(pg, 0, m) + linhas(pg, m, r.width) if cruza <= 4 and dirt > .12 * len(W) and esq > .12 * len(W) else linhas(pg, 0, r.width)
    return '\n'.join(out)
# ---------- 2. questões ----------
NOMES = [('oab', r'estatuto da (oab|advocacia)|etica (profissional|e estatuto)|deontologia'), ('x:nocoes gerais de direito e formacao humanistica', r'formacao humanistica|nocoes gerais de direito'),
 ('leg', r'legislacao (penal )?(especial|extravagante)|leis penais|legislacao penal'), ('pp', r'processual penal|processo penal'), ('pc', r'processual civil|processo civil'), ('ptrab', r'process\w+ (do )?trabalho'),
 ('pen', r'direito penal'), ('trab', r'direito (material )?do trabalho'), ('civ', r'direito civil'), ('con', r'direito constitucional'), ('adm', r'direito administrativo'), ('trib', r'tribut\w+|legislacao tribut\w+( \w+)*'),
 ('x:direito financeiro', r'direito financeiro|financeiro'), ('x:direito ambiental', r'direito ambiental|ambiental|urbanistic\w+'), ('x:direito eleitoral', r'direito eleitoral|legislacao eleitoral'), ('x:direito do consumidor', r'consumidor'),
 ('x:direito da crianca e do adolescente', r'crianca e d\w+ adolescente|infancia e juventude'), ('x:direito previdenciario', r'previdenciari\w+|seguridade social'), ('x:direito internacional', r'direito internacional'), ('x:direito economico', r'direito economico'), ('x:filosofia do direito', r'filosofia (geral|do direito)'),
 ('emp', r'direito (empresarial|comercial)'), ('dh', r'direitos humanos'), ('port', r'(lingua )?portugues\w*'), ('rlm', r'raciocinio logico|matematica|logica'), ('inf', r'informatica|tecnologia da informacao|ciencia de dados|fluencia em dados'),
 ('cont', r'contabilidade( \w+){0,3}|ciencias contabeis'), ('afo', r'administracao financeira|orcamento publico|afo'), ('admg', r'administracao (geral|publica)|gestao publica'), ('ml', r'medicina legal'), ('cri', r'criminologia'), ('eti', r'etica'),
 ('x:direitos difusos', r'difusos|coletivos'), ('x:legislacao institucional', r'legislacao (institucional|especifica|do ministerio|aplicada|estadual|local)|lei organica|principios institucionais|estatuto|regimento|normas d[aeo]|organizacao judiciaria'),
 ('x:direito notarial e registral', r'(direito )?notarial|registra(l|is)|registros publicos'), ('x:idoma', r'ingles\w*|lingua inglesa|espanhol'), ('x:atualidades', r'atualidades|conhecimentos gerais|historia|geografia'), ('x:economia', r'economia|estatistica'), ('x:auditoria', r'auditoria|controle externo')]
NOMES = [(k, re.compile(r'^(nocoes (de|sobre) |conhecimentos (de|em|sobre) |bloco \w+ ?[-:]? ?|modulo \w+ ?[-:]? ?|disciplina ?:? ?)?(direito (d[aeo]s? )?)?(' + r + r')( (i|ii|iii|e [a-z ,]+))?$')) for k, r in NOMES]
VOC = set("""direito direitos civil processual processo processuais penal constitucional administrativo administrativa tributario tributaria financeiro financeira empresarial comercial economico economica ambiental urbanistico urbanistica agrario agraria fundiario minerario eleitoral
consumidor consumidores crianca adolescente infancia juventude previdenciario previdenciaria seguridade social internacional publico publica privado humanos nocoes gerais geral formacao humanistica teoria filosofia sociologia psicologia judiciaria juridica juridico antropologia hermeneutica etica estatuto oab advocacia
legislacao especial especifica extravagante institucional institucionais aplicada correlata estadual municipal local penais leis lingua portuguesa portugues inglesa ingles espanhola raciocinio logico matematico matematica logica informatica tecnologia informacao dados ciencia fluencia conhecimentos basicos especificos complementares
bloco grupo parte modulo i ii iii iv v 1 2 3 contabilidade avancada custos auditoria estatistica economia administracao orcamento gestao medicina legal criminologia criminalistica trabalho notarial registral registros publicos difusos coletivos individuais homogeneos sanitario saude idoso pessoa pessoas deficiencia com portadora digital lgpd protecao antidiscriminatorio antidiscriminacao interesses
execucao execucoes militar maritimo aduaneiro principios organizacao ministerio defensoria ministerial atualidades historia geografia e de do da dos das em ao a o para no na sobre politicas publicas controle externo externa financas afo estado municipio minas parana amazonas ceara bahia pernambuco goias maranhao sergipe""".split())
INI = re.compile(r'^(bloco|grupo|parte|modulo|direitos?|process\w+|legislacao|lingua|nocoes|conhecimentos|raciocinio|matematica|informatica|medicina legal|criminologia|criminalistica|contabilidade|economia|auditoria|estatistica|etica|administracao|tribut\w+|historia|geografia|atualidades|filosofia|teoria|formacao|principios|interesses|tecnologia|ciencia|fluencia|gestao|orcamento|estatuto|portugues|logica)\b')
ACHA = [('leg', r'legislacao penal( especial| extravagante)?( e processual( penal)?)?|leis penais( especiais)?|legislacao (especial|extravagante)|legislacao penal e processual'), ('pp', r'process\w+ penal|processo penal'), ('pc', r'process\w+ civil'), ('ptrab', r'process\w+ (do )?trabalho'), ('x:nocoes gerais de direito e formacao humanistica', r'(nocoes gerais d[eo] direito( e)?( formacao)? humanistica|formacao humanistica|nocoes gerais d[eo] direito|teoria geral do direito|filosofia( geral| do direito)?|sociologia|humanistica)'),
 ('ml', r'medicina legal'), ('cri', r'criminologia'), ('dh', r'direitos humanos|humanos'), ('x:direito notarial e registral', r'(direito )?notarial( e registral)?|registral|registros publicos'), ('x:direito da crianca e do adolescente', r'crianca e d\w+ adolescente|infancia e( da)? juventude|crianca|adolescente'), ('x:direito do consumidor', r'consumidor\w*'), ('x:direito economico', r'economic[oa]'), ('x:direito financeiro', r'(direito )?financeiro'), ('x:direito ambiental', r'ambiental|urbanistic\w+|agrari\w+|minerario|fundiario'), ('x:direito eleitoral', r'eleitoral'), ('x:direito previdenciario', r'previdenciari\w+|seguridade social'), ('x:direito internacional', r'internacional'), ('x:direitos difusos', r'difusos|coletivos'),
 ('trib', r'tributari\w+|tributacao'), ('emp', r'empresarial|comercial'), ('trab', r'(direito )?(d[oe] )?trabalho'), ('con', r'constitucional'), ('oab', r'estatuto da (oab|advocacia)'), ('eti', r'\betica'), ('x:legislacao institucional', r'legislacao (institucional|especifica|aplicada|estadual|municipal|local|correlata)|principios institucionais|organizacao (judiciaria|do ministerio)'), ('port', r'(lingua )?portugues\w*'), ('x:idoma', r'(lingua )?(inglesa|ingles|espanhola)'),
 ('rlm', r'raciocinio logico\w*|matematica( financeira)?|logica'), ('inf', r'informatica|tecnologia da informacao|(ciencia|fluencia)( de| em)? dados'), ('cont', r'contabilidade( geral| avancada| publica| de custos)?'), ('afo', r'administracao financeira|orcamento( publico)?|financas publicas|afo'), ('admg', r'administracao (geral|publica)|gestao publica|nocoes de administracao'), ('x:auditoria', r'auditoria|controle extern\w'), ('x:economia', r'economia|estatistica'), ('x:atualidades', r'atualidades|conhecimentos gerais|historia|geografia'),
 ('adm', r'administrativ[oa]'), ('pen', r'penal|penais'), ('civ', r'civil')]
ACHA = [(k, re.compile(r'\b(' + r + r')\b')) for k, r in ACHA]
def tituloso(l):
    """a linha só tem palavras de nome de matéria"""
    x = re.sub(r'[^a-z0-9 ]+', ' ', deac(l)); w = x.split()
    return 0 < len(w) <= 16 and all(y in VOC for y in w) and not (len(w) == 1 and w[0] in ('a', 'e', 'o', '1', '2', '3', 'i', 'v', 'legal', 'geral', 'publico', 'publica', 'direito', 'processo', 'social', 'dados', 'saude'))
def titulo(ls):
    """junta as linhas seguidas do título e devolve as matérias: 'pen' ou 'pen|pp|con'; None quando é pedaço de frase"""
    x = re.sub(r'\s+', ' ', ' '.join(ls)).strip()
    if x[-1:] in '.;?' or not (x[:1].isupper() or x[:1] in '-–'): return None
    x = re.sub(r'\s+', ' ', re.sub(r'[^a-z0-9 ,]+', ' ', deac(x))).strip()
    if not INI.match(x): return None
    ks = []; y0 = x.strip()
    for k, r in ACHA:
        if r.search(x): ks.append((r.search(x).start(), k)); x = r.sub(lambda m: '#' * len(m[0]), x)
    # "Conhecimentos específicos", "Bloco II" sem nome de matéria: a partir daqui a matéria é desconhecida
    if (not ks or [k for _, k in ks] == ['x:atualidades'] and not re.search(r'atualidades|historia|geografia', y0)) and re.match(r'^(((bloco|grupo|modulo|parte) \w+ ?)?(conhecimentos? (gerais|basicos|especificos|complementares)( e| comuns)?)?)$', y0): return '?'
    return '|'.join(dict.fromkeys(k for _, k in sorted(ks))) or None
def cabeca(l): return titulo([l]) if tituloso(l) else None
CABS = []
def questoes(t, ce):
    """[(n, cabecalho, texto)]"""
    L = [l.strip() for l in t.replace('\x0c', '\n').split('\n')]; rep = collections.Counter(re.sub(r'\d+', '#', l) for l in L if len(l) > 8); L = [l for l in L if rep[re.sub(r'\d+', '#', l)] < 5 or re.match(r'(?i)quest[ãa]o', l)]; out = []; cab = None; n = 1; cur = None; cmd = ''; solto = []; vis = set(); pula = 0; CABS.clear()
    # caderno de conhecimentos específicos: a numeração pode começar em 31, 41, 51...
    N = [int(m[1]) for m in (re.match(r'^(?:(?i:quest[ãa]o)\s+)?(\d{1,3})(?=$|\s+[A-ZÀ-Ú“"(]|[.)]\s)', l) for l in L) if m]
    def tem(v):
        i = 0
        for a in range(v, v + 6):
            try: i = N.index(a, i) + 1
            except ValueError: return False
        return True
    if not tem(1): n = next((v for v in N if 5 < v < 130 and tem(v)), 1)
    def fecha():
        nonlocal cur
        if cur: out.append((cur[0], cur[1], ' '.join(cur[2]), cur[3])); cur = None
    for i, l in enumerate(L):
        if not l: continue
        if i < pula: continue
        if tituloso(l) and not (cur and not cur[2]):
            j = i + 1; g = [l]
            while j < len(L) and j < i + 10 and (not L[j] or tituloso(L[j]) or (len(L[j].split()) == 1 and deac(L[j]) in VOC and not L[j].isdigit())):
                if L[j]: g.append(L[j])
                j += 1
            k = titulo(g)
            if k and not (len(g) == 1 and len(l.split()) == 1 and l.islower()): fecha(); cab = None if k == '?' else k; pula = j; solto = []; CABS.append((n, ' '.join(g)[:150], cab)); continue
        q = None
        m = re.match(r'^(?:QUEST[ÃA]O|Quest[ãa]o)\s+(\d{1,3})\b', l)
        if m: q = int(m[1]); resto = l[m.end():]
        elif ce:
            m = re.match(r'^(\d{1,3})\s+(?=[A-ZÀ-Ú“"‘(])(.{12,})', l); q = int(m[1]) if m else (int(l) if re.fullmatch(r'\d{1,3}', l) else None); resto = m[2] if m else ''
        elif re.fullmatch(r'0?\d{1,3}\.?', l): q = int(l.strip('.')); resto = ''
        else:
            m = re.match(r'^0?(\d{1,3})[.)–-]\s*(?=[A-ZÀ-Ú“"])(.{10,})', l)
            if m: q = int(m[1]); resto = m[2]
        if q is not None and 0 < q <= 200 and (m and l[:1] in 'Qq' and q not in vis or n <= q <= n + (3 if n > 3 else 0) or (q == 1 and n > 12 and len(out) > 8 and not ce and not any(re.fullmatch(rf'0?{n}\.?', y) or re.match(rf'0?{n}[.)–-]\s*[A-ZÀ-Ú“]', y) for y in L[i:]))):
            vis.add(q)
            fecha(); cur = (q, cab, [], cmd if ce else ''); n = q + 1
            if resto: cur[2].append(resto)
            solto = []; continue
        if ce and re.search(r'julgue|assinale a op', deac(l)) or (ce and re.match(r'^(acerca|a respeito|com relacao|com base|no que|quanto|sobre|em relacao|considerando|tendo em vista|julgue|de acordo|conforme|nos termos|a luz|segundo|no tocante)', deac(l)) and len(l) > 25):
            if cur and len(' '.join(cur[2])) > 60 and not solto: fecha()
            solto.append(l); cmd = ' '.join(solto)[-700:]; continue
        if solto and not cur: solto.append(l); cmd = ' '.join(solto)[-700:]; continue
        if cur: cur[2].append(l)
    fecha(); return [(a, b, c, d) for a, b, c, d in out if len(c) > 15]
def le(t):
    a = questoes(t, False); d = deac(t); ce = len(re.findall(r'julgue o', d)) >= 4 and len(re.findall(r'(?m)^\s*questao\s+\d+', d)) < 25
    if ce:
        b = questoes(t, True)
        if len(b) > len(a): return b, True
    return a, False
# ---------- 3. matéria: aprende com os editais e com as provas que trazem o nome da matéria ----------
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
def canon(n):
    x = re.sub(r'\s+', ' ', deac(n)).strip(' .:')
    for k, r in NOMES:
        if r.match(re.sub(r'^nocoes (de|sobre) ', '', x)): return k
    return None
def editais():
    X, Y = [], []
    for f in glob.glob(os.path.join(RAIZ, 'catalogo', 'editais', '*.json')):
        for c in json.load(open(f, encoding='utf8'))['cargos'][:3]:
            for d in c['discs']:
                k = canon(d['nome'])
                if k:
                    for i in range(0, len(d['topicos']), 4): X.append(deac(' '.join(d['topicos'][i:i + 4]))[:900]); Y.append(k)
    return X, Y
SERV = ('investigador', 'perito', 'fiscal', 'controle', 'trib_ofj', 'mp_anal', 'mp_tec', 'trib_aj', 'trib_aa', 'trib_tec')
def perfil(tit, t, org=''):
    d = deac(tit + ' ' + t[:2500]); d = re.sub(r'\s+', ' ', d)
    esp = re.search(r'apoio especializado|engenh|psicolog|medic(o|ina)(?! legal)|odonto|arquitet|informatica|tecnologia|contab|estatistic|bibliotec|arquivolog|servico social|enferm|pedagog|comunicacao social|desenvolv|suporte|infraestrutura|agente da policia judicial|seguranca institucional|taquigraf|designer|revisor|economi|audiovisual|transporte|inspetor de seguranca|farmac|fisioter|nutri|jornal|museolog|restaura|artes|telecom|eletric|mecanic|motorista|saude', d[:900]) if not re.search(r'delegad|juiz|promotor|procurador|defensor|escriva|investigador|agente de polic|auditor', d[:900]) else None
    if esp: return 'outro'
    for k, r in [('delegado', r'delegad[oa]'), ('juiz_fed', r'juiz\w* federal'), ('juiz_trab', r'juiz\w* do trabalho'), ('juiz_est', r'juiz(a)? (de direito|substitut)'), ('promotor', r'promotor'), ('defensor', r'defensor'), ('proc_contas', r'procurador d\w+ (contas|ministerio publico (de contas|junto))|subprocurador'), ('proc_mun', r'procurador (do|municipa)\w* ?(municipi|$)'), ('proc_est', r'procurador d[oe] (estado|distrito)'), ('cartorio', r'notari|outorga de delega|serventia'),
        ('investigador', r'escriva|investigador|agente de polic|inspetor de polic|oficial investigador|policial rodovi'), ('perito', r'perito|papilosc|medico.legista|necrops'), ('fiscal', r'auditor.fiscal|auditor fiscal|fiscal de (rendas|tributos)|auditor de tribut|analista.tributari|receita estadual'), ('controle', r'auditor|controle externo|controladoria'),
        ('trib_ofj', r'oficial de justica|execucao de mandados'), ('mp_anal', r'(analista|assessor|tecnico|oficial)[^.]{0,60}(ministeri|\bmpu?\b|promotoria)'), ('trib_aj', r'analista judiciari\w+[^.]{0,60}(judiciaria|direito)|analista[^.]{0,40}juridic'), ('trib_aa', r'analista[^.]{0,60}administrativ'), ('trib_tec', r'tecnico[^.]{0,60}(administrativ|judiciari|minister)|escrevente|assistente')]:
        if re.search(r, d) and not (re.search(r'SERVIDOR|^TRF\d_\d|^TRT|^TRE|^STJ|^STM|^TST|^TJ_ES|^MPU|^DPE_RO_21|^INSS|^TCU', org) and k not in SERV): return k
    return 'outro'
def main():
    lista = json.load(open(LISTA, encoding='utf8')); P = []
    from multiprocessing import get_context
    with get_context('fork').Pool(4) as po: po.map(texto, [p['u'] for p in lista], chunksize=4)
    for p in lista:
        t = texto(p['u'])
        if len(t) < 3000: print('  vazio', p['id']); continue
        qs, ce = le(t); pf = p.get('perfil') or perfil(p.get('t', ''), t, p['orgao'])
        if pf == 'outro' and p.get('parte') != 'g': continue
        P.append(dict(p, perfil=pf, parte='' if p.get('perfil') else p.get('parte', ''), ce=ce, q=qs, com=len(re.findall('', '')), cab=sum(1 for q in qs if q[1])))
        print(f"{p['id'][:44]:44} {pf:12} {'CE' if ce else 'ME'} {len(qs):3}q  com matéria {P[-1]['cab']}")
    X, Y = editais(); ne = len(X)
    for p in P:
        for n, k, tx, cm in p['q']:
            if k and '|' not in k and k in M or k in ('x:legislacao institucional', 'x:direito notarial e registral', 'x:direitos difusos', 'x:auditoria', 'x:economia', 'x:direito economico', 'eti'): X.append(deac(cm + ' ' + tx)[:2500]); Y.append(k)
    print('treino:', ne, 'trechos de edital e', len(X) - ne, 'questões com matéria no caderno')
    c = collections.Counter(Y); ok = [i for i, y in enumerate(Y) if c[y] >= 25]
    V = TfidfVectorizer(ngram_range=(1, 2), min_df=3, max_df=.25, sublinear_tf=True, max_features=160000); W = np.array([.35 if i < ne else 1. for i in ok])
    XX = V.fit_transform([X[i] for i in ok]); clf = LogisticRegression(C=12, max_iter=90); yy = [Y[i] for i in ok]
    # confere: treina sem um quinto das provas e mede o acerto nelas
    ids = [p['id'] for p in P if p['cab'] >= 30]; random.seed(3); random.shuffle(ids); fora = set(ids[:max(2, len(ids) // 5)]); ac = tot = 0
    if len(ids) > 6:
        X2, Y2, W2 = X[:ne], Y[:ne], [.35] * ne
        for p in P:
            if p['id'] not in fora:
                for n, k, tx, cm in p['q']:
                    if k and '|' not in k and c[k] >= 25: X2.append(deac(cm + ' ' + tx)[:2500]); Y2.append(k); W2.append(1.)
        i2 = [i for i, y in enumerate(Y2) if c[y] >= 25]; c2 = LogisticRegression(C=12, max_iter=90).fit(V.transform([X2[i] for i in i2]), [Y2[i] for i in i2], sample_weight=[W2[i] for i in i2])
        conf = collections.Counter()
        for p in P:
            if p['id'] in fora:
                pr = seq(p, V, c2)
                for (n, k, tx, cm), r in zip(p['q'], pr):
                    if k and '|' not in k and c[k] >= 25: tot += 1; ac += r == k; conf[(k, r)] += r != k
        print(f'conferência da matéria: {ac}/{tot} = {ac / max(1, tot):.1%}; trocas mais comuns:', conf.most_common(12))
    clf.fit(XX, yy, sample_weight=W); res = []; QA = collections.defaultdict(list); sem = collections.Counter(); totk = collections.Counter()
    for p in P:
        pr = seq(p, V, clf); D = collections.Counter(); T = collections.defaultdict(collections.Counter); sin = collections.Counter()
        for (n, k, tx, cm), r in zip(p['q'], pr):
            r = k if k and '|' not in k else r; D[r] += 1; di = deac(tx); d = deac(cm + ' ' + tx); totk[r] += 1
            sin['jur'] += bool(re.search(r'\bstf\b|\bstj\b|\btst\b|supremo tribunal|superior tribunal|jurisprudenc|sumula|repercussao geral|recurso repetitivo|\btema \d|entendimento (dos|do) tribuna', d)); sin['lei'] += bool(re.search(r'(nos termos|de acordo com|conforme|segundo|com base|a luz) (d[aoe]s? |n[ao] |o |a |os |as )*(lei|codigo|constituicao|disposto|decreto|estatuto|cf|cpc|cpp|clt|legisl)|\blei (n|federal|complementar|estadual)|\bart(\.|igo)', d)); sin['caso'] += bool(re.search(r'\b(joao|maria|jose|pedro|ana|carlos|antonio|paulo|marcos|joana|mario|caio|ticio|mevio|empresa alfa|municipio (alfa|beta|x)|estado (alfa|beta|x)|sociedade (empresaria )?(alfa|beta|x)|lucas|julia|fernand[oa]|rafael|bruno|marcelo|roberto|gabriel)\b', d))
            if r in M:
                s = sorted(((nota(di, f, w) + (.3 * nota(deac(cm), f, w) if cm else 0), i) for i, (_, f, w) in enumerate(M[r]['t'])), reverse=True)
                if s[0][0] >= 1: T[r][s[0][1]] += 1; QA[(r, s[0][1])].append((s[0][0], p['id'], n, tx))
                else: sem[r] += 1; QA[(r, -1)].append((0, p['id'], n, tx))
        res.append(dict(id=p['id'], perfil=p['perfil'], banca=p['banca'], ano=p.get('ano'), orgao=p.get('orgao', ''), ce=p['ce'], n=len(p['q']), cab=p['cab'], d=dict(D), t={k: dict(v) for k, v in T.items()}, sin=dict(sin), parte=p.get('parte', ''), t0=p.get('t', '')[:90]))
    json.dump(dict(provas=res, assuntos={k: [x[0] for x in m['t']] for k, m in M.items()}), open(os.path.join(SAI, 'medidas.json'), 'w'), ensure_ascii=False)
    print('questões:', sum(r['n'] for r in res), 'em', len(res), 'cadernos'); print('sem assunto:', {k: f'{v}/{totk[k]}' for k, v in sem.most_common(40)})
    if os.environ.get('AMOSTRA'):
     with open(os.path.join(SAI, 'amostra.txt'), 'w') as fo: # trechos curtos, só para conferir o classificador
        random.seed(7)
        for (k, i), v in sorted(QA.items(), key=lambda x: (x[0][0], x[0][1])):
            fo.write(f"\n[{k}] {M[k]['t'][i][0] if i >= 0 else 'SEM ASSUNTO'} ({len(v)})\n")
            for s, pid, n, tx in random.sample(v, min(len(v), 6 if i < 0 else 3)): fo.write(f'  {s:.1f} {pid[:18]}#{n}: ' + re.sub(r'\s+', ' ', tx)[:(150 if i < 0 else 110)] + '\n')
PISTA = [(k, re.compile(r)) for k, r in [('x:direito do consumidor', r'consumidor|\bcdc\b|fornecedor|relacao de consumo|\bprocon\b|codigo de defesa do'), ('x:direito da crianca e do adolescente', r'\beca\b|estatuto da crianca|adolescente|socioeducativ|infancia e|conselho tutelar|acolhimento institucional|adotand'), ('x:direito eleitoral', r'eleitora|\btse\b|partido politico|coligac|candidatura|\bfefc\b|inelegib'),
 ('x:direito ambiental', r'ambienta|\bconama\b|\brima\b|unidades? de conservacao|reserva legal|plano diretor'), ('x:direito previdenciario', r'previdenciari|\binss\b|\brgps\b|\brpps\b|aposentador|salario.de.contribuicao'), ('dh', r'corte interamericana|convencao americana|comissao interamericana|direitos humanos|principios de yogyakarta|onu\b'), ('x:direito notarial e registral', r'registrador|tabeli|serventia|notari|registro de imoveis|matricula do imovel|emolumento'),
 ('emp', r'falencia|recuperacao judicial|sociedade (limitada|anonima)|titulos? de credito|duplicata|\bcheque|nota promissoria|debentur|acionist|estabelecimento empresarial|propriedade industrial'), ('trib', r'tribut|\bicms\b|\biss(qn)?\b|\bipva\b|\biptu\b|\bitcmd\b|\bitbi\b|credito fiscal|\bctn\b|execucao fiscal'), ('x:direito financeiro', r'lei orcamentaria|\bldo\b|\bloa\b|responsabilidade fiscal|restos a pagar|credito (suplementar|adicional)|precatorio'),
 ('pp', r'inquerito policial|prisao (preventiva|temporaria|em flagrante)|\bcpp\b|acao penal|tribunal do juri|denuncia|habeas corpus|acordo de nao persecucao|cadeia de custodia'), ('pc', r'\bcpc\b|peticao inicial|contestacao|agravo de instrumento|cumprimento de sentenca|tutela provisoria|coisa julgada|litiscons|embargos a execucao|apelacao civel'), ('trab', r'empregad|\bclt\b|jornada de trabalho|convencao coletiva'), ('ptrab', r'\btst\b|vara do trabalho|reclamacao trabalhista|recurso de revista'),
 ('x:direito economico', r'\bcade\b|concorrencia desleal|infracao da ordem economica|sistema financeiro nacional'), ('ml', r'rigidez cadaver|\blesao corporal|perito.legista|cadaver|necrops|traumatolog|tanatolog'), ('cri', r'criminolog|vitimolog|lombroso|escola (positiva|classica|de chicago)|cifra negra'), ('inf', r'\bwindows\b|\bexcel\b|\blinux\b|navegador|\bmalware|planilha|\bsoftware'), ('cont', r'balanco patrimonial|ativo circulante|patrimonio liquido|\bcpc \d|debit|depreciac'), ('port', r'\bcrase\b|oracao subordinad|pronome|concordancia|regencia|sintatic|semantic|texto cg|do texto|no texto')]]
def seq(p, V, clf):
    """matéria de cada questão, usando a vizinhança: as provas agrupam as questões por matéria (Viterbi)"""
    cl = list(clf.classes_); LP = np.log(clf.predict_proba(V.transform([deac(q[3] + ' ' + q[2])[:2500] for q in p['q']])) + 1e-6) if p['q'] else []
    if not len(LP): return []
    # palavras que só aparecem numa matéria pesam junto com o classificador
    for i, q in enumerate(p['q']):
        x = deac(q[3] + ' ' + q[2])
        for k, r in PISTA:
            if k in cl:
                m = len(r.findall(x))
                if m: LP[i, cl.index(k)] += min(3.6, 1.2 * m)
    for i, q in enumerate(p['q']):
        if q[1] and '|' in q[1]:
            for j, k in enumerate(cl):
                if k not in q[1].split('|'): LP[i, j] -= 30
    pen = 2.2; S = LP[0].copy(); B = []
    for x in LP[1:]:
        j = int(S.argmax()); m = S[j] - pen; b = np.where(S >= m, np.arange(len(cl)), j); S = np.maximum(S, m) + x; B.append(b)
    k = int(S.argmax()); o = [k]
    for b in reversed(B): k = int(b[k]); o.append(k)
    return [cl[i] for i in reversed(o)]
main()
