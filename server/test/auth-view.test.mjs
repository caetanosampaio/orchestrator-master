// Login do FORGE (cliente): lógica pura da tela "Entrar / Criar conta" e do portão do app (client/src/auth-view.js), o export `auth` de api.js
// (rotas do contrato, com fetch falso), as funções puras do fundo de brasas (login-embers.js) e guardas de estrutura do portão em App.jsx.
// Sem rede, sem servidor, sem banco: nada aqui toca ORCH_DATA_DIR.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  PASSWORD_MIN, PASSWORD_MAX, NAME_MAX, OAUTH_TIMEOUT_MS, FIELDS, LEGAL_LINKS,
  validateEmail, validatePassword, validateName, passwordRules, validateForm, normalizeStatus, gateView, nextGateState, displayName,
  authErrorMessage, safeExternalUrl, oauthPollStep, initialForm, formReducer, isBusy, MODE_TEXT, AuthContext, useAuth,
} from '../../client/src/auth-view.js';
import { auth } from '../../client/src/api.js';
import { parseColor, luminance, rng, emberCount, spawnEmber, stepEmber } from '../../client/src/login-embers.js';

const src = (f) => fs.readFileSync(new URL(`../../client/src/${f}`, import.meta.url), 'utf8');
const realFetch = globalThis.fetch;
after(() => { globalThis.fetch = realFetch; });

test('e-mail: vazio, formato inválido e válido (com espaços nas pontas)', () => {
  assert.match(validateEmail(''), /Informe seu e-mail/);
  assert.match(validateEmail('   '), /Informe seu e-mail/);
  assert.match(validateEmail(null), /Informe seu e-mail/);
  for (const bad of ['a', 'a@', '@b.com', 'a@b', 'a b@c.com', 'a@b .com', 'a@@b.com', 'a@b.', `${'x'.repeat(250)}@b.com`]) assert.notEqual(validateEmail(bad), '', bad);
  for (const ok of ['nome@exemplo.com', '  nome@exemplo.com  ', 'a.b+c@sub.dominio.com.br']) assert.equal(validateEmail(ok), '', ok);
});

test('senha: regras de 8 a 72 caracteres ao criar conta; ao entrar só exige que exista', () => {
  assert.equal(PASSWORD_MIN, 8); assert.equal(PASSWORD_MAX, 72);
  assert.match(validatePassword('', 'signUp'), /Informe sua senha/);
  assert.match(validatePassword('1234567', 'signUp'), /de 8 a 72/);
  assert.equal(validatePassword('12345678', 'signUp'), '');
  assert.equal(validatePassword('x'.repeat(72), 'signUp'), '');
  assert.match(validatePassword('x'.repeat(73), 'signUp'), /de 8 a 72/);
  assert.equal(validatePassword('123', 'signIn'), '', 'a senha antiga pode ter outra regra: quem decide é o servidor');
  assert.match(validatePassword('', 'signIn'), /Informe sua senha/);
  const r = (pw) => passwordRules(pw).map((x) => [x.id, x.ok]);
  assert.deepEqual(r(''), [['min', false], ['max', false]], 'vazio: nenhuma regra aparece como atendida');
  assert.deepEqual(r('12345678'), [['min', true], ['max', true]]);
  assert.deepEqual(r('x'.repeat(73)), [['min', true], ['max', false]]);
  for (const rule of passwordRules('a')) assert.ok(rule.label.length > 5, 'cada regra tem texto (nunca só a cor)');
});

test('nome: obrigatório ao criar conta, aparado e com teto', () => {
  assert.match(validateName('  '), /Informe seu nome/);
  assert.equal(validateName('  Ana  '), '');
  assert.match(validateName('x'.repeat(NAME_MAX + 1)), /no máximo/);
});

