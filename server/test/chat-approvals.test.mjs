// Modo chat: pedidos de permissão, perguntas e planos pelo hook http (chat-approvals.js). Cliente HTTP falso no lugar da CLI; nenhuma CLI real.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import express from 'express';
import { createApprovals, setupAgentHook, chatHooksJson, writeHooksPlugin, sessionGrant, MAX_OPEN, MAX_BODY, HOOK_ENV } from '../chat-approvals.js';

const SID = '11111111-2222-3333-4444-555555555555', SID2 = '22222222-2222-3333-4444-555555555555', CWD = path.join(os.tmpdir(), 'proj');
async function world() {
  const panes = { term_a: { id: 'term_a', status: 'running', view: 'chat', chat: 'full', claudeSessionId: SID, cwd: CWD }, term_b: { id: 'term_b', status: 'running', view: 'chat', chat: 'full', claudeSessionId: SID2, cwd: CWD } };
  const changes = [], events = [], ap = createApprovals({ paneOf: (id) => panes[id] ?? null, onChange: (id) => changes.push(id), onEvent: (id, ev) => events.push(`${id}:${ev}`) });
  const app = express(); setupAgentHook(app, { approvals: ap, express }); const srv = await new Promise((r) => { const s = app.listen(0, '127.0.0.1', () => r(s)); }); const port = srv.address().port;
  const ta = ap.issue('term_a'), tb = ap.issue('term_b');
  const post = (body, { token = ta, headers = {}, raw = null, method = 'POST' } = {}) => { const data = raw ?? JSON.stringify(body); let req; const done = new Promise((resolve) => { req = http.request({ host: '127.0.0.1', port, path: '/agent-hook', method, headers: { 'content-type': 'application/json', ...(method === 'POST' ? { 'content-length': Buffer.byteLength(data) } : {}), ...(token ? { authorization: `Bearer ${token}` } : {}), ...headers } }, (res) => { let b = ''; res.on('data', (c) => { b += c; }); res.on('end', () => resolve({ status: res.statusCode, body: b ? JSON.parse(b) : null })); }); req.on('error', () => resolve({ status: 0 })); req.end(method === 'POST' ? data : undefined); }); return { done, abort: () => req.destroy() }; };
  const perm = (tool_name, tool_input, o = {}) => ({ hook_event_name: 'PermissionRequest', session_id: SID, tool_name, tool_input, permission_mode: 'default', ...o });
  const until = async (f, ms = 3000) => { const t = Date.now(); while (Date.now() - t < ms) { if (f()) return true; await new Promise((r) => setTimeout(r, 10)); } return false; };
  const ask = async (body, opt) => { const before = ap.list('term_a').length + ap.list('term_b').length, p = post(body, opt); assert.ok(await until(() => ap.list('term_a').length + ap.list('term_b').length > before), 'o pedido não abriu'); return p; };
  return { panes, ap, post, perm, ask, until, ta, tb, changes, events, close: () => { ap.closeAll(); srv.closeAllConnections(); return new Promise((r) => srv.close(r)); } };
}
const decision = (r) => r.body.hookSpecificOutput.decision;
const run = (name, fn) => test(name, async () => { const w = await world(); try { await fn(w); } finally { await w.close(); } });

run('permitir e negar: a resposta vai na conexão DAQUELE pedido; permissão nunca leva updatedInput', async (w) => {
  const p = await w.ask(w.perm('Bash', { command: 'mkdir x' })); const [r] = w.ap.list('term_a'); assert.equal(r.subject, 'mkdir x'); assert.equal(w.ap.hasOpen('term_a'), true); assert.ok(w.ap.openedAt('term_a'));
  assert.equal(w.ap.decide('term_a', r.id, { decision: 'allow' }).ok, true); const a = await p.done; assert.equal(a.status, 200); assert.deepEqual(decision(a), { behavior: 'allow' }); assert.equal(a.body.hookSpecificOutput.hookEventName, 'PermissionRequest');
  const q = await w.ask(w.perm('Bash', { command: 'rm -rf y' })); const r2 = w.ap.list('term_a').find((x) => x.subject === 'rm -rf y'); w.ap.decide('term_a', r2.id, { decision: 'deny', message: 'faça  de outro\u0007 jeito' }); assert.deepEqual(decision(await q.done), { behavior: 'deny', message: 'faça  de outro jeito' });
});

