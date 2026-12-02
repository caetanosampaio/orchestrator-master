// Modo chat: entrega de mensagens, estado, parar, troca de visão, rotas e persistência (chat.js, terminals.js, maestro.js, index.js). PTY e CLI falsos; banco temporário.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'orch-chat-'));
process.env.ORCH_DATA_DIR = path.join(root, 'data'); fs.mkdirSync(process.env.ORCH_DATA_DIR);
const { createChat, cleanMessage, MAX_QUEUE, CONFIRM_MS, STARTING_MS } = await import('../chat.js');
const { createApprovals, HOOK_ENV } = await import('../chat-approvals.js');
const T = await import('../terminals.js');
const { createMaestro } = await import('../maestro.js');
test.after(() => fs.rmSync(root, { recursive: true, force: true, maxRetries: 5 }));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let dirs = 0;

function world({ wsView, persist = () => {}, mgrOpts = () => ({}) } = {}) {
  const dir = path.join(root, `w${++dirs}`), conf = path.join(dir, 'claude'); fs.mkdirSync(path.join(conf, 'projects', 'p'), { recursive: true });
  const ptys = [], lib = { spawn(file, args, opts) { const p = { pid: 1_960_000_000 + dirs * 100 + ptys.length, args, env: opts.env, written: [], onData(cb) { p.data = cb; }, onExit(cb) { p.exit = cb; }, write(d) { p.written.push(d); }, resize() {} }; ptys.push(p); return p; } };
  const db = { workspaces: [{ id: 'ws_aaaaaaaa', name: 'p', path: dir, hasGit: false, ...(wsView ? { view: wsView } : {}) }], settings: {}, terminalSessions: [], worktrees: [] };
  let t = Date.now(), agent = null; const rung = [];
  const approvals = createApprovals({ paneOf: (id) => mgr.chatPane(id), onChange: (id) => chat.poke(id), onEvent: (id, ev) => mgr.noteHook(id, ev) });
  const mgr = T.createTerminalManager({ db, ptyLib: lib, persist: () => persist(db), inspectConfig: async () => [], resolveCommand: () => ({ file: 'claude', args: [], viaShell: false }), killTree: () => {}, waitFor: () => true, agentStatus: { read: () => agent, dir: '' }, chat: { approvals, tokenEnv: HOOK_ENV, pluginDir: () => path.join(dir, 'hooks') }, ...mgrOpts(conf) });
  const maestro = createMaestro({ getTerminals: () => mgr, submitDelayMs: 5 });
  const chat = createChat({ terminals: () => ({ ...mgr, announceChat: (id, rev) => rung.push([id, rev]) }), maestro: () => maestro, approvals, defaultDir: () => conf, clock: () => t });
  const w = { dir, db, mgr, chat, maestro, approvals, ptys, rung, set agent(a) { agent = a; }, state: (s, off = 0) => { agent = s ? { state: s, at: new Date(t + off).toISOString(), event: 'x' } : null; }, tick: (ms = 0) => { t += ms; chat.tick(); }, quiet: () => { const s = ptys[0]; s.data?.(''); }, get now() { return t; },
    async open(o = {}) { const r = await mgr.create({ workspaceId: 'ws_aaaaaaaa', role: 'builder', ...o }); assert.ok(r.ok, r.error); w.id = r.session.id; w.sid = mgr.chatPane(w.id).claudeSessionId; w.file = path.join(conf, 'projects', 'p', `${w.sid}.jsonl`); return r.session; },
    line: (o) => fs.appendFileSync(w.file, `${JSON.stringify({ uuid: `x${Math.random()}`, timestamp: new Date(t).toISOString(), ...o })}\n`), userLine: (text) => w.line({ type: 'user', origin: { kind: 'human' }, message: { content: text } }), read: (since = null) => chat.read(w.id, since).body,
    send: (text, clientId = `c${Math.random().toString(36).slice(2)}aaaaaaaa`.slice(0, 20)) => chat.send(w.id, { clientId, text }), bytes: () => ptys[0].written.join('') };
  return w;
}
const ready = async (o, p = {}) => { const w = world(o); await w.open({ view: 'chat', ...p }); w.ptys[0].data('x'); w.state('idle'); await sleep(1600); return w; }; // QUIET_MS: a saída precisa estar quieta (relógio real no Maestro)

