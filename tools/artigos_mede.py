"""Escolhe o artigo que cada questão cobra e grava só as contagens, por perfil de prova e banca.
Entrada: saida/artigos_prova.json.gz (medidas de cada artigo candidato, feitas por tools/artigos_prova.py na rotina do ramo "artigos") e tools/artigos_lidos.txt.
O artigo entra na conta da questão quando: a questão cita o artigo; ou uma alternativa repete o texto dele (com chance de 30% ou mais, porque leis diferentes têm trechos iguais); ou a escolha tem chance de acerto de 50% ou mais; ou a prova foi lida questão a questão.
Uso: python tools/artigos_mede.py artigos_prova.json.gz [pasta leis-texto]   grava tools/artigos_questoes.json"""
import gzip, json, re, os, sys, collections, warnings, numpy as np
warnings.filterwarnings('ignore')
from sklearn.ensemble import HistGradientBoostingClassifier as Arv
from sklearn.linear_model import LogisticRegression
from sklearn.preprocessing import StandardScaler
from sklearn.pipeline import make_pipeline
AQ = os.path.dirname(os.path.abspath(__file__)); J = json.load(gzip.open(sys.argv[1], 'rt', encoding='utf8')); P, Q = J['provas'], J['q']; LT = sys.argv[2] if len(sys.argv) > 2 else ''
# ---------- provas lidas ----------
LIDO = {}; ip = None
for l in open(os.path.join(AQ, 'artigos_lidos.txt'), encoding='utf8'):
    l = l.strip()
    if not l or l[0] == '#': continue
    if l[0] == '[': ip = max((i for i, p in enumerate(P) if l[1:-1] in p['id'] or l[1:-1] in p['orgao']), key=lambda i: P[i]['n']); continue
    for x in l.split(';'):
        if not x.strip(): continue
        n, r = x.strip().split(' ', 1); LIDO[ip, int(n)] = [(b[0].rstrip('?'), b[1].replace('?', '') if len(b) > 1 else '', '?' in a) for a in r.split(',') for b in [a.split(' ')]]
# ---------- medidas ----------
CA, CL = collections.Counter(), collections.Counter()
for q in Q:
    for c in q[4]: CA[tuple(c)] += 1; CL[q[2], c[0]] += 1
def medidas(q):
    C = q[6]
    if not C: return np.zeros((0, 1))
    ci = {tuple(x) for x in q[4]}; cl = {x[0] for x in q[4]}; F = np.array([c[3] for c in C], float); mx = F.max(0); seg = np.sort(F, 0)[-2] if len(C) > 1 else F[0] * 0; n = sum(CL[q[2], l] for l in {x[0] for x in C}) or 1
    ex = [[np.log1p(CA[c[0], c[1]] - ((c[0], c[1]) in ci)), (CL[q[2], c[0]] - (c[0] in cl)) / n, j, sum(x[0] == c[0] for x in C) / len(C), len(q[5])] for j, c in enumerate(C)]
    return np.hstack([F, np.where(F == mx, F - seg, F - mx)[:, [0, 1, 2, 3, 4, 5, 6, 7, 9, 10]], np.array(ex, float)])
FE = [medidas(q) for q in Q]; ROT = []
for i, q in enumerate(Q):
    r = LIDO.get((q[0], q[1])); y = None; w = 1; t = ''
    if r and r[0][0] == 'D': y, t = (set(), 'D') if not r[0][2] else (None, '')
    elif r:
        s = {(a, b) for a, b, _ in r if b}; c = any(not d for *_, d in r)
        if s: y, w, t = s, 1 if c else .5, 'L' if c else 'l'
    if q[4]: s = {tuple(x) for x in q[4]}; y, t = (y | s, t if t in ('L', 'l') else 'C') if y else (s, 'C')
    if y is not None and q[6]: ROT.append((i, y, w, t))
def treina(R):
    X, Y, W = zip(*((FE[i][j], (c[0], c[1]) in y, w) for i, y, w, _ in R for j, c in enumerate(Q[i][6]))); X, Y, W = np.array(X), np.array(Y, int), np.array(W)
    a = Arv(max_depth=4, learning_rate=.05, max_iter=160, l2_regularization=3, min_samples_leaf=25, random_state=1).fit(X, Y, sample_weight=W); b = make_pipeline(StandardScaler(), LogisticRegression(C=.3, max_iter=500)).fit(X, Y, logisticregression__sample_weight=W)
    return lambda X: .5 * a.predict_proba(X)[:, 1] + .5 * b.predict_proba(X)[:, 1]
literal = lambda f: f[0] >= .6 and f[4] >= .6 and f[7] >= 3.6 and f[6] > 0
# ---------- conferência: treina sem um oitavo das provas e mede nelas ----------
pr = sorted({Q[r[0]][0] for r in ROT}); np.random.RandomState(4).shuffle(pr); R = []
for k in range(8):
    fora = set(pr[k::8]); m = treina([r for r in ROT if Q[r[0]][0] not in fora])
    for i, y, w, t in ROT:
        if Q[i][0] in fora: p = m(FE[i]); j = int(p.argmax()); c = Q[i][6][j]; R.append((p[j], (c[0], c[1]) in y, c[0] in {a for a, _ in y}, t, literal(c[3])))