test('validateForm: campos por modo, primeiro erro na ordem da tela e corpo pronto para a rota', () => {
  assert.deepEqual(FIELDS.signIn, ['email', 'password']);
  assert.deepEqual(FIELDS.signUp, ['name', 'email', 'password']);
  assert.deepEqual(FIELDS.reset, ['email']);
  const up = validateForm('signUp', { name: '', email: 'x', password: '1' });
  assert.equal(up.ok, false); assert.equal(up.first, 'name'); assert.deepEqual(Object.keys(up.errors).sort(), ['email', 'name', 'password']);
  const ok = validateForm('signUp', { name: ' Ana ', email: ' ana@ex.com ', password: ' senha 123 ' });
  assert.equal(ok.ok, true); assert.equal(ok.first, null);
  assert.deepEqual(ok.payload, { name: 'Ana', email: 'ana@ex.com', password: ' senha 123 ' }, 'a senha vai como foi digitada');
  const inn = validateForm('signIn', { name: 'ignorado', email: 'ana@ex.com', password: 'x' });
  assert.equal(inn.ok, true); assert.deepEqual(inn.payload, { email: 'ana@ex.com', password: 'x' }, 'entrar não manda nome');
  assert.equal(validateForm('signIn', { email: 'ana@ex.com', password: '' }).first, 'password');
  const rs = validateForm('reset', { email: 'ana@ex.com', password: '' });
  assert.equal(rs.ok, true); assert.deepEqual(rs.payload, { email: 'ana@ex.com' });
  assert.equal(validateForm('inexistente', { email: '', password: '' }).first, 'email', 'modo desconhecido = entrar');
});

test('normalizeStatus: lê o contrato e não confia no formato', () => {
  const full = normalizeStatus({ configured: true, signedIn: true, user: { id: 'u1', email: 'a@b.com', name: 'Ana', avatar: 'https://x/y.png', provider: 'google' }, pending: null, lastError: null });
  assert.deepEqual(full, { configured: true, signedIn: true, user: { id: 'u1', email: 'a@b.com', name: 'Ana', avatar: 'https://x/y.png', provider: 'google' }, pending: null, lastError: null });
  for (const junk of [null, undefined, 'x', 42, [], { configured: 'true', signedIn: 'true' }]) {
    const s = normalizeStatus(junk);
    assert.equal(s.configured, false); assert.equal(s.signedIn, false); assert.equal(s.user, null); assert.equal(s.pending, null); assert.equal(s.lastError, null);
  }
  assert.equal(normalizeStatus({ configured: true, signedIn: true, user: null }).signedIn, false, 'logado sem usuário não conta');
  const odd = normalizeStatus({ configured: true, signedIn: true, user: { id: 1, email: { x: 1 }, name: '', avatar: null }, pending: { provider: 'github', startedAt: 123 }, lastError: 'falhou' });
  assert.deepEqual(odd.user, { id: null, email: null, name: null, avatar: null, provider: null });
  assert.deepEqual(odd.pending, { provider: 'github', startedAt: 123 });
  assert.equal(odd.lastError, 'falhou');
  assert.equal(normalizeStatus({ lastError: 'x'.repeat(2000) }).lastError.length, 500, 'texto longo é cortado');
});

test('gateView: carregando, indisponível (não configurado ou servidor fora), deslogado e logado', () => {
  assert.equal(gateView({ loading: true }), 'loading');
  assert.equal(gateView({ failed: true }), 'unavailable', 'falha de rede na 1ª consulta: aviso, nunca o app');
  assert.equal(gateView({ failed: true, loading: true }), 'unavailable', 'tentando de novo: continua no aviso, sem piscar');
  assert.equal(gateView({ status: { configured: false, signedIn: false } }), 'unavailable');
  assert.equal(gateView({ status: { configured: false, signedIn: true, user: { id: 'u' } } }), 'unavailable', 'sem login configurado o app não libera');
  assert.equal(gateView({ status: { configured: true, signedIn: false } }), 'signedOut');
  assert.equal(gateView({ status: { configured: true, signedIn: true, user: { id: 'u' } } }), 'signedIn');
  assert.equal(gateView({ status: { configured: true, signedIn: true, user: { id: 'u' } }, loading: true }), 'signedIn', 'reconsulta em segundo plano não esconde o app');
});

test('nextGateState: falha de rede não derruba quem está logado; signedIn:false do servidor volta ao login', () => {
  const inS = { status: { configured: true, signedIn: true, user: { id: 'u' } }, failed: false };
  const kept = nextGateState(inS, { error: new Error('rede') });
  assert.equal(gateView(kept), 'signedIn');
  const revoked = nextGateState(inS, { status: { configured: true, signedIn: false } });
  assert.equal(gateView(revoked), 'signedOut');
  assert.equal(gateView(nextGateState({ status: null, failed: false }, { error: new Error('x') })), 'unavailable');
  assert.equal(gateView(nextGateState({ status: null, failed: true }, { status: { configured: true, signedIn: false } })), 'signedOut', '"Tentar de novo" com o servidor de volta');
});