test('mensagem: limpa controles, ESC, C1 e bidi; recusa prefixos de comando; tamanho', () => {
  assert.equal(cleanMessage('oi\u001b[201~\u0007\u009b\u202e tudo\r\nbem\tsim\u0000').text, 'oi[201~ tudo\nbem  sim');
  for (const t of ['!rm -rf x', '  !ls', '/clear', '#nota', '&x', '\u200b!ls', '\u00a0/x', '\ufeff!x', '\u001b!x', '\n\n!x']) assert.equal(cleanMessage(t).code, 'chat_prefix', JSON.stringify(t));
  for (const t of ['', '   ', '\u001b\u0007', null, 7, {}, 'x'.repeat(16_001)]) assert.ok(cleanMessage(t).error); assert.equal(cleanMessage('Use a classe .btn e o id #topo!').text, 'Use a classe .btn e o id #topo!');
});

test('entrega: entre marcadores de colagem, Enter separado, uma vez só; confirma pelo transcript', async () => {
  const w = await ready(); const r = w.send('Crie um site\ncom duas páginas', 'cliente_0001'); assert.equal(r.status, 202); assert.equal(r.body.item.status, 'sent');
  await sleep(30); assert.equal(w.bytes(), '\x1b[200~Crie um site\ncom duas páginas\x1b[201~\r'); const same = w.send('Crie um site\ncom duas páginas', 'cliente_0001'); assert.equal(same.body.item.id, r.body.item.id, 'repetir o mesmo clientId nunca entrega duas vezes');
  w.state('running', 10); w.userLine('Crie um site\ncom duas páginas'); w.tick(700); const b = w.read(); assert.deepEqual(b.items.filter((i) => i.kind === 'user').map((i) => i.status), ['confirmed']); assert.equal(b.state, 'working'); await sleep(40); assert.equal(w.bytes().split('\r').length, 2, 'nenhum Enter repetido');
});

for (const [name, set] of [['aguardando você', (w) => w.state('waiting')], ['trabalhando', (w) => w.state('running')], ['estado desconhecido', (w) => w.state(null)], ['pedido aberto', (w) => { w.approvals.hasOpen = () => true; w.approvals.list = () => [{ id: 'req_1', status: 'open', kind: 'permission' }]; }]])
  test(`segurança: com o agente "${name}", ZERO bytes chegam ao terminal; a mensagem espera na fila`, async () => {
    const w = await ready(); set(w); assert.equal(w.send('oi agente').body.item.status, 'queued'); for (let k = 0; k < 5; k++) w.tick(700); await sleep(30); assert.equal(w.bytes(), '');
  });

test('segurança: saída recente, trava do Maestro em uso ou visão terminal também esperam', async () => {
  const w = world(); await w.open({ view: 'chat' }); w.state('idle'); assert.equal(w.send('oi agente').body.item.status, 'queued', 'ainda não imprimiu nada'); w.ptys[0].data('x'); w.tick(700); assert.equal(w.read().items[0].status, 'queued', 'acabou de imprimir'); assert.equal(w.bytes(), '');
  const x = await ready(); x.maestro.typeUser(x.id, 'claude', 'outra entrega'); const before = x.bytes(); assert.equal(x.send('oi agente').body.item.status, 'queued'); assert.equal(x.bytes(), before);
  const y = await ready(); y.mgr.setView(y.id, 'terminal'); assert.equal(y.send('oi agente').code, 'chat_unavailable');
});

test('um pedido que abre ENTRE a colagem e o Enter: o Enter não é enviado', async () => {
  const w = await ready(); w.send('faça algo'); w.state('waiting', 5); await sleep(40); assert.ok(!w.bytes().includes('\r'));
});

test('sem confirmação: a mensagem fica marcada, trava a fila (nada é digitado por cima) e pode ser descartada', async () => {
  const w = await ready(); const a = w.send('primeira mensagem').body.item, b = w.send('segunda mensagem').body.item; assert.equal(b.status, 'queued'); w.tick(CONFIRM_MS + 100); assert.deepEqual(w.read().items.map((i) => i.status), ['unconfirmed', 'queued']); await sleep(1600); w.tick(700); assert.ok(!w.bytes().includes('segunda'));
  assert.equal(w.chat.cancel(w.id, a.id).ok, true); w.tick(700); assert.ok(w.bytes().includes('segunda')); assert.equal(w.chat.cancel(w.id, b.id).code, 'chat_sent'); assert.equal(w.chat.cancel(w.id, 'msg_x').status, 404);
});

test('fila: no máximo 5, cancelável enquanto espera', async () => {
  const w = await ready(); w.state('running'); for (let k = 0; k < MAX_QUEUE; k++) assert.equal(w.send(`mensagem ${k}`).status, 202); assert.equal(w.send('mais uma').code, 'chat_queue_full'); const q = w.read().items; assert.equal(w.chat.cancel(w.id, q[2].id).ok, true); assert.deepEqual(w.read().items.map((i) => i.text), ['mensagem 0', 'mensagem 1', 'mensagem 3', 'mensagem 4']);
  assert.equal(w.chat.send(w.id, { clientId: 'x', text: 'a' }).code, 'chat_client_id'); assert.equal(w.chat.send(w.id, null).status, 400);
});

