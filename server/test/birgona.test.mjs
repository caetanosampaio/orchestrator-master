// Birgona (a bigorna-mascote animada): núcleo puro (client/src/birgona-core.mjs) e leitura do código do componente. Sem navegador.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { logoSvg } from '../../client/src/forge-logo.mjs';
import {
  BODY_PATH, SPARK_PATHS, EYE_L, EYE_R, GAZE_MAX, GAZE_REACH, MOODS, moodPose, normalizeMood, gazeOffset, lookOffset, gazeTarget, approach,
  nextBlink, greeting, safeId,
} from '../../client/src/birgona-core.mjs';

const src = (f) => fs.readFileSync(new URL(`../../client/src/${f}`, import.meta.url), 'utf8');
const inEllipse = (p, max = GAZE_MAX) => (p.x / max.x) ** 2 + (p.y / max.y) ** 2 <= 1 + 1e-9;

test('forma: o corpo vem da logo, sem os olhos (que viram furos móveis), e as faíscas são as da logo', () => {
  const d = /fill-rule="evenodd" d="([^"]+)"/.exec(logoSvg())[1];
  assert.ok(BODY_PATH.length > 100 && d.startsWith(BODY_PATH), 'o corpo é o início do traço da logo');
  assert.ok(!BODY_PATH.includes(`M${EYE_L.cx - EYE_L.rx} ${EYE_L.cy}`) && !BODY_PATH.includes(`M${EYE_R.cx - EYE_R.rx} ${EYE_R.cy}`), 'sem os furos fixos dos olhos');
  assert.equal((BODY_PATH.match(/M/g) || []).length, 1, 'um contorno só');
  assert.equal(SPARK_PATHS.length, 0, 'a logo não tem faíscas');
  for (const s of SPARK_PATHS) assert.ok(logoSvg().includes(s), 'faísca da logo');
});

test('olhar: segue a direção do cursor, cresce com a distância e nunca sai do limite', () => {
  assert.deepEqual(gazeOffset(0, 0), { x: 0, y: 0 });
  const r = gazeOffset(5000, 0); assert.ok(Math.abs(r.x - GAZE_MAX.x) < 1e-9 && Math.abs(r.y) < 1e-9, 'longe à direita: no limite');
  const l = gazeOffset(-5000, 0); assert.ok(l.x < 0);
  const up = gazeOffset(0, -5000); assert.ok(Math.abs(up.y + GAZE_MAX.y) < 1e-9, 'longe acima: no limite de cima');
  assert.ok(gazeOffset(40, 0).x < gazeOffset(200, 0).x && gazeOffset(200, 0).x < gazeOffset(GAZE_REACH, 0).x, 'mais longe, mais desvio');
  for (const [dx, dy] of [[1, 1], [300, -300], [-9999, 9999], [123, 7], [-50, -400], [NaN, 30], [Infinity, 2]]) assert.ok(inEllipse(gazeOffset(dx, dy)), `dentro do limite: ${dx},${dy}`);
  const custom = gazeOffset(1e6, 1e6, { max: { x: 1, y: 1 }, reach: 10 }); assert.ok(Math.abs(Math.hypot(custom.x, custom.y) - 1) < 1e-9);
});

test('olhar parado e alvo: lookAt center, {x,y} limitado e humores que não seguem o cursor', () => {
  assert.deepEqual(lookOffset({ x: 0, y: 0 }), { x: 0, y: 0 });
  assert.ok(inEllipse(lookOffset({ x: 5, y: -5 })), 'direção fixa fora da faixa é limitada');
  assert.ok(inEllipse(lookOffset({ x: 1, y: 1 })));
  const pointer = { x: 900, y: 100 }, center = { x: 100, y: 100 };
  assert.ok(gazeTarget({ lookAt: 'cursor', pose: moodPose('idle'), pointer, center }).x > 0, 'segue o cursor à direita');
  assert.deepEqual(gazeTarget({ lookAt: 'center', pose: moodPose('idle'), pointer, center }), { x: 0, y: 0 });
  assert.deepEqual(gazeTarget({ lookAt: { x: -1, y: 0 }, pose: moodPose('idle'), pointer, center }), { x: -GAZE_MAX.x, y: 0 });
  const think = gazeTarget({ lookAt: 'cursor', pose: moodPose('thinking'), pointer, center });
  assert.ok(think.y < 0 && think.x < 0, 'pensando: olha para cima, de lado, ignorando o cursor');
  assert.ok(gazeTarget({ lookAt: 'cursor', pose: moodPose('sleepy'), pointer, center }).y > 0, 'sonolenta: olhar caído');
  assert.deepEqual(gazeTarget({ lookAt: 'cursor', pose: moodPose('idle') }), { x: 0, y: 0 }, 'sem cursor conhecido: olha para a frente');
});

test('aproximação suave: anda uma fração por quadro e termina exatamente no alvo', () => {
  let cur = { x: 0, y: 0 }; const tgt = { x: 2, y: -1 }; let n = 0;
  const first = approach(cur, tgt); assert.ok(first.x > 0 && first.x < 2 && !first.done);
  while (!(cur = approach(cur, tgt)).done && n < 200) n++;
  assert.ok(n < 60, `converge em ${n} quadros`); assert.equal(cur.x, 2); assert.equal(cur.y, -1);
});

