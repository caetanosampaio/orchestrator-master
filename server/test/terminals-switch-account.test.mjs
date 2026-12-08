// Troca de conta no meio da conversa (terminals.switchAccount + account-transplant.js): mesma sessão (--resume) na conta nova, transcrição levada para a pasta dela.
// PTY simulado, CLI falsa, ORCH_DATA_DIR temporário. Nenhum Claude real e nenhuma pasta de conta real.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';

const tmp = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'orch-switchacc-')));
process.env.ORCH_DATA_DIR = path.join(tmp, 'store');
const { uid } = await import('../store.js');
const A = await import('../accounts.js');
const T = await import('../terminals.js');
const { transplantTranscript } = await import('../account-transplant.js');
after(() => { fs.rmSync(tmp, { recursive: true, force: true }); });

const wsDir = path.join(tmp, 'ws'); fs.mkdirSync(wsDir);
const UUID = (i) => `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`;
let n = 0;
function world() {
  const k = ++n, dataDir = path.join(tmp, `data${k}`); fs.mkdirSync(dataDir, { recursive: true });
  const db = { settings: { activeWorkspaceId: 'ws' }, workspaces: [{ id: 'ws', name: 'ws', path: wsDir }] };
  const spawned = []; let pid = 1_900_000_000, seq = 0, mgr = null;
  const lib = { spawn(file, args, opts) { const p = { pid: ++pid, file, args, opts, onData() {}, onExit(cb) { p.exitCb = cb; }, write() {}, resize() {}, exit(code = 0) { p.exitCb({ exitCode: code }); } }; spawned.push(p); return p; } };
  const accounts = A.createAccounts({ db, dataDir, persist: () => {}, uid, unavailable: true, isInUse: (id) => mgr?.usesAccount(id) === true });
  mgr = T.createTerminalManager({ db, accounts, ptyLib: lib, inspectConfig: async () => [], persist: () => {}, resolveCommand: () => ({ file: '/fake/claude', args: [], viaShell: false }), resolveCommands: { codex: () => ({ file: '/fake/codex', args: [], viaShell: false }) },
    killTree: () => {}, waitFor: () => true, newSessionId: () => UUID(++seq), transcriptExists: (sid, dir) => !!dir && fs.existsSync(path.join(dir, 'projects', 'proj', `${sid}.jsonl`)), trustFolders: () => {}, statusLine: { settingsFileFor: () => null } });
  const mk = (label) => { const r = accounts.create({ provider: 'claude', label }); assert.equal(r.ok, true); return r.account; };
  return { db, accounts, mgr, spawned, mk, dir: (id) => accounts.configDirOf(id) };
}
const putTranscript = (dir, sid, text = '{"type":"user"}\n') => { const d = path.join(dir, 'projects', 'proj'); fs.mkdirSync(d, { recursive: true }); fs.writeFileSync(path.join(d, `${sid}.jsonl`), text); };

test('troca a conta mantendo a sessão: --resume do mesmo id, CLAUDE_CONFIG_DIR da conta nova, transcrição copiada, um único terminal rodando', async () => {
  const w = world(), a = w.mk('Conta A'), b = w.mk('Conta B');
  const c = await w.mgr.create({ role: 'builder', accountId: a.id }); assert.equal(c.ok, true, c.error);
  const sid = UUID(1); putTranscript(w.dir(a.id), sid, 'conversa\n');
  const r = await w.mgr.switchAccount(c.session.id, { accountId: b.id });
  assert.equal(r.ok, true, r.error);
  const last = w.spawned.at(-1);
  assert.equal(last.args[last.args.indexOf('--resume') + 1], sid, 'mesma sessão');
  assert.equal(last.opts.env.CLAUDE_CONFIG_DIR, w.dir(b.id), 'ambiente da conta nova');
  assert.equal(fs.readFileSync(path.join(w.dir(b.id), 'projects', 'proj', `${sid}.jsonl`), 'utf8'), 'conversa\n');
  assert.equal(w.mgr.list().filter((s) => s.status === 'running').length, 1, 'sem terminal extra');
  assert.equal(r.session.accountId, b.id);
  assert.ok(fs.existsSync(path.join(w.dir(a.id), 'projects', 'proj', `${sid}.jsonl`)), 'a origem não é apagada');
});

