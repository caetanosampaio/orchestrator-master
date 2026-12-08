import { FLAT } from './ascii-art2d.js';
// Renderizador ASCII da forja: uma cena 3D pequena (bigorna + espada girando + faíscas) sombreada em tons de glifos, com pontilhado (halftone) e fumaça ao fundo.
// Tudo em CPU e puro: `renderFrame` devolve o texto do quadro e o mesmo `t` dá o mesmo quadro (testável em Node, sem WebGL nem canvas).
// Estilo: monocromático, densidade do glifo = luz (referência: imagens de dithering/ASCII em tela cheia).

const RAMP = " .'`:;-~+=xo*#%@";
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const hash = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };

// ruído de valor 2D/3D barato para a fumaça
function vnoise(x, y, z) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z), xf = x - xi, yf = y - yi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf), w = zf * zf * (3 - 2 * zf);
  const h = (a, b, c) => hash(a * 57 + b * 113 + c * 31);
  const l = (p, q, r) => p + (q - p) * r;
  return l(l(l(h(xi, yi, zi), h(xi + 1, yi, zi), u), l(h(xi, yi + 1, zi), h(xi + 1, yi + 1, zi), u), v), l(l(h(xi, yi, zi + 1), h(xi + 1, yi, zi + 1), u), l(h(xi, yi + 1, zi + 1), h(xi + 1, yi + 1, zi + 1), u), v), w);
}
const fbm = (x, y, z) => vnoise(x, y, z) * 0.55 + vnoise(x * 2.1, y * 2.1, z * 1.3) * 0.3 + vnoise(x * 4.3, y * 4.3, z * 1.7) * 0.15;

const box = (x, y, z, hx, hy, hz) => {
  const qx = Math.abs(x) - hx, qy = Math.abs(y) - hy, qz = Math.abs(z) - hz;
  const ox = qx > 0 ? qx : 0, oy = qy > 0 ? qy : 0, oz = qz > 0 ? qz : 0;
  return Math.sqrt(ox * ox + oy * oy + oz * oz) + Math.min(Math.max(qx, qy, qz), 0);
};
const sphere = (x, y, z, r) => Math.sqrt(x * x + y * y + z * z) - r;
const capsule = (x, y, z, h, r) => { const yy = y - clamp(y, -h, h); return Math.sqrt(x * x + yy * yy + z * z) - r; };
// segmento de lâmina: afunila até a ponta quando `tip`; o corte do fim (quebrada) é serrilhado
const blade = (x, y, z, y0, y1, tip, jag) => {
  let hw = 0.13;
  if (tip) hw *= Math.pow(clamp((y - y0) / 0.32, 0, 1), 0.75);
  const yy = jag ? y + 0.035 * Math.sin(x * 70) : y;
  return Math.max(Math.abs(x) - hw, Math.abs(z) - 0.022, Math.abs(yy - (y0 + y1) / 2) - (y1 - y0) / 2);
};

// Elmo de cruzado (busto): cabeça com fenda em cruz, furos de respiro, cume e ombreiras. Gira devagar de um lado a outro.
function makeHelm(t) {
  const a = 0.75 * Math.sin(t * 0.4) - 0.15, ca = Math.cos(a), sa = Math.sin(a);
  const field = (x, y, z) => {
    const bd = Math.sqrt(x * x + (y - 0.2) * (y - 0.2) + z * z) - 1.55; if (bd > 0.3) return bd;
    const px = x * ca - z * sa, pz = x * sa + z * ca;
    const ex = px / 0.72, ey = (y - 0.72) / 0.86, ez = pz / 0.78;
    let d = (Math.sqrt(ex * ex + ey * ey + ez * ez) - 1) * 0.6;                          // crânio
    d = Math.max(d, y - 1.5);                                                            // topo achatado
    d = Math.min(d, Math.max(Math.sqrt(px * px + pz * pz) - 0.55, Math.abs(y - 0.05) - 0.4) * 0.9); // pescoço/gorjal
    d = Math.min(d, box(px, y + 0.5, pz, 0.95, 0.12, 0.45) - 0.05); // ombreira
    const hs = Math.max(Math.abs(px) - 0.6, Math.abs(y - 0.85) - 0.06, pz + 0.15);   // fenda horizontal
    const vs = Math.max(Math.abs(px) - 0.05, Math.abs(y - 0.7) - 0.62, pz + 0.15);    // fenda vertical
    d = Math.max(d, -hs, -vs);
    for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) d = Math.max(d, -(sphere(px - 0.18 - i * 0.12, y - 0.42 + j * 0.1, pz + 0.72, 0.035))); // respiros
    d = Math.min(d, box(px, y - 1.55, pz, 0.03, 0.1, 0.5) - 0.01);                       // cume
    return d;
  };
  return { field, mat: () => 1 };
}

