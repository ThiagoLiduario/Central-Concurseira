"""catalogo/artigos.json: quantas questões caíram de cada tema, por carreira e banca (tools/medidas.json), com os artigos de lei que tratam do tema
(tools/artigos_temas.txt). A contagem é do tema; os artigos são os que regem o tema. Uso: python3 tools/artigos.py"""
import json, os, re, collections
AQ = os.path.dirname(os.path.abspath(__file__)); med = json.load(open(os.path.join(AQ, 'medidas.json'), encoding='utf8'))
CAR = [('agu', 'AGU (Advogado da União, PFN, Procurador Federal e do Bacen)', ['agu']), ('pro', 'Procurador do estado e do município', ['proc_est', 'proc_mun']), ('juiz', 'Juiz de Direito', ['juiz_est']), ('jfed', 'Juiz Federal', ['juiz_fed']), ('enam', 'ENAM', ['enam']), ('prom', 'Promotor de Justiça', ['promotor']), ('defe', 'Defensor Público', ['defensor']), ('dele', 'Delegado de Polícia', ['delegado']),
 ('cart', 'Cartório e ENAC', ['cartorio', 'enac']), ('aj', 'Analista judiciário (Direito) e oficial de justiça', ['trib_aj', 'trib_ofj']), ('mpa', 'Analista de MP e defensoria', ['mp_anal']), ('fis', 'Auditor fiscal', ['fiscal']), ('ctl', 'Controle externo e interno', ['controle', 'proc_contas']), ('tec', 'Técnico judiciário e de MP', ['trib_tec', 'mp_tec']), ('inv', 'Escrivão, investigador e agente', ['investigador'])]
