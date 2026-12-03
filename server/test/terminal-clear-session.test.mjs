// /clear num terminal do Claude Code: a CLI troca de session_id. O id novo chega pelo hook http do PRÓPRIO pane (token do terminal, chat-approvals.js) e o terminal
// passa a contar o consumo da conversa nova, a dar a ela um registro próprio (Sessões / restauração) e a nomeá-la pelo assunto novo. PTY e leitor de consumo SIMULADOS.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';

const tmp = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'orch-clear-')));
process.env.ORCH_DATA_DIR = path.join(tmp, 'data');
const T = await import('../terminals.js');
const { createApprovals } = await import('../chat-approvals.js');
after(() => { fs.rmSync(tmp, { recursive: true, force: true }); });

const wsDir = path.join(tmp, 'ws'); fs.mkdirSync(wsDir);
const uuid = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const NEW = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';

function fakePty() {
  const spawned = []; let pid = 1_950_000_000;
  return { spawned, lib: { spawn(file, args) { const p = { pid: ++pid, args, written: [], onData(cb) { p.dataCb = cb; }, onExit(cb) { p.exitCb = cb; }, write(d) { p.written.push(d); }, resize() {}, kill() {}, exit(c = 0) { p.exitCb({ exitCode: c }); } }; spawned.push(p); return p; } } };
}
/** Gerenciador + aprovações ligados como no index.js; o leitor de consumo devolve um consumo por session_id. */
function world({ db = null } = {}) {
  const f = fakePty(); let n = 0; const used = new Map([[uuid(1), { io: 5000, total: 5000 }]]), forgotten = [], ended = [];
  const theDb = db ?? { settings: { activeWorkspaceId: 'ws' }, workspaces: [{ id: 'ws', name: 'ws', path: wsDir }], worktrees: [] };
  let mgr = null;
  const approvals = createApprovals({ paneOf: (id) => mgr.chatPane(id), onEvent: (id, ev) => mgr.noteHook(id, ev), onSession: (id, sid, b) => mgr.adoptSession(id, sid, b) });
  const transcripts = new Set();
  mgr = T.createTerminalManager({
    db: theDb, ptyLib: f.lib, resolveCommand: () => ({ file: 'C:/fake/claude.exe', args: [], viaShell: false }), killTree: () => {}, waitFor: () => true,
    newSessionId: () => uuid(++n), mcp: null, track: () => ({ release() {} }), inspectConfig: async () => [],
    chat: { approvals, tokenEnv: 'FORGE_HOOK_TOKEN', pluginDir: () => path.join(tmp, 'chat-hooks') },
    usage: { read: (sid) => used.get(sid) ?? null, titles: () => null, has: (sid) => transcripts.has(sid), forget: (sid) => forgotten.push(sid) },
    onEnd: (rec) => ended.push(rec.id), persist: () => {},
  });
  return { f, db: theDb, mgr, approvals, used, forgotten, ended, transcripts };
}
/** Chamada do hook http como a CLI faz: token do pane no cabeçalho. */
function hook(w, terminalId, body) {
  const token = w.tokens.get(terminalId);
  const res = { code: 0, status(c) { this.code = c; return this; }, end() { return this; }, json() { return this; }, on() {} };
  w.approvals.handle({ headers: { authorization: `Bearer ${token}` }, body }, res); return res.code;
}
async function open(w) {
  const issue = w.approvals.issue; let token = null; w.approvals.issue = (id) => (token = issue(id));
  const r = await w.mgr.create({ role: 'assistant' }); assert.equal(r.ok, true, r.error);
  w.approvals.issue = issue; (w.tokens ??= new Map()).set(r.session.id, token); return r.session;
}