// Caveira de dragão (crânio com chifres, mandíbula que abre e fecha), de luz rasante e muito contraste.
const ell = (x, y, z, rx, ry, rz) => { const a = x / rx, b = y / ry, c = z / rz; return (Math.sqrt(a * a + b * b + c * c) - 1) * Math.min(rx, ry, rz); };
const smin3 = (a, b, k) => { const h = clamp(0.5 + 0.5 * (b - a) / k, 0, 1); return b + (a - b) * h - k * h * (1 - h); };
const cap3 = (px, py, pz, ax, ay, az, bx, by, bz, r0, r1) => {
  const ex = bx - ax, ey = by - ay, ez = bz - az, h = clamp(((px - ax) * ex + (py - ay) * ey + (pz - az) * ez) / (ex * ex + ey * ey + ez * ez), 0, 1);
  const dx = px - ax - ex * h, dy = py - ay - ey * h, dz = pz - az - ez * h; return Math.sqrt(dx * dx + dy * dy + dz * dz) - (r0 + (r1 - r0) * h);
};
function makeSkull(t) {
  const a = 0.55 * Math.sin(t * 0.35) + 0.2, ca = Math.cos(a), sa = Math.sin(a), open = 0.16 + 0.1 * Math.sin(t * 0.9), co = Math.cos(open), so = Math.sin(open);
  const field = (x, y, z) => {
    const bd = Math.sqrt(x * x + (y - 0.35) * (y - 0.35) + z * z) - 1.9; if (bd > 0.3) return bd;
    const px = x * ca - z * sa, pz = x * sa + z * ca, ax = Math.abs(px);
    let d = ell(px, y - 0.38, pz - 0.05, 0.64, 0.62, 0.72);                                 // crânio
    d = smin3(d, ell(px, y + 0.12, pz + 0.22, 0.44, 0.46, 0.46), 0.16);                     // maxilar
    d = smin3(d, cap3(ax, y - 0.0, pz, 0.46, 0.02, -0.34, 0.54, -0.08, 0.12, 0.1, 0.07), 0.1); // maçãs do rosto
    d = smin3(d, ell(ax - 0.5, y - 0.62, pz + 0.18, 0.14, 0.11, 0.2), 0.12);                // arcos das sobrancelhas
    d = Math.max(d, -(sphere(ax - 0.22, y - 0.12, pz + 0.5, 0.18)));                          // órbitas (fundas)
    d = Math.max(d, -(ell(px, y + 0.1, pz + 0.64, 0.075, 0.13, 0.2)));                       // cavidade nasal
    d = Math.max(d, -(ell(ax - 0.62, y - 0.18, pz - 0.02, 0.12, 0.2, 0.18)));                // têmporas
    for (let i = -3; i <= 3; i++) d = Math.min(d, box(px - i * 0.085, y + 0.43 - Math.abs(i) * 0.004, pz + 0.55 - Math.abs(i) * Math.abs(i) * 0.012, 0.034, 0.09, 0.03) - 0.006); // dentes de cima
    const jy = y + 0.3, jz = pz - 0.1, qy = jy * co - jz * so, qz = jy * so + jz * co;      // mandíbula gira em torno da articulação
    let j = ell(px, qy + 0.38, qz + 0.34, 0.34, 0.13, 0.34);
    j = Math.max(j, -ell(px, qy + 0.36, qz + 0.34, 0.24, 0.11, 0.26));
    j = Math.min(j, cap3(ax, qy, qz, 0.34, -0.3, 0.18, 0.46, 0.2, 0.2, 0.06, 0.06));
    for (let i = -2; i <= 2; i++) j = Math.min(j, box(px - i * 0.085, qy + 0.27, qz + 0.5 - Math.abs(i) * Math.abs(i) * 0.014, 0.03, 0.08, 0.028) - 0.005); // dentes de baixo
    d = Math.min(d, j);
    d = Math.min(d, cap3(ax, y, pz, 0.46, 0.78, 0.0, 0.8, 1.15, 0.02, 0.13, 0.07), cap3(ax, y, pz, 0.8, 1.15, 0.02, 0.68, 1.62, -0.2, 0.07, 0.015)); // chifres
    d = Math.min(d, cap3(ax, y, pz, 0.3, 0.88, 0.1, 0.34, 1.3, 0.05, 0.07, 0.015));
    return d;
  };
  return { field, mat: () => 1 };
}

