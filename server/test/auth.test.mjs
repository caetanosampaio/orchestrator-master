// Login do FORGE (auth.js + auth-config.js): Supabase Auth contra um servidor GoTrue FALSO em 127.0.0.1 (nunca o real). Pasta de dados temporária por teste.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { createHash, randomBytes } from 'node:crypto';
import express from 'express';
import { createTokenGuard } from '../session-token.js';

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'orch-auth-'));
const A = await import('../auth.js');
const C = await import('../auth-config.js');
const { apiGuard } = await import('../origin-guard.js');

const KEY = 'sb_publishable_test_0123456789abcdef';
const PASS = 'senha-forte-123';
const b64url = (b) => Buffer.from(b).toString('base64url');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(fn, ms = 3000) { const end = Date.now() + ms; while (Date.now() < end) { if (await fn()) return true; await sleep(20); } return false; }
const SECRET_RE = /\b(?:at|rt)_\d+\b/; // formato dos tokens do servidor falso

// ---------- GoTrue falso ----------
function fakeSupabase() {
  const st = { users: new Map(), byId: new Map(), refresh: new Map(), access: new Set(), codes: new Map(), calls: [], autoconfirm: false, expiresIn: 3600, n: 0, refreshMode: null, rateLimit: false, weak: false, revoked: [] };
  const userJson = (u) => ({ id: u.id, email: u.email, user_metadata: { full_name: u.name, avatar_url: u.avatar }, app_metadata: { provider: u.provider ?? 'email' }, identities: [{ provider: u.provider ?? 'email' }] });
  const issue = (u) => { const i = ++st.n, at = `at_${i}`, rt = `rt_${i}`; st.refresh.set(rt, { userId: u.id, valid: true }); st.access.add(at); return { access_token: at, refresh_token: rt, token_type: 'bearer', expires_in: st.expiresIn, user: userJson(u) }; };
  const addUser = (o) => { const u = { id: `user-${++st.n}`, confirmed: true, ...o }; st.users.set(u.email, u); st.byId.set(u.id, u); return u; };
  const server = http.createServer(async (req, res) => {
    const u = new URL(req.url, 'http://x');
    let raw = ''; for await (const c of req) raw += c;
    let body = {}; try { body = raw ? JSON.parse(raw) : {}; } catch { body = {}; }
    const grant = u.searchParams.get('grant_type');
    st.calls.push({ method: req.method, path: u.pathname, grant, scope: u.searchParams.get('scope'), apikey: req.headers.apikey, auth: req.headers.authorization ?? null, body });
    const json = (code, o) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(o === undefined ? '' : JSON.stringify(o)); };
    if (req.headers.apikey !== KEY) return json(401, { message: 'Invalid API key' });
    if (st.rateLimit) return json(429, { code: 429, error_code: 'over_request_rate_limit', msg: 'Request rate limit reached' });
    if (u.pathname === '/auth/v1/signup') {
      if (st.weak) return json(422, { code: 422, error_code: 'weak_password', msg: 'Password is known to be weak and easy to guess' });
      if (st.users.has(body.email)) return st.autoconfirm ? json(422, { code: 422, error_code: 'user_already_exists', msg: 'User already registered' }) : json(200, { id: 'obfuscated', email: body.email, user_metadata: {}, app_metadata: { provider: 'email' }, identities: [] });
      const usr = addUser({ email: body.email, password: body.password, name: body.data?.full_name, confirmed: st.autoconfirm });
      return json(200, st.autoconfirm ? issue(usr) : userJson(usr));
    }
    if (u.pathname === '/auth/v1/token' && grant === 'password') {
      const usr = st.users.get(body.email);
      if (!usr || usr.password !== body.password) return json(400, { code: 400, error_code: 'invalid_credentials', msg: 'Invalid login credentials' });
      if (!usr.confirmed) return json(400, { code: 400, error_code: 'email_not_confirmed', msg: 'Email not confirmed' });
      return json(200, issue(usr));
    }
    if (u.pathname === '/auth/v1/token' && grant === 'refresh_token') {
      if (st.refreshMode === '500') return json(500, { msg: 'boom interno com detalhe' });
      const rec = st.refresh.get(body.refresh_token);
      if (!rec || !rec.valid || st.refreshMode === 'invalid') return json(400, { code: 400, error_code: 'refresh_token_not_found', msg: 'Invalid Refresh Token: Refresh Token Not Found' });
      rec.valid = false;
      return json(200, issue(st.byId.get(rec.userId)));
    }
    if (u.pathname === '/auth/v1/token' && grant === 'pkce') {
      const c = st.codes.get(body.auth_code);
      if (!c || b64url(createHash('sha256').update(String(body.code_verifier)).digest()) !== c.challenge) return json(400, { code: 400, error_code: 'bad_code_verifier', msg: 'code challenge does not match previously saved code verifier' });
      st.codes.delete(body.auth_code);
      return json(200, issue(c.user));
    }
    if (u.pathname === '/auth/v1/logout' && req.method === 'POST') { const t = String(req.headers.authorization ?? '').replace(/^Bearer /, ''); st.access.delete(t); st.revoked.push(t); return json(204); }
    if (u.pathname === '/auth/v1/recover') return json(200, {});
    if (u.pathname === '/auth/v1/user') { const t = String(req.headers.authorization ?? '').replace(/^Bearer /, ''); return st.access.has(t) ? json(200, { id: 'x' }) : json(401, { msg: 'invalid JWT' }); }
    return json(404, { msg: 'not found' });
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => { st.url = `http://127.0.0.1:${server.address().port}`; st.addUser = addUser; st.close = () => new Promise((r) => { server.closeAllConnections?.(); server.close(() => r()); }); resolve(st); }));
}

