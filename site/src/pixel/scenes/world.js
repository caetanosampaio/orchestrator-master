// Os lugares das demonstrações: as ilhas voadoras (Cockpit), o bosque (Tarefas), a sala das engrenagens (Harness) e o pátio de treino (Agentes e equipes). Tudo à noite.
import { Buf, bayer, clamp, hash, layer, noise, pick } from '../core.js';
import { C, paintSky, moon, cloudField, drawClouds, drawStars, starField, milkyWay, shooting, fireflies, nightfall, over, mountains, hill, hillY, tree, grass, bricks, planks, halo, particles, smoke } from '../paint.js';

// ---------- as ilhas voadoras ----------
/** Uma ilha: relva em cima, rocha pendurada embaixo, e o que mora nela (0 casa, 1 torre, 2 árvores, 3 forja). */
function island(w, kind, seed) {
  const top = 34, depth = Math.round(w * 0.5);
  return layer(w, top + depth + 4, (b) => {
    const f = (x) => top + Math.round((noise(x / 7, seed) - 0.5) * 3);
    for (let x = 1; x < w - 1; x++) {
      const u = (x / w) * 2 - 1, d = depth * Math.pow(1 - u * u, 0.75) * (0.7 + 0.5 * noise(x / 5, seed + 3)), y0 = f(x);
      for (let y = y0; y < y0 + d; y++) { const k = (y - y0) / depth; b.px(x, y, y - y0 < 4 ? ['#143a3a', '#1d5646', '#2f7a49', '#54a04d', '#8cc557', '#cbe37a'][4 - Math.floor((y - y0) / 1.4)] : ['#5c3a5e', '#7a4c68', '#9c6672', '#c48a7e', '#e6b48e'][clamp(Math.floor(3.6 - k * 4 - u * 1.2 + (noise((x + y) / 4, seed) - 0.5) * 2 + bayer(x, y) - 0.5), 0, 4)]); }
    }
    grass(b, f, C.grass, { x0: 3, x1: w - 3, seed, tall: 3, density: 0.8 });
    const cx = Math.round(w / 2), y = f(cx) + 1;
    if (kind !== 2) tree(b, Math.round(w * 0.22), f(Math.round(w * 0.22)) + 1, Math.max(4, w * 0.09), ['#1d5646', '#2f7a49', '#54a04d', '#8cc557', '#e2f09a'], 1, seed);
    if (kind === 0 || kind === 3) { const hw = 20; b.rect(cx - 8, y - 12, hw, 12, '#f3dcae'); b.rect(cx - 8, y - 12, 5, 12, '#cfa678'); b.rect(cx - 8, y - 12, hw, 1, C.wood[2]); for (let j = 0; j < 10; j++) for (let i = 9 - j; i < hw - 4 + j - 4 + 4 - 5 + 5; i++) if (i > -3 && i < hw + 3) b.px(cx - 8 + i, y - 22 + j, kind === 3 ? ['#8f4a3a', '#eba552'][i > 10 ? 1 : 0] : ['#a83a4c', '#e8705a'][i > 10 ? 1 : 0]); b.rect(cx + 4, y - 8, 5, 8, kind === 3 ? '#ff8a35' : C.wood[1]); b.rect(cx - 5, y - 9, 4, 4, '#ffdc7e'); if (kind === 3) b.rect(cx + 6, y - 28, 4, 9, C.stone[3]); }
    if (kind === 1) { bricks(b, cx - 4, y - 26, 10, 26, ['#8e7f9c', '#b7a6b4', '#dccbc4', '#f4e6d2', '#fff7e6'], { bw: 5, bh: 4, seed, light: (i) => (i - cx) / 8 }); for (let j = 0; j < 8; j++) for (let i = -j; i <= j; i++) if (Math.abs(i) < 8) b.px(cx + 1 + i, y - 34 + j, i > 0 ? '#7fb8e8' : '#35539e'); b.rect(cx, y - 20, 2, 4, '#ffbf63'); }
    if (kind === 2) for (const u of [0.3, 0.52, 0.72]) tree(b, Math.round(w * u), f(Math.round(w * u)) + 1, Math.max(4, w * 0.1), ['#1d5646', '#2f7a49', '#54a04d', '#8cc557', '#e2f09a'], 1, seed + Math.round(u * 9));
    nightfall(b, { k: 1.2 });
  });
}
export function islandsScene(W, H) {
  const sky = new Buf(W, H), mx = Math.round(W * 0.2), my = 44; paintSky(sky, C.moonlit, { sx: mx, sy: my, reach: 66, lift: 0.46, rays: 0.05, t: 2600, base: 0.04, span: 0.42, curve: 1.1 });
  mountains(sky, { base: H, seed: 61, lit: -1, peaks: Array.from({ length: 10 }, (_, i) => ({ x: ((i + 0.3) / 9) * W, y: H - 46 - hash(i, 5) * 40 })), tones: ['#14164a', '#1a1d56', '#2b3474', '#40508e'], snow: ['#39427e', '#8a9ccc', '#dfe8fb'], snowDepth: 8, mist: ['#232a66', '#36407e'], mistH: 60 });
  const bg = sky.canvas(), tall = W < 260, stars = starField(W, H * 0.85, Math.round((W * H) / 520), 23), milky = milkyWay(W, Math.round(H * 0.7), 12, 0.2), moonCv = layer(64, 64, (b) => moon(b, 32, 32, 25));
  const far = cloudField(W, { n: Math.round(W / 40), y0: 20, y1: H - 60, w0: 26, w1: 90, seed: 31, tones: C.nightCloud.slice(0, 4), lx: -0.5, ly: -0.6, speed: 1.2 }), near = cloudField(W, { n: Math.round(W / 34), y0: H - 44, y1: H - 14, w0: 70, w1: 150, seed: 35, tones: ['#161a4a', '#252c68', '#3c4886', '#5c6ca8'], lx: -0.5, ly: -0.8, speed: 3.4 });
  // as ilhas moram nas margens e no pé da seção (o meio é da janela do app)
  const list = [[0.04, 0.2, 58, 1], [0.95, 0.13, 66, 0], [0.02, 0.55, 50, 2], [0.985, 0.5, 60, 1], [0.1, 0.9, 74, 3], [0.34, 0.945, 50, 2], [0.62, 0.93, 62, 0], [0.88, 0.9, 78, 1]].filter((_, i) => !tall || i > 3).map(([u, v, w, k], i) => ({ img: island(w, k, i * 7 + 3), x: Math.round(u * W - w / 2), y: Math.round(v * H - 60), p: i * 1.3, k, w }));
  return (g, t) => {
    g.drawImage(bg, 0, 0); g.globalCompositeOperation = 'lighten'; g.drawImage(milky, 0, 0); g.globalCompositeOperation = 'source-over'; drawStars(g, stars, t); shooting(g, t, W, H * 0.7); g.drawImage(moonCv, mx - 32, my - 32); drawClouds(g, far, W, t);
    for (const s of list) { const y = s.y + Math.round(Math.sin(t / 1500 + s.p) * 3); if (s.k === 3) smoke(g, s.x + s.w / 2 + 8, y + 8, t, { n: 6, rise: 22, drift: 10, r: 2, tones: ['#5a6098', '#41467e', '#2b2f66'], life: 3600 }); g.drawImage(s.img, s.x, y); }
    drawClouds(g, near, W, t);
  };
}

