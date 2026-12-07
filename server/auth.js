// Login do FORGE (conta do usuário no FORGE, não as contas das IAs): Supabase Auth pela API REST do GoTrue, com fetch nativo e sem dependências.
//   - E-mail e senha (cadastro, entrada, recuperação) e OAuth (Google/GitHub) com PKCE S256 e um listener http EFÊMERO em 127.0.0.1 (porta aleatória,
//     só GET /callback, um fluxo por vez, fecha ao concluir, cancelar ou em 5 min). O navegador do sistema faz o login; o code volta para o listener.
//   - Sessão em <dados>/auth.json, gravação atômica, arquivo 0600 e pasta 0700 (no Windows vale a ACL do perfil do usuário).
//     Com FORGE_VAULT_KEY (32 bytes em base64; o app desktop poderá fornecê-la via safeStorage) o arquivo é cifrado com AES-256-GCM.
//     LIMITE: sem essa chave, os tokens ficam em claro no disco, protegidos só pela permissão do arquivo: quem roda como o mesmo usuário consegue lê-los.
//   - O access_token é renovado pelo refresh_token antes de expirar e no boot (um refresh por vez). Token inválido/revogado encerra a sessão e apaga o arquivo;
//     falha de rede mantém a sessão (signedIn continua true, com lastError).
//   - Nada de tokens, code, senha ou corpo cru do GoTrue sai daqui (nem para o cliente, nem para o log): só os campos do contrato e mensagens em português.
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createCipheriv, createDecipheriv, createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { asyncRoute } from './async-route.js';
import { authConfig } from './auth-config.js';
import { TOKEN_HEADER } from './session-token.js';

export const AUTH_FILE = 'auth.json';
export const OAUTH_PROVIDERS = ['google', 'github'];
export const OAUTH_TIMEOUT_MS = 5 * 60_000;
export const EMAIL_MAX = 254;
export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 72;
export const NAME_MAX = 80;

const CONTROL = /[\u0000-\u001f\u007f-\u009f\u2028\u2029]/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const AAD = Buffer.from('forge-auth-v1');
const BODY_MAX = 1_000_000;
const MAX_DELAY = 2 ** 31 - 1;
const isObj = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
const b64url = (buf) => Buffer.from(buf).toString('base64url');
const digest = (s) => createHash('sha256').update(String(s)).digest();
const safeEqual = (a, b) => typeof a === 'string' && typeof b === 'string' && timingSafeEqual(digest(a), digest(b));

const MSG = {
  notConfigured: 'Login do FORGE não configurado: falta a chave pública do Supabase.',
  network: 'Não foi possível conectar ao serviço de login. Verifique a internet e tente de novo.',
  unavailable: 'O serviço de login está indisponível no momento. Tente de novo em instantes.',
  rate: 'Muitas tentativas. Aguarde alguns minutos e tente de novo.',
  localRate: 'Muitas tentativas em pouco tempo. Aguarde um minuto e tente de novo.',
  credentials: 'E-mail ou senha incorretos.',
  notConfirmed: 'Confirme seu e-mail antes de entrar (veja a caixa de entrada e o spam).',
  exists: 'Este e-mail já está cadastrado. Entre ou recupere a senha.',
  weak: 'Senha fraca: use pelo menos 8 caracteres, misturando letras, números e símbolos.',
  badEmail: 'E-mail inválido.',
  signupOff: 'O cadastro está desativado no momento.',
  providerOff: 'Este método de login não está habilitado.',
  badKey: 'Login do FORGE configurado com uma chave inválida.',
  generic: 'Não foi possível concluir. Verifique os dados e tente de novo.',
  persist: 'Não foi possível gravar a sessão neste computador; nada foi alterado.',
  vault: 'A chave do cofre de sessão (FORGE_VAULT_KEY) é inválida; o login fica indisponível até corrigi-la.',
  sessionEnded: 'Sua sessão expirou ou foi encerrada. Entre de novo.',
  oauthPending: 'Já há um login pelo navegador em andamento. Conclua-o ou cancele antes de começar outro.',
  oauthTimeout: 'O login pelo navegador expirou. Tente de novo.',
  oauthDenied: 'Login cancelado no navegador.',
  oauthRefused: 'O provedor recusou o login. Tente de novo.',
  oauthMisconfigured: 'O provedor recusou a troca de código: confira o Client ID, o Client Secret e a URL de retorno do aplicativo no provedor e no Supabase.',
  oauthNoEmail: 'O provedor não entregou um e-mail verificado para esta conta. Deixe um e-mail público ou verificado no provedor e tente de novo.',
  oauthNoCode: 'O navegador não devolveu o código de login. Tente de novo.',
  vaultUnreadable: 'A sessão salva não pôde ser aberta (cofre diferente). Entre de novo.',
};

const fail = (status, error) => ({ ok: false, status, error });

/** Lê FORGE_VAULT_KEY, apaga do ambiente (nenhum processo filho a herda) e devolve o texto (ou null). A validação fica em createAuth. */
export function consumeVaultKeyFromEnv(env = process.env) {
  const raw = env.FORGE_VAULT_KEY;
  delete env.FORGE_VAULT_KEY;
  return typeof raw === 'string' && raw.trim() ? raw.trim() : null;
}