const fake = await fakeSupabase();
let offline = false;
const fetchFn = (...a) => (offline ? Promise.reject(new TypeError('fetch failed')) : fetch(...a));
const created = [];
let dirN = 0;
const logs = [];
const newDir = () => { const d = path.join(root, `d${++dirN}`); fs.mkdirSync(d); return d; };
function mk(opts = {}) {
  const auth = A.createAuth({ dataDir: opts.dataDir ?? newDir(), env: { FORGE_SUPABASE_URL: fake.url, FORGE_SUPABASE_KEY: KEY }, fetchFn, log: (m) => logs.push(m), ...opts });
  created.push(auth);
  return auth;
}
const calls = (pred) => fake.calls.filter(pred).length;
let emailN = 0;
const newEmail = () => `pessoa${++emailN}@exemplo.com`;
function confirmedUser(extra = {}) { const email = newEmail(); fake.addUser({ email, password: PASS, name: 'Ana Teste', ...extra }); return email; }

test.afterEach(() => { offline = false; Object.assign(fake, { autoconfirm: false, expiresIn: 3600, refreshMode: null, rateLimit: false, weak: false }); });
test.after(async () => {
  for (const a of created) a.close();
  await fake.close();
  fs.rmSync(root, { recursive: true, force: true, maxRetries: 5 });
});

// ---------- configuração ----------
test('auth-config: URL fixa, override por env só https (ou http em loopback), chave secreta recusada', () => {
  assert.equal(C.SUPABASE_URL, 'https://pkzfyipnrhzaypznpmmw.supabase.co');
  const d = C.authConfig({});
  assert.equal(d.url, C.SUPABASE_URL);
  if (C.SUPABASE_PUBLISHABLE_KEY === '') assert.equal(d.configured, false); // sem chave fixa ainda: não configurado
  assert.deepEqual(C.authConfig({ FORGE_SUPABASE_URL: fake.url, FORGE_SUPABASE_KEY: KEY }), { url: fake.url, key: KEY, configured: true, error: null });
  assert.equal(C.authConfig({ FORGE_SUPABASE_URL: 'https://x.supabase.co/', FORGE_SUPABASE_KEY: KEY }).url, 'https://x.supabase.co');
  for (const bad of ['http://evil.example', 'https://x.supabase.co/auth', 'https://u:p@x.supabase.co', 'https://x.supabase.co?a=1', 'ftp://x', 'lixo']) { const c = C.authConfig({ FORGE_SUPABASE_URL: bad, FORGE_SUPABASE_KEY: KEY }); assert.equal(c.configured, false, bad); assert.equal(c.url, null, bad); }
  const jwt = (role) => ['eyJhbGciOiJIUzI1NiJ9', b64url(JSON.stringify({ role, iss: 'supabase' })), 'assinatura_falsa_xyz'].join('.');
  for (const secret of [jwt('service_role'), 'sb_secret_0123456789abcdefghij']) { const c = C.authConfig({ FORGE_SUPABASE_URL: fake.url, FORGE_SUPABASE_KEY: secret }); assert.equal(c.configured, false); assert.equal(c.key, ''); assert.match(c.error, /service_role/); assert.ok(!JSON.stringify(c).includes(secret)); }
  assert.equal(C.authConfig({ FORGE_SUPABASE_URL: fake.url, FORGE_SUPABASE_KEY: jwt('anon') }).configured, true);
  assert.equal(C.authConfig({ FORGE_SUPABASE_URL: fake.url, FORGE_SUPABASE_KEY: 'chave com espaço e <tag>' }).configured, false);
});

test('não configurado: status claro e ações com 503, sem nenhuma chamada de rede', async () => {
  const before = fake.calls.length;
  const auth = mk({ config: { url: fake.url, key: '', configured: false, error: null } });
  assert.deepEqual(auth.status(), { configured: false, signedIn: false, user: null, pending: null, lastError: null });
  for (const r of [await auth.signIn({ email: 'a@b.co', password: PASS }), await auth.signUp({ email: 'a@b.co', password: PASS }), await auth.reset({ email: 'a@b.co' }), await auth.oauthStart({ provider: 'google' })]) { assert.equal(r.ok, false); assert.equal(r.status, 503); assert.match(r.error, /não configurado/); }
  assert.deepEqual(await auth.signOut(), { ok: true, status: 200 });
  assert.deepEqual(auth.oauthCancel(), { ok: true, status: 200 });
  assert.equal(fake.calls.length, before);
});

