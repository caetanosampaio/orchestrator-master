import React, { useCallback, useEffect, useId, useReducer, useRef, useState } from 'react';
import { auth } from '../api.js';
import { mountEmbers } from '../login-embers.js';
import { Birgona } from '../components/Birgona.jsx';
import Boneco, { CastRow } from '../components/Boneco.jsx';
import { CAST } from '../cast.mjs';
import { desktopInfo } from '../components/DesktopTitleBar.jsx';
import {
  FIELDS, LEGAL_LINKS, MODE_TEXT, OAUTH_LABEL, OAUTH_POLL_MS, RESET_SENT_TEXT,
  authErrorMessage, formReducer, initialForm, isBusy, oauthPollStep, passwordRules, safeExternalUrl, validateForm,
} from '../auth-view.js';

// Ícones monocromáticos (cor do texto): o login segue a paleta do tema, sem cores de marca de terceiros.
const GoogleIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path fill="currentColor" d="M21.8 12.23c0-.68-.06-1.34-.17-1.97H12v3.73h5.5a4.7 4.7 0 0 1-2.04 3.08v2.56h3.3c1.93-1.78 3.04-4.4 3.04-7.4zM12 22c2.76 0 5.07-.92 6.76-2.48l-3.3-2.56c-.92.62-2.09.98-3.46.98-2.66 0-4.92-1.8-5.72-4.21H2.87v2.64A10 10 0 0 0 12 22zm-5.72-8.27a6 6 0 0 1 0-3.46V7.63H2.87a10 10 0 0 0 0 8.74l3.41-2.64zM12 5.96c1.5 0 2.85.52 3.91 1.53l2.93-2.93A9.96 9.96 0 0 0 12 2a10 10 0 0 0-9.13 5.63l3.41 2.64C7.08 7.76 9.34 5.96 12 5.96z" /></svg>
);
const GitHubIcon = () => (
  <svg width="18" height="18" viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path fill="currentColor" d="M8 0a8 8 0 0 0-2.5 15.6c.4.07.55-.17.55-.38v-1.5c-2.23.48-2.7-1.07-2.7-1.07-.36-.92-.89-1.17-.89-1.17-.73-.5.06-.49.06-.49.8.06 1.23.83 1.23.83.72 1.23 1.87.87 2.33.67.07-.52.28-.88.5-1.08-1.77-.2-3.64-.89-3.64-3.96 0-.87.31-1.59.83-2.15-.09-.2-.36-1.02.08-2.12 0 0 .67-.22 2.2.82a7.6 7.6 0 0 1 4 0c1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.52.56.82 1.28.82 2.15 0 3.08-1.87 3.76-3.65 3.96.29.25.54.74.54 1.5v2.22c0 .21.15.46.55.38A8 8 0 0 0 8 0Z" /></svg>
);
const EyeIcon = ({ off }) => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
    <path d="M2.5 12s3.5-6.5 9.5-6.5 9.5 6.5 9.5 6.5-3.5 6.5-9.5 6.5S2.5 12 2.5 12z" /><circle cx="12" cy="12" r="2.8" />
    {off && <path d="M4 20L20 4" />}
  </svg>
);
const AlertIcon = () => <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="9" /><path d="M12 7.5v5M12 16h.01" /></svg>;
const MailIcon = () => <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false"><path d="M3.5 6h17v12h-17z" /><path d="M4 6.5l8 6 8-6" /></svg>;

/** Erro geral do formulário: anunciado na hora (role="alert"). */
const ErrorBox = ({ children }) => (children ? <div className="lg-alert" role="alert"><AlertIcon /><span>{children}</span></div> : null);

/** Rodapé legal: só vira link quando o endereço existir (LEGAL_LINKS). */
function Legal() {
  const L = ({ href, children }) => (href ? <a href={href} target="_blank" rel="noopener noreferrer">{children}</a> : <span>{children}</span>);
  return <p className="lg-legal">Ao continuar, você concorda com os <L href={LEGAL_LINKS.terms}>Termos de uso</L> e a <L href={LEGAL_LINKS.privacy}>Política de privacidade</L> do FORGE.</p>;
}

/** Fundo: brasas subindo devagar (login-embers.js); cores dos tokens, quadro fixo nas animações reduzidas, laço parado com a aba oculta. */
function Embers() {
  const ref = useRef(null);
  useEffect(() => mountEmbers(ref.current), []);
  return <canvas ref={ref} className="lg-embers" aria-hidden="true" />;
}

