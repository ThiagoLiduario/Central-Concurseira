"""Texto vigente das leis do mapa de artigos (Planalto), separado em artigos, parágrafos, incisos e alíneas.
Lei não tem direito autoral (Lei 9.610, art. 8º, IV). Uso: python tools/leis_texto.py pasta/ [códigos]   grava pasta/<código>.json"""
import sys, os, re, json, time, html, urllib.request
AQ = os.path.dirname(os.path.abspath(__file__))
UA = 'Mozilla/5.0 (X11; Linux x86_64) CentralConcurseira/1.0 (+https://centralconcurseira.com.br/)'
def baixa(u):
    for t in range(4):
        try: b = urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': UA, 'Accept-Language': 'pt-BR,pt;q=0.9'}), timeout=60).read(); break
        except Exception as e: er = e; time.sleep(3 * (t + 1))
    else: raise er
    if b[:2] in (b'\xff\xfe', b'\xfe\xff'): return b.decode('utf-16', 'replace')
    if b[:400].count(0) > 100: return b.decode('utf-16-le' if b[1] == 0 else 'utf-16-be', 'replace')
    return b.decode('utf8' if re.search(rb'charset=["\']?utf-?8', b[:3000], re.I) else 'cp1252', 'replace')
NOTA = re.compile(r'\((?:[^()]|\([^()]*\))*?(?:reda[çc][ãa]o dad|inclu[íi]d|vide|vig[êe]ncia|revogad|renumerad|acrescid|regulament|produ[çc][ãa]o de efeito|promulga|suprimid|vetad|restabelecid|declarad|convertid|express[ãa]o)(?:[^()]|\([^()]*\))*?\)', re.I)
def linhas(h):
    h = re.sub(r'(?is)<(script|style|head)\b.*?</\1>', ' ', h)
    for _ in range(3): h = re.sub(r'(?is)<(strike|s|del)\b[^>]*>(?:(?!<\1\b).)*?</\1>', ' ', h) # redação antiga vem riscada
    h = re.sub(r'\s+', ' ', h); h = re.sub(r'(?i)</?(p|br|div|tr|h\d|li|center|blockquote|table)\b[^>]*>', '\n', h)
    h = html.unescape(re.sub(r'<[^>]+>', '', h)).replace('\xa0', ' ').replace('\xad', '')
    return [x for x in (re.sub(r'\s+', ' ', l).strip() for l in h.split('\n')) if x]
