// Quadro de questões de prefeitura e câmara: "Língua Portuguesa 10 2,5 25", nome quebrado em várias linhas ou os nomes em cima e os números embaixo.
// Só preenche o cargo que ficou sem número de questões, e só quando todas as matérias dele têm lugar no quadro e a soma confere.
const nk = x => String(x).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const CAT = [['P', /portugues/], ['M', /matematic|raciocinio|logic/], ['I', /informatic|tecnologia/], ['L', /legisla|\blei\b|\bleis\b/], ['G', /gerais|geral|atualidade|historia|geografia|realidade|municipio|comuns/], ['E', /(?:conhec\w*|conteudos?|disciplinas?|prova|parte|questoes) (?:\w+ )?especific|^especific|area de atuacao|profissiona|do cargo/]];
const cats = n => { const x = nk(n).replace(/conheci mentos/g, 'conhecimentos').replace(/legis lacao/g, 'legislacao'), o = CAT.filter(([, r]) => r.test(x)).map(c => c[0]); return o.length > 1 && o.includes('G') && /legisla/.test(x) && !/gerais/.test(x) ? o.filter(k => k !== 'G') : o; };
const num = s => parseFloat(s.replace(',', '.')), SO = /^(?:[-–]|\d{1,3}(?:[.,]\d{1,2})?)(?:\s+(?:[-–]|\d{1,3}(?:[.,]\d{1,2})?))*$/, FIMN = /^(.*?[^\d\s,.].*?)\s+((?:\d{1,3}(?:[.,]\d{1,2})?)(?:\s+(?:[-–]|\d{1,3}(?:[.,]\d{1,2})?)){0,3})$/;
export function quadrosMun(linhas) {
  const L = linhas.map(l => l.replace(/^(?:[a-z]\)|[-–•])\s*/i, '').replace(/\((?:LP|MA|MR|CG|CE|[A-Z]{2})\)/g, '').replace(/\s+/g, ' ').trim()), Q = []; let ant = 0;
  for (let i = 0; i < L.length; i++) {
    let a = i; if (!/^(?:l[íi]ngua )?portugu[êe]s(?:a)?\b/i.test(L[i]) || L[i].length > 75) { continue; } if (/^portugu/i.test(L[i]) && /\bl[íi]ngua$/i.test(L[i - 1] || '')) a = i - 1;
    const R = []; let buf = '', nb = 0, tot = null, outra = 0, col = [], nums = [];
    // nomes em cima, números embaixo
    let j = i; while (j < i + 9 && L[j] && !SO.test(L[j]) && !FIMN.test(L[j])) { const x = nk(L[j]), y = nk(L[j + 1] || ''); if (cats(L[j]).length && !(/^conhecimentos? gerais$/.test(x) && /portugues/.test(y)) && !(/^conhecimentos? especificos?$/.test(x) && x === y)) col.push(L[j]); else if (!/^conhecimentos?/.test(nk(L[j])) && !/^prova|^quest|^estudo/.test(nk(L[j]))) break; j++; }
    while (j < i + 40 && /^\d{1,3}(?:[.,]\d{1,2})?$/.test(L[j] || '')) nums.push(num(L[j++]));
    if (col.length >= 2 && nums.length >= col.length && nums.slice(0, col.length).every(q => Number.isInteger(q) && q > 1 && q <= 60)) { const n = col.length, m = nums.length / n; col.forEach((c, k) => R.push({ n: c, q: nums[k], v: m >= 2 && Number.isInteger(m) ? nums[n + k] : 0 })); }
    else {
      const add = (nome, s) => R.push({ n: nome.trim(), x: s.split(/\s+/).filter(z => !/^[-–]$/.test(z)).map(num) });
      buf = a < i ? L[a] + ' ' : ''; for (let k = i; k < Math.min(L.length, i + 60); k++) { const l = L[k]; if (!l) continue;
        if (/^(?:sub)?total\b/i.test(l)) { tot = (l.match(/\d{1,3}(?:[.,]\d{1,2})?/g) || []).map(num); if (/pontos/i.test(l) && tot.length === 1) tot = [0, ...tot]; break; }
        if (k > i && /^(?:l[íi]ngua )?portugu[êe]s/i.test(l) && R.length) break; if (/^(?:dura[çc][ãa]o|\d{1,2}\.\d)/i.test(l) && R.length > 1) break;
        if (SO.test(l)) { if (buf.trim() && cats(buf).length) { add(buf, l); buf = ''; nb = 0; } else if (R.length && !buf.trim() && R[R.length - 1].x.length < 3) R[R.length - 1].x.push(...l.split(/\s+/).filter(z => !/^[-–]$/.test(z)).map(num)); continue; }
        const m = l.match(FIMN); if (m && m[1].length < 90) { const nome = (buf + ' ' + m[1]).trim(); if (!cats(nome).length && R.length && /^[A-ZÀ-Þ][a-zà-ÿ]/.test(m[1]) && m[2].split(' ').length === R[0].x.length) outra = 1; if (cats(nome).length) { add(cats(m[1]).length && buf.trim().split(' ').length > 9 ? m[1] : nome, m[2]); } buf = ''; nb = 0; continue; }
        if (cats(l).length || nb && nb < 4) { buf = (buf + ' ' + l).trim(); nb++; if (nb > 4) { buf = l; nb = 1; } } else { buf = ''; nb = 0; } }
      // [questões, valor, total], [questões, valor] ou [questões, total]: vale a conta que fecha com o total
      R.forEach(r => { if (r.x.length === 4 && Math.abs(r.x[1] * r.x[2] - r.x[3]) < .06) r.x.shift(); }); // primeira coluna: número de alternativas
      if (R.filter(r => r.x.length === 2).length > R.length / 2 && !(tot && tot.length)) R.forEach(r => { r.x.length = Math.min(2, r.x.length); }); // número de página depois da última linha
      const ok = R.filter(r => r.x.length && Number.isInteger(r.x[0]) && r.x[0] >= 1 && r.x[0] <= 60); R.length = 0; R.push(...ok);
      R.forEach(r => { const [q, b, c] = r.x; r.q = q; r.op = c !== undefined ? [Math.abs(q * b - c) < .6 ? b : b >= q && Number.isInteger(b / q) ? b / q : 0] : b !== undefined ? [...new Set([b, +(b / q).toFixed(3)])] : [0]; });
      if (tot && tot.length) { const sq = R.reduce((s, r) => s + r.q, 0); if (tot[0] && tot[0] !== sq) { R.length = 0; } else if (R.some(r => r.op.length > 1)) { let best = null; const go = (k, ac) => { if (best) return; if (k === R.length) { const p = R.reduce((s, r, z) => s + r.q * ac[z], 0); if (tot.slice(1).some(t => Math.abs(t - p) < .6)) best = [...ac]; return; } for (const o of R[k].op) go(k + 1, [...ac, o]); }; go(0, []); R.forEach((r, z) => { r.v = best ? best[z] : 0; }); if (!best) R.forEach(r => { r.v = 0; }); } else R.forEach(r => { r.v = r.op[0]; }); }
      else R.forEach(r => { r.v = R.every(z => z.op.length === 1) || R.every(z => z.x.length === 2 && z.x[1] <= 10) ? r.op[0] : 0; });
    }
    if (outra || R.length < 2 || R.length > 9) continue; // linha de matéria que não reconheço: melhor não usar o quadro
    const CR = R.map(r => cats(r.n)); CR.forEach((c, z) => { if (c.length > 1) { const f = c.filter(k => !CR.some((y, w) => w !== z && y.length === 1 && y[0] === k)); if (f.length) CR[z] = f; } }); if (CR.filter(c => c.includes('P')).length !== 1 || CR.some(c => c.length > 3) || CR.find(c => c.includes('P')).length > 1 || R[CR.findIndex(c => c.includes('P'))].q < 4 || R.reduce((s, r) => s + r.q, 0) < 15) continue; const V = R.map(r => r.v); if (V.some(v => !v) || Math.max(...V) / Math.min(...V) > 12 || Math.max(...V) > 12) R.forEach(r => { r.v = 0; });
    const rot = nk(L.slice(Math.max(ant, a - 45), a).join(' ')); ant = i + R.length; Q.push({ rot, it: R.map((r, z) => ({ c: CR[z], n: r.n, q: r.q, v: r.v })) });
  }
  return Q;
}
const niv = x => { const o = []; if (/fundamental|alfabetiz/.test(x)) o.push('f'); if (/medio|tecnico/.test(x)) o.push('m'); if (/superior/.test(x)) o.push('s'); return o; };
export function poeQuadroMun(linhas, cargos, nivelDe) {
  for (const c of cargos) { const V = c.discs.map(d => d.v || 1); if (Math.max(...V) / Math.min(...V) > 12) { c.discs.forEach(d => { delete d.v; }); c.qo = ''; } }
  if (!cargos.some(c => !c.qo)) return; const Q = quadrosMun(linhas); if (!Q.length) return; const ass = q => q.it.map(x => x.q + 'x' + x.v).join('|');
  for (const c of cargos) { if (c.qo) continue; let K = Q; if (new Set(Q.map(ass)).size > 1) { const n = nk(c.nome), a = Q.filter(q => (' ' + q.rot + ' ').includes(' ' + n + ' ')); if (a.length) K = a; else { const v = nivelDe(c.nome), b = v ? Q.filter(q => { const x = niv(q.rot.slice(-260)); return x.length === 1 && x[0] === v; }) : []; K = b; } if (!K.length || new Set(K.map(ass)).size > 1) continue; }
    const it = K[0].it, G = it.map(() => []), falta = []; c.discs.forEach(d => { const x = nk(d.nome), k = d.g ? cats(d.nome) : [...(/portugues/.test(x) ? ['P'] : /^(?:nocoes de |raciocinio logico e |matematica e )?(?:matematica|raciocinio)/.test(x) ? ['M'] : /^(?:nocoes (?:basicas )?de )?informatica/.test(x) ? ['I'] : /^conhecimentos? gerais|^atualidades/.test(x) ? ['G'] : /^legislac.*(?:munic|organica|setor publico|comum)|^lei organica|^regimento/.test(x) ? ['L'] : []), 'E']; let z = -1; for (const y of k) { z = it.findIndex(r => r.c.includes(y)); if (z >= 0) break; } if (z < 0 && d.g) z = it.findIndex(r => r.c.includes('G')); if (z < 0 && d.g && !/portugues|matematic|raciocinio|informatic|gerais|atualidade/.test(nk(d.nome))) z = it.findIndex(r => r.c.includes('E')); if (z < 0) falta.push(d); else G[z].push(d); });
    if (falta.length || G.some((g, z) => !g.length || it[z].c.includes('E') && g.length > 2 && it[z].q / g.length < 2)) continue; // muita matéria para pouca questão: o quadro é só de uma parte da prova
    const vs = new Set(it.map(r => r.v)).size > 1;
    G.forEach((g, z) => { const P = g.map(d => Math.sqrt(Math.max(1, d.topicos.length))), s = P.reduce((a, b) => a + b, 0); g.forEach((d, y) => { d.q = g.length === 1 ? it[z].q : Math.max(.5, Math.round(it[z].q * P[y] / s * 2) / 2); if (vs && it[z].v) d.v = it[z].v; else delete d.v; }); });
    c.qo = G.every(g => g.length === 1) ? 'edital' : 'bloco'; }
}