run('dois pedidos idênticos ao mesmo tempo nunca se cruzam, e um terminal não responde o do outro', async (w) => {
  const p1 = await w.ask(w.perm('Bash', { command: 'ls' })), p2 = await w.ask(w.perm('Bash', { command: 'ls' })); const [a, b] = w.ap.list('term_a'); assert.notEqual(a.id, b.id);
  assert.equal(w.ap.decide('term_b', a.id, { decision: 'allow' }).status, 404); assert.equal(w.ap.decide('term_a', 'req_inexistente', { decision: 'allow' }).status, 404);
  w.ap.decide('term_a', b.id, { decision: 'deny' }); w.ap.decide('term_a', a.id, { decision: 'allow' }); assert.equal(decision(await p1.done).behavior, 'allow'); assert.equal(decision(await p2.done).behavior, 'deny');
});

run('resposta dupla não existe: o segundo clique é 409 (ou 404 se o cartão já saiu) e não muda nada', async (w) => {
  const p = await w.ask(w.perm('Bash', { command: 'ls' })); const [r] = w.ap.list('term_a'); w.ap.decide('term_a', r.id, { decision: 'allow' }); const again = w.ap.decide('term_a', r.id, { decision: 'deny' }); assert.equal(again.status, 409); assert.equal(again.code, 'request_closed'); assert.equal(decision(await p.done).behavior, 'allow');
});

run('na dúvida, 204 sem decisão: visão terminal, IA sem chat, outra sessão, processo encerrado, evento estranho, ferramenta sem dado, corpo ruim', async (w) => {
  const no = async (body, o) => { const r = await w.post(body, o).done; assert.equal(r.status, 204, JSON.stringify(body).slice(0, 80)); assert.equal(w.ap.list('term_a').length, 0); };
  w.panes.term_a.view = 'terminal'; await no(w.perm('Bash', { command: 'ls' })); w.panes.term_a.view = 'chat';
  w.panes.term_a.chat = 'none'; await no(w.perm('Bash', { command: 'ls' })); w.panes.term_a.chat = 'full'; w.panes.term_a.status = 'exited'; await no(w.perm('Bash', { command: 'ls' })); w.panes.term_a.status = 'running';
  await no({ hook_event_name: 'Novo', session_id: SID }); await no(w.perm(7, {})); await no([]); await no(null); await no(null, { raw: '{quebrado' });
  await no(w.perm('AskUserQuestion', { questions: 'x' })); await no(w.perm('ExitPlanMode', { plan: '' })); await no(w.perm('Write', { file_path: 'f', content: 'x'.repeat(MAX_BODY + 10) }));
});

run('quem pode bater na rota: token deste terminal, Host local, nada de navegador, só POST', async (w) => {
  assert.equal((await w.post(w.perm('Bash', { command: 'ls' }), { token: null }).done).status, 401); assert.equal((await w.post(w.perm('Bash', { command: 'ls' }), { token: 'a'.repeat(48) }).done).status, 401);
  assert.equal((await w.post(w.perm('Bash', { command: 'ls' }), { token: w.tb }).done).status, 204, 'token de outro terminal: a sessão não é a dele');
  for (const h of [{ origin: 'http://127.0.0.1:4317' }, { origin: 'null' }, { 'sec-fetch-site': 'same-origin' }, { host: 'evil.example' }]) assert.equal((await w.post(w.perm('Bash', { command: 'ls' }), { headers: h }).done).status, 403, JSON.stringify(h));
  assert.equal((await w.post(null, { method: 'GET' }).done).status, 405); w.ap.revoke('term_a'); assert.equal((await w.post(w.perm('Bash', { command: 'ls' })).done).status, 401, 'terminal que acabou');
});

