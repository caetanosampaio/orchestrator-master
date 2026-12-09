// Os bonequinhos do FORGE: um por IA (forma, cor e olhos próprios), a fonte única para as telas de carregamento (desktop/splash.html repete estes dados,
// porque a abertura não carrega módulos; o teste cast.test.mjs confere que as duas listas batem). Caixa de 100x100 com o chão em y=90.

function toward(p, q, r) { const dx = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dx, dy), k = Math.min(r, l / 2) / l; return [p[0] + dx * k, p[1] + dy * k]; }
const f = (n) => Math.round(n * 100) / 100;
/** Polígono de cantos arredondados (geometria firme, contorno macio). */
export function roundPoly(pts, r) {
  let d = '';
  pts.forEach((p, i) => { const a = toward(p, pts[(i - 1 + pts.length) % pts.length], r), b = toward(p, pts[(i + 1) % pts.length], r); d += `${i ? 'L' : 'M'}${f(a[0])} ${f(a[1])} Q${f(p[0])} ${f(p[1])} ${f(b[0])} ${f(b[1])}`; });
  return `${d}Z`;
}
const ngon = (n, R, rot, cx, cy) => Array.from({ length: n }, (_, i) => { const a = rot + (i * 2 * Math.PI) / n; return [cx + R * Math.cos(a), cy + R * Math.sin(a)]; });

/** Um boneco por IA. eyes: centro de cada olho; tilt: inclinação de repouso (graus); eye: cor dos olhos quando o corpo é claro demais para olhos brancos. */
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
/** IA sem boneco próprio (nova ou desconhecida): uma bola neutra, para nunca quebrar a tela. */
export const FALLBACK = Object.freeze({ ai: '', color: '#8d8a86', d: 'M50 22 A34 34 0 1 1 49.9 22Z', eyes: [[42, 52], [58, 52]], tilt: 0 });
export const castFor = (id) => CAST.find((c) => c.ai === id) ?? FALLBACK;

/** Mistura duas cores #rrggbb (k = quanto de `b`). */
export function mix(a, b, k) {
  const x = parseInt(a.slice(1), 16), y = parseInt(b.slice(1), 16);
  const c = (s) => Math.round(((x >> s) & 255) * (1 - k) + ((y >> s) & 255) * k).toString(16).padStart(2, '0');
  return `#${c(16)}${c(8)}${c(0)}`;
}
/** Mesma cor com outra luminosidade (HSL) e saturação reforçada: base das cores vivas dos bonecos (luz sem lavar, sombra num tom profundo da própria cor). */
export function tone(h, l, sat) {
  const r = parseInt(h.slice(1, 3), 16) / 255, g = parseInt(h.slice(3, 5), 16) / 255, b = parseInt(h.slice(5, 7), 16) / 255, mx = Math.max(r, g, b), mn = Math.min(r, g, b); let hh = 0, ss = 0; const ll = (mx + mn) / 2;
  if (mx !== mn) { const d = mx - mn; ss = ll > 0.5 ? d / (2 - mx - mn) : d / (mx + mn); hh = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; hh /= 6; }
  const S = Math.min(1, ss * sat), L = Math.max(0, Math.min(1, ll + l)), q = L < 0.5 ? L * (1 + S) : L + S - L * S, p = 2 * L - q;
  const k = (t) => { t = (t + 1) % 1; return t < 1 / 6 ? p + (q - p) * 6 * t : t < 0.5 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p; };
  return '#' + [k(hh + 1 / 3), k(hh), k(hh - 1 / 3)].map((v) => Math.round(v * 255).toString(16).padStart(2, '0')).join('');
}
/** Paleta de sombreamento de um boneco: luz (topo), base, sombra (base do corpo), olhos (sem bochechas). */
export function shades(c) {
  return { light: tone(c.color, 0.09, 1.05), base: c.color, dark: tone(c.color, -0.2, 1.15), eye: c.eye || mix(c.color, '#ffffff', 0.86) };
}

/** Estado do terminal -> humor do boneco. */
const MOOD = { working: 'work', work: 'work', boot: 'boot', waiting: 'wait', wait: 'wait', done: 'done', idle: 'idle', failed: 'err', err: 'err', exited: 'off', cancel: 'off', off: 'off' };
export const moodOf = (state) => MOOD[state] ?? 'idle';