/** Humor da Birgona pelo estado da tela (só visual). */
const moodOf = (st, unavailable, retrying) => {
  if (unavailable) return retrying ? 'thinking' : 'sleepy';
  if (st.phase === 'submitting' || st.phase === 'oauthStarting') return 'working';
  if (st.phase === 'oauth') return 'thinking';
  if (st.phase === 'oauthFailed' || st.error) return 'error';
  if (st.phase === 'confirm' || st.phase === 'resetSent' || st.phase === 'signedIn') return 'happy';
  return 'idle';
};

/** Humor da tela -> estado dos bonequinhos das IAs (pensando = a turma pulando em onda enquanto espera). */
const CAST_STATE = { idle: 'idle', working: 'working', thinking: 'boot', error: 'failed', happy: 'done', sleepy: 'exited' };
const LEFT = CAST.slice(0, 5).map((c) => c.ai), RIGHT = CAST.slice(5).map((c) => c.ai);

/** Painel de mensagem (confirmação, aguardando o navegador, falha): o título recebe o foco para o leitor de tela anunciar a mudança. */
function Panel({ icon, title, children, actions, busy }) {
  const h = useRef(null);
  useEffect(() => { h.current?.focus(); }, [title]);
  return (
    <div className="lg-panel">
      {icon && <span className={`lg-panel-ico${busy ? ' busy' : ''}`} aria-hidden="true">{icon}</span>}
      <h1 ref={h} tabIndex={-1} className="lg-title">{title}</h1>
      {children}
      {actions && <div className="lg-actions">{actions}</div>}
    </div>
  );
}

/**
 * Tela "Entrar / Criar conta" do FORGE, em tela cheia (o app só monta depois do login).
 * `unavailable` = { detail } quando o login não está disponível (não configurado ou servidor fora): só o aviso e "Tentar de novo" (`onRetry`, `retrying`).
 * `onSignedIn(user)` avisa o portão do app, que relê /api/auth/status e devolve o status normalizado.
 */
