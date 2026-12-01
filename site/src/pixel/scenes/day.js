// A campina à noite (fundo de "Como funciona") e o caminho do pedido, com cinco lugares de janelas acesas e o ferreiro andando de um para o outro.
import { Buf, bayer, clamp, hash, layer, noise } from '../core.js';
import { C, paintSky, moon, cloudField, drawClouds, drawStars, starField, milkyWay, shooting, fireflies, nightfall, over, mountains, hill, hillY, pine, tree, grass, bricks, smoke, particles } from '../paint.js';
import { smithSprite, MINI } from '../smith-sprite.js';

const PINES = ['#1c5a56', '#2a7a5c', '#4fa45a', '#9ccf66'];

export function meadowScene(W, H) {
  const base = H - 66, sky = new Buf(W, H), land = new Buf(W, H), mx = Math.round(W * 0.86), my = 46;
  paintSky(sky, C.moonlit, { sx: mx, sy: my, reach: 58, lift: 0.42, rays: 0.04, t: 900, base: 0.02, span: 0.36 });
  mountains(land, { base, seed: 21, lit: 1, peaks: Array.from({ length: 12 }, (_, i) => ({ x: ((i + 0.3) / 11) * W, y: base - 70 - hash(i, 6) * 54, l: 1, r: 1.1 })), tones: ['#26345c', '#304068', '#566a94', '#7486ae'], snow: ['#6a7aa0', '#ccd6ea', '#ffffff'], snowDepth: 12, mist: ['#44567e', '#5a6c90'], mistH: 46 });
  hill(land, (x) => hillY(x, base - 8, 18, 90, 4), ['#3f9a72', '#58b078', '#7fc884', '#a9dc92'], { depth: 44, rim: '#d8f0a6', seed: 5 });
  for (let i = 0; i < W * 0.16; i++) { const x = Math.round(hash(i, 8) * W); pine(land, x, Math.round(hillY(x, base - 8, 18, 90, 4)) + 4 + Math.round(hash(i, 2) * 16), 10 + Math.round(hash(i, 4) * 12), PINES, 1); }
  const f2 = (x) => hillY(x, base + 30, 14, 70, 9);
  hill(land, f2, ['#256b4e', '#36894f', '#57a854', '#86c75c'], { depth: 40, rim: '#cbe37a', seed: 8 });
  for (let i = 0; i < W / 60; i++) { const x = Math.round((i + 0.2 + hash(i, 3) * 0.6) * 60); tree(land, x, Math.round(f2(x)) + 8, 7 + Math.round(hash(i, 12) * 6), ['#1d5646', '#2f7a49', '#54a04d', '#8cc557', '#d8ee8e'], 1, i + 2); }
  nightfall(land, { k: 0.92 });
  grass(land, () => H - 6, C.grass, { seed: 31, tall: 6, density: 0.9, flowers: ['#8fa6ff', '#c9b8ff', '#7fe0d8'] }); land.rect(0, H - 6, W, 6, C.grass[1]);
  const bg = sky.canvas(), fg = land.canvas(), moonCv = layer(52, 52, (b) => moon(b, 26, 26, 20)), stars = starField(W, base, Math.round((W * base) / 480), 13), milky = milkyWay(W, Math.round(base * 0.8), 8, 0.05);
  const clouds = cloudField(W, { n: Math.round(W / 46), y0: H * 0.3, y1: H * 0.8, w0: 30, w1: 100, seed: 6, tones: C.nightCloud.slice(0, 4), lx: 0.5, ly: -0.7, speed: 1.8 });
  return (g, t) => { g.drawImage(bg, 0, 0); g.globalCompositeOperation = 'lighten'; g.globalAlpha = 0.8; g.drawImage(milky, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; drawStars(g, stars, t); shooting(g, t, W, H); g.drawImage(moonCv, mx - 26, my - 26); drawClouds(g, clouds, W, t); g.drawImage(fg, 0, 0); fireflies(g, Math.round(W / 12), t, W, base - 4, H - 8); };
}

// ---------- o caminho do pedido ----------
const roof = (b, x, y, w, h, t) => { for (let j = 0; j < h; j++) { const o = Math.round((1 - j / h) * (w / 2 - 1)); for (let i = o; i < w - o; i++) b.px(x + i, y + j, t[clamp((i > w * 0.5 ? 2 : 1) + (j % 3 === 2 ? -1 : 0) + (hash(i, j) > 0.85 ? 1 : 0), 0, t.length - 1)]); } };
const RED = ['#6e2440', '#a83a4c', '#d9604f', '#ff9a66'], BLUE = ['#22346e', '#35539e', '#4f7fcb', '#86b8ec'];
const tower = (b, x, y, w, h, t = C.stone.slice(1)) => { bricks(b, x, y - h, w, h, t, { bw: 6, bh: 4, seed: x, light: (i) => (i - x) / w * 1.8 - 0.4 }); for (let i = 0; i < w + 2; i += 4) b.rect(x - 1 + i, y - h - 3, 2, 3, t[4]); b.rect(x - 1, y - h, w + 2, 2, t[3]); };
const PLACES = [
  (b, x, y) => { // a aldeia e o quadro de pedidos
    b.rect(x - 20, y - 15, 26, 15, '#f3dcae'); b.rect(x - 20, y - 15, 7, 15, '#cfa678'); for (const i of [-20, -8, 4]) b.rect(x + i, y - 15, 2, 15, C.wood[2]); b.rect(x - 20, y - 8, 26, 1, C.wood[2]); roof(b, x - 24, y - 30, 34, 16, RED);
    b.rect(x - 15, y - 13, 5, 4, '#ffdc7e'); b.rect(x - 4, y - 9, 6, 9, C.wood[1]); b.px(x, y - 5, '#ffdc7e');
    b.rect(x + 12, y - 16, 2, 16, C.wood[1]); b.rect(x + 23, y - 16, 2, 16, C.wood[1]); b.rect(x + 10, y - 20, 17, 12, C.wood[4]); b.rect(x + 10, y - 20, 17, 1, C.wood[5]); b.rect(x + 12, y - 18, 8, 8, '#fff1d0'); b.rect(x + 13, y - 16, 6, 1, C.wood[3]); b.rect(x + 13, y - 14, 5, 1, C.wood[3]); b.rect(x + 22, y - 17, 3, 4, '#ffdc7e');
  },
  (b, x, y) => { // o portão: nada passa sem o seu sinal
    tower(b, x - 22, y, 12, 32); tower(b, x + 10, y, 12, 32); bricks(b, x - 10, y - 26, 20, 26, C.stone.slice(1), { bw: 6, bh: 4, seed: 4 });
    for (let j = 0; j < 19; j++) for (let i = -8; i < 8; i++) { if (j < 5 && Math.abs(i + 0.5) > 4 + j * 0.9) continue; b.px(x + i, y - 19 + j, (i + 8) % 4 === 0 || j % 5 === 0 ? C.wood[1] : j < 11 ? '#f0b46a' : '#2a1b3a'); }
    b.disc(x, y - 23, 2, '#ffbf63'); b.px(x, y - 23, '#fff0ae');
    for (const i of [-16, 15]) { b.rect(x + i, y - 22, 4, 12, i < 0 ? '#d9604f' : '#d9604f'); b.rect(x + i, y - 22, 1, 12, '#a83a4c'); b.px(x + i + 1, y - 10, '#d9604f'); b.px(x + i + 2, y - 18, '#ffdc7e'); b.px(x + i + 1, y - 17, '#ffdc7e'); b.px(x + i + 3, y - 17, '#ffdc7e'); }
  },
  (b, x, y) => { // três minas: cada agente na sua cópia
    for (let i = -33; i <= 33; i++) { const top = Math.round(31 * Math.sqrt(Math.max(0, 1 - (i / 33.5) ** 2)) + (noise(i / 4, 8) - 0.5) * 6); for (let j = 0; j < top; j++) b.px(x + i, y - j, C.stone[clamp(Math.floor(1.3 + (j / 31) * 2.4 + (noise((i + j) / 4, 5) - 0.5) * 2.2 + i / 40 + bayer(x + i, j) - 0.5), 0, 5)]); if (top > 2) { b.px(x + i, y - top, '#8cc557'); if (hash(i, 2) > 0.4) b.px(x + i, y - top - 1, '#54a04d'); } }
    for (const [i, c] of [[-20, '#e8603a'], [0, '#3fe0bd'], [20, '#7490ff']]) { b.rect(x + i - 6, y - 15, 12, 15, C.wood[2]); b.rect(x + i - 4, y - 13, 8, 13, '#150d24'); b.rect(x + i - 7, y - 16, 14, 2, C.wood[4]); b.rect(x + i - 1, y - 20, 3, 3, c); b.px(x + i, y - 19, '#ffffff'); b.rect(x + i - 4, y - 2, 8, 1, '#6a5a6a'); b.rect(x + i - 1, y - 8, 2, 3, '#ffbf63'); }
  },
  (b, x, y) => { // a torre de vigia: outro par de olhos
    tower(b, x - 7, y, 14, 42, ['#5d4a5e', '#7c6272', '#a38588', '#ccb0a0', '#ecd6b4']); b.rect(x - 11, y - 54, 22, 10, C.wood[3]); b.rect(x - 11, y - 54, 22, 1, C.wood[5]); b.rect(x - 8, y - 52, 16, 6, '#ffdc7e'); b.rect(x - 1, y - 52, 2, 6, C.wood[2]); roof(b, x - 14, y - 67, 28, 14, BLUE);
    b.rect(x + 3, y - 50, 11, 2, '#ffbf63'); b.rect(x + 13, y - 51, 2, 4, '#fff0ae'); b.rect(x - 3, y - 10, 6, 10, C.wood[1]); b.rect(x - 1, y - 30, 3, 5, '#ffbf63');
  },
  (b, x, y) => { // o castelo: a entrega
    tower(b, x - 30, y, 12, 40, ['#8e7f9c', '#b7a6b4', '#dccbc4', '#f4e6d2', '#fff7e6']); tower(b, x + 18, y, 12, 40, ['#8e7f9c', '#b7a6b4', '#dccbc4', '#f4e6d2', '#fff7e6']); bricks(b, x - 19, y - 28, 38, 28, ['#8e7f9c', '#b7a6b4', '#dccbc4', '#f4e6d2', '#fff7e6'], { bw: 7, bh: 4, seed: 9 });
    for (let i = 0; i < 38; i += 5) b.rect(x - 19 + i, y - 31, 3, 3, '#f4e6d2'); tower(b, x - 8, y - 26, 16, 24, ['#8e7f9c', '#b7a6b4', '#dccbc4', '#f4e6d2', '#fff7e6']);
    roof(b, x - 33, y - 58, 18, 17, RED); roof(b, x + 15, y - 58, 18, 17, RED); roof(b, x - 11, y - 72, 22, 21, RED);
    for (let j = 0; j < 15; j++) for (let i = -6; i < 6; i++) if (j > 4 || Math.abs(i + 0.5) < 2 + j) b.px(x + i, y - 15 + j, C.wood[(i + 6) % 3 === 0 ? 1 : 3]); for (const [i, j] of [[-25, 28], [23, 28], [-1, 42], [-14, 20], [12, 20]]) b.rect(x + i, y - j, 3, 5, '#ffbf63');
  },
];
/** Onde fica cada lugar, de 0 a 1 na largura. */
export const placeX = (i) => (i + 0.5) / PLACES.length;
export function journeyScene(W, H) {
  const gy = H - 17, f = (x) => gy + Math.round((noise(x / 30, 3) - 0.5) * 3);
  const skyCv = layer(W, H, (b) => { paintSky(b, C.moonlit, { sx: W * 0.52, sy: 20, reach: 40, lift: 0.4, rays: 0.04, t: 300, base: 0.06, span: 0.44 }); for (const s of starField(W, H * 0.7, Math.round(W / 4), 5)) b.px(s.x, s.y, s.big ? '#f1f4ff' : '#7182bf'); moon(b, Math.round(W * 0.52), 20, 9); });
  const bg = layer(W, H, (b) => {
    mountains(b, { base: gy, seed: 3, lit: 1, peaks: Array.from({ length: 9 }, (_, i) => ({ x: ((i + 0.2) / 8) * W, y: gy - 30 - hash(i, 4) * 26 })), tones: ['#26345c', '#304068', '#566a94', '#7486ae'], snow: ['#6a7aa0', '#ccd6ea', '#ffffff'], snowDepth: 7, mist: ['#4a5c82', '#5e7094'], mistH: 24 });
    hill(b, (x) => hillY(x, gy - 9, 9, 40, 6), ['#4fa878', '#6cbc7e', '#92d08a', '#b4e096'], { depth: 22, rim: '#dcf2aa' });
    for (let i = 0; i < W / 9; i++) { const x = Math.round(hash(i, 17) * W); pine(b, x, gy - 1 - Math.round(hash(i, 3) * 5), 8 + Math.round(hash(i, 5) * 9), PINES, 1); }
    for (let x = 0; x < W; x++) for (let y = f(x); y < H; y++) { const d = y - f(x); b.px(x, y, d < 4 ? C.grass[4 - (d > 2 ? 1 : 0)] : d < 11 ? ['#d9a566', '#e9bd7c', '#f6d696'][clamp(Math.floor(noise(x / 5, y) * 2 + bayer(x, y)), 0, 2)] : C.grass[clamp(4 - Math.floor((d - 10) / 2 + bayer(x, y)), 1, 4)]); }
    PLACES.forEach((p, i) => { const x = Math.round(placeX(i) * W); p(b, x, f(x) + 2); });
    grass(b, (x) => f(x) + 2, C.grass.slice(1), { seed: 6, tall: 3, density: 0.35, flowers: null }); nightfall(b, { k: 1.02 }); grass(b, () => H - 4, C.grass, { seed: 9, tall: 4, density: 0.9, flowers: null }); b.rect(0, H - 4, W, 4, C.grass[1]);
  });
  const smith = smithSprite(true); let pos = null, last = 0;
  const clouds = cloudField(W, { n: Math.max(3, Math.round(W / 80)), y0: 2, y1: H * 0.3, w0: 22, w1: 58, seed: 3, tones: C.nightCloud.slice(0, 4), lx: 0.2, ly: -0.8, speed: 2 });
  const wave = (g, x, y, t, c) => { for (let i = 0; i < 9; i++) { g.fillStyle = i % 4 === 3 ? '#fff0ae' : c; const w = Math.round(Math.sin(t / 180 - i * 0.7) * (i / 9) * 1.5); g.fillRect(x + i, y + w, 1, 5); } };
  return (g, t, props) => {
    const step = props?.step ?? 0, goal = placeX(step) * W - 2, dt = Math.min(120, t - last); last = t;
    if (pos === null || props?.still) pos = goal; const gap = goal - pos, walking = Math.abs(gap) > 1.5; if (walking) pos += Math.sign(gap) * Math.min(Math.abs(gap), dt * 0.09 * (1 + Math.abs(gap) / 90));
    g.drawImage(skyCv, 0, 0); drawClouds(g, clouds, W, t); g.drawImage(bg, 0, 0); fireflies(g, 16, t, W, H - 46, H - 12);
    const cx = Math.round(placeX(4) * W), y4 = f(cx) + 2, c1 = Math.round(placeX(1) * W); wave(g, cx + 1, y4 - 79, t, '#ffbf63'); g.fillStyle = C.wood[1]; g.fillRect(cx, y4 - 80, 1, 9);
    wave(g, c1 - 15, f(c1) - 42, t, '#d9604f'); g.fillStyle = C.wood[1]; g.fillRect(c1 - 16, f(c1) - 43, 1, 11);
    smoke(g, Math.round(placeX(0) * W) - 14, f(0) - 26, t, { n: 6, rise: 26, drift: 12, r: 2, tones: ['#5a6098', '#41467e', '#2b2f66'], life: 3800 });
    const x = Math.round(pos), px = x + 1, hop = walking ? Math.abs(Math.sin(t / 90)) * 2 : 0, img = smith({ stage: 2, mood: walking ? 'idle' : 'cheer', t });
    g.fillStyle = 'rgba(20,13,38,.28)'; g.fillRect(x - 9, H - 9, 19, 2);
    // marca do lugar atual: um ponteiro que quica
    if (!walking) { const q = Math.round(Math.sin(t / 220) * 2), py = H - 52 + q; g.fillStyle = C.ink; g.fillRect(px - 4, py - 1, 9, 3); g.fillRect(px - 3, py + 2, 7, 1); g.fillRect(px - 2, py + 3, 5, 1); g.fillRect(px - 1, py + 4, 3, 1); g.fillStyle = '#ffdc7e'; g.fillRect(px - 3, py, 7, 2); g.fillRect(px - 2, py + 2, 5, 1); g.fillRect(px - 1, py + 3, 3, 1); }
    g.drawImage(img, x - MINI.w / 2, H - 8 - MINI.h - Math.round(hop));
    if (walking) particles(g, 5, t, 500, (u, a) => ({ x: x - Math.sign(gap) * (6 + u * 8), y: H - 9 - u * 5 * a, c: '#fff1d0', a: 0.7 - u * 0.6 }));
  };
}
