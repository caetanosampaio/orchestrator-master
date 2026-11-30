// A subida de nível do ferreiro: um facho de luz cai sobre ele, um clarão no impacto, um anel no chão, partículas subindo e o número do nível ("NVL" e o dígito grande).
// PURO (sem React, sem DOM), em pixel art: `paintLevelUp` devolve os pixels RGBA de um instante. Fica por cima do desenho do ferreiro, alinhado pelo chão.
// Luz branca e creme, sem cor de fogo. Testado em server/test/smith.test.mjs.
import { W, H } from './smith-frames.js';

/** O desenho é da largura do ferreiro e mais alto: a luz vem de cima. Os últimos H pixels coincidem com o desenho dele. */
export const BEAM = Object.freeze({ w: W, h: H + 64 });
/** Tempos (ms): a luz toca nele em HIT_MS (é quando a roupa nova aparece) e tudo acaba em END_MS. */
export const HIT_MS = 320, END_MS = 3200;
const CX = 27, GROUND = BEAM.h - 3, HEAD = BEAM.h - H + 18;

const GLYPHS = {
  N: ['10001', '11001', '10101', '10011', '10001', '10001', '10001'], V: ['10001', '10001', '10001', '10001', '01010', '01010', '00100'], L: ['10000', '10000', '10000', '10000', '10000', '10000', '11111'],
  0: ['01110', '10001', '10011', '10101', '11001', '10001', '01110'], 1: ['00100', '01100', '00100', '00100', '00100', '00100', '01110'], 2: ['01110', '10001', '00001', '00110', '01000', '10000', '11111'],
  3: ['11110', '00001', '00001', '01110', '00001', '00001', '11110'], 4: ['00010', '00110', '01010', '10010', '11111', '00010', '00010'], 5: ['11111', '10000', '11110', '00001', '00001', '10001', '01110'],
  6: ['00110', '01000', '10000', '11110', '10001', '10001', '01110'], 7: ['11111', '00001', '00010', '00100', '01000', '01000', '01000'], 8: ['01110', '10001', '10001', '01110', '10001', '10001', '01110'], 9: ['01110', '10001', '10001', '01111', '00001', '00010', '01100'],
};
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);
const WHITE = [255, 255, 255], CREAM = [255, 246, 224], SOFT = [214, 220, 232], INK = [16, 16, 18];
const clamp = (v) => Math.min(1, Math.max(0, v)), ease = (v) => 1 - (1 - clamp(v)) ** 3;
const rnd = (a, b) => { const s = Math.sin(a * 91.7 + b * 47.3) * 43758.5453; return s - Math.floor(s); };

