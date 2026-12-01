// A noite: o castelo sob a aurora (Segurança), a feira de lanternas (Planos), as montanhas (Perguntas), a lua cheia na colina (Baixar), as estrelas (Comparação) e a terra em corte.
import { Buf, bayer, clamp, hash, layer, noise } from '../core.js';
import { C, paintSky, sun, moon, nightfall, over, milkyWay, shooting, fireflies, bricks, mountains, hill, hillY, pine, tree, grass, soil, halo, particles, starField, drawStars, cloudField, drawClouds } from '../paint.js';
import { smithSprite, SIZE } from '../smith-sprite.js';

/** Terra em corte com gemas (embaixo do vale, atrás da janela do app). */
export function soilScene(W, H) {
  const bg = layer(W, H, (b) => { soil(b, -8, { seed: 11, dark: H * 0.7 }); for (let i = 0; i < W / 26; i++) { let x = hash(i, 4) * W, y = 0; const n = 10 + hash(i, 5) * 40; for (let k = 0; k < n; k++) { b.px(x, y, '#33244c'); if (k < n * 0.5) b.px(x + 1, y, '#261a3e'); y += 1; x += (hash(i, k) - 0.5) * 2; } } });
  return (g, t) => { g.drawImage(bg, 0, 0); particles(g, Math.round(W * H / 1800), t, 2400, (u, a, c, i) => { const x = hash(i, 51) * W, y = hash(i, 52) * H; return u < 0.16 ? { x, y, c: ['#dccbff', '#d2fff0', '#fff0ae'][i % 3] } : null; }); };
}

const NIGHTSTONE = ['#14123a', '#1f1d52', '#2f2d6c', '#474689', '#6764a6'];
function wall(b, x, y, w, h, seed) { bricks(b, x, y, w, h, NIGHTSTONE, { bw: 9, bh: 5, seed, light: (i) => 0.5 - ((i - x) / w) * 1.2 }); for (let i = 0; i < w; i += 7) b.rect(x + i, y - 4, 4, 4, NIGHTSTONE[3]); b.rect(x, y, w, 1, NIGHTSTONE[4]); }
function spire(b, x, y, w, h) { for (let j = 0; j < h; j++) { const q = Math.round((j / h) * (w / 2)); for (let i = -q; i <= q; i++) b.px(x + i, y - h + j, i < -q * 0.2 ? '#a85a9a' : i < q * 0.4 ? '#7a3f8e' : '#4a2868'); } }
/** O castelo: muralha, torres e janelas acesas sob a lua e a aurora. */
export function castleScene(W, H) {
  const base = H - 20, mx = Math.round(W * 0.5) + 34, my = base - 128, win = [], sky = new Buf(W, H);
  paintSky(sky, ['#0b0922', ...C.night, '#4a5aa0'], { sx: mx, sy: my, reach: 60, lift: 0.36, base: 0.02, span: 0.62 }); moon(sky, mx, my, 26);
  const bg0 = sky.canvas(), bg1 = layer(W, H, (b) => {
    mountains(b, { base: base - 8, seed: 31, lit: 1, peaks: Array.from({ length: 10 }, (_, i) => ({ x: ((i + 0.2) / 9) * W, y: base - 60 - hash(i, 9) * 50 })), tones: ['#17164a', '#1e1c58', '#2c2b72', '#3d3d8a'], snow: ['#4a4a92', '#8a8cc4', '#c4c8e8'], snowDepth: 8, mist: ['#2a2c70', '#353a82'], mistH: 34 });
    hill(b, (x) => hillY(x, base - 10, 8, 60, 3), ['#0f1a44', '#142450', '#1c3360', '#2a4a78'], { depth: 24, rim: '#4a6a9c' });
    const cx = Math.round(W * 0.5), T = (x, w, h, s) => { wall(b, x, base - h, w, h + 8, x); if (s) spire(b, x + Math.floor(w / 2), base - h - 3, w + 6, s); for (let k = 0; k < h / 26; k++) { const wx = x + Math.floor(w / 2) - 1, wy = base - h + 12 + k * 24; b.rect(wx - 1, wy - 1, 5, 8, NIGHTSTONE[0]); b.rect(wx, wy, 3, 6, '#ffbf63'); b.rect(wx, wy, 3, 2, '#fff0ae'); win.push([wx + 1, wy + 3]); } };
    wall(b, 0, base - 30, W, 40, 3); T(cx - 150, 24, 78, 26); T(cx + 126, 24, 78, 26); T(cx - 72, 22, 62, 22); T(cx + 50, 22, 62, 22); T(cx - 28, 56, 92, 0); T(cx - 11, 22, 124, 34); if (W > 420) { T(cx - 218, 22, 58, 20); T(cx + 196, 22, 58, 20); }
    b.each(cx - 13, base - 26, 26, 36, (x, y) => { const u = x - cx + 0.5, v = y - (base - 13); if (v < 0 && u * u + v * v > 168) return null; return (x - cx + 40) % 5 === 0 || (y - base + 60) % 7 === 0 ? '#5a3a2a' : '#1a0f26'; });
    for (let i = 0; i < W / 9; i++) { const x = hash(i, 4) * W; if (Math.abs(x - cx) < 34) continue; pine(b, x, H - 4 - Math.round(hash(i, 6) * 10), 12 + Math.round(hash(i, 5) * 16), ['#0a1030', '#101c40', '#1b3054', '#33557a'], 1); } b.rect(0, H - 5, W, 5, '#0a1030');
  });
  const st = starField(W, H * 0.8, Math.round((W * H) / 520), 12), gl = halo(12, '#ffbf63', 0.55), A = document.createElement('canvas'); A.width = W; A.height = 150; const ag = A.getContext('2d'), au = new Buf(W, 150), aim = new ImageData(new Uint8ClampedArray(au.d.buffer), W, 150); let at = -1;
  return (g, t) => {
    g.drawImage(bg0, 0, 0); drawStars(g, st, t);
    const k = Math.floor(t / 200); if (k !== at) { at = k; au.d.fill(0); const T = t / 5200; for (let x = 0; x < W; x++) for (let q = 0; q < 2; q++) { const y0 = 46 + q * 34 + Math.sin(x / (46 + q * 20) + T * (q ? -1 : 1.3)) * 20 + Math.sin(x / 17 + T * 2) * 5, I = 0.3 + 0.7 * noise(x / 11 + T * (q ? 2 : -3), 4 + q); for (let y = Math.max(0, Math.round(y0 - 46)); y < Math.min(150, y0); y++) { const u = 1 - (y0 - y) / 46; if (u * u * I * 0.85 > bayer(x, y)) au.px(x, y, u > 0.86 ? '#baffd8' : u > 0.6 ? (q ? '#5fd6e0' : '#4fe0a8') : u > 0.35 ? (q ? '#4a8fe0' : '#2aa5a9') : '#6a55c8'); } } ag.putImageData(aim, 0, 0); }
    g.globalAlpha = 0.62; g.drawImage(A, 0, 16); g.globalAlpha = 1; g.drawImage(bg1, 0, 0);
    win.forEach(([x, y], i) => { g.globalAlpha = 0.5 + 0.25 * Math.sin(t / 320 + i * 1.9); g.drawImage(gl, x - 12, y - 12); }); g.globalAlpha = 1;
  };
}