// ---------- cadastro e entrada ----------
test('cadastro com confirmação: sem sessão até confirmar; e-mail repetido recebe a MESMA resposta (não revela quem tem conta); depois de confirmar entra', async () => {
  const auth = mk(), email = newEmail();
  const r = await auth.signUp({ email, password: PASS, name: '  Ana Souza  ' });
  assert.deepEqual(r, { ok: true, status: 200, needsConfirmation: true });
  assert.equal(fs.existsSync(auth.file), false);
  assert.equal(auth.status().signedIn, false);
  assert.equal(fake.calls.at(-1).body.data.full_name, 'Ana Souza');
  const again = await auth.signUp({ email, password: PASS });
  assert.deepEqual(again, { ok: true, status: 200, needsConfirmation: true }, 'igual à de um e-mail novo');
  const early = await auth.signIn({ email, password: PASS });
  assert.equal(early.status, 401); assert.match(early.error, /Confirme seu e-mail/);
  fake.users.get(email).confirmed = true;
  const ok = await auth.signIn({ email, password: PASS });
  assert.equal(ok.ok, true);
  assert.deepEqual(Object.keys(ok.user).sort(), ['avatar', 'email', 'id', 'name', 'provider']);
  assert.equal(ok.user.email, email); assert.equal(ok.user.name, 'Ana Souza'); assert.equal(ok.user.provider, 'email');
  assert.equal(auth.status().signedIn, true);
  assert.ok(fs.existsSync(auth.file));
});

test('cadastro sem confirmação (autoconfirm): já entra; repetido = 409 (user_already_exists)', async () => {
  fake.autoconfirm = true;
  const auth = mk(), email = newEmail();
  const r = await auth.signUp({ email, password: PASS });
  assert.equal(r.ok, true); assert.equal(r.needsConfirmation, false); assert.equal(r.user.email, email);
  assert.equal(auth.status().signedIn, true); assert.equal(auth.status().user.email, email);
  const again = await auth.signUp({ email, password: PASS });
  assert.equal(again.status, 409);
  assert.ok(!SECRET_RE.test(JSON.stringify([r, auth.status()])), 'nenhum token sai do módulo');
});

test('entrada: senha errada = 401 em português; sem sessão nem arquivo', async () => {
  const auth = mk(), email = confirmedUser();
  const r = await auth.signIn({ email, password: 'outra-senha-99' });
  assert.deepEqual(r, { ok: false, status: 401, error: 'E-mail ou senha incorretos.' });
  assert.equal(auth.status().signedIn, false); assert.equal(fs.existsSync(auth.file), false);
  const u = await auth.signIn({ email: 'ninguem@exemplo.com', password: PASS });
  assert.equal(u.status, 401);
});

test('mapeamento de erros do GoTrue (senha fraca, limite de taxa, chave inválida, rede, 5xx) sem vazar o corpo cru', async () => {
  const auth = mk();
  fake.weak = true;
  const w = await auth.signUp({ email: newEmail(), password: PASS });
  assert.equal(w.status, 400); assert.match(w.error, /Senha fraca/); fake.weak = false;
  fake.rateLimit = true;
  const rl = await auth.signIn({ email: confirmedUser(), password: PASS });
  assert.equal(rl.status, 429); assert.match(rl.error, /Muitas tentativas/); fake.rateLimit = false;
  offline = true;
  const net = await auth.signIn({ email: confirmedUser(), password: PASS });
  assert.equal(net.status, 503); assert.match(net.error, /conectar/); offline = false;
  const badKey = A.createAuth({ dataDir: newDir(), env: { FORGE_SUPABASE_URL: fake.url, FORGE_SUPABASE_KEY: 'sb_publishable_outra_chave_qualquer' }, fetchFn, log: () => {} }); created.push(badKey);
  const bk = await badKey.signIn({ email: confirmedUser(), password: PASS });
  assert.equal(bk.status, 503); assert.match(bk.error, /chave inválida/);
  const table = [
    [400, { error_code: 'invalid_credentials', msg: 'Invalid login credentials' }, 401, /incorretos/],
    [400, { error: 'invalid_grant', error_description: 'Invalid login credentials' }, 401, /incorretos/],
    [400, { error_code: 'email_not_confirmed' }, 401, /Confirme/],
    [422, { error_code: 'user_already_exists' }, 409, /cadastrado/],
    [422, { code: 'email_exists' }, 409, /cadastrado/],
    [422, { error_code: 'weak_password' }, 400, /Senha fraca/],
    [429, {}, 429, /Muitas tentativas/],
    [400, { error_code: 'over_email_send_rate_limit' }, 429, /Muitas tentativas/],
    [422, { error_code: 'signup_disabled' }, 503, /desativado/],
    [400, { error_code: 'email_address_invalid' }, 400, /E-mail inválido/],
    [400, { error_code: 'provider_disabled' }, 503, /não está habilitado/],
    [401, { message: 'Invalid API key' }, 503, /chave inválida/],
    [502, 'html de erro <b>', 503, /indisponível/],
    [418, { msg: '<script>segredo interno</script>' }, 400, /Não foi possível concluir/],
  ];
  for (const [st, body, want, re] of table) { const m = A.mapGoTrueError(st, body); assert.equal(m.status, want, JSON.stringify(body)); assert.match(m.error, re); assert.ok(!/script|segredo|Invalid/.test(m.error)); }
});

