// Birgona, a bigorna-mascote do FORGE: o núcleo PURO da animação (sem React nem DOM), testado em server/test/birgona.test.mjs.
// A FORMA vem de forge-logo.mjs (fonte única da marca); aqui só se separa o corpo dos olhos, para os olhos (furos) poderem se mover,
// e se calcula o olhar (limitado), o agendamento das piscadas e a pose de cada humor.
import { logoSvg, STEAM_PATHS } from './forge-logo.mjs';

/** Olhos da logo (centro e raios, em unidades do viewBox 0..100). */
export const EYE_L = Object.freeze({ cx: 46.5, cy: 45, rx: 3.6, ry: 5.2 });
export const EYE_R = Object.freeze({ cx: 58.5, cy: 45, rx: 3.6, ry: 5.2 });
/** Caixa de desenho: a do variant 'mark' da logo (quadrada), com espaço para as faíscas e o "zZ". */
export const VIEWBOX = '12 5 84 84';
/** Base da bigorna (para o squash-and-stretch partir do chão). */
export const BASE = Object.freeze({ x: 52, y: 84.5 });
/** Até onde os olhos andam dentro do corpo (unidades do viewBox): não encostam na borda da mesa. */
export const GAZE_MAX = Object.freeze({ x: 2.2, y: 1.7 });
/** Distância do cursor (px de tela) em que o olhar chega ao limite. */
export const GAZE_REACH = 420;

const eyeStart = `M${EYE_L.cx - EYE_L.rx} ${EYE_L.cy}`;
/** Contorno do corpo SEM os olhos, extraído da própria logo (se a logo mudar, a Birgona acompanha). */
export const BODY_PATH = (() => {
  const d = /fill-rule="evenodd" d="([^"]+)"/.exec(logoSvg())?.[1] ?? '';
  const i = d.indexOf(` ${eyeStart} `);
  return (i > 0 ? d.slice(0, i) : d).trim();
})();
/** Faíscas (bolinha grande, bolinha pequena, estrela), na ordem da logo. */
export const SPARK_PATHS = STEAM_PATHS;

export const MOODS = Object.freeze(['idle', 'thinking', 'working', 'happy', 'sleepy', 'error', 'listening']);

// eyes: formato dos furos; scale: tamanho do olho; lid: pálpebra (0 aberta .. 1 fechada); follow: segue o cursor;
// blink: pisca; look: olhar parado (fração do limite, -1..1); sparks: o que as faíscas fazem; body: movimento do corpo.
const POSES = {
  idle: { eyes: 'oval', scale: 1, lid: 0, follow: true, blink: true, look: { x: 0, y: 0 }, sparks: 'twinkle', body: 'breathe' },
  thinking: { eyes: 'oval', scale: 0.95, lid: 0, follow: false, blink: true, look: { x: -0.7, y: -0.9 }, sparks: 'twinkle', body: 'breathe' },
  working: { eyes: 'oval', scale: 0.92, lid: 0.12, follow: true, blink: true, look: { x: 0.2, y: 0.5 }, sparks: 'jump', body: 'work' },
  happy: { eyes: 'arc', scale: 1, lid: 0, follow: false, blink: false, look: { x: 0, y: 0 }, sparks: 'jump', body: 'bounce' },
  sleepy: { eyes: 'oval', scale: 1, lid: 0.62, follow: false, blink: false, look: { x: 0, y: 0.6 }, sparks: 'zz', body: 'slow' },
  error: { eyes: 'x', scale: 0.72, lid: 0, follow: false, blink: false, look: { x: 0, y: 0 }, sparks: 'hide', body: 'shake' },
  listening: { eyes: 'oval', scale: 1.22, lid: 0, follow: true, blink: true, look: { x: 0, y: -0.2 }, sparks: 'twinkle', body: 'deep' },
};
for (const p of Object.values(POSES)) { Object.freeze(p.look); Object.freeze(p); }

/** Humor válido (desconhecido = 'idle'). */
export const normalizeMood = (m) => (MOODS.includes(m) ? m : 'idle');
/** Pose de um humor (objeto congelado). */
export const moodPose = (m) => POSES[normalizeMood(m)];

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const num = (v) => (Number.isFinite(v) ? v : 0);

