// Bonequinhos das IAs em SVG puro, para as páginas que o servidor manda ao navegador (login concluído / falha): a página não pode ter scripts
// (CSP default-src 'none'), então tudo é marcação + CSS. Os dados repetem client/src/cast.mjs e a bigorna repete client/src/forge-logo.mjs,
// porque o pacote não leva client/src; o teste cast.test.mjs confere que as cópias batem.

function toward(p, q, r) { const dx = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dx, dy), k = Math.min(r, l / 2) / l; return [p[0] + dx * k, p[1] + dy * k]; }
const f = (n) => Math.round(n * 100) / 100;
function roundPoly(pts, r) {
  let d = '';
  pts.forEach((p, i) => { const a = toward(p, pts[(i - 1 + pts.length) % pts.length], r), b = toward(p, pts[(i + 1) % pts.length], r); d += `${i ? 'L' : 'M'}${f(a[0])} ${f(a[1])} Q${f(p[0])} ${f(p[1])} ${f(b[0])} ${f(b[1])}`; });
  return `${d}Z`;
}
const ngon = (n, R, rot, cx, cy) => Array.from({ length: n }, (_, i) => { const a = rot + (i * 2 * Math.PI) / n; return [cx + R * Math.cos(a), cy + R * Math.sin(a)]; });

export const CAST = Object.freeze([
  { ai: 'claude', color: '#f27031', d: roundPoly([[18, 26], [82, 26], [82, 90], [18, 90]], 18), eyes: [[42, 52], [60, 52]], tilt: -6 },
  { ai: 'codex', color: '#09cf6e', d: roundPoly(ngon(6, 36, Math.PI / 6, 50, 56), 9), eyes: [[42, 56], [60, 56]], tilt: 8 },
  { ai: 'gemini', color: '#8753ff', d: 'M46 20 C58 30 84 44 84 66 A26 26 0 0 1 20 66 C20 46 34 30 46 20Z', eyes: [[56, 60], [69, 62]], tilt: -12 },
  { ai: 'cursor', color: '#ee3f44', d: 'M50 16 A25 25 0 0 1 75 41 V66 A24 24 0 0 1 25 66 V41 A25 25 0 0 1 50 16Z', eyes: [[42, 46], [58, 46]], tilt: 7 },
  { ai: 'copilot', color: '#ffba12', d: roundPoly([[50, 18], [90, 90], [10, 90]], 13), eyes: [[42, 64], [58, 64]], tilt: -3, eye: '#5b3d00' },
  { ai: 'antigravity', color: '#246bf8', d: 'M50 22 A34 34 0 1 1 49.9 22Z', eyes: [[40, 50], [56, 50]], tilt: 0 },
  { ai: 'grok', color: '#2a2a2e', d: roundPoly([[50, 12], [86, 51], [50, 90], [14, 51]], 13), eyes: [[42, 49], [58, 49]], tilt: 0, eye: '#ffffff' },
  { ai: 'kimi', color: '#09c0da', d: 'M30 36 C30 22 52 18 58 30 C70 22 88 32 82 48 C94 58 86 84 66 86 C58 96 32 94 30 84 C14 80 10 56 22 50 C18 44 22 38 30 36Z', eyes: [[44, 58], [60, 58]], tilt: 5 },
  { ai: 'kiro', color: '#87cb29', d: roundPoly(ngon(5, 37, -Math.PI / 2, 50, 58), 11), eyes: [[42, 60], [58, 60]], tilt: -7, eye: '#24410a' },
  { ai: 'opencode', color: '#f778ad', d: 'M18 90 V54 A32 32 0 0 1 82 54 V90 Z', eyes: [[42, 58], [58, 58]], tilt: 5, eye: '#7a1f47' },
]);
export const ANVIL = 'M17 40 C17 37.8 18.6 36.5 21 36.5 H73 C83.5 36.5 91 40.5 91 46 C91 50.5 85 52.6 75.5 53.6 C67.5 54.4 63 57.5 63 62.5 V65.5'
  + ' C63 68.6 65.6 70.4 70 71.4 C75.2 72.6 77.5 75.6 77.5 79.6 V82.5 C77.5 83.6 76.6 84.5 75.5 84.5 H28.5 C27.4 84.5 26.5 83.6 26.5 82.5 V79.6'
  + ' C26.5 75.6 28.8 72.6 34 71.4 C38.4 70.4 41 68.6 41 65.5 V62.5 C41 57.8 36 54.6 28.6 52.4 C21.4 50.2 17 46 17 40 Z';

function mix(a, b, k) {
  const x = parseInt(a.slice(1), 16), y = parseInt(b.slice(1), 16);
  const c = (s) => Math.round(((x >> s) & 255) * (1 - k) + ((y >> s) & 255) * k).toString(16).padStart(2, '0');
  return `#${c(16)}${c(8)}${c(0)}`;
}

