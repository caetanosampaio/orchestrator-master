// O ferreiro em PIXEL ART (Configurações > Ferreiro, a barra lateral e o site). PURO (sem React, sem DOM): a partir do nível e do instante da animação,
// `paint` devolve os pixels RGBA de um quadro, com fundo transparente. As camadas vêm de smith-frames.js (o GIF original separado em figura, bigorna, brilho, rastro
// e faíscas); aqui ficam as cores, o fogo e as poses de cada humor; as roupas e joias de cada nível, em smith-gear.js. Quem roda o relógio é smith-player.js. Testado em server/test/smith.test.mjs.
import { W, H, FIGURES, ANVIL, GLOW, TRAIL, SPARKS, FLICKER } from './smith-frames.js';
import { GEAR, POSES, STAND_F, CHEER_F, NAP_F, dress, outfit } from './smith-gear.js';

export const SIZE = Object.freeze({ w: W, h: H });
/** Recorte das miniaturas: só ele, em pé, para a roupa do nível aparecer. */
export const MINI = Object.freeze({ x: 11, y: 15, w: 30, h: 36 });
const N = W * H, FULL = Object.freeze({ x: 0, y: 0, w: W, h: H });
export const FRAMES = FIGURES.length;

/** Desfaz o RLE (número opcional + símbolo) numa lista de W x H símbolos. */
export function unpack(rle) { const out = []; for (const [, n, ch] of rle.matchAll(/(\d*)(\D)/g)) for (let k = n ? Number(n) : 1; k > 0; k--) out.push(ch); return out; }
const figures = [...FIGURES.map(unpack), ...POSES], anvil = unpack(ANVIL), trail = TRAIL.map(unpack), sparkMaps = SPARKS.map(unpack);
const glowMap = unpack(GLOW).map((c) => (c === '.' ? 0 : (c.charCodeAt(0) - 96) * 0.02));

// ---------- cores ----------
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const mix = (a, b, t) => [0, 1, 2].map((i) => a[i] + (b[i] - a[i]) * t);
/** O GIF é escuro por baixo de um véu: um pouco mais de luz e de cor para ler bem nos cinzas do FORGE. */
const lift = (c) => { const l = (c[0] + c[1] + c[2]) / 3; return c.map((v) => Math.min(255, Math.max(0, (l + (v - l) * 1.12) * 1.2))); };

/** Material de cada letra da figura: a-c cabelo e barba, d-m pele, n-p colete, q-u avental, v-x calça, y-z botas, A tornozelo; B-E martelo, H cabo. */
export const PALETTE = Object.freeze({
  a: '#7b5233', b: '#644d3b', c: '#8c694f', d: '#b39a7c', e: '#ad9a84', f: '#a2907c', g: '#908271', i: '#98846f', j: '#897a6b', k: '#7c7165', l: '#887e77', m: '#978879',
  n: '#58593c', o: '#64654b', p: '#47482f', q: '#757575', r: '#686868', s: '#7e7e7e', t: '#878787', u: '#585555', v: '#405553', w: '#3a4b49', x: '#3e625f',
  y: '#463c37', z: '#322824', A: '#a08b72', B: '#4b4b4b', C: '#555555', D: '#606060', E: '#757575', H: '#414141',
});
/** O fogo: a cor do brilho, da brasa que voa e a rampa da barra (fria -> quente). */
export const FIRES = Object.freeze({
  red: { glow: '#f0764a', ember: '#c9502f', core: '#f08a5a', bar: ['#2f2826', '#5c2418', '#9a3f25', '#c9603a', '#e07a4c'] },
  orange: { glow: '#ff9b5c', ember: '#e36c46', core: '#ffb878', bar: ['#2f2826', '#6e2918', '#b8552f', '#f0804f', '#ff9a66'] },
  gold: { glow: '#ffc260', ember: '#ffa53c', core: '#fff0b8', bar: ['#2f2826', '#7a3c12', '#cf7a1e', '#ffb648', '#ffe08a'] },
  blue: { glow: '#7fb8ff', ember: '#5c9cff', core: '#e6f4ff', bar: ['#262a33', '#1f3a78', '#3a6fd6', '#7fb8ff', '#d4ebff'] },
});
/** A forja em cada nível: `fire` = a cor do fogo; `glow` = a força do brilho; `embers` = fagulhas subindo da barra; `sparks` = faíscas extras do golpe. A roupa: smith-gear.js > GEAR. */
export const LEVELS = Object.freeze([
  { fire: 'red', glow: 0.5, embers: 0, sparks: 2 },
  { fire: 'red', glow: 0.65, embers: 0, sparks: 4 },
  { fire: 'orange', glow: 0.8, embers: 1, sparks: 6 },
  { fire: 'orange', glow: 0.9, embers: 2, sparks: 8 },
  { fire: 'orange', glow: 1, embers: 4, sparks: 11 },
  { fire: 'gold', glow: 1.05, embers: 6, sparks: 14 },
  { fire: 'blue', glow: 1.15, embers: 8, sparks: 18, halo: true },
]);
export const levelOf = (stage) => Math.min(LEVELS.length - 1, Math.max(0, Math.round(Number(stage) || 0)));
/** Quanto a forja está acesa em cada humor. */
export const HEAT = Object.freeze({ working: 1, slowing: 0.92, cheer: 1.05, cooling: 0.6, idle: 0.42, drowsy: 0.3, sleep: 0.16 });

