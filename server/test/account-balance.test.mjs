// Dividir tarefas entre as contas de uma IA: a escolha (account-balance.js) e a ligação no terminals.create (só com o interruptor do workspace).
// PTY simulado, CLI falsa, ORCH_DATA_DIR temporário. Nenhum Claude real.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';

const tmp = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'orch-balance-')));
process.env.ORCH_DATA_DIR = path.join(tmp, 'store');
const { uid } = await import('../store.js');
const A = await import('../accounts.js');
const T = await import('../terminals.js');
const { pickBalanced, accountUsage } = await import('../account-balance.js');
after(() => { fs.rmSync(tmp, { recursive: true, force: true }); });

const wsDir = path.join(tmp, 'ws'); fs.mkdirSync(wsDir);
const NOW = Date.parse('2026-12-08T12:00:00Z'), FUT = '2026-12-08T18:00:00Z', PAST = '2026-12-08T10:00:00Z';
const lim = (accs) => ({ providers: [{ provider: 'claude', accounts: accs }] });

test('accountUsage: maior uso das janelas vigentes; janela que já reiniciou não vale; 99,5 % ou mais = no limite', () => {
  assert.deepEqual(accountUsage({ session: { usedPct: 30, resetsAt: FUT }, week: { usedPct: 70, resetsAt: FUT } }, NOW), { max: 70, atLimit: false });
  assert.deepEqual(accountUsage({ session: { usedPct: 100, resetsAt: PAST }, week: { usedPct: 10, resetsAt: FUT } }, NOW), { max: 10, atLimit: false });
  assert.equal(accountUsage({ session: { usedPct: 99.5, resetsAt: FUT } }, NOW).atLimit, true);
  assert.deepEqual(accountUsage(null, NOW), { max: null, atLimit: false });
  assert.deepEqual(accountUsage({ session: { usedPct: 'x', resetsAt: 7 } }, NOW), { max: null, atLimit: false });
});

test('pickBalanced: menos terminais ganha; empate vai para o menor uso; conta no limite fica de fora; todas no limite ou menos de 2 contas = null', () => {
  const c = [{ id: 'a' }, { id: 'b' }, { id: 'c' }], run = (...ids) => ids.map((accountId) => ({ accountId, status: 'running' }));
  assert.equal(pickBalanced({ provider: 'claude', candidates: c, running: run('a', 'a', 'b'), nowMs: NOW }), 'c', 'menos terminais');
  assert.equal(pickBalanced({ provider: 'claude', candidates: c, running: run('a', 'b', 'c'), limits: lim([{ id: 'a', session: { usedPct: 80, resetsAt: FUT } }, { id: 'b', session: { usedPct: 20, resetsAt: FUT } }, { id: 'c', session: { usedPct: 50, resetsAt: FUT } }]), nowMs: NOW }), 'b', 'empate: menor uso');
  assert.equal(pickBalanced({ provider: 'claude', candidates: c, running: [], limits: lim([{ id: 'a', session: { usedPct: 100, resetsAt: FUT } }]), nowMs: NOW }), 'b', 'a no limite não entra; sem leitura de b e c vale a ordem');
  assert.equal(pickBalanced({ provider: 'claude', candidates: c.slice(0, 2), limits: lim(c.slice(0, 2).map(({ id }) => ({ id, week: { usedPct: 100, resetsAt: FUT } }))), nowMs: NOW }), null, 'todas no limite');
  assert.equal(pickBalanced({ provider: 'claude', candidates: [{ id: 'a' }], nowMs: NOW }), null, 'uma conta só: não há o que dividir');
  assert.equal(pickBalanced({ provider: 'claude', candidates: c, running: [{ accountId: 'c', status: 'exited' }, { accountId: 'a', status: 'running' }, { accountId: 'b', status: 'running' }], nowMs: NOW }), 'c', 'terminal parado não conta');
  assert.equal(pickBalanced({ provider: 'claude', candidates: c, running: [], reserved: new Map([['a', 1], ['b', 1]]), nowMs: NOW }), 'c', 'os que estão abrindo agora contam');
  assert.equal(pickBalanced({}), null);
});

let n = 0;
function world(balance) {
  const k = ++n, dataDir = path.join(tmp, `data${k}`); fs.mkdirSync(dataDir, { recursive: true });
  const db = { settings: { activeWorkspaceId: 'ws' }, workspaces: [{ id: 'ws', name: 'ws', path: wsDir, ...(balance ? { balanceAccounts: balance } : {}) }] };
  let pid = 1_900_100_000, mgr = null, limits = null;
  const lib = { spawn() { const p = { pid: ++pid, onData() {}, onExit(cb) { p.exitCb = cb; }, write() {}, resize() {}, exit(code = 0) { p.exitCb({ exitCode: code }); } }; return p; } };
  const accounts = A.createAccounts({ db, dataDir, persist: () => {}, uid, unavailable: true, isInUse: (id) => mgr?.usesAccount(id) === true });
  mgr = T.createTerminalManager({ db, accounts, ptyLib: lib, inspectConfig: async () => [], persist: () => {}, resolveCommand: () => ({ file: '/fake/claude', args: [], viaShell: false }), killTree: () => {}, waitFor: () => true, trustFolders: () => {}, statusLine: { settingsFileFor: () => null }, limitsView: () => limits });
  const mk = (label) => { const r = accounts.create({ provider: 'claude', label }); assert.equal(r.ok, true); return r.account; };
  return { db, accounts, mgr, mk, setLimits: (v) => { limits = v; } };
}

