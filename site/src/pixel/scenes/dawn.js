// O vale da forja à noite (topo do site): lua sobre o lago, via láctea, montanhas, moinho e a forja acesa, com o ferreiro do app martelando.
import { Buf, bayer, clamp, hash, layer, noise } from '../core.js';
import { C, paintSky, moon, cloudField, drawClouds, drawStars, starField, milkyWay, shooting, fireflies, nightfall, over, mountains, pine, tree, grass, planks, bricks, smoke, particles, halo } from '../paint.js';
import { smithSprite, SIZE } from '../smith-sprite.js';

/** A cabana da forja: pedra embaixo, enxaimel em cima, telhado de palha, boca em brasa e chaminé. (x, y) = canto de baixo à esquerda. */
export function forgeHut(b, x, y) {
  const w = 84, wall = 34;
  bricks(b, x + 60, y - 78, 13, 46, C.stone, { bw: 6, bh: 4, seed: 4 }); b.rect(x + 58, y - 80, 17, 3, C.stone[4]); b.rect(x + 58, y - 78, 17, 1, C.stone[1]);
  planks(b, x + 4, y - wall, w - 8, wall, ['#5f3a3a', '#8a5a46', '#e0b27a', '#f2cd92', '#ffe2ae'], { size: 60, seed: 2 });
  bricks(b, x + 2, y - 13, w - 4, 13, C.stone, { bw: 9, bh: 4, seed: 8 });
  for (const i of [4, 26, 58, w - 8]) { b.rect(x + i, y - wall, 4, wall, C.wood[2]); b.rect(x + i, y - wall, 1, wall, C.wood[4]); b.rect(x + i + 3, y - wall, 1, wall, C.wood[0]); }
  b.rect(x + 2, y - wall, w - 4, 4, C.wood[2]); b.rect(x + 2, y - wall, w - 4, 1, C.wood[4]); b.rect(x + 2, y - 15, w - 4, 2, C.wood[1]);
  // telhado de palha
  for (let j = 0; j < 30; j++) { const a = Math.round(x + 22 - j * 0.98), e = x + w - 22 + j * 0.98; for (let i = a; i < e; i++) { const k = (j % 6 === 5 ? 0 : 1) + (noise(i / 2.2 + j * 0.8, 3) > 0.55 ? 1 : 0) + (i > x + w * 0.35 ? 0 : 1); b.px(i, y - wall - 29 + j, ['#5c2a34', '#8f4a3a', '#c7793f', '#eba552', '#ffd27a'][clamp(k, 0, 4)]); } }
  b.rect(x + 21, y - wall - 30, w - 42, 2, '#ffd27a');
  // boca da forja, janela acesa e placa da bigorna
  b.each(x + 31, y - 28, 25, 28, (i, j) => { const u = i - (x + 43), v = j - (y - 15); if (v < 0 && u * u + v * v > 156) return null; if (v < 0 ? u * u + v * v > 112 : Math.abs(u) > 10) return C.stone[v < 0 && u < 0 ? 4 : 2]; return C.fire[clamp(Math.floor(((j - (y - 27)) / 27) * 5 + bayer(i, j) * 1.2), 0, 5)]; });
  b.rect(x + 11, y - 29, 13, 12, C.wood[1]); b.rect(x + 12, y - 28, 11, 10, '#ffdc7e'); b.rect(x + 12, y - 28, 11, 2, '#fff0ae'); b.rect(x + 17, y - 28, 1, 10, C.wood[1]); b.rect(x + 12, y - 23, 11, 1, C.wood[1]);
  b.rect(x + 63, y - 28, 17, 12, C.wood[4]); b.rect(x + 63, y - 28, 17, 1, C.wood[5]); b.rect(x + 63, y - 17, 17, 1, C.wood[1]);
  b.sprite(['xxxxxxxxx', '.xxxxxxx.', '...xxx...', '..xxxxx..'], { x: C.ink }, x + 67, y - 24);
  return { door: [x + 43, y - 8], chimney: [x + 66, y - 82] };
}
/** Aquece uma cor (o clarão do fogo). */
const warm = (c, v) => { const r = c & 255, g = (c >> 8) & 255, b = (c >> 16) & 255; return ((255 << 24) | (Math.round(b * (1 - v * 0.3)) << 16) | (Math.min(255, Math.round(g + 44 * v)) << 8) | Math.min(255, Math.round(r + 105 * v))) >>> 0; };
/** O moinho (sem as pás); devolve o eixo. */
export function windmill(b, x, y) {
  for (let j = 0; j < 40; j++) { const w = Math.round(6 + j * 0.13); for (let i = -w; i <= w; i++) b.px(x + i, y - 40 + j, i > w * 0.35 ? '#fff0c8' : i > -w * 0.3 ? '#e6c08e' : '#a9757a'); }
  for (let j = 0; j < 12; j++) { const w = Math.min(8, 2 + j); for (let i = -w; i <= w; i++) b.px(x + i, y - 51 + j, ['#7a3350', '#a5455a', '#e07a62'][i > 2 ? 2 : i > -3 ? 1 : 0]); }
  b.rect(x - 2, y - 9, 5, 9, C.wood[1]); b.rect(x - 2, y - 27, 4, 5, '#ffdc7e'); b.rect(x, y - 27, 1, 5, C.wood[1]);
  return [x, y - 41];
}
export function sails(g, [x, y], t, len = 25) {
  for (let k = 0; k < 4; k++) {
    const a = t / 2600 + (k * Math.PI) / 2, c = Math.cos(a), s = Math.sin(a);
    for (let r = 2; r < len; r += 0.7) { if (r > 6) for (let q = 1; q < 6; q += 0.7) { g.fillStyle = Math.round(r) % 5 === 0 || q > 5 ? '#2c2a5c' : '#7c86b8'; g.fillRect(Math.round(x + c * r - s * q), Math.round(y + s * r + c * q), 1, 1); } g.fillStyle = '#15143a'; g.fillRect(Math.round(x + c * r), Math.round(y + s * r), 1, 1); }
  }
  g.fillStyle = C.wood[0]; g.fillRect(x - 1, y - 1, 3, 3);
}
export function birds(g, t, W, y0, n = 6, color = '#3a226e') {
  g.fillStyle = color;
  for (let i = 0; i < n; i++) { const x = Math.round(((t / 90 + i * 11 + (i % 2) * 5) % (W + 60)) - 30), y = y0 + (i % 3) * 5 + Math.round(Math.sin(t / 900 + i) * 3), f = Math.floor(t / 180 + i) % 2; g.fillRect(x - 2, y - f, 2, 1); g.fillRect(x, y, 1, 1); g.fillRect(x + 1, y - f, 2, 1); }
}