test('parar: um único ESC, só trabalhando e sem pedido; depois dele a conversa volta a ficar pronta pela marca no transcript', async () => {
  const w = await ready(); assert.equal(w.chat.stop(w.id).code, 'chat_idle'); w.state('running'); assert.equal(w.chat.stop(w.id).ok, true); assert.equal(w.chat.stop(w.id).ok, true); assert.equal(w.bytes(), '\x1b', 'dois cliques, um ESC (dois abririam o seletor de mensagens)');
  w.state('waiting'); assert.equal(w.chat.stop(w.id).code, 'chat_request_open'); w.state('running'); assert.equal(w.read().state, 'working'); w.tick(500); w.line({ type: 'user', message: { content: [{ type: 'text', text: '[Request interrupted by user]' }] } }); w.tick(700); assert.equal(w.read().state, 'ready'); assert.equal(w.read().items.at(-1).code, 'interrupted');
});

test('estado: abrindo, desconhecido (algo só no terminal), precisa de você, erro, encerrada; o pedido sem dado nunca tem botão de aprovar', async () => {
  const w = world(); await w.open({ view: 'chat' }); assert.equal(w.read().state, 'starting'); assert.equal(w.read().health, 'waiting_file'); w.tick(STARTING_MS + 1 + Math.max(0, Date.parse(w.mgr.chatPane(w.id).startedAt) - w.now)); const u = w.read(); assert.equal(u.state, 'unknown'); // conta do início REAL do terminal (o relógio falso nasce antes dele) assert.deepEqual([u.requests[0].kind, u.requests[0].canAllow, u.requests[0].canAllowSession], ['unknown', false, false]);
  w.state('waiting'); assert.equal(w.read().state, 'needs_you'); assert.equal(w.read().requests[0].kind, 'unknown'); assert.equal(w.chat.answer(w.id, 'unknown', { decision: 'allow' }).status, 404); w.state('error'); assert.equal(w.read().state, 'error'); w.state('completed'); assert.equal(w.read().state, 'ready');
  w.ptys[0].exit({ exitCode: 0 }); assert.equal(w.read().state, 'ended'); assert.equal(w.send('oi').code, 'chat_unavailable'); assert.equal(w.chat.read('term_ffffffff').status, 404);
});

test('revisão: sem novidade responde unchanged; qualquer mudança visível anda, e a campainha toca', async () => {
  const w = await ready(); const a = w.read(); assert.deepEqual(w.read(a.rev), { rev: a.rev, unchanged: true }); w.state('running'); const b = w.read(a.rev); assert.ok(b.rev > a.rev && b.state === 'working'); w.line({ type: 'assistant', message: { content: [{ type: 'text', text: 'oi' }] } }); w.rung.length = 0; w.tick(700); assert.equal(w.rung.length, 1); const c = w.read(b.rev); assert.equal(c.items.at(-1).text, 'oi'); w.rung.length = 0; w.tick(700); assert.equal(w.rung.length, 0, 'sem mudança, sem campainha');
  assert.ok(!JSON.stringify(c).includes(w.sid) && !JSON.stringify(c).includes(w.dir.replaceAll('\\', '\\\\')), 'sem id da sessão nem caminhos do disco');
});

test('memória: ninguém olhando por 5 min e nada na fila = o chat é esquecido', async () => { const w = await ready(); w.read(); assert.equal(w.chat.size(), 1); w.tick(60_000); assert.equal(w.chat.size(), 1); w.tick(5 * 60_000); assert.equal(w.chat.size(), 0); });

test('visão: vale o pedido, depois o workspace, depois terminal; IA sem chat e planejador abrem no terminal; valor inválido é 400', async () => {
  assert.equal((await world().open()).view, 'terminal'); assert.equal((await world({ wsView: 'chat' }).open()).view, 'chat'); assert.equal((await world({ wsView: 'chat' }).open({ view: 'terminal' })).view, 'terminal'); assert.equal((await world({ wsView: 'lixo' }).open()).view, 'terminal');
  const w = world({ wsView: 'chat' }); assert.equal((await w.mgr.create({ workspaceId: 'ws_aaaaaaaa', role: 'builder', view: 'janela' })).status, 400); const s = await w.open({ role: 'planner' }); assert.equal(s.view, 'terminal'); assert.equal(w.mgr.setView(s.id, 'chat').code, 'chat_unavailable');
});

