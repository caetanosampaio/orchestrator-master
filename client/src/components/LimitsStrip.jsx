import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import ProviderLogo from './ProviderLogo.jsx';
import { WINDOWS, DASH, usageColor, usageBand, providerSummary, resetLabel, fmtReset, fmtResetLong, fmtResetAt, sourceNote, staleNote, clampPct, accountAtLimit } from '../limits-view.js';
import '../limits.css';

const W = 350, GAP = 6, EDGE = 8;

/** Duas barras finas empilhadas: em cima o limite diário (janela de 5 h), embaixo o semanal. A largura é o USO (cheia = limite esgotado) e a cor esquenta do verde ao vermelho perto do fim. */
function Bars({ source }) {
  return (
    <span className="lm-bars" aria-hidden="true">
      {WINDOWS.map((w) => {
        const pct = source[w.key]?.usedPct ?? null;
        return <i key={w.key} className={`lm-bar band-${usageBand(pct)}`}><u style={pct === null ? undefined : { width: `${Math.max(pct > 0 ? 6 : 0, pct)}%`, background: usageColor(pct) }} /></i>;
      })}
    </span>
  );
}

/** Uma janela no painel, numa linha só: rótulo, barra, % e quanto falta para o reset (a hora do relógio fica na dica). */
function WindowRow({ win, data, now }) {
  const pct = data?.usedPct ?? null;
  if (pct === null) return <div className="lm-win off"><span className="lm-w-n" title={win.hint}>{win.short}</span><i className="lm-track" /><b>{DASH}</b><em>sem leitura</em></div>;
  const long = fmtResetLong(data.resetsAt, now), clock = fmtResetAt(data.resetsAt, now), p = Math.round(pct);
  return (
    <div className={`lm-win band-${usageBand(pct)}`} title={`${win.label}: ${p}% usado. Reseta em ${long ?? 'instantes'}${clock ? ` (${clock})` : ''}.`}>
      <span className="lm-w-n">{win.short}</span>
      <i className="lm-track" role="progressbar" aria-label={`${win.label}: ${p}% usado`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={p}><u style={{ width: `${Math.max(pct > 0 ? 3 : 0, clampPct(pct))}%`, background: usageColor(pct) }} /></i>
      <b>{p}%</b>
      <em>{fmtReset(data.resetsAt, now) ?? 'agora'}</em>
    </div>
  );
}
/** Uma janela no painel: rótulo, % grande, barra e o reset (em tempo e em hora do relógio). */
function WindowBlock({ win, data, now }) {
  const pct = data?.usedPct ?? null;
  if (pct === null) return <div className="lm-win off"><div className="lm-win-h"><span className="lm-w-n">{win.label}</span><b>{DASH}</b></div><i className="lm-track" /><p className="dim small">sem leitura</p></div>;
  const long = fmtResetLong(data.resetsAt, now), clock = fmtResetAt(data.resetsAt, now);
  return (
    <div className={`lm-win band-${usageBand(pct)}`}>
      <div className="lm-win-h"><span className="lm-w-n" title={win.hint}>{win.label}</span><b>{Math.round(pct)}%</b></div>
      <i className="lm-track" role="progressbar" aria-label={`${win.label}: ${Math.round(pct)}% usado`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pct)}><u style={{ width: `${Math.max(pct > 0 ? 3 : 0, clampPct(pct))}%`, background: usageColor(pct) }} /></i>
      <p className="dim small">Reseta em {long ?? 'instantes'}{clock ? ` · ${clock}` : ''}</p>
    </div>
  );
}

/**
 * Painel de UM provedor: as contas conectadas dele, uma abaixo da outra, cada uma com o limite da janela de 5 h e o semanal (ou o motivo de não haver leitura).
 * Com `onlyId` mostra só aquela conta. Com `onSelect` (rodapé) e mais de uma conta, cada conta mostra se é a dos PRÓXIMOS terminais e deixa escolher outra.
 */
