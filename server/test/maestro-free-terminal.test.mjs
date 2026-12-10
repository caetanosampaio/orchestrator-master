// Maestro usando um terminal livre SÓ quando o usuário pedir (docs/maestro-terminal-livre.md): a prova é o texto que o USUÁRIO digitou pela rota POST /api/terminals/:id/input
// (terminals.js userInput/userSaid, só em memória); texto escrito por agente nunca conta. Sem prova, o pedido de entrar no time SEMPRE espera a aprovação. PTY e CLIs SIMULADOS,
// ORCH_DATA_DIR temporário; nenhuma IA real nem a 4317.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const tmp = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'orch-livre-')));
process.env.ORCH_DATA_DIR = path.join(tmp, 'data');
process.on('exit', () => { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch { /* temporário */ } });
const { default: express } = await import('express');
const T = await import('../terminals.js');
const M = await import('../maestro.js');
const { apiGuard } = await import('../origin-guard.js');

// ---------- 1. montagem das linhas e comparação (puras) ----------
test('linhas digitadas: Enter fecha, backspace apaga, colagem entra como texto (quebras viram espaço), setas e controles são ignorados, Ctrl+U limpa', () => {
  let r = T.feedUserKeys('usa o Liv'); assert.deepEqual(r.lines, []);
  r = T.feedUserKeys('re 2\r', r.state); assert.deepEqual(r.lines, ['usa o Livre 2']);
  assert.deepEqual(T.feedUserKeys('usa o Livre 23\x7f\r').lines, ['usa o Livre 2'], 'backspace');
  assert.deepEqual(T.feedUserKeys('\x1b[200~usa o\nLivre 2\x1b[201~\r').lines, ['usa o Livre 2'], 'colagem com quebra de linha não envia sozinha');
  assert.deepEqual(T.feedUserKeys('a\x1b[A\x1b[1;5Cb\x1bOPc\x01\r').lines, ['abc'], 'setas, F1 e Ctrl+A ignorados');
  assert.deepEqual(T.feedUserKeys('lixo\x15usa o Livre 2\r').lines, ['usa o Livre 2'], 'Ctrl+U');
  assert.deepEqual(T.feedUserKeys('\r\r   \r').lines, [], 'linhas vazias não contam');
  assert.equal(T.feedUserKeys('x'.repeat(5000) + '\r').lines[0].length, T.USER_LINE_CHARS, 'linha longa cortada (memória limitada)');
  assert.equal(T.feedUserKeys('x'.repeat(5000)).state.buf.length, T.USER_BUF_CHARS);
});

test('menção: palavra inteira, sem acento e sem caixa; "Livre 2" não casa com "Livre 20"; agulha curta não conta', () => {
  assert.equal(T.mentions('usa o LIVRE 2 pra revisar', 'Livre 2'), true);
  assert.equal(T.mentions('usa o livre 20', 'Livre 2'), false);
  assert.equal(T.mentions('usa o Revisão', 'revisao'), true, 'sem acento');
  assert.equal(T.mentions('manda pro term_abcd1234!', 'term_abcd1234'), true);
  assert.equal(T.mentions('manda pro term_abcd12345', 'term_abcd1234'), false);
  assert.equal(T.mentions('ab', 'ab'), false); assert.equal(T.mentions('qualquer', ''), false);
});

