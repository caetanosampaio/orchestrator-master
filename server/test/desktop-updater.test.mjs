// desktop/updater.cjs: atualização do FORGE instalado por quem baixou o instalador (autoUpdater e diálogos falsos, sem Electron).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { EventEmitter } from 'node:events';
import { createRequire } from 'node:module';

const { createUpdater, isDistBuild } = createRequire(import.meta.url)('../../desktop/updater.cjs');
const tick = () => new Promise((r) => setImmediate(r));
function setup(response) {
  const calls = [], shown = [], au = new EventEmitter();
  au.checkForUpdates = async () => calls.push('check');
  au.quitAndInstall = () => calls.push('install');
  const dialog = { showMessageBox: async (_w, o) => { shown.push(o.message); return { response }; } };
  return { au, calls, shown, up: createUpdater({ autoUpdater: au, dialog, beforeInstall: async () => calls.push('parar-servidor') }) };
}

test('atualização: "Reiniciar agora" encerra o servidor ANTES de instalar; "Depois" não instala nem encerra nada', async () => {
  const sim = setup(0); sim.au.emit('update-downloaded', { version: '9.9.9' }); await tick(); await tick();
  assert.deepEqual(sim.calls, ['parar-servidor', 'install']); assert.match(sim.shown[0], /9\.9\.9/);
  const nao = setup(1); nao.au.emit('update-downloaded', { version: '9.9.9' }); await tick(); await tick();
  assert.deepEqual(nao.calls, []); assert.equal(nao.au.autoInstallOnAppQuit, true);
});

test('atualização: a busca automática é silenciosa; só quem pediu pelo menu recebe "já está na mais nova" ou o erro', async () => {
  const s = setup(1);
  await s.up.check(); s.au.emit('update-not-available'); s.au.emit('error', new Error('sem rede'));
  assert.equal(s.shown.length, 0);
  await s.up.check(true); s.au.emit('update-not-available');
  assert.equal(s.shown.length, 1);
});

test('pacote de distribuição: só com dist: true no build-info.json', () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'orch-upd-'));
  try {
    assert.equal(isDistBuild(d), false);
    fs.writeFileSync(path.join(d, 'build-info.json'), '{"repo":"x"}'); assert.equal(isDistBuild(d), false);
    fs.writeFileSync(path.join(d, 'build-info.json'), '{"dist":true}'); assert.equal(isDistBuild(d), true);
  } finally { fs.rmSync(d, { recursive: true, force: true }); }
});