run('a CLI desistiu (conexão caiu), o terminal respondeu primeiro ou a vez acabou: o cartão sai SEM decisão', async (w) => {
  const p = await w.ask(w.perm('Bash', { command: 'a' })); p.abort(); assert.ok(await w.until(() => w.ap.list('term_a').length === 0));
  const q = await w.ask(w.perm('Bash', { command: 'b', description: 'x' })); await w.post({ hook_event_name: 'PostToolUse', session_id: SID, tool_name: 'Bash', tool_input: { description: 'x', command: 'b' }, tool_use_id: 't' }).done; assert.equal((await q.done).status, 204); assert.equal(w.ap.list('term_a').length, 0);
  const keep = await w.ask(w.perm('Bash', { command: 'c' })); await w.post({ hook_event_name: 'PostToolUse', session_id: SID, tool_name: 'Bash', tool_input: { command: 'outro' } }).done; assert.equal(w.ap.list('term_a').length, 1, 'outra ferramenta não tira o cartão');
  await w.post({ hook_event_name: 'Stop', session_id: SID, agent_id: 'ajudante' }).done; assert.equal(w.ap.list('term_a').length, 1, 'fim de um ajudante não é o fim da conversa');
  await w.post({ hook_event_name: 'Stop', session_id: SID }).done; assert.equal((await keep.done).status, 204);
  const r = await w.ask(w.perm('Bash', { command: 'd' })); w.ap.release('term_a'); assert.equal((await r.done).status, 204, 'ir para o terminal solta sem decidir'); const e = await w.ask(w.perm('Bash', { command: 'e' })); w.ap.closeAll(); assert.equal((await e.done).status, 204, 'fechar o FORGE não decide');
  assert.ok(w.events.includes('term_a:Stop') && w.events.includes('term_a:PostToolUse'));
});

run('teto de pedidos abertos: o excedente vai para o terminal', async (w) => {
  for (let k = 0; k < MAX_OPEN; k++) await w.ask(w.perm('Bash', { command: `c${k}` })); assert.equal((await w.post(w.perm('Bash', { command: 'mais um' })).done).status, 204); assert.equal(w.ap.list('term_a').length, MAX_OPEN);
});

run('pergunta: respostas por índice, com "outra", múltipla escolha; as perguntas voltam idênticas', async (w) => {
  const questions = [{ question: 'Qual cor?', header: 'Cor', options: [{ label: 'Vermelho', description: 'd' }, { label: 'Azul' }], multiSelect: false, extra: 1 }, { question: '__proto__', header: 'H', options: [{ label: 'A' }, { label: 'B' }, { label: 'C' }], multiSelect: true }];
  const p = await w.ask(w.perm('AskUserQuestion', { questions, metadata: { x: 1 } })); const [r] = w.ap.list('term_a'); assert.equal(r.kind, 'question'); assert.equal(r.canAllowSession, false);
  const bad = (answers) => { const x = w.ap.decide('term_a', r.id, { answers }); assert.equal(x.status, 400, JSON.stringify(answers)); };
  for (const a of [undefined, [], [{ options: [1] }], [{ options: [2] }, { options: [0] }], [{ options: [-1] }, { options: [0] }], [{ options: ['0'] }, { options: [0] }], [{ options: [0, 1] }, { options: [0] }], [{ options: [0], other: 'x' }, { options: [0] }], [{ options: [] }, { options: [0] }], [{ options: [0] }, { options: [1, 1] }], [null, null]]) bad(a);
  assert.equal(w.ap.decide('term_a', r.id, { decision: 'allow_session' }).status, 400);
  assert.equal(w.ap.decide('term_a', r.id, { answers: [{ options: [], other: 'Verde\u001b[31m' }, { options: [2, 0], other: 'D' }] }).ok, true); const d = decision(await p.done);
  assert.equal(d.behavior, 'allow'); assert.deepEqual(d.updatedInput.questions, questions); assert.deepEqual(d.updatedInput.metadata, { x: 1 }); assert.equal(d.updatedInput.answers['Qual cor?'], 'Verde[31m'); assert.equal(Object.getOwnPropertyDescriptor(d.updatedInput.answers, '__proto__').value, 'A, C, D');
});

