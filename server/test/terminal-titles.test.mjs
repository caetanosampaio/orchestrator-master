// Nome dos terminais (terminal-titles.js + terminals.js): provisório único, assunto da conversa (1ª mensagem, título OSC, ai-title), nome dado preservado,
// persistência no registro e na restauração. PTY e leitor de transcript SIMULADOS, banco em memória e ORCH_DATA_DIR temporário: nenhuma CLI real é iniciada.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';

const tmp = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'orch-titles-')));
process.env.ORCH_DATA_DIR = path.join(tmp, 'data');
const T = await import('../terminals.js');
const N = await import('../terminal-titles.js');
const { createUsageReader } = await import('../terminal-usage.js');
after(() => { fs.rmSync(tmp, { recursive: true, force: true }); });

const wsDir = path.join(tmp, 'ws'); fs.mkdirSync(wsDir);
const uuid = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const flush = () => new Promise((r) => setImmediate(r));

function fakePty() {
  const spawned = []; let pid = 1_900_000_000;
  const lib = { spawn(file, args, opts) {
    const p = { pid: ++pid, file, args, opts, written: [], dataCb: null, exitCb: null, onData(cb) { p.dataCb = cb; }, onExit(cb) { p.exitCb = cb; }, write(d) { p.written.push(d); }, resize() {}, kill() {}, emit(d) { p.dataCb(d); }, exit(code = 0) { p.exitCb({ exitCode: code }); } };
    spawned.push(p); return p;
  } };
  return { lib, spawned };
}
function world({ db = null, names = new Map() } = {}) {
  const f = fakePty(); let n = 0; const transcripts = new Set(), persisted = { n: 0 };
  const theDb = db ?? { settings: { activeWorkspaceId: 'ws' }, workspaces: [{ id: 'ws', name: 'ws', path: wsDir }], worktrees: [] };
  const mgr = T.createTerminalManager({
    db: theDb, ptyLib: f.lib, resolveCommand: () => ({ file: 'C:/fake/claude.exe', args: [], viaShell: false }), killTree: () => {}, waitFor: () => true,
    newSessionId: () => uuid(++n), mcp: null, track: () => ({ release() {} }), inspectConfig: async () => [],
    usage: { read: () => null, titles: (id) => names.get(id) ?? null, has: (id) => transcripts.has(id), forget() {} },
    persist: () => { persisted.n++; },
  });
  return { f, db: theDb, mgr, transcripts, names, persisted };
}
const titleOf = (w, id) => w.mgr.get(id).title;
const recOf = (w, id) => w.db.terminalSessions.find((r) => r.terminalId === id);

// ---------- funções puras ----------
test('provisório: menor número livre por papel, sem repetir', () => {
  assert.equal(N.provisionalTitle('Livre', []), 'Livre 1');
  assert.equal(N.provisionalTitle('Livre', ['Livre 1', 'Construtor 2']), 'Livre 2');
  assert.equal(N.provisionalTitle('Livre', ['Livre 1', 'Livre 3']), 'Livre 2');
  assert.equal(N.provisionalTitle('Livre', ['Livre 10', 'Livre 1x', 'Fixar bug']), 'Livre 1');
});

test('assunto da 1ª mensagem: envelope do Maestro, comandos e cumprimentos fora; corte em palavra inteira', () => {
  assert.equal(N.subjectFromMessage('fixar bug de tokens no ferreiro. Depois rode os testes'), 'Fixar bug de tokens no ferreiro');
  assert.equal(N.subjectFromMessage('[Tarefa task_bf26fc93 do maestro] Corrigir o nome dos terminais livres (Ao terminar, chame a ferramenta report_done com task_id x)'), 'Corrigir o nome dos terminais livres');
  assert.equal(N.subjectFromMessage('/model opus'), '');
  assert.equal(N.subjectFromMessage('oi'), '');
  assert.equal(N.subjectFromMessage('???'), '');
  const long = N.subjectFromMessage('implementar a sincronizacao completa das contas entre todos os dispositivos do usuario');
  assert.ok(long.length <= N.MAX_TITLE, long); assert.ok(!/\s$/.test(long)); assert.ok('implementar a sincronizacao completa das contas'.toLowerCase().startsWith(long.toLowerCase()), long);
});

