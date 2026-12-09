// Tela de abertura do FORGE (bonequinhos das IAs enquanto o servidor sobe): lógica de tempo com janela falsa e contratos estáticos da página e do pacote.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { createSplash } = require('../../desktop/splash.cjs');
const DESK = new URL('../../desktop/', import.meta.url);
const html = fs.readFileSync(new URL('splash.html', DESK), 'utf8');

/** Relógio e agendador falsos + janela falsa: nada de Electron nem de tempo real. */
const BOX = { width: 1440, height: 900, minWidth: 900, minHeight: 600 };
function setup({ failLoad = false, throwCtor = false } = {}) {
  let t = 0, nextId = 1; const timers = new Map(); const ev = [];
  const schedule = (fn, ms) => { const id = nextId++; timers.set(id, { at: t + ms, fn }); return id; };
  const cancel = (id) => timers.delete(id);
  const advance = (ms) => { const end = t + ms; for (;;) { const due = [...timers].filter(([, v]) => v.at <= end).sort((a, b) => a[1].at - b[1].at)[0]; if (!due) break; t = Math.max(t, due[1].at); timers.delete(due[0]); due[1].fn(); } t = end; };
  const wins = [];
  class FakeWin {
    constructor(opts) { if (throwCtor) throw new Error('sem janela'); this.opts = opts; this.destroyed = false; this.shown = false; this.handlers = {}; wins.push(this);
      this.webContents = { on: (n, f) => { this.handlers[n] = f; }, setWindowOpenHandler: (f) => { this.open = f; } }; }
    setMenu() {} on(n, f) { this.handlers[n] = f; } isDestroyed() { return this.destroyed; } show() { this.shown = true; ev.push('show'); } destroy() { this.destroyed = true; ev.push('destroy'); }
    once(n, f) { this.handlers[n] = f; } loadFile() { return failLoad ? Promise.reject(new Error('falhou')) : Promise.resolve(); }
  }
  // usa os valores padrão de atraso e tempo mínimo: o contrato (aparece na hora, fica 6 s) é parte do que se testa
  const s = createSplash({ BrowserWindow: FakeWin, box: BOX, title: 'FORGE 0.9.5', now: () => t, schedule, cancel, log: (m) => ev.push(`log:${m}`) });
  return { s, wins, ev, advance, timers };
}

test('servidor rápido: a abertura aparece mesmo assim e só dá lugar à principal depois de 6 s (a animação completa)', () => {
  const { s, wins, advance } = setup();
  wins[0].handlers['ready-to-show'](); advance(1);
  assert.equal(wins[0].shown, true, 'aparece assim que a página carrega'); assert.equal(s.visible, true);
  advance(99); const order = []; s.finish(() => order.push('principal')); // servidor pronto aos 100 ms
  assert.deepEqual(order, []); advance(5800); assert.deepEqual(order, [], 'faltam 100 ms');
  advance(101); assert.deepEqual(order, ['principal']); assert.equal(wins[0].destroyed, true);
});

test('servidor lento (mais de 6 s): a principal entra assim que o servidor fica pronto, sem espera extra', () => {
  const { s, wins, ev, advance } = setup();
  wins[0].handlers['ready-to-show'](); advance(7000);
  const order = []; s.finish(() => { order.push('principal'); ev.push('principal'); });
  assert.deepEqual(order, ['principal']); assert.ok(ev.indexOf('destroy') > ev.indexOf('principal'), 'a principal aparece antes de a abertura fechar');
});

test('a janela só é mostrada quando a página já carregou, mesmo que o atraso termine antes', () => {
  const { wins, advance } = setup();
  advance(400); assert.equal(wins[0].shown, false, 'página ainda não pronta');
  wins[0].handlers['ready-to-show'](); assert.equal(wins[0].shown, true);
});

test('falhas nunca travam a abertura: construtor ou página com erro => finish chama a principal', async () => {
  const a = setup({ throwCtor: true });
  assert.ok(a.ev.some((e) => e.startsWith('log:')));
  let ok = false; a.s.finish(() => { ok = true; }); assert.equal(ok, true);
  const b = setup({ failLoad: true }); await Promise.resolve(); await Promise.resolve();
  assert.equal(b.wins[0].destroyed, true);
  let ok2 = false; b.s.finish(() => { ok2 = true; }); assert.equal(ok2, true);
});

