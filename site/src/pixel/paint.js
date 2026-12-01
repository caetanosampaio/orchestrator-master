// Peças de paisagem usadas por várias cenas: céu com sol e raios, nuvens, montanhas, morros, árvores, relva, terra, pedra, madeira, cristais, fumaça.
import { bayer, clamp, col, hash, layer, noise, noise2, pick, rng } from './core.js';

/** As rampas do mundo (do escuro ao claro). Tudo no site sai daqui. */
export const C = Object.freeze({
  ink: '#140d26',
  dawn: ['#1b1440', '#271a55', '#3a226e', '#56307f', '#7a3f8e', '#a54d93', '#d06288', '#ee7f76', '#ff9f66', '#ffbf63', '#ffdc7e', '#fff0ae', '#fffbe3'],
  day: ['#2f7fcb', '#469adb', '#64b5e8', '#86cdef', '#aadff0', '#cdecec', '#e9f3d8', '#fff6c8', '#fffbe6'],
  dusk: ['#1a1030', '#2b1640', '#45204f', '#6b2c56', '#963f55', '#c25a4c', '#e98345', '#ffb04e', '#ffd98a'],
  night: ['#0c0a24', '#110f33', '#171645', '#1e1f58', '#28306c', '#35467f'],
  grass: ['#06142a', '#0a2238', '#0f3448', '#174c58', '#2a706c', '#58a08a'],
  soil: ['#0a0718', '#120c24', '#1b1230', '#261a3e', '#33244c', '#42305c'],
  /** O céu da noite, do zênite ao clarão da lua. */
  moonlit: ['#05041a', '#080823', '#0d0d31', '#141543', '#1c1f58', '#272c6c', '#374185', '#4f5da2', '#7182bf', '#9eb0d9', '#cfdaf0', '#f1f4ff'],
  nightCloud: ['#101238', '#191d4e', '#2b3270', '#4a5892', '#8292c4'],
  stone: ['#1f1d38', '#2f2e50', '#454668', '#626684', '#878ca4', '#b4b9c8'],
  wood: ['#2a1722', '#42242a', '#613630', '#85503a', '#ad7248', '#d39a5d'],
  fire: ['#5c1524', '#a32a24', '#e0522a', '#ff8a35', '#ffc04f', '#fff0a8'],
  gem: ['#2b1b66', '#4b2fa8', '#7a55e0', '#a98bff', '#dccbff'],
  cyan: ['#0f3560', '#17669a', '#2aa5c9', '#6fe0e0', '#d2fff0'],
  rose: ['#4a1440', '#8a2560', '#d0487f', '#ff86a0', '#ffd0cf'],
});

/** Céu: a rampa desce do alto ao horizonte e é puxada para a luz perto do sol, com raios que giram devagar. Pinta no buffer (redesenhado a cada passo). */
export function paintSky(b, ramp, { h = b.h, sx, sy, reach = 120, lift = 0.5, rays = 0, t = 0, base = 0, span = 1, squash = 1.15, curve = 1.35 }) {
  const n = ramp.length - 1, R = ramp.map(col);
  for (let y = 0; y < h; y++) {
    const v = base + span * Math.pow(y / h, curve);
    for (let x = 0; x < b.w; x++) {
      const dx = x - sx, dy = (y - sy) * squash, d = Math.sqrt(dx * dx + dy * dy);
      let k = v + lift * Math.exp(-d / reach);
      if (rays) { const a = Math.atan2(dy, dx), s = Math.sin(a * 11 + t * 0.00022) + Math.sin(a * 17 - t * 0.00015 + 1.7); if (s > 0.3) k += rays * (s - 0.3) * Math.exp(-d / (reach * 2.1)); }
      const i = Math.floor(k * n + 0.5 + (bayer(x, y) - 0.5) * 0.9);
      b.d[y * b.w + x] = R[i < 0 ? 0 : i > n ? n : i];
    }
  }
  return b;
}
/** Disco do sol (ou da lua) em degraus, com a borda pontilhada. */
export const sun = (b, x, y, r, tones = ['#fffbe3', '#fff0ae', '#ffdc7e']) => b.each(x - r - 2, y - r - 2, r * 2 + 5, r * 2 + 5, (i, j) => {
  const d = Math.hypot(i - x, j - y); if (d > r + 0.4) return null;
  return d > r - 2.2 && bayer(i, j) > 0.45 ? tones[2] : d > r - 5 ? tones[1] : tones[0];
});