test('sessão: o registro guarda a visão só quando é chat; trocar grava, falha de gravação desfaz, e ir ao terminal solta os pedidos', async () => {
  let boom = false; const w = world({ persist: () => { if (boom) throw new Error('disco'); } }); const s = await w.open({ view: 'chat' }); assert.equal(s.chat, 'full'); assert.equal(s.fullAccess, false); const rec = () => w.db.terminalSessions[0]; assert.equal(rec().view, 'chat'); let released = 0; w.approvals.release = () => { released++; };
  assert.equal(w.mgr.setView(w.id, 'terminal').session.view, 'terminal'); assert.equal(Object.hasOwn(rec(), 'view'), false); assert.equal(released, 1); boom = true; assert.equal(w.mgr.setView(w.id, 'chat').status, 500); assert.equal(w.mgr.get(w.id).view, 'terminal'); assert.equal(Object.hasOwn(rec(), 'view'), false); boom = false; assert.equal(w.mgr.setView(w.id, 'x').status, 400); assert.equal(w.mgr.setView('term_ffffffff', 'chat').status, 404);
});

test('processo: o terminal recebe o plugin e um token SÓ dele no ambiente (nunca na linha de comando), revogado no fim', async () => {
  const w = world(); await w.open({ view: 'chat' }); await w.open({ view: 'terminal' }); const [a, b] = w.ptys; assert.match(a.env[HOOK_ENV], /^[0-9a-f]{48}$/); assert.notEqual(a.env[HOOK_ENV], b.env[HOOK_ENV]); for (const p of [a, b]) { assert.ok(!p.args.join(' ').includes(p.env[HOOK_ENV])); const k = p.args.lastIndexOf('--plugin-dir'); assert.ok(k >= 0 && p.args[k + 1].endsWith('hooks')); }
});

test('pedido aberto no chat vira "aguardando você" na hora, e o Maestro não digita por cima', async () => {
  const w = await ready(); assert.equal(w.mgr.get(w.id).agent.state, 'idle'); w.approvals.openedAt = () => new Date().toISOString(); assert.equal(w.mgr.get(w.id).agent.state, 'waiting'); assert.match(w.maestro.busyReason(w.id, w.mgr.peek(w.id)), /permissão/);
});

test('aviso direto da CLI: o estado mais novo vence (hook de comando ou http)', async () => {
  const w = await ready(); w.mgr.noteHook(w.id, 'UserPromptSubmit'); await sleep(5); assert.equal(w.mgr.get(w.id).agent.state, 'running'); w.mgr.noteHook(w.id, 'Stop'); assert.equal(w.mgr.get(w.id).agent.state, 'completed'); w.mgr.noteHook(w.id, 'constructor'); assert.equal(w.mgr.get(w.id).agent.state, 'completed');
});

test('typeUser recusa texto com controle (defesa dupla) e respeita a trava', async () => { const w = await ready(); assert.equal(w.maestro.typeUser(w.id, 'claude', 'a\x1b[201~!rm').ok, false); assert.equal(w.bytes(), ''); assert.equal(w.maestro.typeUser(w.id, 'claude', 'ok').ok, true); assert.equal(w.maestro.typeUser(w.id, 'claude', 'ok').ok, false); });

