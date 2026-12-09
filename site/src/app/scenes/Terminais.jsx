import React from 'react';
import AppWindow from '../AppWindow.jsx';
import { Glyph, Logo, Chip, StatusBar } from '../parts.jsx';
import { fmt, fmtTok, spin } from '../clock.js';
import { WORKSPACES, paneAt } from '../../sections/demos/panes.js';
import { AIS } from '../../data.js';

export const DURATION = 60, END = 40;
const ROLE = { maestro: 'Maestro', builder: 'Construtor', reviewer: 'Revisor', scout: 'Batedor' };
const ids = ['m', 'a1', 'a2', 'r', 's', 'b3'];
const PANES = ids.map((id) => WORKSPACES[0].panes.find((p) => p.id === id));
const MODEL = { m: 'Opus 5.5 · Alto', a1: 'Sonnet · Médio', a2: 'automático · Médio', r: 'Pro', s: 'Haiku · Médio', b3: 'automático' };
const TONE = { cmd: '#f0eee8', tool: '#9fb6ff', out: '#c4c7ce', add: '#79d6a0', del: '#f28b8b', ok: '#79d6a0', dim: '#80848d', wait: '#f2b660', done: '#79d6a0' };
const name = (id) => AIS.find((a) => a.id === id)?.name ?? id;
const view = (p, step) => {
  const v = paneAt(p, step, false);
  return { ...v, secs: v.lines.length * 4 + p.offset };
};

function Pane({ p, step, t, lines }) {
  const v = view(p, step), g = v.state === 'ok' ? 'ok' : v.state === 'idle' ? 'idle' : v.state;
  const body = v.lines.slice(-lines);
  return (
    <div className="flex min-h-0 min-w-0 flex-col border-b border-r" style={{ borderColor: 'var(--line)' }}>
      <div className="flex items-center gap-1.5 px-2 py-1.5" style={{ background: 'var(--card)', borderBottom: '1px solid var(--line)' }}>
        <Glyph state={g} size={11} /><Logo id={p.ai} size={13} />
        <span className="truncate font-semibold">{p.name}</span>
        {p.role && <Chip>{ROLE[p.role]}</Chip>}
        <span className="grow" />
        <span className="mono" style={{ color: 'var(--dim)' }}>{fmt(v.secs)}</span>
      </div>
      <div className="flex items-center gap-1.5 whitespace-nowrap px-2 py-1" style={{ color: 'var(--dim)', borderBottom: '1px solid var(--line)', fontSize: 10.5 }}>
        <span className="truncate">{name(p.ai)} · {MODEL[p.id]}</span>
        <span className="grow" />{p.branch && <span className="mono truncate" style={{ maxWidth: 70 }}>⎇ {p.branch.replace('forge/', '')}</span>}
        <span className="mono">{fmtTok(v.tokens)} tok</span>
      </div>
      <div className="relative min-h-0 flex-1 overflow-hidden px-2 py-1.5 mono" style={{ lineHeight: 1.55 }}>
        {body.map(([k, text], i) => <div key={`${step}-${i}`} className="truncate" style={{ color: TONE[k] }}>{text}</div>)}
        {v.state === 'work' && <div style={{ color: 'var(--work)' }}>{spin(t)} Pensando…</div>}
        {v.state === 'wait' && (
          <div className="fw-in absolute inset-x-1.5 bottom-1.5 flex items-center gap-2 rounded-lg px-2 py-1.5" style={{ background: '#2a2014', border: '1px solid #f08c3a66', fontFamily: 'var(--font-sans)' }}>
            <span style={{ color: 'var(--wait)' }}>Permitir este comando?</span>
            <span className="grow" /><span className="fw-btn pri">Permitir</span>
          </div>
        )}
      </div>
    </div>
  );
}

/** Cena 1: grade de terminais, painel Equipe e barra de status. Roteiro: o passo avança a cada 0,9 s; os "Permitir?" aparecem e somem. */
export default function Terminais({ t, compact }) {
  const step = Math.floor(t / 0.9) + 6, list = compact ? PANES.slice(0, 2) : PANES;
  const vs = PANES.map((p) => view(p, step)), tok = vs.reduce((a, v) => a + v.tokens, 0), run = vs.filter((v) => v.state === 'work').length;
  const waiting = vs.filter((v) => v.state === 'wait').length, done = vs.filter((v) => v.state === 'ok').length;
  const sessions = [['claude', 'Cupom no checkout', run ? 'work' : 'ok', 'agora']];
  const right = (
    <div className="px-2.5 py-2">
      <div className="mb-1.5 flex items-center gap-2" style={{ color: 'var(--dim)' }}>EQUIPE <b style={{ color: 'var(--tx)' }}>{PANES.length}</b><span className="grow" />{waiting > 0 && <Chip tone="wait">{waiting} aguardando</Chip>}</div>
      {PANES.map((p, i) => {
        const v = vs[i], label = v.state === 'work' ? 'executando' : v.state === 'wait' ? 'aguardando você' : 'concluído';
        return (
          <div key={p.id} className="mb-2">
            <div className="flex items-center gap-1.5"><Glyph state={v.state === 'ok' ? 'ok' : v.state} size={11} /><Logo id={p.ai} size={12} /><span className="truncate font-medium">{p.name}</span><span className="grow" /><span className="mono" style={{ color: 'var(--dim)' }}>{fmt(v.secs)}</span></div>
            <div className="truncate pl-[18px]" style={{ color: v.state === 'wait' ? 'var(--wait)' : v.state === 'ok' ? 'var(--ok)' : 'var(--dim)', fontSize: 10.5 }}>{label}{v.state === 'ok' ? ' · report_done recebido' : ''}</div>
          </div>
        );
      })}
    </div>
  );
  return (
    <AppWindow compact={compact} active="terminais" badge={run} sessions={sessions}
      tabs={[['claude', 'Cupom no checkout', true], [null, '+', false]]}
      top={<><b>loja-api</b><span>~/dev/loja-api</span><span className="grow" /><span>Worktree</span><Chip tone="ok">ligado</Chip><span className="mono">{fmtTok(tok)} tok</span><span>Maestro</span><Chip>aprovando</Chip></>}
      right={right} rightTitle="Equipe"
      status={<StatusBar compact={compact} running={run} used={PANES.length} limits={[['claude', 'janela de 5 h', 4 + (t / 12 | 0), 57, `${4 + (t / 12 | 0)}% 4h 30m · 57% 4d 15h`], ['codex', '', 12, 31, '12% 3h 10m · 31% 5d']].slice(0, compact ? 1 : 2)} />}>
      <div className="grid h-full" style={{ gridTemplateColumns: compact ? '1fr' : 'repeat(2, minmax(0,1fr))', gridTemplateRows: `repeat(${compact ? 2 : 3}, minmax(0,1fr))` }}>
        {list.map((p) => <Pane key={p.id} p={p} step={step} t={t} lines={compact ? 6 : 5} />)}
      </div>
    </AppWindow>
  );
}
