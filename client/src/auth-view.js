// Login do FORGE (Supabase Auth no servidor): lógica PURA da tela "Entrar / Criar conta" e do portão do app. Sem rede e sem DOM:
// validação dos campos, leitura defensiva de GET /api/auth/status, o que o portão mostra, a máquina de estados do formulário,
// o acompanhamento do login pelo navegador (OAuth) e a tradução dos erros. A única coisa de React aqui é o AuthContext (o usuário logado e o "sair").
import { createContext, useContext } from 'react';

export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 72; // teto do bcrypt usado pelo Supabase: acima disso o resto seria ignorado
export const NAME_MAX = 80;
export const EMAIL_MAX = 254;
export const OAUTH_PROVIDERS = Object.freeze(['google', 'github']);
export const OAUTH_LABEL = Object.freeze({ google: 'Google', github: 'GitHub' });
export const OAUTH_POLL_MS = 1500;
export const OAUTH_TIMEOUT_MS = 5 * 60 * 1000; // ninguém leva 5 min no navegador: depois disso para de consultar e oferece "Tentar de novo"
export const SESSION_CHECK_MS = 30 * 1000; // logado: confere de tempos em tempos se a sessão não foi revogada
/** Endereços dos termos e da privacidade: ainda não publicados. Enquanto forem null, o rodapé mostra só o texto (nada de link inventado). */
export const LEGAL_LINKS = Object.freeze({ terms: null, privacy: null });

// Formato prático (o servidor/Supabase faz a validação final): algo@dominio.tld, sem espaços.
const EMAIL_RE = /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/;

/** Mensagem de erro do e-mail ('' = válido). */
export function validateEmail(v) {
  const s = String(v ?? '').trim();
  if (!s) return 'Informe seu e-mail.';
  if (s.length > EMAIL_MAX || !EMAIL_RE.test(s)) return 'Informe um e-mail válido, como nome@exemplo.com.';
  return '';
}

/** Regras da senha, para mostrar ao lado do campo (cada uma com o estado, nunca só a cor). */
export function passwordRules(pw) {
  const n = String(pw ?? '').length;
  return [
    { id: 'min', ok: n >= PASSWORD_MIN, label: `Pelo menos ${PASSWORD_MIN} caracteres` },
    { id: 'max', ok: n > 0 && n <= PASSWORD_MAX, label: `No máximo ${PASSWORD_MAX} caracteres` }, // campo vazio: nada marcado como atendido ainda
  ];
}

/** Mensagem de erro da senha ('' = válida). Ao entrar só exige que exista: a senha antiga pode ter outra regra. */
export function validatePassword(pw, mode = 'signUp') {
  const s = String(pw ?? '');
  if (!s) return 'Informe sua senha.';
  if (mode !== 'signUp') return '';
  if (s.length < PASSWORD_MIN || s.length > PASSWORD_MAX) return `A senha precisa ter de ${PASSWORD_MIN} a ${PASSWORD_MAX} caracteres.`;
  return '';
}

/** Mensagem de erro do nome ('' = válido). */
export function validateName(v) {
  const s = String(v ?? '').trim();
  if (!s) return 'Informe seu nome.';
  if (s.length > NAME_MAX) return `Use no máximo ${NAME_MAX} caracteres no nome.`;
  return '';
}

/** Campos visíveis em cada modo, na ordem da tela (o primeiro recebe o foco). */
export const FIELDS = Object.freeze({ signIn: ['email', 'password'], signUp: ['name', 'email', 'password'], reset: ['email'] });

/**
 * Valida o formulário do modo. Devolve { ok, errors, first, payload }: `first` é o primeiro campo com erro (para levar o foco até ele)
 * e `payload` é o corpo pronto para a rota (e-mail e nome aparados; a senha vai como foi digitada).
 */
export function validateForm(mode, values = {}) {
  const fields = FIELDS[mode] ?? FIELDS.signIn;
  const check = { name: () => validateName(values.name), email: () => validateEmail(values.email), password: () => validatePassword(values.password, mode) };
  const errors = {};
  for (const f of fields) { const e = check[f](); if (e) errors[f] = e; }
  const first = fields.find((f) => errors[f]) ?? null;
  const payload = {};
  if (fields.includes('name')) payload.name = String(values.name ?? '').trim();
  if (fields.includes('email')) payload.email = String(values.email ?? '').trim();
  if (fields.includes('password')) payload.password = String(values.password ?? '');
  return { ok: !first, errors, first, payload };
}