test('servidor real: rotas do chat e da visão (Origin obrigatório, enum estrito, banco antigo sem o campo)', async () => {
  const { spawn } = await import('node:child_process'); const net = await import('node:net'); const data = path.join(root, 'real'), proj = path.join(root, 'proj'); fs.mkdirSync(data); fs.mkdirSync(proj); const p2 = path.join(root, 'proj2'); fs.mkdirSync(p2);
  fs.writeFileSync(path.join(data, 'db.json'), JSON.stringify({ version: 1, settings: { activeWorkspaceId: 'ws_aaaaaaaa' }, workspaces: [{ id: 'ws_aaaaaaaa', name: 'a', path: proj, createdAt: new Date().toISOString() }], missions: [], activity: [] }));
  const port = await new Promise((r) => { const s = net.createServer().listen(0, '127.0.0.1', () => { const { port: x } = s.address(); s.close(() => r(x)); }); });
  const child = spawn(process.execPath, [path.resolve('server/index.js')], { env: { ...process.env, ORCH_DATA_DIR: data, PORT: String(port), NODE_TEST_CONTEXT: '1' }, stdio: 'ignore' }); const url = `http://127.0.0.1:${port}`;
  try {
    for (let k = 0; k < 150; k++) { try { if ((await fetch(`${url}/api/workspaces`)).ok) break; } catch { /* subindo */ } await sleep(100); }
    const call = (m, u, b, h = { origin: url }) => fetch(url + u, { method: m, headers: { 'content-type': 'application/json', ...h }, ...(b === undefined ? {} : { body: JSON.stringify(b) }) });
    const list = async () => (await (await call('GET', '/api/workspaces')).json()); assert.equal(Object.hasOwn((await list())[0], 'view'), false);
    for (const v of ['x', 1, null, undefined]) assert.equal((await call('POST', '/api/workspaces/ws_aaaaaaaa/view', { view: v })).status, 400); assert.equal((await call('POST', '/api/workspaces/ws_nada/view', { view: 'chat' })).status, 404); assert.equal((await call('POST', '/api/workspaces/ws_aaaaaaaa/view', { view: 'chat' }, {})).status, 403);
    assert.equal((await (await call('POST', '/api/workspaces/ws_aaaaaaaa/view', { view: 'chat' })).json()).view, 'chat'); assert.equal(JSON.parse(fs.readFileSync(path.join(data, 'db.json'), 'utf8')).workspaces[0].view, 'chat');
    assert.equal((await call('POST', '/api/workspaces', { path: p2, view: 'janela' })).status, 400); assert.equal((await list()).length, 1); assert.equal((await (await call('POST', '/api/workspaces', { path: p2, view: 'terminal' })).json()).view, 'terminal');
    for (const [m, u] of [['GET', ''], ['POST', '/messages'], ['POST', '/stop'], ['DELETE', '/messages/msg_1'], ['POST', '/requests/req_1']]) assert.equal((await call(m, `/api/terminals/term_ffffffff/chat${u}`, m === 'GET' ? undefined : {})).status, 404, `${m} ${u}`);
    assert.equal((await call('POST', '/api/terminals/term_ffffffff/chat/messages', { clientId: 'aaaaaaaa', text: 'x' }, {})).status, 403); assert.equal((await call('POST', '/agent-hook', {}, {})).status, 401); assert.equal((await call('POST', '/agent-hook', {})).status, 403); assert.equal((await call('GET', '/agent-hook')).status, 405); assert.ok(fs.existsSync(path.join(data, 'chat-hooks', 'hooks', 'hooks.json')));
  } finally { child.kill(); await new Promise((r) => { if (child.exitCode !== null) r(); else child.once('exit', r); }); }
});

test('sair do chat ou encerrar com mensagens na fila: nada é digitado depois, e o chat não fica lendo o disco para sempre', async () => {
  const w = await ready(); w.state('running'); w.send('mensagem um'); w.send('mensagem dois'); w.mgr.setView(w.id, 'terminal'); w.tick(700); w.state('idle'); w.mgr.setView(w.id, 'chat'); await sleep(1600); w.tick(700); assert.equal(w.bytes(), ''); assert.deepEqual(w.read().items, []);
  w.state('running'); w.send('mensagem três'); w.ptys[0].exit({ exitCode: 0 }); w.tick(700); assert.deepEqual(w.read().items, []); w.tick(60_000); w.tick(60_000); assert.equal(w.chat.size(), 0);
});

test('a CLI mudou de sessão: estado desconhecido, nada é digitado, e só "ver no terminal"', async () => { const w = await ready(); w.approvals.strayed = () => true; assert.equal(w.read().state, 'unknown'); assert.equal(w.send('oi agente').body.item.status, 'queued'); w.tick(700); await sleep(30); assert.equal(w.bytes(), ''); assert.equal(w.read().requests[0].kind, 'unknown'); });

test('duas mensagens iguais em seguida: cada linha do transcript confirma uma só', async () => {
  const w = await ready(); w.send('continua'); w.userLine('continua'); w.state('running', 5); w.tick(700); w.state('completed', 10); w.send('continua'); await sleep(1600); w.tick(700); assert.equal(w.read().items.filter((i) => i.kind === 'user').map((i) => i.status).join(), 'confirmed,sent'); w.tick(CONFIRM_MS + 100); assert.equal(w.read().items.at(-1).status, 'unconfirmed');
});

test('palavras que encerram a CLI sozinhas são recusadas; dentro de uma frase, não', () => { for (const t of ['exit', 'QUIT', ' :q ', ':wq']) assert.equal(cleanMessage(t).code, 'chat_prefix', t); assert.ok(cleanMessage('crie um botão exit').text); });

