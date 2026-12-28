// Impressão digital do texto de um edital: sequências de 6 palavras, das quais fica 1 em cada 500. Dois textos do mesmo PDF dão a mesma lista.
// Serve para reconhecer, dentro do aparelho, que o edital enviado já está na biblioteca. O arquivo da pessoa não sai do celular.
export function marca(t) {
  const w = String(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().split(' '), lim = 4294967296 / 500, S = new Set();
  for (let i = 0; i + 6 <= w.length; i++) {
    let h = 2166136261; for (let j = i; j < i + 6; j++) { const x = w[j] + ' '; for (let k = 0; k < x.length; k++) { h ^= x.charCodeAt(k); h = Math.imul(h, 16777619); } }
    h ^= h >>> 16; h = Math.imul(h, 2246822507); h ^= h >>> 13; h = Math.imul(h, 3266489909); h ^= h >>> 16; h >>>= 0; if (h < lim) S.add(h);
  }
  return [...S].sort((a, b) => a - b);
}
