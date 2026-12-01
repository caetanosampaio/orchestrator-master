// Por dentro: o salão da guilda (Recursos), a forja acesa (O ferreiro) e a caverna de cristais (Rotas e missões), mais as vinhetas dos cartões.
import { Buf, bayer, clamp, hash, layer, noise, noise2, pick } from '../core.js';
import { C, bricks, planks, crystal, gem, halo, particles, pine, starField, drawStars, smoke, paintSky, mountains, sun } from '../paint.js';
import { smithSprite, MINI, SIZE } from '../smith-sprite.js';

const HALL = ['#0f0a1c', '#1a1128', '#291a34', '#3e2740', '#64404a', '#9a6a52'];
/** Lanterna pendurada (a chama e o brilho mexem no draw). */
const lantern = (b, x, y, len) => { b.rect(x, 0, 1, y, '#1a0f1c'); b.rect(x - 4, y, 9, 2, '#2a1722'); b.rect(x - 3, y + 2, 7, 9, '#ffbf63'); b.rect(x - 1, y + 4, 3, 6, '#fff0ae'); b.rect(x - 4, y + 2, 1, 9, '#2a1722'); b.rect(x + 4, y + 2, 1, 9, '#2a1722'); b.rect(x - 4, y + 11, 9, 2, '#2a1722'); b.px(x, y - 1, '#d39a5d'); return len; };

/** O salão: tábuas, vigas, lanternas e estandartes das IAs, com a luz quente caindo das lanternas. */
export function hallScene(W, H) {
  const lamps = []; for (let i = 0; i < Math.ceil(W / 96); i++) lamps.push([Math.round((i + 0.5) * 96), 20 + (i % 2) * 12]);
  const extra = []; for (let y = 150; y < H - 40; y += 120) extra.push([7, y], [W - 8, y + 50]);
  const all = [...lamps, ...extra];
  const bg = layer(W, H, (b) => {
    planks(b, 0, 0, W, H, HALL, { size: 11, dir: 'h', seed: 3, light: (x, y) => { let l = -1.7; for (const [lx, ly] of all) { const d = Math.hypot(x - lx, (y - ly) * 1.1); if (d < 130) l += 3 * (1 - d / 130) ** 2; } return clamp(l, -1.7, 1.5); } });
    for (let x = 48; x < W; x += 192) { planks(b, x, 0, 10, H, HALL, { size: 5, dir: 'v', seed: x, light: () => -0.8 }); b.rect(x, 0, 1, H, HALL[0]); b.rect(x + 9, 0, 1, H, HALL[0]); }
    planks(b, 0, 0, W, 9, HALL, { size: 5, seed: 9 }); b.rect(0, 9, W, 1, HALL[0]);
    for (const [x, y] of lamps) lantern(b, x, y); for (const [x, y] of extra) { b.rect(x - 1, y + 4, 3, 9, '#2a1722'); b.rect(x - 2, y - 1, 5, 5, '#ff8a35'); b.rect(x - 1, y - 3, 3, 5, '#ffdc7e'); }
    bricks(b, 0, H - 14, W, 14, C.stone, { bw: 16, bh: 7, seed: 5 });
  });
  const glow = halo(34, '#ffbf63', 0.36);
  return (g, t) => { g.drawImage(bg, 0, 0); for (let i = 0; i < all.length; i++) { const [x, y] = all[i]; g.globalAlpha = 0.45 + 0.2 * Math.sin(t / 260 + i * 2); g.drawImage(glow, x - 34, y - 28); } g.globalAlpha = 1; particles(g, 40, t, 9000, (u, a, c) => ({ x: a * W + Math.sin(u * 8 + c * 9) * 6, y: c * H - u * 40, c: '#ffd27a', a: Math.sin(u * Math.PI) * 0.55 })); };
}