export default function Login({ unavailable = null, onRetry, retrying = false, onSignedIn }) {
  const [st, dispatch] = useReducer(formReducer, undefined, () => initialForm('signIn'));
  const [values, setValues] = useState({ name: '', email: '', password: '' });
  const [showPw, setShowPw] = useState(false);
  const uid = useId();
  const refs = { name: useRef(null), email: useRef(null), password: useRef(null) };
  const mounted = useRef(true), attempt = useRef(0), stRef = useRef(st);
  stRef.current = st;
  useEffect(() => () => { mounted.current = false; }, []);
  const mac = desktopInfo()?.platform === 'darwin'; // janela sem barra nativa no macOS: uma faixa de arrastar no topo

  const focusField = useCallback((f) => { setTimeout(() => refs[f]?.current?.focus(), 0); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // foco inicial no primeiro campo do modo (e de novo ao trocar de modo ou voltar ao formulário)
  const formShown = !unavailable && (st.phase === 'idle' || st.phase === 'submitting'); // enviar não conta como troca: o foco fica onde estava
  useEffect(() => { if (formShown) focusField(FIELDS[st.mode][0]); }, [formShown, st.mode, focusField]);

  const set = (field) => (e) => { const v = e.target.value; setValues((o) => ({ ...o, [field]: v })); dispatch({ type: 'edit', field }); };
  const setMode = (mode) => { if (isBusy(st)) return; setShowPw(false); setValues((o) => ({ ...o, password: '' })); dispatch({ type: 'mode', mode }); };

  /** Sessão aberta: o portão confirma com o servidor; se ele não confirmar, o erro aparece aqui. */
  const finish = async (user) => {
    if (!onSignedIn) { dispatch({ type: 'signedIn' }); return; }
    const s = await onSignedIn(user);
    if (!mounted.current) return; // entrou: o portão já trocou esta tela pelo app
    if (!s) dispatch({ type: 'fail', error: 'Não foi possível confirmar a sessão com o FORGE. Tente de novo.' });
    else if (!s.signedIn) dispatch({ type: 'fail', error: 'O servidor não confirmou a sessão. Tente de novo.' });
    else dispatch({ type: 'signedIn' });
  };

  const onSubmit = async (e) => {
    e.preventDefault();
    if (isBusy(stRef.current)) return;
    const v = validateForm(st.mode, values);
    if (!v.ok) { dispatch({ type: 'invalid', errors: v.errors }); focusField(v.first); return; }
    const mode = st.mode;
    dispatch({ type: 'submit' });
    try {
      if (mode === 'signIn') { const r = await auth.signIn(v.payload); await finish(r?.user ?? null); }
      else if (mode === 'signUp') {
        const r = await auth.signUp(v.payload);
        if (!mounted.current) return;
        if (r?.needsConfirmation) { setValues((o) => ({ ...o, password: '' })); dispatch({ type: 'needsConfirmation', email: v.payload.email }); }
        else await finish(r?.user ?? null);
      } else { await auth.reset(v.payload.email); if (mounted.current) dispatch({ type: 'resetSent', email: v.payload.email }); }
    } catch (err) {
      if (mounted.current) dispatch({ type: 'fail', error: authErrorMessage(err) });
    }
  };

  const startOAuth = async (provider) => {
    if (isBusy(stRef.current)) return;
    const n = ++attempt.current;
    dispatch({ type: 'oauthStart', provider, now: Date.now() });
    const release = () => auth.oauthCancel().catch(() => {}); // o servidor só aceita UM login por vez: solta o que tenha ficado reservado
    try {
      await release(); // recarregar a tela (Ctrl+R) ou "Tentar de novo" não pode esbarrar num login antigo por até 5 min
      if (!mounted.current || n !== attempt.current) return;
      const r = await auth.oauthStart(provider);
      if (!mounted.current || n !== attempt.current) return; // cancelado enquanto pedia o endereço: não abre o navegador
      const url = safeExternalUrl(r?.url);
      if (!url) throw Object.assign(new Error('O servidor não devolveu um endereço de login válido.'), { status: 502 });
      window.open(url, '_blank', 'noopener'); // o app desktop manda http(s) para o navegador do sistema
      dispatch({ type: 'oauthOpened', url });
    } catch (err) {
      release(); // a URL falhou depois de o servidor reservar o login: não deixa preso
      if (mounted.current && n === attempt.current) dispatch({ type: 'fail', error: authErrorMessage(err) });
    }
  };
  const cancelOAuth = () => { attempt.current++; dispatch({ type: 'oauthCancel' }); auth.oauthCancel().catch(() => {}); }; // cancelar é local na hora; o servidor só limpa o pendente

  // aguardando o navegador: consulta o status a cada ~1,5 s até concluir, falhar ou passar do limite
  useEffect(() => {
    if (st.phase !== 'oauth') return undefined;
    let alive = true, timer = 0, misses = 0;
    const n = attempt.current;
    const tick = async () => {
      let status = null;
      try { status = await auth.status(); misses = 0; } catch (err) {
        if (++misses >= 5) { if (alive && n === attempt.current) dispatch({ type: 'fail', error: authErrorMessage(err) }); return; } // 5 falhas seguidas (~7 s): servidor fora
      }
      if (!alive || n !== attempt.current) return;
      if (status) {
        const step = oauthPollStep(status, { startedAt: st.startedAt, now: Date.now() });
        if (step.kind === 'signedIn') { await finish(step.user); return; }
        if (step.kind !== 'waiting') { dispatch({ type: 'fail', error: step.error }); return; }
      }
      timer = setTimeout(tick, OAUTH_POLL_MS);
    };
    timer = setTimeout(tick, OAUTH_POLL_MS);
    return () => { alive = false; clearTimeout(timer); };
  }, [st.phase, st.startedAt]); // eslint-disable-line react-hooks/exhaustive-deps

  const t = MODE_TEXT[st.mode];
  const busy = isBusy(st);
  const fe = st.fieldErrors ?? {};
  const id = (f) => `${uid}-${f}`;
  const describe = (...ids) => ids.filter(Boolean).join(' ') || undefined;
  const provider = OAUTH_LABEL[st.provider] ?? 'o provedor';
  // o que o leitor de tela ouve quando o estado muda (o erro tem a própria região role="alert")
  const mood = moodOf(st, unavailable, retrying);
  const live = retrying ? 'Tentando de novo...' : st.phase === 'submitting' ? t.busy : st.phase === 'oauthStarting' ? 'Abrindo o navegador...' : st.phase === 'oauth' ? 'Aguardando o navegador...' : '';

  let body;
  if (unavailable) {
    body = (
      <>
        <h1 className="lg-title">Entrar no FORGE</h1>
        <div className="lg-alert" role="alert"><AlertIcon /><span><b>Login indisponível neste momento.</b> {unavailable.detail}</span></div>
        <p className="lg-lead">O FORGE só abre depois do login. Assim que o serviço voltar, entre normalmente.</p>
        <button type="button" className="lg-btn primary" onClick={() => { if (!retrying) onRetry?.(); }} aria-disabled={retrying}>{retrying ? 'Tentando...' : 'Tentar de novo'}</button>
      </>
    );
  } else if (st.phase === 'confirm') {
    body = (
      <Panel icon={<MailIcon />} title="Confirme seu e-mail" actions={<button type="button" className="lg-btn primary" onClick={() => setMode('signIn')}>Voltar para entrar</button>}>
        <p className="lg-lead">Se <b className="lg-em">{st.email}</b> ainda não tem conta, enviamos um link de confirmação para esse e-mail: abra o link para ativar a conta e depois entre aqui. Se você já tem conta, é só entrar ou recuperar a senha.</p>
        <p className="lg-note">Não chegou? Confira a caixa de spam.</p>
      </Panel>
    );
  } else if (st.phase === 'resetSent') {
    body = (
      <Panel icon={<MailIcon />} title="Confira seu e-mail" actions={<button type="button" className="lg-btn primary" onClick={() => setMode('signIn')}>Voltar para entrar</button>}>
        <p className="lg-lead">{RESET_SENT_TEXT}</p>
      </Panel>
    );
  } else if (st.phase === 'oauthStarting' || st.phase === 'oauth') {
    body = (
      <Panel busy icon={<CastRow state="boot" size={48} ids={['claude', 'codex', 'gemini', 'cursor', 'antigravity']} step={0.14} />} title={st.phase === 'oauth' ? 'Aguardando o navegador...' : 'Abrindo o navegador...'}
        actions={<button type="button" className="lg-btn" onClick={cancelOAuth}>Cancelar</button>}>
        <p className="lg-lead">Conclua o login com {provider} na página que abriu no seu navegador. Esta tela continua sozinha quando você terminar.</p>
        {st.url && <p className="lg-note">A página não abriu? <a href={st.url} target="_blank" rel="noopener noreferrer">Abrir de novo</a></p>}
      </Panel>
    );
  } else if (st.phase === 'oauthFailed') {
    body = (
      <Panel icon={<CastRow state="failed" size={48} ids={['claude', 'codex', 'gemini', 'cursor', 'antigravity']} step={0.05} />} title={`Não foi possível entrar com ${provider}`}
        actions={<><button type="button" className="lg-btn primary" onClick={() => startOAuth(st.provider)}>Tentar de novo</button><button type="button" className="lg-btn" onClick={() => dispatch({ type: 'back' })}>Voltar</button></>}>
        <ErrorBox>{st.error}</ErrorBox>
      </Panel>
    );
  } else {
    const signUp = st.mode === 'signUp', reset = st.mode === 'reset';
    const rules = signUp ? passwordRules(values.password) : null;
    body = (
      <>
        <h1 className="lg-title">{t.title}</h1>
        <p className="lg-lead">{t.lead}</p>
        <ErrorBox>{st.error}</ErrorBox>
        <form className="lg-form" onSubmit={onSubmit} noValidate aria-busy={busy}>
          {signUp && (
            <div className="lg-field">
              <label htmlFor={id('name')}>Nome</label>
              <input ref={refs.name} id={id('name')} className="lg-input" type="text" name="name" autoComplete="name" value={values.name} onChange={set('name')}
                aria-invalid={!!fe.name} aria-describedby={describe(fe.name && id('name-err'))} />
              {fe.name && <p className="lg-ferr" id={id('name-err')}>{fe.name}</p>}
            </div>
          )}
          <div className="lg-field">
            <label htmlFor={id('email')}>E-mail</label>
            <input ref={refs.email} id={id('email')} className="lg-input" type="email" name="email" autoComplete="email" inputMode="email" autoCapitalize="none" spellCheck={false}
              placeholder="nome@exemplo.com" value={values.email} onChange={set('email')} aria-invalid={!!fe.email} aria-describedby={describe(fe.email && id('email-err'))} />
            {fe.email && <p className="lg-ferr" id={id('email-err')}>{fe.email}</p>}
          </div>
          {!reset && (
            <div className="lg-field">
              <label htmlFor={id('password')}>Senha</label>
              <div className="lg-pw">
                <input ref={refs.password} id={id('password')} className="lg-input" type={showPw ? 'text' : 'password'} name="password" autoComplete={signUp ? 'new-password' : 'current-password'}
                  autoCapitalize="none" spellCheck={false} value={values.password} onChange={set('password')} aria-invalid={!!fe.password}
                  aria-describedby={describe(signUp && id('pw-rules'), fe.password && id('password-err'))} />
                <button type="button" className="lg-eye" onClick={() => setShowPw((s) => !s)} aria-pressed={showPw} aria-controls={id('password')}
                  aria-label={showPw ? 'Ocultar senha' : 'Mostrar senha'} title={showPw ? 'Ocultar senha' : 'Mostrar senha'}><EyeIcon off={showPw} /></button>
              </div>
              {fe.password && <p className="lg-ferr" id={id('password-err')}>{fe.password}</p>}
              {rules && (
                <ul className="lg-rules" id={id('pw-rules')}>
                  {rules.map((r) => <li key={r.id} className={r.ok ? 'ok' : ''}><span aria-hidden="true">{r.ok ? '✓' : '•'}</span>{r.label}<span className="lg-sr">{r.ok ? ' (atendida)' : ' (pendente)'}</span></li>)}
                </ul>
              )}
              {st.mode === 'signIn' && <button type="button" className="lg-link lg-forgot" onClick={() => setMode('reset')}>Esqueci a senha</button>}
            </div>
          )}
          {/* aria-disabled (e não disabled): o botão não perde o foco durante o envio; onSubmit ignora cliques enquanto há algo em andamento */}
          <button type="submit" className="lg-btn primary" aria-disabled={busy}>{st.phase === 'submitting' ? t.busy : t.submit}</button>
        </form>
        {!reset && (
          <>
            <div className="lg-or" role="separator"><span>ou</span></div>
            <div className="lg-oauth">
              <button type="button" className="lg-btn" onClick={() => startOAuth('google')} disabled={busy} aria-label="Continuar com Google"><GoogleIcon /><span>Google</span></button>
              <button type="button" className="lg-btn" onClick={() => startOAuth('github')} disabled={busy} aria-label="Continuar com GitHub"><GitHubIcon /><span>GitHub</span></button>
            </div>
          </>
        )}
        <p className="lg-switch">
          {st.mode === 'signIn' && <>Não tem conta? <button type="button" className="lg-link" onClick={() => setMode('signUp')} disabled={busy}>Criar conta</button></>}
          {st.mode === 'signUp' && <>Já tem conta? <button type="button" className="lg-link" onClick={() => setMode('signIn')} disabled={busy}>Entrar</button></>}
          {reset && <button type="button" className="lg-link" onClick={() => setMode('signIn')} disabled={busy}>Voltar para entrar</button>}
        </p>
      </>
    );
  }

  return (
    <div className="lg">
      <Embers />
      <div className="lg-veil" aria-hidden="true" />
      {mac && <div className="lg-drag" aria-hidden="true" />}
      <div className="lg-shell">
        <aside className="lg-hero" aria-label="Sobre o FORGE">
          {/* a turma das IAs em volta da Birgona: reage ao que acontece na tela (digitando, entrando, erro, sucesso) */}
          <div className="lg-hero-cast" aria-hidden="true">
            {LEFT.map((ai, i) => <Boneco key={ai} id={ai} state={CAST_STATE[mood] ?? 'idle'} size={46} delay={i * 0.09} />)}
            <Birgona size={128} mood={mood} className="lg-hero-mark" />
            {RIGHT.map((ai, i) => <Boneco key={ai} id={ai} state={CAST_STATE[mood] ?? 'idle'} size={46} delay={(i + 5) * 0.09} />)}
          </div>
          <p className="lg-hero-word">FORGE</p>
          <div className="lg-hero-copy">
            <p className="lg-hero-title">Uma forja para o seu time de IAs.</p>
          </div>
        </aside>
        <div className="lg-wrap">
          <main className="lg-card">
            <div className="lg-brand"><Birgona size={32} mood={mood} /><span className="lg-word">FORGE</span></div>
            {/* tela estreita (sem a coluna da esquerda): a turma fica no topo do cartão */}
            <CastRow state={CAST_STATE[mood] ?? 'idle'} size={34} step={0.07} className="lg-card-cast" />
            {body}
            <p className="lg-sr" role="status" aria-live="polite">{live}</p>
            {!unavailable && <Legal />}
          </main>
        </div>
      </div>
    </div>
  );
}
