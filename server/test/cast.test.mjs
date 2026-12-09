// Bonequinhos das IAs (client/src/cast.mjs): um por provider, formas válidas, humor por estado, e a tela de abertura com os mesmos bonecos.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { CAST, FALLBACK, castFor, moodOf, shades, mix, roundPoly } from '../../client/src/cast.mjs';

const providers = fs.readdirSync(new URL('../providers/', import.meta.url)).filter((f) => f.endsWith('.js') && !['index.js', 'cli-path.js'].includes(f)).map((f) => f.replace(/\.js$/, ''));
const read = (rel) => fs.readFileSync(new URL(rel, import.meta.url), 'utf8');

test('um boneco por provider do servidor, sem repetir forma nem cor; IA desconhecida cai no boneco neutro', () => {
  assert.deepEqual(CAST.map((c) => c.ai).sort(), [...providers].sort());
  assert.equal(new Set(CAST.map((c) => c.d)).size, CAST.length, 'formas distintas');
  assert.equal(new Set(CAST.map((c) => c.color)).size, CAST.length, 'cores distintas');
  for (const c of CAST) {
    assert.match(c.color, /^#[0-9a-f]{6}$/); assert.match(c.d, /^M[\d.\s A-Z-]+Z$/, c.ai);
    assert.equal(c.eyes.length, 2); for (const [x, y] of c.eyes) assert.ok(x > 10 && x < 90 && y > 10 && y < 90, `${c.ai}: olho dentro da caixa`);
  }
  assert.equal(castFor('nao-existe'), FALLBACK); assert.equal(castFor('claude').ai, 'claude');
});

test('humor por estado do terminal e paleta de sombreamento', () => {
  assert.deepEqual(['working', 'boot', 'waiting', 'done', 'idle', 'failed', 'exited', '???'].map(moodOf), ['work', 'boot', 'wait', 'done', 'idle', 'err', 'off', 'idle']);
  assert.equal(mix('#000000', '#ffffff', 0.5), '#808080');
  const s = shades(castFor('codex')); for (const k of ['light', 'base', 'dark', 'eye', 'blush']) assert.match(s[k], /^#[0-9a-f]{6}$/);
  assert.equal(shades(castFor('copilot')).eye, '#5b3d00', 'olhos escuros onde o corpo é claro');
  assert.match(roundPoly([[0, 0], [10, 0], [10, 10]], 2), /^M.*Q.*Z$/);
});

test('a tela de abertura repete os mesmos bonecos (forma, cor e olhos) do app', () => {
  const html = read('../../desktop/splash.html');
  for (const c of CAST) {
    const line = new RegExp(`\\{ ai: '${c.ai}', color: '${c.color}', d: ([^\\n]+?), eyes: (\\[\\[[^\\n]+?\\]\\]), tilt: (-?\\d+)(?:, eye: '(#[0-9a-f]{6})')? \\}`).exec(html);
    assert.ok(line, `abertura sem o boneco de ${c.ai} com a cor ${c.color}`);
    assert.deepEqual(JSON.parse(line[2]), c.eyes, `${c.ai}: olhos`); assert.equal(+line[3], c.tilt, `${c.ai}: inclinação`); assert.equal(line[4], c.eye, `${c.ai}: cor dos olhos`);
    const d = /^'([^']+)'$/.exec(line[1]); if (d) assert.equal(d[1], c.d, `${c.ai}: forma`); // as formas geradas por roundPoly usam a mesma função nos dois lados
  }
});

test('a página do navegador (login concluído / falha) traz os mesmos bonecos e a bigorna da logo, sem script nem imagem', async () => {
  const art = await import('../cast-art.js');
  for (const c of CAST) { const s = art.CAST.find((x) => x.ai === c.ai); assert.ok(s, c.ai); assert.deepEqual({ ...s }, { ...c }, `${c.ai}: igual ao do app`); }
  assert.equal(art.CAST.length, CAST.length);
  const logo = read('../../client/src/forge-logo.mjs'), lits = (src) => [...src.matchAll(/'([^']*)'/g)].map((m) => m[1]).join('');
  assert.equal(art.ANVIL, lits(/const BODY = ([\s\S]*?);\r?\n/.exec(logo)[1]), 'a bigorna é o corpo exato da logo');
  for (const ok of [true, false]) {
    const html = art.castScene(ok);
    assert.equal((html.match(/<svg class="b"/g) ?? []).length, 10); assert.doesNotMatch(html, /<script|<img|href=|https?:\/\//);
  }
  const auth = read('../auth.js');
  assert.match(auth, /import \{ castScene \} from '\.\/cast-art\.js'/); assert.match(auth, /\$\{castScene\(ok\)\}/);
});

test('login do FORGE: a turma em volta da Birgona e nos painéis do navegador; o movimento respeita animações reduzidas', () => {
  const login = read('../../client/src/pages/Login.jsx'), css = read('../../client/src/login.css');
  assert.match(login, /className="lg-hero-cast" aria-hidden="true"/); assert.match(login, /<CastRow state="boot"/); assert.match(login, /<CastRow state="failed"/);
  assert.match(css, /html\[data-motion="reduced"\] \.bnc/); assert.match(css, /prefers-reduced-motion: reduce\) \{ \.bnc/);
  assert.match(read('../../client/src/components/Boneco.jsx'), /aria-hidden="true"/);
});

test('setup do primeiro uso: a turma em volta da Birgona no lugar da cena em pixel art; IA não instalada dorme, a escolhida comemora', () => {
  const setup = read('../../client/src/pages/Setup.jsx');
  assert.match(setup, /if \(available === false\) return 'exited';/); assert.match(setup, /if \(stepId === 'agent' && ai === agent\) return 'done';/);
  assert.match(setup, /className="fx-setup-cast" aria-hidden="true"/); assert.doesNotMatch(setup, /mountScene/);
  assert.match(setup, /IAs prontas neste computador/, 'o texto diz quantas estão prontas (a cena é decorativa)');
});

test('setup "Suas IAs": grade própria (fx-setup-ai*), sem a classe .ap da tela de preparação, que é fixa em tela cheia e cobria o Continuar', () => {
  const setup = read('../../client/src/pages/Setup.jsx');
  assert.match(setup, /className="fx-setup-ais"/); assert.match(setup, /type="radio" name=\{name\} value=\{c\.ai\} checked=\{on\}/);
  assert.doesNotMatch(setup, /className="ap"|ap-opt|AgentPick/);
  assert.match(setup, /\{ id: 'agent', label: 'Suas IAs' \}/); assert.doesNotMatch(setup, /id: 'tools'/);
  // os passos são 5 e o Continuar de cada um aponta para o seguinte
  assert.match(setup, /setPref\('providerChosen', true\); \} go\(2\); \};/); assert.match(setup, /go\(3\)\}>Continuar/); assert.match(setup, /await refresh\(\); go\(4\);/);
  // .ap só existe na preparação das IAs
  for (const f of ['workspace-menu.css', 'forge.css', 'login.css', 'design.css']) assert.doesNotMatch(read(`../../client/src/${f}`), /(^|\n)\.ap[ {]/, f);
});