/** Uma nuvem cúmulo: bolhas sobre uma base reta, acesas do lado da luz (lx, ly). `tones` = da sombra ao brilho. */
export function cloud(w, h, seed, tones, lx = 0.6, ly = -0.8) {
  return layer(w, h, (b) => {
    const r = rng(seed), bubbles = [], n = Math.max(4, Math.round(w / 7));
    for (let i = 0; i < n; i++) { const u = (i + 0.5) / n, env = Math.sin(u * Math.PI), rad = Math.max(2, (0.2 + 0.3 * r()) * h * (0.45 + env * 0.8)); bubbles.push([u * (w - 8) + 4 + (r() - 0.5) * 4, h - 2 - rad * 0.55 - env * h * 0.38 * r(), rad]); }
    b.each(0, 0, w, h - 1, (x, y) => {
      let best = -9, inside = false;
      for (const [cx, cy, rad] of bubbles) { const dx = (x - cx) / rad, dy = (y - cy) / rad, q = dx * dx + dy * dy; if (q > 1) continue; inside = true; const l = dx * lx + dy * ly + (1 - q) * 0.25; if (l > best) best = l; }
      if (!inside) return null;
      return tones[clamp(Math.floor((best * 0.5 + 0.42 + (ly < 0 ? -(y / h) : y / h - 1) * 0.2 + 0.1) * tones.length + (bayer(x, y) - 0.5) * 0.7), 0, tones.length - 1)];
    });
    b.each(3, h - 1, w - 6, 1, (x) => (b.get(x, h - 2) ? tones[ly < 0 ? 0 : tones.length - 1] : null));
  });
}
/** Um campo de nuvens que deriva e dá a volta na tela. */
export function cloudField(W, { n, y0, y1, w0, w1, seed, tones, lx, ly, speed }) {
  const r = rng(seed);
  return Array.from({ length: n }, (_, i) => { const w = Math.round(w0 + r() * (w1 - w0)), h = Math.max(6, Math.round(w * (0.22 + r() * 0.1))); return { img: cloud(w, h, seed * 31 + i, tones, lx, ly), w, x: (i + r() * 0.8) * ((W + w1) / n), y: Math.round(y0 + r() * (y1 - y0)), v: speed * (0.6 + r() * 0.8) }; });
}
export function drawClouds(g, list, W, t) { for (const c of list) { const span = W + c.w + 20, x = ((c.x + (t / 1000) * c.v) % span + span) % span - c.w; g.drawImage(c.img, Math.round(x), c.y); } }