const str = (v, max = 500) => (typeof v === 'string' && v ? v.slice(0, max) : null);

/** Lê GET /api/auth/status sem confiar no formato: campo estranho vira null/false (a tela nunca quebra por causa da resposta). */
export function normalizeStatus(raw) {
  const r = raw && typeof raw === 'object' ? raw : {};
  const u = r.user && typeof r.user === 'object' ? r.user : null;
  const user = u ? { id: str(u.id, 200), email: str(u.email, EMAIL_MAX), name: str(u.name, 200), avatar: str(u.avatar, 2000), provider: str(u.provider, 40) } : null;
  const p = r.pending && typeof r.pending === 'object' ? r.pending : null;
  const pending = p ? { provider: str(p.provider, 40), startedAt: typeof p.startedAt === 'number' || typeof p.startedAt === 'string' ? p.startedAt : null } : null;
  const signedIn = r.signedIn === true && !!user;
  return { configured: r.configured === true, signedIn, user: signedIn ? user : null, pending, lastError: str(r.lastError) };
}

/**
 * O que o portão do app mostra: 'loading' (primeira consulta), 'unavailable' (login não configurado ou servidor fora: tela de login com aviso, app bloqueado),
 * 'signedOut' (tela de login) ou 'signedIn' (o app). `failed` = a última consulta deu erro de rede/servidor.
 */
export function gateView({ status = null, failed = false, loading = false } = {}) {
  if (loading && !status && !failed) return 'loading';
  if (failed && !status) return 'unavailable';
  const s = normalizeStatus(status);
  if (!s.configured) return 'unavailable';
  return s.signedIn ? 'signedIn' : 'signedOut';
}

/**
 * Nova leitura do status enquanto o app está aberto (logado). Falha de rede NÃO derruba a sessão (oscilação momentânea); só um
 * `signedIn:false` explícito do servidor leva de volta ao login. Devolve o próximo { status, failed }.
 */
export function nextGateState(prev, { status = null, error = null } = {}) {
  if (error) return prev?.status && normalizeStatus(prev.status).signedIn ? { status: prev.status, failed: false } : { status: prev?.status ?? null, failed: true };
  return { status: normalizeStatus(status), failed: false };
}

/** Nome para exibir: o nome do perfil, senão a parte do e-mail antes do @. */
export function displayName(user) {
  if (!user) return '';
  return user.name || (user.email ? user.email.split('@')[0] : '') || 'Você';
}

/** Mensagem de erro para o usuário: a do servidor (já em PT-BR) quando houver; senão uma pelo tipo de falha. */
export function authErrorMessage(err) {
  const status = Number(err?.status) || 0;
  const msg = typeof err?.message === 'string' ? err.message.trim() : '';
  if (!status) return 'Não foi possível falar com o FORGE. Verifique se ele continua aberto e tente de novo.'; // fetch rejeitado: servidor local fora
  if (msg && !/^Erro \d+$/.test(msg)) return msg.slice(0, 300);
  if (status === 429) return 'Muitas tentativas seguidas. Aguarde um pouco e tente de novo.';
  if (status === 401 || status === 403) return 'E-mail ou senha incorretos.';
  if (status >= 500) return 'O serviço de login falhou. Tente de novo em instantes.';
  return 'Não foi possível concluir. Confira os dados e tente de novo.';
}

/** Só abre no navegador a URL de início do OAuth: https, sem credenciais embutidas, no caminho /auth/v1/authorize (nada de javascript:, file:, http: nem outra página vinda da resposta). */
export function safeExternalUrl(url) {
  if (typeof url !== 'string' || url.length > 4000) return null;
  try { const u = new URL(url); return u.protocol === 'https:' && !u.username && !u.password && u.pathname === '/auth/v1/authorize' ? u.href : null; } catch { return null; }
}

/**
 * Um passo do acompanhamento do login pelo navegador, a partir do status lido. 'signedIn' = concluiu; 'waiting' = continua no navegador;
 * 'failed' = acabou sem sessão (com a mensagem); 'timeout' = passou do limite. O lastError só conta quando não há mais nada pendente
 * (um erro antigo, de outra tentativa, não interrompe a atual).
 */