/** Parede de tijolos com o clarão da fornalha vindo de baixo (fundo da seção do ferreiro). */
export function emberWall(W, H) {
  const bg = layer(W, H, (b) => bricks(b, 0, 0, W, H, ['#12081a', '#1e0d20', '#351426', '#5a1f2a', '#8f3a2c', '#c9602f', '#f39a45'], { bw: 14, bh: 7, seed: 6, light: (x, y) => { const d = Math.hypot((x - W / 2) / (W * 0.62), (H - y) / (H * 0.78)); return clamp(2.7 - d * 3.7, -1.2, 2.5); } }));
  return (g, t) => { g.drawImage(bg, 0, 0); particles(g, Math.round(W / 6), t, 5200, (u, a, c, i) => ({ x: a * W + Math.sin(u * 6 + i) * 8, y: H - u * H * (0.4 + c * 0.6), c: u < 0.25 ? '#fff0ae' : u < 0.55 ? '#ffb648' : '#ff6b3d', a: u > 0.85 ? 0.35 : 1, s: c > 0.85 ? 2 : 1 })); };
}
/** A forja por dentro, de perto: a fornalha, as ferramentas e o ferreiro no nível escolhido. props: { stage, mood, burst }. */
export function forgeRoom(W, H) {
  const fy = H - 12, fx = Math.round(W * 0.2), smX = Math.round(W * 0.5 - SIZE.w * 0.34), smY = fy + 3 - SIZE.h;
  const bg = layer(W, H, (b) => {
    const heat = (x, y) => { const d = Math.hypot(x - fx, (y - (fy - 14)) * 1.1); return clamp(2.8 - d / 27, -1, 2.8); };
    bricks(b, 0, 0, W, fy, ['#150a1c', '#23102a', '#3c1a33', '#5e2a3a', '#8f4238', '#c9703c', '#f6ad55'], { bw: 10, bh: 5, seed: 2, light: heat });
    planks(b, 0, fy - 1, W, H - fy + 1, HALL, { size: 4, seed: 4, light: (x) => clamp(1.2 - Math.abs(x - fx) / 60, -1, 1.2) });
    // fornalha
    bricks(b, fx - 19, fy - 44, 38, 44, ['#1f1d38', '#34304e', '#544c62', '#7c6a70', '#a88a7c', '#d6ae8a'], { bw: 8, bh: 5, seed: 7 }); bricks(b, fx - 10, 0, 20, fy - 44, ['#1f1d38', '#34304e', '#544c62', '#7c6a70', '#a88a7c'], { bw: 8, bh: 5, seed: 8, light: () => -0.8 }); b.rect(fx - 22, fy - 46, 44, 3, '#a88a7c'); b.rect(fx - 22, fy - 44, 44, 1, '#34304e');
    b.each(fx - 13, fy - 30, 26, 30, (x, y) => { const u = x - fx + 0.5, v = y - (fy - 17); return v < 0 && u * u + v * v > 168 ? null : u * u + Math.min(0, v) ** 2 > 130 ? '#d6ae8a' : '#3a0f1c'; });
    // ferramentas e escudo
    const hx = Math.round(W * 0.62); b.rect(hx - 6, 9, 46, 2, C.wood[3]); for (const [i, n] of [[0, 14], [11, 17], [22, 12], [33, 16]]) { b.rect(hx + i, 11, 1, n, '#8a8fa4'); b.rect(hx + i - 2, 11 + n, 5, 3, i % 2 ? '#b4b9c8' : C.stone[4]); }
    const sx = Math.round(W * 0.9); for (let j = 0; j < 18; j++) { const w = Math.round(j < 9 ? 8 : 8 - ((j - 9) / 9) ** 1.6 * 8); for (let i = -w; i <= w; i++) b.px(sx + i, 14 + j, Math.abs(i) === w || j === 0 ? '#ffdc7e' : i < 0 ? '#a83a4c' : '#d9604f'); } b.sprite(['xxxxxxx', '.xxxxx.', '..xxx..', '.xxxxx.'], { x: '#fff0ae' }, sx - 3, 19);
    b.rect(W - 14, fy - 14, 13, 14, C.wood[3]); b.rect(W - 14, fy - 11, 13, 1, '#8a8fa4'); b.rect(W - 14, fy - 4, 13, 1, '#8a8fa4'); b.rect(W - 13, fy - 15, 11, 1, '#4f7fcb'); b.rect(W - 14, fy - 14, 2, 14, C.wood[4]);
  });
  const smith = smithSprite(), glow = halo(40, '#ff8a35', 0.3); let shown = null, since = -9999;
  return (g, t, p) => {
    const hot = p.mood === 'working' || p.mood === 'cheer'; g.drawImage(bg, 0, 0);
    for (let i = -11; i < 12; i++) { const h = (hot ? 20 : 11) * (0.45 + 0.55 * noise(i / 2.4 + 40, Math.floor(t / 90) % 64)) * (1 - Math.abs(i) / 15); for (let j = 0; j < h; j++) { const u = j / h; g.fillStyle = C.fire[clamp(Math.floor((1 - u) * 5.4 + (bayer(i + 16, j) - 0.5)), 1, 5)]; if (p.stage === 6) g.fillStyle = ['#1f3a78', '#3a6fd6', '#7fb8ff', '#b8dcff', '#e6f4ff'][clamp(Math.floor((1 - u) * 5), 0, 4)]; g.fillRect(fx + i, fy - 1 - j, 1, 1); } }
    g.globalAlpha = (hot ? 0.6 : 0.35) + 0.12 * Math.sin(t / 130); g.drawImage(glow, fx - 40, fy - 54); g.globalAlpha = 1;
    if (shown !== null && shown !== p.stage) since = t; shown = p.stage;
    g.drawImage(smith({ stage: p.stage, mood: p.mood, burst: p.burst, quiet: false, t }), smX, smY);
    const age = t - since; if (age < 900) { const u = age / 900; g.fillStyle = '#fff0ae'; for (let k = 0; k < 22; k++) { const a = (k / 22) * 6.283, r = 6 + u * 46; g.fillRect(Math.round(smX + 36 + Math.cos(a) * r), Math.round(smY + 30 + Math.sin(a) * r * 0.8), u < 0.5 ? 2 : 1, u < 0.5 ? 2 : 1); } }
    particles(g, hot ? 20 : 6, t, 2600, (u, a, c) => ({ x: fx - 9 + a * 18 + Math.sin(u * 7 + c * 6) * 4, y: fy - 12 - u * 44, c: p.stage === 6 ? (u < 0.5 ? '#e6f4ff' : '#7fb8ff') : u < 0.35 ? '#fff0ae' : u < 0.7 ? '#ffb648' : '#e0522a' }));
  };
}