/** A feira noturna: barracas listradas, varal de lanternas de papel e fogos no céu. */
export function marketScene(W, H) {
  const sky = new Buf(W, H); paintSky(sky, ['#070519', '#0d0a28', '#151038', '#20174c', '#2e1f60', '#402a74', '#5a3886', '#7c4a94'], { sx: W / 2, sy: H + 10, reach: 90, lift: 0.46, base: 0, span: 0.5, squash: 0.8 });
  for (let i = 0; i < W / 12; i++) { const x = i * 12 + hash(i, 2) * 8, h = 18 + hash(i, 3) * 34, w = 12 + hash(i, 4) * 12; sky.rect(x, H - 14 - h, w, h, '#150d30'); for (let j = 0; j < 8; j++) sky.rect(x - 2 + j, H - 14 - h - 8 + j * 0 + (8 - j), w + 4 - j * 2, 1, '#22154a'); if (hash(i, 5) > 0.4) { sky.rect(x + 4, H - 8 - h, 3, 4, '#ffbf63'); } if (hash(i, 6) > 0.6) sky.rect(x + 9, H - 2 - h, 3, 4, '#ff8f7a'); }
  sky.rect(0, H - 14, W, 14, '#0f0824'); for (let x = 0; x < W; x++) for (let y = H - 14; y < H; y++) if (hash(Math.floor(x / 5), Math.floor(y / 3)) > 0.6) sky.px(x, y, '#1c1038');
  const bg = sky.canvas(), st = starField(W, H * 0.7, Math.round((W * H) / 900), 4), lamps = [], strings = W < 260 ? 1 : Math.max(2, Math.ceil(H / 190)); // na tela estreita, só o varal de cima: os outros cairiam sobre o texto
  for (let s = 0; s < strings; s++) for (let i = 0; i * 24 < W; i++) { const x = i * 24 + (s % 2) * 12, u = (x % 120) / 120; lamps.push([x, 10 + s * 176 + Math.round(Math.sin(u * Math.PI) * 13), s * 7 + i]); }
  const gl = ['#ff9f66', '#ffdc7e', '#ff86a0', '#6fe0e0'].map((c) => halo(16, c, 0.6)), cols = [['#ff7a3d', '#ffb27a'], ['#ffbf3d', '#fff0ae'], ['#e0487f', '#ff9ab4'], ['#2aa5c9', '#8ff0f0']];
  return (g, t) => {
    g.drawImage(bg, 0, 0); drawStars(g, st, t);
    for (let k = 0; k < 4; k++) { const T = t / 3400 + k * 0.27, n = Math.floor(T), u = T - n, x = W * (0.06 + 0.88 * hash(n, k)), y = H * (0.06 + 0.4 * hash(k, n)), c = cols[(n + k) % 4]; if (u > 0.55) { const q = (u - 0.55) / 0.45; for (let i = 0; i < 26; i++) { const a = (i / 26) * 6.283, r = (10 + 16 * hash(i, n)) * Math.sqrt(q); if (q > 0.7 && hash(i, Math.floor(t / 70)) > 0.5) continue; g.fillStyle = c[i % 2]; g.fillRect(Math.round(x + Math.cos(a) * r), Math.round(y + Math.sin(a) * r + q * q * 8), q < 0.4 ? 2 : 1, q < 0.4 ? 2 : 1); } } else if (u > 0.25) { g.fillStyle = '#fff0ae'; g.fillRect(Math.round(x), Math.round(y + (0.55 - u) * 300), 1, 3); } }
    for (let s = 0; s < strings; s++) { g.fillStyle = '#140d26'; for (let x = 0; x < W; x++) g.fillRect(x, 8 + s * 176 + Math.round(Math.sin(((x % 120) / 120) * Math.PI) * 13), 1, 1); }
    for (const [x, y, i] of lamps) { const k = i % 4, sw = Math.round(Math.sin(t / 800 + i) * 1), a = cols[k]; g.globalAlpha = 0.55 + 0.2 * Math.sin(t / 500 + i * 2); g.drawImage(gl[k], x - 16 + sw, y - 9); g.globalAlpha = 1; g.fillStyle = '#140d26'; g.fillRect(x - 2 + sw, y - 1, 5, 1); g.fillRect(x - 2 + sw, y + 11, 5, 1); g.fillStyle = a[0]; g.fillRect(x - 3 + sw, y, 7, 11); g.fillRect(x - 4 + sw, y + 2, 9, 7); g.fillStyle = a[1]; g.fillRect(x - 1 + sw, y + 1, 3, 9); g.fillRect(x - 3 + sw, y + 4, 1, 3); }
  };
}
/** O toldo listrado de cada barraca (no alto dos cartões de plano). props: { a, b } = cores. */
export function awning(W, H) { return (g, t, p) => { g.clearRect(0, 0, W, H); const sw = 10; for (let x = 0; x < W; x++) { const s = Math.floor(x / sw), e = x % sw, drop = H - 6 + (e < 1 || e > 8 ? 0 : e < 2 || e > 7 ? 2 : 4); for (let y = 0; y < drop; y++) { const light = y < 2 ? 1 : 0; g.fillStyle = y === drop - 1 ? C.ink : s % 2 ? (y > H - 9 ? p.b2 : p.b) : (y > H - 9 ? p.a2 : p.a); if (light) g.fillStyle = C.ink; g.fillRect(x, y, 1, 1); } } }; }