/** 32 bytes em base64 (padrão ou url), em forma canônica; senão null. */
export function parseVaultKey(raw) {
  if (typeof raw !== 'string' || !/^[A-Za-z0-9+/_-]{43}={0,1}$/.test(raw)) return null;
  const buf = Buffer.from(raw.replace(/-/g, '+').replace(/_/g, '/'), 'base64');
  return buf.length === 32 ? buf : null;
}

// ---------- validação de entradas ----------
export function validateEmail(v) {
  if (typeof v !== 'string') return { ok: false, error: 'Informe o e-mail.' };
  const email = v.trim();
  if (!email) return { ok: false, error: 'Informe o e-mail.' };
  if (email.length > EMAIL_MAX || CONTROL.test(email) || !EMAIL_RE.test(email)) return { ok: false, error: MSG.badEmail };
  return { ok: true, email };
}
export function validatePassword(v) {
  if (typeof v !== 'string' || !v) return { ok: false, error: 'Informe a senha.' };
  if (v.length < PASSWORD_MIN) return { ok: false, error: `A senha deve ter pelo menos ${PASSWORD_MIN} caracteres.` };
  if (v.length > PASSWORD_MAX) return { ok: false, error: `A senha deve ter no máximo ${PASSWORD_MAX} caracteres.` };
  return { ok: true, password: v };
}
export function validateName(v) {
  if (v === undefined || v === null) return { ok: true, name: null };
  if (typeof v !== 'string') return { ok: false, error: 'Nome inválido.' };
  if (CONTROL.test(v)) return { ok: false, error: 'O nome não pode ter caracteres de controle.' };
  const name = v.trim();
  if (name.length > NAME_MAX) return { ok: false, error: `O nome deve ter no máximo ${NAME_MAX} caracteres.` };
  return { ok: true, name: name || null };
}

// ---------- erros do GoTrue -> mensagens em português (nunca o corpo cru) ----------
export function mapGoTrueError(status, body) {
  const b = isObj(body) ? body : {};
  const code = String(b.error_code ?? (typeof b.code === 'string' ? b.code : '') ?? '').toLowerCase() || String(b.error ?? '').toLowerCase();
  const msg = String(b.msg ?? b.error_description ?? b.message ?? '').toLowerCase();
  if (status === 429 || /rate_limit/.test(code) || /rate limit/.test(msg)) return fail(429, MSG.rate);
  if (/api key|apikey/.test(msg) || code === 'no_authorization' || code === 'bad_jwt') return fail(503, MSG.badKey);
  if (code === 'email_not_confirmed' || /email not confirmed/.test(msg)) return fail(401, MSG.notConfirmed);
  if (code === 'invalid_credentials' || /invalid login credentials/.test(msg)) return fail(401, MSG.credentials);
  if (code === 'user_already_exists' || code === 'email_exists' || /already (been )?registered|already exists/.test(msg)) return fail(409, MSG.exists);
  if (code === 'weak_password' || /weak password|password (should|must|is too|is known|needs)/.test(msg)) return fail(400, MSG.weak);
  if (code === 'signup_disabled' || /signups? not allowed/.test(msg)) return fail(503, MSG.signupOff);
  if (code === 'email_provider_disabled' || code === 'provider_disabled' || /provider is not enabled|logins are disabled/.test(msg)) return fail(503, MSG.providerOff);
  if (code === 'email_address_invalid' || code === 'email_address_not_authorized' || /email address .*invalid|unable to validate email/.test(msg)) return fail(400, MSG.badEmail);
  if (status >= 500 || status === 408) return fail(503, MSG.unavailable);
  return fail(400, MSG.generic);
}

// ---------- usuário público (só os campos do contrato, saneados) ----------
const cleanText = (v, max) => (typeof v === 'string' && !CONTROL.test(v) && v.trim() ? v.trim().slice(0, max) : null);
function cleanAvatar(v) {
  if (typeof v !== 'string' || v.length > 2048) return null;
  try { const u = new URL(v); return u.protocol === 'https:' && !u.username && !u.password ? u.href : null; } catch { return null; }
}
export function publicUser(u) {
  if (!isObj(u) || typeof u.id !== 'string' || !u.id || u.id.length > 128) return null;
  const meta = isObj(u.user_metadata) ? u.user_metadata : {};
  const app = isObj(u.app_metadata) ? u.app_metadata : {};
  const provider = typeof app.provider === 'string' && /^[a-z0-9_-]{1,32}$/.test(app.provider) ? app.provider : 'email';
  return {
    id: u.id,
    email: cleanText(u.email, EMAIL_MAX),
    name: cleanText(meta.full_name, NAME_MAX) ?? cleanText(meta.name, NAME_MAX) ?? cleanText(meta.user_name, NAME_MAX) ?? cleanText(meta.preferred_username, NAME_MAX),
    avatar: cleanAvatar(meta.avatar_url) ?? cleanAvatar(meta.picture),
    provider,
  };
}

