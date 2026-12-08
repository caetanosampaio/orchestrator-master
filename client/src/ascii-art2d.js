// Cenas 2D do fundo ASCII (dragão e castelo): cada uma é um campo de distância (SDF) em coordenadas de mundo, sombreado por profundidade e por luz lateral.
// Puro e determinístico (o mesmo `t` dá o mesmo quadro); ascii-render.js converte a luminosidade em glifos pontilhados.

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const hash = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
const smin = (a, b, k) => { const h = clamp(0.5 + 0.5 * (b - a) / k, 0, 1); return b + (a - b) * h - k * h * (1 - h); };
// cápsula afunilada (raio r0 em a, r1 em b)
const rc = (px, py, ax, ay, bx, by, r0, r1) => {
  const bax = bx - ax, bay = by - ay, h = clamp(((px - ax) * bax + (py - ay) * bay) / (bax * bax + bay * bay || 1), 0, 1);
  const dx = px - ax - bax * h, dy = py - ay - bay * h; return Math.sqrt(dx * dx + dy * dy) - (r0 + (r1 - r0) * h);
};
const sdTri = (px, py, ax, ay, bx, by, cx, cy) => {
  const e0x = bx - ax, e0y = by - ay, e1x = cx - bx, e1y = cy - by, e2x = ax - cx, e2y = ay - cy;
  const v0x = px - ax, v0y = py - ay, v1x = px - bx, v1y = py - by, v2x = px - cx, v2y = py - cy;
  const seg = (vx, vy, ex, ey) => { const t = clamp((vx * ex + vy * ey) / (ex * ex + ey * ey), 0, 1), qx = vx - ex * t, qy = vy - ey * t; return qx * qx + qy * qy; };
  const d = Math.min(seg(v0x, v0y, e0x, e0y), seg(v1x, v1y, e1x, e1y), seg(v2x, v2y, e2x, e2y));
  const s = Math.sign(e0x * e2y - e0y * e2x), c = Math.min(s * (v0x * e0y - v0y * e0x), s * (v1x * e1y - v1y * e1x), s * (v2x * e2y - v2y * e2x));
  return -Math.sqrt(d) * Math.sign(c);
};
const vnoise = (x, y) => {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf), h = (a, b) => hash(a * 57 + b * 113);
  const l = (p, q, r) => p + (q - p) * r; return l(l(h(xi, yi), h(xi + 1, yi), u), l(h(xi, yi + 1), h(xi + 1, yi + 1), u), v);
};
const fbm = (x, y) => vnoise(x, y) * 0.55 + vnoise(x * 2.1, y * 2.1) * 0.3 + vnoise(x * 4.3, y * 4.3) * 0.15;