test('validações: e-mail, senha 8..72, nome <= 80 sem controle, provider em lista fechada; nada vai à rede', async () => {
  const auth = mk(), before = fake.calls.length;
  for (const email of [undefined, '', 'sem-arroba', 'a@b', `${'a'.repeat(250)}@exemplo.com`, 'a\n@b.co', 7, {}, ['a@b.co']]) { const r = await auth.signIn({ email, password: PASS }); assert.equal(r.status, 400, String(email)); }
  for (const password of [undefined, '', 'curta12', 'x'.repeat(73), 12345678, {}]) { assert.equal((await auth.signIn({ email: 'a@b.co', password })).status, 400, String(password)); assert.equal((await auth.signUp({ email: 'a@b.co', password })).status, 400); }
  for (const name of ['x'.repeat(81), 'Ana\u0000', 'linha\nquebrada', 7, {}]) assert.equal((await auth.signUp({ email: 'a@b.co', password: PASS, name })).status, 400, String(name));
  for (const provider of [undefined, 'facebook', '__proto__', 'GOOGLE', 7, ['google']]) assert.equal((await auth.oauthStart({ provider })).status, 400, String(provider));
  for (const body of [null, undefined, 'texto', [1, 2], 42]) { assert.equal((await auth.signIn(body)).status, 400); assert.equal((await auth.reset(body)).status, 400); }
  assert.equal((await auth.reset({ email: 'invalido' })).status, 400);
  assert.equal(fake.calls.length, before, 'nenhuma chamada ao Supabase');
  assert.equal(A.validateName('  ').name, null); assert.equal(A.validatePassword('x'.repeat(72)).ok, true); assert.equal(A.validateEmail(` ${'a'.repeat(240)}@exemplo.com `).ok, true);
});

test('limite local de tentativas: 429 sem ir à rede; libera depois da janela', async () => {
  let t = 1_000_000;
  const auth = mk({ now: () => t, limits: { signIn: 3, signUp: 5, reset: 5, oauth: 10 } }), email = confirmedUser();
  const before = calls((c) => c.grant === 'password');
  for (let i = 0; i < 3; i++) assert.equal((await auth.signIn({ email, password: 'errada-123456' })).status, 401);
  const r = await auth.signIn({ email, password: PASS });
  assert.equal(r.status, 429); assert.match(r.error, /Aguarde um minuto/);
  assert.equal(calls((c) => c.grant === 'password') - before, 3);
  t += 61_000;
  assert.equal((await auth.signIn({ email, password: PASS })).ok, true);
});

test('recuperação de senha: mesma resposta exista ou não o e-mail', async () => {
  const auth = mk();
  const a = await auth.reset({ email: confirmedUser() }), b = await auth.reset({ email: 'nao-existe@exemplo.com' });
  assert.deepEqual(a, { ok: true, status: 200 }); assert.deepEqual(b, a);
  fake.rateLimit = true; assert.equal((await auth.reset({ email: 'x@exemplo.com' })).status, 429); fake.rateLimit = false;
  offline = true; assert.equal((await auth.reset({ email: 'x@exemplo.com' })).status, 503);
});

// ---------- renovação ----------
test('renovação: troca os tokens, grava o arquivo e divide UM refresh entre chamadas simultâneas', async () => {
  const auth = mk(), email = confirmedUser();
  await auth.signIn({ email, password: PASS });
  const file1 = fs.readFileSync(auth.file, 'utf8');
  const before = calls((c) => c.grant === 'refresh_token');
  const [r1, r2] = await Promise.all([auth.refresh(), auth.refresh()]);
  assert.equal(r1.ok, true); assert.equal(r1, r2);
  assert.equal(calls((c) => c.grant === 'refresh_token') - before, 1);
  assert.notEqual(fs.readFileSync(auth.file, 'utf8'), file1);
  assert.equal(auth.status().signedIn, true); assert.equal(auth.status().lastError, null);
  assert.equal((await auth.refresh()).ok, true, 'o refresh_token novo vale');
});

test('sair durante uma renovação em andamento: a sessão não ressuscita (status deslogado e arquivo apagado)', async () => {
  let release, hit = false; const gate = new Promise((r) => { release = r; });
  const slow = async (url, init) => { if (String(url).includes('grant_type=refresh_token')) { hit = true; await gate; } return fetchFn(url, init); };
  const auth = mk({ fetchFn: slow }), email = confirmedUser();
  await auth.signIn({ email, password: PASS });
  const refreshing = auth.refresh();
  while (!hit) await new Promise((r) => setTimeout(r, 5));
  const out = await auth.signOut(); assert.equal(out.ok, true);
  release(); await refreshing;
  assert.equal(auth.status().signedIn, false); assert.equal(fs.existsSync(auth.file), false);
});

test('renovação agendada antes de expirar (validade curta não vira laço)', async () => {
  fake.expiresIn = 1;
  const auth = mk(), email = confirmedUser();
  const before = calls((c) => c.grant === 'refresh_token');
  await auth.signIn({ email, password: PASS });
  fake.expiresIn = 3600;
  assert.ok(await until(() => calls((c) => c.grant === 'refresh_token') > before, 4000), 'renovou sozinho');
  await sleep(300);
  assert.equal(calls((c) => c.grant === 'refresh_token') - before, 1, 'um só refresh');
  assert.equal(auth.status().signedIn, true);
});

test('refresh inválido/revogado: sessão encerrada e arquivo apagado', async () => {
  const auth = mk(), email = confirmedUser();
  await auth.signIn({ email, password: PASS });
  fake.refreshMode = 'invalid';
  const r = await auth.refresh();
  assert.equal(r.ended, true);
  assert.equal(fs.existsSync(auth.file), false);
  const s = auth.status();
  assert.equal(s.signedIn, false); assert.equal(s.user, null); assert.match(s.lastError, /expirou ou foi encerrada/);
});