// ---------- o bosque à noite ----------
const FALL = [['#5e1f2e', '#93302f', '#cf5a31', '#f08a3c', '#ffc163'], ['#6e2a24', '#b0502a', '#e88a35', '#ffb84a', '#ffe08a'], ['#4f1a3c', '#8a2a4a', '#c8484c', '#ee7a55', '#ffb27a']];
export function forestScene(W, H) {
  const sky = new Buf(W, H), land = new Buf(W, H), base = H - 40, mx = Math.round(W * 0.74), my = 48; paintSky(sky, C.moonlit, { sx: mx, sy: my, reach: 74, lift: 0.5, rays: 0.1, t: 900, base: 0.05, span: 0.34 });
  mountains(land, { base, seed: 71, lit: 1, peaks: Array.from({ length: 9 }, (_, i) => ({ x: ((i + 0.4) / 8) * W, y: base - 70 - hash(i, 8) * 46 })), tones: ['#d99a78', '#e2a880', '#f0c08e', '#f8d29c'], mist: ['#f4c890', '#f9d8a0'], mistH: 60 });
  for (let r = 0; r < 3; r++) { const f = (x) => hillY(x, base - 26 + r * 18, 9, 60, 40 + r); hill(land, f, [['#c07a52', '#d08a58', '#e2a062'], ['#a05a42', '#b86a44', '#d0824a'], ['#7a3c38', '#94503a', '#b4683e']][r], { depth: 26, rim: '#ffd98a' }); for (let i = 0; i < W / (9 + r * 5); i++) { const x = hash(i, r + 4) * W; tree(land, x, Math.round(f(x)) + 3, 4 + r * 2.4 + hash(i, r + 8) * 3, FALL[Math.floor(hash(i, r + 2) * 3)], 1, i + r * 40, ['#3a1c28', '#5a2e2e', '#7a4636']); } }
  const big = [[0.0, 46], [0.035, 34], [0.97, 40], [1.005, 52]]; if (W > 300) big.forEach(([u, r], i) => { const x = Math.round(u * W); for (let y = 0; y < H; y++) { const q = 5 + Math.round(noise(y / 22, i) * 3) + (y > H - 30 ? Math.round((y - H + 30) / 5) : 0); for (let k = -q; k <= q; k++) land.px(x + k, y, ['#2a1420', '#42222a', '#5e3430', '#85503a'][clamp(Math.floor((k / q + 1) * 1.7 + (noise(y / 5 + k, i + 3) - 0.5) * 1.6), 0, 3)]); } for (let k = 0; k < 7; k++) { const cy = 8 + hash(k, i) * H * 0.5; tree(land, x + (hash(k, i + 3) - 0.5) * 40, cy + r * 0.9, r * 0.42, FALL[(k + i) % 3], 1, k * 5 + i, ['#42222a', '#5e3430', '#85503a']); } });
  grass(land, () => H - 6, ['#5e2a28', '#8a4430', '#b86a3a', '#dc9444', '#f2bc5c', '#ffe08a'], { seed: 7, tall: 6, density: 0.95, flowers: ['#ff8f7a', '#fff1d0'] }); land.rect(0, H - 6, W, 6, '#6e342c');
  nightfall(land, { k: 0.74, lit: [], tint: [0.42, 0.28, 0.44], blue: 14 });
  const bg = sky.canvas(), fg = land.canvas(), stars = starField(W, H * 0.75, Math.round((W * H) / 560), 29), moonCv = layer(60, 60, (b) => moon(b, 30, 30, 22));
  return (g, t) => { g.drawImage(bg, 0, 0); drawStars(g, stars, t); shooting(g, t, W, H * 0.6); g.drawImage(moonCv, mx - 30, my - 30); g.drawImage(fg, 0, 0); particles(g, Math.round(W / 14), t, 9000, (u, a, c, i) => ({ x: a * W * 1.2 - u * 50 + Math.sin(u * 14 + i) * 9, y: u * (H + 10) * (0.6 + c * 0.5) - 5 + c * H * 0.3, c: ['#7a3f5c', '#5c2f58', '#8f5466', '#4a2a5a'][i % 4], s: c > 0.5 ? 2 : 1 })); fireflies(g, Math.round(W / 7), t, W, H * 0.12, H - 8); };
}

