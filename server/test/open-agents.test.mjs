// open_agents: a conversa pede terminais, o usuário aprova e o servidor abre. Agente padrão (instalador, preferências, workspace) e modo padrão. Tudo com terminais falsos e relógio de mentira.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import express from 'express';

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'orch-open-'));
process.env.ORCH_DATA_DIR = path.join(root, 'app', 'data'); fs.mkdirSync(process.env.ORCH_DATA_DIR, { recursive: true });
const M = await import('../maestro.js');
const O = await import('../open-agents.js');
const T = await import('../terminals.js');
const U = await import('../ui-settings.js');
const I = await import('../install-prefs.js');
const { getProvider, providerIds, providerOptions } = await import('../providers/index.js');
test.after(() => fs.rmSync(root, { recursive: true, force: true, maxRetries: 5 }));
let n = 0;
const ID = (c) => `term_${c.repeat(8)}`;

function world({ autonomous = false, room = 10, // room pode ser função(totalDePanes)
   openFail = null, accountsFor = null, watch = false, now = null, options = (id) => providerOptions()[id] ?? null } = {}) {
  const panes = new Map(), writes = [], timers = [], calls = [], screens = new Map();
  const pane = (id, o = {}) => { const p = { id, role: 'builder', provider: 'claude', status: 'running', title: id, workspaceId: 'ws_1', agent: { state: 'idle', at: '2020-01-01T00:00:00.000Z' }, lastOutputAt: '2020-01-01T00:00:00.000Z', startedAt: '2020-01-01T00:00:00.000Z', ...o }; panes.set(id, p); return p; };
  pane(ID('a'), { role: 'assistant', title: 'Conversa' });
  const terminals = { get: (id) => panes.get(id) ?? null, /* o peek real não traz workspaceId: o maestro o lê pelo get */ list: () => [...panes.values()], write: (id, d) => { writes.push([id, d]); return { ok: true }; }, readOutput: (id) => screens.get(id) ?? 'saída', peek: (id) => { const p = panes.get(id); if (!p) return null; const { workspaceId, ...rest } = p; return rest; } };
  const m = M.createMaestro({ getTerminals: () => terminals, url: 'http://127.0.0.1:1/mcp', autonomous, ...(now ? { now } : {}), setTimer: (fn) => { timers.push(fn); return { unref() {} }; }, watchTimer: (fn) => { if (watch) timers.push(fn); return { unref() {} }; } });
  const provs = [{ id: 'claude', label: 'Claude Code', available: true, coordinates: true }, { id: 'codex', label: 'Codex CLI', available: true, coordinates: true }, { id: 'opencode', label: 'OpenCode', available: true, coordinates: false }, { id: 'gemini', label: 'Gemini', available: false, coordinates: true }, { id: 'copilot', label: 'Copilot CLI', available: true, coordinates: true }];
  m.setOpener({ ...(accountsFor ? { accountsFor } : {}), providers: () => provs, defaultProvider: () => 'codex', room: () => (typeof room === 'function' ? room(panes.size) : room), close: (id) => ({ ok: panes.delete(id) }), ...(options ? { options } : {}), async open(o) { calls.push(structuredClone(o)); if (typeof room === 'function' && room(panes.size) < o.agents.length) return o.agents.map(() => ({ ok: false, error: 'Limite de terminais atingido.' })); /* como o terminals.create real */ return o.agents.map((a, i) => (openFail?.(i, o) ? openFail(i, o) : { ok: true, session: pane(`term_${String(++n).padStart(8, '0')}`, { role: a.role, provider: a.provider, title: a.title || 'T' }) })); } });
  const call = (name, args, c = { terminalId: ID('a'), role: 'assistant' }) => { const r = m.rpc(c, { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }).result; return { err: r.isError === true, text: r.content[0].text }; };
  const tick = () => { for (const f of timers.splice(0)) f(); };
  return { m, panes, pane, writes, screens, calls, call, tick, ask: (agents, c) => call('open_agents', { agents }, c), open: () => m.snapshot().openings };
}
const A = (o = {}) => ({ task: 'Crie a página de contato', ...o });

test('pedir não abre nada: espera o usuário; aprovar abre com os padrões do servidor e entrega as tarefas sozinho', async () => {
  const w = world(), r = w.ask([A({ role: 'builder', title: 'Páginas' }), A({ provider: 'claude', role: 'reviewer', task: 'Revise o formulário' })]); assert.equal(r.err, false); assert.match(r.text, /AGUARDANDO/); await new Promise((x) => setImmediate(x));
  assert.equal(w.calls.length, 0); assert.equal(w.writes.length, 0); const [o] = w.open(); assert.equal(o.status, 'pending'); assert.deepEqual(o.agents.map((a) => [a.provider, a.role]), [['codex', 'builder'], ['claude', 'reviewer']], 'sem IA escolhida vale a padrão do usuário');
  assert.equal((await w.m.decideOpening(o.id, true)).ok, true); assert.equal(w.calls.length, 1); assert.deepEqual(Object.keys(w.calls[0]).sort(), ['acknowledgeProjectConfig', 'agents', 'by', 'from', 'workspaceId']); assert.equal(w.calls[0].workspaceId, 'ws_1'); assert.equal(w.calls[0].acknowledgeProjectConfig, false); assert.equal(w.calls[0].by, 'user');
  const tasks = w.m.snapshot().tasks; assert.equal(tasks.length, 2); assert.ok(tasks.every((t) => t.authorized && t.from === ID('a'))); w.tick(); const typed = w.writes.filter(([, d]) => /Tarefa task_/.test(d)); assert.equal(typed.length, 2); assert.ok(typed.some(([, d]) => d.includes('Revise o formulário')));
  assert.ok(w.m.snapshot().tasks.every((t) => t.status === 'delivered')); assert.equal((await w.m.decideOpening(o.id, true)).status, 409, 'um pedido só abre uma vez');
});

test('a tarefa só é digitada com o agente pronto: abrindo, trabalhando ou esperando permissão = espera', async () => {
  const w = world(); w.ask([A()]); await w.m.decideOpening(w.open()[0].id, true); const id = w.open()[0].opened[0].id, p = w.panes.get(id), sent = () => w.writes.some(([x, d]) => x === id && /Tarefa/.test(d));
  for (const agent of [null, { state: 'running', at: 'x' }, { state: 'waiting', at: 'x' }]) { p.agent = agent; p.lastOutputAt = new Date().toISOString(); w.tick(); assert.equal(sent(), false, JSON.stringify(agent)); }
  p.agent = { state: 'idle', at: '2020-01-01T00:00:00.000Z' }; p.lastOutputAt = '2020-01-01T00:00:00.000Z'; w.tick(); assert.equal(sent(), true);
});

test('desistência: depois das tentativas a tarefa volta a precisar do usuário; terminal que acabou marca falha', async () => {
  const w = world(); w.ask([A()]); await w.m.decideOpening(w.open()[0].id, true); const p = w.panes.get(w.open()[0].opened[0].id); p.agent = null; for (let i = 0; i < O.DELIVER_TRIES; i++) w.tick(); let t = w.m.snapshot().tasks[0]; assert.equal(t.status, 'pending'); assert.equal(t.authorized, undefined); assert.match(t.note, /não foi entregue sozinha/);
  const x = world(); x.ask([A()]); await x.m.decideOpening(x.open()[0].id, true); x.panes.get(x.open()[0].opened[0].id).status = 'exited'; x.tick(); t = x.m.snapshot().tasks[0]; assert.equal(t.status, 'failed');
});

test('a IA não escolhe workspace, conta, permissão nem acesso total; entrada inválida recusa o pedido inteiro', () => {
  const w = world(); for (const k of ['workspaceId', 'cwd', 'permission', 'acknowledgeBypass', 'fullAccess', 'accountId', 'view', 'isolate', 'acknowledgeProjectConfig', 'command', '__proto__x']) { const r = w.ask([A(), A({ [k]: 'x' })]); assert.equal(r.err, true, k); assert.match(r.text, /não permitidas/); }
  for (const bad of [undefined, null, [], 'x', {}, Array(7).fill(A()), [null], ['x'], [A({ task: '' })], [A({ task: '   ' })], [A({ task: 7 })].map((x) => ({ ...x, task: '' })), [A({ task: 'x'.repeat(2001) })], [A({ role: 'maestro' })], [A({ role: 'assistant' })], [A({ role: 'planner' })], [A({ provider: 'inexistente' })], [A({ provider: 'gemini' })], [A({ provider: 'opencode' })], [A({ provider: 7 })]]) assert.equal(w.ask(bad).err, true, JSON.stringify(bad)?.slice(0, 80));
  assert.equal(w.open().length, 0); assert.equal(w.calls.length, 0); w.ask([A({ task: 'linha 1\n\u001b[31mlinha 2\u0007', title: 'A\u0000B'.repeat(30) })]); const a = w.open()[0].agents[0]; assert.ok(!/[\u0000-\u001f\u007f]/.test(a.task + a.title)); assert.ok(a.title.length <= O.MAX_TITLE);
});

test('quem pode pedir: a conversa e o Maestro; construtor, revisor, batedor e planejador não', () => {
  const w = world(); for (const role of ['builder', 'reviewer', 'scout', 'planner']) { w.pane(ID('b'), { role }); assert.equal(w.ask([A()], { terminalId: ID('b'), role }).err, true, role); const names = w.m.rpc({ terminalId: ID('b'), role }, { jsonrpc: '2.0', id: 1, method: 'tools/list' }).result.tools.map((t) => t.name); assert.ok(!names.includes('open_agents')); }
  w.pane(ID('c'), { role: 'maestro' }); assert.equal(w.ask([A()], { terminalId: ID('c'), role: 'maestro' }).err, false); w.pane(ID('d'), { role: 'builder' }); assert.equal(w.ask([A()], { terminalId: ID('d'), role: 'assistant' }).err, true, 'vale o papel do TERMINAL, não só o do chamador'); w.panes.get(ID('a')).status = 'exited'; assert.equal(w.ask([A()]).err, true);
});

test('a conversa só alcança o próprio workspace e só vê as próprias tarefas', () => {
  const w = world(); w.pane(ID('b')); w.pane(ID('c'), { workspaceId: 'ws_2' }); w.pane(ID('d'), { role: 'maestro', workspaceId: 'ws_2' });
  const ids = JSON.parse(w.call('list_panes', {}).text).map((p) => p.pane_id); assert.ok(ids.includes(ID('b')) && !ids.includes(ID('c')) && !ids.includes(ID('a')) && !ids.includes(ID('d'))); assert.equal(w.call('send_task', { pane_id: ID('c'), task: 'x' }).err, true); assert.equal(w.call('read_pane_output', { pane_id: ID('c') }).err, true); assert.equal(w.call('read_pane_output', { pane_id: ID('b') }).err, false);
  assert.equal(w.call('send_task', { pane_id: ID('b'), task: 'minha' }).err, false); const ma = { terminalId: ID('d'), role: 'maestro' }; assert.equal(w.call('send_task', { pane_id: ID('c'), task: 'segredo do outro' }, ma).err, false); assert.doesNotMatch(w.call('list_tasks', {}).text, /segredo/); assert.match(w.call('list_tasks', {}).text, /minha/);
  assert.match(w.call('send_task', { pane_id: ID('a'), task: 'x' }, ma).text, /pane_id inválido/, 'o Maestro de outro workspace nem enxerga a conversa');
  w.pane(ID('e'), { role: 'maestro' }); assert.match(w.call('send_task', { pane_id: ID('a'), task: 'x' }, { terminalId: ID('e'), role: 'maestro' }).text, /conversa do usuário/, 'ninguém manda tarefa para a conversa');
});