test('falha de rede ou 5xx na renovação: mantém a sessão (signedIn) com lastError', async () => {
  const auth = mk({ retryMs: 60_000 }), email = confirmedUser();
  await auth.signIn({ email, password: PASS });
  offline = true;
  const r = await auth.refresh();
  assert.equal(r.kept, true);
  let s = auth.status();
  assert.equal(s.signedIn, true); assert.equal(s.user.email, email); assert.match(s.lastError, /conectar/);
  assert.ok(fs.existsSync(auth.file));
  offline = false; fake.refreshMode = '500';
  assert.equal((await auth.refresh()).kept, true);
  s = auth.status(); assert.equal(s.signedIn, true); assert.match(s.lastError, /indisponível/); assert.ok(!/boom/.test(s.lastError));
  fake.refreshMode = null;
  assert.equal((await auth.refresh()).ok, true); assert.equal(auth.status().lastError, null);
});

test('boot: carrega a sessão salva e a renova; sessão revogada no servidor é encerrada', async () => {
  const dataDir = newDir(), email = confirmedUser();
  const a = mk({ dataDir }); await a.signIn({ email, password: PASS }); a.close();
  const b = mk({ dataDir });
  assert.equal(b.status().signedIn, true); assert.equal(b.status().user.email, email);
  const before = calls((c) => c.grant === 'refresh_token');
  assert.equal((await b.boot()).ok, true);
  assert.equal(calls((c) => c.grant === 'refresh_token') - before, 1);
  b.close();
  fake.refreshMode = 'invalid';
  const c = mk({ dataDir });
  await c.boot();
  assert.equal(c.status().signedIn, false); assert.equal(fs.existsSync(c.file), false);
  // arquivo de outro projeto (URL diferente) é ignorado
  const d = mk({ dataDir: newDir() }); fake.refreshMode = null; await d.signIn({ email, password: PASS }); d.close();
  const other = mk({ dataDir: path.dirname(d.file), env: { FORGE_SUPABASE_URL: 'https://outro.supabase.co', FORGE_SUPABASE_KEY: KEY } });
  assert.equal(other.status().signedIn, false);
});

// ---------- saída ----------
test('sair: revoga no Supabase (scope=local, bearer) e apaga o arquivo; sem rede apaga mesmo assim', async () => {
  const auth = mk(), email = confirmedUser();
  await auth.signIn({ email, password: PASS });
  assert.deepEqual(await auth.signOut(), { ok: true, status: 200 });
  const lo = fake.calls.filter((c) => c.path === '/auth/v1/logout').at(-1);
  assert.equal(lo.scope, 'local'); assert.match(lo.auth, /^Bearer at_\d+$/); assert.equal(lo.apikey, KEY);
  assert.equal(fs.existsSync(auth.file), false); assert.equal(auth.status().signedIn, false);
  await auth.signIn({ email, password: PASS });
  offline = true;
  assert.deepEqual(await auth.signOut(), { ok: true, status: 200 });
  assert.equal(fs.existsSync(auth.file), false); assert.equal(auth.status().signedIn, false);
});

// ---------- persistência ----------
test('falha de gravação: nada muda (sessão anterior mantida) e a sessão nova é revogada no servidor', async () => {
  const blocked = path.join(root, `arquivo-no-lugar-da-pasta-${++dirN}`); fs.writeFileSync(blocked, 'x');
  const a = mk({ dataDir: blocked }), email = confirmedUser();
  const before = fake.revoked.length;
  const r = await a.signIn({ email, password: PASS });
  assert.deepEqual(r, { ok: false, status: 500, error: 'Não foi possível gravar a sessão neste computador; nada foi alterado.' });
  assert.equal(a.status().signedIn, false);
  assert.ok(await until(() => fake.revoked.length > before), 'sessão órfã revogada');
  const b = mk(), email2 = confirmedUser();
  await b.signIn({ email, password: PASS });
  fs.rmSync(b.file); fs.mkdirSync(b.file); // o rename para auth.json passa a falhar
  const r2 = await b.signIn({ email: email2, password: PASS });
  assert.equal(r2.status, 500);
  assert.equal(b.status().user.email, email, 'continua a sessão anterior');
  fs.rmSync(b.file, { recursive: true, force: true });
});

test('cofre: com FORGE_VAULT_KEY o arquivo é AES-256-GCM (sem tokens nem e-mail em claro); chave errada não abre; migra o arquivo em claro', async () => {
  const vaultKey = randomBytes(32).toString('base64'), dataDir = newDir(), email = confirmedUser();
  const a = mk({ dataDir, vaultKey }); await a.signIn({ email, password: PASS });
  const text = fs.readFileSync(a.file, 'utf8'), o = JSON.parse(text);
  assert.equal(o.alg, 'aes-256-gcm'); assert.ok(!SECRET_RE.test(text)); assert.ok(!text.includes(email));
  a.close();
  assert.equal(mk({ dataDir, vaultKey }).status().user.email, email);
  const wrong = mk({ dataDir, vaultKey: randomBytes(32).toString('base64') });
  assert.equal(wrong.status().signedIn, false); assert.match(wrong.status().lastError, /não pôde ser aberta/);
  assert.equal(mk({ dataDir }).status().signedIn, false, 'sem a chave também não abre');
  const plainDir = newDir(), p = mk({ dataDir: plainDir }); await p.signIn({ email, password: PASS }); p.close();
  assert.ok(SECRET_RE.test(fs.readFileSync(p.file, 'utf8')), 'sem chave: em claro (limite documentado)');
  const migrated = mk({ dataDir: plainDir, vaultKey });
  assert.equal(migrated.status().signedIn, true);
  assert.equal(JSON.parse(fs.readFileSync(p.file, 'utf8')).alg, 'aes-256-gcm');
  const broken = mk({ vaultKey: 'curta-demais' });
  assert.equal(broken.status().configured, false); assert.match(broken.status().lastError, /FORGE_VAULT_KEY/);
  assert.equal((await broken.signIn({ email, password: PASS })).status, 503);
  const env = { FORGE_VAULT_KEY: ` ${vaultKey} `, OUTRA: '1' };
  assert.equal(A.consumeVaultKeyFromEnv(env), vaultKey); assert.equal('FORGE_VAULT_KEY' in env, false);
  assert.equal(A.parseVaultKey(randomBytes(32).toString('base64url')).length, 32); assert.equal(A.parseVaultKey(randomBytes(16).toString('base64')), null);
});