/** As montanhas sob o luar (Perguntas). */
export function peaksScene(W, H) {
  const sky = new Buf(W, H), base = H - 24; paintSky(sky, ['#05041a', '#09082a', '#0f0f3a', '#17184c', '#22255e', '#2f3674', '#42508c', '#5c6ea6'], { sx: W * 0.18, sy: H - 60, reach: 120, lift: 0.4, base: 0, span: 0.5 });
  mountains(sky, { base: H, seed: 41, lit: -1, peaks: Array.from({ length: 9 }, (_, i) => ({ x: ((i + 0.3) / 8) * W, y: base - 30 - hash(i, 9) * 44 })), tones: ['#0d0d34', '#121342', '#202a62', '#36447e'], mist: ['#1c2258', '#2a336e'], mistH: 40 });
  hill(sky, (x) => hillY(x, base + 2, 9, 60, 7), ['#140f3a', '#1a1648', '#241f58', '#34306c'], { depth: 30, rim: '#5a4a88' }); for (let i = 0; i < W / 8; i++) { const x = hash(i, 4) * W; pine(sky, x, H - 2 - Math.round(hash(i, 8) * 14), 10 + Math.round(hash(i, 5) * 14), ['#100c30', '#18123e', '#2a1f56', '#4a3678'], -1); }
  const bg = sky.canvas(), st = starField(W, H * 0.6, Math.round((W * H) / 900), 21), cl = cloudField(W, { n: Math.round(W / 70), y0: H * 0.3, y1: H * 0.82, w0: 50, w1: 130, seed: 9, tones: C.nightCloud.slice(0, 4), lx: -0.4, ly: 0.8, speed: 1.2 });
  return (g, t) => { g.drawImage(bg, 0, 0); drawStars(g, st, t); shooting(g, t, W, H * 0.5); drawClouds(g, cl, W, t); };
}