test('recusas sem parar o agente: mesma conta, conta inexistente, sem accountId, provider sem troca', async () => {
  const w = world(), a = w.mk('A'), b = w.mk('B');
  const c = await w.mgr.create({ role: 'builder', accountId: a.id }); putTranscript(w.dir(a.id), UUID(1));
  const spawns = w.spawned.length;
  for (const [body, st, code] of [[{ accountId: a.id }, 400, 'same_account'], [{ accountId: 'acc_deadbeef' }, 404, 'account_not_found'], [{}, 400, 'invalid_choice'], [{ accountId: 7 }, 400, 'invalid_choice']]) {
    const r = await w.mgr.switchAccount(c.session.id, body);
    assert.deepEqual([r.ok, r.status, r.code], [false, st, code], JSON.stringify(body));
  }
  assert.equal((await w.mgr.switchAccount('term_00000000', { accountId: b.id })).status, 404);
  assert.equal(w.spawned.length, spawns, 'nenhum processo novo');
  assert.equal(w.mgr.get(c.session.id).status, 'running');
});

test('sem transcrição na origem: a conversa ainda não começou (nada é parado)', async () => {
  const w = world(), a = w.mk('A'), b = w.mk('B');
  const c = await w.mgr.create({ role: 'builder', accountId: a.id });
  const r = await w.mgr.switchAccount(c.session.id, { accountId: b.id });
  assert.equal(r.code, 'transcript_missing'); assert.equal(w.mgr.get(c.session.id).status, 'running');
});

test('rollback: a retomada na conta nova falha -> volta na conta anterior e a cópia da transcrição é apagada', async () => {
  const w = world(), a = w.mk('A'), b = w.mk('B');
  const c = await w.mgr.create({ role: 'builder', accountId: a.id }); const sid = UUID(1); putTranscript(w.dir(a.id), sid);
  let n = 0; const orig = w.mgr.create; void orig;
  // a conta nova some do disco logo depois da cópia: a retomada nela falha (transcrição ausente no destino) e o agente volta na A
  const realCopy = fs.promises.copyFile; fs.promises.copyFile = async (...args) => { await realCopy(...args); fs.rmSync(path.join(w.dir(b.id), 'projects'), { recursive: true, force: true }); n++; };
  let r; try { r = await w.mgr.switchAccount(c.session.id, { accountId: b.id }); } finally { fs.promises.copyFile = realCopy; }
  assert.equal(n, 1); assert.equal(r.ok, false); assert.equal(r.code, 'switch_failed'); assert.ok(r.session, 'o agente voltou');
  assert.equal(r.session.accountId, a.id, 'na conta anterior');
  assert.equal(w.spawned.at(-1).opts.env.CLAUDE_CONFIG_DIR, w.dir(a.id));
  assert.equal(w.mgr.list().filter((s) => s.status === 'running').length, 1);
});

test('transplantTranscript: UUID inválido, mesma pasta, origem sem transcrição, destino com link simbólico, teto de tamanho', async () => {
  const from = path.join(tmp, 'tf'), to = path.join(tmp, 'tt'); fs.mkdirSync(from); fs.mkdirSync(to);
  const sid = UUID(9); putTranscript(from, sid, 'x');
  assert.equal((await transplantTranscript({ sessionId: '../x', from, to })).code, 'invalid_session');
  assert.equal((await transplantTranscript({ sessionId: sid, from, to: from })).code, 'same_dir');
  assert.equal((await transplantTranscript({ sessionId: UUID(8), from, to })).code, 'transcript_missing');
  const ok = await transplantTranscript({ sessionId: sid, from, to }); assert.equal(ok.ok, true);
  assert.equal(fs.readdirSync(path.join(to, 'projects', 'proj')).filter((f) => f.endsWith('.tmp')).length, 0, 'sem resíduo');
  // sobrescreve o destino antigo (a origem vence)
  fs.writeFileSync(path.join(from, 'projects', 'proj', `${sid}.jsonl`), 'novo'); assert.equal((await transplantTranscript({ sessionId: sid, from, to })).ok, true);
  assert.equal(fs.readFileSync(path.join(to, 'projects', 'proj', `${sid}.jsonl`), 'utf8'), 'novo');
  // link simbólico no caminho do destino: recusa (pode falhar sem privilégio no Windows: então só se confere o que foi criado)
  const to2 = path.join(tmp, 'tt2'), outside = path.join(tmp, 'outside'); fs.mkdirSync(to2); fs.mkdirSync(outside);
  let linked = false; try { fs.symlinkSync(outside, path.join(to2, 'projects'), 'junction'); linked = true; } catch { /* sem permissão */ }
  if (linked) { const r = await transplantTranscript({ sessionId: sid, from, to: to2 }); assert.equal(r.ok, false); assert.equal(fs.readdirSync(outside).length, 0, 'nada escrito através do link'); }
});