test('arquivo de sessão com modo 0600', { skip: process.platform === 'win32' && 'modo POSIX não se aplica no Windows (vale a ACL do perfil)' }, async () => {
  const auth = mk(), email = confirmedUser();
  await auth.signIn({ email, password: PASS });
  assert.equal(fs.statSync(auth.file).mode & 0o777, 0o600);
  await auth.refresh();
  assert.equal(fs.statSync(auth.file).mode & 0o777, 0o600);
});

// ---------- OAuth com PKCE ----------
function spyListen() {
  const s = { closed: 0, ports: [] };
  s.listen = async (handler) => { const l = await A.defaultListen(handler); s.ports.push(l.port); return { port: l.port, close: () => { s.closed++; l.close(); } }; };
  return s;
}
const portClosed = (port) => new Promise((resolve) => { const req = http.get({ host: '127.0.0.1', port, path: '/callback', agent: false }, (res) => { res.resume(); resolve(false); }); req.on('error', () => resolve(true)); req.setTimeout(1000, () => { req.destroy(); resolve(true); }); });
const get = async (url, init) => { const r = await fetch(url, { ...init, redirect: 'manual' }); return { status: r.status, text: await r.text(), headers: r.headers }; };

test('PKCE completo: URL de início, nonce errado recusado sem derrubar o fluxo, um fluxo por vez, troca do code e listener fechado', async () => {
  const spy = spyListen(), auth = mk({ listen: spy.listen });
  const r = await auth.oauthStart({ provider: 'google' });
  assert.equal(r.ok, true);
  const u = new URL(r.url);
  assert.equal(u.origin, fake.url); assert.equal(u.pathname, '/auth/v1/authorize');
  assert.equal(u.searchParams.get('provider'), 'google'); assert.equal(u.searchParams.get('code_challenge_method'), 's256');
  const challenge = u.searchParams.get('code_challenge'); assert.match(challenge, /^[A-Za-z0-9_-]{43}$/);
  const redirect = new URL(u.searchParams.get('redirect_to'));
  assert.equal(redirect.hostname, '127.0.0.1'); assert.equal(redirect.pathname, '/callback'); assert.match(redirect.searchParams.get('n'), /^[A-Za-z0-9_-]{32}$/);
  assert.equal(Number(redirect.port), spy.ports[0]);
  const st = auth.status(); assert.equal(st.pending.provider, 'google'); assert.ok(!Number.isNaN(Date.parse(st.pending.startedAt)));
  assert.deepEqual(Object.keys(st.pending).sort(), ['provider', 'startedAt']);
  assert.equal((await auth.oauthStart({ provider: 'github' })).status, 409, 'um fluxo por vez');
  // nonce errado (com payload hostil): recusado, nada ecoado, fluxo continua
  const bad = await get(`http://127.0.0.1:${redirect.port}/callback?n=errado&code=<script>alert(1)</script>`);
  assert.equal(bad.status, 400); assert.ok(!bad.text.includes('<script>alert')); assert.ok(!bad.text.includes('errado'));
  assert.equal(bad.headers.get('content-security-policy'), "default-src 'none'; style-src 'unsafe-inline'");
  assert.ok(auth.status().pending, 'fluxo legítimo continua');
  assert.equal((await get(`http://127.0.0.1:${redirect.port}/callback?n=x`, { method: 'POST' })).status, 405);
  assert.equal((await get(`http://127.0.0.1:${redirect.port}/outra`)).status, 404);
  // callback legítimo
  fake.codes.set('codigo-ok-1', { challenge, user: fake.addUser({ email: newEmail(), name: 'Gil Google', provider: 'google', avatar: 'https://img.exemplo.com/a.png' }) });
  const ok = await get(`${redirect.href}&code=codigo-ok-1`);
  assert.equal(ok.status, 200); assert.match(ok.text, /Conta conectada/); assert.ok(!ok.text.includes('codigo-ok-1'));
  const s = auth.status();
  assert.equal(s.signedIn, true); assert.equal(s.pending, null); assert.equal(s.user.provider, 'google'); assert.equal(s.user.name, 'Gil Google'); assert.equal(s.user.avatar, 'https://img.exemplo.com/a.png');
  assert.ok(await until(() => spy.closed === 1)); assert.ok(await portClosed(spy.ports[0]), 'listener fechado');
  const pk = fake.calls.filter((c) => c.grant === 'pkce').at(-1);
  assert.equal(pk.body.auth_code, 'codigo-ok-1'); assert.match(pk.body.code_verifier, /^[A-Za-z0-9_-]{43}$/);
  assert.ok(!r.url.includes(pk.body.code_verifier), 'o verifier nunca sai na URL');
  assert.ok(!SECRET_RE.test(JSON.stringify(s)));
});

