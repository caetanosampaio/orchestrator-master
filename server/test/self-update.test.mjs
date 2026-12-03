// Configurações > Atualização (server/self-update.js + client/src/update-view.js): versão, repositório, comando fixo, andamento e rotas.
// Nada aqui roda o envio real: o lançador e o git são injetados; os repositórios são pastas temporárias.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import express from 'express';
import { fileURLToPath } from 'node:url';
import {
  parseVersion, compareVersions, bumpVersion, planVersion, setPackageVersion, setLockVersion, writeVersion,
  readBuildInfo, resolveRepo, localChanges, updateCommandLine, launcherScript, readJob, createSelfUpdate, setupSelfUpdate, repoLockPath, takeRepoLock, lockBusy,
} from '../self-update.js';
import { apiGuard } from '../origin-guard.js';
import { createTokenGuard } from '../session-token.js';
import { itemById, filterNav } from '../../client/src/settings-nav.js';
import { installedText, changesText, targetVersion, confirmLines, jobView, commitHint, shortCommit } from '../../client/src/update-view.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'orch-selfupd-'));
const cleanup = (d) => fs.rmSync(d, { recursive: true, force: true });
const COMMIT = 'a'.repeat(40), HEAD = 'b'.repeat(40);

/** Repositório falso do FORGE: .git, package.json(s), locks (com CRLF, como no checkout do Windows) e o script do envio. */
function fakeRepo(dir, version = '0.1.0') {
  const crlf = (s) => s.replace(/\n/g, '\r\n');
  fs.mkdirSync(path.join(dir, '.git'), { recursive: true });
  fs.mkdirSync(path.join(dir, 'desktop', 'scripts'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'package.json'), crlf(`{\n  "name": "forge",\n  "version": "${version}",\n  "dependencies": {\n    "express": "^4.21.2"\n  }\n}\n`));
  fs.writeFileSync(path.join(dir, 'desktop', 'package.json'), crlf(`{\n  "name": "forge-desktop",\n  "version": "${version}",\n  "devDependencies": {\n    "electron": "^43.8.7"\n  }\n}\n`));
  const lock = (name) => crlf(`{\n  "name": "${name}",\n  "version": "${version}",\n  "lockfileVersion": 3,\n  "packages": {\n    "": {\n      "name": "${name}",\n      "version": "${version}",\n      "dependencies": {\n        "x": "1"\n      }\n    },\n    "node_modules/x": {\n      "version": "1.0.0"\n    }\n  }\n}\n`);
  fs.writeFileSync(path.join(dir, 'package-lock.json'), lock('forge'));
  fs.writeFileSync(path.join(dir, 'desktop', 'package-lock.json'), lock('forge-desktop'));
  fs.writeFileSync(path.join(dir, 'desktop', 'scripts', 'send-win.ps1'), '# falso\r\n');
  return dir;
}
/** Pacote instalado falso: orchestrator/ com package.json e build-info.json apontando para o repositório. */
function fakeApp(dir, { repo, version = '0.1.0', commit = COMMIT } = {}) {
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify({ name: 'forge', version }));
  if (repo !== undefined) fs.writeFileSync(path.join(dir, 'build-info.json'), JSON.stringify({ version, commit, builtAt: '2026-12-01T10:00:00.000Z', repo }));
  return dir;
}
const fakeGit = ({ head = HEAD, ahead = '2', dirty = '' } = {}) => async (repo, args) => {
  if (args[0] === 'rev-parse') return `${head}\n`;
  if (args[0] === 'status') return dirty;
  if (args[0] === 'rev-list') { if (ahead === null) throw new Error('commit desconhecido'); return `${ahead}\n`; }
  throw new Error(`git inesperado: ${args.join(' ')}`);
};

