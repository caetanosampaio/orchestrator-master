// OpenCode com o Maestro (server/providers/opencode.js): versão da CLI -> --standalone, --auto só com acesso total, arquivos do pane (OPENCODE_CONFIG com o MCP do FORGE,
// token só no ambiente via {env:...}, papel e pré-aprovação só do servidor do FORGE), leitor do OSC 7501 (sequências vistas ao vivo na 2.5.1) e o pane aberto pelo terminals.js.
// PTY SIMULADO e CLI FALSA (um script node que só responde --version); banco em memória; ORCH_DATA_DIR temporário. Nenhuma CLI real nem a 4317.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';

const tmp = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'orch-opencode-')));
process.env.ORCH_DATA_DIR = path.join(tmp, 'data');
const O = await import('../providers/opencode.js');
const P = await import('../providers/index.js');
const T = await import('../terminals.js');
after(() => fs.rmSync(tmp, { recursive: true, force: true }));

const TOKEN = 'e'.repeat(48), MCP = { url: 'http://127.0.0.1:4999/mcp', serverName: 'forge_ab12cd', token: TOKEN };
const fakeCli = (version) => { const f = path.join(tmp, `fake-opencode-${version.replace(/\W/g, '_')}.mjs`); fs.writeFileSync(f, `if (process.argv.includes('--version')) console.log(${JSON.stringify(version)}); else process.exit(3);\n`); return { file: process.execPath, args: [f], viaShell: false }; };

test('versão: lê "opencode v2.5.1" e variações; texto sem versão = null', () => {
  assert.deepEqual(O.parseOpencodeVersion('opencode v2.5.1\n'), { major: 2, minor: 5, patch: 1, text: '2.5.1' });
  assert.equal(O.parseOpencodeVersion('1.19.6').major, 1);
  assert.equal(O.parseOpencodeVersion('opencode version 10.0.12 (build)').major, 10);
  for (const bad of ['', 'opencode', 'v2.5', '2.5.1.4', null, undefined, 'ip 127.0.0.1']) assert.equal(O.parseOpencodeVersion(bad), null, String(bad));
});

test('leitor da versão: uma leitura por executável (cache); falha tenta de novo só depois de 1 min; wrapper .cmd pela linha do cmd.exe; caminho com aspas nem é executado', () => {
  const calls = []; let clock = 0, out = { status: 0, stdout: 'opencode v2.5.1\n' };
  const read = O.createVersionReader({ run: (file, args, opts) => { calls.push({ file, args, opts }); return out; }, now: () => clock });
  const cmd = { file: '/bin/opencode', args: [], viaShell: false };
  assert.equal(read(cmd).major, 2); assert.equal(read(cmd).major, 2); assert.equal(calls.length, 1, 'lida uma vez só');
  assert.deepEqual(calls[0].args, ['--version']); assert.equal(calls[0].opts.windowsHide, true); assert.ok(calls[0].opts.timeout > 0);
  assert.equal(Object.keys(calls[0].opts.env).some((k) => /^(CLAUDE_|ANTHROPIC_)/i.test(k)), false, 'sem as variáveis do Claude');
  out = { status: 1, stdout: '' };
  const other = { file: '/outro/opencode', args: [], viaShell: false };
  assert.equal(read(other), null); assert.equal(read(other), null); assert.equal(calls.length, 2, 'falha guardada por um tempo');
  clock += 61_000; out = { status: 0, stdout: 'opencode v1.19.6' };
  assert.equal(read(other).major, 1, 'depois de 1 min tenta de novo'); assert.equal(calls.length, 3);
  const shim = { file: 'C:\\Windows\\system32\\cmd.exe', args: ['/d', '/s', '/c', 'C:\\npm\\opencode.cmd'], viaShell: true };
  out = { status: 0, stdout: 'opencode v2.5.1' };
  assert.equal(read(shim).major, 2);
  assert.deepEqual(calls[3].args, ['/d', '/v:off', '/s', '/c', '""C:\\npm\\opencode.cmd" --version"']); assert.equal(calls[3].opts.windowsVerbatimArguments, true);
  const n = calls.length;
  for (const bad of ['C:\\a"b\\opencode.cmd', 'C:\\100%\\opencode.cmd']) assert.equal(read({ ...shim, args: ['/d', '/s', '/c', bad] }), null, bad);
  assert.equal(calls.length, n, 'caminho perigoso não chega ao cmd.exe');
  assert.equal(read(null), null); assert.equal(read({ file: '' }), null);
  const thrower = O.createVersionReader({ run: () => { throw new Error('ENOENT'); } });
  assert.equal(thrower(cmd), null, 'erro ao executar = versão desconhecida');
});