const withTranscript = { mgrOpts: (conf) => ({ transcriptExists: (sid) => fs.existsSync(path.join(conf, 'projects', 'p', `${sid}.jsonl`)) }) };
test('trocar o modelo no meio da conversa: só com o agente livre, da lista fechada; a MESMA sessão volta com --resume --model/--effort', async () => {
  const w = await ready(withTranscript), first = w.id, rec = () => w.db.terminalSessions[0];
  const early = await w.chat.switchModel(w.id, { model: 'sonnet' }); assert.equal(early.code, 'transcript_missing', 'antes da 1ª mensagem não há o que retomar'); assert.equal(w.ptys.length, 1); assert.equal(w.mgr.get(first).status, 'running', 'recusa nunca para o agente');
  w.userLine('oi');
  for (const b of [{ model: 'gpt-x' }, { effort: 'turbo' }, {}, { model: 5 }, null, { model: 'x'.repeat(65) }, { model: null }]) { const r = await w.chat.switchModel(w.id, b); assert.equal(r.status, 400, JSON.stringify(b)); assert.equal(r.code, 'invalid_choice'); }
  for (const st of ['running', 'waiting']) { w.state(st); const r = await w.chat.switchModel(w.id, { model: 'sonnet' }); assert.equal(r.code, 'chat_busy', st); }
  w.state('idle'); w.ptys[0].data('x'); assert.equal(w.send('na fila').body.item.status, 'queued', 'saída recente: a mensagem espera');
  const q = await w.chat.switchModel(w.id, { model: 'sonnet' }); assert.equal(q.code, 'chat_busy', 'mensagem na fila'); assert.equal(w.ptys.length, 1);
  const w2 = await ready(withTranscript); w2.userLine('oi'); const old = w2.id, sid = w2.sid;
  const r = await w2.chat.switchModel(old, { model: 'sonnet', effort: 'high' });
  assert.equal(r.ok, true, r.error); const s = r.body.session; assert.notEqual(s.id, old); assert.equal(w2.mgr.get(old), null, 'o terminal antigo saiu');
  assert.equal(w2.ptys.length, 2); const a = w2.ptys[1].args; assert.deepEqual(a.slice(0, 2), ['--resume', sid]); assert.ok(a.join(' ').includes('--model sonnet --effort high'), a.join(' '));
  assert.ok(!a.includes('--session-id'), 'a mesma conversa, não uma cópia'); assert.equal(s.recordId, w2.db.terminalSessions[0].id); assert.equal(w2.db.terminalSessions.length, 1);
  const r0 = w2.db.terminalSessions[0]; assert.equal(r0.state, 'running'); assert.equal(r0.model, 'sonnet'); assert.equal(r0.effort, 'high'); assert.equal(r0.resumes, 1); assert.equal(s.model, 'sonnet'); assert.equal(s.effort, 'high');
  assert.equal((await w2.chat.switchModel(s.id, { model: 'sonnet' })).code, 'same_choice');
  const r2 = await w2.chat.switchModel(s.id, { effort: null }); assert.equal(r2.ok, true, r2.error); const a2 = w2.ptys[2].args.join(' ');
  assert.ok(a2.includes('--model sonnet') && !a2.includes('--effort'), 'campo ausente mantém; esforço null volta ao padrão'); assert.equal('effort' in w2.db.terminalSessions[0], false);
  // a retomada NORMAL depois (reinício do FORGE, Sessões) leva o modelo escolhido: tela, registro e CLI concordam
  const cur = w2.mgr.list().find((x) => x.status === 'running').id; w2.mgr.close(cur); const back = await w2.mgr.resume({ recordId: w2.db.terminalSessions[0].id });
  assert.equal(back.ok, true, back.error); assert.ok(w2.ptys[3].args.join(' ').includes('--model sonnet'), w2.ptys[3].args.join(' ')); assert.equal(back.session.model, 'sonnet'); assert.equal(w2.db.terminalSessions[0].modelPinned, true);
  // sem troca pelo chat, a retomada segue como antes: o modelo da criação NÃO é imposto (a CLI herda o da sessão, inclusive um /model digitado no terminal)
  const w3 = await ready(withTranscript, { model: 'opus', effort: 'low' }); w3.userLine('oi'); assert.ok(w3.ptys[0].args.join(' ').includes('--model opus'));
  w3.mgr.close(w3.id); const plain = await w3.mgr.resume({ recordId: w3.db.terminalSessions[0].id }); assert.equal(plain.ok, true, plain.error);
  assert.ok(!w3.ptys[1].args.includes('--model') && !w3.ptys[1].args.includes('--effort'), w3.ptys[1].args.join(' ')); assert.equal(plain.session.model, null);
  const sw3 = await w3.chat.switchModel(plain.session.id, { model: 'opus' }); assert.equal(sw3.ok, true, 'o processo retomado não recebeu --model: escolher opus é uma troca de verdade');
  assert.equal(rec().state, 'running', 'a primeira conversa (recusada) seguiu viva');
});

