// server/github.js: Git e GitHub pelo GitHub CLI, com comandos falsos (nunca usa a conta, o gh nem o git deste computador).
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
import { EventEmitter } from 'node:events';
import { createGithub, findGh, repoSlug, setupGithub, bundledGh } from '../github.js';
import { createTokenGuard } from '../session-token.js';

const tick = () => new Promise((r) => setTimeout(r, 20));
function fake({ account = true, identity = {} } = {}) {
  const calls = [], cfg = { ...identity }, state = { logged: account }, child = new EventEmitter();
  child.stdout = new EventEmitter(); child.stderr = new EventEmitter(); child.kill = () => calls.push('kill');
  const run = async (file, args) => {
    const line = [path.basename(file), ...args].join(' '); calls.push(line);
    if (args[0] === '--version') return { ok: true, out: 'git version 2.50.0' };
    if (args[0] === 'config' && args[2] === '--get') return { ok: !!cfg[args[3]], out: cfg[args[3]] ?? '' };
    if (args[0] === 'config') { cfg[args[2]] = args[3]; return { ok: true, out: '' }; }
    if (args[0] === 'api') return state.logged ? { ok: true, out: 'maria\t42\tMaria S' } : { ok: false, out: '' };
    if (args.includes('get-url')) return { ok: true, out: 'https://x-token:segredo@github.com/maria/loja.git' };
    return { ok: true, out: '' };
  };
  const env = { PATH: '' };
  const gh = createGithub({ run, spawnLogin: (f, args) => { calls.push(args.join(' ')); return child; }, find: () => path.resolve('/ferramentas/gh'), env, platform: 'linux' });
  return { gh, calls, cfg, state, child, env };
}

test('repoSlug: só GitHub, e nunca devolve a URL (que pode carregar uma chave)', () => {
  assert.equal(repoSlug('https://usuario:abc@github.com/a/b.git'), 'a/b');
  assert.equal(repoSlug('git@github.com:a/b-c.git'), 'a/b-c');
  assert.equal(repoSlug('https://evil.example/github.com/a/b'), null);
});

test('findGh: usa o PATH e os lugares conhecidos; sem nada, null', () => {
  const pf = path.resolve('/pf');
  assert.equal(findGh({ env: { PATH: '', ProgramFiles: pf }, platform: 'win32', exists: (f) => f.startsWith(pf) }), path.join(pf, 'GitHub CLI', 'gh.exe'));
  assert.equal(findGh({ env: { PATH: '' }, platform: 'linux', exists: () => false }), null);
  // a cópia embutida só vale quando não há um gh no computador
  const dentro = path.resolve('/app/gh/bin'), doPc = path.resolve('/pc');
  assert.equal(findGh({ env: { PATH: '' }, platform: 'win32', bundled: dentro, exists: (f) => f.startsWith(dentro) }), path.join(dentro, 'gh.exe'));
  assert.equal(findGh({ env: { PATH: doPc }, platform: 'win32', bundled: dentro, exists: () => true }), path.join(doPc, 'gh.exe'));
});

test('status: conta, repositório sem a chave da URL e o gh incluído no PATH dos terminais', async () => {
  const f = fake();
  const s = await f.gh.status({ cwd: '/projeto' });
  assert.equal(s.account.login, 'maria'); assert.equal(s.repo, 'maria/loja'); assert.ok(!JSON.stringify(s).includes('segredo'));
  assert.ok(f.env.PATH.includes('ferramentas'));
});

test('login: mostra o código, e ao confirmar configura o git e preenche o nome e o e-mail privado que faltam', async () => {
  const f = fake({ account: false });
  assert.equal(f.gh.connect().login.state, 'waiting');
  f.child.stderr.emit('data', '! First copy your one-time code: AB12-CD34\nOpen this URL');
  assert.equal((await f.gh.status()).login.code, 'AB12-CD34');
  f.state.logged = true; f.child.emit('close', 0); await tick();
  assert.equal((await f.gh.status()).login.state, 'done');
  assert.ok(f.calls.includes('gh auth setup-git --hostname github.com'));
  assert.equal(f.cfg['user.name'], 'Maria S'); assert.equal(f.cfg['user.email'], '42+maria@users.noreply.github.com');
});

