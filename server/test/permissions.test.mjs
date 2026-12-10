// Permissões da IA por terminal e por workspace (permissions.js, terminals.js, workspaces.js): lista fechada, flags fixas, acesso total só com confirmação e só pelo app. PTY e CLIs falsos.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import express from 'express';

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'orch-perm-'));
process.env.ORCH_DATA_DIR = path.join(root, 'data'); fs.mkdirSync(process.env.ORCH_DATA_DIR);
const P = await import('../permissions.js');
const T = await import('../terminals.js');
const W = await import('../workspaces.js');
const store = await import('../store.js');
const { getProvider, providerIds, isProvider } = await import('../providers/index.js');
const db = store.load();
test.after(() => fs.rmSync(root, { recursive: true, force: true, maxRetries: 5 }));
let n = 0;

function world({ ws = {}, allowBypass = true, autoFullAccess = null, persist = () => {} } = {}) {
  const dir = path.join(root, `w${++n}`); fs.mkdirSync(dir); const ptys = [];
  const lib = { spawn(file, args) { const p = { pid: 1_950_000_000 + n * 100 + ptys.length, args, onData() {}, onExit(cb) { p.exit = cb; }, write() {}, resize() {} }; ptys.push(p); return p; } };
  const d = { workspaces: [{ id: 'ws_aaaaaaaa', name: 'p', path: dir, hasGit: false, ...ws }], settings: {}, terminalSessions: [], worktrees: [] }, cmd = () => ({ file: 'x', args: [], viaShell: false });
  const mgr = T.createTerminalManager({ db: d, ptyLib: lib, persist, inspectConfig: async () => [], resolveCommand: cmd, resolveCommands: Object.fromEntries(providerIds().map((id) => [id, cmd])), killTree: () => {}, waitFor: () => true, autoFullAccess, allowBypass: () => allowBypass, transcriptExists: () => true, usage: { read: () => null } });
  return { mgr, d, ptys, open: (o = {}) => mgr.create({ workspaceId: 'ws_aaaaaaaa', role: 'builder', ...o }), args: () => ptys.at(-1).args.join(' ') };
}

test('modos por IA: só o que a CLI oferece de fato; `default` vale para todas e nunca acrescenta flag', async () => {
  assert.deepEqual(P.modesOf(getProvider('claude')), ['default', 'ask', 'edits', 'auto', 'plan', 'bypass']); assert.deepEqual(P.modesOf(getProvider('codex')), ['default', 'auto', 'plan', 'bypass']); assert.deepEqual(P.modesOf(getProvider('opencode')), ['default', 'bypass']); assert.deepEqual(P.modesOf(null), ['default']);
  for (const id of providerIds()) { const prov = getProvider(id), modes = P.modesOf(prov); assert.equal(modes[0], 'default', id); for (const m of modes) assert.ok(P.isPermission(m)); const a = world(), r1 = await a.open({ provider: id }), b = world(), r2 = await b.open({ provider: id, permission: 'default' }); if (!r1.ok) continue; const norm = (s) => s.replace(/[0-9a-f]{8}-[0-9a-f-]{27}/g, 'SID').replace(/w\d+/g, 'w').replace(/Construtor \d+/g, 'C'); assert.ok(r2.ok); assert.equal(norm(a.args()), norm(b.args()), id); assert.ok(!/bypass|yolo|skip-permissions|trust-all|always-approve|allow-all|--force/.test(a.args().replace(/developer_instructions=.*?(?= -c |$)/, '')), `${id}: o padrão nunca é acesso total`); }
});

