// Gemini CLI (NÍVEL 2: com o Maestro, a confirmar pela conexão real), Cursor CLI e OpenCode (NÍVEL 2: vagas que recebem tarefas): detecção no PATH, argumentos de cada CLI, estado do Gemini pelo título do terminal, o
// registro (capacidades, opções fechadas) e as recusas (Maestro, time, squad, missão e planejador). PTY SIMULADO (nenhuma CLI real), banco em memória, ORCH_DATA_DIR temporário.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';
// Windows sem modo desenvolvedor/administrador não cria link simbólico (EPERM): o que depende disso é pulado, com o motivo, em vez de falhar.
const CAN_LINK = (() => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'orch-lnk-')); try { fs.writeFileSync(path.join(d, 'a'), ''); fs.symlinkSync(path.join(d, 'a'), path.join(d, 'b')); return true; } catch (e) { if (e.code === 'EPERM') return false; throw e; } finally { fs.rmSync(d, { recursive: true, force: true }); } })();

const tmp = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'orch-newprov-')));
process.env.ORCH_DATA_DIR = path.join(tmp, 'data');
process.env.CODEX_HOME = path.join(tmp, 'codex-home'); // terminais do Codex simulados: nunca o ~/.codex real (o models_cache.json lido ao abrir o pane)
const P = await import('../providers/index.js');
const { resolveOnPath, withoutClaudeEnv } = await import('../providers/cli-path.js');
const { geminiProvider, geminiOscState } = await import('../providers/gemini.js');
const { opencodeProvider, opencodePaneFiles } = await import('../providers/opencode.js');
const { cursorProvider, resolveCursor } = await import('../providers/cursor.js');
const T = await import('../terminals.js');
const TT = await import('../team-templates.js');
const F = await import('../flows.js');
const PC = await import('../project-config.js');
const M = await import('../maestro.js');
after(() => fs.rmSync(tmp, { recursive: true, force: true }));

const NEW = ['gemini', 'opencode', 'cursor'];
const bin = (name, files) => { const d = path.join(tmp, name); fs.mkdirSync(d, { recursive: true }); for (const f of files) fs.writeFileSync(path.join(d, f), '#!/bin/sh\n'); return d; };

test('resolveOnPath: primeiro nome achado no PATH, na ordem; .cmd no Windows vai pelo cmd.exe; nome fora do padrão nunca vira executável; ausente = null', () => {
  const a = bin('bin-a', ['gemini', 'gemini.cmd']), b = bin('bin-b', ['opencode']);
  assert.deepEqual(resolveOnPath(['gemini'], { env: { PATH: [path.join(tmp, 'vazio'), a].join(path.delimiter) }, platform: 'linux' }), { file: path.join(a, 'gemini'), args: [], viaShell: false });
  assert.deepEqual(resolveOnPath(['nada', 'opencode'], { env: { PATH: [a, b].join(path.delimiter) }, platform: 'linux' }).file, path.join(b, 'opencode'));
  const w = resolveOnPath(['gemini'], { env: { PATH: a, ComSpec: 'cmd.exe' }, platform: 'win32' });
  assert.equal(w.viaShell, true); assert.deepEqual(w.args, ['/d', '/s', '/c', path.join(a, 'gemini.cmd')]);
  for (const bad of ['../gemini', 'gem ini', '', 'Gemini', null]) assert.equal(resolveOnPath([bad], { env: { PATH: a }, platform: 'linux' }), null, String(bad));
  assert.equal(resolveOnPath(['gemini'], { env: { PATH: path.join(tmp, 'vazio') }, platform: 'linux' }), null);
  assert.equal(geminiProvider.resolve({ env: { PATH: a }, platform: 'linux' }).file, path.join(a, 'gemini'));
  assert.equal(opencodeProvider.resolve({ env: { PATH: b }, platform: 'linux' }).file, path.join(b, 'opencode'));
});

test('resolveCursor: `cursor-agent` primeiro; `agent` (nome genérico) só vale se o arquivo real for do Cursor', () => {
  const named = bin('cur-named', ['cursor-agent', 'agent']);
  assert.equal(resolveCursor({ env: { PATH: named }, platform: 'linux' }).file, path.join(named, 'cursor-agent'));
  const other = bin('outro-bin', ['agent']); // um "agent" qualquer, de outra ferramenta
  assert.equal(resolveCursor({ env: { PATH: other }, platform: 'linux' }), null, 'agent de outra ferramenta não é o Cursor');
  if (CAN_LINK) { const real = bin(path.join('share', 'cursor-agent', 'versions', '1'), ['cursor-agent']), link = path.join(tmp, 'local-bin'); fs.mkdirSync(link);
    fs.symlinkSync(path.join(real, 'cursor-agent'), path.join(link, 'agent'));
    assert.equal(resolveCursor({ env: { PATH: link }, platform: 'linux' }).file, path.join(link, 'agent'), 'o link do instalador (~/.local/bin/agent -> …/cursor-agent/…) vale'); }
  assert.equal(resolveCursor({ env: { PATH: path.join(tmp, 'vazio') }, platform: 'linux' }), null);
  // a palavra "cursor" solta no caminho não basta: o trecho tem de ser a pasta/executável do Cursor
  for (const dir of [path.join('cursor-projects', 'bin'), path.join('meu-cursorzinho', 'bin'), 'precursor']) {
    const b = bin(dir, ['agent']); assert.equal(resolveCursor({ env: { PATH: b }, platform: 'linux' }), null, dir);
  }
  for (const dir of [path.join('.cursor', 'bin'), path.join('Caskroom', 'cursor-cli', '1.2'), path.join('cursor_agent', 'bin'), path.join('Cursor.app', 'Contents', 'bin')]) {
    const b = bin(dir, ['agent']); assert.equal(resolveCursor({ env: { PATH: b }, platform: 'linux' }).file, path.join(b, 'agent'), `${dir} vale`);
  }
});

