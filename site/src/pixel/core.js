// Motor de pixel art do app e do site (que o importa por @forge/pixel): um buffer RGBA em resolução lógica, com pontilhado (Bayer), formas, texturas e sprites de texto.
// PURO (sem React): as cenas (scenes/*.js) pintam as camadas paradas uma vez e só compõem o que se mexe a cada quadro. Determinístico: a mesma semente dá o mesmo desenho.

/** '#rrggbb' -> Uint32 na ordem do ImageData (ABGR em little-endian). */
export const rgb = (h) => { const n = parseInt(h.slice(1), 16); return ((255 << 24) | ((n & 255) << 16) | (n & 0xff00) | (n >> 16)) >>> 0; };
const memo = new Map();
export const col = (c) => { if (typeof c === 'number') return c; let v = memo.get(c); if (v === undefined) { v = rgb(c); memo.set(c, v); } return v; };

/** Ruído estável em [0, 1). */
export const hash = (x, y = 0) => { let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263)) ^ 0x5bd1e995; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
export function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
/** Ruído suave em uma e em duas dimensões, em [0, 1]. */
export const noise = (x, seed = 0) => { const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f); return hash(i, seed) * (1 - u) + hash(i + 1, seed) * u; };
export const noise2 = (x, y, seed = 0) => {
  const i = Math.floor(x), j = Math.floor(y), f = x - i, v = y - j, a = f * f * (3 - 2 * f), b = v * v * (3 - 2 * v), h = (p, q) => hash(p + q * 157, seed + q);
  return (h(i, j) * (1 - a) + h(i + 1, j) * a) * (1 - b) + (h(i, j + 1) * (1 - a) + h(i + 1, j + 1) * a) * b;
};

const B8 = [0, 32, 8, 40, 2, 34, 10, 42, 48, 16, 56, 24, 50, 18, 58, 26, 12, 44, 4, 36, 14, 46, 6, 38, 60, 28, 52, 20, 62, 30, 54, 22, 3, 35, 11, 43, 1, 33, 9, 41, 51, 19, 59, 27, 49, 17, 57, 25, 15, 47, 7, 39, 13, 45, 5, 37, 63, 31, 55, 23, 61, 29, 53, 21];
/** Limiar do pontilhado 8x8, em (0, 1). */
export const bayer = (x, y) => (B8[((y & 7) << 3) | (x & 7)] + 0.5) / 64;
export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
/** Cor da rampa em t (0..1), pontilhada. `soft` = largura do pontilhado entre degraus (0 = faixas secas). */
export const pick = (ramp, t, x, y, soft = 0.8) => ramp[clamp(Math.floor(clamp(t) * (ramp.length - 1) + 0.5 + (bayer(x, y) - 0.5) * soft), 0, ramp.length - 1)];

export class Buf {
  constructor(w, h) { this.w = Math.max(1, w | 0); this.h = Math.max(1, h | 0); this.d = new Uint32Array(this.w * this.h); }
  px(x, y, c) { x = Math.floor(x); y = Math.floor(y); if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.d[y * this.w + x] = col(c); }
  get(x, y) { x |= 0; y |= 0; return x >= 0 && y >= 0 && x < this.w && y < this.h ? this.d[y * this.w + x] : 0; }
  rect(x, y, w, h, c) {
    x = Math.round(x); y = Math.round(y); w = Math.round(w); h = Math.round(h); c = col(c);
    const x0 = Math.max(0, x), x1 = Math.min(this.w, x + w), y1 = Math.min(this.h, y + h);
    for (let j = Math.max(0, y); j < y1; j++) if (x1 > x0) this.d.fill(c, j * this.w + x0, j * this.w + x1);
    return this;
  }
  /** Pinta pixel a pixel: f(x, y) devolve a cor ou null (deixa como está). */
  each(x, y, w, h, f) {
    const x0 = Math.max(0, Math.round(x)), x1 = Math.min(this.w, Math.round(x + w)), y1 = Math.min(this.h, Math.round(y + h));
    for (let j = Math.max(0, Math.round(y)); j < y1; j++) for (let i = x0; i < x1; i++) { const c = f(i, j); if (c !== null && c !== undefined) this.d[j * this.w + i] = col(c); }
    return this;
  }
  disc(cx, cy, r, c) { const R = Math.ceil(r); for (let y = -R; y <= R; y++) for (let x = -R; x <= R; x++) if (x * x + y * y <= r * r + r * 0.6) this.px(cx + x, cy + y, c); return this; }
  line(x0, y0, x1, y1, c) {
    x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
    const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1; let e = dx + dy;
    for (;;) { this.px(x0, y0, c); if (x0 === x1 && y0 === y1) return this; const e2 = 2 * e; if (e2 >= dy) { e += dy; x0 += sx; } if (e2 <= dx) { e += dx; y0 += sy; } }
  }
  /** Sprite de texto: uma string por linha; `pal` = letra -> cor ("." ou letra sem cor = vazio). */
  sprite(rows, pal, x, y, flip = false) { rows.forEach((r, j) => { for (let i = 0; i < r.length; i++) { const c = pal[r[i]]; if (c) this.px(x + (flip ? r.length - 1 - i : i), y + j, c); } }); return this; }
  canvas() { const c = document.createElement('canvas'); c.width = this.w; c.height = this.h; c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(this.d.buffer), this.w, this.h), 0, 0); return c; }
}
/** Pinta num buffer próprio e devolve o canvas pronto para compor. */
export const layer = (w, h, f) => { const b = new Buf(w, h); f(b); return b.canvas(); };