test('versão: patch sobe o último número, "versão grande" sobe o do meio e zera o último; só o formato 0.1.0 é aceito', () => {
  assert.deepEqual(parseVersion('0.1.0'), [0, 1, 0]); assert.equal(parseVersion('0.1'), null); assert.equal(parseVersion('v0.1.0'), null); assert.equal(parseVersion('0.1.0-beta'), null);
  assert.equal(bumpVersion('0.1.0'), '0.1.1'); assert.equal(bumpVersion('0.1.9'), '0.1.10'); assert.equal(bumpVersion('0.1.4', true), '0.2.0');
  assert.throws(() => bumpVersion('x')); assert.equal(compareVersions('0.1.10', '0.1.9'), 1); assert.equal(compareVersions('0.2.0', '0.2.0'), 0);
});

test('planVersion: com mudança sobe a partir da instalada; o código já à frente (envio anterior que falhou) não sobe de novo; sem mudança nada sobe', () => {
  assert.deepEqual(planVersion({ installed: '0.1.0', source: '0.1.0', changed: true }), { from: '0.1.0', to: '0.1.1', write: true });
  assert.deepEqual(planVersion({ installed: '0.1.0', source: '0.1.0', changed: true, big: true }), { from: '0.1.0', to: '0.2.0', write: true });
  assert.deepEqual(planVersion({ installed: '0.1.0', source: '0.1.1', changed: true }), { from: '0.1.0', to: '0.1.1', write: false }, 'já subiu: mantém');
  assert.equal(planVersion({ installed: '0.1.0', source: '0.1.1', changed: true, big: true }).to, '0.2.0', 'quem escolhe "versão grande" depois de uma tentativa de patch sobe o do meio');
  assert.deepEqual(planVersion({ installed: '0.1.3', source: '0.1.3', changed: false }), { from: '0.1.3', to: '0.1.3', write: false });
  assert.equal(planVersion({ installed: '0.1.1', source: '0.1.1', desktop: '0.1.0', changed: false }).write, true, 'desktop/package.json diferente é igualado');
});

test('setPackageVersion/setLockVersion: trocam só o número (CRLF e dependências intactos) e conferem relendo o JSON; os arquivos reais do repositório aceitam', () => {
  const pkg = '{\r\n  "name": "forge",\r\n  "version": "0.1.0",\r\n  "dependencies": { "a": "1.0.0" }\r\n}\r\n';
  const out = setPackageVersion(pkg, '0.1.1'); assert.equal(out, pkg.replace('"0.1.0"', '"0.1.1"')); assert.ok(out.includes('\r\n'));
  const lock = '{\n  "name": "forge",\n  "version": "0.1.0",\n  "packages": {\n    "": {\n      "name": "forge",\n      "version": "0.1.0",\n      "dependencies": { "x": "1" }\n    },\n    "node_modules/x": { "version": "1.0.0" }\n  }\n}\n';
  const j = JSON.parse(setLockVersion(lock, '0.2.0')); assert.equal(j.version, '0.2.0'); assert.equal(j.packages[''].version, '0.2.0'); assert.equal(j.packages['node_modules/x'].version, '1.0.0', 'versão de dependência não muda');
  assert.throws(() => setPackageVersion('{ "name": "x" }', '0.1.1'));
  for (const f of ['package.json', 'desktop/package.json']) assert.equal(JSON.parse(setPackageVersion(fs.readFileSync(path.join(ROOT, f), 'utf8'), '9.9.9')).version, '9.9.9', f);
  for (const f of ['package-lock.json', 'desktop/package-lock.json']) { const l = JSON.parse(setLockVersion(fs.readFileSync(path.join(ROOT, f), 'utf8'), '9.9.9')); assert.equal(l.version, '9.9.9', f); assert.equal(l.packages[''].version, '9.9.9', f); }
});

test('package.json e desktop/package.json do projeto têm a mesma versão', () => {
  const v = (f) => JSON.parse(fs.readFileSync(path.join(ROOT, f), 'utf8')).version;
  assert.equal(v('package.json'), v('desktop/package.json')); assert.ok(parseVersion(v('package.json')));
});