/**
 * Deslocamento dos olhos para olhar um ponto: (dx, dy) = ponto - centro da Birgona, em px de tela.
 * A direção vem do vetor; a intensidade cresce com a distância até `reach` e satura. O resultado fica dentro da elipse `max`.
 */
export function gazeOffset(dx, dy, { max = GAZE_MAX, reach = GAZE_REACH } = {}) {
  dx = num(dx); dy = num(dy);
  const dist = Math.hypot(dx, dy);
  if (dist < 0.5) return { x: 0, y: 0 };
  const m = clamp(dist / Math.max(1, reach), 0, 1), k = 1 - (1 - m) * (1 - m); // ease-out: perto já reage, longe satura
  return { x: (dx / dist) * k * max.x, y: (dy / dist) * k * max.y };
}

/** Olhar parado (`look` em fração -1..1, por eixo) convertido para unidades do viewBox, limitado. */
export function lookOffset(look, max = GAZE_MAX) {
  const x = clamp(num(look?.x), -1, 1), y = clamp(num(look?.y), -1, 1);
  const n = Math.hypot(x, y); const s = n > 1 ? 1 / n : 1; // dentro do círculo unitário: a elipse nunca é ultrapassada
  return { x: x * s * max.x, y: y * s * max.y };
}

/**
 * Para onde olhar: `lookAt` = 'cursor' (segue `pointer` relativo a `center`), 'center' (frente) ou {x, y} (direção fixa, -1..1).
 * `pose` desliga o seguir (humores que olham para um lugar próprio). Sem cursor conhecido = o olhar da pose.
 */
export function gazeTarget({ lookAt = 'cursor', pose = moodPose('idle'), pointer = null, center = null, max = GAZE_MAX, reach = GAZE_REACH } = {}) {
  if (lookAt && typeof lookAt === 'object') return lookOffset(lookAt, max);
  if (lookAt === 'center') return { x: 0, y: 0 };
  if (!pose.follow || !pointer || !center) return lookOffset(pose.look, max);
  return gazeOffset(pointer.x - center.x, pointer.y - center.y, { max, reach });
}

/** Um passo de aproximação suave (por quadro): devolve o novo valor e se já chegou. */
export function approach(cur, target, k = 0.24, eps = 0.02) {
  const x = num(cur?.x) + (num(target?.x) - num(cur?.x)) * k, y = num(cur?.y) + (num(target?.y) - num(cur?.y)) * k;
  const done = Math.abs(target.x - x) < eps && Math.abs(target.y - y) < eps;
  return done ? { x: target.x, y: target.y, done } : { x, y, done };
}

/** Duração de uma piscada (ms) e o intervalo dentro de uma piscada dupla. */
export const BLINK_MS = 140;
export const DOUBLE_GAP_MS = 110;
/**
 * Próxima piscada, em intervalos irregulares: { delay (ms), double }. `rand` injetável (testes).
 * Pensando pisca menos; ouvindo, um pouco mais. Sempre entre 1,6 s e 8 s.
 */
export function nextBlink(rand = Math.random, mood = 'idle') {
  const r1 = clamp(num(rand()), 0, 1), r2 = clamp(num(rand()), 0, 1);
  const m = normalizeMood(mood), base = m === 'thinking' ? 3200 : m === 'listening' ? 1900 : 2400;
  const spread = m === 'thinking' ? 4600 : 3800;
  return { delay: Math.round(clamp(base + r1 * r1 * spread + r1 * 600, 1600, 8000)), double: r2 < 0.18 };
}

/** Saudação pela hora local (0..23). */
export function greeting(hour) {
  const h = ((Math.floor(num(hour)) % 24) + 24) % 24;
  return h >= 5 && h < 12 ? 'Bom dia' : h >= 12 && h < 18 ? 'Boa tarde' : 'Boa noite';
}

/** Id seguro para url(#...) a partir do useId do React (que traz ":"). */
export const safeId = (s) => `bg-${String(s).replace(/[^a-zA-Z0-9_-]/g, '')}`;