/** Um instante da subida de nível: { w, h, data } (RGBA). `level` = o número mostrado (1..99), `t` = ms desde o começo. Antes de 0 e depois de END_MS, vazio. `textOnly` = só o número, sem luz (Animações reduzidas). */
export function paintLevelUp({ level = 1, t = 0, textOnly = false } = {}) {
  const { w, h } = BEAM, data = new Uint8ClampedArray(w * h * 4);
  const put = (x, y, c, a) => {
    const ix = Math.round(x), iy = Math.round(y); if (!(a > 0.01) || ix < 0 || iy < 0 || ix >= w || iy >= h) return;
    const o = (iy * w + ix) * 4, ba = data[o + 3] / 255, al = Math.min(1, a), oa = al + ba * (1 - al);
    for (let k = 0; k < 3; k++) data[o + k] = (c[k] * al + data[o + k] * ba * (1 - al)) / oa;
    data[o + 3] = oa * 255;
  };
  if (!Number.isFinite(t) || t < 0 || t >= END_MS) return { w, h, data };
  const s = t - HIT_MS, out = clamp((END_MS - t) / 500);

  // o facho: cai rápido, abre no impacto e vai afinando até sumir
  const tip = s < 0 ? (GROUND + 6) * (t / HIT_MS) ** 2 : GROUND;
  const strength = s < 0 ? 0.85 : clamp(1 - s / 1700) ** 1.3, half = s < 0 ? 4 : 6 + 9 * Math.exp(-s / 260) + 5 * strength;
  if (!textOnly && strength > 0.01) for (let y = 0; y <= tip; y++) {
    const k = y / GROUND, hw = half * (0.72 + 0.28 * k), top = clamp(k / 0.34);
    for (let x = Math.floor(CX - hw); x <= Math.ceil(CX + hw); x++) {
      const d = Math.abs(x - CX) / hw; if (d >= 1) continue;
      const ray = 0.82 + 0.18 * Math.sin(x * 1.9 + t / 130), v = (1 - d) ** 0.9 * strength * top * ray * (s < 0 && tip - y < 14 ? 1 : 0.8);
      const q = Math.floor(v * 6 + BAYER[(y & 3) * 4 + (x & 3)]) / 6; // degraus com pontilhado: luz de pixel art, sem degradê liso
      put(x, y, d < 0.35 ? WHITE : d < 0.7 ? CREAM : SOFT, q * 0.72);
    }
  }
  if (s >= 0) {
    // o clarão no impacto
    const f = clamp(1 - s / 420);
    if (!textOnly && f > 0) for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const dx = (x - CX) / (14 + 30 * (1 - f)), dy = (y - (GROUND - 13)) / (20 + 18 * (1 - f)), d = dx * dx + dy * dy; if (d < 1) { const v = (1 - d) * f * f; put(x, y, WHITE, Math.floor(v * 7 + BAYER[(y & 3) * 4 + (x & 3)]) / 7); } }
    // o anel no chão
    if (!textOnly) for (const delay of [0, 170]) { const r = (s - delay) / 720; if (r > 0 && r < 1) { const rx = 4 + 22 * ease(r), ry = 1 + 4 * ease(r); for (let a = 0; a < 180; a++) { const th = (a / 180) * Math.PI * 2; put(CX + Math.cos(th) * rx, GROUND + Math.sin(th) * ry, CREAM, 0.5 * (1 - r)); } } }
    // partículas subindo dentro da luz
    if (!textOnly) for (let i = 0; i < 30; i++) { const born = rnd(i, 1) * 1500, life = 700 + rnd(i, 2) * 700, q = (s - born) / life; if (q <= 0 || q >= 1) continue; put(CX + (rnd(i, 3) - 0.5) * 30 + Math.sin(q * 5 + i) * 1.4, GROUND - 2 - q * (34 + rnd(i, 4) * 40), i % 3 ? CREAM : WHITE, (1 - q) * 0.95); }
    // "NVL" e o número, que surgem acima da cabeça
    const a = clamp((s - 120) / 180) * out, lift = Math.round((1 - ease((s - 120) / 320)) * 8) - Math.round(clamp((s - 1900) / 900) * 3);
    if (a > 0) {
      const txt = (str, size, gap, y, color) => {
        const chars = [...str].map((c) => GLYPHS[c]).filter(Boolean), width = chars.length * 5 * size + (chars.length - 1) * gap, x0 = Math.round(CX - width / 2 + 0.5), cells = [];
        chars.forEach((g, n) => g.forEach((row, j) => [...row].forEach((v, i) => { if (v === '1') for (let yy = 0; yy < size; yy++) for (let xx = 0; xx < size; xx++) cells.push([x0 + n * (5 * size + gap) + i * size + xx, y + j * size + yy]); })));
        const solid = new Set(cells.map(([x, yy]) => `${x},${yy}`)), edge = new Set();
        for (const [x, yy] of cells) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) { const k = `${x + dx},${yy + dy}`; if (!solid.has(k)) edge.add(k); }
        for (const k of edge) { const [x, yy] = k.split(',').map(Number); put(x, yy, INK, a * 0.85); }
        for (const [x, yy] of cells) put(x, yy, color, a);
      };
      const n = String(Math.min(99, Math.max(1, Math.round(Number(level) || 1))));
      txt('NVL', 1, 2, HEAD - 38 + lift, SOFT); txt(n, 3, 3, HEAD - 27 + lift, WHITE);
    }
  }
  return { w, h, data };
}