export function oauthPollStep(rawStatus, { startedAt = 0, now = Date.now(), timeoutMs = OAUTH_TIMEOUT_MS } = {}) {
  const s = normalizeStatus(rawStatus);
  if (s.signedIn) return { kind: 'signedIn', user: s.user };
  if (s.pending) return now - startedAt > timeoutMs ? { kind: 'timeout', error: 'O login pelo navegador demorou demais. Tente de novo.' } : { kind: 'waiting' };
  return { kind: 'failed', error: s.lastError || 'O login pelo navegador não foi concluído. Tente de novo.' };
}

// ---------- máquina de estados do formulário ----------
// mode: 'signIn' | 'signUp' | 'reset'. phase: 'idle' | 'submitting' | 'confirm' (cadastro pede confirmação por e-mail) | 'resetSent' | 'oauthStarting' | 'oauth' (aguardando o navegador) | 'oauthFailed'.
export const initialForm = (mode = 'signIn') => ({ mode: FIELDS[mode] ? mode : 'signIn', phase: 'idle', error: '', fieldErrors: {}, provider: null, url: null, startedAt: 0, email: '' });

const BUSY = new Set(['submitting', 'oauthStarting', 'oauth']);
/** Algo em andamento: botões de envio desabilitados. */
export const isBusy = (st) => BUSY.has(st?.phase);

export function formReducer(st, a) {
  switch (a?.type) {
    case 'mode': // troca entre entrar, criar conta e redefinir senha: limpa erros e volta ao formulário
      if (isBusy(st)) return st;
      return { ...initialForm(a.mode), email: st.email };
    case 'invalid':
      return { ...st, phase: 'idle', error: '', fieldErrors: a.errors ?? {} };
    case 'edit': // ao corrigir um campo some o erro dele (o geral fica até a próxima tentativa)
      if (!st.fieldErrors?.[a.field]) return st;
      { const fe = { ...st.fieldErrors }; delete fe[a.field]; return { ...st, fieldErrors: fe }; }
    case 'submit':
      if (isBusy(st)) return st;
      return { ...st, phase: 'submitting', error: '', fieldErrors: {} };
    case 'signedIn':
      return { ...st, phase: 'idle', error: '' };
    case 'needsConfirmation':
      return { ...st, phase: 'confirm', error: '', email: a.email ?? st.email };
    case 'resetSent':
      return { ...st, phase: 'resetSent', error: '', email: a.email ?? st.email };
    case 'fail':
      return { ...st, phase: st.phase === 'oauth' || st.phase === 'oauthStarting' ? 'oauthFailed' : 'idle', error: a.error || 'Não foi possível concluir.' };
    case 'oauthStart':
      if (isBusy(st) || !OAUTH_PROVIDERS.includes(a.provider)) return st;
      return { ...st, phase: 'oauthStarting', provider: a.provider, url: null, error: '', fieldErrors: {}, startedAt: a.now ?? Date.now() };
    case 'oauthOpened':
      if (st.phase !== 'oauthStarting') return st;
      return { ...st, phase: 'oauth', url: a.url ?? null };
    case 'oauthCancel':
      return { ...st, phase: 'idle', provider: null, url: null, error: '' };
    case 'back': // "Voltar" das telas de confirmação/falha: o formulário do mesmo modo (o e-mail digitado fica)
      return { ...initialForm(st.mode === 'reset' ? 'signIn' : st.mode), email: st.email };
    default:
      return st;
  }
}

/** Textos de cada modo (título, botão principal e o que ele diz enquanto envia). */
export const MODE_TEXT = Object.freeze({
  signIn: { title: 'Entrar no FORGE', lead: 'Entre com o e-mail onde estão as suas assinaturas de IA. Outras contas você adiciona depois, nas Configurações.', submit: 'Entrar', busy: 'Entrando...' },
  signUp: { title: 'Criar conta no FORGE', lead: 'Use o e-mail das suas assinaturas de IA. Leva menos de um minuto.', submit: 'Criar conta', busy: 'Criando a conta...' },
  reset: { title: 'Redefinir a senha', lead: 'Enviaremos um link para o seu e-mail.', submit: 'Enviar link', busy: 'Enviando...' },
});

/** Confirmação NEUTRA do "Esqueci a senha": não revela se o e-mail tem conta. */
export const RESET_SENT_TEXT = 'Se houver uma conta com esse e-mail, você vai receber um link para criar uma nova senha. Confira também a caixa de spam.';

// ---------- contexto: o usuário logado e o "sair" (Configurações usa) ----------
export const AuthContext = createContext({ user: null, signOut: async () => {}, refresh: async () => {} });
/** { user, signOut, refresh } do portão do app. */
export const useAuth = () => useContext(AuthContext);