test('Claude Code: cada modo vira a flag certa, uma só; acesso total só com confirmação', async () => {
  for (const [m, flag] of [['ask', '--permission-mode manual'], ['edits', '--permission-mode acceptEdits'], ['auto', '--permission-mode auto'], ['plan', '--permission-mode plan']]) { const w = world(), r = await w.open({ permission: m }); assert.ok(r.ok); assert.ok(w.args().includes(flag), w.args()); assert.ok(!w.args().includes('dangerously')); assert.equal(r.session.permission, m); assert.equal(r.session.fullAccess, false); assert.equal(w.d.terminalSessions[0].permission, m); assert.equal(w.d.terminalSessions[0].fullAccess, undefined); }
  const w = world(); for (const ack of [undefined, false, 'true', 1]) { const r = await w.open({ permission: 'bypass', acknowledgeBypass: ack }); assert.equal(r.code, 'bypass_ack', String(ack)); } assert.equal(w.ptys.length, 0, 'nada abriu');
  const r = await w.open({ permission: 'bypass', acknowledgeBypass: true }); assert.ok(r.ok); assert.ok(w.args().includes('--dangerously-skip-permissions') && !w.args().includes('--permission-mode')); assert.equal(r.session.permission, 'bypass'); assert.equal(r.session.fullAccess, true); assert.equal(w.d.terminalSessions[0].fullAccess, true);
});

test('outras IAs: Codex automático e só leitura, Gemini, Cursor, Kimi; modo que a IA não tem é recusado sem abrir nada', async () => {
  const run = async (provider, permission, ack) => { const w = world(), r = await w.open({ provider, permission, acknowledgeBypass: ack }); return r.ok ? w.args() : r.code; };
  assert.match(await run('codex', 'auto'), /--approve-for-me/); assert.doesNotMatch(await run('codex', 'auto'), / -a on-request/); assert.match(await run('codex', 'plan'), /-s read-only -a on-request/); assert.match(await run('codex', 'bypass', true), /--dangerously-bypass-approvals-and-sandbox/);
  assert.match(await run('gemini', 'edits'), /--approval-mode auto_edit/); assert.match(await run('gemini', 'plan'), /--approval-mode plan/); assert.match(await run('cursor', 'plan'), /--mode ask/); assert.match(await run('kimi', 'plan'), /--plan/); assert.match(await run('kiro', 'bypass', true), /--trust-all-tools/);
  for (const [p, m] of [['codex', 'edits'], ['opencode', 'plan'], ['kiro', 'plan'], ['grok', 'auto']]) assert.equal(await run(p, m, true), 'permission_unsupported', `${p} ${m}`);
  for (const bad of ['yolo', '', 7, {}, ['auto'], '__proto__', 'manual; rm']) { const w = world(), r = await w.open({ permission: bad }); assert.equal(r.code, 'permission_invalid', JSON.stringify(bad)); assert.equal(w.ptys.length, 0); }
});

test('padrão do workspace: vale para os terminais novos; o pedido explícito vence; o que a IA não tem cai no padrão dela, com aviso', async () => {
  const w = world({ ws: { permission: 'edits' } }); await w.open(); assert.ok(w.args().includes('--permission-mode acceptEdits')); await w.open({ permission: 'ask' }); assert.ok(w.args().includes('--permission-mode manual')); await w.open({ permission: 'default' }); assert.ok(!w.args().includes('--permission-mode'));
  const r = await w.open({ provider: 'codex' }); assert.ok(r.ok); assert.match(r.warning, /não oferece/); assert.equal(r.session.permission, 'default');
  for (const bad of ['lixo', 7, null, {}]) { const x = world({ ws: { permission: bad } }), y = await x.open(); assert.equal(y.session.permission, 'default'); }
  const b = world({ ws: { permission: 'bypass' } }), y = await b.open(); assert.equal(y.session.fullAccess, true, 'o usuário já confirmou ao ligar no workspace');
});

test('sem token de sessão (servidor num navegador): acesso total não liga por pedido nem por padrão', async () => {
  const w = world({ allowBypass: false }); assert.equal((await w.open({ permission: 'bypass', acknowledgeBypass: true })).code, 'bypass_unavailable'); assert.equal(w.ptys.length, 0);
  const x = world({ allowBypass: false, ws: { permission: 'bypass' } }), r = await x.open(); assert.ok(r.ok); assert.equal(r.session.fullAccess, false); assert.match(r.warning, /aplicativo/); assert.ok(!x.args().includes('dangerously'));
  assert.equal(P.resolvePermission({ asked: 'bypass', ack: true, ws: {}, prov: getProvider('claude') }).code, 'bypass_unavailable', 'sem dizer nada, o padrão é recusar');
});