test('PKCE: error na query encerra o fluxo com mensagem fixa (sem ecoar), verifier errado falha', async () => {
  const spy = spyListen(), auth = mk({ listen: spy.listen });
  let r = await auth.oauthStart({ provider: 'github' });
  let redirect = new URL(new URL(r.url).searchParams.get('redirect_to'));
  const e = await get(`${redirect.href}&error=access_denied&error_description=${encodeURIComponent('<img src=x onerror=alert(1)>')}`);
  assert.equal(e.status, 400); assert.ok(!e.text.includes('onerror')); assert.ok(!e.text.includes('access_denied'));
  let s = auth.status(); assert.equal(s.pending, null); assert.equal(s.signedIn, false); assert.equal(s.lastError, 'Login cancelado no navegador.');
  assert.ok(await until(() => spy.closed === 1)); assert.ok(await portClosed(spy.ports[0]));
  r = await auth.oauthStart({ provider: 'github' });
  assert.equal(auth.status().lastError, null);
  redirect = new URL(new URL(r.url).searchParams.get('redirect_to'));
  fake.codes.set('codigo-2', { challenge: 'outro-desafio', user: fake.addUser({ email: newEmail(), provider: 'github' }) });
  const f = await get(`${redirect.href}&code=codigo-2`);
  assert.equal(f.status, 400); assert.match(f.text, /Falha no login/);
  s = auth.status(); assert.equal(s.signedIn, false); assert.equal(s.pending, null); assert.ok(s.lastError);
  r = await auth.oauthStart({ provider: 'github' });
  redirect = new URL(new URL(r.url).searchParams.get('redirect_to'));
  assert.equal((await get(redirect.href)).status, 400, 'sem code');
  assert.match(auth.status().lastError, /não devolveu o código/);
});

test('PKCE: o motivo do provedor escolhe a mensagem (troca de código, e-mail ausente) sem ecoar o texto', async () => {
  const cases = [
    ['server_error', 'Unable to exchange external code: 1234', /recusou a troca de código/],
    ['server_error', 'Error getting user email from external provider', /não entregou um e-mail/],
    ['server_error', 'algo <b>qualquer</b>', /O provedor recusou o login/],
  ];
  for (const [error, desc, want] of cases) {
    const spy = spyListen(), auth = mk({ listen: spy.listen });
    const r = await auth.oauthStart({ provider: 'github' });
    const redirect = new URL(new URL(r.url).searchParams.get('redirect_to'));
    const e = await get(`${redirect.href}&error=${error}&error_description=${encodeURIComponent(desc)}`);
    assert.equal(e.status, 400); assert.ok(!e.text.includes(desc) && !e.text.includes('<b>'));
    assert.match(auth.status().lastError, want);
    assert.ok(await until(() => spy.closed === 1));
  }
});

test('PKCE: cancelar e tempo esgotado fecham o listener; depois um novo fluxo pode começar', async () => {
  const spy = spyListen(), auth = mk({ listen: spy.listen, oauthTimeoutMs: 80 });
  const r = await auth.oauthStart({ provider: 'google' });
  assert.ok(r.ok);
  assert.deepEqual(auth.oauthCancel(), { ok: true, status: 200 });
  assert.equal(auth.status().pending, null); assert.equal(spy.closed, 1); assert.ok(await portClosed(spy.ports[0]));
  const redirect = new URL(new URL(r.url).searchParams.get('redirect_to'));
  assert.ok(await portClosed(Number(redirect.port)));
  assert.ok((await auth.oauthStart({ provider: 'google' })).ok);
  assert.ok(await until(() => auth.status().pending === null, 2000), 'expirou');
  assert.match(auth.status().lastError, /expirou/); assert.equal(spy.closed, 2); assert.ok(await portClosed(spy.ports[1]));
  // pedidos simultâneos: só um abre listener
  const both = await Promise.all([auth.oauthStart({ provider: 'google' }), auth.oauthStart({ provider: 'github' })]);
  assert.deepEqual(both.map((x) => x.ok).sort(), [false, true]); assert.equal(spy.ports.length, 3);
  auth.oauthCancel();
});