test('saneamento: segredos, caminhos, URLs, ANSI e metacaracteres de shell nunca chegam ao nome', () => {
  const t = N.cleanSubject('usar a chave sk-ant-abcdefghijklmnopqrstuvwx no deploy');
  assert.ok(!/sk-ant|abcdefghij/.test(t), t); assert.ok(!/segredo/.test(t), t);
  assert.equal(N.subjectFromMessage('olhar o arquivo C:\\Users\\fulano\\secreto\\a.txt agora por favor'), 'Olhar o arquivo agora por favor');
  assert.equal(N.cleanSubject('ver https://x.com/a?token=abc123456789 & "rodar" | %PATH%'), 'Ver rodar PATH');
  assert.equal(N.cleanSubject('\x1b[31mvermelho\x1b[0m e azul'), 'Vermelho e azul');
});

test('título OSC: genéricos (nome da IA, provisório, nome dado pelo FORGE, estado) são ignorados', () => {
  const o = { ignore: ['Livre 1', 'Claude Code'], roleLabels: ['Livre', 'Construtor'] };
  assert.equal(N.subjectFromOsc('✳ Claude Code', o), '');
  assert.equal(N.subjectFromOsc('Livre 1', o), '');
  assert.equal(N.subjectFromOsc('Construtor S2.1', o), '');
  assert.equal(N.subjectFromOsc('Working ✦', o), '');
  assert.equal(N.subjectFromOsc('✳ Ajustar layout da barra lateral', o), 'Ajustar layout da barra lateral');
  const r = N.oscTitles('abc\x1b]0;✳ Primeiro\x07x\x1b]2;Segundo t', '');
  assert.deepEqual(r.titles, ['✳ Primeiro']); const r2 = N.oscTitles('ítulo\x1b\\', r.carry); assert.deepEqual(r2.titles, ['Segundo título']);
});

test('entrada: linha enviada com Enter, colagem, Backspace e setas', () => {
  let r = N.feedInput('abc\x7fd\x1b[A');
  assert.deepEqual(r.lines, []); r = N.feedInput(' e\r', r.state); assert.deepEqual(r.lines, ['abd e']);
  r = N.feedInput('\x1b[200~linha um\nlinha dois\x1b[201~'); assert.deepEqual(r.lines, []); r = N.feedInput('\r', r.state); assert.deepEqual(r.lines, ['linha um linha dois']);
});

test('fonte antiga sem titleSource: provisório do servidor x título dado', () => {
  assert.equal(N.titleSourceOf({ title: 'Livre 1' }, ['Livre']), 'auto');
  assert.equal(N.titleSourceOf({ title: 'Revisar PR' }, ['Livre']), 'given');
  assert.equal(N.titleSourceOf({ title: 'Livre 2', titleSource: 'input' }, ['Livre']), 'input');
  assert.equal(N.canReplace('given', 'ai'), false); assert.equal(N.canReplace('ai', 'input'), false); assert.equal(N.canReplace('input', 'ai'), true); assert.equal(N.canReplace('auto', 'input'), true);
});

// ---------- gerenciador ----------
test('dois terminais livres sem título: Livre 1 e Livre 2 (também em paralelo); o número volta a valer quando o pane sai da tela', async () => {
  const w = world();
  const [a, b] = await Promise.all([w.mgr.create({ role: 'assistant' }), w.mgr.create({ role: 'assistant' })]);
  assert.deepEqual([a.session.title, b.session.title].sort(), ['Livre 1', 'Livre 2']);
  w.mgr.close(a.session.id);
  const c = await w.mgr.create({ role: 'assistant' }); assert.equal(c.session.title, a.session.title);
});

