"""Que artigo de lei cada questão cobra. Duas vias: (1) a questão cita o artigo; (2) o texto da questão repete o texto do artigo.
Grava só (prova, número da questão, matéria, tema, lei, artigo, via): nunca o texto. Mede o próprio acerto escondendo a citação das questões que citam.
Uso: python tools/artigos_prova.py tools/provas.json saida leis-texto"""
import sys, os
AQ = os.path.dirname(os.path.abspath(__file__)); src = open(os.path.join(AQ, 'provas.py'), encoding='utf8').read(); i = src.rstrip().rfind('\nmain()')
__file__ = os.path.join(AQ, 'provas.py'); exec(compile(src[:i], 'provas.py', 'exec'))
import scipy.sparse as sp
LT = sys.argv[3]; J = json.load(open(os.path.join(AQ, '..', 'catalogo', 'artigos.json'), encoding='utf8')); COD = J['cod']; random.seed(5)
LEI = {c: json.load(open(os.path.join(LT, c + '.json'), encoding='utf8'))['a'] for c in COD if os.path.exists(os.path.join(LT, c + '.json'))}; print('leis com texto:', len(LEI), 'de', len(COD))
# leis de cada matéria: as que aparecem nos temas dela
DE = collections.defaultdict(set); TEMA = {}
for t in J['temas']:
    k = J['chaves'][t['m']]; TEMA[k, t['n']] = {(COD[l], a.split(' ')[0]) for l, A in t['a'] for a in A}; DE[k] |= {COD[l] for l, A in t['a'] + [y for x in t.get('x', {}).values() for y in x]}
for k in ('pen', 'pp'): DE[k] |= DE['leg']
DE['adm'] |= {'LC73', 'L8112', 'CF'}; DE['x:legislacao institucional'] = {'LC73', 'L9469', 'LC35', 'CF'}
VZ = set('art arts artigo artigos lei leis codigo constituicao federal caput inciso paragrafo unico alinea termos disposto nesta neste desta deste presente que com por para dos das nos nas aos pelo pela pelos pelas uma uns umas seu sua seus suas ser sera serao foi sao quando sem sob sobre entre ate mais qualquer outro outra outros outras esta este isso como nao'.split())
def tok(s):
    w = [x[:7] for x in re.findall(r'[a-z]{3,}', deac(s)) if x not in VZ]; return w + [a + '_' + b for a, b in zip(w, w[1:])]
# ---------- citação expressa ----------
NOME = {'CF': r'constituicao( federal| da republica)?|crfb(/88)?|cf(/88)?', 'CC': r'codigo civil|cc(/2002)?', 'CPC': r'codigo de processo civil|n?cpc(/2015)?', 'CP': r'codigo penal|cp', 'CPP': r'codigo de processo penal|cpp', 'CTN': r'codigo tributario nacional|ctn', 'CLT': r'consolidacao das leis do trabalho|clt', 'CDC': r'codigo de defesa do consumidor|cdc', 'ECA': r'estatuto da crianca e do adolescente|eca', 'LINDB': r'lindb|lei de introducao as normas( do direito brasileiro)?', 'CTB': r'codigo de transito( brasileiro)?|ctb', 'LEP': r'lei de execucao penal|lep', 'LRF': r'lei de responsabilidade fiscal|lrf', 'CE': r'codigo eleitoral', 'EOAB': r'estatuto da (oab|advocacia)', 'ADCT': r'adct|ato das disposicoes constitucionais transitorias', 'CADH': r'convencao americana|pacto de sao jose', 'L14133': r'nova lei de licitacoes', 'L13709': r'lgpd|lei geral de protecao de dados', 'L11340': r'lei maria da penha', 'L8429': r'lei de improbidade'}
NUM = {'CC': 10406, 'CPC': 13105, 'CDC': 8078, 'ECA': 8069, 'CTN': 5172, 'CTB': 9503, 'LEP': 7210, 'CE': 4737, 'EOAB': 8906}
def rx(c):
    p = [NOME[c]] if c in NOME else []; m = re.match(r'(LC|DL|L|D|EC)(\d+)$', c); n, t = (m[2], m[1]) if m else (NUM.get(c), 'L')
    if c == 'LRF': n, t = 101, 'LC'
    if n: n = f'{int(n):,}'.replace(',', '.'); s = n.replace('.', r'\.?'); p.append({'L': r'lei( federal)?', 'LC': r'(lei complementar|lc)', 'DL': r'(decreto.lei|dl)', 'D': r'decreto', 'EC': r'(emenda constitucional|ec)'}[t] + r'( n\.?[ºo°]?)? ?' + s + r'(?![\d.]*\d)')
    return re.compile(r'\b(?:' + '|'.join(p) + r')\b') if p else None
