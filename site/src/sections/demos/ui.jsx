import React from 'react';
import { AiLogo } from '../../components/ui/Icon.jsx';

/** Peças das demonstrações grandes (Cockpit, Tarefas, Harness, Agentes e Missões): a moldura da janela do app, o seletor em pílulas, a barra de uso e a chave liga/desliga. */

export const AI_NAME = { claude: 'Claude Code', codex: 'Codex CLI', gemini: 'Gemini CLI', cursor: 'Cursor CLI', copilot: 'Copilot CLI', grok: 'Grok', opencode: 'OpenCode', kimi: 'Kimi' };
export const ROLE = { maestro: 'Maestro', builder: 'Construtor', reviewer: 'Revisor', scout: 'Batedor', planner: 'Planejador' };
/** A cor de cada papel no app (server/terminals.js > ROLES). */
export const ROLE_COLOR = { maestro: '#ec4899', builder: '#a3e635', reviewer: '#8b5cf6', scout: '#4f7fff', planner: '#f59e0b' };
export const EFFORT = { low: ['Baixo', 1], medium: ['Médio', 2], high: ['Alto', 3], xhigh: ['Muito alto', 4], max: ['Máximo', 5] };

/** A janela do app em moldura de madeira. `title` à esquerda, `right` à direita. */
export function Frame({ title, right, children, className = '', bodyClass = '', label }) {
  return (
    <div className={`pix wood dark-scope bg-ink-900 ${className}`} role={label ? 'group' : undefined} aria-label={label}>
      <div className="flex min-h-11 flex-wrap items-center gap-x-3 gap-y-1 border-b-2 border-black/40 bg-ink-950 px-3.5 py-1.5">
        <span aria-hidden="true" className="flex gap-1.5"><i className="size-2.5 bg-[#ef5f5f]" /><i className="size-2.5 bg-[#ffc95c]" /><i className="size-2.5 bg-[#4fbf7f]" /></span>
        <span className="flex min-w-0 items-center gap-2 font-pixel text-[22px] leading-none text-fg">{title}</span>
        {right && <span className="ml-auto flex min-w-0 flex-wrap items-center gap-3 text-[12.5px] text-fg-3">{right}</span>}
      </div>
      <div className={bodyClass}>{children}</div>
    </div>
  );
}

/** Escolha única em pílulas (botões com aria-pressed). `options` = [{ id, label, ai? }]. */
export function Pills({ label, value, options, onChange, className = '' }) {
  return (
    <div role="group" aria-label={label} className={`flex flex-wrap gap-1.5 ${className}`}>
      {options.map((o) => {
        const on = o.id === value;
        return <button key={String(o.id)} type="button" aria-pressed={on} onClick={() => onChange(o.id)} className={`inline-flex h-8 items-center gap-1.5 border-2 px-2.5 text-[13px] outline-offset-[-2px] ${on ? 'border-[#ffc95c] bg-[#4a3286] text-fg' : 'border-[#3a2d70] bg-ink-850 text-fg-3 hover:border-[#6f55bd] hover:text-fg'}`}>{o.ai && <AiLogo id={o.ai} className="size-3.5" />}{o.label}</button>;
      })}
    </div>
  );
}

/** As cinco barrinhas de "quanto pensa". */
export const Bars = ({ effort, color = '#ffc95c' }) => <span aria-hidden="true" className="inline-flex items-end gap-[2px]">{[1, 2, 3, 4, 5].map((i) => <i key={i} className="w-[4px]" style={{ height: 4 + i * 2, background: i <= (EFFORT[effort]?.[1] ?? 0) ? color : '#3a2d70' }} />)}</span>;

/** Barra de uso em blocos; esquenta de verde a vermelho perto do fim. */
export function Meter({ pct, className = '', blocks = 14 }) {
  const on = Math.round((pct / 100) * blocks), c = pct >= 90 ? '#ef5f5f' : pct >= 70 ? '#e3b341' : '#4fbf7f';
  return <span aria-hidden="true" className={`inline-flex gap-[2px] ${className}`}>{Array.from({ length: blocks }, (_, i) => <i key={i} className="h-2.5 w-[5px]" style={{ background: i < on ? c : '#2c2258' }} />)}</span>;
}

/** Chave liga/desliga. */
export function Switch({ on, onChange, label, children }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)} className="inline-flex items-center gap-2 text-[13px] text-fg-2 hover:text-fg">
      <span aria-hidden="true" className={`relative h-5 w-9 border-2 ${on ? 'border-[#ffc95c] bg-[#8a5a2a]' : 'border-[#4c3c8a] bg-ink-950'}`}><i className={`absolute top-0.5 size-3 ${on ? 'right-0.5 bg-[#ffc95c]' : 'left-0.5 bg-[#a698c6]'}`} /></span>{children}
    </button>
  );
}
export const Chip = ({ children, tone = '' }) => <span className={`inline-flex shrink-0 items-center gap-1 border px-1.5 text-[11px] leading-[18px] ${tone || 'border-[#3a2d70] text-fg-3'}`}>{children}</span>;
export const Note = ({ children }) => <p className="pix mx-auto !mt-8 w-fit max-w-[min(92%,760px)] bg-[#1a1438] px-5 py-2 text-center text-[14px] text-[#eadff2]">{children}</p>;