run('plano: aprovar ecoa o input; pedir mudança é negar com o texto', async (w) => {
  const input = { plan: '# Plano\n1. x', planFilePath: 'C:/p.md' }; const p = await w.ask(w.perm('ExitPlanMode', input)); let [r] = w.ap.list('term_a'); assert.equal(r.kind, 'plan'); assert.equal(r.plan, input.plan); w.ap.decide('term_a', r.id, { decision: 'allow' }); assert.deepEqual(decision(await p.done), { behavior: 'allow', updatedInput: input });
  const q = await w.ask(w.perm('ExitPlanMode', input)); [r] = w.ap.list('term_a'); w.ap.decide('term_a', r.id, { decision: 'deny', message: 'sem o passo 1' }); assert.deepEqual(decision(await q.done), { behavior: 'deny', message: 'sem o passo 1' });
  assert.equal((await w.post(w.perm('ExitPlanMode', { plan: 5 })).done).status, 204);
});

test('"permitir nesta conversa": só sugestões da CLI, só em memória, nunca acesso total nem regra aberta', () => {
  const inside = path.join(CWD, 'sub');
  assert.deepEqual(sessionGrant([{ type: 'addRules', behavior: 'allow', rules: [{ toolName: 'Bash', ruleContent: 'npm test' }], destination: 'userSettings' }], { cwd: CWD, tool: 'Bash' }).updates, [{ type: 'addRules', rules: [{ toolName: 'Bash', ruleContent: 'npm test' }], behavior: 'allow', destination: 'session' }]);
  assert.deepEqual(sessionGrant([{ type: 'setMode', mode: 'acceptEdits', destination: 'projectSettings' }], { cwd: CWD, tool: 'Write' }).updates, [{ type: 'setMode', mode: 'acceptEdits', destination: 'session' }]);
  assert.equal(sessionGrant([{ type: 'addDirectories', directories: [CWD, inside] }], { cwd: CWD, tool: 'Bash' }).updates[0].destination, 'session');
  for (const bad of [[{ type: 'setMode', mode: 'bypassPermissions' }], [{ type: 'setMode', mode: 'auto' }], [{ type: 'setMode', mode: 'acceptEdits' }], [{ type: 'addRules', behavior: 'allow', rules: [{ toolName: 'Bash' }] }], [{ type: 'addRules', behavior: 'allow', rules: [{ toolName: 'Write', ruleContent: 'x' }] }], [{ type: 'addRules', behavior: 'allow', rules: [{ toolName: 'Bash', ruleContent: 'a' }, { toolName: 'Bash' }] }], [{ type: 'addRules', behavior: 'deny', rules: [{ toolName: 'Bash', ruleContent: 'x' }] }], [{ type: 'replaceRules' }], [{ type: 'addDirectories', directories: [path.dirname(CWD)] }], [{ type: 'addDirectories', directories: [CWD, `${CWD}x`] }], [], null, 'x', [null, 7]]) assert.equal(sessionGrant(bad, { cwd: CWD, tool: 'Bash' }), null, JSON.stringify(bad));
});

run('permitir nesta conversa pela rota, e grande demais não pode ser aprovado', async (w) => {
  const p = await w.ask(w.perm('Write', { file_path: 'f', content: 'x' }, { permission_suggestions: [{ type: 'setMode', mode: 'acceptEdits', destination: 'session' }] })); const [r] = w.ap.list('term_a'); assert.equal(r.canAllowSession, true); assert.match(r.sessionText, /nesta conversa/); w.ap.decide('term_a', r.id, { decision: 'allow_session' }); assert.deepEqual(decision(await p.done).updatedPermissions, [{ type: 'setMode', mode: 'acceptEdits', destination: 'session' }]);
  await w.ask(w.perm('Bash', { command: 'a'.repeat(9000) })); const [b] = w.ap.list('term_a'); assert.equal(b.canAllow, false); assert.equal(w.ap.decide('term_a', b.id, { decision: 'allow' }).code, 'too_large'); assert.equal(w.ap.decide('term_a', b.id, { decision: 'allow_session' }).status, 409); assert.equal(w.ap.decide('term_a', b.id, { decision: 'x' }).status, 400); assert.equal(w.ap.decide('term_a', b.id, { decision: 'deny', message: 'x'.repeat(2001) }).status, 400); assert.equal(w.ap.decide('term_a', b.id, { decision: 'deny' }).ok, true);
});