/** Cores prontas para um nível. Memorizado. */
const palMemo = new Map();
export function paletteFor(stage) {
  const lv = levelOf(stage);
  if (palMemo.has(lv)) return palMemo.get(lv);
  const base = Object.fromEntries(Object.entries(PALETTE).map(([k, h]) => [k, lift(rgb(h))]));
  const fire = Object.fromEntries(Object.entries(FIRES[LEVELS[lv].fire]).map(([k, v]) => [k, Array.isArray(v) ? v.map(rgb) : rgb(v)]));
  const cold = GEAR[lv].anvil ?? ['#4c4c4c', '#484848', '#454545', '#3f3f3f', '#3d3d3d', '#2e2e2e', '#2a2929', '#414040'];
  const out = Object.freeze({ fig: { ...dress(base, lv, rgb), H: rgb('#5a4a3c') }, fire, cold: cold.map((h) => lift(rgb(h))), gemAnvil: GEAR[lv].gemAnvil ? rgb(GEAR[lv].gemAnvil) : null, level: LEVELS[lv] });
  palMemo.set(lv, out);
  return out;
}
/** A figura vestida de um quadro (cor de cada pixel ou null). Memorizada: 7 níveis x 22 quadros. */
const lookMemo = new Map();
export function lookAt(stage, frame) {
  const lv = levelOf(stage), key = lv * 100 + frame;
  if (!lookMemo.has(key)) lookMemo.set(key, outfit(figures[frame], frame, lv, paletteFor(lv).fig, rgb));
  return lookMemo.get(key);
}

// ---------- tempo ----------
/** Duração de cada quadro do golpe (ms), no compasso do GIF. O martelo bate no quadro 5. */
export const STRIKE_MS = Object.freeze([60, 40, 50, 50, 40, 60, 80, 60, 60, 60, 60, 60, 60, 150, 100, 120, 120, 100, 300]);
const strikeStart = STRIKE_MS.map((_, i) => STRIKE_MS.slice(0, i).reduce((a, b) => a + b, 0));
export const STRIKE_TOTAL = STRIKE_MS.reduce((a, b) => a + b, 0), HIT_AT = strikeStart[5];
/** Ponto do golpe em que ele pode parar: com o martelo já na bigorna, antes de erguê-lo de novo. */
export const STOP_AT = strikeStart[14];
const HAMMER = new Set(['working', 'slowing']);
export const isHammering = (mood) => HAMMER.has(mood);
/** Velocidade do relógio: rajada de tokens bate mais rápido. */
export const speedOf = (mood, burst) => (mood === 'working' && burst ? 1.55 : 1);
/**
 * Quando o trabalho para ('slowing'), ele só termina o golpe que já começou e fica em pé. Devolve o instante do relógio em que deve parar, a partir do instante atual.
 */
export function stopClock(clock) { const cycle = Math.floor(clock / STRIKE_TOTAL) * STRIKE_TOTAL, ms = clock - cycle; return ms > 0 && ms < STOP_AT ? cycle + STOP_AT : clock; }
/** De quanto em quanto tempo vale redesenhar (ms): quem martela anda rápido, quem cochila quase não gasta. */
export const tickOf = (mood) => (HAMMER.has(mood) || mood === 'cheer' ? 40 : mood === 'sleep' ? 160 : 80);

