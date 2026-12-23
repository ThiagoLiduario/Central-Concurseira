"""Lê tools/assuntos.txt e classifica texto (enunciado de prova ou linha de edital) por assunto."""
import re, os, json, unicodedata
AQUI = os.path.dirname(os.path.abspath(__file__))
def deac(s): return ''.join(c for c in unicodedata.normalize('NFD', s.lower()) if unicodedata.category(c) != 'Mn').replace('º', 'o').replace('ª', 'a').replace('–', '-')
def partes(l):
    out, d, cur = [], 0, ''
    for ch in l:
        if ch == '(': d += 1
        elif ch == ')': d -= 1
        if ch == '|' and d <= 0: out.append(cur); cur = ''
        else: cur += ch
    return out + [cur]
def itens(s):
    out, d, cur = [], 0, ''
    for ch in s:
        if ch == '(': d += 1
        elif ch == ')': d -= 1
        if ch == ';' and d <= 0: out.append(cur); cur = ''
        else: cur += ch
    return [x for x in out + [cur] if x]
def rx(p):
    p = deac(p).replace(' ', r'\s+')
    p = p.replace('[aa]', 'a')
    return re.compile(p if p.startswith((r'\b', '%')) else r'(?<![a-z0-9])' + p)
def carrega(arq=os.path.join(AQUI, 'assuntos.txt'), termos=True):
    M, k, junta = {}, None, []
    ap = os.path.join(AQUI, 'assuntos_termos.json'); ap = json.load(open(ap, encoding='utf8')) if termos and os.path.exists(ap) else {}
    for n, l in enumerate(open(arq, encoding='utf8'), 1):
        l = l.rstrip('\n')
        if l.startswith('## '):
            k, nome = l[3:].split('|'); M[k] = dict(nome=nome, t=[]); continue
        if not l.strip() or l.startswith('#'): continue
        if l[0] == '@': junta.append((k, l[1:].strip())); continue
        p = partes(l)
        if len(p) not in (2, 3): raise SystemExit(f'linha {n}: {len(p)} partes: {l[:90]}')
        try: f = [rx(x) for x in itens(p[1])]; w = [rx(x) for x in itens(p[2] if len(p) > 2 else '')]
        except re.error as e: raise SystemExit(f'linha {n}: {e}: {l[:120]}')
        w += [rx(re.escape(x).replace(r'\ ', ' ') + r'\b') for x in ap.get(k, {}).get(p[0], [])]
        M[k]['t'].append((p[0], f, w))
    for k, o in junta: M[k]['t'] += [x for x in M[o]['t'] if x[0] not in {y[0] for y in M[k]['t']}] # "@leg": a matéria também recebe os assuntos da outra
    return M
def nota(texto, forte, fraca, teto=3):
    s = 0
    for r in forte:
        c = len(r.findall(texto)); s += 3 * min(c, teto) ** .7 if c else 0
    for r in fraca:
        c = len(r.findall(texto)); s += 1 * min(c, teto) ** .5 if c else 0
    return s
def classifica(M, k, texto):
    """melhor assunto da matéria k e a margem para o segundo"""
    r = sorted(((nota(texto, f, w), i) for i, (_, f, w) in enumerate(M[k]['t'])), reverse=True)
    return (r[0][1], r[0][0], r[0][0] - (r[1][0] if len(r) > 1 else 0)) if r and r[0][0] > 0 else (None, 0, 0)
if __name__ == '__main__':
    M = carrega(); print(len(M), sum(len(m['t']) for m in M.values()))