// ---------- a sala das engrenagens ----------
const BRASS = ['#2c1620', '#4e2a28', '#7e4a30', '#b57a3c', '#e2ac52', '#ffe09a'], COPPER = ['#2a1226', '#54202e', '#8a3a34', '#c05f3e', '#e8925a', '#ffc99a'];
/** Uma engrenagem em N quadros de rotação (um dente), para girar sem recalcular. */
function gearFrames(r, teeth, T, n = 6) {
  return Array.from({ length: n }, (_, k) => layer(r * 2 + 3, r * 2 + 3, (b) => { const c = r + 1, rot = (k / n) * ((Math.PI * 2) / teeth); b.each(0, 0, b.w, b.h, (x, y) => { const dx = x - c, dy = y - c, d = Math.hypot(dx, dy), a = Math.atan2(dy, dx) + rot, tooth = ((a / (Math.PI * 2)) * teeth % 1 + 1) % 1 < 0.55, R = tooth ? r : r * 0.84; if (d > R) return null; const spoke = ((a / (Math.PI * 2)) * 5 % 1 + 1) % 1; if (d < r * 0.1) return T[0]; if (d > r * 0.3 && d < r * 0.66 && spoke > 0.28) return null; const l = (-dx * 0.5 - dy * 0.8) / r, e = d > R - 1.4 || Math.abs(d - r * 0.66) < 0.8 || Math.abs(d - r * 0.3) < 0.8; return T[clamp(Math.floor(2.4 + l * 2.4 + (e ? (l > 0 ? 1 : -1) : 0) + (bayer(x, y) - 0.5)), 1, 5)]; }); }));
}
export function gearScene(W, H) {
  const fire = [W * 0.5, H + 20], bg = layer(W, H, (b) => {
    bricks(b, 0, 0, W, H, ['#140a1c', '#22102a', '#361a38', '#522a48', '#7a4252', '#a8645a'], { bw: 16, bh: 8, seed: 14, light: (x, y) => clamp(2.2 - Math.hypot((x - fire[0]) / (W * 0.6), (fire[1] - y) / (H * 0.55)) * 3, -1.4, 1.8) });
    const pipe = (x0, y0, x1, y1, w) => { const v = x0 === x1; for (let i = 0; i <= Math.abs(v ? y1 - y0 : x1 - x0); i++) for (let k = 0; k < w; k++) { const c = COPPER[clamp(Math.round(4 - Math.abs(k - w * 0.3) / (w * 0.18)), 0, 5)]; b.px(v ? x0 + k : Math.min(x0, x1) + i, v ? Math.min(y0, y1) + i : y0 + k, i % 46 < 3 ? BRASS[clamp(4 - Math.round(Math.abs(k - w * 0.3) / (w * 0.2)), 0, 5)] : c); } };
    pipe(0, 34, W, 34, 7); pipe(0, 48, W, 48, 4); for (const u of [0.025, 0.965]) pipe(Math.round(W * u), 34, Math.round(W * u), H, 8); pipe(Math.round(W * 0.06), 48, Math.round(W * 0.06), H, 4); pipe(0, H - 30, W, H - 30, 8);
    for (let i = 0; i < W / 90; i++) { const x = Math.round((i + 0.5) * 90); b.disc(x, 38, 8, BRASS[1]); b.disc(x, 38, 7, BRASS[4]); b.disc(x, 38, 5, '#fff1d0'); for (let a = 0; a < 8; a++) b.px(x + Math.round(Math.cos(a * 0.785) * 4), 38 + Math.round(Math.sin(a * 0.785) * 4), '#85503a'); }
    planks(b, 0, H - 8, W, 8, BRASS, { size: 4, seed: 3 });
  });
  const G = [[34, 14, BRASS], [24, 10, COPPER], [46, 18, BRASS], [18, 8, BRASS]].map(([r, n, T]) => ({ r, n, f: gearFrames(r, n, T) })), small = W < 260;
  const put = [[0.0, 0.16, 2, 1], [0.1, 0.1, 1, -1], [1.0, 0.2, 0, 1], [0.94, 0.12, 3, -1], [-0.01, 0.48, 0, -1], [0.055, 0.575, 3, 1], [1.01, 0.52, 2, 1], [0.95, 0.62, 1, -1], [0.02, 0.86, 2, 1], [0.16, 0.93, 1, -1], [0.985, 0.88, 2, -1], [0.85, 0.95, 0, 1]].filter(([u, v]) => !small || ((u <= 0.02 || u >= 0.985) && v > 0.45)); // na tela estreita, só as das bordas, longe do texto
  const gl = halo(60, '#ff8a35', 0.28), dials = Array.from({ length: Math.ceil(W / 90) }, (_, i) => Math.round((i + 0.5) * 90));
  return (g, t) => {
    g.drawImage(bg, 0, 0); g.globalAlpha = 0.5 + 0.15 * Math.sin(t / 300); for (let i = 0; i < W / 120; i++) g.drawImage(gl, Math.round(i * 120), H - 66); g.globalAlpha = 1;
    for (const [u, v, k, dir] of put) { const q = G[k], n = q.f.length, i = Math.floor((t / (46 * q.n)) * 10) % n; g.drawImage(q.f[dir > 0 ? i : n - 1 - i], Math.round(u * W - q.r), Math.round(v * H - q.r)); }
    g.fillStyle = '#c8484c'; dials.forEach((x, i) => { const a = -2.4 + (0.5 + 0.5 * Math.sin(t / 1300 + i * 1.9)) * 3; for (let r = 0; r < 4; r++) g.fillRect(Math.round(x + Math.cos(a) * r), Math.round(38 + Math.sin(a) * r), 1, 1); });
    for (let k = 0; k < 4; k++) { const x = Math.round(W * (0.12 + k * 0.26)), u = (t / 4200 + k * 0.31) % 1; if (u < 0.5) smoke(g, x, 46, u * 4200, { n: 4, rise: -26, drift: 12, r: 3, tones: ['#fff1d0', '#d8b8c0', '#8a6a8a'], life: 2100 }); }
    particles(g, Math.round(W / 10), t, 4600, (u, a, c, i) => ({ x: a * W + Math.sin(u * 6 + i) * 6, y: H - u * H * 0.7 * c, c: u < 0.3 ? '#fff0ae' : u < 0.6 ? '#ffb648' : '#e0522a' }));
  };
}