test('trocar a permissão no meio da conversa: a mesma sessão volta com o modo novo; acesso total só com o app e confirmado; gravado para as próximas retomadas', async () => {
  const bypassOn = { v: true }, auto = { v: false };
  const opts = { mgrOpts: (conf) => ({ ...withTranscript.mgrOpts(conf), allowBypass: () => bypassOn.v, autoFullAccess: () => auto.v }) };
  const w = await ready(opts); w.userLine('oi'); const rec = () => w.db.terminalSessions[0], live = () => w.mgr.list().find((x) => x.status === 'running');
  for (const b of [{ permission: 'turbo' }, { permission: 5 }, { permission: 'x'.repeat(40) }]) { const r = await w.chat.switchModel(w.id, b); assert.equal(r.code, 'invalid_choice', JSON.stringify(b)); }
  assert.equal((await w.chat.switchModel(w.id, { permission: 'default' })).code, 'same_choice'); assert.equal(w.ptys.length, 1, 'recusa nunca para o agente');
  // modo comum: --permission-mode junto do --resume, sem fixar o modelo
  const r = await w.chat.switchModel(w.id, { permission: 'edits' }); assert.equal(r.ok, true, r.error);
  let a = w.ptys[1].args.join(' '); assert.ok(a.startsWith(`--resume ${w.sid}`) && a.includes('--permission-mode acceptEdits'), a); assert.ok(!a.includes('--model') && !a.includes('--dangerously-skip-permissions'), a);
  assert.equal(rec().permission, 'edits'); assert.equal(rec().modelPinned, undefined, 'só a permissão mudou'); assert.equal(r.body.session.permission, 'edits');
  // acesso total: sem o app, recusado; sem a confirmação, recusado; com os dois, a flag própria
  bypassOn.v = false; assert.equal((await w.chat.switchModel(live().id, { permission: 'bypass', acknowledgeBypass: true })).code, 'bypass_unavailable'); bypassOn.v = true;
  assert.equal((await w.chat.switchModel(live().id, { permission: 'bypass' })).code, 'bypass_ack'); assert.equal(w.ptys.length, 2);
  const b = await w.chat.switchModel(live().id, { permission: 'bypass', acknowledgeBypass: true }); assert.equal(b.ok, true, b.error);
  a = w.ptys[2].args.join(' '); assert.ok(a.includes('--dangerously-skip-permissions') && !a.includes('--permission-mode'), a); assert.equal(b.body.session.fullAccess, true); assert.equal(rec().fullAccess, true); assert.equal('permission' in rec(), false);
  // retomada normal depois (reinício do FORGE): o acesso total escolhido continua
  w.mgr.close(live().id); const back = await w.mgr.resume({ recordId: rec().id }); assert.equal(back.ok, true, back.error); assert.ok(w.ptys[3].args.includes('--dangerously-skip-permissions'));
  // Maestro autônomo ligado: sair do acesso total não teria efeito, então é recusado; desligado, volta ao padrão da CLI explicitamente
  auto.v = true; assert.equal((await w.chat.switchModel(live().id, { permission: 'ask' })).code, 'autonomous_full'); auto.v = false;
  const d = await w.chat.switchModel(live().id, { permission: 'default' }); assert.equal(d.ok, true, d.error);
  a = w.ptys[4].args.join(' '); assert.ok(a.includes('--permission-mode default') && !a.includes('--dangerously-skip-permissions'), a); assert.equal('fullAccess' in rec(), false); assert.equal(d.body.session.fullAccess, false);
  assert.equal(rec().permission, 'default'); assert.equal(rec().permissionPinned, true);
  // a escolha FICA: retomada normal e troca só de modelo depois repassam o modo à CLI (sem depender de ela restaurar sozinha)
  w.mgr.close(live().id); const again = await w.mgr.resume({ recordId: rec().id }); assert.equal(again.ok, true, again.error); assert.ok(w.ptys[5].args.join(' ').includes('--permission-mode default'), w.ptys[5].args.join(' '));
  assert.equal((await w.chat.switchModel(live().id, { permission: 'plan' })).ok, true); const m = await w.chat.switchModel(live().id, { model: 'sonnet' }); assert.equal(m.ok, true, m.error);
  a = w.ptys[7].args.join(' '); assert.ok(a.includes('--permission-mode plan') && a.includes('--model sonnet'), a); assert.equal(m.body.session.permission, 'plan');
});

test('trocar a permissão: etapa de missão sem worktree (workspace sem Git) é recusada; troca que falha depois de parar volta com a permissão anterior', async () => {
  const w = await ready(withTranscript); w.userLine('oi');
  w.db.flowRuns = [{ id: 'run_x', ownedTerminalIds: [w.id], steps: [] }];
  const r = await w.chat.switchModel(w.id, { permission: 'edits' }); assert.equal(r.code, 'flow_session'); assert.equal(w.ptys.length, 1); assert.equal(w.mgr.get(w.id).status, 'running');
  w.db.flowRuns = [{ id: 'run_x', ownedTerminalIds: [], steps: [{ recordId: w.db.terminalSessions[0].id }] }]; assert.equal((await w.chat.switchModel(w.id, { model: 'sonnet' })).code, 'flow_session', 'pelo registro também');
  let n = -1; const opts = { mgrOpts: (conf) => ({ ...withTranscript.mgrOpts(conf), inspectConfig: async () => (n < 0 ? [] : ++n === 2 ? [{ path: '.claude/settings.json', why: 'hooks' }] : []) }) };
  const x = await ready(opts); x.userLine('oi'); n = 0;
  const f = await x.chat.switchModel(x.id, { permission: 'edits' }); assert.equal(f.code, 'switch_failed'); assert.match(f.error, /voltou com a permissão anterior/);
  assert.ok(!x.ptys[1].args.includes('--permission-mode'), x.ptys[1].args.join(' ')); assert.equal(x.db.terminalSessions[0].permission, undefined); assert.equal(x.db.terminalSessions[0].permissionPinned, undefined);
});

