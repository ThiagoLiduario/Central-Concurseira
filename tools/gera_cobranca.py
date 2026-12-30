"""Leva para o app (index.html) os assuntos e o que as provas cobram. Entrada: tools/assuntos.txt e tools/medidas.json.
Uso: python tools/gera_cobranca.py            -> regrava o trecho entre COB:ini e COB:fim"""
import json, re, os, sys, collections
AQUI = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, AQUI)
from assuntos import deac, partes, itens
IDX = os.environ.get('CC_INDEX') or os.path.join(AQUI, '..', 'index.html'); D36 = '0123456789abcdefghijklmnopqrstuvwxyz'
def junta(ps):
    ps = [deac(p).replace('[aa]', 'a') for p in ps]; a = [p for p in ps if not p.startswith(('\\b', '%'))]; b = [p for p in ps if p.startswith(('\\b', '%'))]
    return '|'.join(([f"(?:^|[^a-z0-9])(?:{'|'.join(a)})"] if a else []) + b)
def le():
    M, k, inc = collections.OrderedDict(), None, []; ap = json.load(open(os.path.join(AQUI, 'assuntos_termos.json'), encoding='utf8'))
    for l in open(os.path.join(AQUI, 'assuntos.txt'), encoding='utf8'):
        l = l.rstrip('\n')
        if l.startswith('## '): k = l[3:].split('|')[0]; M[k] = []; continue
        if not l.strip() or l[0] == '#': continue
        if l[0] == '@': inc.append((k, l[1:].strip())); continue
        p = partes(l); ex = [re.escape(x).replace('\\ ', ' ') + '\\b' for x in ap.get(k, {}).get(p[0], [])]
        M[k].append((p[0], junta(itens(p[1])), junta(itens(p[2] if len(p) > 2 else '') + ex)))
    return M, inc
def leg_dentro(p, B):
    o = {}
    for k in ('pen', 'pp'):
        t = p['t'].get(k, {}); s = sum(t.values()); e = sum(v for i, v in t.items() if int(i) >= len(B[k]))
        if s and e: o['leg@' + k] = p['d'].get(k, 0) * e / s
    return o