/** Caverna de cristais com lago brilhante e uma vagonete que passa nos trilhos (fundo de Rotas e missões). */
export function caveScene(W, H) {
  const rail = H - 26, T = ['#0b0820', '#140f30', '#1f1746', '#2f2262', '#4a3590', '#6f55bd'], spots = [];
  for (let i = 0; i < 16; i++) { const side = i % 2; const room = Math.max(0, W * 0.5 - 205); spots.push([side ? W + (room ? -4 : 6) - hash(i, 3) * room : (room ? 4 : -6) + hash(i, 3) * room, 60 + (i / 16) * (H - 110), i]); } // na tela estreita os cristais só espiam pelas bordas
  const bg = layer(W, H, (b) => {
    b.each(0, 0, W, H, (x, y) => { let l = 0.1 + (noise2(x / 22, y / 16, 7) - 0.5) * 0.34 + (noise2(x / 6, y / 5, 9) - 0.5) * 0.16; for (const [sx, sy] of spots) { const d = Math.hypot(x - sx, y - sy); if (d < 110) l += 0.3 * (1 - d / 110) ** 2; } return pick(T, Math.min(l, 0.82 + (noise2(x / 7, y / 5, 3) - 0.5) * 0.3) + (y / H) * 0.14, x, y, 1); });
    for (let x = 0; x < W; x++) { const n = Math.round(10 + noise(x / 9, 4) * 20 + (noise(x / 2.5, 6) - 0.5) * 6); for (let y = 0; y < n; y++) b.px(x, y, T[y > n - 2 ? 3 : y > n - 5 ? 2 : clamp(Math.floor(hash(x, y) * 1.4), 0, 1)]); }
    for (let i = 0; i < W / 26; i++) { const x = Math.round(hash(i, 7) * W), h = 14 + Math.round(hash(i, 8) * 34), w = 3 + Math.round(hash(i, 9) * 3); for (let j = 0; j < h; j++) { const q = Math.round(w * (1 - j / h)); for (let k = -q; k <= q; k++) b.px(x + k, 8 + j, T[k < 0 ? 3 : k === 0 ? 2 : 1]); } }
    for (const [sx, sy, i] of spots) { const left = sx < W / 2, pal = [C.gem, C.cyan, C.rose][i % 3]; for (let k = 0; k < 5; k++) crystal(b, sx + (left ? -1 : 1) * (6 - k * 4) + (hash(i, k) - 0.5) * 6, sy + hash(k, i) * 10, 12 + Math.round(hash(i, k + 4) * 20), 2 + Math.round(hash(k, i + 2) * 2), (left ? 1 : -1) * (0.1 + hash(i, k + 9) * 0.45), pal, i % 5 === 4); }
    for (let x = 0; x < W; x++) { const y0 = rail + 5 + Math.round((noise(x / 14, 2) - 0.5) * 3); for (let y = y0; y < H; y++) b.px(x, y, T[clamp(3 - Math.floor((y - y0) / 5 + bayer(x, y)), 0, 4)]); }
    for (let x = 0; x < W; x += 9) b.rect(x, rail + 3, 5, 2, C.wood[2]); b.rect(0, rail + 1, W, 2, '#878ca4'); b.rect(0, rail + 2, W, 1, '#454668');
    for (let i = 0; i < W / 30; i++) { const x = hash(i, 31) * W; crystal(b, x, H - 1, 8 + Math.round(hash(i, 32) * 14), 2 + Math.round(hash(i, 33)), (hash(i, 34) - 0.5) * 0.6, [C.gem, C.cyan, C.rose][i % 3]); }
  });
  const cart = layer(30, 24, (b) => { for (let j = 0; j < 11; j++) b.rect(2 + Math.round(j * 0.35), 8 + j, 26 - Math.round(j * 0.7), 1, j === 0 ? '#b4b9c8' : j < 3 ? '#878ca4' : '#454668'); b.rect(4, 13, 22, 1, '#2f2e50'); for (const x of [8, 21]) { b.disc(x, 20, 2, '#1f1d38'); b.px(x, 20, '#b4b9c8'); } gem(b, 8, 6, 3, C.cyan); gem(b, 15, 4, 4, C.gem); gem(b, 22, 6, 3, C.rose); gem(b, 12, 8, 2, C.fire.slice(1)); });
  const gl = [halo(26, '#a98bff', 0.5), halo(26, '#6fe0e0', 0.5), halo(26, '#ff86a0', 0.5)];
  return (g, t) => {
    g.drawImage(bg, 0, 0); for (const [x, y, i] of spots) { g.globalAlpha = 0.35 + 0.35 * Math.sin(t / 900 + i * 1.7); g.drawImage(gl[i % 3], Math.round(x - 26), Math.round(y - 34)); } g.globalAlpha = 1;
    const span = W + 160, x = Math.round((t / 26) % span) - 40, bob = Math.floor(t / 120) % 2; g.drawImage(cart, x, rail - 21 + bob);
    particles(g, 46, t, 7000, (u, a, c, i) => ({ x: a * W + Math.sin(u * 5 + i) * 10, y: c * H, c: ['#dccbff', '#d2fff0', '#ffd0cf'][i % 3], a: Math.sin(u * Math.PI) * 0.9 }));
  };
}