NIV = {'parte': 0, 'livro': 1, 'titulo': 2, 'capitulo': 3, 'secao': 4, 'subsecao': 5}
def parse(L, cf='', c=''):
    arts, sec, pend, cur, p = [], {}, None, None, ''; fora, ult = False, 0; rub = ''
    aspas = sum(1 for l in L if re.match(r'["“]\s*Art', l)) < .5 * sum(1 for l in L if re.match(r'["“]?\s*Art', l))
    if cf == 'ADCT': i = max([k for k, l in enumerate(L) if re.match(r'ATO DAS DISPOSI', l)] or [0]); L = L[i:]
    if c[:1] == 'D' and not any(re.match(r'(?i)art(igo|\.)\s*\d', l) for l in L): # convenção com artigos em romanos
        V = dict(I=1, V=5, X=10, L=50); L = [re.sub(r'(?i)^artigo ([IVXL]+)\b', lambda m: 'Artigo %d.' % sum(-V[a] if V[a] < V.get(b, 0) else V[a] for a, b in zip(m[1].upper(), m[1].upper()[1:] + ' ')), l) for l in L]
    for l in L:
        rev = bool(re.search(r'\(\s*Revogad[oa] (?:pel[ao] |d?pela |pelo )?(?:Lei|Decreto|Emenda)', l, re.I)); x = re.sub(r'\s+([,.;:])', r'\1', re.sub(r'\s+', ' ', NOTA.sub('', l))).strip()
        if not x: continue
        if cf == 'CF' and re.match(r'ATO DAS DISPOSI', x) and len(arts) > 100: break
        m = re.match(r'(?i)^(parte|livro|t[íi]tulo|cap[íi]tulo|se[çc][ãa]o|subse[çc][ãa]o)\s+(geral|especial|complementar|[IVXLC]+(?:-[A-Z])?|[úu]nic[oa])\b\s*[-–—:.]?\s*(.*)$', x)
        if m and len(x) < 230:
            n = NIV[m[1].lower().translate(str.maketrans('íçã', 'ica'))]
            for j in [j for j in sec if j >= n]: del sec[j]
            sec[n] = [m[1].capitalize() + ' ' + m[2], m[3].strip()]; pend = n if not m[3].strip() else None; continue
        m = re.match(r'^["“]?\s*(?:Arts?\s?\.?(?:\s*\.)?|Artigo)\s*(\d{1,2}\.\d{3}|\d{1,4})\s*[ºo°]?((?:-[A-Z]{1,2}\b(?!\s+(?:lei|pena|a[cç][aã]o)\b)|\s*[-–]\s?[A-Z]{1,2}(?=\s*[.–—-]))?)\s*[ºo°]?\s*[.–—-]*\s*(.*)$', x, re.I if c in ('CADH', 'DUDH') or c[:1] == 'D' and c[:2] != 'DL' else 0)
        if m:
            let, tx1 = re.sub(r'[\s–-]+', '-', m[2]).strip(), m[3].strip()
            if let and tx1[:1].islower(): tx1 = let[1:] + ' ' + tx1; let = '' # "Art. 5-A lei" é o art. 5º
            nu = int(m[1].replace('.', '')); asp = x[0] in '"“'
            # artigo entre aspas é de outra lei que esta altera: pula até a numeração própria voltar
            if aspas and (asp or fora and not ult <= nu <= ult + 6): fora = True; cur = {'n': '0', 's': [], 'u': []}; pend = None; continue
            fora = False; ult = nu
            pend = None; cur = {'n': m[1].replace('.', '') + let, 's': [sec[j][1] or sec[j][0] for j in sorted(sec)], 'u': [], 'x': rev}; arts.append(cur); p = ''
            if rub: cur['r'] = rub; rub = ''
            if tx1: cur['u'].append(['', tx1])
            continue
        if pend is not None and len(x) < 230 and not re.match(r'^(§|[IVXL]+ ?[-–]|[a-z]\))', x): sec[pend][1] = x; pend = None; continue
        if not cur: continue
        m = re.match(r'^(§\s*(\d+)\s*[ºo°]?\s*((?:-\s?[A-Z]\b)?)|Par[áa]grafo [úu]nico)\s*[.–—-]*\s*(.+)$', x)
        if m: p = '§' + m[2] + ('º' if int(m[2]) < 10 else '') + m[3].replace(' ', '') if m[2] else '§único'; cur['u'].append([p, m[4]]); continue
        m = re.match(r'^([IVXLC]+(?:\s?-\s?[A-Z](?=\s?[-–—]))?)\s*[-–—]\s*(.+)$', x)
        if m: cur['u'].append([(p + ' ' if p else '') + m[1].replace(' ', ''), m[2]]); continue
        m = re.match(r'^([a-z])\s*\)\s*(.+)$', x)
        if m: b = re.sub(r'( |^)[a-z]$', '', cur['u'][-1][0]) if cur['u'] else ''; cur['u'].append([(b + ' ' if b else '') + m[1], m[2]]); continue
        if cur['u'] and (re.match(r'(?i)^penas?\b', x) or len(x) > 25 and re.search(r'[.;:,]$', x) and not re.match(r'^(Bras[íi]lia|Este texto|\*|Rio de Janeiro)', x)): cur['u'][-1][1] += ' ' + x
        elif not cur['u'] and len(x) > 12: cur['u'].append(['', x])
        elif len(x) < 110 and x[:1].isupper() and not re.search(r'[.;:,]$', x): rub = x; continue # rubrica do artigo seguinte ("Homicídio simples")
        rub = ''
    D = {} # artigo repetido (redação antiga sem risco): fica o último com texto
    for a in arts:
        a['u'] = [u for u in a['u'] if len(u[1]) > 3]
        if a.pop('x', False): D.pop(a['n'], None) # caput revogado
        elif a['u']: D[a['n']] = a
    return sorted(D.values(), key=lambda a: (int(re.match(r'\d+', a['n'])[0]), a['n']))
if __name__ == '__main__':
    out = sys.argv[1]; os.makedirs(out, exist_ok=True); BR = os.path.join(os.path.dirname(out.rstrip('/')) or '.', 'leis-bruto'); os.makedirs(BR, exist_ok=True); so = sys.argv[2:]; J = json.load(open(os.path.join(AQ, '..', 'catalogo', 'artigos.json'), encoding='utf8')); usa = {}
    for t in J['temas']:
        for l, A in t['a'] + [y for x in t.get('x', {}).values() for y in x]: usa.setdefault(J['cod'][l], set()).update(a.split(' ')[0] for a in A)
    for c, (s, ap, u) in zip(J['cod'], J['leis']):
        if so and c not in so or 'planalto' not in u: continue
        try: L = linhas(baixa(u.split('#')[0])); open(os.path.join(BR, c + '.txt'), 'w', encoding='utf8').write('\n'.join(L)); A = parse(L, c if c in ('CF', 'ADCT') else '', c)
        except Exception as e: print('x', c, u, e); continue
        json.dump({'c': c, 's': s, 'u': u, 'a': A}, open(os.path.join(out, c + '.json'), 'w', encoding='utf8'), ensure_ascii=False); T = {a['n'] for a in A}; nn = [int(re.match(r'\d+', n)[0]) for n in T]
        print(f"{c:9} {len(A):5} artigos; maior {max(nn or [0])}; do mapa sem texto: {sorted(usa.get(c, set()) - T)[:12]} | {(A[0]['u'][0][1][:70] if A else '')}"); time.sleep(.6)