test('causa do "Livre 1" duplicado: o contador recomeçava a cada partida do servidor; agora o provisório não repete a sessão interrompida', async () => {
  const w1 = world(); const a = await w1.mgr.create({ role: 'assistant' }); assert.equal(a.session.title, 'Livre 1');
  const db = w1.db; // "reinício": um gerenciador novo sobre o mesmo banco (o registro vira interrupted)
  const w2 = world({ db }); assert.equal(db.terminalSessions[0].state, 'interrupted');
  const b = await w2.mgr.create({ role: 'assistant' }); assert.equal(b.session.title, 'Livre 2');
});

test('restauração: provisório repetido ganha o próximo número; o assunto volta igual', async () => {
  const w1 = world(); const a = await w1.mgr.create({ role: 'assistant' }); const b = await w1.mgr.create({ role: 'assistant' });
  // banco com o bug antigo: os dois registros chamados "Livre 1", e um terceiro com assunto
  recOf(w1, b.session.id).title = 'Livre 1'; delete recOf(w1, b.session.id).titleSource; delete recOf(w1, a.session.id).titleSource;
  const c = await w1.mgr.create({ role: 'assistant' }); w1.mgr.write(c.session.id, 'refatorar o leitor de consumo\r');
  assert.equal(titleOf(w1, c.session.id), 'Refatorar o leitor de consumo');
  const w2 = world({ db: w1.db });
  for (const r of w2.db.terminalSessions) w2.transcripts.add(r.claudeSessionId);
  const out = [];
  for (const r of [...w2.db.terminalSessions]) { const x = await w2.mgr.resume({ recordId: r.id }); assert.equal(x.ok, true, x.error); out.push(x.session.title); }
  assert.equal(new Set(out.slice(0, 2)).size, 2, `nomes únicos: ${out}`); assert.ok(out.slice(0, 2).every((t) => /^Livre \d$/.test(t)));
  assert.equal(out[2], 'Refatorar o leitor de consumo');
  assert.deepEqual(w2.db.terminalSessions.map((r) => r.title), out, 'o registro (Sessões) leva o mesmo nome');
});

test('assunto pela 1ª mensagem (qualquer IA): troca o provisório, grava no registro e aparece no histórico; não muda mais com a 2ª', async () => {
  const w = world(); const r = await w.mgr.create({ role: 'assistant' }); const id = r.session.id;
  w.mgr.write(id, '/clear\r'); assert.equal(titleOf(w, id), 'Livre 1', 'comando não é assunto');
  w.mgr.write(id, 'Fixar bug de tokens no ferreiro'); assert.equal(titleOf(w, id), 'Livre 1', 'só depois do Enter');
  w.mgr.write(id, '\r'); assert.equal(titleOf(w, id), 'Fixar bug de tokens no ferreiro');
  assert.equal(recOf(w, id).title, 'Fixar bug de tokens no ferreiro'); assert.equal(recOf(w, id).titleSource, 'input');
  assert.equal(w.mgr.history().find((h) => h.id === recOf(w, id).id).title, 'Fixar bug de tokens no ferreiro');
  assert.equal(w.mgr.list().find((s) => s.id === id).title, 'Fixar bug de tokens no ferreiro');
  w.mgr.write(id, 'agora outra coisa bem diferente\r'); assert.equal(titleOf(w, id), 'Fixar bug de tokens no ferreiro');
});

test('tarefa do Maestro vira assunto sem o envelope', async () => {
  const w = world(); const r = await w.mgr.create({ role: 'builder' }); const id = r.session.id;
  w.mgr.write(id, '\x1b[200~[Tarefa task_1234abcd do maestro] Criar testes do leitor de consumo (Ao terminar, chame a ferramenta report_done com task_id task_1234abcd e um resumo)\x1b[201~');
  w.mgr.write(id, '\r'); assert.equal(titleOf(w, id), 'Criar testes do leitor de consumo');
});