// ---------- página do callback (texto fixo: nada da query é ecoado) ----------
function page(ok, text) {
  const title = ok ? 'Conta conectada' : 'Não foi possível entrar';
  const kicker = ok ? 'Tudo certo' : 'Falha no login';
  const hint = ok ? 'Pode fechar esta aba. O FORGE já está esperando por você.' : 'Feche esta aba e tente de novo pelo FORGE.';
  // ícone em SVG inline (a CSP da página não permite imagens nem scripts): check na brasa, ou X
  const icon = ok
    ? '<svg viewBox="0 0 96 96" aria-hidden="true"><circle class="ring" cx="48" cy="48" r="42"/><path class="mark" d="M29 50l14 14 25-30"/></svg>'
    : '<svg viewBox="0 0 96 96" aria-hidden="true"><circle class="ring" cx="48" cy="48" r="42"/><path class="mark" d="M33 33l30 30M63 33L33 63"/></svg>';
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>FORGE</title><style>
*{box-sizing:border-box}html,body{height:100%}
body{margin:0;display:grid;place-items:center;overflow:hidden;color:#efe6d6;font:16px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif;background:radial-gradient(120% 90% at 50% 115%,${ok ? '#4a2108' : '#40140f'} 0,#1b1510 45%,#0f0c09 100%)}
.glow{position:fixed;left:50%;bottom:-18vh;width:90vw;height:46vh;transform:translateX(-50%);background:radial-gradient(closest-side,${ok ? 'rgba(255,140,40,.38)' : 'rgba(230,70,50,.34)'},transparent);filter:blur(18px);animation:breathe 4s ease-in-out infinite}
.embers{position:fixed;inset:0;pointer-events:none}
.embers i{position:absolute;bottom:-12px;width:var(--s);height:var(--s);border-radius:50%;background:#ffb25a;box-shadow:0 0 8px 2px rgba(255,150,50,.7);opacity:0;animation:rise var(--d) linear var(--w) infinite}
main{position:relative;width:min(92vw,30rem);padding:2.6rem 2.2rem 2.2rem;text-align:center;border-radius:20px;background:linear-gradient(180deg,rgba(255,244,225,.07),rgba(255,244,225,.025));border:1px solid rgba(255,214,160,.16);box-shadow:0 30px 80px rgba(0,0,0,.55),0 0 0 1px rgba(0,0,0,.4) inset,0 1px 0 rgba(255,235,205,.12) inset;backdrop-filter:blur(6px);animation:in .7s cubic-bezier(.2,.8,.2,1) both}
.brand{display:inline-flex;align-items:center;gap:.55rem;font-weight:700;letter-spacing:.34em;font-size:.78rem;color:#f2c48a;margin-bottom:1.6rem}
.brand b{display:block;width:9px;height:9px;transform:rotate(45deg);background:${ok ? '#ff8a2a' : '#ff5a44'};box-shadow:0 0 12px 3px ${ok ? 'rgba(255,138,42,.75)' : 'rgba(255,90,68,.7)'}}
svg{width:96px;height:96px;display:block;margin:0 auto 1.3rem;overflow:visible;filter:drop-shadow(0 0 14px ${ok ? 'rgba(255,150,50,.65)' : 'rgba(255,90,68,.6)'})}
.ring{fill:rgba(0,0,0,.25);stroke:${ok ? '#ff9a3c' : '#ff6a52'};stroke-width:3;stroke-dasharray:264;stroke-dashoffset:264;transform:rotate(-90deg);transform-origin:center;animation:draw .9s .15s ease-out forwards}
.mark{fill:none;stroke:#fff1dc;stroke-width:6;stroke-linecap:round;stroke-linejoin:round;stroke-dasharray:80;stroke-dashoffset:80;animation:draw .5s .85s ease-out forwards}
.kick{margin:0 0 .35rem;font-size:.74rem;letter-spacing:.22em;text-transform:uppercase;color:${ok ? '#ff9a3c' : '#ff6a52'}}
h1{margin:0 0 .8rem;font-size:1.95rem;line-height:1.15;font-weight:750;letter-spacing:-.01em;background:linear-gradient(180deg,#fff6e6,#f0c58f);-webkit-background-clip:text;background-clip:text;color:transparent}
p{margin:0 auto;max-width:25rem;color:#cdbfa8}
.hint{display:inline-block;margin-top:1.5rem;padding:.55rem 1rem;border-radius:999px;font-size:.88rem;color:#f2dcbc;background:rgba(255,200,140,.08);border:1px solid rgba(255,210,160,.18)}
@keyframes in{from{opacity:0;transform:translateY(14px) scale(.98)}to{opacity:1;transform:none}}
@keyframes draw{to{stroke-dashoffset:0}}
@keyframes breathe{50%{opacity:.7;transform:translateX(-50%) scale(1.06)}}
@keyframes rise{0%{opacity:0;transform:translate(0,0)}12%{opacity:.95}100%{opacity:0;transform:translate(var(--x),-92vh)}}
@media (prefers-reduced-motion:reduce){*{animation:none!important}.ring,.mark{stroke-dashoffset:0}.embers i{opacity:.5}}
</style></head><body><div class="glow"></div><div class="embers" aria-hidden="true"><i style="left:7%;--d:5s;--w:0s;--s:2px;--x:-30px"></i><i style="left:60%;--d:6s;--w:1.3s;--s:5px;--x:-1px"></i><i style="left:13%;--d:7s;--w:2.6s;--s:4px;--x:28px"></i><i style="left:66%;--d:8s;--w:3.9000000000000004s;--s:3px;--x:-3px"></i><i style="left:19%;--d:9s;--w:5.2s;--s:2px;--x:26px"></i><i style="left:72%;--d:10s;--w:6.5s;--s:5px;--x:-5px"></i><i style="left:25%;--d:5s;--w:0.8000000000000007s;--s:4px;--x:24px"></i><i style="left:78%;--d:6s;--w:2.0999999999999996s;--s:3px;--x:-7px"></i><i style="left:31%;--d:7s;--w:3.4000000000000004s;--s:2px;--x:22px"></i><i style="left:84%;--d:8s;--w:4.700000000000001s;--s:5px;--x:-9px"></i><i style="left:37%;--d:9s;--w:6s;--s:4px;--x:20px"></i><i style="left:90%;--d:10s;--w:0.3000000000000007s;--s:3px;--x:-11px"></i><i style="left:43%;--d:5s;--w:1.6000000000000014s;--s:2px;--x:18px"></i><i style="left:96%;--d:6s;--w:2.900000000000002s;--s:5px;--x:-13px"></i><i style="left:49%;--d:7s;--w:4.199999999999999s;--s:4px;--x:16px"></i><i style="left:2%;--d:8s;--w:5.5s;--s:3px;--x:-15px"></i><i style="left:55%;--d:9s;--w:6.800000000000001s;--s:2px;--x:14px"></i><i style="left:8%;--d:10s;--w:1.1000000000000014s;--s:5px;--x:-17px"></i></div><main><div class="brand"><b></b>FORGE</div>${icon}<p class="kick">${kicker}</p><h1>${title}</h1><p>${text}</p><span class="hint">${hint}</span></main></body></html>`;
}
const PAGE_TEXT = {
  ok: 'Seu login foi concluído com sucesso. Volte ao FORGE: ele já abriu para você.',
  invalid: 'Este link de login é inválido ou já expirou. Volte ao FORGE e tente de novo.',
  failed: 'O login não foi concluído. Volte ao FORGE para ver o motivo e tentar de novo.',
};

/** Listener padrão: http em 127.0.0.1, porta aleatória. Devolve { port, close() }. */
export function defaultListen(handler) {
  return new Promise((resolve, reject) => {
    const server = http.createServer(handler);
    server.requestTimeout = 30_000;
    server.headersTimeout = 10_000;
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      server.unref();
      resolve({ port: server.address().port, close: () => { server.close(); server.closeAllConnections?.(); } });
    });
  });
}

/**
 * createAuth({ dataDir, env, config, fetchFn, now, listen, vaultKey, ... }).
 * `config` = { url, key, configured, error } (padrão: authConfig(env)); `vaultKey` = texto de FORGE_VAULT_KEY (ver consumeVaultKeyFromEnv).
 * Métodos devolvem { ok:true, status, ... } ou { ok:false, status, error } e nunca lançam por erro esperado.
 */
export function createAuth({
  dataDir, env = process.env, config = authConfig(env), fetchFn = globalThis.fetch, now = () => Date.now(), listen = defaultListen,
  vaultKey = null, oauthTimeoutMs = OAUTH_TIMEOUT_MS, refreshMarginMs = 60_000, minRefreshDelayMs = 1000, retryMs = 30_000, requestTimeoutMs = 15_000,
  limits = { signIn: 10, signUp: 5, reset: 5, oauth: 10 }, windowMs = 60_000, log = (m) => console.log(`[auth] ${m}`),
} = {}) {
  if (!dataDir || typeof fetchFn !== 'function') throw new Error('createAuth: dataDir e fetchFn são obrigatórios');
  const file = path.join(dataDir, AUTH_FILE);
  const base = config.url;
  const key = vaultKey === null || vaultKey === undefined ? null : parseVaultKey(vaultKey);
  const vaultBroken = vaultKey !== null && vaultKey !== undefined && key === null;

  let session = null; // { accessToken, refreshToken, expiresAt(ms), user }
  let epoch = 0; // muda a cada troca/limpeza de sessão: um refresh antigo não ressuscita nada
  let lastError = config.error ?? (vaultBroken ? MSG.vault : null);
  let refreshing = null;
  let timer = null;
  let pending = null; // { provider, startedAt, nonce, verifier, listener, timer, done }
  let closed = false;
  const hits = new Map(); // ação -> [instantes]

  // ---------- arquivo ----------
  function encode(s) {
    const plain = Buffer.from(JSON.stringify({ url: base, accessToken: s.accessToken, refreshToken: s.refreshToken, expiresAt: s.expiresAt, user: s.user }), 'utf8');
    if (!key) return JSON.stringify({ v: 1, session: JSON.parse(plain.toString('utf8')) });
    const iv = randomBytes(12), c = createCipheriv('aes-256-gcm', key, iv);
    c.setAAD(AAD);
    const data = Buffer.concat([c.update(plain), c.final()]);
    return JSON.stringify({ v: 1, alg: 'aes-256-gcm', iv: iv.toString('base64'), tag: c.getAuthTag().toString('base64'), data: data.toString('base64') });
  }
  function decode(text) {
    const o = JSON.parse(text);
    if (!isObj(o) || o.v !== 1) return null;
    let s;
    if (o.alg === 'aes-256-gcm') {
      if (!key) return { unreadable: true };
      try {
        const tag = Buffer.from(String(o.tag), 'base64');
        if (tag.length !== 16) return { unreadable: true }; // tag GCM curta enfraquece a autenticação: só 16 bytes valem
        const d = createDecipheriv('aes-256-gcm', key, Buffer.from(String(o.iv), 'base64'), { authTagLength: 16 });
        d.setAAD(AAD); d.setAuthTag(tag);
        s = JSON.parse(Buffer.concat([d.update(Buffer.from(String(o.data), 'base64')), d.final()]).toString('utf8'));
      } catch { return { unreadable: true }; }
    } else s = o.session;
    if (!isObj(s) || s.url !== base || typeof s.accessToken !== 'string' || typeof s.refreshToken !== 'string' || !s.refreshToken || !Number.isFinite(s.expiresAt) || !isObj(s.user) || typeof s.user.id !== 'string') return null;
    return { session: { accessToken: s.accessToken, refreshToken: s.refreshToken, expiresAt: s.expiresAt, user: { id: s.user.id, email: s.user.email ?? null, name: s.user.name ?? null, avatar: s.user.avatar ?? null, provider: s.user.provider ?? 'email' } }, plain: o.alg !== 'aes-256-gcm' };
  }
  /** Gravação atômica (temporário 0600 + rename). Lança em falha; o chamador decide o rollback. */
  function writeFile(s) {
    fs.mkdirSync(dataDir, { recursive: true, mode: 0o700 });
    const tmp = `${file}.${process.pid}.${randomBytes(6).toString('hex')}.tmp`;
    try {
      fs.writeFileSync(tmp, encode(s), { mode: 0o600, flag: 'wx' });
      let err;
      for (let i = 0; i < 3; i++) { try { fs.renameSync(tmp, file); err = null; break; } catch (e) { err = e; } } // Windows: antivírus/indexador seguram o arquivo por instantes
      if (err) throw err;
      try { fs.chmodSync(file, 0o600); } catch { /* Windows: vale a ACL */ }
    } catch (e) { try { fs.rmSync(tmp, { force: true }); } catch { /* sobra temporária */ } throw e; }
  }
  function removeFile() { fs.rmSync(file, { force: true }); }

  function load() {
    let text;
    try { text = fs.readFileSync(file, 'utf8'); } catch { return; }
    let r;
    try { r = decode(text); } catch { r = null; }
    if (!r) { log('arquivo de sessão inválido ou de outro projeto: ignorado'); return; }
    if (r.unreadable) { lastError = MSG.vaultUnreadable; return; }
    session = r.session;
    if (r.plain && key) { try { writeFile(session); } catch { /* fica em claro até a próxima gravação */ } } // migra para o cofre
  }

  // ---------- rede ----------
  async function call(method, pathAndQuery, { body, bearer } = {}) {
    const headers = { apikey: config.key, accept: 'application/json' };
    if (body !== undefined) headers['content-type'] = 'application/json';
    if (bearer) headers.authorization = `Bearer ${bearer}`;
    let res;
    try {
      res = await fetchFn(`${base}${pathAndQuery}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), redirect: 'error', signal: AbortSignal.timeout(requestTimeoutMs) });
    } catch { return { network: true }; }
    let text = '';
    try { text = await res.text(); } catch { return { network: true }; }
    let json = null;
    if (text && text.length <= BODY_MAX) { try { json = JSON.parse(text); } catch { json = null; } }
    return { status: res.status, ok: res.status >= 200 && res.status < 300, body: json };
  }
  const errorOf = (r) => (r.network ? fail(503, MSG.network) : mapGoTrueError(r.status, r.body));

  function sessionFrom(body) {
    if (!isObj(body) || typeof body.access_token !== 'string' || !body.access_token || typeof body.refresh_token !== 'string' || !body.refresh_token) return null;
    const user = publicUser(body.user);
    if (!user) return null;
    const expiresAt = Number.isFinite(body.expires_at) ? body.expires_at * 1000 : now() + (Number.isFinite(body.expires_in) && body.expires_in > 0 ? body.expires_in : 3600) * 1000;
    return { accessToken: body.access_token, refreshToken: body.refresh_token, expiresAt, user };
  }

  // ---------- estado e renovação ----------
  function clearTimer() { if (timer) { clearTimeout(timer); timer = null; } }
  function schedule(delay) {
    clearTimer();
    if (closed || !session) return;
    // Renova na margem antes de expirar, ou na metade da validade se ela for curta; piso de minRefreshDelayMs: um servidor que devolve validade minúscula não vira um laço de renovações.
    const remaining = session.expiresAt - now();
    const ms = Math.min(MAX_DELAY, delay ?? Math.max(minRefreshDelayMs, remaining - Math.min(refreshMarginMs, Math.max(0, remaining) / 2)));
    timer = setTimeout(() => { timer = null; void refresh(); }, ms);
    timer.unref?.();
  }
  /** Troca a sessão só se o arquivo foi gravado (senão nada muda). */
  function adopt(s) {
    writeFile(s);
    session = s; epoch++; lastError = null;
    schedule();
  }
  /** Encerra a sessão local; lança se o arquivo não pôde ser apagado (a memória é limpa mesmo assim). */
  function dropLocal() {
    session = null; epoch++; clearTimer();
    removeFile();
  }
  async function revoke(accessToken) {
    if (!config.configured || !accessToken) return;
    const r = await call('POST', '/auth/v1/logout?scope=local', { bearer: accessToken });
    if (r.network || !r.ok) log('não foi possível revogar a sessão no servidor (seguindo com a saída local)');
  }

  /** Renova o access_token; um refresh por vez (chamadas simultâneas dividem o mesmo). */
  function refresh() {
    if (refreshing) return refreshing;
    if (!session || !config.configured) return Promise.resolve({ ok: false });
    const ep = epoch, rt = session.refreshToken;
    refreshing = (async () => {
      const r = await call('POST', '/auth/v1/token?grant_type=refresh_token', { body: { refresh_token: rt } });
      if (ep !== epoch || !session) return { ok: false, stale: true }; // saiu/entrou durante a renovação
      const mapped = r.network ? null : r.ok ? null : mapGoTrueError(r.status, r.body);
      const transient = r.network || r.status >= 500 || r.status === 408 || r.status === 429 || mapped?.error === MSG.badKey;
      if (transient) { lastError = r.network ? MSG.network : mapped.error; schedule(retryMs); return { ok: false, kept: true }; }
      if (!r.ok) {
        log('renovação recusada: sessão encerrada');
        try { dropLocal(); } catch { log('não foi possível apagar o arquivo de sessão'); }
        lastError = MSG.sessionEnded;
        return { ok: false, ended: true };
      }
      const s = sessionFrom(r.body);
      if (!s) { lastError = MSG.unavailable; schedule(retryMs); return { ok: false, kept: true }; }
      // A renovação já consumiu o refresh_token antigo: a sessão nova fica na memória mesmo se o disco falhar (voltar à antiga a mataria) e a gravação é tentada de novo no próximo ciclo.
      session = s; epoch++;
      try { writeFile(s); lastError = null; schedule(); } catch { lastError = 'Sessão renovada, mas não foi possível gravá-la neste computador; ela vale até fechar o FORGE.'; schedule(Math.min(retryMs, Math.max(0, s.expiresAt - refreshMarginMs - now()))); }
      return { ok: true };
    })().finally(() => { refreshing = null; });
    return refreshing;
  }

  // ---------- limite local contra força bruta ----------
  function limited(action) {
    const max = limits[action] ?? 10, t = now();
    const list = (hits.get(action) ?? []).filter((x) => t - x < windowMs);
    if (list.length >= max) { hits.set(action, list); return true; }
    list.push(t); hits.set(action, list);
    return false;
  }
  const guard = () => (vaultBroken ? fail(503, MSG.vault) : !config.configured ? fail(503, config.error ?? MSG.notConfigured) : null);
  const input = (b) => (isObj(b) ? b : {});

  // ---------- ações ----------
  async function startSession(s, how) {
    const prev = session;
    try { adopt(s); } catch {
      void revoke(s.accessToken); // não ficou gravada: não deixa uma sessão órfã no servidor
      return fail(500, MSG.persist);
    }
    if (prev && prev.accessToken !== s.accessToken) void revoke(prev.accessToken);
    log(`sessão iniciada (${how})`);
    return null;
  }

  async function signUp(body) {
    const g = guard(); if (g) return g;
    const b = input(body), e = validateEmail(b.email), p = validatePassword(b.password), n = validateName(b.name);
    if (!e.ok) return fail(400, e.error); if (!p.ok) return fail(400, p.error); if (!n.ok) return fail(400, n.error);
    if (limited('signUp')) return fail(429, MSG.localRate);
    const r = await call('POST', '/auth/v1/signup', { body: { email: e.email, password: p.password, ...(n.name ? { data: { name: n.name, full_name: n.name } } : {}) } });
    if (!r.ok) return errorOf(r);
    const s = sessionFrom(r.body);
    if (s) { const err = await startSession(s, 'cadastro'); return err ?? { ok: true, status: 200, needsConfirmation: false, user: s.user }; }
    const u = isObj(r.body?.user) ? r.body.user : r.body;
    if (!publicUser(u)) return fail(503, MSG.unavailable);
    // GoTrue com confirmação: e-mail já existente volta sem identidades. A resposta é IGUAL à de um e-mail novo (não revela quem tem conta); a interface explica as duas situações.
    return { ok: true, status: 200, needsConfirmation: true };
  }

  async function signIn(body) {
    const g = guard(); if (g) return g;
    const b = input(body), e = validateEmail(b.email), p = validatePassword(b.password);
    if (!e.ok) return fail(400, e.error);
    if (!p.ok) return fail(400, p.error); // fora do tamanho nunca é válida: nem vai ao servidor
    if (limited('signIn')) return fail(429, MSG.localRate);
    const r = await call('POST', '/auth/v1/token?grant_type=password', { body: { email: e.email, password: p.password } });
    if (!r.ok) return errorOf(r);
    const s = sessionFrom(r.body);
    if (!s) return fail(503, MSG.unavailable);
    const err = await startSession(s, 'e-mail');
    return err ?? { ok: true, status: 200, user: s.user };
  }

  async function reset(body) {
    const g = guard(); if (g) return g;
    const e = validateEmail(input(body).email);
    if (!e.ok) return fail(400, e.error);
    if (limited('reset')) return fail(429, MSG.localRate);
    const r = await call('POST', '/auth/v1/recover', { body: { email: e.email } });
    if (r.network) return fail(503, MSG.network);
    if (r.status === 429 || r.status >= 500) return mapGoTrueError(r.status, r.body);
    return { ok: true, status: 200 }; // mesma resposta exista ou não o e-mail
  }

  async function signOut() {
    endOAuth(null);
    const s = session;
    // Limpa a sessão LOCAL antes de revogar: um refresh em andamento que termine durante o await da revogação já não repõe nada (o epoch mudou). A revogação no Supabase é melhor esforço.
    let dropFailed = false;
    if (s) { try { dropLocal(); } catch { dropFailed = true; } } else { try { removeFile(); } catch { /* já limpo */ } }
    if (s) await revoke(s.accessToken);
    lastError = null;
    if (dropFailed) return fail(500, 'Você saiu, mas não foi possível apagar a sessão salva neste computador.');
    if (s) log('sessão encerrada');
    return { ok: true, status: 200 };
  }

  // ---------- OAuth com PKCE ----------
  function endOAuth(error) {
    const p = pending;
    if (!p) return;
    pending = null; p.done = true;
    clearTimeout(p.timer);
    try { p.listener?.close(); } catch { /* já fechado */ }
    if (error !== null) lastError = error;
  }

  async function onCallback(p, req, res) {
    const send = (code, ok, text) => {
      res.writeHead(code, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'", 'referrer-policy': 'no-referrer', 'x-content-type-options': 'nosniff', connection: 'close' });
      res.end(page(ok, text));
    };
    let u;
    try { u = new URL(req.url ?? '/', 'http://127.0.0.1'); } catch { return send(400, false, PAGE_TEXT.invalid); }
    if (u.pathname !== '/callback') { res.writeHead(404, { connection: 'close' }); return res.end(); }
    if (req.method !== 'GET') { res.writeHead(405, { allow: 'GET', connection: 'close' }); return res.end(); }
    if (p.done || pending !== p || !safeEqual(u.searchParams.get('n'), p.nonce)) return send(400, false, PAGE_TEXT.invalid); // nonce errado não derruba o fluxo legítimo
    p.done = true; // o primeiro callback válido leva o fluxo; repetições caem no "inválido"
    clearTimeout(p.timer);
    const finish = (error) => { if (pending === p) { pending = null; if (error !== null) lastError = error; } res.once('finish', () => { try { p.listener?.close(); } catch { /* já fechado */ } }); };
    const err = u.searchParams.get('error');
    if (err) {
      const code = String(u.searchParams.get('error_code') ?? '').replace(/[^a-z0-9_]/gi, '').slice(0, 60);
      const why = String(u.searchParams.get('error_description') ?? '').replace(/[^p{L}p{N} .,:'_-]/gu, ' ').replace(/s+/g, ' ').trim().slice(0, 160); // só para o log e a mensagem: texto limpo, nada vira HTML
      log(`login ${p.provider} recusado pelo provedor: ${err}${code ? ` / ${code}` : ''}${why ? ` / ${why}` : ''}`);
      finish(err === 'access_denied' ? MSG.oauthDenied : (/exchange external code|bad_oauth_callback|redirect_uri/i.test(`${code} ${why}`) ? MSG.oauthMisconfigured : /email/i.test(why) ? MSG.oauthNoEmail : MSG.oauthRefused));
      return send(400, false, PAGE_TEXT.failed);
    }
    const code = u.searchParams.get('code');
    if (!code || code.length > 2048) { finish(MSG.oauthNoCode); return send(400, false, PAGE_TEXT.failed); }
    const r = await call('POST', '/auth/v1/token?grant_type=pkce', { body: { auth_code: code, code_verifier: p.verifier } });
    const s = r.ok ? sessionFrom(r.body) : null;
    if (!s) { finish(r.ok ? MSG.unavailable : errorOf(r).error); return send(400, false, PAGE_TEXT.failed); }
    if (pending !== p) { void revoke(s.accessToken); return send(400, false, PAGE_TEXT.failed); } // cancelado durante a troca do code
    const e2 = await startSession(s, p.provider);
    finish(e2 ? e2.error : null);
    return e2 ? send(500, false, PAGE_TEXT.failed) : send(200, true, PAGE_TEXT.ok);
  }

  async function oauthStart(body) {
    const g = guard(); if (g) return g;
    const provider = input(body).provider;
    if (typeof provider !== 'string' || !OAUTH_PROVIDERS.includes(provider)) return fail(400, 'Provedor de login inválido (use google ou github).');
    if (pending) return fail(409, MSG.oauthPending);
    if (limited('oauth')) return fail(429, MSG.localRate);
    const verifier = b64url(randomBytes(32)), challenge = b64url(digest(verifier)), nonce = b64url(randomBytes(24));
    const p = { provider, startedAt: new Date(now()).toISOString(), nonce, verifier, listener: null, timer: null, done: false };
    pending = p; // reservado ANTES do await: dois pedidos simultâneos não abrem dois listeners
    try {
      p.listener = await listen((req, res) => { onCallback(p, req, res).catch(() => { if (!res.headersSent) { res.writeHead(500, { connection: 'close' }); res.end(); } }); });
    } catch {
      if (pending === p) pending = null;
      return fail(503, 'Não foi possível abrir a porta local para receber o login.');
    }
    if (pending !== p) { try { p.listener.close(); } catch { /* já fechado */ } return fail(409, 'O login foi cancelado.'); }
    p.timer = setTimeout(() => { if (pending === p) { log(`login ${provider} expirou`); endOAuth(MSG.oauthTimeout); } }, oauthTimeoutMs);
    p.timer.unref?.();
    const redirect = `http://127.0.0.1:${p.listener.port}/callback?n=${nonce}`;
    const q = new URLSearchParams({ provider, redirect_to: redirect, code_challenge: challenge, code_challenge_method: 's256' });
    lastError = null;
    log(`login ${provider} iniciado no navegador`);
    return { ok: true, status: 200, url: `${base}/auth/v1/authorize?${q}` };
  }

  function oauthCancel() { endOAuth(null); return { ok: true, status: 200 }; }

  function status() {
    const configured = config.configured && !vaultBroken;
    if (configured && session && session.expiresAt <= now() && !refreshing && !timer) void refresh(); // expirado sem renovação agendada: tenta já
    return {
      configured,
      signedIn: configured && !!session,
      user: configured && session ? { ...session.user } : null,
      pending: pending ? { provider: pending.provider, startedAt: pending.startedAt } : null,
      lastError,
    };
  }

  /** Boot: renova a sessão salva (confirma que não foi revogada). */
  function boot() { return config.configured && !vaultBroken && session ? refresh() : Promise.resolve({ ok: false }); }
  function close() { closed = true; clearTimer(); endOAuth(null); }

  load();
  return { status, signUp, signIn, reset, signOut, oauthStart, oauthCancel, refresh, boot, close, file };
}

/** Rotas /api/auth/*. `token` = token de sessão do app: com ele, o status (tem o e-mail) só é lido pela interface, como /api/accounts. */
export function setupAuth(app, { auth, token = null }) {
  const want = token ? digest(token) : null;
  const out = (res, r, pick) => { res.set('Cache-Control', 'no-store'); return r.ok ? res.status(200).json(pick(r)) : res.status(r.status).json({ error: r.error }); };
  app.get('/api/auth/status', (req, res) => {
    if (want) { const got = req.get(TOKEN_HEADER); if (typeof got !== 'string' || !got || !timingSafeEqual(digest(got), want)) return res.status(403).json({ error: 'Token de sessão ausente ou inválido: esta ação só é aceita a partir da interface do aplicativo.' }); }
    res.set('Cache-Control', 'no-store').json(auth.status());
  });
  app.post('/api/auth/sign-up', asyncRoute(async (req, res) => out(res, await auth.signUp(req.body), (r) => ({ ok: true, needsConfirmation: r.needsConfirmation, ...(r.user ? { user: r.user } : {}) }))));
  app.post('/api/auth/sign-in', asyncRoute(async (req, res) => out(res, await auth.signIn(req.body), (r) => ({ ok: true, user: r.user }))));
  app.post('/api/auth/oauth/start', asyncRoute(async (req, res) => out(res, await auth.oauthStart(req.body), (r) => ({ ok: true, url: r.url }))));
  app.post('/api/auth/oauth/cancel', (req, res) => out(res, auth.oauthCancel(), () => ({ ok: true })));
  app.post('/api/auth/reset', asyncRoute(async (req, res) => out(res, await auth.reset(req.body), () => ({ ok: true }))));
  app.post('/api/auth/sign-out', asyncRoute(async (req, res) => out(res, await auth.signOut(), () => ({ ok: true }))));
}