RX = {c: rx(c) for c in LEI}; RX = {c: r for c, r in RX.items() if r}; ART = {c: {a['n'].lower(): a['n'] for a in A} for c, A in LEI.items()}
CIT = re.compile(r'\b(?:art\.?|artigo)\s*(\d{1,2}\.\d{3}|\d{1,4})\s*[ºo°]?\s*(-\s?[a-z]\b)?')
def cita(d):
    M_ = [(m.start(), c) for c, r in RX.items() for m in r.finditer(d)]
    if not M_: return set()
    o = set(); so = {c for _, c in M_}
    for m in CIT.finditer(d):
        n = m[1].replace('.', '') + (m[2] or '').replace(' ', ''); perto = sorted((p - m.end() if p > m.end() else 60 + m.start() - p, c) for p, c in M_ if -140 < p - m.end() < 120); c = perto[0][1] if perto else next(iter(so)) if len(so) == 1 else None
        if c and n in ART[c]: o.add((c, ART[c][n]))
    return o
# ---------- texto do artigo ----------
UN, TXT = [], []
for c, A in LEI.items():
    for a in A:
        cap = a['u'][0][1] if a['u'][0][0] == '' else ''
        for r, tx in a['u']:
            UN.append((c, a['n'], r)); TXT.append(tok(tx + (' ' + cap[:160] if r and len(tx) < 90 else '')))
df = collections.Counter(w for t in TXT for w in set(t)); VO = {w: i for i, w in enumerate(df)}; IDF = np.array([np.log(1 + len(TXT) / df[w]) for w in VO])
def mat(L):
    R_, C_, D_ = [], [], []
    for i, t in enumerate(L):
        for w in set(t):
            j = VO.get(w)
            if j is not None: R_.append(i); C_.append(j); D_.append(IDF[j])
    X = sp.csr_matrix((D_, (R_, C_)), shape=(len(L), len(VO))); n = np.sqrt(np.asarray(X.multiply(X).sum(1)).ravel()) + 1e-9; return sp.diags(1 / n) @ X, n
U, UNn = mat(TXT); ULEI = np.array([u[0] for u in UN]); ARTI = {}; UART = np.array([ARTI.setdefault(u[:2], len(ARTI)) for u in UN]); AL = list(ARTI); print('trechos de lei:', len(UN), 'artigos:', len(AL))
CORTE = re.compile(r'(?<=[.;:?!])\s+|\s(?:\(?[A-Ea-e]\)|[A-E])\s+(?=[A-ZÀ-Úa-z“"])')
def pedacos(tx, cm):
    P_ = [x.strip() for x in CORTE.split(re.sub(r'\s+', ' ', tx)) if x and len(x.strip()) > 24]; o = []
    for x in P_: o.append(x) if len(x) < 420 else o.extend(x[i:i + 380] for i in range(0, len(x), 300))
    return (o + ([cm[-380:]] if cm else []))[:22] or [tx[:380]]