// ---------- vinhetas dos cartões de Recursos ----------
const night = (b, stops = C.night) => b.each(0, 0, b.w, b.h, (x, y) => pick(stops, (y / b.h) * 1.1, x, y, 1));
/** Contas e limites: ampulhas em que a areia escorre (a janela de 5 h e a semana). */
export function hourglasses(W, H) {
  const bg = layer(W, H, (b) => { planks(b, 0, 0, W, H, ['#2a1722', '#42242a', '#613630', '#85503a', '#ad7248'], { size: 8, seed: 2, light: (x) => 0.9 - Math.abs(x - W / 2) / (W * 0.3) }); b.rect(0, H - 9, W, 9, '#2a1722'); b.rect(0, H - 10, W, 2, '#d39a5d'); });
  const xs = [0.22, 0.5, 0.78].map((u) => Math.round(W * u)), cols = [['#e8603a', '#ffb27a'], ['#ffbf63', '#fff0ae'], ['#1fae93', '#8ff5dc']], T = 19;
  return (g, t) => { g.drawImage(bg, 0, 0); xs.forEach((x, k) => { const y0 = H - 10 - 44, f = (t / (9000 + k * 3800) + k * 0.3) % 1; g.fillStyle = C.ink; g.fillRect(x - 13, y0 - 1, 27, 5); g.fillRect(x - 13, y0 + 41, 27, 5); g.fillStyle = '#d39a5d'; g.fillRect(x - 12, y0, 25, 3); g.fillRect(x - 12, y0 + 42, 25, 2); g.fillStyle = '#ffdc9a'; g.fillRect(x - 12, y0, 25, 1);
    for (let j = 0; j < 38; j++) { const u = Math.abs(j - T) / T, w = Math.round(1 + u * 9); g.fillStyle = 'rgba(210,235,255,.24)'; g.fillRect(x - w, y0 + 3 + j, w * 2 + 1, 1); g.fillStyle = '#cfe6ff'; g.fillRect(x - w - 1, y0 + 3 + j, 1, 1); g.fillStyle = '#7f9ac8'; g.fillRect(x + w + 1, y0 + 3 + j, 1, 1); const sand = j < T ? j > 3 + f * (T - 4) : j > 37 - Math.sqrt(f) * (T - 3) + 0; if (sand) { g.fillStyle = cols[k][(j + k) % 4 === 0 || (j < T && j < 5 + f * (T - 4)) ? 1 : 0]; g.fillRect(x - w, y0 + 3 + j, w * 2 + 1, 1); } }
    g.fillStyle = cols[k][1]; for (let j = T; j < 38; j++) if ((j + Math.floor(t / 70)) % 3) g.fillRect(x, y0 + 3 + j, 1, 1); }); };
}
/** Equipes: quatro ferreiros, cada um com a sua roupa, sob os estandartes. */
export function party(W, H) {
  const bg = layer(W, H, (b) => { bricks(b, 0, 0, W, H, ['#1b1440', '#2b2260', '#40357c', '#5a4c98', '#7a6cb4'], { bw: 12, bh: 6, seed: 3, light: (x) => 0.4 - Math.abs(x - W / 2) / W * 2.4 }); b.rect(0, H - 8, W, 8, '#2a1722'); b.rect(0, H - 9, W, 2, '#7a4636'); for (let k = 0; k < 4; k++) { const x = Math.round(W * (k + 0.5) / 4), c = ['#e8603a', '#1fae93', '#7a55e0', '#d0487f'][k]; for (let j = 0; j < 20; j++) for (let i = -6; i <= 6; i++) if (j < 15 || Math.abs(i) > j - 15) b.px(x + i, j, Math.abs(i) === 6 ? '#ffdc7e' : c); b.sprite(['..x..', '.xxx.', 'xxxxx', '.xxx.', '.x.x.'], { x: '#fff1d0' }, x - 2, 5); } });
  const ss = [4, 2, 3, 5].map((st) => [st, smithSprite(true)]);
  return (g, t) => { g.drawImage(bg, 0, 0); ss.forEach(([st, s], k) => { const on = Math.floor(t / 1500) % 4 === k; g.drawImage(s({ stage: st, mood: on ? 'cheer' : 'idle', t: t + k * 400 }), Math.round(W * (k + 0.5) / 4 - MINI.w / 2 - 1), H - 8 - MINI.h); }); };
}
/** Painel Live: o espelho mágico que mostra a página mudando. */
export function mirror(W, H) {
  const bg = layer(W, H, (b) => { night(b, ['#1a1030', '#2b1640', '#45204f', '#6b2c56']); b.rect(0, H - 8, W, 8, '#2a1722'); b.rect(0, H - 9, W, 2, '#963f55'); });
  const st = starField(W, H - 10, 30, 8), mw = Math.min(84, W - 20), mh = H - 16, mx = Math.round((W - mw) / 2), my = 5, gl = halo(50, '#6fe0e0', 0.4, 0.7);
  return (g, t) => { g.drawImage(bg, 0, 0); drawStars(g, st, t); g.globalAlpha = 0.7 + 0.2 * Math.sin(t / 400); g.drawImage(gl, Math.round(W / 2 - 50), Math.round(H / 2 - 36)); g.globalAlpha = 1;
    g.fillStyle = C.ink; g.fillRect(mx - 4, my - 4, mw + 8, mh + 8); g.fillStyle = '#ffbf63'; g.fillRect(mx - 3, my - 3, mw + 6, mh + 6); g.fillStyle = '#fff0ae'; g.fillRect(mx - 3, my - 3, mw + 6, 1); g.fillStyle = '#c25a4c'; g.fillRect(mx - 3, my + mh + 2, mw + 6, 1);
    const v = Math.floor(t / 2600) % 3, [a, c, d] = [['#2f7fcb', '#aadff0', '#ffdc7e'], ['#1d5646', '#8cc557', '#fff1d0'], ['#7a3f8e', '#ee7f76', '#ffdc7e']][v], u = Math.min(1, ((t % 2600) / 500)); g.fillStyle = '#fff6e0'; g.fillRect(mx, my, mw, mh); g.fillStyle = C.ink; g.fillRect(mx, my, mw, 5); g.fillStyle = '#ff6b3d'; g.fillRect(mx + 2, my + 2, 1, 1); g.fillStyle = '#ffdc7e'; g.fillRect(mx + 4, my + 2, 1, 1); g.fillStyle = '#8cc557'; g.fillRect(mx + 6, my + 2, 1, 1);
    g.fillStyle = a; g.fillRect(mx + 4, my + 9, Math.round((mw - 8) * u), 13); g.fillStyle = d; g.fillRect(mx + 8, my + 12, Math.round(22 * u), 2); g.fillRect(mx + 8, my + 16, Math.round(13 * u), 3); for (let k = 0; k < 3; k++) { const w = Math.floor((mw - 14) / 3); g.fillStyle = k === v ? a : c; g.fillRect(mx + 4 + k * (w + 3), my + 25, w, Math.max(4, mh - 29)); }
    particles(g, 10, t, 1600, (q, r1, r2) => ({ x: mx - 4 + r1 * (mw + 8), y: my + r2 * mh, c: '#d2fff0', a: q < 0.2 ? 1 : 0 })); };
}
/** Skills: a estante, com livros que acendem e saem do lugar. */
export function library(W, H) {
  const books = [], bg = layer(W, H, (b) => { b.rect(0, 0, W, H, '#2a1722'); planks(b, 0, 0, W, H, ['#1c0f18', '#2a1722', '#42242a', '#54302c'], { size: 9, dir: 'v', seed: 2 }); for (let r = 0; r < 2; r++) { const y = Math.round(H * (r + 1) / 2) - 5; b.rect(0, y, W, 4, C.wood[3]); b.rect(0, y, W, 1, C.wood[5]); b.rect(0, y + 4, W, 1, '#140d26'); let x = 4; while (x < W - 8) { const w = 4 + Math.floor(hash(x, r) * 4), h = 13 + Math.floor(hash(x, r + 2) * 8), p = [C.rose, C.cyan, C.gem, C.fire, ['#143a3a', '#1d5646', '#2f7a49', '#54a04d', '#cbe37a']][Math.floor(hash(x, r + 3) * 5)]; if (hash(x, r + 5) > 0.1) { b.rect(x, y - h, w, h, p[1]); b.rect(x, y - h, 1, h, p[3]); b.rect(x + 1, y - h + 3, w - 1, 1, '#ffdc7e'); b.rect(x + 1, y - 4, w - 1, 1, '#ffdc7e'); books.push([x, y - h, w, h, p]); } x += w + 1; } } });
  const gl = halo(18, '#ffdc7e', 0.7);
  return (g, t) => { g.drawImage(bg, 0, 0); const k = Math.floor(t / 1700) % books.length, [x, y, w, h, p] = books[(k * 7) % books.length], u = (t % 1700) / 1700, up = Math.round(Math.sin(u * Math.PI) * 7); g.globalAlpha = Math.sin(u * Math.PI); g.drawImage(gl, Math.round(x + w / 2 - 18), Math.round(y - up + h / 2 - 18)); g.globalAlpha = 1; g.fillStyle = '#140d26'; g.fillRect(x, y, w, h); g.fillStyle = p[2]; g.fillRect(x, y - up, w, h); g.fillStyle = p[4]; g.fillRect(x, y - up, 1, h); g.fillStyle = '#fff0ae'; g.fillRect(x + 1, y - up + 3, w - 1, 1); g.fillRect(x + 1, y - up + h - 4, w - 1, 1); particles(g, 12, t, 1500, (q, a, c) => ({ x: x + a * w, y: y - up - q * 20, c: '#fff0ae', a: (1 - q) * Math.sin(u * Math.PI) })); };
}
/** Sessões: o acampamento com a fogueira, de onde se retoma a jornada. */
export function camp(W, H) {
  const gy = H - 11, fx = Math.round(W * 0.62), bg = layer(W, H, (b) => { night(b, ['#0f0c2e', '#171645', '#28306c', '#4a3f86', '#7a4a8e']); sun(b, Math.round(W * 0.16), 12, 6, ['#fff6e0', '#e6d8f0', '#b9a6d8']); mountains(b, { base: gy, seed: 4, lit: -1, peaks: [0.05, 0.3, 0.55, 0.8, 1].map((u, i) => ({ x: u * W, y: gy - 18 - hash(i, 4) * 16 })), tones: ['#1c1a4c', '#25225c', '#383478', '#4a4590'] }); for (let i = 0; i < W / 7; i++) pine(b, hash(i, 2) * W, gy + 2, 9 + Math.round(hash(i, 5) * 12), ['#0f1a3a', '#16284c', '#24406a', '#3a5f86'], -1); b.rect(0, gy, W, H - gy, '#1d3a3e'); b.rect(0, gy, W, 1, '#54a04d'); b.each(fx - 34, gy, 68, 11, (x, y) => ((1 - Math.abs(x - fx) / 34) * 0.9 > bayer(x, y) ? '#b9803f' : null));
    const tx = Math.round(W * 0.3); for (let j = 0; j < 22; j++) for (let i = -Math.round(j * 0.85); i <= Math.round(j * 0.85); i++) b.px(tx + i, gy - 22 + j, Math.abs(i) < j * 0.28 ? '#3a1a30' : i > 0 ? (Math.abs(i) > j * 0.85 - 1.5 ? '#ffdc7e' : '#e07a62') : '#8a3a4c'); b.rect(fx - 6, gy - 1, 13, 2, C.wood[1]); b.rect(fx - 4, gy - 2, 9, 1, C.wood[3]); });
  const st = starField(W, gy - 16, 40, 3), gl = halo(30, '#ff9f46', 0.7), sm = smithSprite(true);
  return (g, t) => { g.drawImage(bg, 0, 0); drawStars(g, st, t); g.globalAlpha = 0.55 + 0.15 * Math.sin(t / 120); g.drawImage(gl, fx - 30, gy - 38); g.globalAlpha = 1; for (let i = -4; i <= 4; i++) { const h = 14 * (0.4 + 0.6 * noise(i / 1.8 + 20, Math.floor(t / 90) % 50)) * (1 - Math.abs(i) / 6); for (let j = 0; j < h; j++) { g.fillStyle = C.fire[clamp(Math.floor((1 - j / h) * 5.5), 1, 5)]; g.fillRect(fx + i, gy - 3 - j, 1, 1); } } smoke(g, fx, gy - 16, t, { n: 5, rise: 26, drift: 8, r: 2, tones: ['#b9a6c8', '#8a7cae', '#5f5890'] }); g.drawImage(sm({ stage: 2, mood: 'sleep', quiet: false, t }), Math.round(W * 0.82) - 15, gy + 2 - MINI.h); };
}