BASE = 'https://www.planalto.gov.br/ccivil_03/'
L = {'CF': ('CF', 'constituicao/constituicao.htm'), 'ADCT': ('ADCT', 'constituicao/constituicao.htm#adct'), 'CC': ('CC', 'leis/2002/l10406compilada.htm'), 'CPC': ('CPC', '_ato2015-2018/2015/lei/l13105.htm'), 'CP': ('CP', 'decreto-lei/del2848compilado.htm'), 'CPP': ('CPP', 'decreto-lei/del3689compilado.htm'), 'CTN': ('CTN', 'leis/l5172compilado.htm'), 'CLT': ('CLT', 'decreto-lei/del5452compilado.htm'), 'CDC': ('CDC', 'leis/l8078compilado.htm'), 'ECA': ('ECA', 'leis/l8069.htm'), 'LINDB': ('LINDB', 'decreto-lei/del4657.htm'), 'CTB': ('CTB', 'leis/l9503compilado.htm'), 'LEP': ('LEP', 'leis/l7210.htm'), 'LRF': ('LRF', 'leis/lcp/lcp101.htm'), 'CE': ('Código Eleitoral', 'leis/l4737compilado.htm'), 'EOAB': ('Estatuto da OAB', 'leis/l8906.htm'),
 'CED': ('Código de Ética da OAB', 'https://www.oab.org.br/leisnormas/legislacao/resolucoes/02-2015'), 'CADH': ('Convenção Americana de Direitos Humanos', 'decreto/d0678.htm'), 'DUDH': ('Declaração Universal dos Direitos Humanos', 'https://www.unicef.org/brazil/declaracao-universal-dos-direitos-humanos'), 'EC103': ('EC 103/2019', 'constituicao/emendas/emc/emc103.htm'),
 'LC35': ('LOMAN', 'leis/lcp/lcp35.htm'), 'LC64': ('LC 64/1990', 'leis/lcp/lcp64.htm'), 'LC73': ('LC 73/1993', 'leis/lcp/lcp73.htm'), 'LC87': ('LC 87/1996', 'leis/lcp/lcp87.htm'), 'LC109': ('LC 109/2001', 'leis/lcp/lcp109.htm'), 'LC116': ('LC 116/2003', 'leis/lcp/lcp116.htm'), 'LC140': ('LC 140/2011', 'leis/lcp/lcp140.htm'), 'LC150': ('LC 150/2015', 'leis/lcp/lcp150.htm'), 'LC214': ('LC 214/2025', 'leis/lcp/lcp214.htm'),
 'LC75': ('LC 75/1993', 'leis/lcp/lcp75.htm'), 'LC80': ('LC 80/1994', 'leis/lcp/lcp80.htm'), 'LC123': ('LC 123/2006', 'leis/lcp/lcp123.htm'), 'DL201': ('DL 201/1967', 'decreto-lei/del0201.htm'), 'DL9760': ('DL 9.760/1946', 'decreto-lei/del9760.htm'), 'DL200': ('DL 200/1967', 'decreto-lei/del0200.htm'), 'DL3365': ('DL 3.365/1941', 'decreto-lei/del3365.htm'), 'DL3688': ('Lei das Contravenções', 'decreto-lei/del3688.htm'), 'D40': ('Convenção contra a Tortura', 'decreto/1990-1994/d0040.htm'), 'D592': ('Pacto de Direitos Civis e Políticos', 'decreto/1990-1994/d0592.htm'), 'D1973': ('Convenção de Belém do Pará', 'decreto/1996/d1973.htm'), 'D4377': ('CEDAW', 'decreto/2002/d4377.htm'), 'D4388': ('Estatuto de Roma', 'decreto/2002/d4388.htm'), 'D6949': ('Convenção sobre os Direitos das Pessoas com Deficiência', '_ato2007-2010/2009/decreto/d6949.htm'), 'D7030': ('Convenção de Viena sobre Tratados', '_ato2007-2010/2009/decreto/d7030.htm'), 'D10932': ('Convenção Interamericana contra o Racismo', '_ato2019-2022/2022/decreto/d10932.htm'), 'D20910': ('Decreto 20.910/1932', 'decreto/antigos/d20910.htm'), 'D56435': ('Convenção sobre Relações Diplomáticas', 'decreto/antigos/d56435.htm'), 'D57663': ('Lei Uniforme de Genebra', 'decreto/antigos/d57663.htm'), 'D61078': ('Convenção sobre Relações Consulares', 'decreto/d61078.htm'), 'D65810': ('Convenção contra a Discriminação Racial', 'decreto/1950-1969/d65810.html'), 'D70235': ('Decreto 70.235/1972', 'decreto/d70235cons.htm')}
ANO = {15040: 2024, 8443: 1992, 8625: 1993, 9430: 1996, 1079: 1950, 5478: 1968, 8009: 1990, 8080: 1990, 8245: 1991, 8437: 1992, 9028: 1995, 9307: 1996, 9394: 1996, 9610: 1998, 10522: 2002, 11417: 2006, 12529: 2011, 13848: 2019, 13874: 2019, 4132: 1962, 4320: 1964, 4717: 1965, 4886: 1965, 4947: 1966, 5474: 1968, 5709: 1971, 6015: 1973, 6019: 1974, 6404: 1976, 6766: 1979, 6830: 1980, 6938: 1981, 7347: 1985, 7357: 1985, 7433: 1985, 7492: 1986, 7716: 1989, 7783: 1989, 7960: 1989, 8036: 1990, 8072: 1990, 8112: 1990, 8137: 1990, 8212: 1991, 8213: 1991, 8397: 1992, 8429: 1992, 8560: 1992, 8742: 1993, 8935: 1994, 8987: 1995, 9096: 1995, 9099: 1995, 9279: 1996, 9296: 1996, 9433: 1997, 9455: 1997, 9469: 1997, 9474: 1997, 9492: 1997, 9494: 1997, 9504: 1997, 9507: 1997, 9514: 1997, 9605: 1998, 9613: 1998, 9637: 1998, 9649: 1998, 9717: 1998, 9784: 1999, 9790: 1999, 9807: 1999, 9868: 1999, 9873: 1999, 9882: 1999, 9985: 2000,
 10169: 2000, 10257: 2001, 10259: 2001, 10741: 2003, 10826: 2003, 11079: 2004, 11101: 2005, 11107: 2005, 11340: 2006, 11343: 2006, 11445: 2007, 12016: 2009, 12037: 2009, 12153: 2009, 12288: 2010, 12305: 2010, 12527: 2011, 12528: 2011, 12594: 2012, 12618: 2012, 12651: 2012, 12830: 2013, 12846: 2013, 12850: 2013, 12965: 2014, 12986: 2014, 13019: 2014, 13140: 2015, 13146: 2015, 13260: 2016, 13300: 2016, 13303: 2016, 13431: 2017, 13445: 2017, 13709: 2018, 13869: 2019, 13966: 2019, 14133: 2021, 14344: 2022, 14382: 2022, 15190: 2025}