const seq = (steps, t) => { const total = steps.reduce((a, s) => a + s[0], 0); let k = ((t % total) + total) % total; for (const s of steps) { if (k < s[0]) return { ...s[1] }; k -= s[0]; } return { ...steps[0][1] }; };
// Parado é SEMPRE em pé, com o martelo no chão: só o golpe mexe no martelo. Comemorando, pula com o braço livre erguido; parado, respira; com sono, a cabeça vai caindo.
const CHEER = [[90, { f: STAND_F }], [80, { f: CHEER_F, dy: -1 }], [120, { f: CHEER_F, dy: -3 }], [80, { f: CHEER_F, dy: -1 }], [130, { f: CHEER_F }], [80, { f: CHEER_F, dy: -1 }], [120, { f: CHEER_F, dy: -3 }], [80, { f: CHEER_F, dy: -1 }], [700, { f: CHEER_F }], [420, { f: STAND_F }]];
const IDLE = [[1500, { f: STAND_F }], [1100, { f: STAND_F, up: 1 }]];
const COOL = [[620, { f: STAND_F }], [480, { f: STAND_F, up: 1 }]];
const DROWSY = [[1900, { f: STAND_F }], [1300, { f: STAND_F, up: 1 }], [1700, { f: NAP_F }], [1200, { f: NAP_F, up: 1 }]];
const SLEEP = [[2000, { f: NAP_F }], [1600, { f: NAP_F, up: 1 }]];

/** A pose no instante `t` (ms de relógio da animação): { f, dy, up, strike }. `strike` = o golpe em curso ({ cycle, ms }) ou null. */
export function poseAt(mood, t) {
  if (HAMMER.has(mood)) {
    const cycle = Math.floor(t / STRIKE_TOTAL), ms = t - cycle * STRIKE_TOTAL;
    let f = STRIKE_MS.length - 1; while (f > 0 && ms < strikeStart[f]) f--;
    return { f, dy: 0, up: 0, strike: { cycle, ms } };
  }
  const steps = { cheer: CHEER, idle: IDLE, cooling: COOL, drowsy: DROWSY, sleep: SLEEP }[mood] ?? IDLE;
  return { dy: 0, up: 0, strike: null, ...seq(steps, t) };
}
/** Instante representativo de cada humor: o quadro único de quem usa "Animações reduzidas". */
export const stillAt = (mood) => (HAMMER.has(mood) ? strikeStart[11] : mood === 'cheer' ? 900 : 0);

// ---------- desenho ----------
/** Ruído estável em [0, 1) para as partículas (o mesmo instante sempre dá o mesmo quadro). */
const rnd = (a, b) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };
const WAIST = 36, BAR_Y = 39, BAR_X0 = 41, BAR_X1 = 69, HIT_X = 59, HIT_Y = 38;
const barTemp = (x) => (x <= BAR_X0 + 1 ? 0.02 : x < 51 ? 0.1 + (x - 43) * 0.04 : x <= 63 ? 1 : x <= 66 ? 0.88 : 0.66);
const ramp = (list, t) => { const k = Math.min(0.9999, Math.max(0, t)) * (list.length - 1), i = Math.floor(k); return mix(list[i], list[i + 1], k - i); };
const Z = ['1111', '..1.', '.1..', '1111'], BANG = ['11', '11', '11', '..', '11'];

/**
 * Desenha um quadro: { w, h, data } (RGBA). `stage` 0..6, `mood` (smith.js > liveMood), `t` = ms do relógio da animação,
 * `burst` = tokens subindo agora, `alert` = um agente espera você ("!"), `quiet` = sem Zzz nem "!", `crop` = a parte a devolver (MINI ou o desenho inteiro).
 */