test('recusar não abre; pedido de quem saiu ou velho demais expira; no máximo 2 esperando; sem vagas é recusado na hora', async () => {
  const w = world(); w.ask([A()]); const id = w.open()[0].id; assert.equal((await w.m.decideOpening(id, false)).ok, true); assert.equal(w.open()[0].status, 'rejected'); assert.equal((await w.m.decideOpening(id, true)).status, 409); assert.equal((await w.m.decideOpening('open_x', true)).status, 404); assert.equal(w.calls.length, 0);
  w.ask([A()]); w.ask([A()]); assert.match(w.ask([A()]).text, /aguarde/i); w.panes.get(ID('a')).status = 'exited'; assert.ok(w.open().filter((o) => o.status === 'pending').length === 0); assert.match(w.call('list_tasks', {}).text, /Pedidos de open_agents/);
  assert.match(world({ room: 1 }).ask([A(), A()]).text, /Só há 1 vaga/); assert.match(world({ room: 0 }).ask([A()]).text, /Não há vagas/);
});

test('configuração do projeto não revisada: nada abre, o pedido continua na tela e só abre com a confirmação; falha parcial é contada', async () => {
  const w = world({ openFail: (i, o) => (o.acknowledgeProjectConfig ? null : { ok: false, code: 'project_config_unreviewed', error: 'Há configuração executável não revisada.' }) }); w.ask([A(), A()]); const id = w.open()[0].id; const r = await w.m.decideOpening(id, true); assert.deepEqual([r.status, r.code], [409, 'project_config_unreviewed']); assert.equal(w.open()[0].status, 'pending');
  assert.equal((await w.m.decideOpening(id, true, { acknowledgeProjectConfig: 'true' })).ok, false, 'só o booleano vale'); assert.equal((await w.m.decideOpening(id, true, { acknowledgeProjectConfig: true })).ok, true); assert.equal(w.open()[0].opened.length, 2);
  const p = world({ openFail: (i) => (i === 1 ? { ok: false, error: 'limite' } : null) }); p.ask([A(), A()]); await p.m.decideOpening(p.open()[0].id, true); assert.equal(p.open()[0].status, 'opened'); assert.match(p.open()[0].note, /1 de 2 não abriram: limite/); assert.equal(p.m.snapshot().tasks.length, 1);
});

test('Maestro autônomo: abre na hora, com limite; acima dele volta a esperar o usuário; desligar no meio segura as tarefas', async () => {
  const w = world({ autonomous: true, room: 50 }); for (let i = 0; i < 2; i++) { assert.match(w.ask(Array(3).fill(A())).text, /abrindo 3/); await new Promise((x) => setImmediate(x)); for (const p of w.panes.values()) if (p.role !== 'assistant') { p.agent = { state: 'running', at: 'x' }; p.lastOutputAt = new Date().toISOString(); } /* ocupados: sem pane parado para reaproveitar */ } assert.equal(w.calls.length, 2); assert.equal(w.calls[0].by, 'auto'); assert.equal(w.calls[0].acknowledgeProjectConfig, false, 'o autônomo nunca confirma configuração do projeto'); assert.match(w.ask([A()]).text, /AGUARDANDO/, `limite de ${O.AUTO_OPEN_PER_10MIN}`); assert.equal(w.calls.length, 2);
  { const v = world({ autonomous: true, room: 50 }); let hold; v.m.setOpener({ providers: () => [{ id: 'claude', label: 'Claude Code', available: true, coordinates: true }], defaultProvider: () => 'claude', room: () => 50, open: () => new Promise((r) => { hold = r; }) }); assert.match(v.ask([A()]).text, /abrindo 1/); assert.match(v.ask([A()]).text, /AGUARDANDO/, 'um pedido automático por vez'); hold([]); }
  w.m.setAutonomous(false); w.tick(); const t = w.m.snapshot().tasks; assert.ok(t.every((x) => x.status === 'pending' && !x.authorized)); assert.ok(!w.writes.some(([, d]) => /Tarefa/.test(d)));
});