APE = {15040: 'contrato de seguro', 8443: 'Lei Orgânica do TCU', 8625: 'Lei Orgânica do MP', 9430: 'tributos federais', 1079: 'crimes de responsabilidade', 5478: 'alimentos', 8009: 'bem de família', 8080: 'SUS', 8245: 'locações', 8437: 'cautelares contra o poder público', 9028: 'AGU', 9307: 'arbitragem', 9394: 'LDB', 9610: 'direitos autorais', 10522: 'Cadin e PGFN', 11417: 'súmula vinculante', 12529: 'defesa da concorrência', 13848: 'agências reguladoras', 13874: 'liberdade econômica', 8112: 'servidores federais', 9784: 'processo administrativo', 14133: 'licitações', 8429: 'improbidade', 12527: 'acesso à informação', 13709: 'LGPD', 12846: 'anticorrupção', 13303: 'estatais', 8987: 'concessões', 11079: 'PPP', 13019: 'parcerias', 6830: 'execução fiscal', 12016: 'mandado de segurança', 7347: 'ação civil pública', 4717: 'ação popular', 9099: 'juizados', 10259: 'juizados federais', 12153: 'juizados da Fazenda', 9868: 'ADI e ADC', 9882: 'ADPF', 13300: 'mandado de injunção', 9507: 'habeas data', 6015: 'registros públicos', 6404: 'sociedades por ações', 11101: 'falência e recuperação', 9279: 'propriedade industrial', 4320: 'orçamento', 8213: 'benefícios', 8212: 'custeio', 8742: 'LOAS', 11343: 'drogas', 8072: 'hediondos', 10826: 'armas', 11340: 'Maria da Penha', 12850: 'organizações criminosas', 13869: 'abuso de autoridade', 9455: 'tortura', 9296: 'interceptação', 9613: 'lavagem', 9605: 'crimes ambientais', 7716: 'racismo', 8137: 'crimes tributários', 7492: 'sistema financeiro', 7960: 'prisão temporária', 10741: 'pessoa idosa', 13146: 'pessoa com deficiência', 12651: 'Código Florestal', 6938: 'política ambiental', 9985: 'unidades de conservação', 9433: 'recursos hídricos', 12305: 'resíduos', 11445: 'saneamento', 10257: 'Estatuto da Cidade', 6766: 'loteamento', 15190: 'licenciamento ambiental', 9504: 'eleições', 9096: 'partidos', 13445: 'migração', 9474: 'refúgio', 8935: 'cartórios', 9492: 'protesto', 9514: 'alienação fiduciária', 7783: 'greve', 8036: 'FGTS', 6019: 'temporário e terceirização', 9469: 'União em juízo', 9494: 'Fazenda em juízo', 11107: 'consórcios', 12594: 'SINASE', 13431: 'escuta protegida', 13260: 'terrorismo', 12037: 'identificação criminal', 12830: 'investigação', 9807: 'proteção a testemunhas'}
CONS = {9649: 'leis/l9649cons.htm', 8036: 'leis/l8036consol.htm', 8112: 'leis/l8112cons.htm', 8213: 'leis/l8213cons.htm', 8212: 'leis/l8212cons.htm', 8987: 'leis/l8987cons.htm', 9504: 'leis/l9504.htm', 6404: 'leis/l6404consol.htm', 6015: 'leis/l6015compilada.htm', 10257: 'leis/leis_2001/l10257.htm', 10259: 'leis/leis_2001/l10259.htm', 10741: 'leis/2003/l10.741.htm', 10826: 'leis/2003/l10.826.htm'}
LX = dict(re.findall(r"'(\d+)':'([^']+)'", re.search(r'const LEIS=\{.*?\}', open(os.path.join(AQ, '..', 'index.html'), encoding='utf8').read(), re.S)[0])) # endereços que o app já usa
def lei(c):
    if c in L: s, u = L[c]; return [s, '', u if u.startswith('http') else BASE + u]
    n = int(c[1:]); a = ANO[n]; p = f'{n:,}'.replace(',', '.')
    q = '_ato2004-2006' if 2004 <= a <= 2006 else '_ato2007-2010' if a <= 2010 else '_ato2011-2014' if a <= 2014 else '_ato2015-2018' if a <= 2018 else '_ato2019-2022' if a <= 2022 else '_ato2023-2026'
    u = LX.get(str(n)) or CONS.get(n) or (f'{q}/{a}/lei/l{n}.htm' if a >= 2004 else f'leis/2002/l{n}.htm' if a == 2002 else f'leis/l{n}.htm')
    return [f'Lei {p}/{a}', APE.get(n, ''), BASE + u]
