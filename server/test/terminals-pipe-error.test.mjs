// Erro no cano do ConPTY (node-pty no Windows): não pode derrubar o servidor; só aquele terminal acaba.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { EventEmitter } from 'node:events';

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'orch-pipe-'));
process.env.ORCH_DATA_DIR = path.join(root, 'data'); fs.mkdirSync(process.env.ORCH_DATA_DIR);
const T = await import('../terminals.js');
test.after(() => fs.rmSync(root, { recursive: true, force: true, maxRetries: 5 }));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

function world() {
  const killed = [], ptys = [];
  const lib = { spawn() { const out = new EventEmitter(), inp = new EventEmitter(); const p = { pid: 1_970_000_000 + ptys.length, _socket: out, _agent: { _outSocket: out, _inSocket: inp }, onData(cb) { p.data = cb; }, onExit(cb) { p.exit = cb; }, write() {}, resize() {} }; ptys.push(p); return p; } };
  const db = { workspaces: [{ id: 'ws_aaaaaaaa', name: 'p', path: root, hasGit: false }], settings: {}, terminalSessions: [] };
  const mgr = T.createTerminalManager({ db, ptyLib: lib, persist: () => {}, inspectConfig: async () => [], resolveCommand: () => ({ file: 'x', args: [], viaShell: false }), killTree: (pid) => killed.push(pid), waitFor: () => true });
  return { mgr, ptys, killed, open: () => mgr.create({ workspaceId: 'ws_aaaaaaaa', role: 'builder' }) };
}

test('erro ANTES de conectar (corrida ao fechar): tem dono, não vira exceção, e não mexe nos outros terminais', async () => {
  const w = world(), a = await w.open(), b = await w.open(); assert.ok(a.ok && b.ok, a.error ?? b.error);
  w.mgr.close(a.session.id);
  assert.doesNotThrow(() => w.ptys[0]._agent._outSocket.emit('error', Object.assign(new Error('connect ENOENT'), { code: 'ENOENT' })));
  await wait(T.PIPE_GRACE_MS + 60);
  assert.equal(w.mgr.get(b.session.id).status, 'running'); assert.deepEqual(w.killed, [w.ptys[0].pid], 'só o que foi fechado');
});

test('cano que quebra num terminal vivo: ele é encerrado (com a árvore) e o registro fica coerente', async () => {
  const w = world(), a = await w.open(); assert.doesNotThrow(() => w.ptys[0]._agent._inSocket.emit('error', new Error('EPIPE')));
  assert.equal(w.mgr.get(a.session.id).status, 'running', 'há uma espera curta para o fim normal chegar'); await wait(T.PIPE_GRACE_MS + 60);
  assert.equal(w.mgr.get(a.session.id).status, 'exited'); assert.deepEqual(w.killed, [w.ptys[0].pid]);
});

test('fim normal logo depois do erro: vale o código de saída do processo, sem matar ninguém', async () => {
  const w = world(), a = await w.open(); w.ptys[0]._agent._outSocket.emit('error', new Error('ECONNRESET')); w.ptys[0].exit({ exitCode: 0 });
  await wait(T.PIPE_GRACE_MS + 60); assert.equal(w.mgr.get(a.session.id).exitCode, 0); assert.deepEqual(w.killed, []);
});

test('o socket de saída fica com pelo menos um ouvinte nosso: somado ao do node-pty são dois, e ele não relança o erro', async () => {
  const w = world(); await w.open(); assert.ok(w.ptys[0]._socket.listenerCount('error') >= 1);
});