/** Mesma cor com outra luminosidade (HSL) e saturação reforçada: base das cores vivas dos bonecos (luz sem lavar, sombra num tom profundo da própria cor). */
function tone(h, l, sat) {
  const r = parseInt(h.slice(1, 3), 16) / 255, g = parseInt(h.slice(3, 5), 16) / 255, b = parseInt(h.slice(5, 7), 16) / 255, mx = Math.max(r, g, b), mn = Math.min(r, g, b); let hh = 0, ss = 0; const ll = (mx + mn) / 2;
  if (mx !== mn) { const d = mx - mn; ss = ll > 0.5 ? d / (2 - mx - mn) : d / (mx + mn); hh = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; hh /= 6; }
  const S = Math.min(1, ss * sat), L = Math.max(0, Math.min(1, ll + l)), q = L < 0.5 ? L * (1 + S) : L + S - L * S, p = 2 * L - q;
  const k = (t) => { t = (t + 1) % 1; return t < 1 / 6 ? p + (q - p) * 6 * t : t < 0.5 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p; };
  return '#' + [k(hh + 1 / 3), k(hh), k(hh - 1 / 3)].map((v) => Math.round(v * 255).toString(16).padStart(2, '0')).join('');
}

/** Um boneco em SVG. mood: 'done' (olhos "^^" e sorriso) ou 'err' (olhos em "x" e boca aberta). */
function boneco(c, mood, size, i) {
  const light = tone(c.color, 0.09, 1.05), dark = tone(c.color, -0.2, 1.15), eye = c.eye || mix(c.color, '#ffffff', 0.86);
  const id = `c${i}`, [[x1, y1], [x2, y2]] = c.eyes, mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
  const eyes = c.eyes.map(([x, y]) => (mood === 'done'
    ? `<path d="M${x - 5.5} ${y + 2} Q${x} ${y - 8} ${x + 5.5} ${y + 2}" stroke="${eye}" stroke-width="4.6" stroke-linecap="round" fill="none"/>`
    : `<path d="M${x - 4} ${y - 4}L${x + 4} ${y + 4}M${x + 4} ${y - 4}L${x - 4} ${y + 4}" stroke="${eye}" stroke-width="3.8" stroke-linecap="round" fill="none"/>`)).join('');
  const mouth = mood === 'done'
    ? `<path d="M${mx - 5} ${my + 12} Q${mx} ${my + 18} ${mx + 5} ${my + 12}" stroke="${eye}" stroke-width="3" stroke-linecap="round" fill="none"/>`
    : `<ellipse cx="${mx}" cy="${my + 15}" rx="3.2" ry="4" fill="${eye}"/>`;
  return `<svg class="b" style="--i:${i}" width="${size}" height="${size}" viewBox="0 0 100 100" aria-hidden="true"><defs>`
    + `<linearGradient id="${id}g" x1=".15" y1="0" x2=".5" y2="1"><stop offset="0" stop-color="${light}"/><stop offset=".55" stop-color="${c.color}"/><stop offset="1" stop-color="${dark}"/></linearGradient>`
    + `<radialGradient id="${id}h" cx=".34" cy=".3" r=".34"><stop offset="0" stop-color="#fff" stop-opacity=".55"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>`
    + `<clipPath id="${id}c"><path d="${c.d}"/></clipPath></defs>`
    + `<ellipse cx="50" cy="93" rx="27" ry="3.6" fill="#000" opacity=".08"/><g transform="rotate(${c.tilt} 50 90)"><g class="bb">`
    + `<path d="${c.d}" fill="url(#${id}g)"/><g clip-path="url(#${id}c)"><path d="${c.d}" fill="none" stroke="${dark}" stroke-width="9" opacity=".35" transform="translate(-2 -3)"/><rect width="100" height="100" fill="url(#${id}h)"/></g>`
    + `${eyes}${mouth}</g></g></svg>`;
}

/** A bigorna da logo, com os olhos da marca (sem estrela). */
function anvil(ok, size) {
  return `<svg class="a" width="${size}" height="${size}" viewBox="14 4 80 84" aria-hidden="true"><defs><linearGradient id="ag" x1=".2" y1="0" x2=".5" y2="1"><stop offset="0" stop-color="#3a3633"/><stop offset="1" stop-color="#1d1b19"/></linearGradient></defs>`
    + `<path d="${ANVIL}" fill="url(#ag)"/><ellipse cx="46.5" cy="45" rx="3.6" ry="${ok ? 5.2 : 2.2}" fill="#fcfcfa"/><ellipse cx="58.5" cy="45" rx="3.6" ry="${ok ? 5.2 : 2.2}" fill="#fcfcfa"/>`
    + '</svg>';
}

/** A turma: cinco bonecos de cada lado da bigorna, todos comemorando (ok) ou assustados (falha). */
export function castScene(ok) {
  const mood = ok ? 'done' : 'err';
  const side = (list, from) => list.map((c, k) => boneco(c, mood, 44, from + k)).join('');
  return `<div class="cast">${side(CAST.slice(0, 5), 0)}${anvil(ok, 92)}${side(CAST.slice(5), 5)}</div>`;
}