test('displayName: nome, senão o começo do e-mail', () => {
  assert.equal(displayName(null), '');
  assert.equal(displayName({ name: 'Ana', email: 'a@b.com' }), 'Ana');
  assert.equal(displayName({ name: null, email: 'carla@b.com' }), 'carla');
  assert.equal(displayName({}), 'Você');
});

test('authErrorMessage: mensagem do servidor (PT-BR) ou uma pelo tipo de falha', () => {
  assert.match(authErrorMessage(new TypeError('Failed to fetch')), /Não foi possível falar com o FORGE/);
  assert.equal(authErrorMessage(Object.assign(new Error('E-mail já cadastrado.'), { status: 400 })), 'E-mail já cadastrado.');
  assert.match(authErrorMessage(Object.assign(new Error('Erro 500'), { status: 500 })), /serviço de login falhou/);
  assert.match(authErrorMessage(Object.assign(new Error('Erro 429'), { status: 429 })), /Muitas tentativas/);
  assert.match(authErrorMessage(Object.assign(new Error(''), { status: 401 })), /E-mail ou senha incorretos/);
  assert.match(authErrorMessage(Object.assign(new Error('Erro 422'), { status: 422 })), /Confira os dados/);
  assert.equal(authErrorMessage(Object.assign(new Error('x'.repeat(900)), { status: 400 })).length, 300);
  assert.match(authErrorMessage(undefined), /Não foi possível falar/);
});

test('safeExternalUrl: só a URL de início do OAuth (https, /auth/v1/authorize, sem credenciais) vai para o navegador', () => {
  assert.equal(safeExternalUrl('https://abc.supabase.co/auth/v1/authorize?provider=github'), 'https://abc.supabase.co/auth/v1/authorize?provider=github');
  for (const nope of ['http://127.0.0.1:4317/cb', 'http://abc.supabase.co/auth/v1/authorize?x=1', 'https://abc.supabase.co/outra/pagina', 'https://abc.supabase.co/auth/v1/authorize/../x', 'https://u:p@abc.supabase.co/auth/v1/authorize']) assert.equal(safeExternalUrl(nope), null, nope);
  for (const bad of ['javascript:alert(1)', 'file:///c:/x', 'data:text/html,x', '//x.com', 'nada', '', null, 42, `https://x.com/${'a'.repeat(5000)}`]) assert.equal(safeExternalUrl(bad), null, String(bad).slice(0, 30));
});

test('oauthPollStep: conclui, espera, falha (lastError só sem pendente) e tempo esgotado', () => {
  const t0 = 1_000_000;
  assert.deepEqual(oauthPollStep({ configured: true, signedIn: true, user: { id: 'u', email: 'a@b.com' } }, { startedAt: t0, now: t0 + 5000 }).kind, 'signedIn');
  assert.equal(oauthPollStep({ configured: true, signedIn: false, pending: { provider: 'google', startedAt: t0 } }, { startedAt: t0, now: t0 + 3000 }).kind, 'waiting');
  assert.equal(oauthPollStep({ configured: true, signedIn: false, pending: { provider: 'google' }, lastError: 'antigo' }, { startedAt: t0, now: t0 + 3000 }).kind, 'waiting', 'erro de outra tentativa não interrompe a atual');
  const late = oauthPollStep({ configured: true, signedIn: false, pending: { provider: 'google' } }, { startedAt: t0, now: t0 + OAUTH_TIMEOUT_MS + 1 });
  assert.equal(late.kind, 'timeout'); assert.match(late.error, /demorou demais/);
  const failed = oauthPollStep({ configured: true, signedIn: false, pending: null, lastError: 'Acesso negado pelo GitHub.' }, { startedAt: t0, now: t0 + 3000 });
  assert.deepEqual(failed, { kind: 'failed', error: 'Acesso negado pelo GitHub.' });
  assert.match(oauthPollStep({ configured: true, signedIn: false }, { startedAt: t0, now: t0 + 3000 }).error, /não foi concluído/);
});

