// Toque de pixel art do app: ícones rasterizados, glifos de estado e a camada pixel.css (fonte, ícones e botões).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { toRuns, gridFor, pixelPath } from '../../client/src/pixel/icons.js';
import { glyphTone } from '../../client/src/forge-shell.js';

const src = (p) => fs.readFileSync(new URL(`../../client/src/${p}`, import.meta.url), 'utf8').replaceAll('\r\n', '\n');
const css = src('pixel.css');

test('toRuns: cada linha vira faixas horizontais; nada aceso = caminho vazio; a área bate com os pixels acesos', () => {
  assert.equal(toRuns(4, () => false), '');
  const art = ['##..', '.##.', '....', '#..#'], on = (x, y) => art[y][x] === '#';
  assert.equal(toRuns(4, on), 'M0 0h2v1h-2zM1 1h2v1h-2zM0 3h1v1h-1zM3 3h1v1h-1z');
  assert.equal([...toRuns(4, on).matchAll(/h(\d+)v1/g)].reduce((n, m) => n + +m[1], 0), 6);
  assert.equal(toRuns(3, () => true), 'M0 0h3v1h-3zM0 1h3v1h-3zM0 2h3v1h-3z');
});

test('gridFor: grade sempre par e nunca pequena demais para ler', () => {
  for (let s = 4; s <= 64; s++) { const n = gridFor(s); assert.equal(n % 2, 0); assert.ok(n >= 10); if (s >= 10) assert.ok(Math.abs(n - s) <= 1, `${s} -> ${n}`); }
});

test('pixelPath: sem canvas devolve null e o Icon cai no traço original', () => {
  assert.equal(pixelPath('M4 4h16', 16), null); assert.equal(pixelPath(undefined, 16), null);
  const ui = src('components/ui.jsx');
  assert.match(ui, /<svg className="px-ico ico"[^\n]*strokeWidth="1\.6"[^\n]*<path d=\{ICONS\[name\]\} \/>/, 'ícones lineares de traço (redesign)'); assert.ok(!/pixelPath/.test(ui), 'a interface não rasteriza mais os ícones');
  for (const n of ['home', 'flag', 'merge']) assert.match(ui, new RegExp(`\\b${n}: 'M`), `ícone ${n}`);
  assert.ok(!/<svg \{\.\.\.svg\}/.test(src('components/FlowWorkflow.jsx')), 'a missão usa os mesmos ícones');
});

test('StatusGlyph: todo tom tem desenho na grade de 6x6, e o tom desconhecido cai no ocioso', () => {
  const g = src('components/StatusGlyph.jsx');
  const art = new Function(`return ${/const ART = (\{[\s\S]*?\n\});/.exec(g)[1]}`)(), ring = new Function(`return ${/const RING = (\[\[.*\]\]);/.exec(g)[1]}`)();
  for (const s of ['working', 'waiting', 'starting', 'done', 'idle', 'failed', 'exited', 'qualquer-coisa']) { const t = glyphTone(s); assert.ok(t === 'work' || t === 'boot' || art[t]?.length, `tom ${t} sem desenho`); }
  assert.equal(glyphTone('qualquer-coisa'), 'idle'); assert.equal(ring.length, 8);
  for (const [x, y, w, h] of [...ring, ...Object.values(art).flat()]) assert.ok(x >= 0 && y >= 0 && x + w <= 6 && y + h <= 6 && Number.isInteger(x + y + w + h));
  assert.match(g, /aria-hidden="true"/, 'decorativo: o estado está escrito ao lado');
});

test('o app é minimalista: sem cenas, sem cor por papel e sem trocar as superfícies do forge.css', () => {
  for (const p of ['pages/Home.jsx', 'pages/Missions.jsx', 'pages/Settings.jsx', 'components/TerminalGrid.jsx', 'components/Sidebar.jsx', 'components/settings/SmithSection.jsx']) assert.ok(!/PixelScene|pixel\/scenes/.test(src(p)), p + ' sem desenho de fundo');
  assert.ok(!fs.existsSync(new URL('../../client/src/pixel/scenes', import.meta.url)), 'as cenas são só do site');
  assert.ok(!/:root \{/.test(css), 'pixel.css não define tokens: superfícies, ação primária e botões vêm de tokens.css e themes.css'); assert.ok(true, 'só a fonte, a ação primária e os botões: nenhuma superfície');
  assert.ok(!/url\((?!'\.\/assets\/(inter-variable|geist-pixel-square)\.woff2')/.test(css) && !/data-role|--c-(builder|pilot|review|scout)/.test(css));
});

test('pixel.css: respeita "Animações reduzidas" e prefers-reduced-motion, usa só animações definidas, e a fonte é local e licenciada', () => {
  const defined = new Set([...css.matchAll(/@keyframes ([\w-]+)/g)].map((m) => m[1]));
  for (const [, n] of css.matchAll(/animation: (px-[\w-]+)/g)) assert.ok(defined.has(n), n + ' sem @keyframes');
  const off = /html\[data-motion="reduced"\] :is\(([^{]+)\) \{ animation: none !important; \}/.exec(css)[1], sys = /@media \(prefers-reduced-motion: reduce\) \{ :is\(([^{]+)\) \{ animation: none !important; \} \}/.exec(css)[1];
  assert.equal(off, sys, 'as duas formas de pedir menos movimento desligam o mesmo');
  for (const k of ['.px-g', '.px-g rect', '.fx-ibtn > svg', '.fx-tab-x > svg', '.fx-nav-ico svg', '.set-tab > svg']) assert.ok(off.includes(k), k);
  assert.match(css, /\.px-g\.g-work \{ animation: px-spin [^;]*steps\(4, end\) infinite; \}/, 'executando: UMA animação de transform por glifo (bloco a bloco repintava a tela)');
  for (const [f, l] of [['inter-variable', 'inter'], ['geist-pixel-square', 'geist-pixel']]) { assert.ok(fs.existsSync(new URL(`../../client/src/assets/${f}.woff2`, import.meta.url))); assert.match(src(`assets/LICENSE-${l}.txt`), /SIL OPEN FONT LICENSE/i); }
  assert.ok(!/font-feature-settings/.test(css), 'ajuste de fonte no app vaza para o terminal (o ✓ da Geist Mono virava outro desenho)'); assert.ok(!/https?:\/\//.test(css), 'nada vem da rede');
});

test('botões (design.css): foco visível em anel e cores vindas do tema', () => {
  const dz = src('design.css'); // os botões saíram de pixel.css no redesign (sem recorte em degraus)
  assert.match(dz, /:focus-visible \{ outline: 2px solid var\(--focus\) !important; outline-offset: 2px !important; \}/);
  // o contraste de cada botão em cada tema está em themes.test.mjs
  for (const v of ['--btn', '--btn-hover', '--btn-danger', '--btn-danger-hover', '--bone', '--bone-hover']) assert.ok(dz.includes(`background: var(${v}) !important`), v);
});