test('/clear: o contador do terminal zera e passa a contar a sessão nova; o registro novo é o que a restauração retoma', async () => {
  const w = world(); const s = await open(w), rec0 = w.db.terminalSessions[0];
  w.mgr.write(s.id, 'arrumar o contador de tokens\r');
  assert.equal(w.mgr.get(s.id).usage.io, 5000); assert.equal(w.mgr.get(s.id).title, 'Arrumar o contador de tokens');
  // a CLI encerra a conversa antiga e abre outra: o 1º aviso http com o id novo é o UserPromptSubmit
  hook(w, s.id, { session_id: uuid(1), hook_event_name: 'SessionEnd' });
  hook(w, s.id, { session_id: NEW, hook_event_name: 'UserPromptSubmit', prompt: 'criar a tela de contas do ferreiro' });
  const now = w.mgr.get(s.id);
  assert.equal(now.usage, null, 'conversa nova ainda sem consumo: o contador zera');
  w.used.set(NEW, { io: 12, total: 12 }); assert.equal(w.mgr.get(s.id).usage.io, 12, 'passa a contar a sessão nova');
  assert.ok(w.forgotten.includes(uuid(1)), 'o leitor solta o transcript antigo');
  assert.equal(now.title, 'Criar a tela de contas do ferreiro', 'o nome acompanha a conversa nova');
  // Sessões: a conversa antiga fica como registro terminado (retomável), a nova é o registro do pane
  assert.equal(w.db.terminalSessions.length, 2);
  const rec1 = w.db.terminalSessions[1];
  assert.equal(rec0.state, 'exited'); assert.equal(rec0.claudeSessionId, uuid(1)); assert.equal(rec0.title, 'Arrumar o contador de tokens'); assert.equal(rec0.clearedTo, rec1.id);
  assert.deepEqual([rec1.claudeSessionId, rec1.terminalId, rec1.state, rec1.title], [NEW, s.id, 'running', 'Criar a tela de contas do ferreiro']);
  assert.equal(now.recordId, rec1.id); assert.ok(w.ended.includes(rec0.id), 'a conversa antiga é capturada no histórico');
  // restauração: um gerenciador novo sobre o mesmo banco retoma a conversa NOVA
  const w2 = world({ db: w.db }); w2.transcripts.add(NEW);
  const r = await w2.mgr.resume({ recordId: rec1.id }); assert.equal(r.ok, true, r.error);
  const args = w2.f.spawned.at(-1).args; assert.equal(args[args.indexOf('--resume') + 1], NEW);
});

test('id novo só pelo hook do próprio pane; inválido, de outro registro ou com token errado não é adotado; o chat continua sem aceitar cartões', async () => {
  const w = world(); const a = await open(w), b = await open(w);
  const bSid = w.mgr.chatPane(b.id).claudeSessionId;
  hook(w, a.id, { session_id: bSid, hook_event_name: 'UserPromptSubmit' });
  assert.equal(w.mgr.chatPane(a.id).claudeSessionId, uuid(1), 'id de outra sessão conhecida nunca é adotado');
  hook(w, a.id, { session_id: 'nao-e-uuid', hook_event_name: 'UserPromptSubmit' });
  assert.equal(w.mgr.chatPane(a.id).claudeSessionId, uuid(1));
  const res = { code: 0, status(c) { this.code = c; return this; }, end() { return this; }, on() {} };
  w.approvals.handle({ headers: { authorization: `Bearer ${'0'.repeat(48)}` }, body: { session_id: NEW, hook_event_name: 'UserPromptSubmit' } }, res);
  assert.equal(res.code, 401); assert.equal(w.mgr.chatPane(a.id).claudeSessionId, uuid(1));
  hook(w, a.id, { session_id: NEW, hook_event_name: 'Stop' }); // evento de ajudante não conta, o principal sim
  assert.equal(w.mgr.chatPane(a.id).claudeSessionId, NEW);
  assert.equal(w.approvals.strayed(a.id), true, 'proteção do chat mantida: depois do /clear ele não digita nem mostra cartões');
});

test('nome dado à mão sobrevive ao /clear', async () => {
  const w = world(); const r = await w.mgr.create({ role: 'reviewer', title: 'Revisar PR 7' }); assert.equal(r.ok, true);
  const p = w.f.spawned.at(-1); void p;
  const sid = w.mgr.chatPane(r.session.id).claudeSessionId;
  w.mgr.adoptSession(r.session.id, NEW, { hook_event_name: 'UserPromptSubmit', prompt: 'outra coisa totalmente diferente' });
  assert.notEqual(sid, NEW); assert.equal(w.mgr.get(r.session.id).title, 'Revisar PR 7');
});
