// IA sem hooks (Copilot): o ícone do terminal passa a "executando" quando o Maestro entrega a tarefa e a "concluído" no report_done (noteHook); a invalidação por saída nova (8 s) não é coberta aqui.
// PTY SIMULADO, banco em memória.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';

const tmp = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'orch-hookless-done-')));
process.env.ORCH_DATA_DIR = path.join(tmp, 'data');
const T = await import('../terminals.js');
const P = await import('../providers/index.js');
const { paneState } = await import('../../client/src/env-view.js');
after(() => fs.rmSync(tmp, { recursive: true, force: true }));

const spawned = [];
function world() {
  let pid = 1_970_000_000, n = 0;
  const lib = { spawn(file, args, opts) { const p = { pid: ++pid, file, args, opts, onData(cb) { p.dataCb = cb; }, onExit(cb) { p.exitCb = cb; }, write() {}, resize() {}, exit(code = 0) { p.exitCb({ exitCode: code }); } }; spawned.push(p); return p; } };
  const wsDir = path.join(tmp, `ws${Math.random().toString(16).slice(2)}`); fs.mkdirSync(wsDir, { recursive: true });
  const db = { settings: { activeWorkspaceId: 'ws1' }, workspaces: [{ id: 'ws1', name: 'W', path: wsDir }], worktrees: [], topics: [] };
  const resolveCommands = Object.fromEntries(P.providerIds().map((id) => [id, () => ({ file: `/fake/${id}`, args: [], viaShell: false })]));
  return T.createTerminalManager({ db, ptyLib: lib, resolveCommand: resolveCommands.claude, resolveCommands, killTree: () => {}, waitFor: () => true, newSessionId: () => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`,
    mcp: null, track: () => ({ release() {} }), inspectConfig: async () => [], sweepMs: 0, usage: { read: () => null, has: () => false, forget() {} }, transcriptExists: () => false, persist: () => {} });
}

test('Copilot: tarefa entregue = executando; report_done = concluído (verde) em vez de só ocioso', async () => {
  const m = world(); const a = await m.create({ role: 'assistant', provider: 'copilot', title: 'Copilot' });
  assert.equal(a.status, 201);
  const id = a.session.id, state = () => paneState(m.get(id));
  assert.equal(state(), 'idle', 'terminal aberto sem atividade');
  m.noteHook(id, 'UserPromptSubmit'); assert.equal(m.get(id).agent.state, 'running'); assert.equal(state(), 'working');
  m.noteHook(id, 'Stop'); assert.equal(m.get(id).agent.state, 'completed'); assert.equal(state(), 'done');
});

test('Copilot: leitor do estado pelo terminal (OSC 7501 app=copilot): idle, working, done, bloqueado, sequência cortada e outro app ignorado', async () => {
  const { copilotOscState: osc } = await import('../providers/copilot.js');
  const seq = (st, app = 'copilot') => `\x1b]7501;state=${st}:app=${app}\x07`;
  assert.equal(osc(`x${seq('idle')}y`).state, 'idle');
  assert.equal(osc(seq('working')).state, 'running');
  assert.equal(osc(seq('working') + seq('done')).state, 'completed', 'vale o último');
  assert.equal(osc(seq('blocked')).state, 'waiting');
  assert.equal(osc(seq('error')).state, 'error');
  assert.equal(osc(seq('inventado')).state, null, 'estado desconhecido é ignorado');
  assert.equal(osc(seq('done', 'codex')).state, null, 'sequência de outro app não vale');
  const first = osc('abc\x1b]7501;state=do'), second = osc('ne:app=copilot\x07', first.carry);
  assert.equal(first.state, null); assert.equal(second.state, 'completed', 'sequência cortada entre dois pedaços');
});

test('Copilot: o próprio terminal anuncia o estado (OSC) e o ícone segue: executando, concluído, e idle depois do report_done não apaga o verde', async () => {
  const m = world(); const a = await m.create({ role: 'assistant', provider: 'copilot', title: 'Copilot' });
  const id = a.session.id, p = spawned.at(-1), say = (st) => p.dataCb(`\x1b]7501;state=${st}:app=copilot\x07`);
  say('working'); assert.equal(paneState(m.get(id)), 'working');
  say('done'); assert.equal(paneState(m.get(id)), 'done');
  say('idle'); assert.equal(paneState(m.get(id)), 'idle', 'sem report_done, idle do terminal vale');
  say('working'); m.noteHook(id, 'Stop'); say('idle'); assert.equal(paneState(m.get(id)), 'done', 'concluído pelo report_done não é apagado pelo idle seguinte');
  say('working'); assert.equal(paneState(m.get(id)), 'working', 'nova resposta volta a executando');
});

test('o verde de "concluído" some da tela depois de um tempo (vira ocioso); o Maestro continua vendo o estado cru', async () => {
  const m = world(); const a = await m.create({ role: 'assistant', provider: 'copilot', title: 'Copilot' });
  const id = a.session.id; m.noteHook(id, 'UserPromptSubmit'); m.noteHook(id, 'Stop');
  assert.equal(paneState(m.get(id)), 'done', 'recém concluído: verde');
  const real = Date.now; Date.now = () => real() + 119_000;
  try { assert.equal(paneState(m.get(id)), 'done', 'ainda dentro da janela'); } finally { Date.now = real; }
  Date.now = () => real() + 121_000;
  try {
    assert.equal(m.get(id).agent.state, 'idle'); assert.equal(paneState(m.get(id)), 'idle', 'passou da janela: ocioso');
    assert.equal(m.peek(id).agent.state, 'completed', 'o Maestro usa o estado cru (a confirmação de entrega não vê o "tempo" como reação do agente)');
  } finally { Date.now = real; }
  m.noteHook(id, 'UserPromptSubmit'); assert.equal(paneState(m.get(id)), 'working', 'voltar a trabalhar continua funcionando');
});