/** Cadeia de montanhas com face clara e escura, neve e névoa na base. `lit` = -1 (luz da esquerda), 1 (da direita) ou função do x do pico. */
export function mountains(b, { base, peaks, tones, snow = null, snowDepth = 10, mist = null, mistH = 24, seed = 1, lit = 1 }) {
  b.each(0, 0, b.w, base, (x, y) => {
    let top = base, who = null;
    for (const p of peaks) { const yy = p.y + Math.abs(x - p.x) / ((x < p.x ? p.l : p.r) ?? 1) + (noise(x / 5, seed + Math.round(p.x)) - 0.5) * 6 + (noise(x / 1.7, seed) - 0.5) * 2; top = Math.min(top, yy); if (y >= yy) who = p; } // quem vem depois na lista fica na frente (as encostas se cruzam)
    if (!who || y < top) return null;
    const L = typeof lit === 'function' ? lit(who.x) : lit, depth = y - who.y, pid = Math.round(who.x);
    const ridge = who.x + (noise(depth / 6, seed + pid * 3) - 0.5) * (6 + depth * 0.35) + L * depth * 0.12;
    const side = (x - ridge) * L, spur = Math.sin((x + y * 0.7 * -L) / (4 + (Math.abs(pid) % 3)) + noise(y / 9, seed) * 5);
    if (snow && depth < snowDepth + noise(x / 2.2, seed + 9) * snowDepth * 0.9 - Math.abs(x - who.x) * 0.06) return snow[side > 0 ? (spur > 0.2 ? 2 : 1) : 0];
    if (mist) { const m = clamp((y - (base - mistH)) / mistH); if (m > bayer(x, y)) return mist[clamp(Math.floor(m * mist.length), 0, mist.length - 1)]; }
    const k = side > 0 ? 2 + (spur > 0.35 ? 1 : 0) : spur > 0.55 ? 1 : 0;
    return tones[clamp(k + (bayer(x, y) > 0.82 ? (side > 0 ? -1 : 1) : 0), 0, tones.length - 1)];
  });
}
/** Perfil de morro (soma de ondas). */
export const hillY = (x, y0, amp, len, seed) => y0 + (noise(x / len, seed) - 0.5) * amp * 2 + (noise(x / (len / 3.1), seed + 5) - 0.5) * amp * 0.5;
/** Morro cheio: um fio de luz no alto e a massa escurecendo para baixo. */
export function hill(b, f, tones, { to = b.h, depth = 40, rim = null, seed = 3, fleck = 0.05 } = {}) {
  const n = tones.length - 1;
  for (let x = 0; x < b.w; x++) {
    const y0 = Math.round(f(x));
    for (let y = Math.max(0, y0); y < to; y++) { let k = clamp(Math.floor((1 - clamp((y - y0) / depth)) * n + 0.5 + (bayer(x, y) - 0.5)), 0, n); if (hash(x, y + seed) < fleck) k = clamp(k + (hash(y, x) > 0.5 ? 1 : -1), 0, n); b.px(x, y, rim && y === y0 ? rim : tones[k]); }
  }
}
/** Pinheiro em camadas, com o lado da luz mais claro. `tones` = [sombra, meio, luz, brilho]. */
export function pine(b, x, y, h, tones, lit = 1) {
  const tiers = Math.max(2, Math.round(h / 5)), w = h * 0.44;
  b.rect(x, y - 2, h > 14 ? 2 : 1, 3, '#2a1722');
  for (let j = 0; j < h - 2; j++) {
    const u = j / (h - 2), tier = (u * tiers) % 1, half = Math.round((u * 0.72 + tier * 0.34) * w * 0.5);
    for (let i = -half; i <= half; i++) { const s = (i / (half + 0.6)) * lit, k = s > 0.35 ? 2 : s > -0.25 ? 1 : 0; b.px(x + i, y - h + j, tones[clamp(k + (tier > 0.8 ? -1 : 0) + (bayer(x + i, j) > 0.85 ? 1 : 0), 0, tones.length - 1)]); }
  }
}
/** Árvore de copa redonda. */
export function tree(b, x, y, r, tones, lit = 1, seed = 1, trunk = ['#42242a', '#613630', '#85503a']) {
  const th = Math.round(r * 1.3);
  for (let j = 0; j < th; j++) { const w = Math.max(1, Math.round(r * 0.16)) + (j < 3 ? 1 : 0); for (let i = -w; i <= w; i++) b.px(x + i, y - j, trunk[i * lit > 0 ? 2 : i === 0 ? 1 : 0]); }
  const rand = rng(seed), blobs = [];
  for (let k = 0; k < 11; k++) { const a = rand() * Math.PI * 2, d = rand() * r * 0.8; blobs.push([x + Math.cos(a) * d * 1.15, y - th - r * 0.45 + Math.sin(a) * d * 0.7, r * (0.36 + rand() * 0.28)]); }
  b.each(x - r * 2, y - th - r * 2, r * 4, r * 3.4, (i, j) => {
    let best = null;
    for (const [cx, cy, rr] of blobs) { const dx = (i - cx) / rr, dy = (j - cy) / rr, q = dx * dx + dy * dy; if (q > 1 - hash(i, j) * 0.18) continue; const l = dx * lit * 0.55 - dy * 0.75 + (1 - q) * 0.15; if (best === null || l > best) best = l; }
    return best === null ? null : tones[clamp(Math.floor((best * 0.5 + 0.45) * tones.length + (bayer(i, j) - 0.5) * 1.1), 0, tones.length - 1)];
  });
}
/** Relva em cima de um perfil: tufos, lâminas e flores. */
export function grass(b, f, tones, { x0 = 0, x1 = b.w, seed = 7, tall = 4, flowers = ['#ffdc7e', '#ff8fa8', '#fff1d0', '#a98bff'], density = 0.5 } = {}) {
  const n = tones.length - 1;
  for (let x = x0; x < x1; x++) {
    const y = Math.round(f(x)); b.px(x, y, tones[n - 1]);
    if (hash(x, seed) < density) { const h = 1 + Math.floor(hash(x, seed + 1) * tall * (0.4 + noise(x / 9, seed))); for (let k = 1; k <= h; k++) b.px(x + (k > 2 && hash(x, seed + 2) > 0.5 ? 1 : 0), y - k, tones[clamp(n - Math.floor(hash(x, k) * 3), 0, n)]); }
    if (flowers && hash(x, seed + 3) < 0.035) { const c = flowers[Math.floor(hash(x, seed + 4) * flowers.length)], h = 3 + Math.floor(hash(x, seed + 5) * 3); b.rect(x, y - h, 1, h, tones[1]); b.px(x - 1, y - h, c); b.px(x + 1, y - h, c); b.px(x, y - h - 1, c); b.px(x, y - h, '#ff9f46'); b.px(x, y - h + 1, c); }
  }
}
export function gem(b, x, y, s, t) { x = Math.round(x); y = Math.round(y); for (let v = -s; v <= s; v++) for (let u = -s; u <= s; u++) if (Math.abs(u) + Math.abs(v) <= s) b.px(x + u, y + v, t[u < 0 ? (v < 0 ? 4 : 2) : v < 0 ? 3 : 1]); }
/** Terra em corte: camadas, pedras e gemas. `y0` = onde começa (número ou função de x). */
export function soil(b, y0, { to = b.h, seed = 11, tones = C.soil, gems = true, dark = 220 } = {}) {
  const top = typeof y0 === 'function' ? y0 : () => y0, r = rng(seed);
  for (let x = 0; x < b.w; x++) { const t0 = Math.round(top(x)); for (let y = Math.max(0, t0); y < to; y++) { const d = y - t0; b.px(x, y, pick(tones, 0.74 - clamp(d / dark) * 0.66 + (noise2(x / 14, y / 5, seed) - 0.5) * 0.28, x, y, 0.9)); } }
  const area = b.w * Math.max(0, to - top(b.w / 2));
  for (let i = 0; i < area / 560; i++) {
    const x = r() * b.w, t0 = top(x), y = t0 + 8 + r() * (to - t0 - 10), q = 1 + r() * 3.2, w = q * (1 + r() * 0.8), a = clamp((y - t0) / dark) > 0.5 ? ['#130d26', '#1e1638', '#2c224c'] : ['#1c1432', '#2c2148', '#40325e'];
    b.each(x - w, y - q, w * 2 + 1, q * 2 + 1, (i2, j2) => { const u = (i2 - x) / w, v = (j2 - y) / q; return u * u + v * v > 1 ? null : a[v < -0.25 && u < 0.4 ? 2 : v > 0.35 ? 0 : 1]; });
  }
  if (gems) for (let i = 0; i < area / 3600; i++) { const x = r() * b.w, t0 = top(x); gem(b, x, t0 + 16 + r() * (to - t0 - 24), 2 + Math.floor(r() * 2), [C.gem, C.cyan, C.fire.slice(1)][Math.floor(r() * 3)]); }
}
/** Parede de pedra ou tijolo. `light(x, y)` soma degraus de luz. */
export function bricks(b, x, y, w, h, t, { bw = 10, bh = 5, seed = 1, light = null } = {}) {
  b.each(x, y, w, h, (i, j) => {
    const row = Math.floor((j - y) / bh), u = i - x + (row % 2 ? Math.floor(bw / 2) : 0), ex = u % bw, ey = (j - y) % bh;
    let k = 2 + Math.floor((hash(Math.floor(u / bw) + row * 31, seed) - 0.4) * 2.4);
    if (ex < 1 || ey < 1) k = 0; else if (ey === 1 || ex === 1) k += 1; else if (ey === bh - 1) k -= 1;
    if (hash(i, j + seed) > 0.95) k -= 1;
    if (light) k += light(i, j) + (bayer(i, j) - 0.5);
    return t[clamp(Math.round(k), 0, t.length - 1)];
  });
}
/** Tábuas (dir 'h' deitadas, 'v' em pé). */
export function planks(b, x, y, w, h, t, { size = 7, dir = 'h', seed = 1, light = null } = {}) {
  b.each(x, y, w, h, (i, j) => {
    const u = dir === 'h' ? j - y : i - x, v = dir === 'h' ? i : j, p = Math.floor(u / size), e = u % size;
    let k = 2 + (hash(p, seed) > 0.5 ? 1 : 0);
    if (e === 0) k = 0; else if (e === 1) k += 1; else if (noise(v / 11 + p * 7, seed + e) > 0.72) k -= 1;
    if ((v + Math.floor(hash(p, seed + 2) * 60)) % 64 === 0) k = 0;
    if (light) k += light(i, j) + (bayer(i, j) - 0.5);
    return t[clamp(Math.round(k), 0, t.length - 1)];
  });
}
/** Cristal facetado com a base em (x, y), inclinado por `lean`. `down` = pendurado. */
export function crystal(b, x, y, h, w, lean, t, down = false) {
  for (let j = 0; j < h; j++) {
    const u = j / h, half = Math.round(Math.max(0, u > 0.7 ? (w * (1 - u)) / 0.3 : w)), cx = Math.round(x + lean * j);
    for (let i = -half; i <= half; i++) { const s = i / (half + 0.5); let k = s < -0.35 ? 3 : s < 0.15 ? 2 : 1; if (u > 0.7 && s < 0.1) k = 4; if (s > 0.72) k = 0; b.px(cx + i, down ? y + j : y - j, t[clamp(k + (bayer(cx + i, j) > 0.92 ? 1 : 0), 0, t.length - 1)]); }
  }
}
export const starField = (W, H, n, seed) => { const r = rng(seed); return Array.from({ length: n }, () => ({ x: Math.floor(r() * W), y: Math.floor(Math.pow(r(), 1.2) * H), p: r() * 6.28, s: 0.4 + r() * 1.6, big: r() > 0.93, c: ['#fff1d0', '#cfd8ff', '#ffd9ec', '#9fe8ff'][Math.floor(r() * 4)] })); };
export function drawStars(g, list, t) {
  for (const s of list) { const a = 0.45 + 0.55 * Math.sin((t / 700) * s.s + s.p); if (a < 0.12) continue; g.globalAlpha = Math.max(0.25, Math.round(clamp(a) * 4) / 4); g.fillStyle = s.c; g.fillRect(s.x, s.y, 1, 1); if (s.big && a > 0.55) { g.fillRect(s.x - 1, s.y, 3, 1); g.fillRect(s.x, s.y - 1, 1, 3); } }
  g.globalAlpha = 1;
}
/** Partículas sem estado: cada uma vive em ciclos e sai só do tempo `t`. f(u, r1, r2, i) -> { x, y, c, a?, s? } ou null. */
export function particles(g, n, t, life, f) {
  for (let i = 0; i < n; i++) { const T = t / life + hash(i, 91), cyc = Math.floor(T), p = f(T - cyc, hash(i, cyc), hash(cyc + 13, i + 7), i); if (!p) continue; g.globalAlpha = p.a ?? 1; g.fillStyle = p.c; g.fillRect(Math.round(p.x), Math.round(p.y), p.s ?? 1, p.s ?? 1); }
  g.globalAlpha = 1;
}
/** Fumaça: bolhas que sobem, se abrem e clareiam. */
export function smoke(g, x, y, t, { n = 12, rise = 60, drift = 26, r = 5, tones = ['#fff1d0', '#f3c4b4', '#c78fa8'], life = 5200 } = {}) {
  for (let i = 0; i < n; i++) {
    const u = (t / life + i / n) % 1, k = hash(i, 5), rr = Math.max(1, Math.round((0.3 + u) * r * (0.7 + k * 0.5))), px = Math.round(x + u * drift + Math.sin(u * 6 + i) * 3), py = Math.round(y - u * rise);
    g.fillStyle = tones[Math.min(tones.length - 1, Math.floor(u * tones.length + k * 0.6))]; g.globalAlpha = u < 0.5 ? 0.9 : u < 0.8 ? 0.6 : 0.3;
    for (let j = -rr; j <= rr; j++) { const w = Math.floor(Math.sqrt(rr * rr - j * j)); g.fillRect(px - w, py + j, w * 2 + 1, 1); }
  }
  g.globalAlpha = 1;
}
/** Brilho redondo pontilhado (fogo, lanterna, cristal), pré-pintado. */
export const halo = (r, color, strength = 0.8, squash = 1) => layer(r * 2, Math.round(r * 2 * squash), (b) => b.each(0, 0, b.w, b.h, (x, y) => { const d = Math.hypot((x - r) / r, (y - r * squash) / (r * squash)); return (1 - d) * strength > bayer(x, y) ? color : null; }));