test('título OSC do Claude Code e ai-title do transcript sobem de nível; nome dado na criação nunca é trocado', async () => {
  const w = world(); const r = await w.mgr.create({ role: 'assistant' }); const id = r.session.id, p = w.f.spawned.at(-1);
  w.mgr.write(id, 'arrumar o build do app\r'); assert.equal(titleOf(w, id), 'Arrumar o build do app');
  p.emit('\x1b]0;✳ Claude Code\x07'); assert.equal(titleOf(w, id), 'Arrumar o build do app', 'título genérico ignorado');
  p.emit('\x1b]0;✳ Corrigir build do Electron\x07'); assert.equal(titleOf(w, id), 'Corrigir build do Electron');
  w.names.set(recOf(w, id).claudeSessionId, { ai: 'Build do Electron no Windows', custom: 'Livre 1' });
  assert.equal(w.mgr.list().find((s) => s.id === id).title, 'Build do Electron no Windows');
  assert.equal(recOf(w, id).titleSource, 'ai');
  p.emit('\x1b]0;✳ Outro assunto qualquer\x07'); assert.equal(titleOf(w, id), 'Build do Electron no Windows', 'OSC não derruba o ai-title');

  const g = await w.mgr.create({ role: 'reviewer', title: 'Revisar PR 42' }); const gid = g.session.id;
  w.mgr.write(gid, 'revisar as mudancas da branch\r'); w.f.spawned.at(-1).emit('\x1b]0;✳ Revisao de seguranca\x07');
  w.names.set(recOf(w, gid).claudeSessionId, { ai: 'Qualquer coisa nova', custom: 'Revisar PR 42' });
  assert.equal(w.mgr.list().find((s) => s.id === gid).title, 'Revisar PR 42'); assert.equal(recOf(w, gid).titleSource, 'given');
});

test('/rename dentro do Claude Code vale como nome dado pelo usuário e trava o nome', async () => {
  const w = world(); const r = await w.mgr.create({ role: 'assistant' }); const id = r.session.id;
  w.names.set(recOf(w, id).claudeSessionId, { ai: 'Assunto automatico', custom: 'Meu nome escolhido' });
  assert.equal(w.mgr.list().find((s) => s.id === id).title, 'Meu nome escolhido'); assert.equal(recOf(w, id).titleSource, 'given');
  w.names.set(recOf(w, id).claudeSessionId, { ai: 'Outro assunto automatico', custom: 'Meu nome escolhido' });
  assert.equal(w.mgr.list().find((s) => s.id === id).title, 'Meu nome escolhido');
});

test('título provisório do cliente (titleAuto, ex.: "Construtor S1.1") é trocado pelo assunto', async () => {
  const w = world(); const r = await w.mgr.create({ role: 'builder', title: 'Construtor S1.1', titleAuto: true }); const id = r.session.id;
  assert.equal(r.session.title, 'Construtor S1.1'); w.mgr.write(id, 'migrar o banco para a versao nova\r');
  assert.equal(titleOf(w, id), 'Migrar o banco para a versao nova');
});

test('leitor de consumo expõe ai-title e custom-title do transcript sem atrapalhar o consumo', async () => {
  const cfg = path.join(tmp, 'cfg'), proj = path.join(cfg, 'projects', 'p'); fs.mkdirSync(proj, { recursive: true });
  const sid = uuid(77), lines = [
    { type: 'custom-title', customTitle: 'Livre 1', sessionId: sid },
    { type: 'assistant', message: { id: 'm1', model: 'x', usage: { input_tokens: 3, output_tokens: 4 } } },
    { type: 'ai-title', aiTitle: 'Tokens no ferreiro', sessionId: sid },
  ];
  fs.writeFileSync(path.join(proj, `${sid}.jsonl`), lines.map((l) => JSON.stringify(l)).join('\n') + '\n');
  const u = createUsageReader({ configDir: cfg });
  assert.equal(u.titles(sid), null, 'nada lido ainda'); const use = u.read(sid);
  assert.equal(use.io, 7); assert.deepEqual(u.titles(sid), { ai: 'Tokens no ferreiro', custom: 'Livre 1' });
  await flush();
});