test('formReducer: entrar com erro do servidor, trocar de modo e corrigir campo', () => {
  let s = initialForm();
  assert.equal(s.mode, 'signIn'); assert.equal(s.phase, 'idle'); assert.equal(isBusy(s), false);
  assert.equal(initialForm('xyz').mode, 'signIn');
  s = formReducer(s, { type: 'invalid', errors: { email: 'Informe seu e-mail.', password: 'Informe sua senha.' } });
  assert.deepEqual(Object.keys(s.fieldErrors), ['email', 'password']);
  s = formReducer(s, { type: 'edit', field: 'email' });
  assert.deepEqual(Object.keys(s.fieldErrors), ['password'], 'corrigir o campo apaga só o erro dele');
  assert.equal(formReducer(s, { type: 'edit', field: 'name' }), s, 'sem erro no campo: mesmo estado');
  s = formReducer(s, { type: 'submit' });
  assert.equal(s.phase, 'submitting'); assert.equal(isBusy(s), true); assert.deepEqual(s.fieldErrors, {});
  assert.equal(formReducer(s, { type: 'submit' }), s, 'Enter duas vezes não manda duas vezes');
  assert.equal(formReducer(s, { type: 'mode', mode: 'signUp' }), s, 'não troca de modo no meio do envio');
  assert.equal(formReducer(s, { type: 'oauthStart', provider: 'google' }), s, 'nem começa OAuth no meio do envio');
  s = formReducer(s, { type: 'fail', error: 'E-mail ou senha incorretos.' });
  assert.equal(s.phase, 'idle'); assert.equal(s.error, 'E-mail ou senha incorretos.');
  s = formReducer(s, { type: 'mode', mode: 'signUp' });
  assert.equal(s.mode, 'signUp'); assert.equal(s.error, ''); assert.equal(s.phase, 'idle');
  assert.equal(formReducer(s, { type: 'desconhecida' }), s);
});

test('formReducer: cadastro com confirmação por e-mail e "Esqueci a senha" com confirmação neutra', () => {
  let s = formReducer(initialForm('signUp'), { type: 'submit' });
  s = formReducer(s, { type: 'needsConfirmation', email: 'ana@ex.com' });
  assert.equal(s.phase, 'confirm'); assert.equal(s.email, 'ana@ex.com'); assert.equal(isBusy(s), false);
  s = formReducer(s, { type: 'mode', mode: 'signIn' });
  assert.equal(s.mode, 'signIn'); assert.equal(s.phase, 'idle'); assert.equal(s.email, 'ana@ex.com');
  let r = formReducer(initialForm('reset'), { type: 'submit' });
  r = formReducer(r, { type: 'resetSent', email: 'ana@ex.com' });
  assert.equal(r.phase, 'resetSent');
  r = formReducer(r, { type: 'back' });
  assert.equal(r.mode, 'signIn', 'voltar do "confira seu e-mail" leva ao entrar'); assert.equal(r.phase, 'idle');
});

test('formReducer: OAuth abre, falha, tenta de novo e cancela', () => {
  assert.equal(formReducer(initialForm(), { type: 'oauthStart', provider: 'apple' }).phase, 'idle', 'só Google e GitHub');
  let s = formReducer(initialForm(), { type: 'oauthStart', provider: 'github', now: 42 });
  assert.equal(s.phase, 'oauthStarting'); assert.equal(s.provider, 'github'); assert.equal(s.startedAt, 42); assert.equal(isBusy(s), true);
  assert.equal(formReducer(s, { type: 'oauthStart', provider: 'google' }), s, 'um de cada vez');
  s = formReducer(s, { type: 'oauthOpened', url: 'https://x' });
  assert.equal(s.phase, 'oauth'); assert.equal(s.url, 'https://x');
  assert.equal(formReducer(s, { type: 'oauthOpened', url: 'https://y' }), s, 'abrir só vale logo depois de começar');
  const failed = formReducer(s, { type: 'fail', error: 'Acesso negado.' });
  assert.equal(failed.phase, 'oauthFailed'); assert.equal(failed.error, 'Acesso negado.'); assert.equal(isBusy(failed), false);
  const again = formReducer(failed, { type: 'oauthStart', provider: failed.provider, now: 99 });
  assert.equal(again.phase, 'oauthStarting'); assert.equal(again.error, ''); assert.equal(again.startedAt, 99);
  const cancelled = formReducer(again, { type: 'oauthCancel' });
  assert.equal(cancelled.phase, 'idle'); assert.equal(cancelled.provider, null); assert.equal(cancelled.url, null);
  assert.equal(formReducer(formReducer(initialForm(), { type: 'oauthStart', provider: 'google' }), { type: 'fail', error: 'x' }).phase, 'oauthFailed', 'falha ao pedir o endereço também');
  assert.equal(formReducer(failed, { type: 'back' }).phase, 'idle');
});