inv = {p: c for c, _, ps in CAR for p in ps}
N = collections.defaultdict(collections.Counter); AN = collections.defaultdict(list); Q = collections.defaultdict(collections.Counter); PC = collections.defaultdict(set)
JUNTA = {'pen': 32, 'pp': 22} # a partir daqui são as leis penais especiais, contadas uma vez só
def poe(k, i):
    if k == 'pen' and i >= 32: return ('leg', i - 32)
    if k == 'pp' and i == 20: return ('leg', 22)
    if k == 'pp' and i >= 22: return ('leg', i - 22)
    return (k, i)
for p in med['provas']:
    c = inv.get(p['perfil'])
    if not c or p['n'] < 20 or p.get('parte') or not p['d']: continue
    for b in ('', {'Cebraspe': 'C', 'FGV': 'F'}.get(p['banca'])):
        if b is None: continue
        N[c][b] += p['n']; PC[c + b].add((p['orgao'], p['ano']))
        for k, t in p['t'].items():
            for i, v in t.items(): Q[poe(k, int(i))][c + b] += v
    if p['ano']: AN[c].append(p['ano'])
usa, mats, cod = [], [], {}
def refs(s):
    o = []
    for g in s.split('; '):
        c, _, r = g.strip().partition(' ')
        if c not in cod: cod[c] = len(usa); usa.append(lei(c))
        o.append([cod[c], [x.strip() for x in r.split(',')] if r else []])
    return o
k = None; T = collections.OrderedDict(); X = {}
for l in open(os.path.join(AQ, 'artigos_temas.txt'), encoding='utf8'):
    l = l.strip()
    if not l or l[0] == '#': continue
    m = re.match(r'\[(.+?)\] (.+)', l)
    if m: k = m[1]; mats.append([k, m[2]]); continue
    i, r = l.split('|')
    if '+' in i: X.setdefault((k, int(i.split('+')[0])), {})[i.split('+')[1]] = refs(r)
    else: T[k, int(i)] = refs(r)
nm = [m[0] for m in mats]; out = []; IX = {}
for k in nm:
    for i, n in enumerate(med['assuntos'][k]):
        q = Q.get((k, i))
        if (k, i) in (('pen', 54),) or poe(k, i) != (k, i) or not q: continue
        t = {'m': nm.index(k), 'n': re.sub(r'\s*\((?:Lei|arts?\.|CTB|LEP)[^)]*\)$', '', n) if (k, i) in T else n, 'q': dict(q), 'a': T.get((k, i), [])}
        if (k, i) in X: t['x'] = X[k, i]
        IX[k, i] = len(out); out.append(t)