test('destroy (queda do servidor) é idempotente e cancela o temporizador', () => {
  const { s, wins, advance, timers } = setup();
  s.destroy(); s.destroy(); assert.equal(wins[0].destroyed, true); assert.equal(timers.size, 0);
  advance(1000); assert.equal(wins[0].shown, false);
});

test('janela da abertura: mesmo tamanho e moldura da principal, isolada, sem devtools; página fixa (sem navegar nem abrir janela)', () => {
  const { wins } = setup(); const w = wins[0];
  for (const k of Object.keys(BOX)) assert.equal(w.opts[k], BOX[k], k); assert.equal(w.opts.title, 'FORGE 0.9.5');
  assert.notEqual(w.opts.frame, false, 'com moldura, como o app'); assert.equal(w.opts.resizable, false); assert.equal(w.opts.skipTaskbar, true); assert.equal(w.opts.show, false);
  assert.deepEqual({ ...w.opts.webPreferences }, { contextIsolation: true, sandbox: true, nodeIntegration: false, devTools: false, spellcheck: false });
  let prevented = false; w.handlers['will-navigate']({ preventDefault: () => { prevented = true; } }); assert.equal(prevented, true);
  let titleKept = false; w.handlers['page-title-updated']({ preventDefault: () => { titleKept = true; } }); assert.equal(titleKept, true);
  assert.deepEqual(w.open(), { action: 'deny' });
});

test('pacote e ligação: splash.cjs e splash.html vão no instalador; main.cjs não a usa na verificação do pacote e a fecha em caso de falha', () => {
  const files = JSON.parse(fs.readFileSync(new URL('electron-builder.json', DESK), 'utf8')).files;
  for (const f of ['splash.cjs', 'splash.html']) assert.ok(files.includes(f), f);
  const main = fs.readFileSync(new URL('main.cjs', DESK), 'utf8');
  assert.match(main, /if \(!SMOKE\) \{ try \{ splash = createSplash/);
  assert.match(main, /splash\.finish\(show\)/);
  assert.match(main, /const WIN_BOX = \{ width: 1440, height: 900, minWidth: 900, minHeight: 600 \}/); assert.match(main, /new BrowserWindow\(\{ \.\.\.WIN_BOX,/); assert.match(main, /createSplash\(\{ BrowserWindow, box: WIN_BOX,/); // a abertura e o app usam a MESMA medida assert.match(main, /splash\?\.destroy\(\)/);
});

test('página: CSP fechada, autônoma (sem rede, sem recurso externo, sem preload), com as 10 IAs do FORGE e a geometria exata da logo', () => {
  assert.match(html, /Content-Security-Policy" content="default-src 'none'/);
  assert.doesNotMatch(html, /https?:\/\//, 'nada de rede'); assert.doesNotMatch(html, /<script[^>]+src=|<link[^>]+href=|@import|fetch\(|XMLHttpRequest|WebSocket|require\(|import\(/);
  const providers = fs.readdirSync(new URL('../../server/providers/', import.meta.url)).filter((f) => f.endsWith('.js') && !['index.js', 'cli-path.js'].includes(f)).map((f) => f.replace(/\.js$/, ''));
  for (const p of providers) assert.ok(new RegExp(`ai: '${p}'`).test(html), `falta o bonequinho de ${p}`);
  assert.match(html, /prefers-reduced-motion/, 'respeita movimento reduzido');
  const logo = fs.readFileSync(new URL('../../client/src/forge-logo.mjs', import.meta.url), 'utf8');
  const lits = (src) => [...src.matchAll(/'([^']*)'/g)].map((m) => m[1]).join(''); // junta os trechos de texto de uma expressão `'..' + '..'`
  const logoBody = lits(/const BODY = ([\s\S]*?);\r?\n/.exec(logo)[1]), pageBody = lits(/const BODY = new Path2D\(([\s\S]*?)\);\r?\n/.exec(html)[1]);
  assert.ok(logoBody.startsWith('M17 40') && logoBody.length > 200, 'forma do corpo lida da logo');
  assert.equal(pageBody, logoBody, 'a bigorna da abertura é o corpo exato da logo');
  assert.ok(!/M25 9\.5/.test(logo) && !/Path2D\('M25 9\.5/.test(html) && !/T_STAR|c\.blush|happy/.test(html), 'sem estrela sobre a bigorna, sem bochecha e sem carinha de comemoração');
});