test('rotas: aprovar e recusar pelo usuário; corpo fora do tipo não confirma nada', async () => {
  const w = world(); const app = express(); app.use(express.json()); M.setupMaestro(app, { maestro: w.m }); const srv = await new Promise((r) => { const s = app.listen(0, '127.0.0.1', () => r(s)); }); const post = async (u, b) => { const r = await fetch(`http://127.0.0.1:${srv.address().port}${u}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b ?? {}) }); return { status: r.status, j: await r.json() }; };
  try { w.ask([A()]); const id = w.open()[0].id; const r = await post(`/api/maestro/openings/${id}/approve`, { acknowledgeProjectConfig: 'sim', permission: 'bypass' }); assert.equal(r.status, 200); assert.equal(r.j.openings[0].status, 'opened'); assert.equal(w.calls[0].acknowledgeProjectConfig, false); assert.equal((await post(`/api/maestro/openings/${id}/reject`)).status, 409); assert.equal((await post('/api/maestro/openings/nada/approve')).status, 404); } finally { srv.closeAllConnections(); await new Promise((r) => srv.close(r)); }
});

// ---------- agente e modo padrão
function mgr({ ui = undefined, ws = {}, installed = providerIds() } = {}) {
  const dir = path.join(root, `w${++n}`); fs.mkdirSync(dir); const ptys = [], cmd = () => ({ file: 'x', args: [], viaShell: false }); const db = { workspaces: [{ id: 'ws_aaaaaaaa', name: 'p', path: dir, hasGit: false, ...ws }], settings: { ui, activeWorkspaceId: 'ws_aaaaaaaa' }, terminalSessions: [], worktrees: [] };
  const lib = { spawn(f, args) { const p = { pid: 1_960_000_000 + n * 100 + ptys.length, args, onData() {}, onExit() {}, write() {}, resize() {} }; ptys.push(p); return p; } };
  return T.createTerminalManager({ db, ptyLib: lib, persist: () => {}, inspectConfig: async () => [], resolveCommand: installed.includes('claude') ? cmd : () => null, resolveCommands: Object.fromEntries(providerIds().map((id) => [id, installed.includes(id) ? cmd : () => null])), killTree: () => {}, waitFor: () => true, transcriptExists: () => true, usage: { read: () => null } });
}

test('agente padrão: o do workspace, o do usuário e, se não estiver instalado, o de sempre', () => {
  assert.equal(mgr().defaultProvider('ws_aaaaaaaa'), 'claude'); assert.equal(mgr({ ui: { provider: 'codex' } }).defaultProvider('ws_aaaaaaaa'), 'codex'); assert.equal(mgr({ ui: { provider: 'codex' }, ws: { provider: 'gemini' } }).defaultProvider('ws_aaaaaaaa'), 'gemini'); assert.equal(mgr({ ui: { provider: 'codex' }, installed: ['claude'] }).defaultProvider(null), 'claude'); for (const bad of ['lixo', '__proto__', 7, null]) assert.equal(mgr({ ui: { provider: bad }, ws: { provider: bad } }).defaultProvider('ws_aaaaaaaa'), 'claude');
});

test('rota: terminal sem IA escolhida abre com a padrão; escolhida vence', async () => {
  const m = mgr({ ui: { provider: 'codex' } }), app = express(); app.use(express.json()); T.setupTerminals(app, { manager: m }); const srv = await new Promise((r) => { const s = app.listen(0, '127.0.0.1', () => r(s)); }); const post = async (b) => (await (await fetch(`http://127.0.0.1:${srv.address().port}/api/terminals`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json()).session;
  try { assert.equal((await post({ workspaceId: 'ws_aaaaaaaa', role: 'builder' })).provider, 'codex'); assert.equal((await post({ workspaceId: 'ws_aaaaaaaa', role: 'builder', provider: 'claude' })).provider, 'claude'); } finally { srv.closeAllConnections(); await new Promise((r) => srv.close(r)); }
});

test('modo padrão: vale onde o workspace não escolheu; pedido explícito vence; `ask` e lixo = terminal', async () => {
  const v = async (o, c = {}) => (await mgr(o).create({ workspaceId: 'ws_aaaaaaaa', role: 'builder', ...c })).session.view;
  assert.equal(await v({ ui: { view: 'chat' } }), 'chat'); assert.equal(await v({ ui: { view: 'chat' }, ws: { view: 'terminal' } }), 'terminal'); assert.equal(await v({ ui: { view: 'terminal' }, ws: { view: 'chat' } }), 'chat'); assert.equal(await v({ ui: { view: 'chat' } }, { view: 'terminal' }), 'terminal'); for (const view of ['ask', 'lixo', null]) assert.equal(await v({ ui: { view } }), 'terminal');
  assert.equal(await v({ ui: { view: 'chat' } }, { provider: 'codex' }), 'terminal', 'IA sem chat abre no terminal');
});

test('papel Assistente: edita, conversa, coordena; não é vaga de time nem etapa de missão; IA sem coordenação não o abre', async () => {
  assert.equal(T.ROLES.assistant.edits, true); assert.ok(!T.TEAM_ROLES.includes('assistant')); assert.ok(!(await import('../flows.js')).STEP_ROLES.includes('assistant')); assert.ok(/^[\x20-\x7e]+$/.test(T.ROLES.assistant.prompt) && !/[&|<>^%"`]/.test(T.ROLES.assistant.prompt), 'sem acentos nem metacaracteres de shell');
  const r = await mgr().create({ workspaceId: 'ws_aaaaaaaa', role: 'assistant', view: 'chat' }); assert.ok(r.ok, r.error); assert.equal(r.session.chat, 'full'); assert.equal((await mgr().create({ workspaceId: 'ws_aaaaaaaa', role: 'assistant', provider: 'kimi' })).code, 'provider_no_coordination');
});

test('com o gerente de terminais REAL: o pedido conhece o workspace de quem pediu e abre nele', async () => {
  const t = mgr(), m = M.createMaestro({ getTerminals: () => t, url: 'http://127.0.0.1:1/mcp', setTimer: () => ({ unref() {} }), watchTimer: () => ({ unref() {} }) }); const a = (await t.create({ workspaceId: 'ws_aaaaaaaa', role: 'assistant', view: 'chat' })).session;
  const got = []; m.setOpener({ providers: () => [{ id: 'claude', label: 'Claude Code', available: true, coordinates: true }], defaultProvider: () => 'claude', room: () => 5, async open(o) { got.push(o); return Promise.all(o.agents.map((x) => t.create({ workspaceId: o.workspaceId, role: x.role, provider: x.provider, view: 'terminal' }))); } });
  const r = m.rpc({ terminalId: a.id, role: 'assistant' }, { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'open_agents', arguments: { agents: [{ task: 'Crie o rodapé' }] } } }).result; assert.notEqual(r.isError, true, r.content[0].text);
  assert.equal((await m.decideOpening(m.snapshot().openings[0].id, true)).ok, true); assert.equal(got[0].workspaceId, 'ws_aaaaaaaa'); assert.equal(t.list().length, 2); assert.equal(t.list()[1].view, 'terminal');
  const ids = JSON.parse(m.rpc({ terminalId: a.id, role: 'assistant' }, { jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'list_panes', arguments: {} } }).result.content[0].text).map((p) => p.pane_id); assert.deepEqual(ids, [t.list()[1].id]);
});

test('abertura em lote: uma criação que LANÇA exceção vira falha só daquele item (os já criados não vazam, o pedido não duplica)', () => {
  const idx = fs.readFileSync(new URL('../index.js', import.meta.url), 'utf8');
  assert.match(idx, /Promise\.all\(agents\.map\(\(a\) => Promise\.resolve\(\)\.then\(\(\) => terminals\.create\(/);
  assert.match(idx, /\.catch\(\(\) => \(\{ ok: false, error: 'Não foi possível abrir este terminal\.' \}\)\)/);
});

test('teto de permissões: a abertura usa as da conversa que pediu (código do boot)', () => {
  const idx = fs.readFileSync(new URL('../index.js', import.meta.url), 'utf8'); assert.match(idx, /const cap = terminals\.get\(from\)\?\.permission \?\? 'default';/); assert.match(idx, /cap === 'bypass' \? null : modesOf\(getProvider\(provider\)\)\.includes\(cap\) \? cap : 'default'/); assert.match(idx, /permission: permOf\(a\.provider\)/);
  assert.equal(O.AUTO_OPEN_PER_10MIN, 6); assert.doesNotMatch(O.OPEN_AGENTS_TOOL.description, /só leem/);
});

test('preferências: view e providerChosen têm leitura tolerante e gravação estrita', () => {
  for (const [v, want] of [['chat', 'chat'], ['terminal', 'terminal'], ['ask', 'ask'], ['lixo', null], [7, null], [undefined, null]]) assert.equal(U.readUi({ settings: { ui: { view: v } }, workspaces: [] }).view, want); assert.equal(U.readUi({ settings: { ui: { providerChosen: 'true' } } }).providerChosen, false);
  assert.deepEqual(U.validateUiPatch({ view: null }).patch, { view: null }); for (const bad of [{ view: 'x' }, { view: 1 }, { providerChosen: 1 }]) assert.ok(U.validateUiPatch(bad).error);
});

test('escolha do instalador: lida uma vez, conferida e apagada; arquivo estranho é ignorado; falha ao gravar tenta de novo depois', () => {
  const dataDir = path.join(root, 'FORGE', 'data'), file = path.join(root, 'FORGE', I.INSTALL_FILE); fs.mkdirSync(dataDir, { recursive: true }); assert.equal(I.applyInstallPrefs({ db: {}, dataDir: process.env.ORCH_DATA_DIR }), null, 'fora da pasta do app nada é lido'); const _u = 0, put = (s) => fs.writeFileSync(file, s), run = (db, save = () => {}) => I.applyInstallPrefs({ db, dataDir, save });
  let db = { settings: { ui: { name: 'Ana', theme: 'marfim' } }, workspaces: [] }; assert.equal(run(db), null, 'sem arquivo nada muda'); put('﻿{"provider":"codex"}'); assert.equal(run(db), 'codex'); assert.deepEqual([db.settings.ui.provider, db.settings.ui.providerChosen, db.settings.ui.name, db.settings.ui.theme], ['codex', true, 'Ana', 'marfim']); assert.equal(fs.existsSync(file), false);
  for (const bad of ['lixo', '{}', 'null', '[]', '{"provider":"inexistente"}', '{"provider":"__proto__"}', '{"provider":7}', '{"provider":"claude & calc"}', `{"provider":"claude","x":"${'y'.repeat(2000)}"}`]) { db = { settings: {}, workspaces: [] }; put(bad); assert.equal(run(db), null, bad.slice(0, 30)); assert.deepEqual(db.settings, {}); assert.equal(fs.existsSync(file), false, 'arquivo inválido não fica para sempre'); }
  db = { settings: {}, workspaces: [] }; put('{"provider":"gemini"}'); assert.equal(run(db, () => { throw new Error('disco'); }), null); assert.deepEqual(db.settings, {}); assert.equal(fs.existsSync(file), true); assert.equal(run(db), 'gemini'); fs.mkdirSync(file); assert.equal(run({ settings: {}, workspaces: [] }), null); assert.equal(fs.existsSync(file), true, 'pasta com esse nome não é tocada'); fs.rmdirSync(file);
  const nsh = fs.readFileSync(new URL('../../desktop/build/installer.nsh', import.meta.url), 'utf8'); for (const id of ['claude', 'codex', 'gemini']) { assert.ok(nsh.includes(`StrCpy $ForgeAgent "${id}"`)); assert.ok(getProvider(id)); } assert.ok(nsh.includes(I.INSTALL_FILE)); assert.match(nsh, /\$\{If\} \$\{Silent\}\s+Abort/, 'instalação silenciosa não pergunta nem grava');
});

test('modelo e esforço (2026-12-02): opcionais, só das listas fechadas da IA, pelo id ou pelo nome; fora da lista recusa o pedido inteiro com os válidos; o cartão e o servidor recebem o id', async () => {
  const w = world();
  let r = w.ask([A({ provider: 'claude', model: 'Opus', effort: 'muito alto' }), A({ provider: 'codex', model: 'gpt-5-mini' }), A({ provider: 'claude' })]); assert.equal(r.err, false, r.text);
  const [o] = w.open(); assert.deepEqual(o.agents.map((a) => [a.model, a.effort, a.modelLabel, a.effortLabel]), [['opus', 'xhigh', 'Opus', 'Muito alto'], ['gpt-5-mini', undefined, 'GPT-5 mini', undefined], [undefined, undefined, undefined, undefined]]);
  assert.equal((await w.m.decideOpening(o.id, true)).ok, true); assert.deepEqual(w.calls[0].agents.map((a) => [a.model, a.effort]), [['opus', 'xhigh'], ['gpt-5-mini', undefined], [undefined, undefined]]);
  // fora da lista (ou de outra IA): nada é pedido, e a resposta diz o que vale
  for (const bad of [{ provider: 'claude', model: 'gpt-5' }, { provider: 'claude', effort: 'turbo' }, { provider: 'codex', effort: 'max' }, { provider: 'claude', model: 7 }, { provider: 'claude', model: { id: 'opus' } }, { provider: 'claude', model: 'opus'.repeat(20) }, { provider: 'claude', model: '   ' }]) {
    const w2 = world(); r = w2.ask([A(bad)]); assert.equal(r.err, true, JSON.stringify(bad)); assert.match(r.text, /inválido para .*Use um destes: /); assert.equal(w2.open().length, 0);
  }
  // IA sem escolha de esforço no FORGE, e porta sem as listas: recusa com a orientação de omitir
  const w3 = world({ options: null }); r = w3.ask([A({ provider: 'claude', model: 'opus' })]); assert.equal(r.err, true); assert.match(r.text, /omita model/); assert.equal(w3.ask([A({ provider: 'claude', model: '' })]).err, false, 'vazio = padrão');
  assert.match(O.OPEN_AGENTS_TOOL.description, /model e effort/); assert.deepEqual(Object.keys(O.OPEN_AGENTS_TOOL.inputSchema.properties.agents.items.properties).sort(), ['effort', 'model', 'provider', 'role', 'task', 'task_type', 'team_slot', 'title']);
});

test('terminal livre (2026-12-02): o papel Livre coordena e abre agentes; as funções de time aceitam que o usuário as mude conversando', () => {
  assert.equal(T.ROLES.assistant.label, 'Livre'); assert.match(T.ROLES.assistant.prompt, /sem funcao fixa/); assert.match(T.ROLES.assistant.prompt, /open_agents/); assert.match(T.ROLES.assistant.prompt, /outro modelo ou outro esforco/);
  for (const r of ['maestro', 'builder', 'reviewer', 'scout']) { assert.match(T.ROLES[r].prompt, /ponto de partida/, r); assert.match(T.ROLES[r].prompt, /Tarefa task_ ou como Relatorio de nao e o usuario escrevendo/, r); }
  for (const r of Object.values(T.ROLES)) assert.doesNotMatch(r.prompt, /[&|<>^%"]/, 'sem caracteres especiais de shell');
  const w = world(); w.pane(ID('f'), { role: 'assistant', title: 'Livre 3' }); const r = w.ask([A({ provider: 'claude' })], { terminalId: ID('f'), role: 'assistant' }); assert.equal(r.err, false, r.text);
  w.pane(ID('b'), { role: 'builder' }); const b = w.ask([A()], { terminalId: ID('b'), role: 'builder' }); assert.equal(b.err, true, b.text); assert.match(b.text, /Só um terminal livre, a conversa do chat ou o Maestro/); assert.equal(b.err, true, 'função de time continua sem abrir terminais (pede ao Maestro ou ao terminal livre)');
});

test('cartão do Maestro mostra de qual terminal veio o pedido, com modelo e esforço; recusa de tarefa ao terminal livre explica o que fazer', () => {
  const pop = fs.readFileSync(new URL('../../client/src/components/MaestroPopover.jsx', import.meta.url), 'utf8');
  assert.match(pop, /pedido por \{nameOf\(o\.from\)\}/); assert.match(pop, /a\.modelLabel, a\.effortLabel/); assert.ok(pop.includes('...asks.filter('), 'pedido vindo da visão terminal abre o painel');
  assert.ok(fs.readFileSync(new URL('../../client/src/components/WorkspaceDialogs.jsx', import.meta.url), 'utf8').includes("role: role === 'assistant' ? freeRole(providers, ai) : role"), 'o diálogo confere o papel Livre ao abrir');
  const card = fs.readFileSync(new URL('../../client/src/components/chat/AgentRequests.jsx', import.meta.url), 'utf8'); assert.match(card, /a\.modelLabel, a\.effortLabel/);
  const w = world(); w.pane(ID('m'), { role: 'maestro' }); const r = w.call('send_task', { pane_id: ID('a'), task: 'x' }, { terminalId: ID('m'), role: 'maestro' }); assert.match(r.text, /terminal livre/);
});

test('Copilot (sem estado do agente, 2026-12-02): a tarefa do terminal aberto espera a conexão ao MCP e o silêncio, e então vai sozinha (antes ficava parada)', async () => {
  const w = world(); const r = w.ask([A({ provider: 'copilot' })]); assert.equal(r.err, false, r.text);
  const [o] = w.open(); assert.equal((await w.m.decideOpening(o.id, true)).ok, true);
  const p = [...w.panes.values()].find((x) => x.provider === 'copilot'); delete p.agent; p.lastOutputAt = new Date().toISOString(); // o Copilot nunca informa estado
  const typed = () => w.writes.filter(([id, d]) => id === p.id && /Tarefa task_/.test(d)).length, note = () => w.m.snapshot().tasks[0].note;
  w.tick(); assert.equal(typed(), 0); assert.match(note(), /se conectando/, 'sem a conexão ao MCP não digita (nem sabe se a CLI passou da partida)');
  const { token } = w.m.issue({ terminalId: p.id, role: 'builder', file: false }); assert.ok(w.m.authenticate(`Bearer ${token}`));
  // a tela real do Copilot (2026-12-02): pergunta de confiança DEPOIS de ligar o MCP. O FORGE aperta Enter na opção padrão ("1. Yes", só nesta sessão) e não cola a tarefa nela
  const enters = () => w.writes.filter(([id, d]) => id === p.id && d === '\r').length;
  w.screens.set(p.id, '\u001b[2J Confirm folder trust \u001b[1m C:\\repo.orch-worktrees\\wt_1 Do you trust the files in this folder? ❯ 1. Yes 2. Yes, and remember this folder for future sessions 3. No (Esc) ↑/↓ to navigate · enter to select');
  p.lastOutputAt = new Date(Date.now() - 60_000).toISOString(); // mesmo quieto, com a pergunta na tela não entrega
  w.tick(); assert.equal(typed(), 0); assert.equal(enters(), 1); assert.match(note(), /confiança/);
  w.tick(); assert.equal(enters(), 1, 'sem repetir o Enter na hora'); assert.equal(typed(), 0);
  w.screens.set(p.id, 'Getting started Copilot v1.0.119 '); p.lastOutputAt = new Date().toISOString(); // respondida: a tela seguiu
  w.tick(); assert.equal(typed(), 0); assert.match(note(), /iniciando/, 'conectado, mas ainda imprimindo: espera o silêncio');
  p.lastOutputAt = new Date(Date.now() - M.STATELESS_QUIET_MS - 50).toISOString();
  w.tick(); assert.equal(typed(), 1); assert.equal(w.m.snapshot().tasks[0].status, 'delivered');
  // IA com estado continua na regra de sempre: estado desconhecido não digita
  const w2 = world(); w2.ask([A({ provider: 'claude' })]); const [o2] = w2.open(); await w2.m.decideOpening(o2.id, true); const c = [...w2.panes.values()].find((x) => x.id.startsWith('term_0')); delete c.agent; w2.tick();
  assert.equal(w2.writes.filter(([id, d]) => id === c.id && /Tarefa task_/.test(d)).length, 0); assert.match(w2.m.snapshot().tasks[0].note, /desconhecido/);
});

test('pergunta de confiança que não some: no máximo 2 Enters espaçados, depois pede ao usuário; o pane deixa de ser lembrado ao revogar', async () => {
  const w = world(); w.ask([A({ provider: 'copilot' })]); const [o] = w.open(); await w.m.decideOpening(o.id, true);
  const p = [...w.panes.values()].find((x) => x.provider === 'copilot'); delete p.agent; p.lastOutputAt = new Date(Date.now() - 60_000).toISOString();
  const { token } = w.m.issue({ terminalId: p.id, role: 'builder', file: false }); w.m.authenticate(`Bearer ${token}`);
  w.screens.set(p.id, 'Do you trust the files in this folder? 1. Yes 2. Yes, and remember 3. No (Esc)');
  const enters = () => w.writes.filter(([id, d]) => id === p.id && d === '\r').length, real = Date.now;
  try {
    let t = real(); Date.now = () => t;
    for (let i = 0; i < 6; i++) { w.tick(); t += 3500; }
    assert.equal(enters(), 2); assert.match(w.m.snapshot().tasks[0].note, /responda no terminal/); assert.equal(w.writes.filter(([id, d]) => id === p.id && /Tarefa task_/.test(d)).length, 0);
  } finally { Date.now = real; }
  // nas missões a detecção continua a mesma (flows.js reexporta)
  const F = await import('../flows.js'), S = await import('../screen-prompts.js'); assert.equal(F.trustPromptShown, S.trustPromptShown);
});

test('ambiente do pane: as variáveis do Windows Terminal não passam (o pane é o xterm do FORGE; o Copilot abria a pergunta de Shift+Enter)', () => {
  const src = fs.readFileSync(new URL('../terminals.js', import.meta.url), 'utf8');
  assert.match(src, /for \(const k of \['WT_SESSION', 'WT_PROFILE_ID', 'TERM_PROGRAM', 'TERM_PROGRAM_VERSION'\]\) delete env\[k\];/);
});

test('IA sem estado parada numa permissão (2026-12-02): o silêncio NÃO vira "concluída"; respondida e quieta de novo, aí sim o relatório automático', async () => {
  let clock = Date.now(); const at = (ms) => new Date(ms).toISOString();
  const w = world({ watch: true, now: () => at(clock) }); w.ask([A({ provider: 'copilot' })]); const [o] = w.open(); await w.m.decideOpening(o.id, true);
  const p = [...w.panes.values()].find((x) => x.provider === 'copilot'); delete p.agent; p.lastOutputAt = new Date(Date.now() - 60_000).toISOString();
  const { token } = w.m.issue({ terminalId: p.id, role: 'builder', file: false }); w.m.authenticate(`Bearer ${token}`);
  w.tick(); const task = () => w.m.snapshot().tasks[0]; assert.equal(task().status, 'delivered');
  // trabalhou e parou pedindo permissão (a tela real do Copilot), e ficou quieto mais que o limite
  w.screens.set(p.id, ' ● Check target file Do you want to create C:\repo\copilot2.txt? ❯ 1. Yes 2. Yes, and don\'t ask again 3. No, and tell Copilot what to do differently (Esc to stop) ↑/↓ to navigate · enter to select ! Create copilot2.txt · awaiting approval');
  p.lastOutputAt = at(clock + 2000); clock += 2000 + M.AUTO_REPORT_QUIET_MS + 1000; // trabalhou depois da entrega e ficou quieto mais que o limite
  w.tick(); w.tick(); assert.equal(task().status, 'delivered', 'esperando o usuário não é tarefa concluída'); assert.match(task().note, /esperando você responder/);
  // o usuário respondeu, o agente terminou e ficou quieto: relatório automático, sem a nota
  w.screens.set(p.id, 'Created 1 file +1 ● Criei copilot2.txt com ok. ❯ '); w.tick(); w.tick();
  assert.equal(task().status, 'done'); assert.equal(task().note, null); assert.match(task().summary, /Relatório automático/);
});

test('askingUser: reconhece permissão e menu só no FIM da tela', async () => {
  const S = await import('../screen-prompts.js');
  for (const s of ['! Create a.txt · awaiting approval', 'Do you want to run this command? 1. Yes 2. No', 'Allow once', 'Continue? (y/n)', '↑/↓ to navigate · enter to select · esc to cancel']) assert.equal(S.askingUser(s), true, s);
  for (const s of ['', null, 'Criei o arquivo. ❯ ', 'Do you want to run this? 1. Yes' + ' trabalho feito'.repeat(80)]) assert.equal(S.askingUser(s), false, String(s).slice(0, 40));
});

test('texto antigo da pergunta de confiança no fim do fluxo: depois do Enter, tela que mudou conta como respondida (sem 2º Enter, sem prender a tarefa)', async () => {
  const w = world(); w.ask([A({ provider: 'copilot' })]); const [o] = w.open(); await w.m.decideOpening(o.id, true);
  const p = [...w.panes.values()].find((x) => x.provider === 'copilot'); delete p.agent; p.lastOutputAt = new Date(Date.now() - 60_000).toISOString();
  const { token } = w.m.issue({ terminalId: p.id, role: 'builder', file: false }); w.m.authenticate(`Bearer ${token}`);
  const Q = 'Do you trust the files in this folder? ❯ 1. Yes 2. Yes, and remember 3. No (Esc)';
  const enters = () => w.writes.filter(([id, d]) => id === p.id && d === '\r').length, typed = () => w.writes.filter(([id, d]) => id === p.id && /Tarefa task_/.test(d)).length;
  w.screens.set(p.id, Q); w.tick(); assert.equal(enters(), 1);
  w.screens.set(p.id, `${Q} ● Getting started`); // respondida: entrou pouca saída e a pergunta ainda está nos últimos caracteres do fluxo
  const real = Date.now; try { Date.now = () => real() + 5000; w.tick(); } finally { Date.now = real; }
  assert.equal(enters(), 1, 'tela mudou: não aperta Enter de novo (poderia cair em outro diálogo)'); assert.equal(typed(), 1, 'e a tarefa vai, sem ficar presa no texto antigo');
});

test('nota "parou esperando você" some quando o agente volta a imprimir', async () => {
  let clock = Date.now(); const at = (ms) => new Date(ms).toISOString();
  const w = world({ watch: true, now: () => at(clock) }); w.ask([A({ provider: 'copilot' })]); const [o] = w.open(); await w.m.decideOpening(o.id, true);
  const p = [...w.panes.values()].find((x) => x.provider === 'copilot'); delete p.agent; p.lastOutputAt = new Date(Date.now() - 60_000).toISOString();
  const { token } = w.m.issue({ terminalId: p.id, role: 'builder', file: false }); w.m.authenticate(`Bearer ${token}`); w.tick();
  const task = () => w.m.snapshot().tasks[0];
  w.screens.set(p.id, '! Create c.txt · awaiting approval'); p.lastOutputAt = at(clock + 2000); clock += 2000 + M.AUTO_REPORT_QUIET_MS + 1000; w.tick(); w.tick();
  assert.match(task().note, /esperando você/); p.lastOutputAt = at(clock); w.screens.set(p.id, 'trabalhando...'); w.tick(); w.tick(); assert.equal(task().note, null); assert.equal(task().status, 'delivered');
});

// harness ligado: a IA classifica a tarefa e o SERVIDOR escolhe o modelo e o esforço pela tabela "Quem faz cada tarefa" (2026-12-02)
async function tableWorld({ db = {}, provs = null, allows = null, permissionNote = null, team = null } = {}) {
  const H = await import('../harness.js');
  const panes = new Map(), writes = [], timers = [], calls = [];
  const pane = (id, o = {}) => { const p = { id, role: 'maestro', provider: 'claude', status: 'running', title: id, workspaceId: 'ws_1', agent: { state: 'idle', at: '2020-01-01T00:00:00.000Z' }, lastOutputAt: '2020-01-01T00:00:00.000Z', skills: [], ...o }; panes.set(id, p); return p; };
  pane(ID('e'));
  const terminals = { get: (id) => panes.get(id) ?? null, list: () => [...panes.values()], write: (id, d) => { writes.push([id, d]); return { ok: true }; }, readOutput: () => '', peek: (id) => panes.get(id) ?? null };
  const m = M.createMaestro({ getTerminals: () => terminals, url: 'http://127.0.0.1:1/mcp', harness: { routes: () => H.routesForMaestro(db), route: (t) => H.routeFor(db, t), hint: H.taskHint, choice: H.choiceFor }, setTimer: (fn) => { timers.push(fn); return { unref() {} }; }, watchTimer: () => ({ unref() {} }) });
  const list = provs ?? [{ id: 'claude', label: 'Claude Code', available: true, coordinates: true }, { id: 'codex', label: 'Codex CLI', available: true, coordinates: true }, { id: 'copilot', label: 'Copilot CLI', available: true, coordinates: true }];
  m.setOpener({ ...(team ? { team } : {}), ...(allows ? { allows } : {}), ...(permissionNote ? { permissionNote } : {}), providers: () => list, defaultProvider: () => 'claude', room: () => 10, options: (id) => providerOptions()[id] ?? null, async open(o) { calls.push(structuredClone(o)); return o.agents.map((a, i) => ({ ok: true, session: pane('term_' + String(100 + i).padStart(8, '0'), { role: a.role, provider: a.provider, title: 'T', skills: ['revisar-alteracoes', 'relato-de-conclusao', 'implementar-em-passos-pequenos'] }) })); } });
  const call = (name, args, c = { terminalId: ID('e'), role: 'maestro' }) => { const r = m.rpc(c, { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }).result; return { err: r.isError === true, text: r.content[0].text }; };
  return { m, call, calls, writes, panes, pane, ask: (agents) => call('open_agents', { agents }), tick: () => { for (const f of timers.splice(0)) f(); }, agents: () => m.snapshot().openings[0]?.agents };
}
const pick = (a) => [a.provider, a.model ?? null, a.effort ?? null, a.role, a.tableNote];

test('harness: cada agente do time nasce com a IA, o modelo, o esforço e a função da linha do tipo da tarefa', async () => {
  const w = await tableWorld(); const r = w.ask([A({ task_type: 'security' }), A({ task_type: 'map-code' }), A({ task_type: 'fix-bug' }), A({ task_type: 'write-tests' })]); assert.equal(r.err, false, r.text);
  assert.deepEqual(w.agents().map(pick), [['claude', 'opus', 'max', 'reviewer', 'da sua tabela'], ['claude', 'haiku', 'medium', 'scout', 'da sua tabela'], ['claude', 'sonnet', 'medium', 'builder', 'da sua tabela'], ['codex', null, 'medium', 'builder', 'da sua tabela']]);
  assert.equal(w.agents()[0].typeLabel, 'Revisar a segurança');
  await w.m.decideOpening(w.m.snapshot().openings[0].id, true); assert.deepEqual(w.calls[0].agents.map((a) => [a.model ?? null, a.effort]), [['opus', 'max'], ['haiku', 'medium'], ['sonnet', 'medium'], [null, 'medium']]);
  assert.deepEqual(w.m.snapshot().tasks.map((t) => t.taskType).sort(), ['fix-bug', 'map-code', 'security', 'write-tests']);
  w.tick(); const typed = w.writes.map(([, d]) => d).join(' '); assert.match(typed, /tipo: Revisar a segurança/); assert.match(typed, /\/squad:revisar-alteracoes/, 'o tipo e as skills da linha vão junto da tarefa');
});

test('harness: a tabela do usuário vale; o que ele pediu vence e o cartão mostra o que a tabela indicava; IA da linha ausente usa a padrão', async () => {
  const w = await tableWorld({ db: { harness: { rows: { 'fix-bug': { model: 'haiku', effort: 'low' } } } } });
  w.ask([A({ task_type: 'fix-bug' }), A({ task_type: 'fix-bug', model: 'opus' }), A({ task_type: 'security', provider: 'copilot' })]);
  const [mine, asked, other] = w.agents(); assert.deepEqual(pick(mine), ['claude', 'haiku', 'low', 'builder', 'da sua tabela']);
  assert.deepEqual([asked.model, asked.effort], ['opus', 'low'], 'o modelo pedido vence; o esforço que não foi pedido continua o da tabela'); assert.match(asked.tableNote, /fora da tabela \(ela indica Claude Code · Haiku · Baixo\)/);
  assert.deepEqual([other.provider, other.model ?? null, other.effort ?? null], ['copilot', null, null]); assert.match(other.tableNote, /fora da tabela/);
  const w2 = await tableWorld({ provs: [{ id: 'claude', label: 'Claude Code', available: true, coordinates: true }, { id: 'codex', label: 'Codex CLI', available: false, coordinates: true }] });
  w2.ask([A({ task_type: 'write-tests' })]); const [fb] = w2.agents(); assert.deepEqual([fb.provider, fb.model, fb.effort], ['claude', 'sonnet', 'medium']); assert.match(fb.tableNote, /não está disponível/);
});

test('harness: sem task_type (ou com um desconhecido) o pedido é recusado com a lista; a ferramenta e as instruções mandam não escolher modelo', async () => {
  const w = await tableWorld();
  for (const t of [undefined, 'qualquer', 7, '__proto__']) { const r = w.ask([A(t === undefined ? {} : { task_type: t })]); assert.equal(r.err, true, String(t)); assert.match(r.text, /informe task_type.*fix-bug/s); }
  assert.equal(w.m.snapshot().openings.length, 0);
  assert.deepEqual(O.OPEN_AGENTS_TOOL.inputSchema.properties.agents.items.required, ['task', 'task_type']); assert.match(O.OPEN_AGENTS_TOOL.description, /deixe VAZIOS/);
  for (const r of ['maestro', 'assistant']) { assert.match(T.ROLES[r].prompt, /open_agents/, r); assert.match(T.ROLES[r].prompt, /task_type/, r); assert.match(T.ROLES[r].prompt, /tabela/, r); }
  w.pane(ID('d'), { role: 'reviewer', model: 'sonnet', effort: 'high' });
  const r = w.call('send_task', { pane_id: ID('d'), task: 'revise', task_type: 'security' }); assert.match(r.text, /a tabela recomenda claude \(opus, max\).*sonnet, high.*open_agents/s);
  w.pane(ID('f'), { role: 'reviewer', model: 'opus', effort: 'max' }); assert.doesNotMatch(w.call('send_task', { pane_id: ID('f'), task: 'revise', task_type: 'security' }).text, /Aviso/);
});

test('harness (revisão): vazio é omitido; pedido numa linha sem modelo fica fora da tabela; modelo de outra IA escolhe a IA que o tem; aviso não manda repetir', async () => {
  const w = await tableWorld(); let r = w.ask([A({ task_type: 'fix-bug', provider: '', model: null, effort: '' }), A({ task_type: 'write-tests', model: 'gpt-5' }), A({ task_type: 'write-tests', model: 'opus' })]); assert.equal(r.err, false, r.text);
  const [blank, codex, claude] = w.agents(); assert.deepEqual(pick(blank), ['claude', 'sonnet', 'medium', 'builder', 'da sua tabela']);
  assert.deepEqual([codex.provider, codex.model], ['codex', 'gpt-5']); assert.match(codex.tableNote, /fora da tabela/, 'a linha não fixa modelo: o pedido não é "da sua tabela"');
  assert.deepEqual([claude.provider, claude.model], ['claude', 'opus']); assert.match(claude.tableNote, /fora da tabela/);
  r = w.call('send_task', { pane_id: ID('e'), task: 'x', task_type: 'security' }); // para si mesmo é recusado; o texto do aviso é conferido abaixo
  w.pane(ID('d'), { role: 'reviewer', model: 'sonnet' }); assert.match(w.call('send_task', { pane_id: ID('d'), task: 'revise', task_type: 'security' }).text, /NÃO reenvie esta tarefa/);
  assert.ok(!/<small>\{a\.typeLabel\}/.test(fs.readFileSync(new URL('../../client/src/components/chat/AgentRequests.jsx', import.meta.url), 'utf8')), 'a linha da tabela aparece uma vez só no cartão');
});

test('harness (revisão): a tabela não leva a conversa para uma IA sem o modo de permissão dela', async () => {
  const w = await tableWorld({ allows: (id) => id !== 'codex' });
  w.ask([A({ task_type: 'write-tests' })]); const [a] = w.agents(); assert.deepEqual([a.provider, a.model, a.effort], ['claude', 'sonnet', 'medium']); assert.match(a.tableNote, /não tem o modo de permissão/);
  const idx = fs.readFileSync(new URL('../index.js', import.meta.url), 'utf8'); assert.match(idx, /allows: \(id, from\) =>/);
});

test('harness (segurança): o cartão marca agente de outra IA, a função fora da linha e o agente do usuário que vai junto', async () => {
  const db = { harness: { rows: { 'fix-bug': { agentId: 'agt_11111111' } }, agents: [{ id: 'agt_11111111', name: 'Mestre', instruction: 'Mude pouco.' }] } };
  const w = await tableWorld({ db, permissionNote: (id) => (id === 'codex' ? 'abre com as permissões padrão dela' : null) });
  w.ask([A({ task_type: 'write-tests' }), A({ task_type: 'fix-bug' }), A({ task_type: 'security', role: 'builder' })]);
  const [other, withAgent, role] = w.agents(); assert.equal(other.permNote, 'Codex CLI abre com as permissões padrão dela'); assert.equal(withAgent.permNote, undefined); assert.equal(withAgent.agentName, 'Mestre'); assert.match(role.tableNote, /fora da tabela/);
  const read = (f) => fs.readFileSync(new URL(f, import.meta.url), 'utf8');
  assert.match(read('../index.js'), /permissionNote: \(id, from\) =>/); assert.match(read('../../client/src/components/chat/AgentRequests.jsx'), /a\.permNote/);
});

const TEAM = () => ({ id: 'preset:code-build', name: 'Construção de código', slots: [{ slot: 1, role: 'builder', provider: 'codex', skills: [], taken: false }, { slot: 2, role: 'builder', provider: 'codex', skills: [], taken: false }, { slot: 3, role: 'reviewer', provider: 'claude', skills: ['seguranca-pratica'], taken: false }] });

test('time: o Maestro vê as vagas em list_routes; a IA é a da vaga, o modelo e o esforço vêm da tabela e a vaga vai junto para o terminal', async () => {
  const w = await tableWorld({ team: TEAM });
  const routes = JSON.parse(w.call('list_routes', {}).text); assert.equal(routes.team.name, 'Construção de código'); assert.deepEqual(routes.team.slots.map((s) => s.slot), [1, 2, 3]); assert.match(routes.team.how, /open_agents.*team_slot/);
  const r = w.ask([A({ task_type: 'fix-bug' }), A({ task_type: 'new-feature' }), A({ task_type: 'security' }), A({ task_type: 'map-code' })]); assert.equal(r.err, false, r.text);
  const [a, b, c, d] = w.agents();
  assert.deepEqual([a.provider, a.teamSlot, b.provider, b.teamSlot], ['codex', 1, 'codex', 2], 'duas vagas de construtor, uma para cada'); assert.match(a.tableNote, /^IA do time; a tabela indica Claude Code/);
  assert.deepEqual([c.provider, c.model, c.effort, c.role, c.teamSlot, c.tableNote], ['claude', 'opus', 'max', 'reviewer', 3, 'da sua tabela']); assert.equal(c.templateId, 'preset:code-build');
  assert.deepEqual([d.role, d.teamSlot, d.templateId], ['scout', undefined, undefined], 'papel que o time não tem: abre sem vaga'); assert.match(a.teamNote, /leva as skills/);
  await w.m.decideOpening(w.m.snapshot().openings[0].id, true); assert.deepEqual(w.calls[0].agents.map((x) => x.teamSlot ?? null), [1, 2, 3, null]);
});

test('time: team_slot escolhe a vaga; inválido, de outro papel ou fora de um time é recusado; vaga ocupada fica por último; sem time nada muda', async () => {
  const w = await tableWorld({ team: () => { const t = TEAM(); t.slots[0].taken = true; return t; } });
  w.ask([A({ task_type: 'fix-bug' })]); assert.equal(w.agents()[0].teamSlot, 2);
  const w2 = await tableWorld({ team: TEAM }); w2.ask([A({ task_type: 'fix-bug', team_slot: 3 })]); assert.deepEqual([w2.agents()[0].role, w2.agents()[0].provider], ['reviewer', 'claude']);
  for (const [args, re] of [[{ team_slot: 0 }, /team_slot inválido.*1 \(builder\)/], [{ team_slot: 'x' }, /team_slot inválido/], [{ team_slot: 3, role: 'builder' }, /a vaga 3 é de reviewer/]]) assert.match(w2.call('open_agents', { agents: [A({ task_type: 'fix-bug', ...args })] }).text, re);
  const solo = await tableWorld(); assert.match(solo.ask([A({ task_type: 'fix-bug', team_slot: 1 })]).text, /omita team_slot/); assert.equal(JSON.parse(solo.call('list_routes', {}).text).team, undefined);
  const idx = fs.readFileSync(new URL('../index.js', import.meta.url), 'utf8'); assert.match(idx, /team: \(from\) => \{/); assert.match(idx, /templateId: a\.templateId, slotIndex: a\.teamSlot/);
});

test('time (revisão): a IA pedida escolhe a vaga dela; IA fora da vaga é avisada; vaga repetida é recusada', async () => {
  const mixed = () => ({ id: 'preset:audit', name: 'Revisão e segurança', slots: [{ slot: 2, role: 'reviewer', provider: 'claude', skills: [], taken: false }, { slot: 3, role: 'reviewer', provider: 'codex', skills: [], taken: false }] });
  const w = await tableWorld({ team: mixed }); w.ask([A({ task_type: 'security', provider: 'codex' })]); assert.equal(w.agents()[0].teamSlot, 3);
  const w2 = await tableWorld({ team: mixed }); w2.ask([A({ task_type: 'security', provider: 'copilot' })]); const [c] = w2.agents(); assert.equal(c.teamSlot, undefined); assert.match(c.teamNote, /sem as skills e a instrução do time/);
  const w3 = await tableWorld({ team: mixed }); assert.match(w3.ask([A({ task_type: 'security', team_slot: 2 }), A({ task_type: 'security', team_slot: 2 })]).text, /já foi usada/);
  const idx = fs.readFileSync(new URL('../index.js', import.meta.url), 'utf8'); assert.match(idx, /squadId: teamKey/);
});

const settle = () => new Promise((x) => setImmediate(x));
const reqId = (r) => /Pedido (open_\w+)/.exec(r.text)?.[1], byId = (w, r) => w.open().find((o) => o.id === reqId(r));
const taskTo = (w, id) => w.m.snapshot().tasks.filter((t) => t.to === id);

test('reaproveitar: com terminal PARADO da mesma função o pedido é aceito e, na aprovação, a tarefa vai a ele sem abrir outro', async () => {
  const w = world(); w.pane(ID('b'), { role: 'builder', provider: 'claude', title: 'Construtor 1' });
  const r = w.ask([A({ provider: 'claude', role: 'builder', task: 'Faça o rodapé' })]); assert.equal(r.err, false, r.text); assert.match(r.text, /AGUARDANDO/);
  const card = w.open()[0]; assert.deepEqual(card.agents[0].reuse, { id: ID('b'), title: 'Construtor 1', provider: 'claude', differs: false }, 'o cartão mostra quem será reaproveitado');
  assert.equal(w.calls.length, 0, 'nada abre antes de o usuário aprovar');
  assert.equal((await w.m.decideOpening(card.id, true)).ok, true); await settle();
  assert.equal(w.calls.length, 0, 'não abriu terminal novo'); assert.equal(taskTo(w, ID('b')).length, 1); assert.equal(w.panes.size, 2);
  const o = w.open()[0]; assert.equal(o.status, 'opened'); assert.deepEqual(o.opened, [{ id: ID('b'), title: 'Construtor 1', reused: true }]); assert.match(o.note, /1 reaproveitado/);
});

test('reaproveitar: sem IA pedida só a função conta (qualquer IA); função diferente abre outro e o parado fica como está', async () => {
  const w = world(); w.pane(ID('b'), { role: 'builder', provider: 'codex', title: 'Codex' });
  w.ask([A({ role: 'builder' }), A({ role: 'reviewer', task: 'Revise' })]);
  const id = w.open()[0].id; assert.equal(w.open()[0].agents[0].reuse?.id, ID('b')); assert.equal(w.open()[0].agents[1].reuse, undefined);
  await w.m.decideOpening(id, true); await settle();
  assert.equal(w.calls.length, 1); assert.deepEqual(w.calls[0].agents.map((a) => a.role), ['reviewer'], 'só o que não tinha parado abre'); assert.ok(w.panes.has(ID('b')), 'nada foi fechado: havia vaga');
  assert.equal(taskTo(w, ID('b')).length, 1);
});

test('reaproveitar: prefere a mesma IA; dois pedidos não disputam o mesmo parado', async () => {
  const w = world(); w.pane(ID('b'), { role: 'builder', provider: 'claude', title: 'Claude' }); w.pane(ID('c'), { role: 'builder', provider: 'codex', title: 'Codex' }); // IA padrão do mundo de teste = codex
  w.ask([A({ role: 'builder' }), A({ role: 'builder', task: 'Outra' }), A({ role: 'builder', task: 'Terceira' })]);
  const ag = w.open()[0].agents; assert.equal(ag[0].reuse.id, ID('c'), 'mesma IA primeiro'); assert.equal(ag[1].reuse.id, ID('b')); assert.equal(ag[2].reuse, undefined, 'só havia dois parados');
});

test('reaproveitar: pane ocupado, em worktree, com tarefa na fila ou de outro workspace NÃO é reaproveitado', async () => {
  const w = world();
  w.pane(ID('b'), { role: 'builder', provider: 'claude', title: 'Etapa', worktreeId: 'wt_aaaaaaaa' });
  w.pane(ID('c'), { role: 'builder', provider: 'claude', title: 'Outro ws', workspaceId: 'ws_2' });
  w.pane(ID('d'), { role: 'builder', provider: 'claude', title: 'Trabalhando', agent: { state: 'running', at: 'x' }, lastOutputAt: new Date().toISOString() });
  w.ask([A({ provider: 'claude', role: 'builder' })]); assert.equal(w.open()[0].agents[0].reuse, undefined, 'nenhum serve');
  const e = w.pane(ID('e'), { role: 'builder', provider: 'claude', title: 'Com fila' }); const sent = w.call('send_task', { pane_id: e.id, task: 'Faça X' }, { terminalId: ID('a'), role: 'assistant' }); assert.equal(sent.err, false, sent.text);
  w.ask([A({ provider: 'claude', role: 'builder', task: 'Outra' })]); assert.equal(w.open().at(-1).agents[0].reuse, undefined, 'tarefa pendente: não está parado de verdade');
  await w.m.decideOpening(w.open()[0].id, true); await settle(); assert.equal(w.calls.length, 1, 'abriu um novo');
});

/** Abre n scouts pelo próprio open_agents (só estes podem ser fechados depois), com a tarefa já liberada e a hora de abertura combinada; devolve os ids. */
async function openedIdle(w, n) {
  const r0 = w.ask(Array.from({ length: n }, (_, k) => A({ provider: 'claude', role: 'scout', task: `Ler ${k}` }))); assert.equal(r0.err, false, r0.text);
  await settle(); if (byId(w, r0).status === 'pending') assert.equal((await w.m.decideOpening(reqId(r0), true)).ok, true); await settle();
  const ids = byId(w, r0).opened.map((x) => x.id); ids.forEach((id, k) => { w.panes.get(id).startedAt = `202${k}-01-01T00:00:00.000Z`; w.m.dropTasks(id); });
  return ids;
}

test('sem vaga: fecha só os parados abertos pelo open_agents (mais antigos primeiro) e abre o certo; ocupado nunca fecha', async () => {
  const w = world({ room: (n) => 4 - n }); const [x, y, z] = await openedIdle(w, 3); assert.equal(w.panes.size, 4);
  w.panes.get(z).agent = { state: 'running', at: 'x' }; w.panes.get(z).lastOutputAt = new Date().toISOString(); // z trabalhando
  const r = w.ask([A({ provider: 'claude', role: 'builder', task: 'Implementar' })]); assert.equal(r.err, false, r.text);
  assert.deepEqual(byId(w, r).closes, [{ id: x, title: 'T' }], 'o cartão avisa o que fecha');
  assert.equal((await w.m.decideOpening(reqId(r), true)).ok, true); await settle();
  assert.equal(w.panes.has(x), false, 'o mais antigo fechou'); assert.ok(w.panes.has(y) && w.panes.has(z), 'só o necessário; o ocupado fica');
  assert.match(byId(w, r).note, /fechado por falta de vaga/); assert.equal(w.calls.at(-1).agents[0].role, 'builder');
});

test('sem vaga: terminal aberto À MÃO pelo usuário nunca é fechado (nada abre, o pedido continua na tela)', async () => {
  const w = world({ room: (n) => 3 - n }); w.pane(ID('b'), { role: 'scout', provider: 'claude', title: 'Do usuário' }); w.pane(ID('c'), { role: 'reviewer', provider: 'claude', title: 'Do usuário 2' });
  assert.equal(w.panes.size, 3); const r = w.ask([A({ provider: 'claude', role: 'builder' })]); assert.equal(byId(w, r).closes, undefined, 'o cartão não promete fechar');
  const d = await w.m.decideOpening(reqId(r), true); assert.equal(d.ok, false); assert.ok(w.panes.has(ID('b')) && w.panes.has(ID('c'))); assert.equal(byId(w, r).status, 'pending');
});

test('sem vaga no modo AUTÔNOMO: nunca fecha sem o OK do usuário; o pedido espera no cartão e o OK fecha', async () => {
  const w = world({ room: (n) => 3 - n, autonomous: true }); const ids = await openedIdle(w, 2); assert.equal(w.panes.size, 3);
  const r = w.ask([A({ provider: 'claude', role: 'builder' })]); assert.equal(r.err, false, r.text); await settle();
  const o = byId(w, r); assert.equal(o.status, 'pending', 'ficou esperando'); assert.match(o.note, /aprove na tela/); assert.ok(ids.every((id) => w.panes.has(id)), 'nada foi fechado'); assert.equal(w.calls.length, 1, 'só a abertura inicial dos scouts');
  assert.equal((await w.m.decideOpening(o.id, true)).ok, true); await settle(); assert.equal(w.panes.has(ids[0]), false, 'com o OK do usuário fecha o mais antigo'); assert.equal(w.calls.length, 2);
});

test('sem vaga: se a abertura falhar, ninguém é fechado à toa (o que cabe abre primeiro)', async () => {
  const w = world({ room: (n) => 3 - n }); const ids = await openedIdle(w, 1); // a conversa + 1 scout: sobra 1 vaga
  w.m.setOpener({ providers: () => [{ id: 'claude', label: 'Claude Code', available: true, coordinates: true }], defaultProvider: () => 'claude', room: () => 3 - w.panes.size, close: (id) => ({ ok: w.panes.delete(id) }), async open(o) { return o.agents.map(() => ({ ok: false, error: 'falhou', code: 'x' })); } });
  const r = w.ask([A({ provider: 'claude', role: 'builder' }), A({ provider: 'claude', role: 'reviewer', task: 'Rev' })]); assert.equal(byId(w, r).closes?.length, 1);
  const d = await w.m.decideOpening(reqId(r), true); assert.equal(d.ok, false); assert.ok(w.panes.has(ids[0]), 'o parado NÃO fechou: a 1ª abertura falhou antes'); assert.equal(byId(w, r).status, 'pending');
});

test('sem NENHUMA vaga e a abertura falha: perde no máximo UM terminal (o de prova) e o resto espera', async () => {
  const w = world({ room: (n) => 3 - n }); const ids = await openedIdle(w, 2); assert.equal(w.panes.size, 3);
  w.m.setOpener({ providers: () => [{ id: 'claude', label: 'Claude Code', available: true, coordinates: true }], defaultProvider: () => 'claude', room: () => 3 - w.panes.size, close: (id) => ({ ok: w.panes.delete(id) }), async open(o) { return o.agents.map(() => ({ ok: false, error: 'falhou' })); } });
  const r = w.ask([A({ provider: 'claude', role: 'builder' }), A({ provider: 'claude', role: 'reviewer', task: 'Rev' })]);
  assert.equal(byId(w, r).closes.length, 2, 'o usuário vê o cartão antes de aprovar'); // o cartão mostra o que fecharia
  const d = await w.m.decideOpening(reqId(r), true); assert.equal(d.ok, false); assert.equal(ids.filter((id) => !w.panes.has(id)).length, 1, 'exatamente o de prova');
});

test('reaproveitar respeita a permissão da conversa e deixa times de fora: pane com mais permissão, acesso total ou vaga de time não recebe tarefa', async () => {
  const w = world();
  w.pane(ID('b'), { role: 'builder', provider: 'claude', title: 'Mais permissão', permission: 'acceptEdits' });
  w.pane(ID('c'), { role: 'builder', provider: 'claude', title: 'Acesso total', fullAccess: true, permission: 'bypass' });
  w.pane(ID('d'), { role: 'builder', provider: 'claude', title: 'Vaga de time', templateId: 'tpl_1', slotIndex: 1 });
  w.pane(ID('e'), { role: 'builder', provider: 'claude', title: 'Squad', squadId: 'sq_1' });
  let r = w.ask([A({ provider: 'claude', role: 'builder' })]); assert.equal(byId(w, r).agents[0].reuse, undefined, 'nenhum serve');
  w.pane(ID('f'), { role: 'builder', provider: 'claude', title: 'Igual' }); r = w.ask([A({ provider: 'claude', role: 'builder', task: 'Outra' })]); assert.equal(byId(w, r).agents[0].reuse?.id, ID('f'));
});

test('dois pedidos não disputam o mesmo parado: enquanto um aprovado está em andamento, o outro não o escolhe', async () => {
  const w = world(); w.pane(ID('b'), { role: 'builder', provider: 'claude', title: 'Único parado' });
  const r1 = w.ask([A({ provider: 'claude', role: 'builder', task: 'Um' }), A({ provider: 'claude', role: 'reviewer', task: 'Rev' })]); // 1 reaproveita b; 1 abre (assíncrono)
  const r2 = w.ask([A({ provider: 'claude', role: 'builder', task: 'Dois' })]);
  assert.equal(byId(w, r1).agents[0].reuse?.id, ID('b')); assert.equal(byId(w, r2).agents[0].reuse?.id, ID('b'), 'antes de aprovar, os dois cartões mostram o mesmo parado');
  const p1 = w.m.decideOpening(reqId(r1), true); // não espera: o 1º segura b enquanto abre o revisor
  assert.equal(byId(w, r2).agents[0].reuse, undefined, 'durante o 1º, o 2º já não conta com b');
  await p1; await settle(); assert.equal(taskTo(w, ID('b')).length, 1, 'uma tarefa só em b');
});

test('IA sem estado (Copilot): só é reaproveitada com prova de que terminou (tarefa concluída) e quieta; sem prova abre outro', async () => {
  const w = world(); const r0 = w.ask([A({ provider: 'copilot', role: 'builder', task: 'Primeira' })]); assert.equal(r0.err, false, r0.text);
  await w.m.decideOpening(reqId(r0), true); await settle();
  const p = [...w.panes.values()].find((x) => x.provider === 'copilot'); delete p.agent; const quiet = () => { p.lastOutputAt = new Date(Date.now() - M.STATELESS_QUIET_MS - 50).toISOString(); };
  const { token } = w.m.issue({ terminalId: p.id, role: 'builder', file: false }); assert.ok(w.m.authenticate(`Bearer ${token}`)); quiet(); w.screens.set(p.id, 'Copilot pronto');
  const want = async () => { const r = w.ask([A({ provider: 'copilot', role: 'builder', task: 'Outra' })]); const id = byId(w, r).agents[0].reuse?.id; await w.m.decideOpening(reqId(r), false); return id; };
  w.tick(); assert.equal(w.m.snapshot().tasks[0].status, 'delivered'); assert.equal(await want(), undefined, 'entrega em andamento (digitando)'); for (let k = 0; k < 4; k++) w.tick(); quiet(); assert.equal(await want(), undefined, 'entregue, quieta e SEM report_done: pode estar trabalhando');
  const id = w.m.snapshot().tasks[0].id; assert.equal(w.call('report_done', { task_id: id, summary: 'ok' }, { terminalId: p.id, role: 'builder' }).err, false);
  p.lastOutputAt = new Date().toISOString(); assert.equal(await want(), undefined, 'concluída, mas ainda imprimindo: espera o silêncio');
  quiet(); assert.equal(await want(), p.id, 'concluída e quieta: reaproveita');
  // o Copilot imprime o relatório DEPOIS do report_done: saída até STATELESS_AFTER_DONE_MS depois dele ainda é o fim da mesma vez, não trabalho novo
  const doneAt = Date.parse(w.m.snapshot().tasks.find((x) => x.id === id).doneAt); p.lastOutputAt = new Date(doneAt + 30_000).toISOString(); const realNow = Date.now; Date.now = () => doneAt + 30_000 + M.STATELESS_QUIET_MS + 50;
  try { assert.equal(await want(), p.id, 'relatório impresso 30 s depois do report_done: continua parado'); p.lastOutputAt = new Date(doneAt + M.STATELESS_AFTER_DONE_MS + 5_000).toISOString(); Date.now = () => doneAt + M.STATELESS_AFTER_DONE_MS + 5_000 + M.STATELESS_QUIET_MS + 50; assert.equal(await want(), undefined, 'saída muito depois do report_done (usuário digitou ou voltou ao trabalho): não reaproveita'); } finally { Date.now = realNow; }
  // aberto à mão e nunca usado por nós: sem prova de que está livre
  p.lastOutputAt = new Date().toISOString(); /* p ocupado: só o aberto à mão seria candidato */ const h = w.pane(ID('f'), { role: 'builder', provider: 'copilot', title: 'À mão' }); delete h.agent; h.lastOutputAt = new Date(Date.now() - 60_000).toISOString();
  const { token: t2 } = w.m.issue({ terminalId: h.id, role: 'builder', file: false }); w.m.authenticate(`Bearer ${t2}`);
  const q = w.ask([A({ provider: 'copilot', role: 'builder', task: 'Terceira' })]); assert.notEqual(byId(w, q).agents[0].reuse?.id, h.id);
});

test('o cartão avisa quando o terminal reaproveitado é de OUTRA IA que a pedida', () => {
  const w = world(); w.pane(ID('b'), { role: 'builder', provider: 'claude', title: 'Claude parado' }); // sem IA pedida a escolhida é a padrão (codex)
  const r = w.ask([A({ role: 'builder' })]); assert.deepEqual(byId(w, r).agents[0].reuse, { id: ID('b'), title: 'Claude parado', provider: 'claude', differs: true });
});

// Regra do usuário (2026-12-10): IA PEDIDA de propósito (ex.: Copilot na revisão de código) nunca recebe outra no lugar; sem parado dessa IA, abre um novo.
test('reaproveitar: IA pedida explicitamente só reaproveita parado DESSA IA; senão abre outro (nunca um Claude no lugar do Copilot)', async () => {
  const w = world(); w.pane(ID('b'), { role: 'reviewer', provider: 'claude', title: 'Claude parado' });
  w.ask([A({ provider: 'copilot', role: 'reviewer', task: 'Revise' })]); assert.equal(w.open()[0].agents[0].reuse, undefined, 'o Claude parado não serve a um pedido de Copilot');
  await w.m.decideOpening(w.open()[0].id, true); await settle();
  assert.equal(w.calls.length, 1, 'abriu um novo'); assert.equal(taskTo(w, ID('b')).length, 0, 'nada foi enviado ao Claude');
  const v = world(); v.pane(ID('b'), { role: 'reviewer', provider: 'claude', title: 'Claude parado' }); v.pane(ID('c'), { role: 'reviewer', provider: 'codex', title: 'Codex parado' }); // (o Copilot, sem estado, só é reaproveitado com prova de término: outro teste)
  v.ask([A({ provider: 'codex', role: 'reviewer', task: 'Revise' })]); assert.equal(v.open()[0].agents[0].reuse?.id, ID('c'), 'havendo um parado da IA pedida, ele é reaproveitado');
});

test('modo autônomo: pedido adiado por falta de vaga devolve a cota dos 10 minutos (não impede os próximos)', async () => {
  let free = 0; const w = world({ autonomous: true, room: () => free }); w.pane(ID('b'), { role: 'scout', provider: 'claude', title: 'Do usuário' }); // parado de outra função e não fechável: deixa o pedido ser aceito e adiado
  for (let k = 0; k < 8; k++) { const r = w.ask([A({ provider: 'claude', role: 'builder', task: `T${k}` })]); assert.equal(r.err, false, r.text); await settle(); const o = byId(w, r); assert.equal(o.status, 'pending', 'sem vaga: adiado'); await w.m.decideOpening(o.id, false); }
  free = 5; const r = w.ask([A({ provider: 'claude', role: 'builder', task: 'Agora' })]); await settle();
  assert.equal(byId(w, r).status, 'opened', 'com vaga, abre sozinho: oito adiados não gastaram a cota (6 por 10 min)');
});

test('IA sem estado: conclusão AUTOMÁTICA (30 s de silêncio) não é prova de parado: pode ser um build longo sem saída', async () => {
  let clock = Date.now(); const at = (ms) => new Date(ms).toISOString();
  const w = world({ watch: true, now: () => at(clock) }); const r0 = w.ask([A({ provider: 'copilot', role: 'builder' })]); await w.m.decideOpening(reqId(r0), true);
  const p = [...w.panes.values()].find((x) => x.provider === 'copilot'); delete p.agent; p.lastOutputAt = new Date(Date.now() - 60_000).toISOString();
  const { token } = w.m.issue({ terminalId: p.id, role: 'builder', file: false }); w.m.authenticate(`Bearer ${token}`);
  w.tick(); const task = () => w.m.snapshot().tasks[0]; assert.equal(task().status, 'delivered');
  w.screens.set(p.id, 'Created 1 file +1 ok. ❯ '); p.lastOutputAt = at(clock + 2000); clock += 2000 + M.AUTO_REPORT_QUIET_MS + 1000; w.tick(); w.tick();
  assert.equal(task().status, 'done'); assert.match(task().summary, /Relatório automático/, 'concluída pelo silêncio, não pelo agente');
  p.lastOutputAt = new Date(Date.now() - 60_000).toISOString(); // quieta há muito
  const r = w.ask([A({ provider: 'claude', role: 'builder', task: 'Outra' })]); assert.equal(byId(w, r).agents[0].reuse, undefined, 'sem report_done real: não reaproveita');
});

test('IA sem estado: saída bem DEPOIS do report_done = atividade nova, não está parada; saída logo depois (o eco da própria chamada) não atrapalha', async () => {
  const w = world({ now: () => new Date(Date.now() - 60_000).toISOString() }); const r0 = w.ask([A({ provider: 'copilot', role: 'builder' })]); await w.m.decideOpening(reqId(r0), true);
  const p = [...w.panes.values()].find((x) => x.provider === 'copilot'); delete p.agent; p.lastOutputAt = new Date(Date.now() - 90_000).toISOString();
  const { token } = w.m.issue({ terminalId: p.id, role: 'builder', file: false }); w.m.authenticate(`Bearer ${token}`); w.screens.set(p.id, 'Copilot pronto');
  for (let k = 0; k < 4; k++) w.tick(); const task = w.m.snapshot().tasks[0]; assert.equal(task.status, 'delivered');
  assert.equal(w.call('report_done', { task_id: task.id, summary: 'ok' }, { terminalId: p.id, role: 'builder' }).err, false);
  const want = async () => { const r = w.ask([A({ provider: 'copilot', role: 'builder', task: 'Outra' })]); const id = byId(w, r).agents[0].reuse?.id; await w.m.decideOpening(reqId(r), false); return id; };
  p.lastOutputAt = new Date(Date.now() - 5_000).toISOString(); assert.equal(await want(), undefined, 'imprimiu ~55 s depois do report_done: voltou a trabalhar ou o usuário digitou');
  p.lastOutputAt = new Date(Date.now() - 58_000).toISOString(); assert.equal(await want(), p.id, 'saída 2 s depois do report_done e quieta: parada');
  p.lastOutputAt = 'não é uma data'; assert.equal(await want(), undefined, 'hora inválida: falha fechado');
});

test('fechar só o que o CARTÃO mostrou: se o plano mudou depois, o que o usuário não viu não é fechado', async () => {
  const w = world({ room: (n) => 4 - n }); const [x, y] = await openedIdle(w, 3); assert.equal(w.panes.size, 4);
  const r = w.ask([A({ provider: 'claude', role: 'builder' })]); assert.deepEqual(byId(w, r).closes.map((c) => c.id), [x], 'o cartão mostra x (o mais antigo)');
  w.panes.get(x).startedAt = '2099-01-01T00:00:00.000Z'; // x passa a ser o MAIS NOVO: um novo plano fecharia y
  const o = byId(w, r); assert.deepEqual(o.closes.map((c) => c.id), [y], 'o cartão atualizado agora mostra y');
  w.panes.get(x).startedAt = '2020-01-01T00:00:00.000Z'; w.panes.get(y).startedAt = '2098-01-01T00:00:00.000Z'; // volta: um novo plano fecharia x de novo
  assert.deepEqual(byId(w, r).closes.map((c) => c.id), [x]); // (o usuário vê x e aprova)
  assert.equal((await w.m.decideOpening(reqId(r), true)).ok, true); assert.equal(w.panes.has(x), false); assert.ok(w.panes.has(y));
});

test('sem a tela do cartão (aprovação direta pela API), nada é fechado: só se fecha o que foi mostrado', async () => {
  const w = world({ room: (n) => 3 - n }); const ids = await openedIdle(w, 2); assert.equal(w.panes.size, 3);
  const r = w.ask([A({ provider: 'claude', role: 'builder' })]); // sem ler o cartão (sem snapshot)
  const d = await w.m.decideOpening(reqId(r), true); assert.equal(d.ok, false); assert.ok(ids.every((id) => w.panes.has(id)), 'nada fechado'); assert.equal(byId(w, r).status, 'pending');
});

test('terminal sem estado REAPROVEITADO: a tarefa não passa pela pergunta de confiança (nada de Enter), só conexão e silêncio', async () => {
  const w = world(); const r0 = w.ask([A({ provider: 'copilot', role: 'builder', task: 'Primeira' })]); await w.m.decideOpening(reqId(r0), true); await settle();
  const p = [...w.panes.values()].find((x) => x.provider === 'copilot'); delete p.agent;
  const { token } = w.m.issue({ terminalId: p.id, role: 'builder', file: false }); w.m.authenticate(`Bearer ${token}`); w.screens.set(p.id, 'Copilot pronto');
  p.lastOutputAt = new Date(Date.now() - M.STATELESS_QUIET_MS - 50).toISOString(); for (let k = 0; k < 4; k++) w.tick();
  const t1 = w.m.snapshot().tasks[0]; assert.equal(t1.status, 'delivered'); assert.equal(w.call('report_done', { task_id: t1.id, summary: 'ok' }, { terminalId: p.id, role: 'builder' }).err, false);
  for (let k = 0; k < 4; k++) w.tick(); p.lastOutputAt = new Date(Date.now() - M.STATELESS_QUIET_MS - 50).toISOString();
  const r = w.ask([A({ provider: 'copilot', role: 'builder', task: 'Segunda' })]); assert.equal(byId(w, r).agents[0].reuse?.id, p.id);
  // a tela do terminal ainda tem a velha pergunta de confiança no histórico: um terminal NOVO apertaria Enter; um reaproveitado não
  w.screens.set(p.id, 'Confirm folder trust  Do you want to trust this folder? ❯ 1. Yes 2. Yes, and remember this folder 3. No (Esc)');
  assert.equal((await w.m.decideOpening(reqId(r), true)).ok, true); await settle(); for (let k = 0; k < 6; k++) w.tick();
  const t2 = w.m.snapshot().tasks.find((t) => /Segunda/.test(t.text)); assert.doesNotMatch(String(t2.note ?? ''), /confiança/, 'não ficou presa na pergunta de confiança');
  assert.ok(w.writes.some(([id, d]) => id === p.id && /Tarefa task_/.test(d) && /Segunda/.test(d)), 'a tarefa foi digitada (um terminal novo, com a pergunta na tela, não a digitaria)');
});

test('cartão do pedido: mostra a conta provável de cada agente (prévia do servidor); sem prévia, falha dela ou terminal reaproveitado = nada é inventado', () => {
  const w = world({ accountsFor: (ws, provs) => provs.map((p, i) => (i === 0 ? { account: 'Trabalho' } : i === 1 ? { needs: true } : null)) });
  w.ask([A(), A()]); const [o] = w.open(); assert.equal(o.status, 'pending');
  assert.deepEqual(o.agents.map((a) => a.account ?? null), [{ account: 'Trabalho' }, { needs: true }]);
  const bad = world({ accountsFor: () => { throw new Error('x'); } }); bad.ask([A()]); assert.equal(bad.open()[0].agents[0].account, undefined, 'a prévia que falha não derruba o cartão');
  const none = world(); none.ask([A()]); assert.equal(none.open()[0].agents[0].account, undefined);
});

test('reaproveitar: terminal livre do usuário (livre, ou que entrou no time a pedido dele) NUNCA é escolhido sozinho como pane parado', async () => {
  const w = world();
  w.pane(ID('b'), { role: 'builder', provider: 'claude', title: 'Livre 2', joined: true }); // terminal livre que o usuário pôs no time
  w.pane(ID('c'), { role: 'assistant', provider: 'claude', title: 'Livre 3' });
  w.ask([A({ provider: 'claude', role: 'builder' })]); assert.equal(w.open()[0].agents[0].reuse, undefined, 'nenhum terminal do usuário é reaproveitado');
  await w.m.decideOpening(w.open()[0].id, true); await settle();
  assert.equal(w.calls.length, 1, 'abriu um agente novo'); assert.equal(taskTo(w, ID('b')).length, 0); assert.equal(taskTo(w, ID('c')).length, 0);
  const v = world(); v.pane(ID('c'), { role: 'assistant', provider: 'claude', title: 'Livre 3' }); v.pane(ID('d'), { role: 'builder', provider: 'claude', title: 'Construtor parado' });
  v.ask([A({ provider: 'claude', role: 'builder' })]); assert.equal(v.open()[0].agents[0].reuse?.id, ID('d'), 'um construtor comum parado continua reaproveitável');
});

test('list_tasks marca como encerrado o terminal que o pedido abriu e que depois fechou (o histórico não finge terminais abertos)', async () => {
  const w = world(); const r = w.ask([A({ role: 'builder' })]); assert.equal(r.err, false, r.text);
  await w.m.decideOpening(w.open()[0].id, true); await settle();
  const id = w.open()[0].opened[0].id;
  assert.doesNotMatch(w.call('list_tasks', {}).text, /"closed":true/, 'aberto: sem marca');
  w.panes.delete(id); // o usuário fechou o terminal
  assert.match(w.call('list_tasks', {}).text, new RegExp(`"id":"${id}"[^}]*"closed":true`), 'fechado: marcado como encerrado');
});