export function ProviderPanel({ sum, now, anchor, onClose, selectedId = null, onSelect = null, onlyId = null }) {
  const box = useRef(null), [pos, setPos] = useState(null);
  useLayoutEffect(() => {
    const place = () => {
      const r = anchor.current?.getBoundingClientRect(); if (!r) return;
      const w = Math.min(W, window.innerWidth - EDGE * 2), left = Math.max(EDGE, Math.min(r.left, window.innerWidth - w - EDGE));
      const up = r.top > window.innerHeight / 2; // âncora na barra de status (embaixo): o painel abre para cima
      setPos(up ? { left, width: w, bottom: window.innerHeight - r.top + GAP, maxHeight: Math.min(window.innerHeight * 0.7, r.top - GAP - EDGE) } : { left, width: w, top: r.bottom + GAP, maxHeight: Math.min(window.innerHeight * 0.7, window.innerHeight - r.bottom - GAP - EDGE) });
    };
    place(); window.addEventListener('resize', place); return () => window.removeEventListener('resize', place);
  }, [anchor]);
  useEffect(() => {
    box.current?.focus();
    const down = (e) => { if (!box.current?.contains(e.target) && !anchor.current?.contains(e.target)) onClose(); };
    const key = (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); onClose(); anchor.current?.focus(); } };
    document.addEventListener('pointerdown', down); document.addEventListener('keydown', key, true);
    return () => { document.removeEventListener('pointerdown', down); document.removeEventListener('keydown', key, true); };
  }, [anchor, onClose]);
  const many = sum.accounts.length > 1, shown = onlyId ? sum.accounts.filter((a) => a.id === onlyId) : sum.accounts; // onlyId: aberto pela conta no rodapé = só os limites dela
  return createPortal(
    <div id={`lm-pop-${sum.provider}`} ref={box} tabIndex={-1} className="lm-pop" role="dialog" aria-label={`Limites do ${sum.label}`} style={pos ?? { visibility: 'hidden' }}>
      <div className="lm-pop-h"><ProviderLogo id={sum.provider} size={14} /><b>{sum.label}</b>{many && !onlyId && <span>{sum.accounts.length} contas</span>}</div>
      <ul className="lm-list">
        {shown.map((a) => {
          const note = !a.session && !a.week ? sourceNote(a, sum.provider) : null, lim = accountAtLimit(a), sel = many && onSelect && a.id === selectedId;
          return (
            <li key={a.id} className={`lm-row${lim ? ' is-limit' : ''}`}>
              <div className="lm-row-h">
                <b title={a.label}>{a.label}</b>
                {lim && <span className="lm-lim">no limite</span>}
                {many && onSelect && (sel
                  ? <span className="lm-use on" title="Os próximos terminais abrem nesta conta">novos terminais</span>
                  : <button type="button" className="lm-use" onClick={() => onSelect(a.id)} title="Abrir os próximos terminais nesta conta">usar nos novos</button>)}
              </div>
              {a.plan && <p className="lm-meta">{a.plan}</p>}
              {note ? <p className="small dim lm-note">{note}</p> : WINDOWS.map((w) => <WindowRow key={w.key} win={w} data={a[w.key]} now={now} />)}
              {!note && staleNote(a, now) && <p className="small dim lm-note">{staleNote(a, now)}</p>}
            </li>
          );
        })}
      </ul>
    </div>, document.body);
}