test('writeVersion: grava os quatro arquivos e a função devolvida desfaz tudo', () => {
  const d = fakeRepo(tmp());
  try {
    const before = ['package.json', 'desktop/package.json', 'package-lock.json', 'desktop/package-lock.json'].map((f) => fs.readFileSync(path.join(d, f), 'utf8'));
    const undo = writeVersion(d, '0.1.1');
    for (const f of ['package.json', 'desktop/package.json', 'package-lock.json', 'desktop/package-lock.json']) assert.equal(JSON.parse(fs.readFileSync(path.join(d, f), 'utf8')).version, '0.1.1', f);
    undo();
    assert.deepEqual(['package.json', 'desktop/package.json', 'package-lock.json', 'desktop/package-lock.json'].map((f) => fs.readFileSync(path.join(d, f), 'utf8')), before);
  } finally { cleanup(d); }
});

test('resolveRepo: sem build-info explica; caminho sumido explica; pasta que não é o FORGE explica; checkout roda "do código"; caminho válido passa', () => {
  const base = tmp();
  try {
    const app = fakeApp(path.join(base, 'app'));
    assert.match(resolveRepo({ appRoot: app, buildInfo: readBuildInfo(app) }).reason, /npm run enviar/);
    assert.match(resolveRepo({ appRoot: app, buildInfo: { repo: path.join(base, 'sumiu') } }).reason, /não foi encontrado/);
    assert.equal(resolveRepo({ appRoot: app, buildInfo: { repo: 'relativo/x' } }).ok, false);
    const other = path.join(base, 'outro'); fs.mkdirSync(path.join(other, '.git'), { recursive: true });
    assert.match(resolveRepo({ appRoot: app, buildInfo: { repo: other } }).reason, /não parece ser o repositório do FORGE/);
    const repo = fakeRepo(path.join(base, 'repo'));
    assert.deepEqual(resolveRepo({ appRoot: app, buildInfo: { repo } }), { ok: true, path: repo, fromCode: false });
    assert.equal(resolveRepo({ appRoot: repo, buildInfo: null }).fromCode, true, 'checkout: o próprio código');
    assert.equal(resolveRepo({ appRoot: path.join(repo, 'desktop', 'stage', 'orchestrator'), buildInfo: { repo } }).fromCode, true, 'FORGE TESTE: roda de dentro do repositório');
    const bi = path.join(base, 'bi'); fs.mkdirSync(bi); fs.writeFileSync(path.join(bi, 'build-info.json'), JSON.stringify({ version: '0.1.0', commit: 'nao-e-hash', repo }));
    assert.equal(readBuildInfo(bi).commit, null, 'commit fora do formato é ignorado');
  } finally { cleanup(base); }
});

test('localChanges: commits à frente e arquivos não commitados; commit instalado desconhecido conta como mudança', async () => {
  assert.deepEqual(await localChanges(fakeGit({ ahead: '3', dirty: ' M a\n?? b\n' }), '/r', COMMIT), { head: HEAD, ahead: 3, dirty: 2, changed: true });
  assert.deepEqual(await localChanges(fakeGit({ head: COMMIT }), '/r', COMMIT), { head: COMMIT, ahead: 0, dirty: 0, changed: false });
  assert.equal((await localChanges(fakeGit({ ahead: null }), '/r', COMMIT)).changed, true);
  assert.equal((await localChanges(fakeGit(), '/r', null)).changed, true, 'pacote sem commit registrado');
});

test('comando do envio: o send-win.ps1 do repositório com -Sim e nada mais; aspas simples escapadas; criado pelo WMI fora da árvore do FORGE', () => {
  const cmd = updateCommandLine({ script: "C:\\x\\O'Brien\\desktop\\scripts\\send-win.ps1", log: 'C:\\d\\update\\update.log' });
  const m = /^powershell\.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -EncodedCommand ([A-Za-z0-9+/=]+)$/.exec(cmd); assert.ok(m, cmd);
  const body = Buffer.from(m[1], 'base64').toString('utf16le');
  assert.match(body, /-File 'C:\\x\\O''Brien\\desktop\\scripts\\send-win\.ps1' -Sim 2>&1/);
  assert.match(body, /\$log = 'C:\\d\\update\\update\.log'/); assert.match(body, /FORGE-UPDATE-EXIT/);
  assert.ok(!/-CopiarMeusDados|-SubstituirDadosDoDev|-Pull|-Destacado/.test(body), 'só o envio normal');
  const l = launcherScript({ commandLine: cmd, cwd: "C:\\r'x" });
  assert.match(l, /Invoke-CimMethod -ClassName Win32_Process -MethodName Create/); assert.match(l, /CurrentDirectory = 'C:\\r''x'/);
});