// ---------- o pátio de treino ----------
export function yardScene(W, H) {
  const sky = new Buf(W, H), base = H - 30, sx = Math.round(W * 0.5), sy = base - 64; paintSky(sky, ['#070519', '#0c0a26', '#131036', '#1c1749', '#28205c', '#382c70', '#4e3f88', '#6a5aa4', '#9284c4', '#c4bae4', '#f1ecff'], { sx, sy, reach: 80, lift: 0.42, rays: 0.05, t: 1500, base: 0, span: 0.4 }); const land = new Buf(W, H);
  mountains(land, { base, seed: 81, lit: (x) => (x < sx ? 1 : -1), peaks: Array.from({ length: 11 }, (_, i) => { const x = (i / 10) * W; return { x, y: base - 24 - (Math.abs(x - sx) / W) * 90 - hash(i, 4) * 18 }; }), tones: ['#6a2f72', '#7c3a78', '#b85a7a', '#e8806e'], mist: ['#c8607a', '#f08a6a'], mistH: 30 });
  bricks(land, 0, base - 18, W, 34, ['#4a2348', '#6a3454', '#8e4a5e', '#b86a66', '#e09a74'], { bw: 12, bh: 6, seed: 5 }); for (let x = 0; x < W; x += 14) land.rect(x, base - 24, 8, 6, '#8e4a5e'); land.rect(0, base - 18, W, 1, '#f2b884');
  for (let i = 0; i * 84 < W; i++) { const x = 30 + i * 84; land.rect(x, base - 66, 2, 60, C.wood[1]); land.disc(x + 0.5, base - 67, 1, '#ffdc7e'); }
  for (let y = base + 12; y < H; y++) for (let x = 0; x < W; x++) land.px(x, y, pick(['#7a4636', '#a1653f', '#c98a50', '#e8b070'], 0.9 - ((y - base) / 24) * 0.5 + (noise(x / 8, y) - 0.5) * 0.4, x, y, 1));
  for (let i = 0; i * 84 < W; i++) { const x = 72 + i * 84, y = base + 16; if (i % 2) { land.rect(x - 1, y - 16, 3, 16, C.wood[2]); land.rect(x - 8, y - 13, 17, 3, C.wood[3]); land.disc(x, y - 18, 3, '#e8c07a'); land.disc(x, y - 9, 4, '#c98a50'); } else { land.disc(x, y - 10, 8, '#fff1d0'); land.disc(x, y - 10, 6, '#d9604f'); land.disc(x, y - 10, 4, '#fff1d0'); land.disc(x, y - 10, 2, '#d9604f'); land.rect(x - 6, y - 3, 2, 6, C.wood[1]); land.rect(x + 5, y - 3, 2, 6, C.wood[1]); } }
  nightfall(land, { k: 1, tint: [0.36, 0.3, 0.46] });
  const bg = sky.canvas(), fg = land.canvas(), stars = starField(W, base, Math.round((W * H) / 520), 33), moonCv = layer(72, 72, (b) => moon(b, 36, 36, 30)), torch = halo(30, '#ff9f46', 0.55), cl = cloudField(W, { n: Math.round(W / 60), y0: 10, y1: H * 0.7, w0: 50, w1: 130, seed: 19, tones: ['#110e34', '#1c1848', '#322a66', '#544a8c'], lx: 0, ly: 0.8, speed: 1.6 }), cols = ['#8a3350', '#1d6484', '#4c36a0', '#9c6a34', '#2c6058'];
  return (g, t) => { g.drawImage(bg, 0, 0); drawStars(g, stars, t); g.drawImage(moonCv, sx - 36, sy - 36); drawClouds(g, cl, W, t); g.drawImage(fg, 0, 0); for (let i = 0; i * 84 < W; i++) { const x = 73 + i * 84, y = base - 22; g.globalAlpha = 0.6 + 0.2 * Math.sin(t / 170 + i * 2); g.drawImage(torch, x - 30, y - 30); g.globalAlpha = 1; g.fillStyle = '#1c1030'; g.fillRect(x - 1, y, 3, 8); for (let k = 0; k < 7; k++) { const w = Math.max(0, 2 - Math.floor(k / 3)), o = Math.round(Math.sin(t / 110 + i + k) * (k / 7)); g.fillStyle = k < 2 ? '#fff0a8' : k < 4 ? '#ffc04f' : '#ff8a35'; g.fillRect(x - w + o, y - k, w * 2 + 1, 1); } } for (let i = 0; i * 84 < W; i++) { const x = 32 + i * 84; for (let k = 0; k < 22; k++) { const y = base - 64 + Math.round(Math.sin(t / 210 - k * 0.45 + i) * (k / 22) * 2.4); g.fillStyle = k % 7 === 6 ? '#8a86b4' : cols[i % 5]; g.fillRect(x + k, y, 1, 12 - Math.floor(k / 8)); } } };
}