/** A lua: disco em degraus com crateras. `r` = raio. */
export function moon(b, x, y, r, tones = ['#fffdf2', '#eef0fb', '#c9d2ec'], crater = '#d6dcf0') {
  sun(b, x, y, r, tones);
  for (const [u, v, q] of [[-0.35, -0.3, 0.2], [0.34, 0.12, 0.16], [-0.12, 0.42, 0.13], [0.22, -0.46, 0.1], [-0.55, 0.22, 0.08], [0.05, 0.02, 0.07]]) b.disc(x + u * r, y + v * r, Math.max(1.5, q * r), crater);
}
/** As cores que continuam acesas à noite: janelas, fogo, lanternas, ouro. */
const LIT = ['#ffdc7e', '#fff0ae', '#ffbf63', '#ffb648', '#ff9f46', '#f0b46a', ...C.fire.slice(1)];
/** Anoitece o que já está pintado: escurece, puxa para o azul do luar e deixa acesas só as cores de LIT (`lit` = outras). `k` = quanto de luz sobra. */
export function nightfall(b, { k = 1, lit = LIT, tint = [0.3, 0.34, 0.5], blue = 16 } = {}) {
  const keep = new Set(lit.map(col)), memo = new Map(), d = b.d;
  for (let i = 0; i < d.length; i++) {
    const c = d[i]; if (!c || keep.has(c)) continue;
    let v = memo.get(c);
    if (v === undefined) { const r = c & 255, g = (c >> 8) & 255, l = (c >> 16) & 255, L = 0.3 * r + 0.59 * g + 0.11 * l, f = (a, t, m) => Math.min(255, Math.round((a * t + L * m) * k)); v = ((255 << 24) | (Math.min(255, f(l, tint[2], 0.2) + blue) << 16) | (f(g, tint[1], 0.08) << 8) | f(r, tint[0], 0.06)) >>> 0; memo.set(c, v); }
    d[i] = v;
  }
  return b;
}
/** Pinta `src` por cima de `dst` (mesmo tamanho), onde houver pixel. */
export const over = (dst, src) => { for (let i = 0; i < src.d.length; i++) if (src.d[i]) dst.d[i] = src.d[i]; return dst; };
/** Vaga-lumes: acendem, passeiam e apagam. */
export function fireflies(g, n, t, W, y0, y1) { for (let i = 0; i < n; i++) { const a = Math.sin(t / 900 + i * 2.4); if (a < -0.1) continue; const x = Math.round((hash(i, 71) * W + Math.sin(t / 2600 + i) * 16 + W) % W), y = Math.round(y0 + hash(i, 72) * (y1 - y0) + Math.sin(t / 1900 + i * 1.7) * 7); g.globalAlpha = 0.18 * Math.max(0, a); g.fillStyle = '#d8ff8a'; g.fillRect(x - 1, y - 1, 3, 3); g.globalAlpha = Math.min(1, 0.4 + a); g.fillStyle = a > 0.6 ? '#fbffd0' : '#c8f070'; g.fillRect(x, y, 1, 1); } g.globalAlpha = 1; }
/** A via láctea: um véu de pó de estrelas em diagonal, num canvas transparente. */
export const milkyWay = (W, H, seed = 3, x0 = 0.1, slope = -0.55) => layer(W, H, (b) => b.each(0, 0, W, H, (x, y) => { const c = H * 0.5 + (x - W * (x0 + 0.4)) * slope + (noise(x / 26, seed) - 0.5) * 34, d = Math.abs(y - c) / (H * 0.24 + noise(x / 40, seed + 4) * 18), v = Math.max(0, 1 - d) ** 1.6 * (0.28 + 0.6 * noise2(x / 13, y / 10, seed)); if (v < bayer(x, y) * 1.15) return null; return v > 0.62 ? '#5a5aa0' : v > 0.4 ? '#3a3a80' : '#22225c'; }));
/** Uma estrela cadente de vez em quando. */
export function shooting(g, t, W, H, every = 6200) { const T = t / every, n = Math.floor(T), u = (T - n) * 8; if (u >= 1) return; const x = W * (0.3 + 0.7 * hash(n, 2)) - u * 80, y = H * 0.4 * hash(n, 3) + u * 36; for (let k = 0; k < 18; k++) { g.globalAlpha = 1 - k / 18; g.fillStyle = k < 3 ? '#fffbe3' : '#a9b8ff'; g.fillRect(Math.round(x + k * 2), Math.round(y - k * 0.9), 2, 1); } g.globalAlpha = 1; }
