// Configuração do login do FORGE (Supabase Auth). Só a URL do projeto e a chave PÚBLICA (publishable/anon) entram aqui: ela é feita para ir no app.
// A chave secreta (service_role / sb_secret_) NUNCA é usada: se aparecer por engano, é recusada e o login fica desligado.
// Override por ambiente (testes, outro projeto): FORGE_SUPABASE_URL e FORGE_SUPABASE_KEY. Sem chave, o login fica "não configurado" (as ações devolvem 503).

export const SUPABASE_URL = 'https://pkzfyipnrhzaypznpmmw.supabase.co';
export const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_WUX90AXUWW_z29MRcWvk7A_BehYwZqr'; // chave PUBLICA (publishable) do projeto: feita para ir no cliente; a service_role/secret nunca entra aqui (o validador a recusa)

const KEY_RE = /^[A-Za-z0-9._-]{20,2048}$/;
const LOOPBACK = new Set(['127.0.0.1', 'localhost', '[::1]']);

/** Origem canônica da URL: https, ou http só em loopback (servidor falso dos testes). Sem credenciais, caminho, consulta ou fragmento. */
export function normalizeUrl(raw) {
  if (typeof raw !== 'string' || !raw.trim()) return null;
  let u;
  try { u = new URL(raw.trim()); } catch { return null; }
  if (u.username || u.password || u.search || u.hash || (u.pathname && u.pathname !== '/')) return null;
  if (u.protocol === 'https:') return u.origin;
  if (u.protocol === 'http:' && LOOPBACK.has(u.hostname)) return u.origin;
  return null;
}

/** Papel de uma chave JWT antiga (anon/service_role), lido sem verificar assinatura: só para RECUSAR a service_role. */
function jwtRole(key) {
  const parts = key.split('.');
  if (parts.length !== 3) return null;
  try { const p = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8')); return typeof p?.role === 'string' ? p.role : null; } catch { return null; }
}

/** Verdadeiro se a chave é secreta (nunca pode ser usada pelo app). */
export function isSecretKey(key) {
  return typeof key === 'string' && (key.startsWith('sb_secret_') || jwtRole(key) === 'service_role');
}

/** { url, key, configured, error }. `error` é uma mensagem para o usuário quando a configuração existe mas é inválida. Nunca devolve a chave recusada. */
export function authConfig(env = process.env) {
  const urlRaw = typeof env.FORGE_SUPABASE_URL === 'string' && env.FORGE_SUPABASE_URL.trim() ? env.FORGE_SUPABASE_URL : SUPABASE_URL;
  const keyRaw = (typeof env.FORGE_SUPABASE_KEY === 'string' && env.FORGE_SUPABASE_KEY.trim() ? env.FORGE_SUPABASE_KEY : SUPABASE_PUBLISHABLE_KEY).trim();
  const url = normalizeUrl(urlRaw);
  if (!url) return { url: null, key: '', configured: false, error: 'Endereço do serviço de login inválido.' };
  if (!keyRaw) return { url, key: '', configured: false, error: null };
  if (isSecretKey(keyRaw)) return { url, key: '', configured: false, error: 'Chave do Supabase recusada: use a chave pública (publishable/anon), nunca a service_role.' };
  if (!KEY_RE.test(keyRaw)) return { url, key: '', configured: false, error: 'Chave pública do Supabase em formato inválido.' };
  return { url, key: keyRaw, configured: true, error: null };
}
