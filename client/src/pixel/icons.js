// Ícones de traço (viewBox 24x24) viram PIXEL ART na hora: o caminho é riscado num canvas do tamanho final, sem meio-tom, e cada pixel aceso vira um retângulo. Assim todos os ícones do app
// ficam na mesma grade, nítidos, sem redesenhar um a um. `toRuns` é PURO (testado); `pixelPath` precisa de canvas e, sem ele (testes, SSR), devolve null: quem chama usa o traço original.

/** Faixas horizontais de pixels acesos -> caminho SVG. `on(x, y)` diz se o pixel está aceso. */
export function toRuns(size, on) {
  let d = '';
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) { if (!on(x, y)) continue; let w = 1; while (x + w < size && on(x + w, y)) w++; d += `M${x} ${y}h${w}v1h-${w}z`; x += w; }
  return d;
}
/** Tamanho desenhado: par e pequeno (12, 14, 16, 18...), para a grade de pixels casar com a da tela. */
export const gridFor = (size) => Math.max(10, Math.round(size / 2) * 2);

const memo = new Map();
let cv = null;
/** Caminho em pixels de um traço 24x24 no tamanho `size`, ou null sem canvas. Memorizado. */
export function pixelPath(d, size) {
  if (!d || typeof document === 'undefined' || typeof Path2D === 'undefined') return null;
  const n = gridFor(size), key = `${n}|${d}`;
  if (!memo.has(key)) {
    cv ??= document.createElement('canvas'); cv.width = n; cv.height = n;
    const g = cv.getContext('2d', { willReadFrequently: true }); if (!g) return null;
    g.setTransform(n / 24, 0, 0, n / 24, 0, 0); g.lineWidth = Math.max(1.9, 24 / n); g.lineCap = 'square'; g.lineJoin = 'miter'; g.stroke(new Path2D(d));
    const px = g.getImageData(0, 0, n, n).data;
    memo.set(key, toRuns(n, (x, y) => px[(y * n + x) * 4 + 3] > 112));
  }
  return memo.get(key);
}