SUB = {}
# o artigo inteiro e os títulos da parte da lei em que ele está ("Dos Embargos de Declaração"), com a rubrica
ATX = [set() for _ in AL]
for u, a in zip(TXT, UART): ATX[a].update(u)
TIT = {(c, a['n']): tok(' '.join([a.get('r', ''), *a['s'][-2:]])) for c, A in LEI.items() for a in A}
G_, _ = mat(ATX); H_, _ = mat([TIT[a] for a in AL]); ALEI = np.array([a[0] for a in AL]); PU = np.array([sum(IDF[VO[w]] for w in set(t)) + 1e-9 for t in TXT])
def acha(qs, K=12):
    """qs: [(matéria, texto, comando)] -> candidatos de cada questão: [(artigo, trecho, medidas)], entre as leis da matéria"""
    out = [[] for _ in qs]; G = collections.defaultdict(list)
    for i, q in enumerate(qs): G[q[0]].append(i)
    for k, I in G.items():
        if k not in SUB:
            ix = np.flatnonzero(np.isin(ULEI, list(DE[k]))); ix = ix[np.argsort(UART[ix], kind='stable')]; au = UART[ix]; ini = np.flatnonzero(np.r_[True, au[1:] != au[:-1]]) if len(ix) else ix
            SUB[k] = (ix, U[ix].T.tocsr() if len(ix) else None, ini, np.r_[ini[1:], len(ix)], G_[au[ini]].T.tocsr() if len(ix) else None, H_[au[ini]].T.tocsr() if len(ix) else None)
        ix, UT, ini, fim_, GT, HT = SUB[k]
        if not len(ix): continue
        for b in range(0, len(I), 60):
            bl = I[b:b + 60]; S, dono = [], []
            for i in bl:
                for s in pedacos(qs[i][1], qs[i][2]): S.append(tok(s)); dono.append(i)
            X, n = mat(S); R_ = (X @ UT).toarray(); dono = np.array(dono); SG = np.maximum.reduceat(R_, ini, axis=1); PS = np.array([sum(IDF[VO[w]] for w in set(t) if w in VO) + 1e-9 for t in S])
            XQ, _ = mat([tok(qs[i][1] + ' ' + qs[i][2]) for i in bl]); RG = (XQ @ GT).toarray(); RH = (XQ @ HT).toarray()
            for z, i in enumerate(bl):
                w = np.flatnonzero(dono == i); r = R_[w]; seg = SG[w]; best = seg.max(0); o3 = np.sort(seg, axis=0)[-3:].sum(0) - best; pre = best + .35 * o3 + .6 * RG[z] + .3 * RH[z]; win = np.bincount(seg.argmax(1), minlength=len(ini))
                for a in np.argsort(-pre)[:K]:
                    f = r[:, ini[a]:fim_[a]]; pi, l = np.unravel_index(f.argmax(), f.shape); u = ix[ini[a] + l]; t = set(S[w[pi]]); com = sum(IDF[VO[x]] for x in t & set(TXT[u]) if x in VO)
                    out[i].append((AL[UART[u]], UN[u][2], [round(float(v), 3) for v in (best[a], o3[a], RG[z][a], RH[z][a], com / PU[u], com / PS[w[pi]], win[a] / len(w), np.log1p(com), np.log1p(fim_[a] - ini[a]))]))
    return out