test('readJob: parado, em andamento, concluído, erro, processo morto e sem resposta', () => {
  const d = tmp();
  try {
    assert.equal(readJob({ dir: d }).state, 'idle');
    const st = (o) => fs.writeFileSync(path.join(d, 'state.json'), JSON.stringify({ startedAt: '2026-12-03T10:00:00.000Z', from: '0.1.0', to: '0.1.1', pid: 42, ...o }));
    const log = (t) => fs.writeFileSync(path.join(d, 'update.log'), t);
    const at = Date.parse('2026-12-03T10:05:00.000Z');
    st(); log('FORGE-UPDATE-START x\r\n10:00:01 Montando o pacote...\r\n');
    const r = readJob({ dir: d, alive: () => true, now: at }); assert.equal(r.state, 'running'); assert.deepEqual(r.lines, ['10:00:01 Montando o pacote...']); assert.equal(r.to, '0.1.1');
    assert.match(readJob({ dir: d, alive: () => false, now: at }).error, /terminou sem registrar/);
    assert.match(readJob({ dir: d, alive: () => true, now: at + 60 * 60 * 1000 }).error, /45 minutos/);
    log('\uFEFFFORGE-UPDATE-START x\r\n10:09:00 FIM: FORGE normal e FORGE DEV atualizados.\r\nFORGE-UPDATE-EXIT 0\r\n'); assert.equal(readJob({ dir: d, alive: () => false, now: at }).state, 'done');
    log('10:01:00 Verificando...\r\nO pacote novo NÃO passou na verificação. Nada foi alterado.\r\nFORGE-UPDATE-EXIT 1\r\n');
    const e = readJob({ dir: d, alive: () => false, now: at }); assert.equal(e.state, 'error'); assert.match(e.error, /NÃO passou/);
    log('FORGE-UPDATE-EXIT 0\r\n'); assert.equal(readJob({ dir: d, now: at }).state, 'unknown');
  } finally { cleanup(d); }
});

/** Monta o cenário completo: repositório, pacote instalado, pasta de dados e lançador falso que registra a chamada. */
function scenario({ enabled = true, platform = 'win32', launchOk = true, git = fakeGit(), repoVersion = '0.1.0' } = {}) {
  const base = tmp(), repo = fakeRepo(path.join(base, 'repo'), repoVersion), app = fakeApp(path.join(base, 'app'), { repo }), data = path.join(base, 'data');
  const calls = [];
  const launch = async (a) => { calls.push(a); return launchOk ? { ok: true, pid: 4242 } : { ok: false, error: 'O Windows recusou iniciar a atualização (código 9).' }; };
  const up = createSelfUpdate({ appRoot: app, dataDir: data, enabled: () => enabled, platform, env: {}, git, launch, alive: () => true, lockDir: base });
  return { base, repo, app, data, calls, up };
}

test('status: versão em uso, data e commit da instalada, mudanças locais e as duas versões possíveis', async () => {
  const s = scenario();
  try {
    const st = await s.up.status();
    assert.equal(st.running.version, '0.1.0'); assert.equal(st.running.commit, COMMIT); assert.equal(st.running.packaged, true);
    assert.deepEqual(st.repo, { found: true, path: s.repo });
    assert.equal(st.local.ahead, 2); assert.equal(st.local.changed, true);
    assert.deepEqual(st.next, { patch: '0.1.1', big: '0.2.0', changed: true });
    assert.equal(st.canStart, true); assert.equal(st.blocked, null); assert.equal(st.job.state, 'idle');
    assert.ok(!fs.existsSync(s.data), 'ler o estado não cria nada');
  } finally { cleanup(s.base); }
});