// ---------- 2. terminais reais (PTY simulado): só a rota do usuário registra ----------
function termWorld() {
  const spawned = []; let pid = 1_950_000_000, n = 0;
  const lib = { spawn(file, args, opts) { const p = { pid: ++pid, file, args, opts, onData(cb) { p.feed = cb; }, onExit(cb) { p.exitCb = cb; }, write() {}, resize() {}, exit(code = 0) { p.exitCb({ exitCode: code }); } }; spawned.push(p); return p; } };
  const ws = path.join(tmp, `ws${Math.random().toString(16).slice(2)}`); fs.mkdirSync(ws, { recursive: true });
  const db = { settings: { activeWorkspaceId: 'ws1' }, workspaces: [{ id: 'ws1', name: 'W', path: ws }], worktrees: [], topics: [] };
  const mgr = T.createTerminalManager({ db, ptyLib: lib, resolveCommand: () => ({ file: '/fake/claude', args: [], viaShell: false }), killTree: () => {}, waitFor: () => true,
    newSessionId: () => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`, track: () => ({ release() {} }), inspectConfig: async () => [], sweepMs: 0, usage: { read: () => null, has: () => false, forget() {} }, persist: () => {} });
  return { mgr, spawned };
}

test('terminais: userInput registra o que o usuário digitou; write (texto de agente/servidor) NUNCA conta; janela de tempo e limite de linhas', async () => {
  const w = termWorld();
  const r = await w.mgr.create({ role: 'maestro' }); assert.equal(r.ok, true, r.error);
  const id = r.session.id; w.spawned[0].feed('pronto');
  assert.equal(w.mgr.write(id, 'usa o Livre 2\r').ok, true);
  assert.equal(w.mgr.userSaid(id, ['Livre 2']), false, 'texto escrito por write (tarefa, relatório) não é prova');
  assert.equal(w.mgr.userInput(id, 'usa o Liv').ok, true); assert.equal(w.mgr.userSaid(id, ['Livre 2']), false, 'sem Enter ainda não é pedido');
  w.mgr.userInput(id, 're 2\r'); assert.equal(w.mgr.userSaid(id, ['Livre 2']), true);
  assert.equal(w.mgr.userSaid(id, ['Livre 3', 'term_zzzzzzzz']), false);
  assert.equal(w.mgr.userSaid(id, ['Livre 2'], 0) || w.mgr.userSaid(id, ['Livre 2'], 5), true, 'janela curta ainda pega o que acabou de ser digitado');
  const real = Date.now;
  try { Date.now = () => real() + 3 * 60_000; assert.equal(w.mgr.userSaid(id, ['Livre 2'], 2 * 60_000), false, 'fora da janela pedida'); assert.equal(w.mgr.userSaid(id, ['Livre 2']), true);
    Date.now = () => real() + T.USER_LINES_TTL_MS + 1000; assert.equal(w.mgr.userSaid(id, ['Livre 2'], 60 * 60_000), false, 'nunca além de 10 min'); } finally { Date.now = real; }
  for (let i = 0; i < T.USER_LINES_MAX + 5; i++) w.mgr.userInput(id, `linha ${i}\r`);
  assert.equal(w.mgr.userSaid(id, ['Livre 2']), false, `só as últimas ${T.USER_LINES_MAX} linhas ficam`); assert.equal(w.mgr.userSaid(id, [`linha ${T.USER_LINES_MAX + 4}`]), true);
  assert.equal(w.mgr.userSaid(id, 'Livre 2'), false, 'needles precisa ser lista'); assert.equal(w.mgr.userSaid('term_nada0000', ['x']), false);
  assert.equal(w.mgr.userInput(id, '').ok, false, 'entrada inválida continua recusada (e nada é registrado)');
  assert.ok(!JSON.stringify(w.mgr.get(id)).includes('linha 2'), 'o texto digitado não aparece na descrição do terminal');
  w.spawned[0].exit(0); assert.equal(w.mgr.userSaid(id, [`linha ${T.USER_LINES_MAX + 4}`]), false, 'terminal encerrado: nada');
});

test('rota: POST /api/terminals/:id/input é o que registra o pedido do usuário', async () => {
  const w = termWorld(); const r = await w.mgr.create({ role: 'maestro' }); const id = r.session.id; w.spawned[0].feed('pronto');
  const app = express(); app.use('/api', apiGuard); app.use(express.json()); T.setupTerminals(app, { manager: w.mgr });
  const server = await new Promise((x) => { const s = app.listen(0, '127.0.0.1', () => x(s)); }), base = `http://127.0.0.1:${server.address().port}`;
  try {
    const res = await fetch(`${base}/api/terminals/${id}/input`, { method: 'POST', headers: { 'content-type': 'application/json', origin: base }, body: JSON.stringify({ data: 'coloca o Livre 2 no time\r' }) });
    assert.equal(res.status, 200); assert.equal(w.mgr.userSaid(id, ['Livre 2']), true);
  } finally { server.close(); server.closeAllConnections?.(); }
  const src = fs.readFileSync(new URL('../terminals.js', import.meta.url), 'utf8');
  assert.match(src, /app\.post\('\/api\/terminals\/:id\/input', \(req, res\) => out\(res, \(manager\.userInput \?\? manager\.write\)/, 'a rota do usuário passa por userInput');
});

// ---------- 3. Maestro: pedido de entrar no time ----------
const MA = 'term_aaaaaaaa', L2 = 'term_bbbbbbbb', L3 = 'term_cccccccc', OUT = 'term_dddddddd', OLD = '2020-01-01T00:00:00.000Z';
function maestroWorld({ autonomous = false } = {}) {
  const panes = new Map([
    [MA, { id: MA, role: 'maestro', title: 'Maestro', status: 'running', workspaceId: 'ws_1', provider: 'claude' }],
    [L2, { id: L2, role: 'assistant', title: 'Livre 2', titleSource: 'auto', status: 'running', workspaceId: 'ws_1', provider: 'claude', agent: { state: 'idle', at: OLD }, lastOutputAt: OLD }],
    [L3, { id: L3, role: 'assistant', title: 'Livre 3', titleSource: 'auto', status: 'running', workspaceId: 'ws_1', provider: 'claude', agent: { state: 'idle', at: OLD }, lastOutputAt: OLD }],
    [OUT, { id: OUT, role: 'assistant', title: 'Outro projeto', titleSource: 'given', status: 'running', workspaceId: 'ws_2', provider: 'claude', agent: { state: 'idle', at: OLD }, lastOutputAt: OLD }],
  ]);
  const written = [], typedByUser = new Map(), asked = [], teamCalls = [], timers = []; let n = 0;
  const api = {
    get: (id) => panes.get(id) ?? null, peek: (id) => { const p = panes.get(id); if (!p) return null; const { permission, fullAccess, titleSource, ...leve } = p; return leve; } /* mesmo formato do peek real: SEM permission/fullAccess/titleSource (o teto de permissão tem de ler pelo get) */, list: () => [...panes.values()], readOutput: () => '',
    write: (id, d) => { written.push([id, d]); return { ok: true, status: 200 }; },
    setTeamRole: (id, role, opts) => { teamCalls.push([id, role, opts?.announce === true]); const p = panes.get(id); p.role = role ?? 'assistant'; p.joined = role !== null; return { ok: true }; },
    // como terminals.js: só o que o usuário digitou (aqui, registrado à parte do write) conta
    userSaid: (id, needles, within) => { asked.push({ id, needles, within }); return (typedByUser.get(id) ?? []).some((ln) => needles.some((x) => T.mentions(ln, x))); },
  };
  const m = M.createMaestro({ getTerminals: () => api, mcpDir: path.join(tmp, `mcp-${Math.random().toString(16).slice(2)}`), url: 'http://127.0.0.1:4999/mcp', uid: (p) => `${p}_${String(++n).padStart(8, '0')}`, setTimer: (fn) => { timers.push(fn); return { unref() {} }; }, watchTimer: () => ({ unref() {} }) });
  if (autonomous) m.setAutonomous(true);
  const call = (from, name, args = {}, role = 'maestro') => m.rpc({ terminalId: from, role }, { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }).result;
  const say = (id, line) => typedByUser.set(id, [...(typedByUser.get(id) ?? []), line]);
  return { panes, written, asked, teamCalls, m, call, say, text: (r) => r.content[0].text, task: () => m.snapshot().tasks[0] };
}
const JOIN = { pane_id: L2, task: 'revise o rodapé', team_role: 'reviewer' };

test('sem prova do usuário: SEMPRE pendente, mesmo no autônomo; nada muda no terminal livre', () => {
  for (const autonomous of [false, true]) {
    const w = maestroWorld({ autonomous });
    const r = w.call(MA, 'send_task', JOIN); assert.equal(r.isError, undefined, w.text(r));
    assert.match(w.text(r), /AGUARDANDO o usuário permitir que Livre 2 entre no time/);
    assert.equal(w.task().status, 'pending'); assert.equal(w.task().join, 'reviewer'); assert.equal(w.task().authorized, undefined, 'o painel mostra os botões de aprovar');
    assert.deepEqual(w.teamCalls, []); assert.equal(w.written.length, 0, `autônomo=${autonomous}: nada digitado`);
  }
});

test('texto de AGENTE citando o terminal não é prova (só o userSaid conta) e a consulta é no terminal de quem chama, com título e id', () => {
  const w = maestroWorld({ autonomous: true });
  w.written.push([MA, 'usa o Livre 2\r']); // um agente/relatório escreveu isso no terminal do Maestro
  w.call(MA, 'send_task', JOIN);
  assert.equal(w.task().status, 'pending'); assert.deepEqual(w.teamCalls, []);
  assert.deepEqual(w.asked[0], { id: MA, needles: [L2, 'Livre 2'], within: M.USER_ASK_MS });
});

test('com o pedido do usuário e o autônomo LIGADO: entra no time (com aviso) e recebe a tarefa já, com o "Você entrou no time..."', () => {
  const w = maestroWorld({ autonomous: true }); w.say(MA, 'pode usar o livre 2 pra revisar');
  const r = w.call(MA, 'send_task', JOIN);
  assert.match(w.text(r), /Livre 2 entrou no time como reviewer a pedido do usuário e recebeu a tarefa task_/);
  assert.deepEqual(w.teamCalls, [[L2, 'reviewer', true]], 'setTeamRole com announce');
  assert.equal(w.task().status, 'delivered');
  const typed = w.written.filter(([id]) => id === L2).map(([, d]) => d).join('');
  assert.match(typed, /Você entrou no time deste workspace a pedido do usuário/); assert.match(typed, /revise o rodapé/);
});

test('pedido pelo id do terminal também vale; terminal de outro workspace continua inalcançável', () => {
  const w = maestroWorld({ autonomous: true }); w.say(MA, `usa o ${L2} e o ${OUT}`);
  assert.match(w.text(w.call(MA, 'send_task', JOIN)), /entrou no time/);
  const o = w.call(MA, 'send_task', { ...JOIN, pane_id: OUT }); assert.equal(o.isError, true); assert.match(w.text(o), /pane_id inválido/);
});

test('com o pedido do usuário e o autônomo DESLIGADO: fica pendente (marcado como pedido dele) e a aprovação põe no time e entrega', () => {
  const w = maestroWorld(); w.say(MA, 'usa o Livre 2');
  assert.match(w.text(w.call(MA, 'send_task', JOIN)), /AGUARDANDO o usuário permitir/);
  assert.equal(w.task().status, 'pending'); assert.match(w.task().note, /O usuário pediu este terminal/); assert.equal(w.task().authorized, undefined);
  assert.deepEqual(w.teamCalls, []);
  assert.equal(w.m.decide(w.task().id, true).ok, true);
  assert.deepEqual(w.teamCalls, [[L2, 'reviewer', false]]); assert.equal(w.task().status, 'delivered');
});

test('autônomo com pedido, mas o terminal livre ocupado: não entra (nada de entrar e sair) e fica pendente para aprovar', () => {
  const w = maestroWorld({ autonomous: true }); w.say(MA, 'usa o Livre 2');
  Object.assign(w.panes.get(L2), { agent: { state: 'running', at: new Date().toISOString() }, lastOutputAt: new Date().toISOString() });
  const r = w.call(MA, 'send_task', JOIN); assert.match(w.text(r), /AGUARDANDO/);
  assert.deepEqual(w.teamCalls, []); assert.equal(w.task().status, 'pending'); assert.match(w.task().note, /O usuário pediu/);
});

test('o pedido cita OUTRO terminal: não vale para este; título genérico ou repetido só vale pelo id', () => {
  const w = maestroWorld({ autonomous: true }); w.say(MA, 'usa o Livre 3');
  w.call(MA, 'send_task', JOIN); assert.equal(w.task().status, 'pending'); assert.deepEqual(w.teamCalls, []);
  const g = maestroWorld({ autonomous: true }); g.panes.get(L2).title = 'Livre'; g.say(MA, 'abre um terminal livre novo');
  g.call(MA, 'send_task', JOIN); assert.deepEqual(g.asked[0].needles, [L2], 'título genérico não é agulha'); assert.equal(g.task().status, 'pending');
  const d = maestroWorld({ autonomous: true }); d.panes.get(L3).title = 'Livre 2'; d.say(MA, 'usa o Livre 2');
  d.call(MA, 'send_task', JOIN); assert.deepEqual(d.asked[0].needles, [L2], 'dois terminais com o mesmo título: só o id'); assert.equal(d.task().status, 'pending');
});

test('terminal livre que coordena (assistant) também pode pedir outro livre, nunca a si mesmo; sem coordenação ou em chat, a recusa diz o que fazer', () => {
  const w = maestroWorld({ autonomous: true }); w.say(L3, 'usa o Livre 2');
  assert.match(w.text(w.call(L3, 'send_task', JOIN, 'assistant')), /entrou no time/);
  const self = maestroWorld({ autonomous: true }); self.say(L2, 'usa o Livre 2');
  const s = self.call(L2, 'send_task', JOIN, 'assistant'); assert.equal(s.isError, true); assert.match(self.text(s), /peça ao usuário para dizer qual terminal livre usar.*open_agents/);
  const chat = maestroWorld({ autonomous: true }); chat.panes.get(L2).view = 'chat'; chat.say(MA, 'usa o Livre 2');
  const c = chat.call(MA, 'send_task', JOIN); assert.equal(c.isError, true); assert.match(chat.text(c), /open_agents/); assert.deepEqual(chat.teamCalls, []);
  const noMcp = maestroWorld({ autonomous: true }); noMcp.panes.get(L2).provider = 'kimi'; noMcp.say(MA, 'usa o Livre 2');
  const k = noMcp.call(MA, 'send_task', JOIN); assert.equal(k.isError, true, 'IA sem coordenação nunca entra no time'); assert.deepEqual(noMcp.teamCalls, []);
  const b = maestroWorld(); const lp = JSON.parse(b.text(b.call(MA, 'list_panes'))).find((p) => p.pane_id === L2);
  assert.equal(lp.user_terminal, true); assert.equal(lp.can_join, true);
});

// ---------- 4. correções da revisão de segurança ----------
test('BLOQUEADOR 1: título que não veio do usuário (OSC, ai-title, 1ª mensagem) não é prova; dado pelo usuário ou provisório "<Papel> N" vale', () => {
  for (const src of ['osc', 'ai', 'input']) {
    const w = maestroWorld({ autonomous: true }); Object.assign(w.panes.get(L2), { title: 'Revisar rodape', titleSource: src }); w.say(MA, 'usa o Revisar rodape');
    w.call(MA, 'send_task', JOIN); assert.deepEqual(w.asked[0].needles, [L2], `${src}: só o id`); assert.equal(w.task().status, 'pending'); assert.deepEqual(w.teamCalls, []);
  }
  const g = maestroWorld({ autonomous: true }); Object.assign(g.panes.get(L2), { title: 'Revisar rodape', titleSource: 'given' }); g.say(MA, 'usa o Revisar rodape');
  assert.match(g.text(g.call(MA, 'send_task', JOIN)), /entrou no time/, 'nome dado pelo usuário vale');
  const a = maestroWorld({ autonomous: true }); Object.assign(a.panes.get(L2), { title: 'Revisar rodape', titleSource: 'auto' }); a.say(MA, 'usa o Revisar rodape');
  a.call(MA, 'send_task', JOIN); assert.deepEqual(a.asked[0].needles, [L2], "'auto' fora do formato \"<Papel> N\" não vale");
  const sem = maestroWorld({ autonomous: true }); delete sem.panes.get(L2).titleSource; sem.say(MA, 'usa o Livre 2');
  sem.call(MA, 'send_task', JOIN); assert.deepEqual(sem.asked[0].needles, [L2], 'origem desconhecida: só o id');
});

test('BLOQUEADOR 1 (terminais reais): título posto por OSC vira titleSource "osc" no describe e, com o Maestro real, não prova o pedido', async () => {
  const w = termWorld();
  const ma = (await w.mgr.create({ role: 'maestro' })).session.id; w.spawned[0].feed('pronto');
  const free = (await w.mgr.create({ role: 'assistant' })).session.id; w.spawned[1].feed('pronto');
  assert.equal(w.mgr.get(free).titleSource, 'auto'); assert.match(w.mgr.get(free).title, /^\p{L}+ \d+$/u);
  w.spawned[1].feed('\x1b]0;Revisar rodape\x07ok');
  assert.equal(w.mgr.get(free).title, 'Revisar rodape'); assert.equal(w.mgr.get(free).titleSource, 'osc', 'nome vindo do agente');
  // o Maestro vê o título e a origem como o describe real os dá
  const v = maestroWorld({ autonomous: true }), real = w.mgr.get(free); Object.assign(v.panes.get(L2), { title: real.title, titleSource: real.titleSource }); v.say(MA, 'usa o Revisar rodape');
  v.call(MA, 'send_task', JOIN); assert.deepEqual(v.asked[0].needles, [L2], 'o título OSC nunca vira agulha'); assert.equal(v.task().status, 'pending'); assert.deepEqual(v.teamCalls, []);
  w.spawned[0].exit(0); w.spawned[1].exit(0);
});

test('BLOQUEADOR 2: no autônomo com pedido, terminal do usuário com bypass ou acesso total só entra com aprovação se quem pede não tem acesso total', () => {
  for (const extra of [{ permission: 'bypass' }, { fullAccess: true }, { permission: 'acceptEdits' }]) {
    const w = maestroWorld({ autonomous: true }); Object.assign(w.panes.get(L2), extra); w.say(MA, 'usa o Livre 2');
    assert.match(w.text(w.call(MA, 'send_task', JOIN)), /AGUARDANDO/); assert.deepEqual(w.teamCalls, [], JSON.stringify(extra));
    assert.equal(w.task().status, 'pending'); assert.match(w.task().note, /permissões acima/);
    assert.equal(w.m.decide(w.task().id, true).ok, true, 'o usuário aprova e entra'); assert.deepEqual(w.teamCalls, [[L2, 'reviewer', false]]);
  }
  const top = maestroWorld({ autonomous: true }); top.panes.get(MA).permission = 'bypass'; Object.assign(top.panes.get(L2), { permission: 'bypass' });
  top.say(MA, 'usa o Livre 2'); assert.match(top.text(top.call(MA, 'send_task', JOIN)), /entrou no time/, 'Maestro com acesso total: mesmo teto do open_agents');
});

test('OPCIONAL 3: menção negada não é pedido ("não", "nao", "nunca", "sem" até 3 palavras antes); "no" (contração) não nega', () => {
  for (const neg of ['não use o Livre 2', 'nao mexe no Livre 2', 'nunca chame o Livre 2', 'faz sem o Livre 2', 'NÃO coloca o Livre 2'])
    assert.equal(T.mentions(neg, 'Livre 2'), false, neg);
  for (const yes of ['manda no Livre 2', 'não quero esperar, usa o Livre 2', 'não sei se dá, mas ok usa o Livre 2']) assert.equal(T.mentions(yes, 'Livre 2'), true, yes);
  assert.equal(T.mentions('não use o Livre 3, use o Livre 2', 'Livre 2'), true, 'a 2ª menção não é negada');
  assert.equal(T.mentions('não, espera: coloca o terminal Livre 2', 'Livre 2'), true, 'negação a mais de 3 palavras não conta');
  const w = maestroWorld({ autonomous: true }); w.say(MA, 'não usa o Livre 2'); w.call(MA, 'send_task', JOIN);
  assert.equal(w.task().status, 'pending'); assert.deepEqual(w.teamCalls, []);
});

test('OPCIONAL 4: ESC cortado entre dois POSTs é completado no próximo; resposta OSC (BEL ou ST, mesmo partida) é consumida inteira', () => {
  let r = T.feedUserKeys('usa o Liv\x1b'); assert.equal(r.state.esc, '\x1b');
  r = T.feedUserKeys('[Are 2\r', r.state); assert.deepEqual(r.lines, ['usa o Livre 2'], 'seta para cima partida não vira "[A"');
  r = T.feedUserKeys('a\x1b[1;'); r = T.feedUserKeys('5Cb\r', r.state); assert.deepEqual(r.lines, ['ab']);
  r = T.feedUserKeys('a\x1bO'); r = T.feedUserKeys('Pb\r', r.state); assert.deepEqual(r.lines, ['ab'], 'SS3 partido');
  assert.deepEqual(T.feedUserKeys('x\x1b]11;rgb:0000/0000/0000\x07y\r').lines, ['xy'], 'OSC com BEL');
  assert.deepEqual(T.feedUserKeys('x\x1b]10;rgb:ffff/ffff/ffff\x1b\\y\r').lines, ['xy'], 'OSC com ST');
  r = T.feedUserKeys('x\x1b]11;rgb:00'); assert.equal(r.state.osc, true); r = T.feedUserKeys('00/0000\x1b', r.state); r = T.feedUserKeys('\\y\r', r.state); assert.deepEqual(r.lines, ['xy'], 'OSC partido, ST partido');
  r = T.feedUserKeys('\x1b]' + 'z'.repeat(5000) + 'livre\r'); assert.equal(r.state.osc, false, 'OSC sem fim não prende a entrada para sempre');
  r = T.feedUserKeys('\x1b'); r = T.feedUserKeys('\x1b', r.state); assert.ok(r.state.esc.length <= 2);
});