test('leitor da versão de verdade (spawnSync) com uma CLI falsa', () => {
  const read = O.createVersionReader();
  assert.equal(read(fakeCli('opencode v2.5.1')).text, '2.5.1');
  assert.equal(read(fakeCli('opencode v1.19.6')).major, 1);
  assert.equal(read({ file: path.join(tmp, 'nao-existe'), args: [], viaShell: false }), null);
});

test('paneArgs: --standalone só com a CLI 2.x; --auto só com acesso total (true estrito); 1.x ou versão desconhecida: nada; somente leitura e retomada recusadas', () => {
  const by = (major) => O.createOpencodeProvider({ versionOf: () => (major === null ? null : { major }) });
  assert.deepEqual(by(2).paneArgs({}), ['--standalone']);
  assert.deepEqual(by(3).paneArgs({ fullAccess: true }), ['--standalone', '--auto']);
  for (const v of ['true', 1, undefined, false]) assert.deepEqual(by(2).paneArgs({ fullAccess: v }), ['--standalone'], String(v));
  assert.deepEqual(by(1).paneArgs({ fullAccess: true }), [], 'a 1.x recusa --standalone (o terminal fechava)');
  assert.deepEqual(by(null).paneArgs({ fullAccess: true }), []);
  assert.throws(() => by(2).paneArgs({ readOnly: true }), /somente leitura/);
  for (const mode of ['resume', 'fork']) assert.throws(() => by(2).paneArgs({ mode }), /não oferece retomada/);
  const seen = [];
  const spy = O.createOpencodeProvider({ versionOf: (c) => { seen.push(c); return { major: 2 }; } });
  const command = { file: '/x/opencode', args: [], viaShell: false };
  spy.paneArgs({ command }); spy.paneFiles({ dir: '/d', mcp: MCP, command });
  assert.deepEqual(seen, [command, command], 'a versão é a do executável que vai abrir');
  assert.ok(!by(2).paneArgs({ fullAccess: true, prompt: 'Voce e o CONSTRUTOR', mcp: MCP }).some((x) => x.includes(TOKEN) || /CONSTRUTOR|mcp/i.test(x)), 'nada de papel, MCP ou token na linha de comando');
});