test('divisão ligada: 6 terminais abertos de uma vez (sem conta pedida) se repartem 2-2-2 entre 3 contas', async () => {
  const w = world(['claude']), a = w.mk('A'), b = w.mk('B'), c = w.mk('C');
  const rs = await Promise.all(Array.from({ length: 6 }, () => w.mgr.create({ role: 'builder' })));
  for (const r of rs) assert.equal(r.ok, true, r.error);
  const count = Object.fromEntries([a, b, c].map((x) => [x.id, rs.filter((r) => r.session.accountId === x.id).length]));
  assert.deepEqual(Object.values(count), [2, 2, 2], JSON.stringify(count));
});

test('divisão ligada: conta pedida sempre vale; conta no limite não recebe terminal novo', async () => {
  const w = world(['claude']), a = w.mk('A'), b = w.mk('B');
  const first = await w.mgr.create({ role: 'builder', accountId: a.id }); assert.equal(first.session.accountId, a.id);
  const forced = await w.mgr.create({ role: 'builder', accountId: a.id }); assert.equal(forced.session.accountId, a.id, 'A já tem 1 terminal e B nenhum: sozinha, a divisão escolheria B; a pedida vale mesmo assim');
  w.setLimits(lim([{ id: b.id, session: { usedPct: 100, resetsAt: new Date(Date.now() + 3_600_000).toISOString() } }]));
  const next = await w.mgr.create({ role: 'builder' }); assert.equal(next.ok, true, next.error);
  assert.equal(next.session.accountId, a.id, 'B está no limite: vai para A, mesmo A tendo mais terminais');
});

test('divisão desligada (ou de outra IA): com 2 contas e sem conta pedida o servidor recusa como sempre (account_required)', async () => {
  for (const bal of [null, ['codex']]) {
    const w = world(bal); w.mk('A'); w.mk('B');
    const r = await w.mgr.create({ role: 'builder' });
    assert.equal(r.ok, false); assert.equal(r.code, 'account_required');
  }
});

test('divisão ligada com todas as contas no limite: não escolhe por conta própria (account_required)', async () => {
  const w = world(['claude']), a = w.mk('A'), b = w.mk('B'), fut = new Date(Date.now() + 3_600_000).toISOString();
  w.setLimits(lim([a, b].map((x) => ({ id: x.id, session: { usedPct: 100, resetsAt: fut } }))));
  const r = await w.mgr.create({ role: 'builder' }); assert.equal(r.ok, false); assert.equal(r.code, 'all_accounts_at_limit');
  const ok = await w.mgr.create({ role: 'builder', accountId: a.id }); assert.equal(ok.ok, true, 'conta pedida ainda abre');
});

test('reserva da divisão é liberada quando a criação falha: a falha não deixa a conta "carregada" para sempre', async () => {
  const w = world(['claude']), a = w.mk('A'), b = w.mk('B');
  const bad = await w.mgr.create({ role: 'builder', workspaceId: 'ws_inexistente' }); assert.equal(bad.ok, false);
  const rs = await Promise.all([1, 2].map(() => w.mgr.create({ role: 'builder' })));
  assert.deepEqual(rs.map((r) => r.session.accountId).sort(), [a.id, b.id].sort(), 'a falha não distorceu a contagem');
});

test('previewAccounts (cartão do Maestro): sem efeito colateral; divisão ligada mostra a conta provável e reparte os pedidos do mesmo cartão; desligada com várias contas = needs; uma conta = null', async () => {
  const on = world(['claude']), a = on.mk('A'), b = on.mk('B');
  assert.deepEqual(on.mgr.previewAccounts('ws', ['claude', 'claude', 'claude']).map((x) => x.account), ['A', 'B', 'A'], 'reparte entre os agentes do mesmo pedido');
  assert.deepEqual(on.mgr.previewAccounts('ws', ['claude']).map((x) => x.account), ['A'], 'prévia não reserva nada: repetir dá o mesmo');
  await on.mgr.create({ role: 'builder', accountId: a.id });
  assert.deepEqual(on.mgr.previewAccounts('ws', ['claude']).map((x) => x.account), ['B'], 'considera os terminais já rodando');
  const off = world(null); off.mk('A'); off.mk('B'); assert.deepEqual(off.mgr.previewAccounts('ws', ['claude']), [{ needs: true }]);
  const one = world(['claude']); one.mk('A'); assert.deepEqual(one.mgr.previewAccounts('ws', ['claude', 'codex']), [null, null]);
  assert.deepEqual(on.mgr.previewAccounts('ws', 'x'), []);
  void b;
});
