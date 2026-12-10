// Terminal livre entrando no time do workspace: só o usuário põe (botão ou aprovação do pedido do Maestro). PTY e coordenação SIMULADOS, banco em memória.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';

const tmp = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'orch-join-')));
process.env.ORCH_DATA_DIR = path.join(tmp, 'data');
const T = await import('../terminals.js');
const M = await import('../maestro.js');
after(() => fs.rmSync(tmp, { recursive: true, force: true }));

function world({ persist = () => {} } = {}) {
  const written = [], timers = []; let pid = 1_950_000_000, n = 0, m = null, mgr = null;
  const lib = { spawn() { const p = { pid: ++pid, onData() {}, onExit(cb) { p.exitCb = cb; }, write(d) { written.push(d); }, resize() {} }; return p; } };
  const wsDir = path.join(tmp, `ws${Math.random().toString(16).slice(2)}`); fs.mkdirSync(wsDir, { recursive: true });
  const db = { settings: { activeWorkspaceId: 'ws1' }, workspaces: [{ id: 'ws1', name: 'W', path: wsDir }], worktrees: [], topics: [] };
  const mk = () => {
    m = M.createMaestro({ getTerminals: () => mgr, mcpDir: path.join(tmp, `mcp${++n}`), url: 'http://127.0.0.1:4999/mcp', setTimer: (fn) => { timers.push(fn); return { unref() {} }; }, watchTimer: () => ({ unref() {} }) });
    const mcp = Object.assign(Object.create(null), m, { connected: () => true });
    mgr = T.createTerminalManager({ db, ptyLib: lib, mcp, resolveCommand: () => ({ file: '/fake/claude', args: [], viaShell: false }), killTree: () => {}, waitFor: () => true,
      newSessionId: () => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`, track: () => ({ release() {} }), inspectConfig: async () => [], sweepMs: 0,
      usage: { read: () => null, has: () => false, forget() {} }, transcriptExists: () => true, persist });
    return mgr;
  };
  mk();
  const call = (caller, name, args = {}) => m.rpc(caller, { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }).result;
  const open = async (role) => (await mgr.create({ role })).session.id;
  return { db, written, mk, open, call, get mgr() { return mgr; }, get m() { return m; } };
}
const lead = (id) => ({ terminalId: id, role: 'maestro' });

test('botão: entra com uma função, recebe tarefa, sai; sem Maestro no workspace não entra', async () => {
  const w = world(); const free = await w.open('assistant');
  assert.equal(w.mgr.setTeamRole(free, 'builder').status, 409);
  const ma = await w.open('maestro');
  assert.equal(w.mgr.setTeamRole(free, 'maestro').status, 400);
  assert.equal(w.mgr.setTeamRole(ma, 'builder').status, 409);
  assert.equal(w.mgr.setTeamRole(free, null).status, 409);
  const r = w.mgr.setTeamRole(free, 'reviewer'); assert.equal(r.status, 200, r.error); assert.deepEqual([r.session.role, r.session.joined], ['reviewer', true]);
  assert.equal(w.db.terminalSessions.find((x) => x.terminalId === free).role, 'assistant', 'o registro continua de terminal livre');
  assert.equal(w.mgr.setTeamRole(free, null).session.role, 'assistant');
  assert.equal(w.db.terminalSessions.find((x) => x.terminalId === free).teamRole, undefined);
});

test('pedido do Maestro: nada muda antes de o usuário permitir, nem no autônomo; permitir coloca no time e entrega', async () => {
  const w = world(); const ma = await w.open('maestro'), free = await w.open('assistant');
  assert.equal(JSON.parse(w.call(lead(ma), 'list_panes').content[0].text).find((p) => p.pane_id === free).can_join, true);
  w.m.setAutonomous(true);
  const r = w.call(lead(ma), 'send_task', { pane_id: free, task: 'revise a feature', team_role: 'reviewer' }); assert.notEqual(r.isError, true, r.content[0].text);
  assert.equal(w.mgr.get(free).role, 'assistant'); assert.equal(w.written.length, 0);
  const task = w.m.snapshot().tasks[0]; assert.deepEqual([task.status, task.join], ['pending', 'reviewer']);
  assert.equal(w.m.decide(task.id, true).ok, true);
  assert.equal(w.mgr.get(free).role, 'reviewer'); assert.ok(w.written.join('').includes('revise a feature'));
  assert.notEqual(w.call({ terminalId: free, role: 'reviewer' }, 'report_done', { task_id: task.id, summary: 'ok' }).isError, true);
});

test('recusar não coloca no time; um terminal livre que coordena só PEDE (nada muda sem aprovação)', async () => {
  const w = world(); const ma = await w.open('maestro'), a = await w.open('assistant'), b = await w.open('assistant');
  // regra de 2026-12-10: quem coordena (inclusive um terminal livre) pode pedir; sem prova de que o usuário pediu, o pedido fica PENDENTE e o alvo segue livre
  assert.notEqual(w.call({ terminalId: a, role: 'assistant' }, 'send_task', { pane_id: b, task: 'x' }).isError, true);
  assert.equal(w.mgr.get(b).role, 'assistant', 'nada muda sem aprovação'); assert.equal(w.m.snapshot().tasks[0].status, 'pending'); assert.equal(w.written.length, 0, 'nada digitado no alvo');
  w.call(lead(ma), 'send_task', { pane_id: b, task: 'x' });
  w.m.decide(w.m.snapshot().tasks[0].id, false);
  assert.equal(w.mgr.get(b).role, 'assistant');
});

test('falha ao gravar desfaz; retomar depois de reiniciar volta ao time', async () => {
  let broken = false;
  const w = world({ persist: () => { if (broken) throw new Error('disco cheio'); } });
  await w.open('maestro'); const free = await w.open('assistant');
  broken = true; assert.equal(w.mgr.setTeamRole(free, 'builder').status, 503); assert.equal(w.mgr.get(free).role, 'assistant'); broken = false;
  w.mgr.setTeamRole(free, 'builder');
  const recId = w.mgr.get(free).recordId;
  w.mgr.killAllSync(); w.mk();
  const r = await w.mgr.resume({ recordId: recId }); assert.equal(r.status, 201, r.error);
  assert.deepEqual([r.session.role, r.session.joined], ['builder', true]);
});

test('sair do time cancela o que estava aberto; nada mais cai no terminal livre; membro não vai para o chat', async () => {
  const w = world(); const ma = await w.open('maestro'), free = await w.open('assistant');
  w.mgr.setTeamRole(free, 'builder');
  w.call(lead(ma), 'send_task', { pane_id: free, task: 'tarefa antiga' });
  assert.equal(w.mgr.setView(free, 'chat').ok, false);
  w.mgr.setTeamRole(free, null);
  const task = w.m.snapshot().tasks[0]; assert.equal(task.status, 'failed');
  assert.equal(w.m.decide(task.id, true).ok, false); assert.ok(!w.written.join('').includes('tarefa antiga'));
});