export function paint({ stage = 0, mood = 'idle', t = 0, burst = false, alert = false, quiet = false, crop = FULL } = {}) {
  if (!Number.isFinite(t)) t = 0;
  const pal = paletteFor(stage), L = pal.level, pose = poseAt(mood, t), heat = (HEAT[mood] ?? HEAT.idle) * (burst && mood === 'working' ? 1.1 : 1);
  const buf = new Float32Array(N * 4); // cor e opacidade já compostas (0..255 e 0..1)
  const put = (i, c, a = 1) => {
    if (a <= 0) return; const o = i * 4, ba = buf[o + 3], oa = a + ba * (1 - a);
    for (let k = 0; k < 3; k++) buf[o + k] = (c[k] * a + buf[o + k] * ba * (1 - a)) / oa;
    buf[o + 3] = oa;
  };
  const at = (x, y, c, a = 1) => { const ix = Math.round(x), iy = Math.round(y); if (ix >= 0 && iy >= 0 && ix < W && iy < H) put(iy * W + ix, c, a); };
  const lum = Math.min(1, heat * Math.min(1, L.glow + 0.2));

  // halo atrás de tudo (só a lenda)
  if (L.halo && heat > 0.3) for (let k = 0; k < 10; k++) { const a = t / 1700 + (k / 10) * Math.PI * 2, tw = 0.35 + 0.45 * rnd(k, Math.floor(t / 160)); at(30 + Math.cos(a) * 20, 32 + Math.sin(a) * 17, pal.fire.core, tw * Math.min(1, heat)); }

  // bigorna: as partes de cima ganham a cor do fogo conforme a forja está acesa
  for (let i = 0; i < N; i++) {
    const ch = anvil[i]; if (ch === '.' || ch === '=') continue;
    const k = ch.charCodeAt(0) - 97; let c = pal.cold[k];
    if (k <= 1) c = mix(c, pal.fire.glow, (k ? 0.3 : 0.22) * lum);
    put(i, c);
  }

  if (pal.gemAnvil) for (const [x, y] of [[59, 44], [60, 44], [59, 45], [60, 45]]) at(x, y, pal.gemAnvil);

  // rastro do martelo: nasce em brasa e esmaece em 4 degraus (por trás da figura)
  if (pose.strike) for (let b = 0; b < trail.length; b++) {
    const age = pose.f - (b + 1); if (age < 0 || age > 3) continue;
    const a = [1, 0.72, 0.4, 0.16][age] * Math.min(1, 0.55 + L.glow * 0.45), c = age === 0 && (burst || L.glow > 1.1) ? mix(pal.fire.ember, pal.fire.core, 0.35) : pal.fire.ember;
    const m = trail[b]; for (let i = 0; i < N; i++) if (m[i] === 'x') put(i, c, a);
  }

  // a figura: `dy` a desloca inteira (o pulo); `up` baixa 1 px da cintura para cima (a respiração), sem mexer no martelo nem no braço que o segura
  const look = lookAt(stage, pose.f);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let sy = y - pose.dy; if (pose.up && sy <= WAIST && x >= 20 && x < 49) sy -= 1;
    if (sy < 0 || sy >= H) continue;
    const c = look[sy * W + x]; if (c) put(y * W + x, c);
  }

  // brilho do fogo por cima de tudo, respirando como no GIF; no golpe, um clarão em volta do martelo
  const flick = pose.strike ? FLICKER[pose.f] : 0.93 + 0.07 * Math.sin(t / 420) + 0.03 * Math.sin(t / 137);
  const flash = pose.strike ? [0, 0, 0, 0, 0, 0.22, 0.3, 0.2, 0.1, 0.04][pose.f] ?? 0 : 0;
  for (let i = 0; i < N; i++) {
    let a = glowMap[i] * flick * heat * L.glow;
    if (flash) { const dx = (i % W) - HIT_X, dy = (Math.floor(i / W) - HIT_Y) * 1.5, d = Math.sqrt(dx * dx + dy * dy); if (d < 15 && Math.floor(i / W) <= 42) a += flash * L.glow * (1 - d / 15); }
    if (a > 0.008) put(i, pal.fire.glow, Math.min(0.62, a));
  }

  // a barra em brasa (emite luz: vem depois do brilho), com ondas de calor correndo por ela
  for (let x = pose.strike ? BAR_X0 : BAR_X0 + 8; x <= BAR_X1; x++) { // parado, ninguém segura a barra: só a parte deitada na bigorna
    const wave = 0.06 * Math.sin(x * 0.9 - t / 160) + (flash ? Math.max(0, 0.25 - Math.abs(x - HIT_X) * 0.03) : 0);
    put(BAR_Y * W + x, ramp(pal.fire.bar, barTemp(x) * (0.3 + 0.62 * Math.min(1.05, heat)) + wave * heat));
  }

  if (pose.strike) {
    // as faíscas do GIF
    const m = sparkMaps[pose.f - 6];
    if (m) for (let i = 0; i < N; i++) if (m[i] !== '.') put(i, m[i] === 'c' ? pal.fire.core : pal.fire.ember, m[i] === 'a' ? 0.45 : m[i] === 'b' ? 0.75 : 1);
    // e as do nível: saltam do ponto do golpe em arco, quicam no chão e apagam
    const s = (pose.strike.ms - HIT_AT) / 1000, count = Math.round(L.sparks * (burst ? 1.6 : 1) * (mood === 'slowing' ? 0.5 : 1));
    if (s >= 0) for (let k = 0; k < count; k++) {
      const r = (n) => rnd(k * 7 + n, pose.strike.cycle + 1), life = 0.28 + r(1) * 0.42; if (s > life) continue;
      const dir = k % 2 ? 1 : -1, vx = dir * (14 + r(2) * 52), vy = -(16 + r(3) * 62), x = HIT_X + dir * 3 + vx * s; let y = HIT_Y - 1 + vy * s + 95 * s * s; if (y > H - 1) y = H - 1;
      const q = s / life; at(x, y, q < 0.35 ? pal.fire.core : pal.fire.ember, q < 0.7 ? 1 : 0.55);
    }
  }
  // fagulhas subindo da barra enquanto a forja está acesa
  const nE = Math.round(L.embers * (mood === 'working' ? (burst ? 1.7 : 1) : heat >= 0.55 ? 0.6 : 0));
  for (let k = 0; k < nE; k++) {
    const per = 900 + rnd(k, 1) * 1300, q = ((t + rnd(k, 2) * per) % per) / per, born = Math.floor((t + rnd(k, 2) * per) / per);
    at(52 + rnd(k, born + 3) * 17 + Math.sin(q * 6 + k) * 1.6, BAR_Y - 1 - q * (12 + rnd(k, born + 9) * 17), q < 0.3 ? pal.fire.core : pal.fire.ember, (1 - q) * 0.9);
  }
  // esfriando: vapor subindo da barra
  if (mood === 'cooling') for (let k = 0; k < 6; k++) { const q = ((t + k * 420) % 2500) / 2500, sx = 54 + k * 2.6 + Math.sin(q * 5 + k * 2) * 1.8, sy = BAR_Y - 2 - q * 19, a = 0.62 * (1 - q) * Math.min(1, q * 6); at(sx, sy, [205, 205, 210], a); at(sx + 1, sy, [205, 205, 210], a * 0.7); at(sx, sy - 1, [205, 205, 210], a * 0.6); if (q > 0.4) at(sx - 1, sy - 1, [205, 205, 210], a * 0.5); }
  // comemorando: um chafariz de fagulhas na bigorna
  if (mood === 'cheer') for (let k = 0; k < 16 + L.sparks; k++) {
    const per = 700 + rnd(k, 5) * 500, n = t + rnd(k, 6) * per, s = (n % per) / 1000, born = Math.floor(n / per), vx = (rnd(k, born) - 0.5) * 44, vy = -(34 + rnd(k, born + 4) * 44), y = HIT_Y + vy * s + 62 * s * s;
    if (y < 42) at(HIT_X + vx * s, y, k % 3 === 0 ? [255, 244, 214] : k % 3 === 1 ? pal.fire.core : pal.fire.ember, s * 1000 < per * 0.7 ? 1 : 0.5);
  }
  // sinais no alto: Zzz dormindo, "!" quando um agente espera você
  if (!quiet && alert) { const ox = pose.strike ? 36 : 27, up = t % 1000 > 600 && t % 1000 < 800 ? 1 : 0, a = t % 1000 >= 800 ? 0.4 : 1; BANG.forEach((row, j) => [...row].forEach((v, i) => { if (v === '1') at(ox + i, (pose.strike ? 6 : 9) + j - up, j === 2 ? [255, 138, 61] : [255, 210, 122], a); })); }
  else if (!quiet && mood === 'sleep') for (const d of [0, 1600]) { const q = ((t + d) % 3200) / 3200, a = q < 0.15 ? q / 0.15 : 1 - (q - 0.15) / 0.85; Z.forEach((row, j) => [...row].forEach((v, i) => { if (v === '1') at(33 + q * 6 + i, 16 - q * 12 + j, [255, 244, 226], a * 0.9); })); }

  const out = new Uint8ClampedArray(crop.w * crop.h * 4);
  for (let y = 0; y < crop.h; y++) for (let x = 0; x < crop.w; x++) { const s = ((y + crop.y) * W + x + crop.x) * 4, d = (y * crop.w + x) * 4; out[d] = buf[s]; out[d + 1] = buf[s + 1]; out[d + 2] = buf[s + 2]; const edge = crop.w < W && buf[s + 3] < 0.9 ? Math.min(1, (crop.w - 1 - x) / 8) : 1; out[d + 3] = Math.round(buf[s + 3] * edge * 255); } // no recorte, o brilho some antes da borda
  return { w: crop.w, h: crop.h, data: out };
}