test('arquivos do pane: OPENCODE_CONFIG com o MCP do FORGE (token só por {env:FORGE_MCP_TOKEN}), papel em instructions e pré-aprovação só do servidor do FORGE', () => {
  const dir = path.join(tmp, 'pane', 'term_abc');
  const out = O.opencodePaneFiles({ dir, prompt: '  Voce e o CONSTRUTOR  ', mcp: MCP });
  assert.deepEqual(Object.keys(out.files).sort(), ['forge-role.md', 'opencode.json']);
  assert.deepEqual(out.env, { OPENCODE_CONFIG: path.join(dir, 'opencode.json') }); assert.deepEqual(out.args, []);
  const cfg = JSON.parse(out.files['opencode.json']);
  assert.deepEqual(cfg.mcp, { forge_ab12cd: { type: 'remote', url: MCP.url, headers: { Authorization: 'Bearer {env:FORGE_MCP_TOKEN}' }, enabled: true } });
  assert.deepEqual(cfg.permission, { 'forge_ab12cd_*': 'allow' }, 'só as ferramentas do FORGE; nenhum "*"');
  assert.deepEqual(cfg.instructions, [path.join(dir, 'forge-role.md').split(path.sep).join('/')]);
  assert.equal(out.files['forge-role.md'], 'Voce e o CONSTRUTOR\n');
  for (const content of Object.values(out.files)) assert.ok(!content.includes(TOKEN), 'o token nunca vai para arquivo');
  assert.equal(O.MCP_TOKEN_ENV, 'FORGE_MCP_TOKEN');
  // sem papel: só a configuração
  const noRole = O.opencodePaneFiles({ dir, prompt: '   ', mcp: MCP });
  assert.deepEqual(Object.keys(noRole.files), ['opencode.json']); assert.equal(JSON.parse(noRole.files['opencode.json']).instructions, undefined);
  // dados inválidos: nenhuma coordenação
  const empty = { files: {}, env: {}, args: [] };
  for (const mcp of [null, { ...MCP, url: 'http://evil.example/mcp' }, { ...MCP, url: 'http://127.0.0.1:4999/mcp?x' }, { ...MCP, serverName: 'a.b"c' }, { ...MCP, serverName: '' }, { ...MCP, token: 'abc' }, { ...MCP, token: undefined }]) {
    assert.deepEqual(O.opencodePaneFiles({ dir, prompt: 'x', mcp }), empty, JSON.stringify(mcp));
  }
  assert.deepEqual(O.opencodePaneFiles({ dir: null, prompt: 'x', mcp: MCP }), empty, 'sem pasta do pane');
  // pelo provedor: só com a CLI 2.x
  assert.deepEqual(O.createOpencodeProvider({ versionOf: () => ({ major: 1 }) }).paneFiles({ dir, prompt: 'x', mcp: MCP }), empty, '1.x: terminal livre');
  assert.deepEqual(O.createOpencodeProvider({ versionOf: () => null }).paneFiles({ dir, prompt: 'x', mcp: MCP }), empty);
  assert.ok(O.createOpencodeProvider({ versionOf: () => ({ major: 2 }) }).paneFiles({ dir, prompt: 'x', mcp: MCP }).files['opencode.json']);
});

test('estado pelo OSC 7501 (sequências vistas na 2.5.1): idle, working (com id= antes de app= e título longo), blocked de permissão; clear e outras apps ignorados', () => {
  const S = O.opencodeOscState, osc = (v, end = '\x07') => `\x1b]7501;${v}${end}`;
  assert.deepEqual(S(osc('state=idle:app=opencode')), { state: 'idle', carry: '' });
  assert.equal(S(osc('state=working:app=opencode:title=TmV3IHNlc3Npb24gLSAyMDI2LTEyLTEwVDAyOjI5OjMyLjk5N1o=')).state, 'running');
  assert.equal(S(osc('state=working:id=ses_da237293affeYbZBhtPnh5M0xc:app=opencode:title=Q2hhbWFyIHJlcG9ydF9kb25lIG5v+/==')).state, 'running', 'campos em qualquer ordem; base64 com + e /');
  assert.equal(S(osc('state=blocked:kind=permission:app=opencode:title=cmVwb3J0X2RvbmU=:msg=UGVybWlzc2lvbiBuZWVkcyBpbnB1dA==', '\x1b\\')).state, 'waiting', 'terminador ST');
  assert.equal(S(osc('state=clear:id=ses_x')).state, null, 'clear (sem app) não muda nada');
  assert.equal(S(osc('state=working:app=opencode') + osc('state=clear:id=ses_x') + osc('state=idle:app=opencode')).state, 'idle', 'vale o último');
  assert.equal(S(osc('state=working:app=copilot')).state, null, 'outra app');
  assert.equal(S(osc('state=dancing:app=opencode')).state, null, 'estado desconhecido');
  assert.equal(S(osc('?')).state, null, 'a consulta 7501;? não é estado');
  assert.equal(S('texto comum').state, null);
  const cut = S(`saída\x1b]7501;state=work`); assert.equal(cut.state, null); assert.equal(cut.carry, '\x1b]7501;state=work');
  assert.equal(S('ing:app=opencode\x07', cut.carry).state, 'running', 'sequência cortada entre dois pedaços');
  assert.equal(S('\x1b]7501;' + 'x'.repeat(800)).carry, '', 'sequência sem fim e longa demais não fica presa');
});