/** O botão de um provedor: ícone, as 2 barras (diário em cima, semanal embaixo) e o tempo até o reset da janela mais crítica. Clicar abre os limites das contas daquele provedor. */
function ProviderLimits({ sum, now, onOpen }) {
  const [open, setOpen] = useState(false), btn = useRef(null);
  const crit = usageBand(sum.critical ? sum[sum.critical].usedPct : null);
  const title = `${sum.label}: ${WINDOWS.map((w) => `${w.short} ${sum[w.key] ? `${Math.round(sum[w.key].usedPct)}%` : DASH}`).join(' · ')}. Clique para ver os limites.`;
  return (
    <>
      <button type="button" ref={btn} className={`lm-btn band-${crit}`} aria-haspopup="dialog" aria-expanded={open} aria-controls={`lm-pop-${sum.provider}`} title={title}
        aria-label={`Limites do ${sum.label}: ${WINDOWS.map((w) => `${w.label} ${sum[w.key] ? `${Math.round(sum[w.key].usedPct)}% usado, reseta em ${fmtResetLong(sum[w.key].resetsAt, now) ?? 'instantes'}` : 'sem leitura'}`).join('; ')}`}
        onClick={() => { setOpen((o) => !o); onOpen?.(); }}>
        <ProviderLogo id={sum.provider} size={14} /><Bars source={sum} /><span className="lm-t">{resetLabel(sum, now)}</span>
      </button>
      {open && <ProviderPanel sum={sum} now={now} anchor={btn} onClose={() => setOpen(false)} />}
    </>
  );
}

/**
 * Limites das contas no canto superior direito do cockpit: UM botão por provedor (Claude Code, Codex), cada um com as SUAS 2 barras (limite diário em cima, semanal embaixo) e o tempo até o reset.
 * Sem contas conectadas o provedor não aparece; sem leitura as barras ficam vazias e o tempo é "—". `refresh` relê os limites ao abrir um painel.
 */
export function LimitsBars({ limits, now, refresh }) {
  const sums = (limits?.providers ?? []).map(providerSummary).filter((s) => s.accounts.length > 0);
  if (!sums.length) return <span className="lm-strip lm-empty"><span className="lm-t">{limits ? 'sem contas' : DASH}</span></span>;
  return (
    <span className="lm-strip" role="group" aria-label="Limites das contas">
      {sums.map((s, i) => (
        <React.Fragment key={s.provider}>
          {i > 0 && <i className="lm-sep" aria-hidden="true" />}
          <ProviderLimits sum={s} now={now} onOpen={refresh} />
        </React.Fragment>
      ))}
    </span>
  );
}

/** Um provedor no cartão de Limites do Início: logo, nome, as duas janelas (a conta mais usada) e o botão que abre o painel com todas as contas. */
function ProviderCardRow({ sum, now, onOpen }) {
  const [open, setOpen] = useState(false), btn = useRef(null), n = sum.accounts.length;
  return (
    <li className="lm-card-row">
      <div className="lm-card-h">
        <ProviderLogo id={sum.provider} size={16} /><b>{sum.label}</b>
        <button type="button" ref={btn} className="lm-card-more" aria-haspopup="dialog" aria-expanded={open} aria-controls={`lm-pop-${sum.provider}`}
          aria-label={`Ver os limites ${n > 1 ? `das ${n} contas` : 'da conta'} do ${sum.label}`} title="Ver os limites das contas" onClick={() => { setOpen((o) => !o); onOpen?.(); }}>
          {n > 1 ? `${n} contas` : 'detalhes'}<svg width="12" height="12" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M9 6l6 6-6 6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </button>
      </div>
      {WINDOWS.map((w) => <WindowRow key={w.key} win={w} data={sum[w.key]} now={now} />)}
      {open && <ProviderPanel sum={sum} now={now} anchor={btn} onClose={() => setOpen(false)} />}
    </li>
  );
}

/** Limites das contas como cartão (Início): um bloco por provedor com as janelas de 5 h e da semana. Sem contas conectadas, diz isso. */
export function LimitsCard({ limits, now, refresh }) {
  const sums = (limits?.providers ?? []).map(providerSummary).filter((s) => s.accounts.length > 0);
  if (!sums.length) return <p className="lm-card-empty">{limits ? 'Nenhuma conta conectada para mostrar limites.' : 'Lendo os limites das contas…'}</p>;
  return <ul className="lm-card" aria-label="Limites das contas">{sums.map((s) => <ProviderCardRow key={s.provider} sum={s} now={now} onOpen={refresh} />)}</ul>;
}
