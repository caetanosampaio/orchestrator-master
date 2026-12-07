import React, { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../api.js';
import { useAuth } from '../auth-view.js';
import { normalizeAccounts, groupByProvider, accountState } from '../accounts-view.js';
import SmithSprite from './SmithSprite.jsx';
import ProviderLogo from './ProviderLogo.jsx';
import AccountsPanel from './AccountsPanel.jsx';
import { Btn } from './ui.jsx';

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
  const auth = useAuth();
  const [phase, setPhase] = useState('scan'), [step, setStep] = useState(0);
  const [data, setData] = useState({ accounts: [], providers: [], lastUsed: {} }), [err, setErr] = useState('');
  const [more, setMore] = useState(false);
  const alive = useRef(true), head = useRef(null);
  useEffect(() => () => { alive.current = false; }, []);

  const load = useCallback(async (fresh) => {
    try { const d = normalizeAccounts(await api.get(`/api/accounts${fresh ? '?fresh=1' : ''}`)); if (alive.current) { setData(d); setErr(''); } return true; }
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

  const groups = groupByProvider(data.accounts, data.providers);
  const ready = data.accounts.filter((a) => a.status?.loggedIn === true).length;
  const title = mode === 'added' ? 'Conta conectada' : auth?.user?.name ? `Tudo pronto, ${String(auth.user.name).split(' ')[0]}` : 'Preparando as suas IAs';

  return (
    <div className="ap" role="dialog" aria-modal="true" aria-labelledby="ap-title">
      <div className="ap-embers" aria-hidden="true">{Array.from({ length: 14 }, (_, i) => <i key={i} style={{ left: `${(i * 53 + 7) % 100}%`, '--d': `${5 + (i * 7) % 6}s`, '--w': `${(i * 1.3) % 7}s`, '--x': `${((i * 29) % 60) - 30}px` }} />)}</div>
      <div className="ap-card">
        <div className="ap-stage" aria-hidden="true"><SmithSprite mood={phase === 'scan' ? 'working' : 'cheer'} scale={4} quiet /></div>
        {phase === 'scan' ? (
          <>
            <h1 id="ap-title" className="ap-title" ref={head} tabIndex={-1}>{mode === 'added' ? 'Preparando a nova conta…' : 'Preparando as suas IAs…'}</h1>
            <p className="ap-lead">O FORGE está deixando as IAs prontas para uso. Leva só um instante.</p>
            <ul className="ap-steps" role="status" aria-live="polite">
              {SCAN_STEPS.map((s, i) => <li key={s} className={i < step ? 'done' : i === step ? 'now' : ''}><i aria-hidden="true">{i < step ? '✓' : ''}</i>{s}</li>)}
            </ul>
            <div className="ap-bar" aria-hidden="true"><span /></div>
          </>
        ) : (
          <>
            <h1 id="ap-title" className="ap-title" ref={head} tabIndex={-1}>{title}</h1>
            <p className="ap-lead">{err ? err : ready > 0 ? `${ready} ${ready === 1 ? 'conta pronta' : 'contas prontas'} para uso. Você pode adicionar outras assinaturas depois, em Configurações > Contas.` : 'Nenhuma IA está conectada ainda. Conecte uma conta abaixo para começar a usar os agentes.'}</p>
            <ul className="ap-list">
              {groups.length === 0 && <li className="ap-row"><span className="ap-name"><b>Nenhuma IA instalada</b><span>Instale o Claude Code ou o Codex CLI e use "Verificar de novo".</span></span></li>}
              {groups.flatMap((g) => (g.accounts.length ? g.accounts : [null]).map((a, i) => {
                const st = a ? accountState(a) : { kind: 'off', text: 'Instalada, sem conta conectada', detail: '' };
                return (
                  <li key={a?.id ?? g.id} className={`ap-row ${st.kind}`}>
                    <ProviderLogo id={g.id} size={22} />
                    <span className="ap-name"><b>{g.label}{a && g.accounts.length > 1 ? ` · ${a.label}` : ''}</b><span>{st.kind === 'ok' ? (st.detail || 'Conectada') : st.text}</span></span>
                    <span className={`ap-badge ${st.kind}`}>{st.kind === 'ok' ? 'Pronta' : st.kind === 'wait' ? '…' : st.kind === 'bad' ? 'Erro' : 'Sem conta'}</span>
                  </li>
                );
              }))}
            </ul>
            <div className="ap-actions">
              <Btn onClick={() => setMore((m) => !m)} aria-expanded={more}>{more ? 'Ocultar contas' : ready > 0 ? 'Conectar outra conta' : 'Conectar uma conta'}</Btn>
              <Btn onClick={scan}>Verificar de novo</Btn>
              <span className="ap-grow" />
              <Btn kind="primary" onClick={onDone}>{mode === 'added' ? 'Concluir' : 'Entrar no FORGE'}</Btn>
            </div>
            {more && <div className="ap-more"><AccountsPanel noPrepare /></div>}
          </>
        )}
      </div>
    </div>
  );
}
