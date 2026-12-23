"""catalogo/pesos.json: para os editais que não dizem quantas questões cada matéria tem, usa a última prova medida do mesmo órgão e cargo
(metade) com a média da carreira na banca (metade). Uso: python tools/pesos_catalogo.py"""
import json, os, re, collections, unicodedata, sys
AQUI = os.path.dirname(os.path.abspath(__file__)); CAT = os.path.join(AQUI, '..', 'catalogo'); sys.path.insert(0, AQUI)
from gera_cobranca import GR, le, leg_dentro
deac = lambda s: ''.join(c for c in unicodedata.normalize('NFD', s.lower()) if unicodedata.category(c) != 'Mn')
UF = 'ac al am ap ba ce df es go ma mg ms mt pa pb pe pi pr rj rn ro rr rs sc se sp to'.split()
def orgao(slug):
    s = slug.lower().replace('_', '')
    for a, b in (('dpge', 'dpe'), ('dpmt', 'dpemt'), ('mpe', 'mp'), ('mpsc', 'mpsc'), ('pjcmt', 'pcmt'), ('dpdf', 'dpedf'), ('pgdf', 'pgedf'), ('sefmg', 'sefazmg'), ('seappr', 'sefazpr'), ('dpe-', 'dpe')): s = s.replace(a, b) if s.startswith(a) else s
    m = re.match(r'(tjdft|tj|mp|dpe|pge|pc|sefaz|tce|cge|trf|trt)-?(' + '|'.join(UF) + r'|\d{1,2})', s)
    return 'tjdf' if s.startswith('tjdft') else (m[1] + m[2]) if m else None
def orgao_ed(e):
    s = deac(e['sigla'] or '').replace('/', '').replace(' ', ''); return {'dpdf': 'dpedf', 'pgdf': 'pgedf', 'pcpr': 'pcpr', 'pcdf': 'pcdf', 'tjdft': 'tjdf', 'sefapr': 'sefazpr'}.get(s, s)
def perfis():
    """a mesma lista de carreiras que o app usa (COBP em index.html)"""
    s = open(os.path.join(AQUI, '..', 'index.html'), encoding='utf8').read(); t = s[s.index('const COBP=[') + 11:]; t = t[:t.index(']];') + 2]
    return [(k, re.compile(r)) for k, r in re.findall(r"\['(\w+)',/((?:[^/\\]|\\.|\[[^\]]*\])+)/\]", t)]
PF = perfis()
def perfil(cargo, nome):
    x = deac(cargo + ' | ' + nome); return next((k for k, r in PF if r.search(x)), None)
def main():
    med = json.load(open(os.path.join(AQUI, 'medidas.json'), encoding='utf8')); inv = {x: g for g, L in GR.items() for x in L}; G = collections.defaultdict(list)
    for p in med['provas']:
        g, o = inv.get(p['perfil']), orgao(p['orgao'])
        if g and o and p['n'] >= 20 and not p.get('parte'): G[(o, g, p['orgao'])].append(p)
    ult = {}
    for (o, g, slug), L in G.items():
        ano = max(p['ano'] for p in L); D = collections.Counter()
        for p in L: D.update(p['d']); D.update(leg_dentro(p, le()[0]))
        if sum(D.values()) >= 50 and (o, g) not in ult or sum(D.values()) >= 50 and ult[o, g][0] < ano: ult[o, g] = (ano, D, slug)
    out = {}
    for f in sorted(os.listdir(os.path.join(CAT, 'editais'))):
        e = json.load(open(os.path.join(CAT, 'editais', f), encoding='utf8')); o = orgao_ed(e)
        for i, c in enumerate(e['cargos']):
            if c.get('qo'): continue
            g = perfil(c['nome'], (e['sigla'] or '') + ' ' + e['orgao'])
            if (o, g) in ult:
                ano, D, slug = ult[o, g]; t = sum(v for k, v in D.items() if '@' not in k); out.setdefault(e['id'], {})[str(i)] = dict(ano=ano, d={k: round(100 * v / t, 1) for k, v in D.items() if v / t >= .004})
    json.dump(out, open(os.path.join(CAT, 'pesos.json'), 'w', encoding='utf8'), ensure_ascii=False, separators=(',', ':')); print(len(out), 'editais com a última prova do mesmo órgão;', len(ult), 'provas de referência')
if __name__ == '__main__': main()