test('trocar o modelo: etapa de missão é recusada ANTES de parar o agente; a visão (chat ou terminal) não muda a regra', async () => {
  const w = await ready(withTranscript); w.userLine('oi');
  w.db.worktrees.push({ id: 'wt_flow0001', flow: true, path: w.dir }); w.db.terminalSessions[0].worktreeId = 'wt_flow0001';
  const r = await w.mgr.switchModel(w.id, { model: 'sonnet' }); assert.equal(r.code, 'flow_session'); assert.equal(w.ptys.length, 1); assert.equal(w.mgr.get(w.id).status, 'running');
  delete w.db.terminalSessions[0].worktreeId;
  w.mgr.setView(w.id, 'terminal'); assert.equal((await w.chat.switchModel(w.id, { model: 'sonnet' })).ok, true, 'a visão não importa para o servidor; o chat é quem oferece');
});

test('trocar o modelo: o que a retomada recusaria (workspace mudou) e a configuração do projeto não revisada são conferidos ANTES de parar o agente', async () => {
  let files = [], during = null; const opts = { mgrOpts: (conf) => ({ ...withTranscript.mgrOpts(conf), inspectConfig: async () => { during?.(); return files; } }) };
  const w = await ready(opts); w.userLine('oi'); const keep = w.db.workspaces[0].path;
  w.db.workspaces[0].path = path.join(w.dir, 'claude'); const moved = await w.chat.switchModel(w.id, { model: 'sonnet' }); assert.equal(moved.code, 'cwd_mismatch'); assert.equal(w.ptys.length, 1); assert.equal(w.mgr.get(w.id).status, 'running');
  w.db.workspaces[0].path = keep;
  files = [{ path: '.claude/settings.json', why: 'hooks' }]; const cfg = await w.chat.switchModel(w.id, { model: 'sonnet' }); assert.equal(cfg.code, 'project_config_unreviewed'); assert.deepEqual(cfg.files, files); assert.equal(w.ptys.length, 1, 'nada parou');
  files = []; during = () => w.state('running'); const race = await w.chat.switchModel(w.id, { model: 'sonnet' }); assert.equal(race.code, 'chat_busy', 'o agente voltou a trabalhar durante a inspeção'); assert.equal(w.mgr.get(w.id).status, 'running'); assert.equal(w.ptys.length, 1);
  during = null; w.state('idle');
  // configuração que aparece DEPOIS da 1ª inspeção (gravada pelo agente antes de morrer): a retomada inspeciona de novo, com o agente parado, e recusa
  let n = 0; during = () => { if (++n >= 2) files = [{ path: '.mcp.json', why: 'mcp' }]; };
  const late = await w.chat.switchModel(w.id, { model: 'sonnet' }); assert.equal(late.code, 'switch_failed'); assert.match(late.error, /não voltou/); assert.equal(w.ptys.length, 1, 'nenhum processo novo com a configuração não revisada');
  assert.equal(w.db.terminalSessions[0].state, 'exited'); assert.equal(w.db.terminalSessions[0].model, undefined, 'a escolha só grava com a troca feita');
});

test('trocar o modelo: retomada com a escolha falhou depois de parar = volta com o modelo anterior', async () => {
  let n = -1; const opts = { mgrOpts: (conf) => ({ ...withTranscript.mgrOpts(conf), inspectConfig: async () => (n < 0 ? [] : ++n === 2 ? [{ path: '.claude/settings.json', why: 'hooks' }] : []) }) };
  const w = await ready(opts); w.userLine('oi'); n = 0; // conta só as inspeções da troca (a criação também inspeciona)
  const r = await w.chat.switchModel(w.id, { model: 'sonnet' }); assert.equal(r.code, 'switch_failed'); assert.match(r.error, /voltou com o modelo anterior/);
  assert.equal(w.ptys.length, 2); assert.ok(!w.ptys[1].args.includes('--model'), w.ptys[1].args.join(' ')); assert.equal(w.db.terminalSessions[0].state, 'running'); assert.equal(w.db.terminalSessions[0].model, undefined);
});
