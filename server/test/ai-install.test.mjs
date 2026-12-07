// Instalação de IAs pelo FORGE (ai-recipes.js + ai-install.js): processo falso, nada é instalado de verdade.
import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import express from 'express';
import { RECIPES, recipeView, installCommand } from '../ai-recipes.js';
import { createInstaller, extraBinDirs, setupAiSetup } from '../ai-install.js';

function fakeChild() { const c = new EventEmitter(); c.stdout = new EventEmitter(); c.stderr = new EventEmitter(); c.pid = 4242; c.exitCode = null; c.signalCode = null; c.kill = () => {}; return c; }
function world(over = {}) {
  const spawned = [], finished = [], added = []; let clock = 1_000_000;
  const mk = createInstaller({ platform: 'win32', env: () => ({ PATH: 'C:\\x' }), nodeAvailable: () => true, now: () => clock, spawnFn: (file, args, opts) => { const c = fakeChild(); spawned.push({ file, args, opts, c }); return c; }, killTree: async (c) => { c.exitCode = 1; }, onFinished: (p, st) => finished.push([p, st]), addToPath: (d) => added.push(d), dirsProbe: () => ['C:\\u\\.local\\bin'], ...over });
  return { i: mk, spawned, finished, added, advance: (ms) => { clock += ms; } };
}

test('receitas: só as verificadas têm instalação automática; a linha é constante e vai direto ao interpretador, sem montar texto com entrada de fora', () => {
  for (const id of ['claude', 'codex', 'gemini', 'copilot']) assert.equal(recipeView(id).automatic, true, id);
  for (const id of ['antigravity', 'cursor', 'grok', 'kimi', 'kiro', 'opencode']) { assert.equal(recipeView(id).automatic, false, id); assert.equal(installCommand(id), null, id); assert.ok(recipeView(id).manual, `${id} mostra o comando manual`); }
  assert.deepEqual(installCommand('claude', 'win32').args.slice(-1), ['irm https://claude.ai/install.ps1 | iex']); assert.equal(installCommand('claude', 'win32').file, 'powershell.exe');
  assert.equal(installCommand('codex', 'linux').file, '/bin/bash'); assert.deepEqual(installCommand('codex', 'darwin').args, ['-c', 'set -o pipefail; npm install -g @openai/codex']);
  assert.equal(installCommand('__proto__'), null); assert.equal(installCommand('constructor'), null);
  assert.equal(recipeView('claude').login, 'command'); assert.equal(recipeView('gemini').login, 'terminal'); assert.ok(Object.isFrozen(RECIPES));
});

test('instala: sobe o processo, junta a saída limpa, termina em "done", soma pastas ao PATH e avisa quem detecta', () => {
  const w = world(); assert.deepEqual(w.i.start('claude'), { ok: true, status: 202 });
  assert.equal(w.spawned[0].file, 'powershell.exe'); assert.equal(w.spawned[0].opts.shell, false); assert.equal(w.i.snapshot().state, 'running');
  w.spawned[0].c.stdout.emit('data', Buffer.from('\u001b[32mBaixando...\u001b[0m\r\nPronto\u0007\n')); w.spawned[0].c.emit('close', 0);
  const s = w.i.snapshot(); assert.equal(s.state, 'done'); assert.ok(s.lines.includes('Baixando...') && s.lines.includes('Pronto')); assert.ok(!s.lines.join('').includes('\u001b'));
  assert.deepEqual(w.finished, [['claude', 'done']]); assert.deepEqual(w.added, [['C:\\u\\.local\\bin']]);
});

test('falha: código de saída diferente de 0 vira "failed" com o motivo, e não mexe no PATH', () => {
  const w = world(); w.i.start('gemini'); w.spawned[0].c.emit('close', 3);
  assert.equal(w.i.snapshot().state, 'failed'); assert.match(w.i.snapshot().error, /código 3/); assert.equal(w.added.length, 0);
  const x = world(); x.i.start('gemini'); x.spawned[0].c.emit('error', new Error('ENOENT C:\\segredo')); assert.equal(x.i.snapshot().state, 'failed'); assert.ok(!x.i.snapshot().error.includes('segredo'), 'o erro do sistema não vaza para a tela');
});

test('recusas: IA sem receita, Node ausente, uma por vez, intervalo mínimo; entrada fora do tipo nunca vira comando', () => {
  const w = world();
  for (const bad of [undefined, null, 42, {}, [], 'cursor', '__proto__', 'claude; rm -rf /', 'codex && x']) { const r = w.i.start(bad); assert.equal(r.ok, false, String(bad)); assert.equal(r.code, 'not_automatic'); }
  assert.equal(w.spawned.length, 0);
  const n = world({ nodeAvailable: () => false }); const r = n.i.start('codex'); assert.equal(r.code, 'node_missing'); assert.match(r.error, /nodejs\.org/); assert.equal(n.spawned.length, 0);
  assert.equal(n.i.start('claude').ok, true, 'o Claude não precisa do Node');
  assert.equal(w.i.start('claude').ok, true); assert.equal(w.i.start('codex').code, 'install_busy');
  w.spawned[0].c.emit('close', 0); assert.equal(w.i.start('codex').code, 'install_too_soon'); w.advance(2000); assert.equal(w.i.start('codex').ok, true);
});