test('start: sobe a versão nos package.json, grava o estado e lança o comando fixo; um segundo pedido com o envio em andamento é recusado', async () => {
  const s = scenario();
  try {
    const r = await s.up.start({ big: false });
    assert.deepEqual(r, { ok: true, from: '0.1.0', to: '0.1.1', versionChanged: true });
    assert.equal(JSON.parse(fs.readFileSync(path.join(s.repo, 'package.json'), 'utf8')).version, '0.1.1');
    assert.equal(JSON.parse(fs.readFileSync(path.join(s.repo, 'desktop', 'package.json'), 'utf8')).version, '0.1.1');
    assert.equal(s.calls.length, 1); assert.equal(s.calls[0].cwd, s.repo);
    const body = Buffer.from(s.calls[0].commandLine.split(' ').at(-1), 'base64').toString('utf16le');
    assert.ok(body.includes(path.join(s.repo, 'desktop', 'scripts', 'send-win.ps1'))); assert.ok(body.includes(path.join(s.data, 'update', 'update.log')));
    const state = JSON.parse(fs.readFileSync(path.join(s.data, 'update', 'state.json'), 'utf8')); assert.equal(state.pid, 4242); assert.equal(state.to, '0.1.1');
    const again = await s.up.start({}); assert.equal(again.ok, false); assert.equal(again.code, 409); assert.equal(s.calls.length, 1);
    assert.equal((await s.up.status()).job.state, 'running');
  } finally { cleanup(s.base); }
});

test('start: "versão grande" sobe o do meio; falha ao lançar desfaz a versão e não deixa estado', async () => {
  const s = scenario({ launchOk: false });
  try {
    const r = await s.up.start({ big: true });
    assert.equal(r.ok, false); assert.match(r.error, /recusou/);
    assert.equal(JSON.parse(fs.readFileSync(path.join(s.repo, 'package.json'), 'utf8')).version, '0.1.0', 'versão desfeita');
    assert.ok(!fs.existsSync(path.join(s.data, 'update', 'state.json')));
    assert.equal(s.calls.length, 1);
  } finally { cleanup(s.base); }
  const b = scenario();
  try { assert.equal((await b.up.start({ big: true })).to, '0.2.0'); } finally { cleanup(b.base); }
});

test('start: bloqueado sem o token do app, fora do Windows, rodando do código e sem repositório; nada é lançado nem escrito', async () => {
  for (const [opts, re] of [[{ enabled: false }, /Só o app instalado/], [{ platform: 'darwin' }, /só no Windows/]]) {
    const s = scenario(opts);
    try {
      const st = await s.up.status(); assert.equal(st.canStart, false); assert.match(st.blocked, re);
      const r = await s.up.start({}); assert.equal(r.ok, false); assert.equal(s.calls.length, 0);
      assert.equal(JSON.parse(fs.readFileSync(path.join(s.repo, 'package.json'), 'utf8')).version, '0.1.0');
    } finally { cleanup(s.base); }
  }
  const base = tmp();
  try {
    const repo = fakeRepo(path.join(base, 'repo')); const calls = [];
    const fromCode = createSelfUpdate({ appRoot: repo, dataDir: path.join(base, 'd'), enabled: () => true, platform: 'win32', env: {}, git: fakeGit(), launch: async (a) => { calls.push(a); return { ok: true, pid: 1 }; } });
    assert.match((await fromCode.status()).blocked, /direto do código/); assert.equal((await fromCode.start({})).ok, false);
    const noRepo = createSelfUpdate({ appRoot: fakeApp(path.join(base, 'app')), dataDir: path.join(base, 'd'), enabled: () => true, platform: 'win32', env: {}, git: fakeGit(), launch: async (a) => { calls.push(a); return { ok: true, pid: 1 }; } });
    const st = await noRepo.status(); assert.equal(st.repo.found, false); assert.match(st.repo.reason, /npm run enviar/); assert.equal(st.canStart, false);
    assert.equal(calls.length, 0);
  } finally { cleanup(base); }
});