CONF = {}
for t, nome in (('L', 'provas lidas'), ('C', 'questões que citam o artigo')):
    z = [r for r in R if r[3] == t]; s = [r for r in z if r[0] >= .5]; CONF[t] = [len(s), round(np.mean([r[1] for r in s]), 3), round(np.mean([r[2] for r in s]), 3)]; print(f"{nome}: decide {len(s)} de {len(z)}; mesmo artigo {CONF[t][1]:.0%}, mesma lei {CONF[t][2]:.0%}, mesmo artigo ou trecho literal {np.mean([r[1] or r[4] for r in s]):.0%}")
# ---------- contagem ----------
EX = {}; NOME = re.compile(r'(?i)supremo tribunal federal|superior tribunal de justi[çc]a|conselho nacional de justi[çc]a|poder (?:judici[áa]rio|legislativo|executivo)|minist[ée]rio p[úu]blico|defensoria p[úu]blica|tribunais regionais federais|congresso nacional|distrito federal|presidente da rep[úu]blica|senado federal|fazenda p[úu]blica')
def titulo(x):
    """rubrica do artigo ou o título da parte da lei em que ele está"""
    t = x.get('r') or next((s for s in reversed(x['s']) if len(s) > 6 and not re.match(r'(?i)(disposi|parte|livro|t[íi]tulo|cap[íi]tulo|se[çc][ãa]o)', s)), '')
    t = re.sub(r'\s*\(.*?\)\s*$', '', re.sub(r'\s+', ' ', t)).strip(' .:'); t = t.lower() if t == t.upper() else t; t = re.sub(r'(?i)( e|,) (e )?d[aeo]s? ', r'\1 ', re.sub(r'(?i)^d[aeo]s? (?=\S)', '', t)); t = NOME.sub(lambda m: m[0].title().replace(' De ', ' de ').replace(' Da ', ' da ').replace(' Do ', ' do ').replace(' E ', ' e '), t); return t[:1].upper() + t[1:] if 3 < len(t) < 70 else ''
def existe(l, a):
    f = os.path.join(LT, l + '.json')
    if l not in EX: EX[l] = {x['n']: titulo(x) for x in json.load(open(f, encoding='utf8'))['a']} if LT and os.path.exists(f) else None
    return EX[l] is None or a in EX[l]
m = treina(ROT); VISTO = set(); CT = {}; N = collections.defaultdict(lambda: [0, 0])
for q, fe in zip(Q, FE):
    p = P[q[0]]; ps = m(fe) if len(fe) else []; r = LIDO.get((q[0], q[1]), []); ci = {tuple(x) for x in q[4]}; o = {}
    for j, c in enumerate(q[6]):
        a = (c[0], c[1])
        if ps[j] >= .5 or literal(c[3]) and ps[j] >= .3 or a in ci or ps[j] >= .15 and any((x, y) == a for x, y, _ in r): o[a] = c[2] if literal(c[3]) or ps[j] >= .5 else ''
    for a in ci: o.setdefault(a, '')
    for x, y, d in r:
        if y and not d and x not in ('X', 'D') and existe(x, y): o.setdefault((x, y), '')
    b = {'Cebraspe': 'C', 'FGV': 'F'}.get(p['banca'], ''); ok = p['n'] >= 20 and not p.get('parte')
    if not ok: continue
    # questão comum a vários cargos do mesmo concurso conta uma vez em cada perfil
    dg = (p['orgao'], p['ano'], p['perfil'], q[2], json.dumps([c[:2] + c[3][:8] for c in q[6][:6]])) if q[6] else None
    if dg:
        if dg in VISTO: continue
        VISTO.add(dg)
    o = {a: u for a, u in o.items() if existe(*a)} # fora: artigo já revogado
    N[p['perfil'], b][0] += 1; N[p['perfil'], b][1] += bool(o)
    for a, u in o.items():
        x = CT.setdefault(a, {'q': collections.Counter(), 'u': collections.Counter(), 't': collections.Counter()}); x['q'][p['perfil'] + '|' + b] += 1; x['t'][q[2] + '|' + str('' if q[3] is None else q[3])] += 1
        if u: x['u'][u] += 1
O = {'conf': CONF, 'n': {'|'.join(k): v for k, v in sorted(N.items())}, 'arts': [[*a, dict(x['q']), dict(x['t'].most_common(6)), [[u, n] for u, n in x['u'].most_common(6) if n > 1], (existe(*a) and EX[a[0]] or {}).get(a[1], '')] for a, x in sorted(CT.items())]}
json.dump(O, open(os.path.join(AQ, 'artigos_questoes.json'), 'w', encoding='utf8'), ensure_ascii=False, separators=(',', ':'))
print(len(CT), 'artigos;', sum(v[1] for v in N.values()), 'de', sum(v[0] for v in N.values()), 'questões com artigo identificado;', os.path.getsize(os.path.join(AQ, 'artigos_questoes.json')) // 1024, 'KB')
