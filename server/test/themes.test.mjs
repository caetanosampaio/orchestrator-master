// Temas do FORGE: lista (client/src/themes.js), tokens (themes.css), contrato da preferência (server/ui-settings.js, prefs.js) e a escolha nas Configurações.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { THEMES, DEFAULT_THEME, themeId, themeOf, termOptions, applyTheme } from '../../client/src/themes.js';
import { sanitizePrefs, DEFAULT_PREFS } from '../../client/src/prefs.js';
import { THEME_IDS, DEFAULT_UI, readUi, validateUiPatch } from '../ui-settings.js';

const src = (p) => fs.readFileSync(new URL(`../../client/src/${p}`, import.meta.url), 'utf8').replaceAll('\r\n', '\n');
const css = src('themes.css'), tokens = src('tokens.css');
const block = (id) => new RegExp(`:root\\[data-theme="${id}"\\], \\.thm-prev\\[data-theme="${id}"\\] \\{([\\s\\S]*?)\\n\\}`).exec(css)?.[1];
const base = (n) => new RegExp(`--${n}: ([^;]+);`).exec(/:root \{([\s\S]*?)\n\}/.exec(tokens.replace(/\/\*[\s\S]*?\*\//g, ''))[1])?.[1]; // o tema padrão (claro) é o :root de tokens.css
const token = (id, n) => (id === DEFAULT_THEME ? undefined : new RegExp(`--${n}: ([^;]+);`).exec(block(id))?.[1]) ?? base(n);
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const lum = (h) => rgb(h).map((v) => v / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((a, v, i) => a + v * [0.2126, 0.7152, 0.0722][i], 0);
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };

test('lista: há um tema preto, um branco e um anoitecer, com nomes próprios, mais os novos; o padrão é o claro (redesign)', () => {
  assert.deepEqual(THEMES.map((t) => t.name), ['Marfim', 'Bigorna', 'Obsidiana', 'Crepúsculo', 'Brasa', 'Musgo', 'Pergaminho', 'ASCII']);
  assert.equal(DEFAULT_THEME, 'marfim'); assert.ok(themeOf(DEFAULT_THEME).light, 'o padrão é claro'); assert.equal(token('obsidiana', 'surface'), '#000000'); assert.ok(lum(token('marfim', 'surface')) > 0.9);
  assert.equal(new Set(THEMES.map((t) => t.id)).size, THEMES.length); assert.ok(THEMES.every((t) => t.hint && /^[a-z]+$/.test(t.id)));
  assert.ok(lum(token('bigorna', 'surface')) < 0.02, 'o Bigorna continua sendo o carvão'); assert.equal(block('marfim'), undefined, 'o padrão é o :root de tokens.css'); assert.ok(block('bigorna'), 'o Bigorna ganhou bloco próprio');
});

test('paridade: cliente e servidor conhecem exatamente os mesmos temas e o mesmo padrão', () => {
  assert.deepEqual(THEMES.map((t) => t.id), [...THEME_IDS]); assert.equal(DEFAULT_UI.theme, DEFAULT_THEME); assert.equal(DEFAULT_PREFS.theme, DEFAULT_THEME);
  assert.ok(THEME_IDS.includes(DEFAULT_UI.theme)); assert.ok(THEMES.filter((t) => t.id !== DEFAULT_THEME).every((t) => block(t.id)), 'todo tema tem o seu bloco de cores');
});

test('servidor: leitura tolerante (banco antigo ou editado volta ao padrão) e escrita estrita (só os temas da lista)', () => {
  assert.equal(readUi({ settings: {}, workspaces: [] }).theme, 'marfim', 'sem tema salvo: o claro'); assert.equal(readUi({ settings: { ui: { theme: 'bigorna' } }, workspaces: [] }).theme, 'bigorna', 'quem já tinha o Bigorna salvo continua nele');
  for (const bad of ['neon', '', null, 7, {}, ['marfim'], '__proto__', 'constructor', 'MARFIM']) {
    assert.equal(readUi({ settings: { ui: { theme: bad } }, workspaces: [] }).theme, 'marfim', String(bad));
    assert.match(validateUiPatch({ theme: bad }).error, /^theme deve ser um destes: marfim, /, String(bad));
  }
  for (const id of THEME_IDS) assert.deepEqual(validateUiPatch({ theme: id }), { patch: { theme: id } });
  assert.deepEqual(validateUiPatch({ fontSize: 14 }), { patch: { fontSize: 14 } }, 'não enviar o tema não mexe nele');
});

test('cliente: preferência inválida volta ao padrão sem quebrar a tela, e aplicar só troca o atributo', () => {
  assert.equal(sanitizePrefs({ theme: 'crepusculo' }).theme, 'crepusculo');
  for (const bad of [undefined, null, 'x', 3, '__proto__', 'toString']) { assert.equal(sanitizePrefs({ theme: bad }).theme, 'marfim'); assert.equal(themeId(bad), 'marfim'); assert.equal(themeOf(bad).id, 'marfim'); }
  assert.equal(sanitizePrefs({ theme: 'bigorna' }).theme, 'bigorna', 'escolha explícita é mantida');
  const root = { dataset: {} }; assert.equal(applyTheme('brasa', root), 'brasa'); assert.equal(root.dataset.theme, 'brasa'); applyTheme('nada', root); assert.equal(root.dataset.theme, 'marfim');
});

test('contraste AA em todos os temas: textos sobre todas as superfícies, botões, e cores de estado que servem de texto', () => {
  for (const { id } of THEMES) {
    const t = (n) => token(id, n);
    for (const bg of ['surface', 'side', 'panel', 'card', 'raise']) for (const fg of ['strong', 'text', 'dim']) assert.ok(ratio(t(fg), t(bg)) >= 4.5, `${id}: --${fg} sobre --${bg} = ${ratio(t(fg), t(bg)).toFixed(2)}`);
    for (const bg of ['surface', 'side', 'panel']) { assert.ok(ratio(t('faint'), t(bg)) >= 4.2, `${id}: --faint sobre --${bg} = ${ratio(t('faint'), t(bg)).toFixed(2)}`); for (const fg of ['run-text', 'ok-text', 'warn-text', 'danger-text']) assert.ok(ratio(t(fg), t(bg)) >= 4.5, `${id}: --${fg} sobre --${bg} = ${ratio(t(fg), t(bg)).toFixed(2)}`); }
    for (const st of ['st-work', 'st-wait', 'st-ok', 'st-err']) assert.ok(ratio(t(st), t('surface')) >= 3, `${id}: o estado --${st} se destaca do fundo (${ratio(t(st), t('surface')).toFixed(2)})`);
    for (const [fg, bg] of [['ink', 'bone'], ['ink', 'bone-hover'], ['strong', 'btn'], ['strong', 'btn-hover'], ['btn-danger-text', 'btn-danger'], ['btn-danger-text', 'btn-danger-hover']]) assert.ok(ratio(t(fg), t(bg)) >= 4.5, `${id}: --${fg} sobre --${bg} = ${ratio(t(fg), t(bg)).toFixed(2)}`);
  }
});

test('terminais: o fundo é o do tema, o texto e as cores ANSI são legíveis, e nos temas claros o xterm corrige o contraste dos programas', () => {
  for (const t of THEMES) {
    const o = termOptions(t.id); assert.equal(o.theme.background, token(t.id, 'term-bg'), `${t.id}: igual ao --term-bg`);
    assert.equal(o.minimumContrastRatio, t.light ? 4.5 : 1); assert.ok(ratio(o.theme.foreground, o.theme.background) >= 7, t.id);
    for (const c of ['red', 'green', 'yellow', 'blue', 'magenta', 'cyan', 'brightRed', 'brightGreen', 'brightYellow', 'brightBlue', 'brightMagenta', 'brightCyan']) assert.ok(ratio(o.theme[c], o.theme.background) >= 4.5, `${t.id}: ${c} ${ratio(o.theme[c], o.theme.background).toFixed(2)}`);
    for (const c of ['black', 'white', 'brightBlack', 'brightWhite', 'cursor', 'cursorAccent', 'selectionBackground']) assert.ok(o.theme[c], `${t.id}: ${c}`);
    assert.equal(t.id === DEFAULT_THEME ? /color-scheme: light/.test(tokens) : /color-scheme: light/.test(block(t.id) ?? ''), t.light, `${t.id}: os controles nativos acompanham`);
  }
  const g = src('components/TerminalGrid.jsx');
  assert.match(g, /\.\.\.termOptions\(getPrefs\(\)\.theme\)/); assert.match(g, /Object\.assign\(term\.options, termOptions\(theme\)\); \}, \[theme\]\)/, 'trocar o tema repinta o terminal sem recriá-lo');
});

test('Configurações > Aparência: todos os temas aparecem, em rádios de verdade, com miniatura nas cores do tema; valem na hora e antes do 1º quadro', () => {
  const a = src('components/settings/AppSections.jsx'), main = src('main.jsx');
  assert.match(a, /\{THEMES\.map\(\(t\) => \(/); assert.match(a, /<input type="radio" name="forge-theme" value=\{t\.id\} checked=\{value === t\.id\} onChange=\{\(\) => onChange\(t\.id\)\} \/>/);
  assert.match(a, /<ThemePicker value=\{prefs\.theme\} onChange=\{\(id\) => setPref\('theme', id\)\} \/>/); assert.match(a, /className="thm-prev" data-theme=\{t\.id\} aria-hidden="true"/);
  assert.match(css, /\.thm:has\(input:focus-visible\) \{ outline: 2px solid/, 'foco de teclado visível');
  assert.ok(main.indexOf('applyTheme(getPrefs().theme)') > 0 && main.indexOf('applyTheme(getPrefs().theme)') < main.indexOf('createRoot(')); assert.match(main, /subscribePrefs\(\(\) => applyTheme\(getPrefs\(\)\.theme\)\)/);
  assert.match(main, /const BOOT_WAIT_MS = 600;/); assert.match(main, /Promise\.race\(\[Promise\.resolve\(ready\)\.catch\(\(\) => \{\}\), new Promise\(\(r\) => setTimeout\(r, BOOT_WAIT_MS\)\)\]\)\.then\(mount\)/, 'o 1º quadro espera o tema do servidor, com teto: servidor fora do ar não prende a tela');
});

test('as camadas usadas pelo app não têm mais branco translúcido fixo: toda sobreposição segue o tema', () => {
  for (const f of ['forge.css', 'flows.css', 'home.css', 'smith.css', 'live.css', 'missions-workflow.css']) assert.ok(!/rgba\(255, ?255, ?255/.test(src(f)), f);
  for (const f of ['flows.css', 'forge.css', 'teams.css', 'missions-workflow.css']) assert.ok(!/background: (#0|#1[0-9a-c]|#2[0-9a-f]{5}|rgba\(28, 28, 28|rgba\(0, 0, 0, \.9)/.test(src(f).replace(/\.fx-setup-art \{[^}]*\}/, '')), `${f}: fundo escuro fixo não acompanha o tema claro`);
  for (const id of ['marfim', 'pergaminho']) assert.ok(Number(token(id, 'tint').split(' ')[0]) < 90, `${id}: sobreposição escura`);
  for (const { id } of THEMES.filter((t) => !t.light)) assert.ok(Number(token(id, 'tint').split(' ')[0]) > 150, `${id}: sobreposição clara`);
});

test('sincronização: o tema escolhido vai ao servidor, o do servidor vence o cache, e o cache antigo é migrado uma vez', async () => {
  const { createUiSync } = await import('../../client/src/ui-state.js');
  const mk = (ui, persisted = true) => { const srv = { ui: { ...DEFAULT_UI, ...ui }, calls: [] }; return Object.assign(srv, { get: async () => ({ ui: srv.ui, persisted }), put: async (b) => { srv.calls.push(b); srv.ui = { ...srv.ui, ...b }; persisted = true; return { ui: srv.ui, persisted: true }; } }); };
  const fake = (over = {}) => { let cur = { ...DEFAULT_PREFS, ...over }, sink = null; return { DEFAULT_PREFS, getPrefs: () => cur, replacePrefs: (r) => (cur = sanitizePrefs(r)), setPrefsSink: (f) => { sink = f; }, set: (k, v) => { cur = sanitizePrefs({ ...cur, [k]: v }); sink?.({ [k]: cur[k] }); } }; };
  const st = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }; };
  const wait = (ms) => new Promise((r) => setTimeout(r, ms)), opts = (s, p) => ({ get: s.get, put: s.put, prefs: p, storage: st(), debounceMs: 2, retryMs: 5 });
  let s = mk({ theme: 'musgo' }), p = fake({ theme: 'marfim' }), u = createUiSync(opts(s, p)); await u.start(); assert.equal(p.getPrefs().theme, 'musgo', 'o servidor vence o cache da origem'); assert.equal(s.calls.length, 0);
  p.set('theme', 'brasa'); await wait(20); assert.deepEqual(s.calls, [{ theme: 'brasa' }]); u.stop();
  s = mk({}, false); p = fake({ theme: 'crepusculo' }); u = createUiSync(opts(s, p)); await u.start(); await wait(20); assert.deepEqual(s.calls[0], { theme: 'crepusculo' }, 'banco sem settings.ui: a escolha do navegador migra'); assert.equal(p.getPrefs().theme, 'crepusculo'); u.stop();
});