// ---------- rotas ----------
test('rotas /api/auth: contrato, token de sessão no status, erros só { error } e nenhum token nas respostas', async () => {
  const TOKEN = 't'.repeat(40);
  const auth = mk(), app = express();
  app.use('/api', apiGuard); app.use(express.json());
  A.setupAuth(app, { auth, token: TOKEN });
  const server = await new Promise((r) => { const s = app.listen(0, '127.0.0.1', () => r(s)); });
  const base = `http://127.0.0.1:${server.address().port}`;
  const H = { origin: base, 'content-type': 'application/json', 'x-orch-token': TOKEN };
  const req = async (method, p, body, headers = H) => { const r = await fetch(`${base}${p}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) }); const text = await r.text(); assert.ok(!SECRET_RE.test(text), `token vazou em ${p}`); return { status: r.status, body: JSON.parse(text), cache: r.headers.get('cache-control') }; };
  try {
    assert.equal((await req('GET', '/api/auth/status', undefined, {})).status, 403);
    assert.equal((await req('GET', '/api/auth/status', undefined, { 'x-orch-token': 'x'.repeat(40) })).status, 403);
    let st = await req('GET', '/api/auth/status', undefined, { 'x-orch-token': TOKEN });
    assert.equal(st.status, 200); assert.equal(st.cache, 'no-store');
    assert.deepEqual(Object.keys(st.body).sort(), ['configured', 'lastError', 'pending', 'signedIn', 'user']);
    const email = confirmedUser();
    const si = await req('POST', '/api/auth/sign-in', { email, password: PASS });
    assert.equal(si.status, 200); assert.deepEqual(Object.keys(si.body).sort(), ['ok', 'user']); assert.equal(si.body.user.email, email);
    const wrong = await req('POST', '/api/auth/sign-in', { email, password: 'errada-123456' });
    assert.deepEqual(wrong, { status: 401, body: { error: 'E-mail ou senha incorretos.' }, cache: 'no-store' });
    st = await req('GET', '/api/auth/status', undefined, { 'x-orch-token': TOKEN });
    assert.equal(st.body.signedIn, true); assert.equal(st.body.user.email, email);
    const su = await req('POST', '/api/auth/sign-up', { email: newEmail(), password: PASS, name: 'Bia' });
    assert.deepEqual(su.body, { ok: true, needsConfirmation: true });
    const ra = await req('POST', '/api/auth/reset', { email }), rb = await req('POST', '/api/auth/reset', { email: 'nao-existe@exemplo.com' });
    assert.deepEqual(ra, rb); assert.deepEqual(ra.body, { ok: true });
    const os1 = await req('POST', '/api/auth/oauth/start', { provider: 'github' });
    assert.deepEqual(Object.keys(os1.body).sort(), ['ok', 'url']); assert.ok(os1.body.url.startsWith(`${fake.url}/auth/v1/authorize?`));
    assert.equal((await req('POST', '/api/auth/oauth/start', { provider: 'google' })).status, 409);
    assert.deepEqual((await req('POST', '/api/auth/oauth/cancel', {})).body, { ok: true });
    assert.equal((await req('POST', '/api/auth/oauth/start', { provider: 'myspace' })).status, 400);
    assert.deepEqual((await req('POST', '/api/auth/sign-out', {})).body, { ok: true });
    st = await req('GET', '/api/auth/status', undefined, { 'x-orch-token': TOKEN });
    assert.equal(st.body.signedIn, false); assert.equal(st.body.user, null);
    assert.equal((await fetch(`${base}/api/auth/sign-in`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' })).status, 403, 'sem Origin: apiGuard');
  } finally { await new Promise((r) => { server.closeAllConnections?.(); server.close(() => r()); }); }
  // sem token de sessão (npm run server): status aberto, como as demais leituras
  const app2 = express(); app2.use(express.json()); A.setupAuth(app2, { auth: mk() });
  const s2 = await new Promise((r) => { const s = app2.listen(0, '127.0.0.1', () => r(s)); });
  try { assert.equal((await fetch(`http://127.0.0.1:${s2.address().port}/api/auth/status`)).status, 200); } finally { await new Promise((r) => { s2.closeAllConnections?.(); s2.close(() => r()); }); }
});

test('cofre: tag GCM truncada é recusada (só 16 bytes valem) e o arquivo vira "não pôde ser aberto"', async () => {
  const vaultKey = randomBytes(32).toString('base64'), dataDir = newDir(), email = confirmedUser();
  const a = mk({ dataDir, vaultKey }); await a.signIn({ email, password: PASS }); a.close();
  const o = JSON.parse(fs.readFileSync(a.file, 'utf8')); assert.equal(Buffer.from(o.tag, 'base64').length, 16);
  fs.writeFileSync(a.file, JSON.stringify({ ...o, tag: Buffer.from(o.tag, 'base64').subarray(0, 8).toString('base64') }));
  const b = mk({ dataDir, vaultKey }); assert.equal(b.status().signedIn, false); assert.match(b.status().lastError, /não pôde ser aberta/);
});

test('rotas POST /api/auth/*: com o guarda de token do app, sem token = 403 em todas; com token chegam à rota', async () => {
  const TOKEN = 't'.repeat(40), auth = mk(), app = express();
  app.use('/api', apiGuard); app.use('/api', createTokenGuard(TOKEN)); app.use(express.json());
  A.setupAuth(app, { auth, token: TOKEN });
  const server = await new Promise((r) => { const s = app.listen(0, '127.0.0.1', () => r(s)); });
  const base = `http://127.0.0.1:${server.address().port}`;
  const post = (p, headers) => fetch(`${base}${p}`, { method: 'POST', headers: { origin: base, 'content-type': 'application/json', ...headers }, body: '{}' });
  try {
    for (const p of ['sign-up', 'sign-in', 'oauth/start', 'oauth/cancel', 'reset', 'sign-out']) {
      assert.equal((await post(`/api/auth/${p}`, {})).status, 403, `sem token: ${p}`);
      assert.notEqual((await post(`/api/auth/${p}`, { 'x-orch-token': TOKEN })).status, 403, `com token: ${p}`);
    }
  } finally { await new Promise((r) => { server.closeAllConnections?.(); server.close(() => r()); }); }
});

test('log nunca contém senha, tokens, code nem verifier', () => {
  const all = logs.join('\n');
  assert.ok(logs.length > 0);
  assert.ok(!all.includes(PASS)); assert.ok(!SECRET_RE.test(all)); assert.ok(!/codigo-|code_verifier|verifier/.test(all));
  for (const c of fake.calls.filter((x) => x.grant === 'pkce')) assert.ok(!all.includes(c.body.code_verifier));
});