test('hooks.json: só http para o próprio FORGE, token por variável, sem bloquear a CLI se o FORGE não responder; SessionStart fica de fora (não chega por http)', () => {
  const { hooks } = chatHooksJson('http://127.0.0.1:1/agent-hook'); assert.equal(hooks.SessionStart, undefined); assert.equal(hooks.PreToolUse, undefined);
  for (const [ev, [{ hooks: [h] }]] of Object.entries(hooks)) { assert.equal(h.type, 'http', ev); assert.equal(h.onFailure, 'continue'); assert.deepEqual(h.allowedEnvVars, [HOOK_ENV]); assert.equal(h.headers.Authorization, `Bearer $${HOOK_ENV}`); assert.ok(ev === 'PermissionRequest' ? h.timeout === 3600 : h.timeout <= 5); }
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'orch-chat-pl-')); try { const d = path.join(dir, 'p'); assert.equal(writeHooksPlugin(d, 'http://127.0.0.1:1/agent-hook'), d); assert.equal(writeHooksPlugin(d, 'http://127.0.0.1:2/agent-hook'), d); assert.match(fs.readFileSync(path.join(d, 'hooks', 'hooks.json'), 'utf8'), /127\.0\.0\.1:2/); assert.ok(!/[0-9a-f]{48}/.test(fs.readFileSync(path.join(d, 'hooks', 'hooks.json'), 'utf8')), 'nenhum token em disco'); fs.writeFileSync(path.join(dir, 'arq'), ''); assert.equal(writeHooksPlugin(path.join(dir, 'arq', 'x'), 'u'), null); } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

run('a CLI mudou de sessão (/clear no terminal): nenhum cartão a mais, os abertos são soltos, e o chat fica sabendo', async (w) => {
  const p = await w.ask(w.perm('Bash', { command: 'a' })); await w.post(w.perm('Bash', { command: 'b' }, { session_id: 'lixo' })).done; assert.equal(w.ap.strayed('term_a'), false);
  assert.equal((await w.post({ hook_event_name: 'UserPromptSubmit', session_id: '33333333-2222-3333-4444-555555555555' }).done).status, 204); assert.equal(w.ap.strayed('term_a'), true); assert.equal((await p.done).status, 204); assert.equal((await w.post(w.perm('Bash', { command: 'c' })).done).status, 204); assert.equal(w.ap.list('term_a').length, 0); assert.equal(w.ap.strayed('term_b'), false);
});

run('token conferido ANTES de ler o corpo: sem token, um corpo gigante ou quebrado dá 401', async (w) => { for (const raw of ['{quebrado', 'x'.repeat(MAX_BODY + 10)]) assert.ok([401, 0].includes((await w.post(null, { token: null, raw }).done).status)); });

run('pergunta respondida no terminal: o PostToolUse volta com as respostas e mesmo assim o cartão sai', async (w) => {
  const questions = [{ question: 'Q?', options: [{ label: 'A' }] }], p = await w.ask(w.perm('AskUserQuestion', { questions })); await w.post({ hook_event_name: 'PostToolUse', session_id: SID, tool_name: 'AskUserQuestion', tool_input: { questions, answers: { 'Q?': 'A' } } }).done; assert.equal((await p.done).status, 204); assert.equal(w.ap.list('term_a').length, 0);
});

run('Esc que corta uma ferramenta não vira "voltou a trabalhar"', async (w) => { await w.post({ hook_event_name: 'PostToolUseFailure', session_id: SID, tool_name: 'Bash', tool_input: {}, is_interrupt: true }).done; assert.deepEqual(w.events, []); await w.post({ hook_event_name: 'PostToolUseFailure', session_id: SID, tool_name: 'Bash', tool_input: {} }).done; assert.deepEqual(w.events, ['term_a:PostToolUseFailure']); });

test('sem token de sessão (servidor aberto num navegador): as permissões ficam no terminal', async () => {
  const ap = createApprovals({ paneOf: () => ({ id: 't', status: 'running', view: 'chat', chat: 'full', claudeSessionId: SID, cwd: CWD }), enabled: () => false }), token = ap.issue('t'); let code = 0;
  ap.handle({ headers: { authorization: 'Bearer ' + token }, body: { hook_event_name: 'PermissionRequest', session_id: SID, tool_name: 'Bash', tool_input: { command: 'x' } } }, { status(c) { code = c; return this; }, end() {}, on() {} }); assert.equal(code, 204); assert.equal(ap.list('t').length, 0);
});