test('humores: todos têm pose; desconhecido vira idle; cada um com a expressão pedida', () => {
  assert.deepEqual(MOODS, ['idle', 'thinking', 'working', 'happy', 'sleepy', 'error', 'listening']);
  for (const m of MOODS) { const p = moodPose(m); assert.ok(Object.isFrozen(p)); for (const k of ['eyes', 'scale', 'lid', 'follow', 'blink', 'look', 'sparks', 'body']) assert.ok(k in p, `${m}.${k}`); }
  assert.equal(normalizeMood('xyz'), 'idle'); assert.equal(moodPose(undefined), moodPose('idle'));
  assert.equal(moodPose('idle').follow, true); assert.equal(moodPose('idle').blink, true);
  assert.equal(moodPose('working').sparks, 'jump');
  assert.equal(moodPose('happy').eyes, 'arc'); assert.equal(moodPose('happy').body, 'bounce');
  assert.ok(moodPose('sleepy').lid > 0.4); assert.equal(moodPose('sleepy').sparks, 'zz');
  assert.equal(moodPose('error').eyes, 'x'); assert.ok(moodPose('error').scale < 1); assert.equal(moodPose('error').body, 'shake');
  assert.ok(moodPose('listening').scale > 1); assert.equal(moodPose('listening').body, 'deep');
  assert.equal(moodPose('thinking').follow, false);
});

test('piscadas: intervalos irregulares, dentro de 1,6 a 8 s, às vezes duplas; pensando pisca menos', () => {
  const seq = (vals) => { let i = 0; return () => vals[i++ % vals.length]; };
  const delays = new Set();
  for (let a = 0; a <= 1; a += 0.1) { const b = nextBlink(seq([a, 0.5])); assert.ok(b.delay >= 1600 && b.delay <= 8000, `${b.delay}`); delays.add(b.delay); }
  assert.ok(delays.size > 6, 'variam');
  assert.equal(nextBlink(seq([0.5, 0.05])).double, true); assert.equal(nextBlink(seq([0.5, 0.9])).double, false);
  assert.ok(nextBlink(seq([0.5, 0.5]), 'thinking').delay > nextBlink(seq([0.5, 0.5]), 'idle').delay);
  assert.ok(nextBlink(seq([0.5, 0.5]), 'listening').delay < nextBlink(seq([0.5, 0.5]), 'idle').delay);
  const b = nextBlink(() => NaN); assert.ok(b.delay >= 1600 && b.delay <= 8000);
});

test('saudação pela hora e id seguro para a máscara', () => {
  assert.equal(greeting(6), 'Bom dia'); assert.equal(greeting(11), 'Bom dia'); assert.equal(greeting(12), 'Boa tarde'); assert.equal(greeting(17), 'Boa tarde');
  assert.equal(greeting(18), 'Boa noite'); assert.equal(greeting(2), 'Boa noite'); assert.equal(greeting(-1), 'Boa noite'); assert.equal(greeting(29), 'Bom dia');
  assert.equal(safeId(':r1a:'), 'bg-r1a'); assert.match(safeId('a b"<>'), /^bg-[a-zA-Z0-9_-]+$/);
});

test('componente: um listener de ponteiro compartilhado, pausa fora da tela/aba oculta, movimento reduzido, acessível e de uma cor', () => {
  const c = src('components/Birgona.jsx'), css = src('birgona.css');
  assert.equal((c.match(/addEventListener\('pointermove'/g) || []).length, 1, 'um único listener de pointermove');
  assert.match(c, /hub\.subs\.size === 1/, 'o listener só é ligado com a primeira instância');
  assert.match(c, /IntersectionObserver/); assert.match(c, /document\.hidden/);
  assert.match(c, /prefs\.motion === 'reduced'/); assert.match(c, /usePrefersReduced\(\)/);
  assert.match(c, /aria-hidden=\{label \? undefined : true\}/, 'decorativa por padrão');
  assert.match(c, /<mask /, 'olhos como furos numa máscara');
  for (const n of ['export function Birgona(', 'export function BirgonaLoader(', 'export function BirgonaEmpty(', 'export function BirgonaWelcome(']) assert.ok(c.includes(n), n);
  assert.match(c, /role="status"/, 'o carregamento é anunciado');
  assert.match(c, /import '\.\.\/birgona\.css'/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)/); assert.match(css, /html\[data-motion="reduced"\] \.birgona/); assert.match(css, /\.is-still/);
  assert.ok(!/#[0-9a-f]{3,8}\b/i.test(css.replace(/var\([^)]*\)/g, '')), 'cor só por token (com reserva dentro do var)');
  assert.ok(!/@keyframes[^{]*\{[^}]*\b(width|height|top|left|margin)\s*:/.test(css), 'animações só com transform/opacity');
});

test('MascotLogo e ForgeMascot usam a Birgona e mantêm as exportações', () => {
  const ml = src('components/MascotLogo.jsx'), fm = src('components/ForgeMascot.jsx');
  assert.match(ml, /export function MascotLogo\(\{ size = 32, working = false \}\)/); assert.match(ml, /<Birgona /); assert.match(ml, /'working' : 'idle'/);
  for (const n of ['export function ForgeMascot(', 'export function SparkSprite(', 'export function ForgeScene(']) assert.ok(fm.includes(n), n);
  assert.match(fm, /<Birgona /);
});