function makeField(t, broken, scene) {
  if (scene === 'helm') return makeHelm(t);
  if (scene === 'skull') return makeSkull(t);
  const a = 0.5 + 0.32 * Math.sin(t * 0.35), ca = Math.cos(a), sa = Math.sin(a);
  const b = 0.35 + 0.8 * Math.sin(t * 0.45), cb = Math.cos(b), sb = Math.sin(b);
  let mat = 0;
  const anvil = (x, y, z) => {
    const bx = x - 0.3, by = y + 0.55, bd = Math.sqrt(bx * bx + by * by + z * z) - 1.3;
    if (bd > 0.3) return bd;
    const px = x * ca - z * sa, pz = x * sa + z * ca;
    let d = box(px, y + 0.92, pz, 0.5, 0.1, 0.32) - 0.025;                   // base
    d = Math.min(d, box(px, y + 0.74, pz, 0.34, 0.09, 0.24) - 0.02);        // pé
    d = Math.min(d, box(px, y + 0.52, pz, 0.2, 0.16, 0.18) - 0.02);         // cintura
    d = Math.min(d, box(px, y + 0.28, pz, 0.6, 0.1, 0.27) - 0.025);         // mesa
    d = Math.min(d, box(px + 0.74, y + 0.28, pz, 0.17, 0.1, 0.2) - 0.02);   // calcanhar
    const h = clamp((px - 0.5) / 0.7, 0, 1), hy = 0.1 * (1 - h) + 0.03, hz = 0.27 * (1 - h) + 0.035; // bico (chifre)
    d = Math.min(d, Math.max(Math.abs(y + 0.28) - hy, Math.abs(pz) - hz, px - 1.2) * 0.8);
    return d;
  };
  const sword = (x, y, z) => {
    const rad = Math.sqrt(x * x + z * z), bd = Math.max(rad - 0.42, Math.abs(y - 1.2) - 1.1);
    if (bd > 0.25) return bd;
    const xr = x * cb - z * sb, zr = x * sb + z * cb;
    let d = blade(xr, y, zr, 0.25, broken ? 0.8 : 1.55, true, false);
    if (broken) d = Math.min(d, blade(xr - 0.06, y - 0.03, zr, 1.0, 1.55, false, true));
    d = Math.min(d, box(xr, y - 1.6, zr, 0.32, 0.035, 0.05) - 0.012);       // guarda
    d = Math.min(d, capsule(xr, y - 1.86, zr, 0.19, 0.038));                // empunhadura
    return Math.min(d, sphere(xr, y - 2.13, zr, 0.075));                    // pomo
  };
  const field = (x, y, z) => { const da = anvil(x, y, z), ds = sword(x, y, z); if (ds < da) { mat = 1; return ds; } mat = 0; return da; };
  return { field, mat: () => mat };
}

const LX = -0.5, LY = 0.72, LZ = -0.48; // luz de cima, à esquerda, do lado da câmera
const LL = Math.sqrt(LX * LX + LY * LY + LZ * LZ);