/** A lua cheia no centro, com raios de luar, e o ferreiro no alto da colina com o martelo erguido. */
export function moonriseScene(W, H) {
  const tall = W < 260, sx = Math.round(W * 0.5), hy = H - 46, sy = hy - 34, sr = tall ? 34 : 48, top = (x) => H - 12 - 34 * Math.exp(-(((x - sx) / (tall ? 56 : 92)) ** 2)) + (noise(x / 14, 4) - 0.5) * 3;
  const sky = new Buf(W, H), cv = document.createElement('canvas'); cv.width = W; cv.height = H; const sg = cv.getContext('2d'), im = new ImageData(new Uint8ClampedArray(sky.d.buffer), W, H), stars = starField(W, H * 0.85, Math.round((W * H) / 460), 41), milky = milkyWay(W, Math.round(H * 0.7), 21, 0.1);
  const front = layer(W, H, (b) => {
    mountains(b, { base: H, seed: 51, lit: (x) => (x < sx ? 1 : -1), peaks: Array.from({ length: 12 }, (_, i) => { const x = (i / 11) * W, d = Math.abs(x - sx) / W; return { x, y: hy + 10 - d * 120 - hash(i, 3) * 18 }; }), tones: ['#101038', '#161848', '#2a3470', '#465698'], snow: ['#39427e', '#93a4d4', '#e6edfd'], snowDepth: 7, mist: ['#232b64', '#364280'], mistH: 34 });
    hill(b, (x) => hillY(x, hy + 22, 8, 50, 8), ['#0a0f30', '#10183e', '#182650', '#284066'], { depth: 24, rim: '#6f8cb8' });
    for (let x = 0; x < W; x++) { const y0 = Math.round(top(x)); for (let y = y0; y < H; y++) b.px(x, y, C.grass[clamp(4 - Math.floor((y - y0) / 6 + bayer(x, y)), 0, 5)]); } for (let i = 0; i < W / 16; i++) { const x = hash(i, 4) * W; if (Math.abs(x - sx) < 64) continue; tree(b, x, Math.round(top(x)) + 3, 5 + Math.round(hash(i, 5) * 6), ['#061426', '#0a2236', '#103648', '#1f565e', '#58989a'], x < sx ? 1 : -1, i + 3, ['#0c0a20', '#15102c', '#20183c']); }
    grass(b, top, C.grass, { seed: 13, tall: 6, density: 0.9, flowers: ['#8fa6ff', '#c9b8ff', '#7fe0d8'] }); for (let x = 0; x < W; x++) if (hash(x, 5) > 0.4) b.px(x, top(x), '#a9d4d4');
  });
  const cl = cloudField(W, { n: Math.round(W / 60) + 2, y0: 6, y1: H * 0.5, w0: 40, w1: 110, seed: 14, tones: C.nightCloud, lx: 0, ly: 0.85, speed: 2 }), smith = smithSprite(), moonCv = layer(sr * 2 + 6, sr * 2 + 6, (b) => moon(b, sr + 3, sr + 3, sr)); let at = -1;
  return (g, t) => {
    const k = Math.floor(t / 150); if (k !== at) { at = k; paintSky(sky, C.moonlit, { sx, sy, reach: tall ? 66 : 104, lift: 0.62, rays: 0.09, t: t * 1.4, base: 0, span: 0.3, squash: 1 }); moon(sky, sx, sy, sr); sg.putImageData(im, 0, 0); }
    g.drawImage(cv, 0, 0); g.globalCompositeOperation = 'lighten'; g.globalAlpha = 0.8; g.drawImage(milky, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; drawStars(g, stars, t); shooting(g, t, W, H * 0.6); g.drawImage(moonCv, sx - sr - 3, sy - sr - 3); drawClouds(g, cl, W, t); g.drawImage(front, 0, 0); fireflies(g, Math.round(W / 12), t, W, H - 60, H - 6);
    g.drawImage(smith({ stage: 5, mood: 'cheer', t }), sx - 34, Math.round(top(sx)) + 3 - SIZE.h);
    particles(g, 50, t, 5200, (u, a, c, i) => ({ x: a * W + Math.sin(u * 5 + i) * 9, y: H - 10 - u * H * 0.8 * c, c: i % 2 ? '#cfdaf0' : '#7182bf', a: Math.sin(u * Math.PI) * 0.8 }));
  };
}
/** Faixa do rodapé: FORGE em blocos, com o amanhecer dentro das letras. */
const LETTERS = { F: ['11111', '1....', '1111.', '1....', '1....', '1....'], O: ['.111.', '1...1', '1...1', '1...1', '1...1', '.111.'], R: ['1111.', '1...1', '1...1', '1111.', '1..1.', '1...1'], G: ['.1111', '1....', '1....', '1..11', '1...1', '.111.'], E: ['11111', '1....', '1111.', '1....', '1....', '11111'] };
export function wordmark(W, H) {
  const s = Math.max(2, Math.floor(Math.min((W - 8) / 33, (H - 4) / 7))), ox = Math.floor((W - 29 * s) / 2), oy = Math.floor((H - 6 * s) / 2), on = (x, y) => { const i = Math.floor((x - ox) / s), j = Math.floor((y - oy) / s), L = Math.floor(i / 6), q = i % 6; return i >= 0 && j >= 0 && j < 6 && L < 5 && q < 5 && LETTERS['FORGE'[L]][j][q] === '1'; };
  const bg = layer(W, H, (b) => { const e = Math.max(1, Math.round(s / 3)); b.each(0, 0, W, H, (x, y) => { if (on(x, y)) { const u = (y - oy) / (6 * s); return !on(x, y - 1) ? '#fffbe3' : !on(x, y + 1) ? '#7a3f8e' : C.dawn[clamp(Math.floor(11.4 - u * 8 + (bayer(x, y) - 0.5)), 0, 12)]; } for (let k = 1; k <= e; k++) if (on(x, y - k) || on(x - k, y - k) || on(x - 1, y - k + 1)) return '#3a1f66'; return null; }); });
  return (g, t) => { g.clearRect(0, 0, W, H); g.drawImage(bg, 0, 0); const x0 = ((t / 14) % (W * 2.4)) - 30; g.fillStyle = '#ffffff'; g.globalAlpha = 0.65; for (let y = oy; y < oy + 6 * s; y++) for (let k = 0; k < 7; k++) { const x = Math.round(x0 - (y - oy) * 0.6 + k); if (on(x, y) && bayer(x, y) < 0.7) g.fillRect(x, y, 1, 1); } g.globalAlpha = 1; };
}

/** As primeiras estrelas, com uma estrela cadente de vez em quando (Comparação). */
export function starsScene(W, H) {
  const sky = new Buf(W, H); paintSky(sky, ['#0c0a24', '#141038', '#1f1752', '#31226c', '#4a2f80', '#6a3f90'], { sx: W * 0.5, sy: H + 40, reach: 130, lift: 0.4, base: 0.02, span: 0.6 });
  for (let i = 0; i < W * H * 0.006; i++) { const u = hash(i, 3), x = u * W, y = H * 0.75 - u * H * 0.6 + (hash(i, 5) + hash(i, 6) + hash(i, 7) - 1.5) * H * 0.3; sky.px(x, y, ['#4a3f86', '#6a55a8', '#9a86d0'][Math.floor(hash(i, 8) * 3)]); }
  const bg = sky.canvas(), st = starField(W, H, Math.round((W * H) / 420), 17);
  return (g, t) => {
    g.drawImage(bg, 0, 0); drawStars(g, st, t);
    const T = t / 5200, n = Math.floor(T), u = (T - n) * 7; if (u >= 1) return;
    const x = W * hash(n, 2) - u * 70, y = H * 0.5 * hash(n, 3) + u * 34;
    for (let k = 0; k < 16; k++) { g.globalAlpha = 1 - k / 16; g.fillStyle = k < 3 ? '#fffbe3' : '#a98bff'; g.fillRect(Math.round(x + k * 2), Math.round(y - k), 2, 1); }
    g.globalAlpha = 1;
  };
}