// ---------------------------------------------------------------- dragão
const SPIKES = [[-0.55, 0.52, -0.2, 0.3], [-0.85, 0.32, -0.3, 0.28], [-1.12, 0.05, -0.34, 0.2], [-1.3, -0.3, -0.36, 0.12], [-1.4, -0.7, -0.36, 0.05], [-1.42, -1.1, -0.34, -0.04], [-1.28, -1.5, -0.3, -0.12]];
function dragonBody(x, y, open) {
  let d = rc(x, y, -0.3, 0.35, 0.7, 0.3, 0.42, 0.26);                      // crânio
  d = smin(d, rc(x, y, 0.7, 0.3, 1.5, 0.2, 0.26, 0.12), 0.18);             // focinho
  d = smin(d, rc(x, y, -0.1, -0.02, 1.3, -0.1 - open, 0.22, 0.06), 0.1);   // mandíbula (abre e fecha)
  d = smin(d, rc(x, y, -0.5, 0.1, -1.1, -0.5, 0.44, 0.5), 0.2);            // pescoço
  d = smin(d, rc(x, y, -1.1, -0.5, -1.3, -1.2, 0.5, 0.58), 0.2);
  d = smin(d, rc(x, y, -1.3, -1.2, -0.9, -1.72, 0.58, 0.5), 0.2);
  d = smin(d, rc(x, y, -0.9, -1.72, 0.7, -1.62, 0.5, 0.34), 0.2);          // corpo enrolado
  d = smin(d, rc(x, y, 0.7, -1.62, 1.7, -1.15, 0.34, 0.03), 0.1);          // cauda
  d = Math.min(d, rc(x, y, -0.2, 0.62, -0.8, 0.98, 0.11, 0.03));          // chifres
  d = Math.min(d, rc(x, y, -0.8, 0.98, -1.25, 0.82, 0.03, 0.012));
  d = Math.min(d, rc(x, y, 0.05, 0.66, -0.32, 1.22, 0.09, 0.02));
  for (const [sx, sy, dx, dy] of SPIKES) d = Math.min(d, rc(x, y, sx, sy, sx + dx, sy + dy, 0.075, 0.0)); // espinhos dorsais
  for (let k = 0; k < 6; k++) { const tx = 0.78 + k * 0.12; d = Math.min(d, rc(x, y, tx, 0.17 - k * 0.01, tx + 0.015, 0.03 - k * 0.01, 0.028, 0.0)); d = Math.min(d, rc(x, y, tx + 0.05, -0.04 - open + k * 0.004, tx + 0.04, 0.09 - open + k * 0.004, 0.026, 0.0)); } // dentes
  const ex = (x - 0.4) / 0.11, ey = (y - 0.43) / 0.045; d = Math.max(d, -(Math.sqrt(ex * ex + ey * ey) - 1) * 0.05); // olho: fenda vazada
  d = Math.max(d, -(Math.sqrt((x - 1.42) * (x - 1.42) + (y - 0.27) * (y - 0.27)) - 0.025));                       // narina
  return d;
}
const WING_BONES = [[-0.95, -0.4, -1.7, 0.9, 0.09, 0.06], [-1.7, 0.9, -2.9, 1.3, 0.06, 0.03], [-1.7, 0.9, -3.2, -0.1, 0.05, 0.015], [-1.7, 0.9, -2.8, -0.9, 0.05, 0.015], [-1.7, 0.9, -2.0, -1.35, 0.05, 0.015]];
function dragonWing(x, y) {
  let d = 9, bone = 9;
  for (const [ax, ay, bx, by, r0, r1] of WING_BONES) bone = Math.min(bone, rc(x, y, ax, ay, bx, by, r0, r1));
  d = Math.min(d, sdTri(x, y, -0.95, -0.4, -1.7, 0.9, -2.0, -1.35), sdTri(x, y, -1.7, 0.9, -2.8, -0.9, -2.0, -1.35), sdTri(x, y, -1.7, 0.9, -3.2, -0.1, -2.8, -0.9), sdTri(x, y, -1.7, 0.9, -2.9, 1.3, -3.2, -0.1));
  return [d, bone];
}
const LIGHT = [-0.6, 0.8];
function dragonL(x, y, t) {
  const open = 0.11 + 0.09 * Math.sin(t * 1.1), e = 0.012;
  const d = dragonBody(x, y, open);
  const [wd, bone] = dragonWing(x, y);
  let L = 0;
  if (wd < 0 || bone < 0) { // asa: membrana escura riscada, ossos mais claros
    L = bone < 0 ? 0.42 : 0.08 + 0.1 * (Math.sin(x * 9 + y * 17) > 0.55 ? 1 : 0) + clamp(-wd * 0.8, 0, 0.18);
    if (wd > -0.05 && wd < 0) L = Math.max(L, 0.42);
  }
  if (d < 0) {
    const gx = dragonBody(x + e, y, open) - dragonBody(x - e, y, open), gy = dragonBody(x, y + e, open) - dragonBody(x, y - e, open), gl = Math.sqrt(gx * gx + gy * gy) || 1;
    const depth = clamp(-d / 0.24, 0, 1), lit = Math.max(0, (gx / gl) * LIGHT[0] + (gy / gl) * LIGHT[1]);
    const scales = 0.88 + 0.12 * Math.sin((x - y) * 24 + Math.sin(y * 9) * 2);                        // escamas
    L = (0.06 + 0.42 * Math.pow(depth, 0.8) + 0.6 * lit * (1 - depth * 0.3)) * scales;
    if (d > -0.03) L = Math.max(L, 0.9);                                                            // contorno
    if (Math.abs(x - 0.4) < 0.17 && Math.abs(y - 0.43) < 0.09) L = Math.max(L, 0.95);                 // brilho do olho
  } else if (d < 0.12) L = 0; // vão escuro em volta do dragão, para a silhueta saltar
  // sopro de fogo: cone turbulento saindo da boca
  const fx = x - 1.5; if (fx > 0 && fx < 2.4) {
    const yc = 0.04 - fx * 0.12, w = 0.1 + fx * 0.28, dy = (y - yc) / w, turb = fbm(fx * 3 - t * 5, y * 4 + t * 2);
    if (Math.abs(dy) < 1) L = Math.max(L, clamp((1 - Math.abs(dy)) * (turb * 1.5) * (1 - fx / 2.4) * 1.3, 0, 1));
  }
  const sx = x - 1.45, sy = y - 0.3; if (sy > 0 && sy < 1.2 && Math.abs(sx - 0.25 * Math.sin(sy * 4 - t * 2)) < 0.12 * sy + 0.03) L = Math.max(L, 0.25 * fbm(sy * 5 - t * 2, sx * 5) * (1 - sy / 1.2)); // fumaça da narina
  return L;
}