// ---------- rotas, com a mesma proteção de origem e token do servidor ----------
async function withServer(updater, fn) {
  const app = express(); const TOKEN = 'T'.repeat(40);
  app.use('/api', apiGuard); app.use('/api', createTokenGuard(TOKEN)); app.use(express.json());
  setupSelfUpdate(app, { updater });
  const srv = await new Promise((r) => { const s = app.listen(0, '127.0.0.1', () => r(s)); });
  const base = `http://127.0.0.1:${srv.address().port}`;
  const call = (method, body, { token = true, origin = true } = {}) => fetch(`${base}/api/update`, { method, headers: { ...(body ? { 'content-type': 'application/json' } : {}), ...(token ? { 'x-orch-token': TOKEN } : {}), ...(origin ? { origin: base } : {}) }, body: body ? JSON.stringify(body) : undefined });
  try { await fn(call); } finally { await new Promise((r) => srv.close(r)); }
}

test('rotas: GET e POST exigem o token e o Origin; o POST só aceita { confirm: true, big? } (caminho, comando ou argumento do cliente = 400)', async () => {
  const got = [];
  const updater = { status: async () => ({ canStart: true }), start: async (a) => { got.push(a); return { ok: true, from: '0.1.0', to: '0.1.1', versionChanged: true }; } };
  await withServer(updater, async (call) => {
    assert.equal((await call('GET', null, { token: false })).status, 403);
    assert.equal((await call('GET')).status, 200);
    assert.equal((await call('POST', { confirm: true }, { token: false })).status, 403);
    assert.equal((await call('POST', { confirm: true }, { origin: false })).status, 403);
    for (const bad of [{}, { confirm: 'yes' }, { confirm: true, path: 'C:\\x' }, { confirm: true, args: ['-CopiarMeusDados'] }, { confirm: true, command: 'calc' }, { confirm: true, big: 'sim' }, [true]]) {
      assert.equal((await call('POST', bad)).status, 400, JSON.stringify(bad));
    }
    assert.equal(got.length, 0, 'nenhum pedido inválido chegou ao envio');
    const ok = await call('POST', { confirm: true, big: true }); assert.equal(ok.status, 202); assert.equal((await ok.json()).to, '0.1.1');
    assert.deepEqual(got, [{ big: true }]);
  });
  await withServer({ status: async () => ({}), start: async () => ({ ok: false, code: 409, error: 'Já há uma atualização em andamento.' }) }, async (call) => {
    const r = await call('POST', { confirm: true }); assert.equal(r.status, 409); assert.match((await r.json()).error, /em andamento/);
  });
});

// ---------- tela ----------
test('tela: textos da versão, das mudanças, da confirmação e do andamento', () => {
  assert.equal(shortCommit(COMMIT), 'aaaaaaa'); assert.equal(shortCommit('x'), '');
  assert.match(installedText({ packaged: true, builtAt: '2026-12-01T10:00:00.000Z', commit: COMMIT }), /2026.*commit aaaaaaa/);
  assert.match(installedText({ packaged: false }), /Sem registro/);
  assert.equal(changesText({ ahead: 1, dirty: 2, changed: true }), '1 commit novo e 2 arquivos não commitados ainda não enviados.');
  assert.equal(changesText({ ahead: 0, dirty: 0, changed: false }), 'Nada novo desde a versão instalada.');
  assert.match(changesText({ ahead: null, dirty: 0, changed: true }), /Não dá para comparar/);
  const st = { next: { patch: '0.1.1', big: '0.2.0', changed: true }, local: { dirty: 3 } };
  assert.equal(targetVersion(st, false), '0.1.1'); assert.equal(targetVersion(st, true), '0.2.0');
  const lines = confirmLines(st).join(' ');
  assert.match(lines, /FORGE normal e no FORGE DEV/); assert.match(lines, /fechado e reaberto/); assert.match(lines, /3 arquivos não commitados vão junto/); assert.match(lines, /não baixa nada/);
  assert.equal(jobView({ state: 'running' }).tone, 'run'); assert.equal(jobView({ state: 'error', error: 'x' }).text, 'x'); assert.equal(jobView({ state: 'idle' }).tone, null);
  assert.match(commitHint({ state: 'done', from: '0.1.0', to: '0.1.1' }), /chore: versão 0\.1\.1/); assert.equal(commitHint({ state: 'done', from: '0.1.1', to: '0.1.1' }), '');
});