test('paneArgs: Gemini (aprovação e modelo), OpenCode (sem argumentos: a CLI 1.19 recusa --standalone; somente leitura recusado) e Cursor (ask, --force, --model); nenhum aceita retomada', () => {
  assert.deepEqual(geminiProvider.paneArgs({}), ['--approval-mode', 'default']);
  assert.deepEqual(geminiProvider.paneArgs({ model: 'flash', fullAccess: true }), ['--approval-mode', 'yolo', '-m', 'flash']);
  assert.deepEqual(geminiProvider.paneArgs({ readOnly: true, fullAccess: true }), ['--approval-mode', 'plan'], 'somente leitura vence o acesso total');
  for (const v of ['true', 1, undefined]) assert.deepEqual(geminiProvider.paneArgs({ fullAccess: v }), ['--approval-mode', 'default'], `só o true estrito liga o yolo (${v})`);
  assert.deepEqual(opencodeProvider.paneArgs({ fullAccess: true, model: 'x' }), [], 'o OpenCode segue as permissões dele; o FORGE não escolhe modelo');
  assert.throws(() => opencodeProvider.paneArgs({ readOnly: true }), /somente leitura/);
  assert.deepEqual(cursorProvider.paneArgs({}), []);
  assert.deepEqual(cursorProvider.paneArgs({ fullAccess: true, model: 'auto' }), ['--force', '--model', 'auto']);
  assert.deepEqual(cursorProvider.paneArgs({ readOnly: true, fullAccess: true }), ['--mode', 'ask'], 'somente leitura: modo ask e nunca --force');
  for (const p of [geminiProvider, opencodeProvider, cursorProvider]) for (const mode of ['resume', 'fork']) assert.throws(() => p.paneArgs({ mode }), /não oferece retomada/, `${p.id} ${mode}`);
  for (const p of [geminiProvider, opencodeProvider, cursorProvider]) assert.ok(!p.paneArgs({ prompt: 'Voce e o CONSTRUTOR' }).some((x) => /CONSTRUTOR|--session-id|--mcp-config|mcp_servers/.test(x)), `${p.id}: sem papel nem MCP na linha de comando`);
});

test('estado do Gemini: o símbolo do título do terminal (◇ pronto, ✦ trabalhando, ✋ pede ação), inclusive cortado entre dois pedaços; título sem símbolo é ignorado', () => {
  assert.deepEqual(geminiOscState('\x1b]0;✦  Working… (proj)\x07'), { state: 'running', carry: '' });
  assert.equal(geminiOscState('saida\x1b]2;✋  Action Required (proj)\x1b\\').state, 'waiting');
  assert.equal(geminiOscState('\x1b]0;◇  Ready (proj)\x07').state, 'idle');
  assert.equal(geminiOscState('\x1b]0;✦ a\x07\x1b]0;◇ b\x07').state, 'idle', 'vale o último');
  assert.equal(geminiOscState('\x1b]0;meu titulo\x07').state, null);
  const cut = geminiOscState('texto\x1b]0;✦ Wor'); assert.equal(cut.state, null); assert.equal(cut.carry, '\x1b]0;✦ Wor');
  assert.equal(geminiOscState('king\x07', cut.carry).state, 'running');
  assert.equal(geminiOscState('\x1b]0;' + 'x'.repeat(400)).carry, '', 'sequência sem fim e longa demais não fica presa');
});

test('registro: os cinco provedores; Gemini, Cursor e OpenCode com coordenação a confirmar; opções fechadas, ambiente e configuração de projeto', () => {
  assert.deepEqual(P.providerIds().slice(0, 5), ['claude', 'codex', ...NEW], 'as cinco seguintes em more-providers.test.mjs');
  for (const id of NEW) {
    const p = P.getProvider(id);
    assert.ok(Object.isFrozen(p) && Object.isFrozen(p.capabilities), id);
    assert.equal(P.coordinates(id), true, `${id}: coordena`); assert.equal(P.needsProof(id), true); assert.equal(P.canLead(id), id === 'gemini', `${id}: Maestro`); assert.equal(P.canStep(id), id === 'gemini', `${id}: etapa`); assert.equal(P.canPlan(id), false, `${id}: não abre o planejador`); assert.equal(p.capabilities.resume, false); assert.equal(p.capabilities.plugins, false); assert.equal(p.capabilities.transcript, false);
    assert.match(P.noCoordinationMessage(id), new RegExp(p.label.replace(/[()]/g, ''))); assert.equal(typeof p.install, 'string'); assert.match(p.notFoundMessage, /não foi encontrado no PATH/);
    assert.deepEqual(p.envFor({ PATH: '/bin', CLAUDE_CODE_CHILD_SESSION: '1', ANTHROPIC_API_KEY: 'k', GEMINI_API_KEY: 'g' }), { PATH: '/bin', GEMINI_API_KEY: 'g' });
    assert.equal(P.accountSpecOf(id), null, `${id}: sem contas do FORGE`);
  }
  assert.equal(P.coordinates('claude'), true); assert.equal(P.coordinates('codex'), true); assert.equal(P.coordinates('xpto'), false);
  assert.equal(P.needsProof('claude'), false); assert.equal(P.needsProof('codex'), false); assert.equal(P.canPlan('claude'), true); assert.equal(P.canPlan('codex'), true);
  assert.equal(P.providerCan('gemini', 'readOnly'), true); assert.equal(P.providerCan('cursor', 'readOnly'), true); assert.equal(P.providerCan('opencode', 'readOnly'), false);
  assert.deepEqual(P.validateChoice('gemini', { model: 'pro' }), { value: { model: 'pro' } });
  assert.equal(P.validateChoice('gemini', { model: 'gemini-2.5-pro; rm -rf' }).field, 'model', 'fora da lista fechada é recusado');
  assert.equal(P.validateChoice('gemini', { effort: 'high' }).field, 'effort', 'o Gemini não tem esforço');
  assert.equal(P.validateChoice('opencode', { model: 'auto' }).field, 'model', 'o OpenCode não escolhe modelo pelo FORGE');
  assert.deepEqual(P.providerOptions().cursor, { models: [{ id: 'auto', label: 'Automático' }], efforts: [] });
  assert.deepEqual([...geminiProvider.projectConfig.dirs], ['.gemini']); assert.deepEqual([...cursorProvider.projectConfig.dirs], ['.cursor']);
  assert.deepEqual([...opencodeProvider.projectConfig.files], ['opencode.json', 'opencode.jsonc']); assert.equal(opencodeProvider.projectConfig.keys, '*');
  assert.deepEqual(withoutClaudeEnv({ claude_x: '1', A: '2' }), { A: '2' }, 'sem caixa');
});