test('textos dos modos, links legais ainda não publicados e AuthContext', () => {
  assert.equal(MODE_TEXT.signIn.title, 'Entrar no FORGE');
  for (const m of Object.values(MODE_TEXT)) { assert.ok(m.submit); assert.ok(m.busy.endsWith('...')); }
  assert.deepEqual(LEGAL_LINKS, { terms: null, privacy: null }, 'sem endereço inventado');
  assert.ok(AuthContext && typeof AuthContext.Provider === 'object');
  assert.equal(typeof useAuth, 'function');
});

test('api.auth: rotas, métodos e corpos do contrato; erro chega com .message e .status', async () => {
  const calls = [];
  globalThis.fetch = async (url, opts) => {
    calls.push({ url, method: opts.method, body: opts.body ? JSON.parse(opts.body) : undefined });
    if (url === '/api/auth/sign-in') return { ok: false, status: 400, json: async () => ({ error: 'E-mail ou senha incorretos.' }) };
    return { ok: true, status: 200, json: async () => ({ ok: true }) };
  };
  await auth.status();
  await auth.signUp({ email: 'a@b.com', password: '12345678', name: 'Ana', extra: 'x' });
  await assert.rejects(auth.signIn({ email: 'a@b.com', password: 'x' }), (e) => e.message === 'E-mail ou senha incorretos.' && e.status === 400);
  await auth.oauthStart('github');
  await auth.oauthCancel();
  await auth.reset('a@b.com');
  await auth.signOut();
  assert.deepEqual(calls, [
    { url: '/api/auth/status', method: 'GET', body: undefined },
    { url: '/api/auth/sign-up', method: 'POST', body: { email: 'a@b.com', password: '12345678', name: 'Ana' } },
    { url: '/api/auth/sign-in', method: 'POST', body: { email: 'a@b.com', password: 'x' } },
    { url: '/api/auth/oauth/start', method: 'POST', body: { provider: 'github' } },
    { url: '/api/auth/oauth/cancel', method: 'POST', body: {} },
    { url: '/api/auth/reset', method: 'POST', body: { email: 'a@b.com' } },
    { url: '/api/auth/sign-out', method: 'POST', body: {} },
  ]);
  globalThis.fetch = realFetch;
});

test('fundo de brasas: cor dos tokens, tema claro, PRNG fixo e partículas', () => {
  assert.deepEqual(parseColor('#f08c3a'), [240, 140, 58]);
  assert.deepEqual(parseColor('#abc'), [170, 187, 204]);
  assert.deepEqual(parseColor('#f08c3aff'), [240, 140, 58]);
  assert.deepEqual(parseColor('rgba(25, 22, 16, 0.1)'), [25, 22, 16]);
  assert.deepEqual(parseColor('rgb(255 214 190 / .09)'), [255, 214, 190]);
  assert.equal(parseColor('var(--x)'), null); assert.equal(parseColor(''), null); assert.equal(parseColor(null), null);
  assert.ok(luminance([253, 252, 249]) > 0.4, 'Marfim é claro');
  assert.ok(luminance([28, 28, 28]) < 0.05, 'Bigorna é escuro');
  const a = rng(7), b = rng(7);
  const seqA = [a(), a(), a()], seqB = [b(), b(), b()];
  assert.deepEqual(seqA, seqB, 'quadro estático sempre igual');
  assert.ok(seqA.every((v) => v >= 0 && v < 1));
  assert.equal(emberCount(10, 10), 28); assert.equal(emberCount(10000, 10000), 120);
  const r = rng(3);
  const e = spawnEmber(r, 800, 600, false);
  assert.ok(e.y > 600, 'nasce abaixo da borda'); assert.ok(e.vy < 0, 'sobe');
  const y0 = e.y; assert.equal(stepEmber(e, 0.1), true); assert.ok(e.y < y0);
  e.age = e.life; assert.equal(stepEmber(e, 0.01), false, 'acabou a vida: renasce');
  const seeded = spawnEmber(rng(5), 800, 600, true);
  assert.ok(seeded.y <= 600 * 1.05 && seeded.age >= 0);
});