test('cancelar encerra a árvore e marca "cancelled"; sem instalação não há o que cancelar; estourar o tempo interrompe', async () => {
  const w = world(); assert.equal((await w.i.cancel()).code, 'install_idle'); w.i.start('claude'); assert.equal((await w.i.cancel()).ok, true); assert.equal(w.i.snapshot().state, 'cancelled'); w.spawned[0].c.emit('close', 1); assert.equal(w.i.snapshot().state, 'cancelled', 'o fim do processo depois do cancelamento não reescreve o estado');
  const t = world({ timeoutMs: 20 }); t.i.start('claude'); await new Promise((r) => setTimeout(r, 120)); assert.equal(t.i.snapshot().state, 'failed'); assert.match(t.i.snapshot().error, /demorou demais/);
});

test('extraBinDirs: só pastas que existem e ainda não estão no PATH', () => {
  const ex = new Set(['C:\\u\\.local\\bin', 'C:\\u\\AppData\\Roaming\\npm']);
  const d = extraBinDirs({ platform: 'win32', env: { PATH: 'C:\\U\\.LOCAL\\BIN;C:\\x', APPDATA: 'C:\\u\\AppData\\Roaming' }, home: 'C:\\u', exists: (p) => ex.has(p) });
  assert.deepEqual(d, ['C:\\u\\AppData\\Roaming\\npm'], 'compara sem diferenciar maiúsculas no Windows');
});

test('rotas: GET lista receitas e andamento; POST valida o corpo; erro leva o código e o passo manual', async () => {
  const w = world(); const app = express(); app.use(express.json()); setupAiSetup(app, { installer: w.i, providerIds: () => ['claude', 'cursor'] });
  const srv = await new Promise((r) => { const s = app.listen(0, '127.0.0.1', () => r(s)); });
  const url = (p) => `http://127.0.0.1:${srv.address().port}${p}`, post = (p, b) => fetch(url(p), { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) });
  try {
    const g = await (await fetch(url('/api/ai-setup'))).json(); assert.equal(g.recipes.length, 2); assert.equal(g.recipes[0].automatic, true); assert.equal(g.install.state, 'idle');
    const bad = await post('/api/ai-setup/install', { provider: 'cursor' }); assert.equal(bad.status, 422); const bj = await bad.json(); assert.equal(bj.code, 'not_automatic'); assert.ok(bj.manual);
    assert.equal((await post('/api/ai-setup/install', [1])).status, 422); assert.equal((await post('/api/ai-setup/install', { provider: 'claude' })).status, 202);
    assert.equal((await post('/api/ai-setup/install', { provider: 'claude' })).status, 409); assert.equal((await post('/api/ai-setup/install/cancel', {})).status, 200);
  } finally { await new Promise((r) => srv.close(r)); }
});

test('close antes da resposta do killTree: cancelar não vira "failed"; shutdown mata a árvore; o PATH ganha as pastas no fim', async () => {
  let release; const slow = world({ killTree: (c) => new Promise((r) => { release = () => { c.exitCode = 1; r(); }; }) });
  slow.i.start('claude'); const p = slow.i.cancel(); slow.spawned[0].c.emit('close', 1);
  assert.equal(slow.i.snapshot().state, 'running', 'o close sozinho não decide enquanto cancela'); release(); await p;
  assert.equal(slow.i.snapshot().state, 'cancelled'); assert.equal(slow.i.snapshot().error, null);
  const killed = []; const w = world({ killTreeSync: (pid) => killed.push(pid) }); w.i.start('claude'); w.i.shutdown(); assert.deepEqual(killed, [4242], 'a árvore do processo, não só o filho');
  const env = { PATH: 'C:/sys' }; const x = world({ addToPath: (d) => { env.PATH = [env.PATH, ...d].join(';'); } }); x.i.start('claude'); x.spawned[0].c.emit('close', 0);
  assert.equal(env.PATH, 'C:/sys;C:\\u\\.local\\bin', 'as pastas do usuário vão para o FIM do PATH');
});

test('receitas: só Claude e Codex leem o estado do login (hasStatus); o resto o FORGE não consegue confirmar', () => {
  assert.deepEqual(['claude', 'codex', 'gemini', 'copilot', 'cursor'].map((id) => recipeView(id).hasStatus), [true, true, false, false, false]);
});