# ---------- artigo por artigo (tools/artigos_questoes.json, feito por tools/artigos_mede.py) ----------
AQT = json.load(open(os.path.join(AQ, 'artigos_questoes.json'), encoding='utf8')); arts = []; fora = collections.Counter(); IDN = collections.defaultdict(lambda: [0, 0])
for pb, (n, i) in AQT['n'].items():
    per, b = pb.split('|'); c = inv.get(per)
    if c:
        for x in {c, c + b}: IDN[x][0] += n; IDN[x][1] += i
DO = collections.defaultdict(set) # temas da lista feita à mão em que cada artigo está
for ti, t in enumerate(out):
    for l, A in t['a'] + [y for x in t.get('x', {}).values() for y in x]:
        for y in A: DO[l, y.split(' ')[0]].add(ti)
PENAL = ('CF', 'CP', 'CPP', 'CPC', 'LEP', 'CC', 'ADCT')
for c_, a, q, te, us, d in AQT['arts']:
    if c_ not in cod:
        fora[c_] += sum(q.values()); continue
    l = cod[c_]; qq = collections.Counter()
    for pb, n in q.items():
        per, b = pb.split('|'); c = inv.get(per)
        if c: qq[c + b] += n # sem banca = nem Cebraspe nem FGV; o app soma
    if not qq: continue
    sc = collections.Counter(); km = collections.Counter()
    for ki, n in te.items():
        k, i = ki.split('|'); k2 = 'leg' if k in ('pen', 'pp') and c_ not in PENAL else k; km[k2] += n
        if i:
            x = IX.get(poe(k, int(i)))
            if x is not None: sc[x] += n
    feito = DO.get((l, a), set()); tot = sum(km.values()); sc = {x: n * (1 if x in feito else .4) for x, n in sc.items() if x in feito or n > 1}
    T_ = [x for x, _ in sorted(sc.items(), key=lambda z: -z[1])[:2]] or sorted(feito)[:1]
    M_ = sorted({out[x]['m'] for x in T_} | {nm.index(k) for k, n in km.items() if k in nm and n >= .3 * tot})
    arts.append([l, a, dict(qq), T_, d, [u for u, n in us][:4], M_])