test('configuração de projeto do OpenCode: QUALQUER chave conta (plugins, mcp…); o detector do Claude segue igual', () => {
  assert.deepEqual(PC.activeKeys('{"$schema":"x","mcp":{"servers":{"a":{}}},"plugins":["p"],"theme":""}', '*'), ['mcp', 'plugins']);
  assert.deepEqual(PC.activeKeys('{"$schema":"x"}', '*'), [], 'só o $schema: nada a confirmar');
  assert.equal(PC.activeKeys('{ // jsonc\n}', '*'), null, 'JSONC com comentário não é interpretado: pede confirmação');
  assert.deepEqual(PC.activeKeys('{"mcp":{"servers":{}},"theme":"x"}'), [], 'sem `*`, só as chaves do Claude Code contam');
});

function world(over = {}) {
  const spawned = [], issued = [], inspected = []; let pid = 1_930_000_000, n = 0;
  const lib = { spawn(file, args, opts) { const p = { pid: ++pid, file, args, opts, onData(cb) { p.feed = cb; }, onExit(cb) { p.exitCb = cb; }, write() {}, resize() {}, exit(code = 0) { p.exitCb({ exitCode: code }); } }; spawned.push(p); return p; } };
  const ws = path.join(tmp, `ws${Math.random().toString(16).slice(2)}`); fs.mkdirSync(ws, { recursive: true });
  const db = { settings: { activeWorkspaceId: 'ws1' }, workspaces: [{ id: 'ws1', name: 'W', path: ws }], worktrees: [], topics: [] };
  const mcp = { serverName: 'forge_ab12cd', issue: (a) => { issued.push(a); return a.file === false ? { token: 'e'.repeat(48), url: 'http://127.0.0.1:4999/mcp' } : { configPath: `/tmp/${a.terminalId}.json` }; }, revoke() {} }; // como o maestro.issue real
  const fake = (id) => () => ({ file: `/fake/${id}`, args: [], viaShell: false });
  const mk = () => T.createTerminalManager({ db, ptyLib: lib, resolveCommand: fake('claude'), resolveCommands: Object.fromEntries(['codex', ...NEW].map((id) => [id, fake(id)])),
    killTree: () => {}, waitFor: () => true, newSessionId: () => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`, mcp, track: () => ({ release() {} }),
    inspectConfig: async (dir, spec) => { inspected.push(spec); return []; }, sweepMs: 0, usage: { read: () => ({ total: 5 }), has: () => true, forget() {} }, persist: () => {}, ...over });
  return { spawned, db, mgr: mk(), mk, issued, inspected }; // mk: outro gerente sobre o MESMO banco (simula o servidor reiniciado)
}

test('OpenCode: arquivo do pane conecta o MCP do FORGE, entrega o papel e mantém o token só no ambiente', async () => {
  const mcp = { url: 'http://127.0.0.1:4999/mcp', serverName: 'forge_ab12cd', token: 'segredo' };
  const out = opencodePaneFiles({ dir: '/tmp/forge/term_x', prompt: 'Voce e o CONSTRUTOR', mcp });
  assert.deepEqual(out.env, { OPENCODE_CONFIG: path.join('/tmp/forge/term_x', 'opencode.json') });
  const config = JSON.parse(out.files['opencode.json']);
  assert.equal(config.default_agent, 'forge_forge_ab12cd');
  assert.equal(config.agents.forge_forge_ab12cd.system, 'Voce e o CONSTRUTOR');
  assert.deepEqual(config.mcp.servers.forge_ab12cd, {
    type: 'remote', url: mcp.url, oauth: false,
    headers: { Authorization: 'Bearer {env:FORGE_MCP_TOKEN}' }, codemode: false,
  });
  assert.ok(!out.files['opencode.json'].includes(mcp.token), 'o token não é gravado');
  assert.deepEqual(opencodePaneFiles({ dir: '/tmp/forge/term_x', mcp: { ...mcp, url: 'https://example.com/mcp' } }), { files: {}, env: {} }, 'URL externa recusada');
  assert.deepEqual(opencodePaneFiles({ dir: '/tmp/forge/term_x', mcp: null }), { files: {}, env: {} });

  const dir = fs.mkdtempSync(path.join(tmp, 'opencode-pane-'));
  const w = world({ paneFilesDir: dir });
  const r = await w.mgr.create({ role: 'builder', provider: 'opencode' });
  assert.equal(r.ok, true, r.error); assert.equal(w.db.terminalSessions[0].usesMcp, true);
  assert.equal(w.issued[0].file, false, 'credencial transportada pelo ambiente');
  const p = w.spawned[0], configPath = p.opts.env.OPENCODE_CONFIG;
  assert.equal(p.opts.env.FORGE_MCP_TOKEN, 'e'.repeat(48));
  assert.equal(configPath, path.join(dir, r.session.id, 'opencode.json'));
  assert.ok(!fs.readFileSync(configPath, 'utf8').includes('e'.repeat(48)), 'o token não aparece no arquivo');
  assert.match(fs.readFileSync(configPath, 'utf8'), /CONSTRUTOR/, 'papel incluído no agente do OpenCode');
  p.exit(0);
  assert.ok(!fs.existsSync(path.dirname(configPath)), 'arquivos temporários removidos ao fechar o terminal');
});

test('OpenCode e Gemini não abrem o planejador nem lideram; OpenCode participa de tarefas de time', async () => {
  const w = world();
  const r = await w.mgr.create({ role: 'planner', provider: 'opencode' });
  assert.equal(r.status, 409); assert.equal(r.code, 'provider_no_read_only'); assert.equal(w.spawned.length, 0);
  const gp = await w.mgr.create({ role: 'planner', provider: 'gemini' });
  assert.equal(gp.status, 409); assert.equal(gp.code, 'provider_no_planner'); assert.equal(w.spawned.length, 0);
  const team = world({ paneFilesDir: fs.mkdtempSync(path.join(tmp, 'opencode-team-')), findTemplate: () => ({ id: 'tpl_x', name: 'T', slots: [{ role: 'builder', provider: 'opencode' }] }) });
  const t = await team.mgr.create({ role: 'builder', provider: 'opencode', templateId: 'tpl_x', slotIndex: 0 });
  assert.equal(t.ok, true, t.error); assert.equal(team.db.terminalSessions[0].usesMcp, true);
  assert.equal((await w.mgr.create({ role: 'maestro', provider: 'opencode' })).code, 'provider_no_lead');
  assert.equal((await w.mgr.create({ role: 'builder', provider: 'opencode' }, { flowWorktreeId: 'wt_1' })).code, 'provider_no_step');
});

test('terminais: providers() traz disponibilidade, capacidades (retomada, skills, coordenação, somente leitura), o comando de instalação e o aviso de permissões', () => {
  const w = world({ resolveCommands: { codex: () => null, gemini: () => ({ file: '/fake/gemini', args: [], viaShell: false }), opencode: () => null, cursor: () => null } });
  const list = w.mgr.providers();
  assert.deepEqual(list.slice(0, 5).map((p) => [p.id, p.available]), [['claude', true], ['codex', false], ['gemini', true], ['opencode', false], ['cursor', false]]);
  assert.deepEqual(list[0].capabilities, { resume: true, plugins: true, mcp: true, readOnly: true, chat: true, modelOnResume: true }); // chat: só quem tem o modo chat completo; modelOnResume: troca de modelo no meio da conversa
  assert.deepEqual(list[2].capabilities, { resume: false, plugins: false, mcp: true, readOnly: true, mcpVerified: false, planner: false });
  assert.deepEqual(list[4].capabilities, { resume: false, plugins: false, mcp: true, readOnly: true, mcpVerified: false, planner: false, state: false, rolePrompt: false });
  assert.deepEqual(list[3].capabilities, { resume: false, plugins: false, mcp: true, mcpVerified: false, state: false, readOnly: false });
  assert.equal(list[2].install, 'npm i -g @google/gemini-cli'); assert.match(list[3].note, /permissões seguem a configuração do próprio OpenCode/);
  assert.equal(list[0].install, undefined, 'Claude e Codex sem install aqui (já têm a tela própria)');
});

test('estado do Gemini chega ao terminal pelo título (sem hooks): trabalhando -> pede ação -> pronto', async () => {
  const w = world();
  const r = await w.mgr.create({ provider: 'gemini' });
  const state = () => w.mgr.get(r.session.id).agent?.state ?? null;
  assert.equal(state(), null);
  w.spawned[0].feed('\x1b]0;✦  Working (proj)\x07'); assert.equal(state(), 'running');
  w.spawned[0].feed('\x1b]0;✋  Action Required\x07'); assert.equal(state(), 'waiting');
  w.spawned[0].feed('\x1b]0;◇  Ready\x07'); assert.equal(state(), 'idle');
});

test('times e missões: OpenCode e Cursor recebem tarefas em vagas, mas não lideram nem são etapas; Gemini também lidera e entra em missões', () => {
  assert.equal(TT.validateTemplateBody({ name: 'Time', slots: [{ role: 'maestro', provider: 'gemini' }, { role: 'builder', provider: 'gemini', model: 'flash' }] }).error, undefined);
  assert.equal(F.validateSteps([{ title: 'Etapa', prompt: 'Faça algo', provider: 'gemini', role: 'builder' }]).error, undefined);
  assert.equal(TT.validateTemplateBody({ name: 'Time', slots: [{ role: 'maestro', provider: 'claude' }, { role: 'builder', provider: 'opencode' }] }).error, undefined);
  assert.match(TT.validateTemplateBody({ name: 'Time', slots: [{ role: 'maestro', provider: 'opencode' }] }).error ?? '', /slots\[0\]: OpenCode ainda não pode ser o Maestro/);
  assert.match(F.validateSteps([{ title: 'Etapa', prompt: 'Faça algo', provider: 'opencode', role: 'builder' }]).error ?? '', /Etapa 1: OpenCode ainda não entra em etapas de missão/);
  // Cursor: vaga que recebe tarefas sim; Maestro e etapa de missão não
  assert.equal(TT.validateTemplateBody({ name: 'Time', slots: [{ role: 'maestro', provider: 'claude' }, { role: 'builder', provider: 'cursor' }, { role: 'reviewer', provider: 'cursor' }] }).error, undefined);
  assert.match(TT.validateTemplateBody({ name: 'Time', slots: [{ role: 'maestro', provider: 'cursor' }] }).error ?? '', /slots\[0\]: Cursor CLI ainda não pode ser o Maestro/);
  assert.match(F.validateSteps([{ title: 'Etapa', prompt: 'Faça algo', provider: 'cursor', role: 'builder' }]).error ?? '', /Etapa 1: Cursor CLI ainda não entra em etapas de missão/);
  assert.equal(TT.validateTemplateBody({ name: 'Time', slots: [{ role: 'builder', provider: 'codex' }] }).error, undefined, 'Codex continua aceito');
  assert.equal(F.validateSteps([{ title: 'Etapa', prompt: 'Faça algo', provider: 'claude', role: 'builder' }]).error, undefined, 'Claude continua aceito');
});

test('Maestro: terminal que ainda não se conectou ao MCP aparece como livre e só recebe tarefas depois da conexão', () => {
  const MA = 'term_aaaaaaaa', GE = 'term_bbbbbbbb', CL = 'term_cccccccc', OC = 'term_dddddddd';
  const panes = new Map([[MA, { id: MA, role: 'maestro', provider: 'claude', title: 'M', status: 'running', workspaceId: 'ws_1' }], [GE, { id: GE, role: 'builder', provider: 'gemini', title: 'G', status: 'running', workspaceId: 'ws_1' }],
    [OC, { id: OC, role: 'builder', provider: 'opencode', title: 'O', status: 'running', workspaceId: 'ws_1' }], [CL, { id: CL, role: 'builder', provider: 'claude', title: 'C', status: 'running', workspaceId: 'ws_1' }]]);
  const written = [], timers = []; let n = 0;
  const api = { get: (id) => panes.get(id) ?? null, peek: (id) => panes.get(id) ?? null, list: () => [...panes.values()], write: (id, d) => { written.push([id, d]); return { ok: true, status: 200 }; }, readOutput: () => '' };
  const m = M.createMaestro({ getTerminals: () => api, mcpDir: path.join(tmp, `mcp-${Math.random().toString(16).slice(2)}`), url: 'http://127.0.0.1:4999/mcp', serverName: 'forge_ab12cd', uid: (p) => `${p}_${String(++n).padStart(8, '0')}`, setTimer: (fn) => { timers.push(fn); return { unref() {} }; } });
  const ma = { terminalId: MA, role: 'maestro' }, call = (name, args = {}) => m.rpc(ma, { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }).result;
  m.setAutonomous(true);
  const by = Object.fromEntries(JSON.parse(call('list_panes').content[0].text).map((x) => [x.pane_id, x]));
  assert.equal(by[GE].coordinated, false); assert.equal(by[OC].coordinated, false); assert.equal('coordinated' in by[CL], false, 'pane com coordenação: o campo nem aparece');
  for (const [id, why] of [[GE, /ainda não se conectou ao Maestro.*NÃO foi enviada/], [OC, /ainda não se conectou ao Maestro.*NÃO foi enviada/]]) {
    const r = call('send_task', { pane_id: id, task: 'faça isso' });
    assert.equal(r.isError, true, id); assert.match(r.content[0].text, why);
    const d = m.dispatch({ to: id, text: 'faça isso' }); assert.equal(d.ok, false); assert.notEqual(d.transient, true, 'sem data de início: não é "recém-aberto"');
  }
  assert.equal(written.length, 0, 'nada foi digitado nos terminais livres');
  assert.match(call('send_task', { pane_id: CL, task: 'faça isso' }).content[0].text, /entregue/, 'o pane do Claude continua recebendo');
  assert.equal(written[0][0], CL);
  // missão: Gemini recém-aberto ainda conectando = "não pronto" (tenta de novo), não falha
  panes.get(GE).startedAt = new Date().toISOString();
  const young = m.dispatch({ to: GE, text: 'faça isso' }); assert.equal(young.ok, false); assert.equal(young.transient, true); assert.match(young.error, /se conectando/);
  // a PROVA: o pane do Gemini fala com o MCP usando a credencial dele -> passa a coordenar
  const cred = m.issue({ terminalId: GE, role: 'builder', file: false });
  assert.equal(m.connected(GE), false); assert.ok(m.authenticate(`Bearer ${cred.token}`)); assert.equal(m.connected(GE), true);
  assert.equal('coordinated' in Object.fromEntries(JSON.parse(call('list_panes').content[0].text).map((x) => [x.pane_id, x]))[GE], false, 'conectado: sai a marca de livre');
  while (timers.length) timers.shift()();
  assert.match(call('send_task', { pane_id: GE, task: 'faça isso no gemini' }).content[0].text, /entregue/, 'conectado: recebe a tarefa');
  assert.ok(written.some(([id]) => id === GE));
  m.revoke(GE); assert.equal(m.connected(GE), false, 'a revogação apaga a prova');
  const oc = m.issue({ terminalId: OC, role: 'builder', file: false });
  assert.ok(m.authenticate(`Bearer ${oc.token}`)); assert.equal(m.connected(OC), true, 'o OpenCode autentica pelo cabeçalho configurado');
  const tools = m.rpc({ terminalId: OC, role: 'builder' }, { jsonrpc: '2.0', id: 2, method: 'tools/list' }).result.tools;
  assert.ok(tools.some((tool) => tool.name === 'report_done'), 'o OpenCode recebe a ferramenta para enviar o relatório');
  assert.match(call('send_task', { pane_id: OC, task: 'faça isso no opencode' }).content[0].text, /entregue/, 'depois da conexão, o OpenCode recebe a tarefa');
  assert.ok(written.some(([id]) => id === OC));
  m.revoke(OC);
});

test('Gemini: arquivos do pane = padrões do sistema com o MCP do FORGE (token só como ${FORGE_MCP_TOKEN}) e o hook do papel; caminho inseguro não registra o hook', async () => {
  const G = await import('../providers/gemini.js');
  const mcp = { url: 'http://127.0.0.1:4999/mcp', serverName: 'forge_ab12cd' };
  const out = G.geminiPaneFiles({ dir: '/tmp/forge/term_x', prompt: 'Voce e o CONSTRUTOR', mcp, node: '/usr/bin/node', platform: 'darwin' });
  assert.deepEqual(out.env, { GEMINI_CLI_SYSTEM_DEFAULTS_PATH: path.join('/tmp/forge/term_x', 'settings.json') });
  const st = JSON.parse(out.files['settings.json']);
  assert.deepEqual(st.mcpServers, { forge_ab12cd: { httpUrl: mcp.url, headers: { Authorization: 'Bearer ${FORGE_MCP_TOKEN}' }, trust: true, timeout: 20000 } });
  assert.equal(out.files['papel.txt'], 'Voce e o CONSTRUTOR');
  assert.equal(st.hooks.BeforeAgent[0].hooks[0].command, `"/usr/bin/node" "${G.HOOK_SCRIPT.replace(/\\/g, '/')}" "${path.join('/tmp/forge/term_x', 'papel.txt').replace(/\\/g, '/')}"`);
  assert.match(G.roleHookCommand({ node: 'C:\\node\\node.exe', roleFile: 'C:\\d\\papel.txt', platform: 'win32' }), /^& "C:\/node\/node.exe" ".*" "C:\/d\/papel.txt"$/, 'Windows: chamada do PowerShell e barras normais');
  for (const bad of ['/a"b', '/a$b', "/a'b", '/a`b', '/a%b', '/a\nb']) assert.equal(G.roleHookCommand({ node: bad, roleFile: '/x' }), null, bad);
  // aspas tipográficas: o PowerShell as trata como aspas comuns e elas fechariam a string do caminho
  for (const c of ['\u0000', '\u001b', '\u000b', '\u007f']) assert.equal(G.roleHookCommand({ node: `/a${c}b`, roleFile: '/x' }), null, `controle U+${c.charCodeAt(0).toString(16)}`);
  for (const q of ['\u2018', '\u2019', '\u201A', '\u201B', '\u201C', '\u201D', '\u201E', '\u201F']) assert.equal(G.roleHookCommand({ node: 'C:\\node\\node.exe', roleFile: `C:\\d${q}; calc\\papel.txt`, platform: 'win32' }), null, `U+${q.charCodeAt(0).toString(16)}`);
  const noHook = G.geminiPaneFiles({ dir: '/tmp/a$b', prompt: 'x', mcp, node: '/usr/bin/node' });
  assert.equal(JSON.parse(noHook.files['settings.json']).hooks, undefined, 'pasta insegura: sem hook, o MCP segue'); assert.equal(noHook.files['papel.txt'], undefined);
  for (const bad of [{ url: 'http://evil.example/mcp', serverName: 'forge_ab12cd' }, { url: mcp.url, serverName: 'a.b"c' }]) assert.equal(JSON.parse(G.geminiPaneFiles({ dir: '/d', prompt: 'x', mcp: bad, node: '/n' }).files['settings.json']).mcpServers, undefined, JSON.stringify(bad));
  assert.deepEqual(G.geminiPaneFiles({ dir: '/d', prompt: '', mcp: null }), { files: {}, env: {} });
});

test('hook do papel do Gemini: entrega o papel UMA vez por sessão como additionalContext; sem arquivo ou com erro, sai com {} e código 0', async () => {
  const { execFileSync } = await import('node:child_process');
  const G = await import('../providers/gemini.js');
  // a pasta do papel fica 2 níveis abaixo de uma pasta nova deste teste: o `../../x` abaixo cai nela, não no %TEMP% (que pode ter sobras de outras execuções)
  const base = fs.mkdtempSync(path.join(tmp, 'hook-')), d = path.join(base, 'a', 'b'); fs.mkdirSync(d, { recursive: true });
  const role = path.join(d, 'papel.txt'); fs.writeFileSync(role, 'Voce e o REVISOR');
  const run = (sid, file = role) => JSON.parse(execFileSync(process.execPath, [G.HOOK_SCRIPT, file], { input: '{}', env: { ...process.env, GEMINI_SESSION_ID: sid } }).toString());
  const first = run('sess-1');
  assert.deepEqual(first, { hookSpecificOutput: { hookEventName: 'BeforeAgent', additionalContext: '[Instrução do FORGE para este terminal] Voce e o REVISOR' } });
  assert.deepEqual(run('sess-1'), {}, 'segundo turno da mesma sessão: nada'); assert.ok(run('sess-2').hookSpecificOutput, 'sessão nova (ex.: /clear): entrega de novo');
  assert.deepEqual(run('../../x'), first, 'id de sessão estranho é limpo (a marca fica na pasta do papel)'); assert.ok(!fs.existsSync(path.join(d, '..', '..', 'x')));
  assert.deepEqual(run('s', path.join(d, 'nao-existe.txt')), {});
});

test('terminais: o pane do Gemini recebe a credencial só no ambiente e os arquivos numa pasta própria (0600, sem token), apagada quando ele acaba; boot limpa sobras', async () => {
  const dir = fs.mkdtempSync(path.join(tmp, 'pane-files-'));
  fs.mkdirSync(path.join(dir, 'term_sobra00')); fs.writeFileSync(path.join(dir, 'term_sobra00', 'settings.json'), '{}');
  const w = world({ paneFilesDir: dir, hookNode: '/usr/bin/node' });
  assert.ok(!fs.existsSync(path.join(dir, 'term_sobra00')), 'sobra de uma execução anterior removida na partida');
  const r = await w.mgr.create({ role: 'builder', provider: 'gemini' });
  assert.equal(r.ok, true, r.error);
  const p = w.spawned[0], pd = path.join(dir, r.session.id), env = p.opts.env;
  assert.equal(env.GEMINI_CLI_SYSTEM_DEFAULTS_PATH, path.join(pd, 'settings.json'));
  assert.equal(env.FORGE_MCP_TOKEN, 'e'.repeat(48), 'token só no ambiente'); assert.equal(w.issued[0].file, false);
  assert.ok(!p.args.some((x) => x.includes('e'.repeat(48))), 'nunca na linha de comando');
  const st = fs.readFileSync(path.join(pd, 'settings.json'), 'utf8');
  assert.ok(!st.includes('e'.repeat(48)), 'nunca no arquivo');
  assert.match(st, /Bearer \$\{FORGE_MCP_TOKEN\}/); assert.match(fs.readFileSync(path.join(pd, 'papel.txt'), 'utf8'), /CONSTRUTOR/);
  if (process.platform !== 'win32') { assert.equal(fs.statSync(path.join(pd, 'settings.json')).mode & 0o777, 0o600); assert.equal(fs.statSync(pd).mode & 0o777, 0o700); }
  p.exit(0); assert.ok(!fs.existsSync(pd), 'pasta do pane apagada no fim');
  const c = await w.mgr.create({ role: 'builder', provider: 'claude' }); assert.equal(c.ok, true);
  assert.deepEqual(fs.readdirSync(dir), [], 'o Claude não ganha pasta de arquivos do pane');
});

test('reabrir um terminal de outra IA inspeciona a configuração de projeto DELA (não só a do Claude) e recusa sem confirmação; a mensagem cita a IA certa', async () => {
  for (const id of ['gemini', 'opencode']) { // (o Cursor fica fora: o preparo dele grava no ~/.cursor; Kiro e Copilot são do more-providers)
    let found = [];
    const w = world({ inspectConfig: async (dir, spec) => { w.inspected.push(spec); return found; } });
    const r = await w.mgr.create({ role: 'builder', provider: id }); assert.equal(r.ok, true, `${id}: ${r.error}`);
    w.mgr.killAllSync(); w.mgr = w.mk(); // o servidor parou com o terminal aberto: o registro fica interrompido (reabrível)
    w.inspected.length = 0; found = [{ path: '.x', why: 'tem arquivos não versionados' }];
    const re = await w.mgr.resume({ recordId: r.session.recordId, reopen: true });
    assert.equal(re.status, 409, `${id}: ${re.error}`); assert.equal(re.code, 'project_config_unreviewed');
    assert.deepEqual(w.inspected, [P.getProvider(id).projectConfig], `${id}: inspeciona com os caminhos dele`);
    assert.ok(re.error.includes(P.getProvider(id).label), `${id}: ${re.error}`); assert.equal(w.spawned.length, 1, `${id}: nada aberto`);
    found = [];
    const ok = await w.mgr.resume({ recordId: r.session.recordId, reopen: true }); assert.equal(ok.status, 201, `${id}: ${ok.error}`);
  }
});

test('arquivos do pane: a pasta base recebe a ACL só do usuário UMA vez, antes do primeiro arquivo (o mcp.json do Copilot leva o token)', async () => {
  const dir = path.join(fs.mkdtempSync(path.join(tmp, 'pane-lock-')), 'pane-files'), locked = [];
  const w = world({ paneFilesDir: dir, hookNode: '/usr/bin/node', lockDir: (d) => { locked.push([d, fs.existsSync(d), fs.existsSync(d) ? fs.readdirSync(d).length : -1]); return true; } });
  for (let i = 0; i < 2; i++) { const r = await w.mgr.create({ role: 'builder', provider: 'gemini' }); assert.equal(r.ok, true, r.error); }
  assert.equal(fs.readdirSync(dir).length, 2, 'os dois panes gravaram arquivos');
  assert.deepEqual(locked, [[dir, true, 0]], 'uma vez, com a pasta criada e ainda vazia');
  // a pasta base apagada com o servidor rodando: recriada e restringida de novo
  fs.rmSync(dir, { recursive: true, force: true });
  const r3 = await w.mgr.create({ role: 'builder', provider: 'gemini' }); assert.equal(r3.ok, true, r3.error);
  assert.equal(locked.length, 2, 'pasta recriada = nova restrição'); assert.equal(locked[1][2], 0);
  // falha da restrição não impede o terminal (melhor esforço, como a pasta mcp/ do Maestro), os arquivos são gravados e o próximo pane tenta de novo
  const d2 = path.join(fs.mkdtempSync(path.join(tmp, 'pane-lock-')), 'p'); let tries = 0;
  const w2 = world({ paneFilesDir: d2, hookNode: '/usr/bin/node', lockDir: () => { tries++; return false; } });
  const r2 = await w2.mgr.create({ role: 'builder', provider: 'gemini' }); assert.equal(r2.ok, true, r2.error);
  assert.ok(fs.existsSync(path.join(d2, r2.session.id, 'settings.json')), 'arquivos do pane gravados mesmo sem a ACL');
  assert.equal((await w2.mgr.create({ role: 'builder', provider: 'gemini' })).ok, true); assert.equal(tries, 2, 'falhou = tenta de novo no próximo pane');
  // restrição que LANÇA: o pane abre sem a coordenação (sem arquivos), nunca com os arquivos fora da pasta protegida
  const d4 = path.join(fs.mkdtempSync(path.join(tmp, 'pane-lock-')), 'p');
  const w4 = world({ paneFilesDir: d4, hookNode: '/usr/bin/node', lockDir: () => { throw new Error('icacls'); } });
  const r4 = await w4.mgr.create({ role: 'builder', provider: 'gemini' }); assert.equal(r4.ok, true, r4.error);
  assert.ok(!fs.existsSync(path.join(d4, r4.session.id)), 'sem pasta do pane'); assert.equal(w4.spawned[0].opts.env.GEMINI_CLI_SYSTEM_DEFAULTS_PATH, undefined, 'sem a coordenação');
});

test('Cursor: a entrada forge-maestro no ~/.cursor/mcp.json — criada sem porta nem token, o resto preservado, cópia de segurança, nada gravado sem mudança; JSON inválido ou link não são tocados', async () => {
  const C = await import('../cursor-mcp.js');
  const home = fs.mkdtempSync(path.join(tmp, 'home-')), file = path.join(home, '.cursor', 'mcp.json');
  assert.deepEqual(C.ensureCursorMcpEntry({ homeDir: home }), { ok: true, changed: true }, 'sem arquivo: cria');
  assert.deepEqual(JSON.parse(fs.readFileSync(file, 'utf8')), { mcpServers: { 'forge-maestro': { url: '${env:FORGE_MCP_URL}', headers: { Authorization: 'Bearer ${env:FORGE_MCP_TOKEN}' } } } });
  if (process.platform !== 'win32') assert.equal(fs.statSync(file).mode & 0o777, 0o600);
  assert.deepEqual(C.ensureCursorMcpEntry({ homeDir: home }), { ok: true, changed: false }, 'igual: nada a gravar');
  fs.writeFileSync(file, JSON.stringify({ mcpServers: { meu: { url: 'https://x' }, 'forge-maestro': { url: 'velho' } }, outra: 1 })); fs.chmodSync(file, 0o644);
  assert.deepEqual(C.ensureCursorMcpEntry({ homeDir: home }), { ok: true, changed: true });
  const j = JSON.parse(fs.readFileSync(file, 'utf8'));
  assert.deepEqual(j.mcpServers.meu, { url: 'https://x' }, 'os servidores do usuário ficam'); assert.equal(j.outra, 1); assert.equal(j.mcpServers['forge-maestro'].url, '${env:FORGE_MCP_URL}');
  assert.match(fs.readFileSync(`${file}.forge-backup`, 'utf8'), /"velho"/, 'cópia de segurança do arquivo antes da mudança');
  if (process.platform !== 'win32') assert.equal(fs.statSync(file).mode & 0o777, 0o644, 'mantém a permissão do arquivo do usuário');
  assert.ok(!fs.readdirSync(path.dirname(file)).some((f) => f.endsWith('.tmp')), 'sem temporário largado');
  // sobra de um temporário com o mesmo nome (execução anterior que caiu): é descartada, a gravação segue e nada fica para trás
  fs.writeFileSync(`${file}.forge-${process.pid}.tmp`, 'sobra'); fs.writeFileSync(file, '{}');
  assert.deepEqual(C.ensureCursorMcpEntry({ homeDir: home }), { ok: true, changed: true });
  assert.ok(!fs.readdirSync(path.dirname(file)).some((f) => f.endsWith('.tmp')), 'temporário antigo removido');
  // temporário plantado como LINK para um arquivo de fora: o link é descartado (não seguido) e o alvo fica intacto
  {
    const outside = path.join(fs.mkdtempSync(path.join(tmp, 'alvo-')), 'alvo.txt'); fs.writeFileSync(outside, 'NAO MEXER');
    let linked = true; try { fs.symlinkSync(outside, `${file}.forge-${process.pid}.tmp`); } catch { linked = false; } // no Windows sem privilégio de link: pula
    if (linked) {
      fs.writeFileSync(file, '{}'); assert.deepEqual(C.ensureCursorMcpEntry({ homeDir: home }), { ok: true, changed: true });
      assert.equal(fs.readFileSync(outside, 'utf8'), 'NAO MEXER', 'o alvo do link não foi escrito');
      assert.ok(!fs.lstatSync(file).isSymbolicLink(), 'o mcp.json é um arquivo comum'); assert.match(fs.readFileSync(file, 'utf8'), /forge-maestro/);
    }
  }
  // falha no rename (como o EPERM do Windows com o arquivo aberto, simulado aqui): o temporário é apagado e o resultado é ok:false, sem lançar
  {
    const h3 = fs.mkdtempSync(path.join(tmp, 'home-')), f3 = path.join(h3, '.cursor', 'mcp.json'); fs.mkdirSync(path.dirname(f3)); fs.writeFileSync(f3, '{}');
    const orig = fs.renameSync; fs.renameSync = () => { throw Object.assign(new Error('x'), { code: 'EPERM' }); };
    try { const r = C.ensureCursorMcpEntry({ homeDir: h3 }); assert.equal(r.ok, false); assert.match(r.why, /EPERM/); } finally { fs.renameSync = orig; }
    assert.ok(!fs.readdirSync(path.dirname(f3)).some((f) => f.endsWith('.tmp')), 'rename falhou: temporário apagado'); assert.equal(fs.readFileSync(f3, 'utf8'), '{}', 'arquivo do usuário intocado');
  }
  for (const bad of ['{ // comentário', '[1]', '{"mcpServers": []}']) {
    fs.writeFileSync(file, bad); const r = C.ensureCursorMcpEntry({ homeDir: home });
    assert.equal(r.ok, false, bad); assert.match(r.why, /não mexe nele/); assert.equal(fs.readFileSync(file, 'utf8'), bad, 'intocado');
  }
  if (process.platform !== 'win32') {
    const h2 = fs.mkdtempSync(path.join(tmp, 'home-')), real = path.join(h2, 'real.json'); fs.mkdirSync(path.join(h2, '.cursor')); fs.writeFileSync(real, '{}'); fs.symlinkSync(real, path.join(h2, '.cursor', 'mcp.json'));
    assert.equal(C.ensureCursorMcpEntry({ homeDir: h2 }).ok, false, 'link simbólico não é seguido'); assert.equal(fs.readFileSync(real, 'utf8'), '{}');
  }
  assert.equal(C.ensureCursorMcpEntry({ homeDir: '' }).ok, false);
});

test('terminais: o pane do Cursor grava a entrada global, recebe endereço e token só no ambiente; falha ao gravar = pane sem coordenação; Maestro e etapa recusados; vaga de time aceita', async () => {
  const home = fs.mkdtempSync(path.join(tmp, 'home-'));
  const w = world({ homeDir: home, findTemplate: () => ({ id: 'tpl_c', name: 'T', slots: [{ role: 'maestro', provider: 'claude' }, { role: 'builder', provider: 'cursor' }] }) });
  const r = await w.mgr.create({ role: 'builder', provider: 'cursor', templateId: 'tpl_c', slotIndex: 1 });
  assert.equal(r.ok, true, r.error); assert.equal(w.issued[0].file, false);
  const env = w.spawned[0].opts.env;
  assert.equal(env.FORGE_MCP_URL, 'http://127.0.0.1:4999/mcp'); assert.equal(env.FORGE_MCP_TOKEN, 'e'.repeat(48));
  assert.ok(!w.spawned[0].args.some((x) => x.includes('e'.repeat(48)) || x.includes('--approve-mcps')), 'sem token na linha de comando e sem aprovar TODOS os servidores');
  const cfg = fs.readFileSync(path.join(home, '.cursor', 'mcp.json'), 'utf8'); assert.ok(!cfg.includes('e'.repeat(48)) && !cfg.includes('4999'), 'nem token nem porta no arquivo');
  assert.equal((await w.mgr.create({ role: 'maestro', provider: 'cursor' })).code, 'provider_no_lead');
  assert.equal((await w.mgr.create({ role: 'builder', provider: 'cursor' }, { flowWorktreeId: 'wt_1' })).code, 'provider_no_step');
  const h2 = fs.mkdtempSync(path.join(tmp, 'home-')); fs.mkdirSync(path.join(h2, '.cursor')); fs.writeFileSync(path.join(h2, '.cursor', 'mcp.json'), 'lixo');
  const w2 = world({ homeDir: h2 });
  const r2 = await w2.mgr.create({ role: 'builder', provider: 'cursor' });
  assert.equal(r2.ok, true, 'o terminal abre mesmo assim'); assert.equal(w2.spawned[0].opts.env.FORGE_MCP_URL, undefined, 'sem a entrada, sem o endereço: o Maestro o trata como livre');
  assert.equal(fs.readFileSync(path.join(h2, '.cursor', 'mcp.json'), 'utf8'), 'lixo');
});
