"""Amplia os termos de tools/assuntos.txt com o vocabulário dos próprios editais: expressões que, nas linhas já reconhecidas,
quase sempre apontam para o mesmo assunto. Grava tools/assuntos_termos.json. Uso: python tools/aprende_termos.py"""
import json, glob, os, re, collections, sys
AQUI = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, AQUI)
from assuntos import carrega, deac, nota
CK = [('x:direito notarial e registral', r'notarial|registra(l|is)\b|registros publicos'), ('x:nocoes gerais de direito e formacao humanistica', r'humanistica|nocoes gerais de direito'), ('x:direito do consumidor', 'consumidor'), ('x:direito da crianca e do adolescente', 'crianca|adolescente|infancia'), ('x:direito ambiental', 'ambiental|urbanistic'), ('x:direito eleitoral', 'eleitoral'), ('x:direito financeiro', 'direito financeiro'), ('x:direito previdenciario', 'previdenciari|seguridade'), ('x:direito internacional', 'direito internacional'), ('x:filosofia do direito', 'filosofia|sociologia'),
 ('pp', r'process\w* penal'), ('pc', r'process\w* civil'), ('ptrab', r'process\w* (do )?trabalh'), ('leg', r'legisla\w*.*(penal|extravagan|especia)|leis penais'), ('pen', r'direito penal'), ('trab', 'direito do trabalh'), ('civ', 'direito civil'), ('con', 'direito constitu'), ('adm', 'direito administrativo'), ('trib', 'tribut'), ('cont', 'contab'), ('afo', r'orcament|financas publicas|\bafo\b'), ('rlm', 'racioc|logic|matemat|estatist'), ('inf', 'informat|tecnologia da inform'), ('port', 'portugu'), ('dh', 'direitos humanos'), ('ml', 'medicina legal'), ('cri', 'criminolog'), ('admg', 'administracao|gestao'), ('emp', 'empresarial|comercial')]
def chave(n):
    x = deac(n); return next((k for k, r in CK if re.search(r, x)), None)
STOP = set('para como pela pelo pelos pelas entre sobre seus suas este esta esse essa isso quando onde qual quais mais menos outros outras demais lei leis federal nacional brasil brasileiro brasileira geral gerais nocoes conceito conceitos disposicoes principios classificacao especies caracteristicas natureza juridica direito codigo decreto artigo alteracoes posteriores'.split())
def termos(x):
    w = [y.strip('./') for y in re.findall(r'[a-z0-9][a-z0-9./]{2,}', x)]; out = set()
    for i in range(len(w)):
        for n in (1, 2, 3):
            g = w[i:i + n]
            if len(g) < n or len(g[0]) < 4 or len(g[-1]) < 4 or g[0] in STOP or g[-1] in STOP or (n == 1 and len(g[0]) < 6): continue
            out.add(' '.join(g))
    return out
def main():
    alvo = os.path.join(AQUI, 'assuntos_termos.json')
    if os.path.exists(alvo): os.remove(alvo)
    L = collections.defaultdict(list)
    for f in glob.glob(os.path.join(AQUI, '..', 'catalogo', 'editais', '*.json')):
        e = json.load(open(f, encoding='utf8')); vis = set()
        for c in e['cargos'][:2]:
            for d in c['discs']:
                k = chave(d['nome'])
                for t in d['topicos']:
                    x = deac(t)
                    if k and (k, x) not in vis and len(x) > 4: vis.add((k, x)); L[k].append((x, e['id']))
    for volta in range(2):
        M = carrega(); R = {}; tot = sem = 0
        for k, ls in L.items():
            if k not in M: continue
            T = M[k]['t']; C = collections.defaultdict(collections.Counter); E = collections.defaultdict(set); livre = collections.Counter()
            for x, eid in ls:
                r = sorted(((nota(x, f, w), i) for i, (_, f, w) in enumerate(T)), reverse=True); tot += 1; ok = r[0][0] > 0; sem += not ok
                for g in termos(x):
                    if ok and (len(x) < 160): C[g][r[0][1]] += 1
                    elif not ok: livre[g] += 1
                    E[g].add(eid)
            novo = collections.defaultdict(list)
            for g, c in C.items():
                i, n = c.most_common(1)[0]
                if n >= (4 if ' ' in g else 8) and n / sum(c.values()) >= (.75 if ' ' in g else .82) and len(E[g]) >= 3 and livre[g] >= 2: novo[i].append((livre[g], g))
            for i, v in novo.items():
                v.sort(reverse=True); esc = []
                for _, g in v:
                    if not any(h in g for h in esc): esc.append(g)
                    if len(esc) >= 14: break
                R.setdefault(k, {})[T[i][0]] = esc
        ant = json.load(open(alvo, encoding='utf8')) if os.path.exists(alvo) else {}
        for k, m in R.items():
            for n, v in m.items(): ant.setdefault(k, {}).setdefault(n, []); ant[k][n] += [g for g in v if g not in ant[k][n]]
        json.dump(ant, open(alvo, 'w', encoding='utf8'), ensure_ascii=False, indent=0); print(f'volta {volta + 1}: {sem}/{tot} linhas sem assunto antes; termos', sum(len(v) for m in ant.values() for v in m.values()))
    M = carrega(); sem = sum(1 for k, ls in L.items() if k in M for x, _ in ls if max(nota(x, f, w) for _, f, w in M[k]['t']) <= 0); print('depois:', sem)
main()