arts.sort(key=lambda x: (x[0], int(re.match(r'\d+', x[1])[0]), x[1])); print('artigos:', len(arts), '; de leis fora do mapa:', fora.most_common(8))
J = {'v': 2, 'arts': arts, 'id': {k: v for k, v in IDN.items()}, 'leis': usa, 'cod': list(cod), 'mats': [m[1] for m in mats], 'chaves': nm, 'car': [[c, n, {b: [len(PC[c + b]), v] for b, v in N[c].items()}, min(AN[c]), max(AN[c])] for c, n, _ in CAR if N[c]], 'temas': out}
f = os.path.join(AQ, '..', 'catalogo', 'artigos.json'); json.dump(J, open(f, 'w', encoding='utf8'), ensure_ascii=False, separators=(',', ':'))
print(len(out), 'temas,', sum(len(a[1]) or 1 for t in out for a in t['a']), 'artigos,', os.path.getsize(f) // 1024, 'KB')
for c in J['car']: print(c[0], c[2], c[3], c[4])

# ---------- página pública ----------
import html as H
RZ = os.path.join(AQ, '..'); mod = open(os.path.join(RZ, 'cronograma-de-estudos', 'index.html'), encoding='utf8').read(); topo = re.search(r'<header class="w topo">.*?</header>', mod, re.S)[0]; pe = re.search(r'<footer class="w pe">.*?</footer>', mod, re.S)[0]
sa = lambda q, c, b='': q.get(c + b, 0) if b else q.get(c, 0) + q.get(c + 'C', 0) + q.get(c + 'F', 0)
def ordem(c):
    """artigos da carreira, do que mais caiu para o que menos caiu; AGU: metade do peso para as provas dela, metade para procuradorias do Cebraspe"""
    f = [('agu', ''), ('pro', 'C')] if c == 'agu' else [(c, '')]; T_ = [sum(sa(x[2], *z) for x in arts) or 1 for z in f]
    return sorted(((sum(sa(x[2], *z) / t for z, t in zip(f, T_)), [sa(x[2], *z) for z in f], x) for x in arts), key=lambda x: (-x[0], x[2][0]))
nart = lambda x: usa[x[0]][0] + ', art. ' + x[1] + ('º' if re.fullmatch(r'\d', x[1]) else ''); pl = lambda n, a, b: f'{n} {a if n == 1 else b}'
assu = lambda x: '; '.join(list(dict.fromkeys([z for z in [x[4]] if z] + [out[t]['n'] for t in x[3]]))[:2])
def item(r):
    _, q, x = r; n = (pl(q[0], 'questão', 'questões') + ' na AGU' + (f' e {q[1]} em procuradorias' if q[1] else '') if q[0] else f'{q[1]} em procuradorias') if len(q) > 1 else pl(q[0], 'questão', 'questões')
    return f'<li><b>{H.escape(nart(x))}</b>: {n}.' + (f' {H.escape(assu(x))}.' if assu(x) else '') + '</li>'
R = ordem('agu')[:20]; tot = sum(v[''] for v in N.values()); ncon = len(set().union(*[PC[c] for c in N])); mil = lambda n: f'{round(n, -2):,}'.replace(',', '.')
GRU = [('dele', 'delegado'), ('juiz', 'juiz de Direito'), ('prom', 'promotor de Justiça'), ('defe', 'defensor público'), ('pro', 'procurador do estado e do município'), ('aj', 'analista judiciário e oficial de justiça'), ('tec', 'técnico judiciário e de MP'), ('fis', 'auditor fiscal'), ('ctl', 'tribunais de contas e controle'), ('cart', 'cartório e ENAC')]
def lista10(c): return '; '.join(f'{nart(x)} ({q[0]})' for _, q, x in ordem(c)[:10])
idt = lambda c, b='': round(100 * IDN[c + b][1] / IDN[c + b][0])
T1 = 'Artigos mais cobrados em concursos: AGU, delegado, juiz, promotor e tribunais'; D1 = 'Quais artigos da CF, dos códigos e das leis mais caem na AGU e em outras 14 carreiras, com o número de questões. Filtre por matéria, tema e banca e baixe em PDF, grátis.'
FQ = [('Quais artigos mais caem na AGU?', 'Somando, com o mesmo peso, as três provas de 2022 e as provas de procuradoria do Cebraspe, os que mais apareceram foram: ' + '; '.join(nart(x) for _, _, x in R[:10]) + '.'),
 *[(f'Quais artigos mais caem para {n}?', f'Em número de questões: {lista10(c)}.') for c, n in GRU[:4]],
 ('Como a contagem é feita?', f'A Central leu {ncon} concursos, com cerca de {mil(tot)} questões. O artigo entra na conta quando a questão o cita, quando uma alternativa repete o texto dele ou quando a semelhança com a lei em vigor é alta. Nas provas da AGU, deu para identificar o artigo em {idt("agu")}% das questões; nas demais carreiras, em cerca de um terço. O resto cobra doutrina, jurisprudência ou caso prático. Por isso, cada número é um mínimo.'),
 ('A contagem pode errar?', f'Pode, em questões isoladas. Em provas conferidas questão a questão, a lei estava certa em {AQT["conf"]["L"][2]:.0%} dos casos e o artigo em {AQT["conf"]["L"][1]:.0%}. Boa parte da diferença é de artigo vizinho, citado em outra alternativa. Artigo já revogado fica fora da lista.'),
 ('A redação dos artigos está atualizada?', 'Cada artigo abre no site do Planalto, que traz o texto em vigor. A lista mostra só os números, para você sempre estudar pela redação atual.'), ('É grátis?', 'É. A consulta e o PDF não pedem cadastro.')]
ld = json.dumps({'@context': 'https://schema.org', '@type': 'FAQPage', 'mainEntity': [{'@type': 'Question', 'name': q, 'acceptedAnswer': {'@type': 'Answer', 'text': a}} for q, a in FQ]}, ensure_ascii=False)
U = 'https://centralconcurseira.com.br/artigos-mais-cobrados/'
pg = f"""<!DOCTYPE html>
<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>{T1}</title><meta name="description" content="{D1}"><link rel="canonical" href="{U}"><meta name="theme-color" content="#101b3b">
<link rel="icon" href="/icons/logo.svg" type="image/svg+xml"><link rel="stylesheet" href="/marca/site.css"><link rel="stylesheet" href="/marca/edital.css">
<meta property="og:type" content="article"><meta property="og:title" content="{T1}"><meta property="og:description" content="{D1}"><meta property="og:url" content="{U}"><meta property="og:image" content="https://centralconcurseira.com.br/marca/capa.png"><script type="application/ld+json">{ld}</script></head><body>
{topo}
<main class="w ev"><h1>Artigos que mais caem</h1>
<p class="evs">Escolha a carreira e a banca. A lista mostra os artigos que mais apareceram nas provas, com o número de questões. Dá para ver por tema ou por lei e baixar em PDF, sem cadastro.</p>
<div id="arts"><h2>AGU e procuradorias, Cebraspe</h2><ol>{''.join(item(r) for r in R)}</ol></div>
<h2>Vai fazer a AGU?</h2>
<p>O concurso unificado terá 170 vagas, organizadas pelo Cebraspe. Antes da inscrição, é preciso ser habilitado no ENAP, o Exame Nacional da Advocacia Pública. A Central monta o cronograma com as matérias do ENAP ou da sua carreira, no tempo que você tem.</p>
<div class="bs"><a class="b p" href="/?modelo=enap" rel="nofollow">Montar meu plano para o ENAP</a><a class="b" href="/?prova=agu-agu-advogado-da-uniao-2022&amp;cargo=0" rel="nofollow">Advogado da União</a><a class="b" href="/?prova=agu-agu-procurador-federal-2022&amp;cargo=0" rel="nofollow">Procurador Federal</a><a class="b" href="/?prova=agu-agu-procurador-da-fazenda-nacional-2022&amp;cargo=0" rel="nofollow">PFN</a></div>
<h2>Os dez mais cobrados em cada carreira</h2>
<ul>{''.join(f'<li><a href="?c={c}"><b>{H.escape(n[:1].upper() + n[1:])}</b></a>: {H.escape(lista10(c))}.</li>' for c, n in GRU)}</ul>
<p>Entre parênteses, o número de questões em que o artigo foi identificado.</p>
<section class="perg"><h2>Perguntas frequentes</h2>{''.join(f'<details><summary>{H.escape(q)}</summary><p>{H.escape(a)}</p></details>' for q, a in FQ)}</section>
</main>
{pe}<script src="/config.js"></script><script src="/marca/conta.js" data-conta="pag"></script><script src="/marca/artigos.js"></script>
<script>(function(){{var q=new URLSearchParams(location.search);CCArtigos.monta(document.getElementById('arts'),{{base:'/',car:q.get('c')||'agu',banca:q.get('c')?(q.get('b')||''):'C',fx:'a',muda:function(o){{try{{history.replaceState(null,'','?c='+o.car+(o.banca?'&b='+o.banca:''))}}catch(e){{}}}}}})}})()</script></body></html>"""
os.makedirs(os.path.join(RZ, 'artigos-mais-cobrados'), exist_ok=True); open(os.path.join(RZ, 'artigos-mais-cobrados', 'index.html'), 'w', encoding='utf8').write(pg); print(FQ[0][1]); print(FQ[1][1])