test('planejador nunca recebe o modo do workspace; Maestro autônomo continua dando acesso total a todos', async () => {
  const w = world({ ws: { permission: 'bypass' } }), r = await w.open({ role: 'planner' }); assert.ok(r.ok, r.error); assert.equal(r.session.fullAccess, false); assert.ok(!w.args().includes('dangerously')); const e = await w.open({ role: 'planner', permission: 'bypass', acknowledgeBypass: true }); assert.equal(e.session.fullAccess, false);
  const a = world({ autoFullAccess: () => true }), s = await a.open({ permission: 'ask' }); assert.equal(s.session.fullAccess, true); assert.equal(s.session.permission, 'bypass', 'a tela mostra o que vale de verdade'); assert.equal(a.d.terminalSessions[0].permission, 'ask');
});

test('missão nunca herda a permissão do workspace: o pedido dela é sempre `default`, também no modo pasta (sem worktree da missão)', async () => {
  const line = fs.readFileSync(new URL('../flows.js', import.meta.url), 'utf8').split('const createArgs = ')[1].slice(0, 300); assert.ok(line.includes("permission: 'default', fullAccess: flow.fullAccess === true"), line);
  for (const p of ['bypass', 'plan', 'auto', 'edits']) { const w = world({ ws: { permission: p } }), r = await w.open({ permission: 'default', fullAccess: false }); assert.ok(r.ok); assert.equal(r.session.permission, 'default', p); assert.equal(r.session.fullAccess, false, p); assert.ok(!/dangerously|--permission-mode/.test(w.args()), p); }
  assert.equal(P.resolvePermission({ ws: { permission: 'bypass' }, prov: getProvider('claude'), allowBypass: () => true }).source, 'padrão do workspace'); assert.match(P.resolvePermission({ asked: 'bypass', ack: true, ws: {}, prov: getProvider('claude'), allowBypass: () => true }).source, /neste terminal/);
});

test('retomar: a CLI restaura o modo sozinha (nenhuma flag a mais); acesso total escolhido pelo usuário volta, o do autônomo não', async () => {
  const w = world(); await w.open({ permission: 'edits' }); w.ptys[0].exit({ exitCode: 0 }); const r = await w.mgr.resume({ recordId: w.d.terminalSessions[0].id }); assert.ok(r.ok, r.error); assert.ok(!w.args().includes('--permission-mode')); assert.equal(r.session.permission, 'edits');
  const b = world(); await b.open({ permission: 'bypass', acknowledgeBypass: true }); b.ptys[0].exit({ exitCode: 0 }); const rb = await b.mgr.resume({ recordId: b.d.terminalSessions[0].id }); assert.ok(b.args().includes('--dangerously-skip-permissions')); assert.equal(rb.session.permission, 'bypass');
  const x = world(); await x.open(); x.ptys[0].exit({ exitCode: 0 }); x.d.terminalSessions[0].permission = 'bypass'; const rx = await x.mgr.resume({ recordId: x.d.terminalSessions[0].id }); assert.equal(rx.session.fullAccess, false, 'só o campo fullAccess gravado pelo servidor liga, não o rótulo');
});

async function api(opts = {}) {
  const ws = { id: `ws_${String(++n).padStart(8, '0')}`, name: 'p', path: root, hasGit: false, createdAt: 'x' }; db.workspaces.push(ws); let allow = true;
  const app = express(); app.use(express.json()); W.setupWorkspaceSettings(app, { db, isProvider, allowBypass: () => allow, ...opts }); const srv = await new Promise((r) => { const s = app.listen(0, '127.0.0.1', () => r(s)); });
  const post = async (body, id = ws.id) => { const r = await fetch(`http://127.0.0.1:${srv.address().port}/api/workspaces/${id}/settings`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }); return { status: r.status, body: await r.json() }; };
  return { ws, post, set allow(v) { allow = v; }, close: () => new Promise((r) => { srv.closeAllConnections(); srv.close(r); }) };
}