/** Luminosidade (0..1 por célula) -> texto: densidade do glifo = luz, com pontilhado ordenado e grade de pontos. */
function toGlyphs(lum, cols, rows, sparks, gamma = 1.15) {
  const out = new Array(rows);
  for (let j = 0; j < rows; j++) {
    let line = "";
    for (let i = 0; i < cols; i++) {
      let L = Math.pow(lum[j * cols + i], gamma);
      if ((i % 9 === 0) && (j % 5 === 0)) L = Math.max(L, 0.08); // grade de pontos
      const lv = L * (RAMP.length - 1), base = Math.floor(lv), idx = Math.min(RAMP.length - 1, base + (lv - base > BAYER[(j & 3) * 4 + (i & 3)] ? 1 : 0));
      line += RAMP[idx];
    }
    out[j] = line;
  }
  for (const [i, j, ch] of sparks) if (i >= 0 && i < cols && j >= 0 && j < rows) out[j] = out[j].slice(0, i) + ch + out[j].slice(i + 1);
  return out.join("\n");
}

/** Cena 2D (dragão, castelo): luminosidade vinda de ascii-art2d.js, mais fumaça pontilhada ao fundo. */
function renderFlat(cols, rows, { t, aspect, cx, cy, h, smoke }, flat) {
  const wpp = h / (rows * aspect), lum = new Float32Array(cols * rows), ctrX = cx * cols, ctrY = cy * rows;
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const wx = (i + 0.5 - ctrX) * wpp + flat.ox, wy = (ctrY - (j + 0.5)) * aspect * wpp + flat.oy;
    let L = flat.field(wx, wy, t);
    if (smoke > 0 && L < 0.15) { const nx = i / cols, ny = j / rows, vx = nx - 0.5, vy = ny - 0.5, vig = clamp(1 - (vx * vx * 1.3 + vy * vy * 1.9) * 2.1, 0, 1); L = Math.max(L, clamp((fbm(nx * 5.2 + t * 0.04, ny * 3.1 - t * 0.03, t * 0.05) - 0.4) * 1.5, 0, 1) * 0.3 * vig * smoke); }
    lum[j * cols + i] = L;
  }
  return toGlyphs(lum, cols, rows, []);
}

/**
 * Quadro ASCII `cols` x `rows` (linhas unidas por \n). `aspect` = altura/largura da célula do glifo (~1.9).
 * opts: t (segundos), cx/cy (centro da cena, fração da tela), h (altura do mundo visível: menor = objeto maior), broken (espada quebrada), smoke (0..1).
 */