GR = collections.OrderedDict(juiz=['juiz_est'], jfed=['juiz_fed'], jtrab=['juiz_trab'], enam=['enam'], prom=['promotor'], defe=['defensor'], dele=['delegado'], pest=['proc_est', 'proc_leg', 'proc_contas'], pmun=['proc_mun'], agu=['agu'], cart=['cartorio'], enac=['enac'], inv=['investigador'], aj=['trib_aj', 'trib_ofj'], aa=['trib_aa'], tec=['trib_tec', 'mp_tec'], mpa=['mp_anal'], fis=['fiscal'], ctl=['controle'], oab=['oab'])
# de quem a carreira empresta informação quando tem poucas provas
PAI = dict(jfed='juiz', jtrab='juiz', enam='juiz', prom='juiz', defe='juiz', pest='juiz', pmun='pest', agu='pest', cart='enac', enac='cart', dele='prom', inv='dele', mpa='aj', aa='aj', tec='aj', ctl='fis', fis='ctl', oab='juiz')
def main():
    B, inc = le(); M = {k: list(v) for k, v in B.items()}
    for k, o in inc: M[k] += [x for x in M[o] if x[0] not in {y[0] for y in M[k]}]
    med = json.load(open(os.path.join(AQUI, 'medidas.json'), encoding='utf8')); fora = os.environ.get('CC_FORA', '').split(',') # concursos deixados de fora, para testar o plano em prova que ele não viu
    P = [p for p in med['provas'] if p['orgao'] not in fora and p['n'] >= 20 and not p.get('parte') and p['d'] and not (p['n'] >= 45 and max(p['d'].values()) > .8 * p['n'])]
    rec = lambda a: 1 if (a or 0) >= 2022 else .7 if (a or 0) >= 2019 else .45 # prova recente vale mais
    inv = {x: g for g, L in GR.items() for x in L}; bg = lambda b: {'Cebraspe': 'C', 'FGV': 'F'}.get(b, '_')
    for k, nomes in med['assuntos'].items():
        if [x[0] for x in M.get(k, [])] != nomes: raise SystemExit(f'medidas.json foi feito com outra lista de assuntos em {k}: rode a medição de novo')
    cT = collections.defaultdict(collections.Counter); cD = collections.defaultdict(collections.Counter); NP = collections.Counter(); NQ = collections.Counter()
    conc = collections.defaultdict(list); PR = collections.Counter(); SI = collections.defaultdict(collections.Counter)
    for p in P:
        g = inv.get(p['perfil'])
        if g: conc[(g, p['orgao'], p['banca'])].append(p)
    for (g, org, b), L in conc.items():
        tot = sum(p['n'] for p in L); NP[g, bg(b)] += 1; NP[g, ''] += 1; NQ[g] += tot; y = rec(max(p['ano'] or 0 for p in L)); PR[g, bg(b)] += y; PR[g, ''] += y
        for p in L:
            for k, v in p['d'].items():
                for z in (bg(b), ''): cD[g, z][k] += y * v / tot          # cada concurso vale 1, menos os antigos
            # parte de Penal e de Processo Penal que é legislação especial: vai para ela quando o edital a traz separada
            for k, v in leg_dentro(p, B).items():
                for z in (bg(b), ''): cD[g, z][k] += y * v / tot
            for k, t in p['t'].items():
                for i, v in t.items():
                    for z in (bg(b), ''): cT[g, z][k, int(i)] += y * v
            for z in (bg(b), ''): SI[g, z].update(dict(p['sin'], n=p['n']))
    todos = collections.Counter()
    for (g, z), c in cT.items():
        if z == '': todos.update(c)
    def taxa(g, z, k):
        """fração das questões da matéria em cada assunto, puxada para a média da carreira e da carreira-mãe quando há poucas provas"""
        n = len(M[k]); base = [todos[k, i] + .3 for i in range(n)]; s = sum(base); r = [x / s for x in base]
        for gg, zz, peso in ([(PAI[g], '', 25)] if g in PAI else []) + [(g, '', 18)] + ([(g, z, 22)] if z else []):
            c = [cT[gg, zz][k, i] for i in range(n)]; N = sum(c); r = [(c[i] + peso * r[i]) / (N + peso) for i in range(n)]
        return r
    R = {k: {} for k in M}; Wd = {}
    for g in GR:
        if not NP[g, '']: continue
        zs = [''] + [z for z in 'CF' if NP[g, z] >= 2 and NP[g, z] < NP[g, '']]
        for z in zs:
            for k in M:
                r = taxa(g, z, k); mx = max(r); R[k][g + z] = ''.join(D36[max(0, min(35, round(35 * x / mx)))] for x in r)
            w = {k: v / PR[g, z] for k, v in cD[g, z].items()}; a = {k: v / PR[g, ''] for k, v in cD[g, ''].items()}
            q = NP[g, z] / (NP[g, z] + 3) if z else 1; f = {k: q * w.get(k, 0) + (1 - q) * a.get(k, 0) for k in set(w) | set(a)}
            Wd[g + z] = {k: round(100 * v, 1) for k, v in sorted(f.items(), key=lambda x: -x[1]) if v >= .004}
    js = 'const COBT={' + ',\n'.join(f"{json.dumps(k)}:String.raw`" + '\n'.join('~'.join(x) for x in L) + ''.join('\n@' + o for kk, o in inc if kk == k) + '`' for k, L in B.items()) + '},\n'
    js += 'COBR=' + json.dumps(R, separators=(',', ':')) + ',\nCOBW=' + json.dumps(Wd, separators=(',', ':')) + ',\nCOBN=' + json.dumps({g: [NP[g, ''], NQ[g], min(p['ano'] for (h, o, b), L in conc.items() if h == g for p in L if p['ano']), max(p['ano'] for (h, o, b), L in conc.items() if h == g for p in L), NP[g, 'C'], NP[g, 'F']] for g in GR if NP[g, '']}, separators=(',', ':')) + ',\nCOBS=' + json.dumps({g + z: [round(100 * c[k] / c['n']) for k in ('lei', 'jur', 'caso')] for (g, z), c in SI.items() if z != '_' and c['n'] >= 90}, separators=(',', ':')) + ';\n'
    s = open(IDX, encoding='utf8').read(); i = s.index('/* COB:ini */') + len('/* COB:ini */'); j = s.index('/* COB:fim */'); open(IDX, 'w', encoding='utf8').write(s[:i] + '\n' + js + s[j:]); print('ok', len(js), 'caracteres;', dict(NP))
if __name__ == '__main__': main()