test('registro: OpenCode coordena, lidera e entra em etapas; sem planejador (sem somente leitura); credencial pelo ambiente; modos de permissão honestos', () => {
  const p = P.getProvider('opencode');
  assert.equal(P.coordinates('opencode'), true); assert.equal(P.needsProof('opencode'), false); assert.equal(P.canLead('opencode'), true); assert.equal(P.canStep('opencode'), true);
  assert.equal(P.canPlan('opencode'), false); assert.equal(P.providerCan('opencode', 'readOnly'), false);
  assert.equal(p.mcpTransport, 'env'); assert.equal(p.mcpTokenEnv, 'FORGE_MCP_TOKEN');
  assert.deepEqual([...p.permissionModes], ['bypass']);
  assert.match(p.permissionsNote, /permissões seguem a configuração do próprio OpenCode/); assert.match(p.permissionsNote, /--auto/);
  assert.match(p.notFoundMessage, /não foi encontrado no PATH/); assert.match(p.notFoundMessage, /versão 2/);
  assert.equal(P.coordinationBlock('opencode', { role: 'maestro' }), null); assert.equal(P.coordinationBlock('opencode', { group: true, step: true }), null);
});

function world(command, over = {}) {
  const spawned = [], issued = []; let pid = 1_940_000_000, n = 0;
  const lib = { spawn(file, args, opts) { const p = { pid: ++pid, file, args, opts, onData(cb) { p.feed = cb; }, onExit(cb) { p.exitCb = cb; }, write() {}, resize() {}, exit(code = 0) { p.exitCb({ exitCode: code }); } }; spawned.push(p); return p; } };
  const ws = path.join(tmp, `ws${Math.random().toString(16).slice(2)}`); fs.mkdirSync(ws, { recursive: true });
  const db = { settings: { activeWorkspaceId: 'ws1' }, workspaces: [{ id: 'ws1', name: 'W', path: ws }], worktrees: [], topics: [] };
  const mcp = { serverName: 'forge_ab12cd', issue: (a) => { issued.push(a); return a.file === false ? { token: TOKEN, url: 'http://127.0.0.1:4999/mcp' } : { configPath: `/tmp/${a.terminalId}.json` }; }, revoke() {} };
  const paneFilesDir = path.join(tmp, `pane-files-${Math.random().toString(16).slice(2)}`);
  const mgr = T.createTerminalManager({ db, ptyLib: lib, resolveCommand: () => ({ file: '/fake/claude', args: [], viaShell: false }), resolveCommands: { opencode: () => command },
    killTree: () => {}, waitFor: () => true, newSessionId: () => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`, mcp, track: () => ({ release() {} }),
    inspectConfig: async () => [], sweepMs: 0, usage: { read: () => ({ total: 5 }), has: () => true, forget() {} }, persist: () => {}, paneFilesDir, ...over });
  return { spawned, issued, db, mgr, paneFilesDir };
}

test('terminal com a CLI 2.x: --standalone, OPENCODE_CONFIG na pasta do pane, token só no ambiente (nunca em arquivo nem na linha de comando), papel e estado pelo OSC; pasta apagada no fim', async () => {
  const w = world(fakeCli('opencode v2.5.1'));
  const r = await w.mgr.create({ role: 'builder', provider: 'opencode' });
  assert.equal(r.ok, true, r.error);
  const p = w.spawned[0], env = p.opts.env, pd = path.join(w.paneFilesDir, r.session.id);
  assert.equal(p.file, process.execPath); assert.deepEqual(p.args.slice(1), ['--standalone']);
  assert.equal(w.issued.length, 1); assert.equal(w.issued[0].file, false, 'credencial sem arquivo do Maestro');
  assert.equal(env.FORGE_MCP_TOKEN, TOKEN); assert.equal(env.OPENCODE_CONFIG, path.join(pd, 'opencode.json'));
  assert.ok(!p.args.some((x) => x.includes(TOKEN)), 'nunca na linha de comando');
  for (const f of fs.readdirSync(pd)) assert.ok(!fs.readFileSync(path.join(pd, f), 'utf8').includes(TOKEN), `${f}: sem token`);
  const cfg = JSON.parse(fs.readFileSync(path.join(pd, 'opencode.json'), 'utf8'));
  assert.equal(cfg.mcp.forge_ab12cd.url, 'http://127.0.0.1:4999/mcp'); assert.deepEqual(cfg.permission, { 'forge_ab12cd_*': 'allow' });
  assert.match(fs.readFileSync(path.join(pd, 'forge-role.md'), 'utf8'), /CONSTRUTOR/);
  if (process.platform !== 'win32') { assert.equal(fs.statSync(path.join(pd, 'opencode.json')).mode & 0o777, 0o600); assert.equal(fs.statSync(pd).mode & 0o777, 0o700); }
  const state = () => w.mgr.get(r.session.id).agent?.state ?? null;
  p.feed('\x1b]7501;state=working:id=ses_x:app=opencode:title=YQ==\x07'); assert.equal(state(), 'running');
  p.feed('\x1b]7501;state=blocked:kind=permission:app=opencode\x07'); assert.equal(state(), 'waiting');
  p.feed('\x1b]7501;state=clear:id=ses_x\x07\x1b]7501;state=idle:app=opencode\x07'); assert.equal(state(), 'idle');
  p.exit(0); assert.ok(!fs.existsSync(pd), 'pasta do pane apagada no fim');
});

test('terminal: OpenCode pode ser o Maestro e vaga de time; com a CLI 1.x abre como terminal livre (sem --standalone e sem arquivos)', async () => {
  const w = world(fakeCli('opencode v2.5.1'));
  const m = await w.mgr.create({ role: 'maestro', provider: 'opencode' });
  assert.equal(m.ok, true, m.error); assert.ok(fs.existsSync(path.join(w.paneFilesDir, m.session.id, 'opencode.json')));
  // CLI 1.x (ou de versão desconhecida): o terminal abre sem --standalone, sem arquivos e SEM credencial no ambiente; o registro não promete coordenação (usesMcp false),
  // e é isso que faz Maestro, time e etapa o recusarem
  const old = world(fakeCli('opencode v1.19.6'));
  const r = await old.mgr.create({ role: 'builder', provider: 'opencode' });
  assert.equal(r.ok, true, r.error);
  assert.deepEqual(old.spawned[0].args.slice(1), [], 'a 1.x recusa --standalone');
  assert.equal(old.spawned[0].opts.env.OPENCODE_CONFIG, undefined);
  assert.equal(old.spawned[0].opts.env.FORGE_MCP_TOKEN, undefined, 'sem coordenação, sem credencial no ambiente do processo');
  assert.equal(fs.existsSync(path.join(old.paneFilesDir, r.session.id)), false, 'nenhum arquivo do pane');
  const rec = old.db.terminalSessions.find((x) => x.id === r.session.recordId); assert.equal(rec.usesMcp, false, 'nem o histórico');
  const unknown = world(fakeCli('versao-ilegivel')), u = await unknown.mgr.create({ role: 'reviewer', provider: 'opencode' });
  assert.equal(u.ok, true); assert.equal(unknown.spawned[0].opts.env.FORGE_MCP_TOKEN, undefined, 'versão desconhecida: sem credencial');
});

test('leitor da versão: sucesso vale por 10 min (troca de CLI no mesmo caminho é percebida); falha tenta de novo em 1 min', () => {
  let clock = 0, out = { status: 0, stdout: 'opencode v2.5.1' }, n = 0;
  const read = O.createVersionReader({ run: () => { n++; return out; }, now: () => clock });
  const cmd = { file: '/bin/opencode', args: [], viaShell: false };
  assert.equal(read(cmd).major, 2); clock = 599_000; read(cmd); assert.equal(n, 1);
  out = { status: 0, stdout: '1.19.6' }; clock = 601_000;
  assert.equal(read(cmd).major, 1, 'depois de 10 min lê de novo'); assert.equal(n, 2);
});
