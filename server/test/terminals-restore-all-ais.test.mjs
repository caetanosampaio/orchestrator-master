// Reinício do servidor: terminal de QUALQUER IA que estava aberto precisa poder voltar (retomado ou reaberto). O caso que motivou: o revisor do Copilot não voltou depois de atualizar o app.
// PTY SIMULADO, banco em memória. Também: retomada/reabertura recusada deixa rastro no registro de atividade (a restauração automática só mostra um aviso passageiro).
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';

const tmp = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'orch-restore-ais-')));
process.env.ORCH_DATA_DIR = path.join(tmp, 'data');
process.env.CODEX_HOME = path.join(tmp, 'codex-home');
const T = await import('../terminals.js');
const P = await import('../providers/index.js');
const store = await import('../store.js');
after(() => fs.rmSync(tmp, { recursive: true, force: true }));

function world() {
  const spawned = []; let pid = 1_960_000_000, n = 0;
  const lib = { spawn(file, args, opts) { const p = { pid: ++pid, file, args, opts, onData() {}, onExit(cb) { p.exitCb = cb; }, write() {}, resize() {}, exit(code = 0) { p.exitCb({ exitCode: code }); } }; spawned.push(p); return p; } };
  const wsDir = path.join(tmp, `ws${Math.random().toString(16).slice(2)}`); fs.mkdirSync(wsDir, { recursive: true });
  const db = { settings: { activeWorkspaceId: 'ws1' }, workspaces: [{ id: 'ws1', name: 'W', path: wsDir }], worktrees: [], topics: [] };
  const resolveCommands = Object.fromEntries(P.providerIds().map((id) => [id, () => ({ file: `/fake/${id}`, args: [], viaShell: false })]));
  const mk = () => T.createTerminalManager({ db, ptyLib: lib, resolveCommand: resolveCommands.claude, resolveCommands, killTree: () => {}, waitFor: () => true, newSessionId: () => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`,
    mcp: null, track: () => ({ release() {} }), inspectConfig: async () => [], sweepMs: 0, usage: { read: () => null, has: () => false, forget() {} }, transcriptExists: () => false, persist: () => {} });
  return { spawned, db, mk, mgr: mk() };
}

for (const id of P.providerIds()) {
  test(`reinício: terminal de ${id} que estava aberto volta (revisor, com acesso total gravado)`, async () => {
    const w = world();
    const a = await w.mgr.create({ role: 'reviewer', provider: id, title: `Revisor ${id}` });
    if (a.status !== 201) return; // provedor que não abre neste ambiente de teste (ex.: precisa de conta): outro teste cobre a criação
    w.db.terminalSessions.find((x) => x.id === a.session.recordId).fullAccess = true;
    w.mgr.killAllSync(); w.mgr = w.mk();
    const h = w.mgr.history().find((x) => x.id === a.session.recordId);
    assert.equal(h.state, 'interrupted'); assert.ok(h.resumable || h.reopenable, `${id}: nem retomável nem reabrível (${h.blockedReason})`);
    const r = await w.mgr.resume({ recordId: a.session.recordId, reopen: !h.resumable });
    assert.equal(r.status, 201, `${id}: ${r.error}`); assert.equal(r.session.provider, id); assert.equal(r.session.title, `Revisor ${id}`);
  });
}

test('retomada recusada deixa rastro no registro de atividade (motivo, IA e papel), sem perder o erro para o cliente', async () => {
  const handlers = {}; const app = { get: () => {}, delete: () => {}, put: () => {}, patch: () => {}, post: (p, ...fns) => { handlers[p] = fns.at(-1); } };
  const w = world(); const a = await w.mgr.create({ role: 'reviewer', provider: 'claude', title: 'Revisor' });
  T.setupTerminals(app, { manager: w.mgr });
  const res = { statusCode: 200, body: null, status(c) { this.statusCode = c; return this; }, json(b) { this.body = b; return this; } };
  store.load(); // o log de atividade vive no banco do servidor (diretório temporário)
  // sessão ainda ATIVA: a retomada é recusada (409)
  await handlers['/api/terminals/resume']({ body: { recordId: a.session.recordId }, headers: {}, query: {} }, res, (e) => { throw e; });
  for (let k = 0; k < 50 && res.body === null; k++) await new Promise((x) => setTimeout(x, 10)); // o asyncRoute não devolve a promessa: espera a resposta
  assert.equal(res.statusCode, 409);
  const log = store.get().activity.slice(0, 5).map((x) => x.message).join('\n'); // o mais novo primeiro
  assert.match(log, /Retomada recusada: Revisor \(claude, reviewer\)/); assert.match(log, /\[session_active\]/);
});