// ---------------------------------------------------------------- castelo
const box2 = (x, y, cx, cy, hx, hy) => { const qx = Math.abs(x - cx) - hx, qy = Math.abs(y - cy) - hy; return Math.sqrt(Math.max(qx, 0) ** 2 + Math.max(qy, 0) ** 2) + Math.min(Math.max(qx, qy), 0); };
function castleD(x, y) {
  const ground = y + 1.25 - 0.18 * Math.sin(x * 1.3 + 0.4) - 0.06 * Math.sin(x * 5);                 // colina
  let d = Math.min(ground, box2(x, y, 0, -0.45, 2.3, 0.45));                                           // muralha
  d = Math.min(d, box2(x, y, 0, -0.05, 0.62, 1.05));                                                    // torre de menagem
  for (const tx of [-1.55, 1.55]) {                                                                     // torres laterais com telhado cônico
    d = Math.min(d, box2(x, y, tx, -0.2, 0.34, 0.95), sdTri(x, y, tx - 0.46, 0.75, tx + 0.46, 0.75, tx, 1.5));
  }
  d = Math.min(d, sdTri(x, y, -0.78, 1.0, 0.78, 1.0, 0, 1.75));                                       // telhado da menagem
  for (let k = -11; k <= 11; k++) if (Math.abs(k * 0.2) > 0.72) d = Math.min(d, box2(x, y, k * 0.2, 0.07, 0.07, 0.07)); // ameias da muralha
  return d;
}
function castleL(x, y, t) {
  const d0 = castleD(x, y);
  // portão em arco e janelas acesas
  const gate = Math.min(box2(x, y, 0, -0.72, 0.26, 0.38), Math.sqrt(x * x + (y + 0.34) * (y + 0.34)) - 0.26);
  const windows = [[0, 0.45, 0.08, 0.14], [-0.3, 0.1, 0.06, 0.12], [0.3, 0.1, 0.06, 0.12], [-1.55, 0.35, 0.06, 0.13], [1.55, 0.35, 0.06, 0.13], [-1.55, -0.1, 0.05, 0.1], [1.55, -0.1, 0.05, 0.1]];
  let wl = 0; windows.forEach(([cx, cy, hx, hy], i) => { if (box2(x, y, cx, cy, hx, hy) < 0) wl = Math.max(wl, 0.75 + 0.25 * Math.sin(t * (2 + i) + i * 1.7)); });
  let L = 0;
  // lua com crateras, estrelas e névoa
  const mx = x - 1.3, my = y - 1.1, md = Math.sqrt(mx * mx + my * my) - 0.5;
  if (md < 0) L = 0.55 + 0.3 * (fbm(x * 9, y * 9) - 0.45) - 0.25 * Math.exp(-((mx + 0.12) ** 2 + (my - 0.1) ** 2) * 60);
  else L = clamp(0.62 * Math.exp(-md * 1.1) + 0.42 * Math.exp(-((y + 0.45) ** 2) * 0.8), 0, 0.85) * (0.85 + 0.15 * fbm(x * 3 + t * 0.05, y * 3)); // céu: clarão da lua e do horizonte
  const sx = Math.floor(x * 14), sy = Math.floor(y * 14); if (hash(sx * 31 + sy * 17) > 0.993 && md > 0.4 && y > 0.2) L = Math.max(L, 0.55 + 0.4 * Math.sin(t * 2 + sx));
  const mt = -0.15 + 0.35 * Math.sin(x * 1.1 + 2) + 0.18 * Math.sin(x * 3.1); if (y < mt && y > -1.4) L = Math.min(L, 0.05); // montanhas ao fundo: silhuetas escuras
  if (d0 < 0) {
    const e = 0.015, gx = castleD(x + e, y) - castleD(x - e, y), gy = castleD(x, y + e) - castleD(x, y - e), gl = Math.sqrt(gx * gx + gy * gy) || 1;
    const lit = Math.max(0, (gx / gl) * 0.7 + (gy / gl) * 0.5);                                     // luar vindo da lua (direita, alto)
    L = 0.0 + 0.6 * lit * Math.exp(d0 * 22) + 0.05 * (hash(Math.floor(x * 30) + Math.floor(y * 30) * 91) > 0.8 ? 1 : 0); // silhueta negra com rebordo de luar
    if (gate < 0) L = 0;
    if (wl > 0) L = wl;
  }
  const fog = clamp(0.5 - y * 0.9, 0, 1) * fbm(x * 2.3 + t * 0.1, y * 3.5) * 0.5; // névoa baixa
  return d0 < 0 ? L : Math.max(L, fog * 0.35);
}

/** Cenas planas: `field(x, y, t)` devolve a luminosidade 0..1; (ox, oy) é o centro da cena em coordenadas de mundo. */
export const FLAT = {
  dragon: { field: dragonL, ox: -0.35, oy: -0.1 },
  castle: { field: castleL, ox: 0, oy: 0 },
};