test('login: não troca o nome e o e-mail que já existem; cancelar encerra o gh e limpa', async () => {
  const f = fake({ account: false, identity: { 'user.name': 'Eu', 'user.email': 'eu@x.com' } });
  f.gh.connect(); f.state.logged = true; f.child.emit('close', 0); await tick();
  assert.equal(f.cfg['user.name'], 'Eu');
  const g = fake({ account: false }); g.gh.connect(); g.gh.cancel();
  assert.ok(g.calls.includes('kill')); assert.equal((await g.gh.status()).login, null);
});

test('identidade: recusa vazio, quebra de linha e valor que pareceria opção do git', async () => {
  const f = fake();
  for (const bad of [{}, { name: 'a\nb', email: 'a@b' }, { name: '--file=x', email: 'a@b' }, { name: 'a', email: 'sem-arroba' }]) assert.equal((await f.gh.setIdentity(bad)).ok, false);
  assert.equal((await f.gh.setIdentity({ name: 'Ana', email: 'ana@x.com' })).ok, true);
});

test('rotas: mudar exige a permissão do app, e a leitura exige o token de sessão', async () => {
  const routes = new Map(), app = { get: (p, h) => routes.set(`GET ${p}`, [h]), post: (p, ...h) => routes.set(`POST ${p}`, h) };
  setupGithub(app, { github: fake().gh, enabled: () => false, workspacePath: () => null });
  let code = 200; const res = { status: (c) => { code = c; return res; }, json: () => res };
  routes.get('POST /api/github/connect')[0]({}, res, () => assert.fail('não podia passar'));
  assert.equal(code, 403);
  code = 200; createTokenGuard('a'.repeat(32))({ method: 'GET', path: '/github', get: () => undefined }, res, () => assert.fail('leitura sem token'));
  assert.equal(code, 403);
});

test('projeto: branch, modificados x novos, commits a enviar e os últimos 5 commits de um repositório temporário', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'orch-gh-'));
  const git = (...a) => execFileSync('git', ['-C', dir, '-c', 'user.name=T', '-c', 'user.email=t@t', ...a], { stdio: 'pipe' });
  try {
    const gh = createGithub({ find: () => null });
    assert.equal((await gh.status({ cwd: dir })).project, null);
    git('init', '-q', '-b', 'main');
    for (let i = 1; i <= 6; i++) { fs.writeFileSync(path.join(dir, 'a.txt'), String(i)); git('add', '.'); git('commit', '-qm', `passo ${i}`); }
    fs.writeFileSync(path.join(dir, 'a.txt'), 'mudou'); fs.writeFileSync(path.join(dir, 'novo.txt'), 'x');
    const p = (await gh.status({ cwd: dir })).project;
    assert.equal(p.branch, 'main'); assert.equal(p.changed, 1); assert.equal(p.added, 1); assert.equal(p.ahead, null);
    assert.deepEqual(p.commits.map((c) => c.subject), ['passo 6', 'passo 5', 'passo 4', 'passo 3', 'passo 2']);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test("bundledGh: só em pacote montado, e entrega uma cópia na pasta de dados", () => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), "orch-gh-"));
  try {
    const appRoot = path.join(base, "orchestrator"), dataDir = path.join(base, "dados"), bin = path.join(base, "gh", "bin");
    fs.mkdirSync(appRoot); fs.mkdirSync(bin, { recursive: true }); fs.writeFileSync(path.join(bin, "gh"), "programa");
    assert.equal(bundledGh({ appRoot, dataDir, platform: "linux" }), null, "sem build-info.json (código local) não usa nada de fora");
    fs.writeFileSync(path.join(appRoot, "build-info.json"), "{}");
    const dir = bundledGh({ appRoot, dataDir, platform: "linux" });
    assert.equal(dir, path.join(dataDir, "gh"));
    assert.equal(fs.readFileSync(path.join(dir, "gh"), "utf8"), "programa");
  } finally { fs.rmSync(base, { recursive: true, force: true }); }
});