test('tela: seção Atualização nas Configurações, só envia { confirm: true, big } depois da confirmação e usa só tokens de cor', () => {
  const src = (f) => fs.readFileSync(path.join(ROOT, 'client', 'src', f), 'utf8');
  assert.equal(itemById('atualizacao').label, 'Atualização'); assert.ok(filterNav('versao').flatMap((g) => g.items.map((i) => i.id)).includes('atualizacao'));
  assert.match(src('pages/Settings.jsx'), /atualizacao: <UpdateSection \/>/);
  const ui = src('components/settings/UpdateSection.jsx');
  const posts = ui.match(/api\.post\([^)]*\)/g) ?? []; assert.deepEqual(posts, ["api.post('/api/update', { confirm: true, big })"], 'um único POST, com corpo fixo');
  assert.ok(ui.lastIndexOf('Atualizar agora') > ui.indexOf('{asking && st.canStart'), 'o envio só existe dentro da confirmação');
  assert.ok(!/useEffect\([^)]*start/.test(ui), 'nunca dispara sozinho');
  const css = src('settings.css'), block = css.slice(css.indexOf('Configurações > Atualização'));
  assert.ok(block.length > 0 && !/#[0-9a-f]{3,8}\b|rgb\(/i.test(block), 'cores só por token');
});

test('trava por repositório: um envio vindo de outro FORGE (outra pasta de dados) bloqueia; trava velha ou de processo morto é retomada', async () => {
  const s = scenario();
  try {
    const lock = repoLockPath(s.repo, s.base);
    assert.equal(lock, repoLockPath(s.repo.toUpperCase(), s.base), 'mesmo repositório, sem diferenciar maiúsculas');
    fs.writeFileSync(lock, JSON.stringify({ at: Date.now(), pid: 777 }));
    const st = await s.up.status(); assert.equal(st.canStart, false); assert.match(st.blocked, /outro FORGE/);
    assert.equal((await s.up.start({})).ok, false); assert.equal(s.calls.length, 0);
    assert.equal(JSON.parse(fs.readFileSync(path.join(s.repo, 'package.json'), 'utf8')).version, '0.1.0', 'nada escrito');
    assert.equal(takeRepoLock(lock, { alive: () => true, now: Date.now() }), false);
    assert.equal(takeRepoLock(lock, { alive: () => false, now: Date.now() }), true, 'processo morto: retoma');
    fs.writeFileSync(lock, JSON.stringify({ at: Date.now() - 2 * 60 * 60 * 1000, pid: null }));
    assert.equal(lockBusy(lock, { alive: () => true }), false, 'passou do limite: velha');
    fs.rmSync(lock);
    assert.equal((await s.up.start({})).ok, true); assert.equal(JSON.parse(fs.readFileSync(lock, 'utf8')).pid, 4242, 'a trava guarda o pid do envio');
  } finally { cleanup(s.base); }
});

test('writeVersion: desfazer não sobrescreve um arquivo editado depois (um agente trabalhando no repositório)', () => {
  const d = fakeRepo(tmp());
  try {
    const undo = writeVersion(d, '0.1.1');
    const edited = fs.readFileSync(path.join(d, 'package.json'), 'utf8').replace('"express"', '"express2"');
    fs.writeFileSync(path.join(d, 'package.json'), edited);
    undo();
    assert.equal(fs.readFileSync(path.join(d, 'package.json'), 'utf8'), edited, 'a edição de outro fica');
    assert.equal(JSON.parse(fs.readFileSync(path.join(d, 'desktop', 'package.json'), 'utf8')).version, '0.1.0', 'o resto volta');
  } finally { cleanup(d); }
});