test('ajustes do workspace: parcial, estrito, volta ao padrão com null, e o disco acompanha', async () => {
  const a = await api(); try {
    let r = await a.post({ view: 'chat', permission: 'auto', provider: 'codex' }); assert.equal(r.status, 200); assert.deepEqual([r.body.view, r.body.permission, r.body.provider], ['chat', 'auto', 'codex']); r = await a.post({ view: 'terminal' }); assert.deepEqual([r.body.view, r.body.permission, r.body.provider], ['terminal', 'auto', 'codex'], 'o que não veio não muda');
    r = await a.post({ permission: 'default', provider: null, view: null }); for (const k of ['view', 'permission', 'provider']) assert.equal(Object.hasOwn(r.body, k), false, k); assert.equal(JSON.parse(fs.readFileSync(path.join(process.env.ORCH_DATA_DIR, 'db.json'), 'utf8')).workspaces.find((w) => w.id === a.ws.id).permission, undefined);
    for (const bad of [{ view: 'janela' }, { view: 1 }, { permission: 'yolo' }, { permission: {} }, { provider: 'inexistente' }, { provider: 7 }, { path: 'C:/outro' }, { name: 'x' }, [], { view: 'chat', extra: 1 }]) assert.equal((await a.post(bad)).status, 400, JSON.stringify(bad)); assert.equal((await a.post({ view: 'chat' }, 'ws_nada')).status, 404); assert.equal(Object.hasOwn(a.ws, 'view'), false, 'recusado não muda nada');
  } finally { await a.close(); }
});

test('acesso total no workspace: confirmação, só no app, e fica na trilha ao ligar e ao desligar', async () => {
  const a = await api(); try {
    assert.equal((await a.post({ permission: 'bypass' })).body.code, 'bypass_ack'); a.allow = false; assert.equal((await a.post({ permission: 'bypass', acknowledgeBypass: true })).body.code, 'bypass_unavailable'); assert.equal(a.ws.permission, undefined); a.allow = true;
    assert.equal((await a.post({ permission: 'bypass', acknowledgeBypass: true })).body.permission, 'bypass'); assert.match(db.activity[0].message, /Acesso total LIGADO/); assert.equal((await a.post({ permission: 'bypass', view: 'chat' })).status, 200, 'já ligado: mudar outra coisa não pede de novo'); a.allow = false; assert.equal((await a.post({ permission: 'ask' })).status, 200, 'desligar sempre pode'); assert.match(db.activity[0].message, /Acesso total desligado/);
  } finally { await a.close(); }
});

test('falha ao gravar desfaz os ajustes e responde 500', async () => {
  const a = await api(); try { await a.post({ permission: 'edits' }); const before = JSON.stringify(a.ws), tmp = path.join(process.env.ORCH_DATA_DIR, 'db.json.tmp'); fs.mkdirSync(tmp); try { const r = await a.post({ permission: 'auto', view: 'chat' }); assert.equal(r.status, 500); assert.equal(JSON.stringify(a.ws), before); } finally { fs.rmSync(tmp, { recursive: true, force: true }); } } finally { await a.close(); }
});

test('ajustes do workspace: balanceAccounts (dividir entre contas) é lista de IAs conhecidas, sem repetição; null ou vazia desliga; inválida não muda nada', async () => {
  const a = await api(); try {
    let r = await a.post({ balanceAccounts: ['claude', 'codex', 'claude'] }); assert.equal(r.status, 200); assert.deepEqual(r.body.balanceAccounts, ['claude', 'codex']);
    for (const bad of ['claude', [7], ['inexistente'], [{}], Array(17).fill('claude'), {}]) { r = await a.post({ balanceAccounts: bad }); assert.equal(r.status, 400, JSON.stringify(bad)); assert.deepEqual(a.ws.balanceAccounts, ['claude', 'codex'], 'recusada: nada muda'); }
    r = await a.post({ view: 'chat' }); assert.deepEqual(r.body.balanceAccounts, ['claude', 'codex'], 'outro ajuste não mexe nela');
    r = await a.post({ balanceAccounts: [] }); assert.equal(Object.hasOwn(r.body, 'balanceAccounts'), false);
    await a.post({ balanceAccounts: ['claude'] }); r = await a.post({ balanceAccounts: null }); assert.equal(Object.hasOwn(r.body, 'balanceAccounts'), false);
  } finally { await a.close(); }
});