def principal():
    lista = json.load(open(LISTA, encoding='utf8')); P = []
    from multiprocessing import get_context
    if os.environ.get('SO_TEXTOS'):
        for f in glob.glob(os.path.join(CACHE, '*.no')): os.remove(f)
        T0 = time.time(); n = 0
        with get_context('fork').Pool(8) as po:
            for x in po.imap_unordered(texto, [p['u'] for p in lista], chunksize=1):
                n += 1
                if n % 50 == 0: print(n, 'cadernos', round(time.time() - T0), 's', flush=True)
        print('sem arquivo:', len(glob.glob(os.path.join(CACHE, '*.no')))); return
    rel = lambda x, T=[time.time()]: (print(f'[{time.time() - T[0]:.0f} s] {x}', flush=True), T.__setitem__(0, time.time()))
    for p in lista:
        t = texto(p['u'])
        if len(t) < 3000: continue
        qs, ce = le(t); pf = p.get('perfil') or perfil(p.get('t', ''), t, p['orgao'])
        if pf == 'outro' and p.get('parte') != 'g': continue
        P.append(dict(p, perfil=pf, parte='' if p.get('perfil') else p.get('parte', ''), ce=ce, q=qs))
    rel('cadernos lidos'); X, Y = editais(); ne = len(X)
    for p in P:
        for n, k, tx, cm in p['q']:
            if k and '|' not in k and k in M or k in ('x:legislacao institucional', 'x:direito notarial e registral', 'x:direitos difusos', 'x:auditoria', 'x:economia', 'x:direito economico', 'eti'): X.append(deac(cm + ' ' + tx)[:2500]); Y.append(k)
    c = collections.Counter(Y); ok = [i for i, y in enumerate(Y) if c[y] >= 25]; V = TfidfVectorizer(ngram_range=(1, 2), min_df=3, max_df=.25, sublinear_tf=True, max_features=160000); W = np.array([.35 if i < ne else 1. for i in ok])
    clf = LogisticRegression(C=12, max_iter=90).fit(V.fit_transform([X[i] for i in ok]), [Y[i] for i in ok], sample_weight=W); print('cadernos:', len(P), 'questões:', sum(len(p['q']) for p in P)); Q = []; rel('classificador pronto')
    for ip, p in enumerate(P):
        for (n, k, tx, cm), r in zip(p['q'], seq(p, V, clf)):
            r = k if k and '|' not in k else r; r = str(r); te = None; no = []
            if r in M:
                di, dc = deac(tx), deac(cm); no = [nota(di, f, w) + (.3 * nota(dc, f, w) if cm else 0) for _, f, w in M[r]['t']]; s = max((v, -i) for i, v in enumerate(no))
                if s[0] >= 1: te = -s[1]
            d_ = deac(cm + ' ' + tx); Q.append((ip, n, r, te, tx, cm, cita(d_), no, {c for c, x in RX.items() if x.search(d_)}))
    rel('matéria, tema e citação'); D_ = [q for q in Q if q[2] in DE]; print('questões de matéria com lei:', len(D_), '; citam artigo:', sum(bool(q[6]) for q in D_)); A_ = acha([(q[2], q[4], q[5]) for q in D_]); rel('comparação com o texto das leis')
    nm = {k: [x[0] for x in m['t']] for k, m in M.items()}; TEM = {}
    for (k, b), v in TEMA.items():
        for i, n in enumerate(nm.get(k, [])):
            if n == b or n.startswith(b): TEM[k, i] = v
    DEL = collections.defaultdict(list) # temas em que cada artigo aparece
    for (k, i), v in TEM.items():
        for a in v: DEL[k, a].append(i)
    # medidas de cada candidato, só números: quem escolhe o artigo é tools/artigos_mede.py
    O = []
    for (ip, n, k, te, _, _, ci, no, ls), C in zip(D_, A_):
        mx = max(no or [0]) or 1; L_ = []
        for a, u, f in C:
            t = [no[i] for i in DEL.get((k, a), ()) if i < len(no)]; L_.append([*a, u, f + [round(max(t or [0]) / mx, 2), round(max(t or [0]), 1), int(bool(t)), 1 if a[0] in ls else -1 if ls else 0, int(te is not None and a in TEM.get((k, te), ()))]])
        O.append([ip, n, k, te, sorted(map(list, ci)), sorted(ls), L_])
    import gzip
    json.dump({'provas': [dict(id=p['id'], perfil=p['perfil'], banca=p['banca'], ano=p.get('ano'), orgao=p.get('orgao', ''), parte=p.get('parte', ''), n=len(p['q']), ce=p['ce']) for p in P], 'q': O}, gzip.open(os.path.join(SAI, 'artigos_prova.json.gz'), 'wt', encoding='utf8'), ensure_ascii=False, separators=(',', ':'))
    print('no tema:', sum(1 for q in O if q[3] is not None and q[6] and q[6][0][3][-1]), 'de', len(O))
principal()