test('estrutura: o portão em App.jsx não monta o app sem login, e a tela segue o contrato de acessibilidade', () => {
  const app = src('App.jsx');
  const gate = app.slice(app.indexOf('export default function App()'), app.indexOf('function ForgeApp()'));
  assert.ok(gate.length > 0, 'o portão é o componente pai do app');
  assert.match(gate, /view === 'loading'/); assert.match(gate, /view === 'unavailable'[\s\S]*<Login unavailable=/); assert.match(gate, /view === 'signedOut'\) return <Login onSignedIn=/);
  assert.equal(gate.split('<ForgeApp />').length - 1, 1, 'o elemento do app é criado uma única vez (useMemo: as consultas do portão não o re-renderizam)'); assert.match(gate, /useMemo\(\(\) => <ForgeApp \/>, \[\]\)/);
  assert.ok(gate.indexOf('{app}') > gate.indexOf("view === 'signedOut'"), 'o app só é RENDERIZADO depois de todos os casos sem sessão');
  assert.doesNotMatch(gate, /useFlows|useStore|startSmith|createTerminalStream/, 'nada do app logado roda antes do login');
  assert.match(app, /function ForgeApp\(\) \{\n  const \[navOpen, setNavOpen\]/, 'o app logado continua o mesmo, só renomeado');
  const main = src('main.jsx');
  assert.ok(main.includes("import './login.css'") && main.indexOf("import './login.css'") < main.indexOf("import './forge.css'"), 'login.css entra antes de forge.css e pixel.css (as duas últimas camadas, ver forge-shell.test); os seletores .lg já vencem os input globais por especificidade');
  const login = src('pages/Login.jsx');
  for (const ac of ['autoComplete="email"', "'new-password'", "'current-password'", 'autoComplete="name"']) assert.ok(login.includes(ac), ac);
  assert.match(login, /role="alert"/); assert.match(login, /aria-live="polite"/); assert.match(login, /noValidate/);
  assert.match(login, /window\.open\(url, '_blank', 'noopener'\)/);
  assert.match(login, /safeExternalUrl\(r\?\.url\)/, 'só abre endereço http(s)');
  assert.doesNotMatch(login, /apple/i, 'sem Apple');
  const embers = src('login-embers.js');
  assert.match(embers, /cancelAnimationFrame\(raf\)/); assert.match(embers, /visibilitychange/); assert.match(embers, /devicePixelRatio/); assert.match(embers, /data-motion/);
  const css = src('login.css');
  assert.match(css, /html\[data-motion="reduced"\]/); assert.match(css, /prefers-reduced-motion/);
});

test('preparação das IAs: aparece no 1º login de cada conta do FORGE e ao conectar conta nova; só lê o que o servidor já sabe', () => {
  const src = (f) => fs.readFileSync(path.join(process.cwd(), 'client', 'src', f), 'utf8');
  const app = src('App.jsx'), prep = src('components/AiPrepare.jsx'), acc = src('components/AccountsPanel.jsx');
  assert.match(app, /prefs\.aiPrepUser !== authId/); assert.match(app, /<AiPrepare mode="first"/); assert.match(app, /setPref\('aiPrepUser', authId\)/);
  assert.ok(!/AiPrepare|setPrepare/.test(acc), 'conectar uma conta não abre mais a tela cheia de preparação'); assert.match(prep, /<AccountsPanel \/>/, 'a preparação ainda reaproveita o painel de contas');
  assert.match(prep, /\/api\/accounts\$\{fresh \? '\?fresh=1' : ''\}/); { const posts = [...prep.matchAll(/api\.(?:post|put|delete|patch)\(('[^']*')/g)].map((m) => m[1]); assert.deepEqual(posts.sort(), ["'/api/accounts'", "'/api/ai-setup/install'", "'/api/ai-setup/install/cancel'", "'/api/terminals'"], 'só vincular a conta deste computador, instalar, cancelar e abrir o terminal do login; credenciais nunca passam por aqui'); }
  assert.match(prep, /role="dialog"/); assert.match(src('ai-prepare.css'), /prefers-reduced-motion/); assert.match(src('ai-prepare.css'), /html\[data-motion="reduced"\]/);
});