export function valleyScene(W, H) {
  const tall = W < 260, hy = Math.round(H * (tall ? 0.76 : 0.69)), sx = Math.round(W * (tall ? 0.56 : 0.7)), sy = hy - (tall ? 24 : 34), sr = tall ? 18 : 27;
  const gyAt = (x) => H - 30 + (noise(x / 40, 6) - 0.5) * 5 - clamp((x - W * 0.5) / (W * 0.1)) * 14 + clamp((W * 0.12 - x) / 40) * 6;
  const sky = new Buf(W, hy + 2), skyCv = document.createElement('canvas'); skyCv.width = W; skyCv.height = sky.h;
  const sg = skyCv.getContext('2d'), skyIm = new ImageData(new Uint8ClampedArray(sky.d.buffer), W, sky.h);
  const toward = (x) => (x < sx ? 1 : -1);
  const back = layer(W, hy + 1, (b) => {
    const m = (x, y, l = 1, r = 1) => ({ x: sx + x, y: hy - y, l, r });
    mountains(b, { base: hy, seed: 5, lit: toward, peaks: [m(-250, 92, 1.1), m(-180, 66), m(-118, 84, 0.95), m(-64, 46, 1.1, 0.9), m(70, 52, 0.9, 1.1), m(124, 82), m(190, 62), m(250, 96), m(-330, 70), m(330, 72), m(-400, 90), m(400, 90), m(-500, 80), m(500, 80)], tones: ['#12123c', '#17184a', '#2c3676', '#4a5a9c'], snow: ['#39427e', '#93a4d4', '#e6edfd'], snowDepth: 10, mist: ['#1c2158', '#2a3270', '#3a4688'], mistH: 30 });
    mountains(b, { base: hy, seed: 12, lit: toward, peaks: [m(-290, 58, 1.4, 1.6), m(-210, 40, 1.5, 1.6), m(-145, 50, 1.3, 1.4), m(-92, 24, 1.6, 1.6), m(104, 30, 1.6, 1.4), m(160, 54, 1.4, 1.4), m(230, 38, 1.6, 1.6), m(310, 60, 1.5, 1.5), m(-380, 50, 1.5, 1.5), m(390, 50, 1.5, 1.5), m(-470, 60, 1.5, 1.5), m(470, 50, 1.5, 1.5)], tones: ['#0a0a2a', '#0e0f36', '#1a2056', '#2e3a78'], mist: ['#141846', '#20285e'], mistH: 14 });
    for (let i = 0; i < W * 0.5; i++) { const x = Math.round(hash(i, 3) * W), d = Math.abs(x - sx); if (d < 62 + hash(i, 9) * 26) continue; pine(b, x, hy + 1 - Math.round(hash(i, 5) * 3), 6 + Math.round(hash(i, 4) * 9 + clamp((d - 70) / 130) * 9), ['#070922', '#0b0e2e', '#18224e', '#34447e'], toward(x)); }
  });
  let hut = null, mill = null;
  const front = layer(W, H, (b) => {
    const bank = (x) => hy + 4 + Math.pow(clamp((0.38 - Math.abs(x - sx) / W) / 0.22), 1.7) * (H - hy) + (noise(x / 9, 3) - 0.5) * 3 - (x < W * 0.34 ? clamp((W * 0.34 - x) / 60) * 12 : 0);
    const G = ['#060e26', '#091832', '#0d2440', '#13344e', '#1d4a5e', '#31687a', '#5f98a0'];
    for (let x = 0; x < W; x++) {
      const y0 = Math.round(bank(x));
      for (let y = y0; y < H; y++) { // campos arados em faixas que acompanham a encosta
        const d = y - y0, f = Math.floor(d / 13 + noise(x / 37, 14) * 2.2), furrow = (d + Math.floor(x * 0.18 * (f % 2 ? 1 : -1))) % 4 === 0, kind = hash(f, 41);
        const k = d === 0 ? 6 : d < 3 ? 4 : 3.4 - d / 34 + (kind > 0.6 ? 0.8 : kind < 0.3 ? -0.5 : 0) + (furrow && kind > 0.35 ? (kind > 0.75 ? 1 : -0.8) : 0) + (x < sx ? clamp(x / sx) * 0.9 : 0);
        b.px(x, y, G[clamp(Math.floor(k + (bayer(x, y) - 0.5) * 0.9), 0, 6)]);
      }
    }
    const mx = Math.round(W * 0.047); if (!tall) { const q = new Buf(W, H); mill = windmill(q, mx, Math.round(bank(mx)) + 3); over(b, nightfall(q, { k: 1.15 })); }
    for (let i = 0; i < W * 0.14; i++) { const x = Math.round(hash(i, 21) * W); if (Math.abs(x - sx) / W < 0.2 || Math.abs(x - mx) < 16) continue; pine(b, x, Math.round(bank(x)) + 4 + Math.round(hash(i, 22) * 8), 12 + Math.round(hash(i, 23) * 14), ['#050b20', '#08142c', '#10284a', '#28506e'], toward(x)); }
    for (let x = 0; x < W; x++) { const y0 = Math.round(gyAt(x)); for (let y = y0; y < H; y++) { const d = y - y0; b.px(x, y, d < 10 ? C.grass[clamp(Math.floor((1 - d / 10) * 4 + (bayer(x, y) - 0.5)), 0, 5)] : C.soil[clamp(4 - Math.floor((d - 10) / 9 + bayer(x, y)), 1, 4)]); } }
    if (!tall) tree(b, W - 4, Math.round(gyAt(W - 6)) + 2, 25, ['#061426', '#0a2236', '#103648', '#1f565e', '#478a88'], -1, 8, ['#0c0a20', '#15102c', '#20183c']);
    const q = new Buf(W, H); hut = forgeHut(q, Math.round(W * (tall ? 0.6 : 0.785)), Math.round(gyAt(W * 0.85)) + 2); nightfall(q, { k: 1.05 });
    // o clarão da fornalha nas paredes e no chão em volta da porta
    for (let y = 0; y < H; y++) for (let x = Math.max(0, hut.door[0] - 60); x < Math.min(W, hut.door[0] + 60); x++) { const v = 1 - Math.hypot((x - hut.door[0]) / 56, (y - hut.door[1]) / 34), i = y * W + x; if (v <= 0 || v * 0.95 < bayer(x, y)) continue; if (q.d[i] && Math.abs(x - hut.door[0]) > 12) q.d[i] = warm(q.d[i], v); else if (!q.d[i] && y >= gyAt(x) - 1 && y < gyAt(x) + 9) b.d[i] = warm(b.d[i], v); }
    over(b, q);
    grass(b, gyAt, C.grass, { seed: 5, tall: 5, density: 0.75, flowers: ['#8fa6ff', '#c9b8ff', '#7fe0d8', '#ffd98a'] });
    for (let x = 0; x < W; x++) if (hash(x, 77) > 0.55) b.px(x, gyAt(x), '#8fc0c4');
  });
  const clouds = cloudField(W, { n: tall ? 4 : 7, y0: H * 0.05, y1: hy - 62, w0: 34, w1: 92, seed: 4, tones: C.nightCloud, lx: 0.45, ly: 0.7, speed: 1.6 });
  const glow = halo(34, '#ff9f46', 0.5), stars = starField(W, hy, Math.round((W * hy) / 420), 9), milky = milkyWay(W, Math.round(hy * 0.92), 5, -0.05), smith = smithSprite(), smX = Math.round(W * (tall ? 0.04 : 0.575)), smY = Math.round(gyAt(smX + 30)) + 3 - SIZE.h;
  let skyAt = -1;
  const moonCv = layer(sr * 2 + 6, sr * 2 + 6, (b) => moon(b, sr + 3, sr + 3, sr)), moonOver = (g) => g.drawImage(moonCv, sx - sr - 3, sy - sr - 3); // por cima das estrelas
  return (g, t) => {
    const tick = Math.floor(t / 160);
    if (tick !== skyAt) { skyAt = tick; paintSky(sky, C.moonlit, { h: sky.h, sx, sy, reach: tall ? 52 : 74, lift: 0.6, rays: 0.05, t: t * 0.6, base: 0, span: 0.36 }); moon(sky, sx, sy, sr); sg.putImageData(skyIm, 0, 0); }
    g.drawImage(skyCv, 0, 0); g.globalAlpha = 0.8; g.globalCompositeOperation = 'lighten'; g.drawImage(milky, 0, 0); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; drawStars(g, stars, t); shooting(g, t, W, hy); moonOver(g); drawClouds(g, clouds, W, t); g.drawImage(back, 0, 0);
    // o lago: o céu refletido linha a linha, com o rastro da lua
    for (let j = 0; j < H - hy; j++) { const src = hy - 1 - Math.round(j * 1.5); if (src < 0) break; g.drawImage(g.canvas, 0, src, W, 1, Math.round(Math.sin(t / 420 + j * 0.8) * (0.5 + j * 0.05)), hy + j, W, 1); }
    g.globalAlpha = 0.28; g.fillStyle = '#0a0a30'; g.fillRect(0, hy, W, H - hy); g.globalAlpha = 1;
    for (let j = 1; j < 62; j++) { const w = 5 + j * 0.34, n = hash(j, Math.floor(t / 220 + j * 0.37)); if (n < 0.14) continue; g.fillStyle = n > 0.6 ? '#f1f4ff' : n > 0.3 ? '#9eb0d9' : '#4f5da2'; g.fillRect(Math.round(sx - w * n + (hash(j, 8) - 0.5) * 6), hy + j, Math.round(w * 2 * n), 1); }
    g.drawImage(front, 0, 0);
    if (mill) sails(g, mill, t);
    smoke(g, hut.chimney[0], hut.chimney[1], t, { rise: 78, drift: -34, r: 5, tones: ['#5a6098', '#41467e', '#2b2f66'] });
    g.globalAlpha = 0.5 + 0.18 * Math.sin(t / 170); g.drawImage(glow, 0, 0, 68, 46, hut.door[0] - 34, hut.door[1] - 36, 68, 46); g.globalAlpha = 1;
    g.drawImage(smith({ stage: 4, mood: 'working', t }), smX, smY);
    particles(g, 26, t, 4200, (u, a, c) => ({ x: hut.door[0] - 30 + a * 70 - u * 46 * c, y: hut.door[1] - u * 110 - a * 8, c: u < 0.35 ? '#fff0ae' : u < 0.7 ? '#ffb648' : '#ff6b3d', a: u > 0.85 ? 0.5 : 1 }));
    fireflies(g, Math.round(W / 14), t, W, hy + 8, H - 16);
  };
}