export function renderFrame(cols, rows, { t = 0, aspect = 1.9, cx = 0.5, cy = 0.5, h = 3.8, broken = false, smoke = 0.35, scene = 'forge' } = {}) {
  if (FLAT[scene]) return renderFlat(cols, rows, { t, aspect, cx, cy, h, smoke }, FLAT[scene]);
  const { field, mat } = makeField(t, broken, scene), helm = scene === 'helm' || scene === 'skull';
  const [LX, LY, LZ] = helm ? [-0.93, 0.34, -0.2] : [-0.5, 0.72, -0.48], LL = Math.sqrt(LX * LX + LY * LY + LZ * LZ); // cenas escuras: luz rasante, de lado
  const wpp = h / (rows * aspect), ro = [0, 1.5, -6.2], cyW = scene === 'skull' ? 0.55 : 0.55;
  const out = new Array(rows), lum = new Float32Array(cols * rows);
  const ctrX = cx * cols, ctrY = cy * rows;
  for (let j = 0; j < rows; j++) {
    const wy = (ctrY - (j + 0.5)) * aspect * wpp + 0.55;
    for (let i = 0; i < cols; i++) {
      const wx = (i + 0.5 - ctrX) * wpp;
      let dx = wx - ro[0], dy = wy - ro[1], dz = -ro[2]; const dl = Math.sqrt(dx * dx + dy * dy + dz * dz); dx /= dl; dy /= dl; dz /= dl;
      let L = 0, hit = false, tt = 4.4, minD = 9;
      if (Math.abs(wx) < 1.9 && wy > -1.4 && wy < 2.6) {
        for (let s = 0; s < 44; s++) {
          const d = field(ro[0] + dx * tt, ro[1] + dy * tt, ro[2] + dz * tt);
          if (d < minD) minD = d;
          if (d < 0.004) { hit = true; break; }
          tt += d * 0.8; if (tt > 8.4) break;
        }
      }
      if (hit) {
        const px = ro[0] + dx * tt, py = ro[1] + dy * tt, pz = ro[2] + dz * tt, m = mat(), e = 0.006;
        let nx = field(px + e, py, pz) - field(px - e, py, pz), ny = field(px, py + e, pz) - field(px, py - e, pz), nz = field(px, py, pz + e) - field(px, py, pz - e);
        const nl = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1; nx /= nl; ny /= nl; nz /= nl;
        const diff = Math.max(0, (nx * LX + ny * LY + nz * LZ) / LL);
        const hx = LX / LL - dx, hy = LY / LL - dy, hz = LZ / LL - dz, hl = Math.sqrt(hx * hx + hy * hy + hz * hz) || 1;
        const sp = Math.pow(Math.max(0, (nx * hx + ny * hy + nz * hz) / hl), m ? 28 : 12) * (m ? 0.95 : 0.4);
        const rim = Math.pow(1 - Math.abs(nx * dx + ny * dy + nz * dz), 3) * 0.3;
        const ao = clamp(0.55 + (field(px + nx * 0.14, py + ny * 0.14, pz + nz * 0.14) - 0.0) / 0.14 * 0.45, 0.35, 1); // oclusão ambiente barata
        L = clamp((helm ? 0.05 : 0.2) + (diff * (helm ? 1.05 : m ? 0.7 : 0.78) + sp) * ao + rim * (helm ? 0.5 : 1), 0, 1);
      } else if (!helm && dy < -0.001) { // chão: um brilho de brasa embaixo da bigorna
        const tp = (-1.02 - ro[1]) / dy, fx = ro[0] + dx * tp, fz = ro[2] + dz * tp;
        if (tp > 0) L = 0.42 * Math.exp(-(fx * fx * 0.6 + fz * fz * 1.1)) * clamp(1 - Math.abs(fz) * 0.18, 0, 1);
      }
      if (!hit && !helm && minD < 0.9) L = Math.max(L, 0.2 * Math.exp(-minD * 8)); // halo suave em volta do objeto
      if (!hit && smoke > 0) { // fumaça pontilhada, mais densa no meio e rarefeita nas bordas
        const nxn = i / cols, nyn = j / rows, vx = nxn - 0.5, vy = nyn - 0.5, vig = clamp(1 - (vx * vx * 1.3 + vy * vy * 1.9) * 2.1, 0, 1);
        const f = fbm(nxn * 5.2 + t * 0.04, nyn * 3.1 - t * 0.03, t * 0.05);
        L = Math.max(L, clamp((f - 0.36) * 1.6, 0, 1) * 0.42 * vig * smoke);
      }
      lum[j * cols + i] = L;
    }
  }
  // faíscas subindo da mesa da bigorna (mesma posição de mundo para qualquer tamanho)
  const sparks = [];
  for (let k = 0; k < (helm ? 0 : 46); k++) {
    const per = 1.3 + (k % 6) * 0.27, ph = ((t + k * 0.41) % per) / per, hh = hash(k + 1), h2 = hash(k + 71);
    const wx = 0.15 + (hh - 0.35) * 0.9 + (h2 - 0.5) * ph * 1.5, wy = -0.12 + ph * (1.2 + h2 * 1.4);
    sparks.push([Math.round(wx / wpp + ctrX - 0.5), Math.round(ctrY - (wy - 0.55) / (aspect * wpp) - 0.5), ph < 0.3 ? "*" : ph < 0.6 ? "+" : ph < 0.85 ? "." : "'"]);
  }
  return toGlyphs(lum, cols, rows, sparks, helm ? 0.72 : 1.15);
}

/** Letras de bloco (5 linhas) para o título. */
const GLYPHS = {
  F: ["#####", "#    ", "#### ", "#    ", "#    "], O: [" ### ", "#   #", "#   #", "#   #", " ### "], R: ["#### ", "#   #", "#### ", "#  # ", "#   #"],
  G: [" ####", "#    ", "# ###", "#   #", " ### "], E: ["#####", "#    ", "#### ", "#    ", "#####"],
};
export function banner(text = "FORGE") {
  return [0, 1, 2, 3, 4].map((r) => [...text].map((c) => (GLYPHS[c] || GLYPHS.F)[r]).join("  ")).join("\n");
}
