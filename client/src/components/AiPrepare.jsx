import React, { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../api.js';
import { useAuth } from '../auth-view.js';
import { normalizeAccounts } from '../accounts-view.js';
import { useStore } from '../store.jsx';
import { providerStates, installLabel } from '../ai-prepare-view.js';
import { Birgona } from './Birgona.jsx';
import ProviderLogo from './ProviderLogo.jsx';
import AccountsPanel from './AccountsPanel.jsx';

const SCAN_MIN_MS = 2800, SCAN_STEPS = ['Procurando as IAs instaladas neste computador', 'Lendo as contas conectadas', 'Conferindo os planos das assinaturas'];
const POLL_MS = 5000;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * Preparação das IAs: aparece no primeiro login do FORGE e sempre que uma conta nova é conectada (`mode` 'first' | 'added').
 * Lê o que o servidor já sabe (GET /api/accounts?fresh=1: IAs instaladas, contas logadas, e-mail e plano quando a CLI informa) e mostra um resumo.
 * Não adivinha assinatura por e-mail: só o que cada CLI confirma depois do login dela. "Conectar outra conta" reaproveita o painel de contas.
 * `onDone` fecha a tela (o chamador grava que a preparação já rodou).
 */
export default function AiPrepare({ mode = 'first', onDone }) {
  const auth = useAuth(), store = useStore();
  const wsId = store?.state?.activeWorkspace?.id ?? null;
  const [recipes, setRecipes] = useState([]), [inst, setInst] = useState({ state: 'idle', provider: null, lines: [], error: null }), [note, setNote] = useState(''), [opening, setOpening] = useState(false);
  const [phase, setPhase] = useState('scan'), [step, setStep] = useState(0);
  const [data, setData] = useState({ accounts: [], providers: [], lastUsed: {} }), [err, setErr] = useState('');
  const [more, setMore] = useState(false);
  const alive = useRef(true), head = useRef(null);
  useEffect(() => () => { alive.current = false; }, []);

  const load = useCallback(async (fresh) => {
    try {
      const [d, r] = await Promise.all([api.get(`/api/accounts${fresh ? '?fresh=1' : ''}`).then(normalizeAccounts), api.get('/api/ai-setup').catch(() => null)]);
      if (alive.current) { setData(d); setErr(''); if (r) { setRecipes(Array.isArray(r.recipes) ? r.recipes : []); setInst((cur) => (cur.state === 'running' && r.install?.state === 'idle' ? cur : (r.install ?? cur))); } } // uma resposta velha ("idle") não apaga a instalação que acabou de começar
      return true;
    }
    catch (e) { if (alive.current) setErr(e?.message || 'Não foi possível consultar as suas IAs.'); return false; }
  }, []);

  const scan = useCallback(async () => {
    setPhase('scan'); setStep(0); setErr('');
    const tick = setInterval(() => setStep((s) => Math.min(SCAN_STEPS.length - 1, s + 1)), SCAN_MIN_MS / SCAN_STEPS.length);
    await Promise.all([load(true), wait(SCAN_MIN_MS)]); // o mínimo evita o piscar quando tudo já estava pronto
    clearInterval(tick);
    if (alive.current) setPhase('ready');
  }, [load]);
  useEffect(() => { scan(); }, [scan]);

  // pronto: atualiza em silêncio (um login feito no navegador ou na CLI aparece sozinho); pausa com a aba oculta
  useEffect(() => {
    if (phase !== 'ready') return undefined;
    const t = setInterval(() => { if (!document.hidden) load(true); }, POLL_MS);
    return () => clearInterval(t);
  }, [phase, load]);
  useEffect(() => { if (phase === 'ready') head.current?.focus(); }, [phase]);
  // IA com leitura de login (Claude, Codex) instalada e sem a conta "deste computador": vincula (a mesma ação de Configurações > Contas, uma vez por IA) para o login feito fora do FORGE aparecer como "Pronta"
  const linked = useRef(new Set());
  useEffect(() => {
    if (phase !== 'ready') return;
    const todo = recipes.filter((r) => r.hasStatus === true && !linked.current.has(r.id) && data.providers.some((p) => p.id === r.id && p.available === true) && !data.accounts.some((a) => a.provider === r.id));
    if (!todo.length) return;
    for (const r of todo) linked.current.add(r.id);
    (async () => { for (const r of todo) { try { await api.post('/api/accounts', { provider: r.id, home: 'machine' }); } catch { /* já vinculada ou indisponível: segue sem a conta */ } } if (alive.current) load(true); })();
  }, [phase, recipes, data, load]);
  // instalação em andamento: acompanha a cada 1,5 s; ao terminar, relê as contas (a IA nova aparece como instalada)
  const installing = inst.state === 'running';
  useEffect(() => {
    if (!installing) return undefined;
    const t = setInterval(async () => { try { const r = await api.get('/api/ai-setup'); if (!alive.current) return; setInst(r.install); if (r.install.state !== 'running') { setMore(false); load(true); } } catch { /* tenta no próximo ciclo */ } }, 1500);
    return () => clearInterval(t);
  }, [installing, load]);
  const install = async (provider) => {
    setNote('');
    try { await api.post('/api/ai-setup/install', { provider }); setInst({ state: 'running', provider, lines: [], error: null }); }
    catch (e) { setNote(e?.message || 'Não foi possível iniciar a instalação.'); }
  };
  const cancelInstall = async () => { try { await api.post('/api/ai-setup/install/cancel', {}); } catch { /* já terminou */ } try { setInst((await api.get('/api/ai-setup')).install); } catch { /* segue */ } };
  // login: Claude conduzido pelo FORGE (painel de contas); as demais fazem o login na tela da própria CLI, num terminal do FORGE
  const signIn = async (row) => {
    setNote('');
    if (row.login === 'command') { setMore(true); return; }
    if (!wsId) { setNote('Abra ou crie um workspace primeiro; o terminal do login abre dentro dele.'); return; }
    setOpening(true);
    try { await api.post('/api/terminals', { workspaceId: wsId, role: 'assistant', provider: row.id }); if (row.loginHint) store.notify?.(row.loginHint, 'info', 20000); /* esta tela fecha: a instrução do login segue no aviso */ onDone?.(); }
    catch (e) { setNote(e?.message || 'Não foi possível abrir o terminal.'); } finally { if (alive.current) setOpening(false); }
  };

  const rows = providerStates({ accounts: data.accounts, providers: data.providers, recipes, install: inst });
  const readyRows = rows.filter((r) => r.state === 'ready'), otherRows = rows.filter((r) => r.state !== 'ready');
  const ready = data.accounts.filter((a) => a.status?.loggedIn === true).length;
  const title = mode === 'added' ? 'Conta conectada' : auth?.user?.name ? `Tudo pronto, ${String(auth.user.name).split(' ')[0]}` : 'Preparando as suas IAs';

  const renderRow = (r) => {
    const label = installLabel(r), busyOther = installing && !r.installing;
    const [glyph, mark] = r.state === 'ready' ? ['✓', 'Pronta'] : r.installing ? ['↓', 'Instalando'] : r.state === 'installed' ? ['•', 'Instalada'] : ['○', 'Não instalada'];
    return (
      <li key={r.id} className={`ap-cell ${r.state === 'ready' ? 'ok' : r.state === 'installed' ? 'wait' : 'off'}`}>
            <div className="ap-cell-top"><ProviderLogo id={r.id} size={20} /><b className="ap-cell-name">{r.label}</b></div>
            <p className={`ap-cell-state${r.installing ? ' run' : ''}`}><i aria-hidden="true">{glyph}</i>{mark}</p>
            <p className="ap-cell-detail">{r.installing ? 'Pode levar alguns minutos.' : r.detail}</p>
            {r.state === 'installed' && r.loginHint && <p className="ap-cell-hint">{r.loginHint}</p>}
            {r.failed && <p className="ap-cell-fail" role="alert">{r.failed}</p>}
            {r.installing && inst.lines.length > 0 && <pre className="ap-log" aria-live="off">{inst.lines.slice(-3).join('\n')}</pre>}
            <div className="ap-cell-act">
              {r.state === 'ready' ? null
                : r.installing ? <button type="button" className="ap-btn" onClick={cancelInstall}>Cancelar</button>
                : label ? <button type="button" className="ap-btn" disabled={busyOther || opening} onClick={() => (r.state === 'installed' ? signIn(r) : install(r.id))}>{label}</button>
                : <span className="ap-manual">instalação manual</span>}
            </div>
          </li>
    );
  };

  return (
    <div className="ap" role="dialog" aria-modal="true" aria-labelledby="ap-title">
      <div className="ap-card">

        {phase === 'scan' ? (
          <>
            <div className="ap-head">
              <Birgona size={72} mood="working" lookAt="center" className="ap-figure" />
              <h1 id="ap-title" className="ap-title" ref={head} tabIndex={-1}>{mode === 'added' ? 'Preparando a nova conta' : 'Preparando as suas IAs'}</h1>
              <p className="ap-lead">O FORGE está deixando as IAs prontas para uso. Leva só um instante.</p>
            </div>
            <ul className="ap-steps" role="status" aria-live="polite">
              {SCAN_STEPS.map((s, i) => <li key={s} className={i < step ? 'done' : i === step ? 'now' : ''}><i aria-hidden="true">{i < step ? '✓' : i === step ? '›' : ''}</i>{s}</li>)}
            </ul>
          </>
        ) : (
          <>
            <div className="ap-head">
              <Birgona size={72} mood={err ? 'error' : installing ? 'working' : ready > 0 ? 'happy' : 'idle'} className="ap-figure" />
              <h1 id="ap-title" className="ap-title" ref={head} tabIndex={-1}>{title}</h1>
              <p className="ap-lead">{err ? err : ready > 0 ? `${ready} ${ready === 1 ? 'conta pronta' : 'contas prontas'} para uso. Outras assinaturas você adiciona depois, em Configurações > Contas.` : 'Nenhuma IA está conectada ainda. Instale ou conecte uma abaixo para começar.'}</p>
            </div>
            {rows.length === 0 && <ul className="ap-list"><li className="ap-cell off"><b className="ap-cell-name">Nenhuma IA encontrada</b><p className="ap-cell-detail">Use "Verificar de novo".</p></li></ul>}
            {readyRows.length > 0 && <ul className="ap-list" aria-label="IAs prontas">{readyRows.map(renderRow)}</ul>}
            {otherRows.length > 0 && (readyRows.length > 0
              ? <details className="ap-other"><summary>Outras IAs ({otherRows.length})</summary><ul className="ap-list">{otherRows.map(renderRow)}</ul></details>
              : <ul className="ap-list" aria-label="IAs disponíveis">{otherRows.map(renderRow)}</ul>)}
            {note && <p className="ap-note" role="alert">{note}</p>}
            <div className="ap-actions">
              <button type="button" className="ap-btn" onClick={() => setMore((m) => !m)} aria-expanded={more}>{more ? 'Ocultar contas' : ready > 0 ? 'Conectar outra conta' : 'Conectar uma conta'}</button>
              <button type="button" className="ap-btn" onClick={scan}>Verificar de novo</button>
              <span className="ap-grow" />
              <button type="button" className="ap-btn ap-main" onClick={onDone}>{mode === 'added' ? 'Concluir' : 'Entrar no FORGE'}</button>
            </div>
            {more && <div className="ap-more"><AccountsPanel /></div>}
          </>
        )}
      </div>
    </div>
  );
}
