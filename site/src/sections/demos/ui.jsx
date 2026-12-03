import React, { useEffect, useRef, useState } from 'react';
import { AiLogo, Icon } from '../../components/ui/Icon.jsx';
import { Reveal, motion, useInView, useReducedMotion } from '../../components/ui/motion.jsx';

/** Peças das seções de produto: janela, controles, estados, medidores e cartões. Só classes Tailwind com os tokens do tema. */

export const AI_NAME = { claude: 'Claude Code', codex: 'Codex CLI', gemini: 'Gemini CLI', cursor: 'Cursor CLI', copilot: 'Copilot CLI', grok: 'Grok', opencode: 'OpenCode', kimi: 'Kimi' };
export const ROLE = { maestro: 'Maestro', builder: 'Construtor', reviewer: 'Revisor', scout: 'Batedor', planner: 'Planejador' };
/** A cor de cada papel no app (server/terminals.js > ROLES). Sempre acompanhada do nome do papel. */
export const ROLE_COLOR = { maestro: '#ec4899', builder: '#a3e635', reviewer: '#8b5cf6', scout: '#4f7fff', planner: '#f59e0b' };
export const EFFORT = { low: ['Baixo', 1], medium: ['Médio', 2], high: ['Alto', 3], xhigh: ['Muito alto', 4], max: ['Máximo', 5] };

/** true com a pausa global ligada (data-anim="paused" no <html>; ausente = rodando). */
export function useAnimPaused() {
  const read = () => document.documentElement.getAttribute('data-anim') === 'paused';
  const [paused, setPaused] = useState(read);
  useEffect(() => {
    const mo = new MutationObserver(() => setPaused(read()));
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-anim'] });
    setPaused(read());
    return () => mo.disconnect();
  }, []);
  return paused;
}

export const EASE = [0.22, 1, 0.36, 1];
export const card = 'rounded-2xl border border-white/10 bg-ink-900/70';
export const field = 'rounded-lg border border-white/40 bg-ink-950 px-3 text-fg placeholder:text-fg-4';

/** Estados: o ponto nunca aparece sem o texto ao lado. */
export const STATES = {
  work: { label: 'executando', dot: 'bg-st-work', text: 'text-st-work', border: 'border-st-work/40', live: true },
  wait: { label: 'aguardando você', dot: 'bg-st-wait', text: 'text-st-wait', border: 'border-st-wait/50', live: true },
  ok: { label: 'concluído', dot: 'bg-st-ok', text: 'text-st-ok', border: 'border-st-ok/40' },
  err: { label: 'falha', dot: 'bg-st-err', text: 'text-st-err', border: 'border-st-err/40' },
  idle: { label: 'ocioso', dot: 'bg-st-idle', text: 'text-fg-3', border: 'border-white/10' },
};
export const Dot = ({ state = 'idle', className = '' }) => {
  const s = STATES[state] ?? STATES.idle;
  return <span aria-hidden="true" className={`inline-block size-2 shrink-0 rounded-[999px] ${s.dot} ${s.live ? 'motion-safe:animate-pulse [:root[data-anim=paused]_&]:!animate-none' : ''} ${className}`} />;
};
export const State = ({ state, label, className = '' }) => {
  const s = STATES[state] ?? STATES.idle;
  return <span className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[999px] border px-2 py-0.5 text-[11px] leading-4 ${s.border} ${s.text} ${className}`}><Dot state={state} className="!size-1.5" />{label ?? s.label}</span>;
};

/** A janela do app. `title` à esquerda, `right` à direita. */
export function Frame({ title, right, children, className = '', label }) {
  return (
    <div className={`overflow-hidden rounded-2xl border border-white/10 bg-ink-900 shadow-[0_24px_60px_-30px_rgb(0_0_0/.8)] ${className}`} role={label ? 'group' : undefined} aria-label={label}>
      <div className="flex min-h-12 flex-wrap items-center gap-x-3 gap-y-1 border-b border-white/10 bg-ink-950/70 px-4 py-2">
        <span aria-hidden="true" className="flex gap-1.5">{[0, 1, 2].map((i) => <i key={i} className="size-2.5 rounded-[999px] bg-white/15" />)}</span>
        <span className="flex min-w-0 items-center gap-2 text-[14px] font-semibold text-fg">{title}</span>
        {right && <span className="ml-auto flex min-w-0 flex-wrap items-center gap-3 text-[12.5px] text-fg-3">{right}</span>}
      </div>
      {children}
    </div>
  );
}

const BTN = { primary: 'border-transparent bg-paper text-ink-950 hover:brightness-110', ghost: 'border-white/15 bg-white/[.04] text-fg hover:bg-white/10' };
export const Btn = ({ variant = 'primary', type = 'button', className = '', children, ...rest }) => <button type={type} className={`inline-flex min-h-8 items-center justify-center gap-1.5 rounded-lg border px-3 text-[13px] font-semibold transition disabled:cursor-not-allowed disabled:opacity-45 aria-disabled:cursor-not-allowed aria-disabled:opacity-45 ${BTN[variant]} ${className}`} {...rest}>{children}</button>;

export const pill = (on) => `inline-flex min-h-8 items-center gap-1.5 rounded-lg border px-2.5 text-[13px] transition-colors ${on ? 'border-ember-300/60 bg-ember-300/10 text-fg' : 'border-white/10 bg-white/[.02] text-fg-3 hover:border-white/25 hover:text-fg'}`;
/** Escolha única em pílulas (botões com aria-pressed). `options` = [{ id, label, ai? }]. */
export function Pills({ label, value, options, onChange, className = '' }) {
  return (
    <div role="group" aria-label={label} className={`flex flex-wrap gap-1.5 ${className}`}>
      {options.map((o) => <button key={String(o.id)} type="button" aria-pressed={o.id === value} onClick={() => onChange(o.id)} className={pill(o.id === value)}>{o.ai && <AiLogo id={o.ai} className="size-3.5" />}{o.label}</button>)}
    </div>
  );
}

/** As cinco barrinhas de "quanto pensa" (sempre ao lado do nome do esforço). */
export const Bars = ({ effort }) => <span aria-hidden="true" className="inline-flex items-end gap-[2px]">{[1, 2, 3, 4, 5].map((i) => <i key={i} className={`w-[3px] rounded-sm ${i <= (EFFORT[effort]?.[1] ?? 0) ? 'bg-ember-300' : 'bg-white/15'}`} style={{ height: 4 + i * 2 }} />)}</span>;

/** Barra de uso; muda de cor perto do fim (o percentual vem escrito ao lado). */
export function Meter({ pct, className = '' }) {
  const c = pct >= 90 ? 'bg-st-err' : pct >= 70 ? 'bg-st-work' : 'bg-st-ok';
  return <span aria-hidden="true" className={`inline-block h-1.5 w-16 overflow-hidden rounded-[999px] bg-white/10 ${className}`}><span className={`block h-full rounded-[999px] transition-[width] duration-700 ${c}`} style={{ width: `${pct}%` }} /></span>;
}

/** Chave liga/desliga. */
export function Switch({ on, onChange, label, children }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)} className="inline-flex min-h-8 items-center gap-2 rounded-md text-left text-[13px] text-fg-2 hover:text-fg">
      <span aria-hidden="true" className={`relative h-5 w-9 shrink-0 rounded-[999px] border transition-colors ${on ? 'border-ember-300 bg-ember-300/25' : 'border-white/35 bg-ink-950'}`}><i className={`absolute top-[3px] size-3 rounded-[999px] transition-all ${on ? 'left-[19px] bg-ember-300' : 'left-[3px] bg-fg-3'}`} /></span>{children}
    </button>
  );
}
export const Chip = ({ children, tone = '' }) => <span className={`inline-flex shrink-0 items-center gap-1 rounded-md border px-1.5 text-[11px] leading-[18px] ${tone || 'border-white/10 text-fg-3'}`}>{children}</span>;
export const Note = ({ children }) => <p className="mx-auto mt-6 max-w-[760px] text-balance text-center text-[13.5px] text-fg-3">{children}</p>;

/** Cartões de destaque em grade, entrando um depois do outro. `items` = [[ícone, título, texto]]. */
export function Highlights({ items, cols = 'sm:grid-cols-2 lg:grid-cols-4', className = '' }) {
  return (
    <ul className={`grid gap-4 ${cols} ${className}`}>
      {items.map(([icon, title, text], i) => (
        <Reveal as="li" key={title} delay={i * 0.07} className={`${card} p-5 transition-colors hover:border-ember-300/35`}>
          <span className="grid size-9 place-items-center rounded-lg border border-ember-300/25 bg-ember-300/10 text-ember-300"><Icon name={icon} className="size-4" /></span>
          <p className="mt-4 text-[16px] font-semibold text-fg">{title}</p>
          <p className="mt-1.5 text-[14px] leading-relaxed text-fg-2">{text}</p>
        </Reveal>
      ))}
    </ul>
  );
}

/** O trecho em destaque de um título. */
export const Accent = ({ children }) => <span className="text-ember-300">{children}</span>;

/** Tokens no formato do app: 950, 1,2k, 41,8k. */
export const fmtTokens = (n) => (n < 1000 ? String(Math.round(n)) : `${(n / 1000).toFixed(1).replace('.', ',')}k`);

const FRAMES = '⠋⠙⠹⠸⠼⠴⠦⠧⠇⠏';
/** Spinner de terminal: gira só enquanto `active` e com movimento permitido. */
export function Spinner({ active }) {
  const reduced = useReducedMotion(), paused = useAnimPaused(), ref = useRef(null), inView = useInView(ref), [i, setI] = useState(0), run = active && !reduced && !paused && inView;
  useEffect(() => { if (!run) return undefined; const t = setInterval(() => setI((x) => (x + 1) % FRAMES.length), 90); return () => clearInterval(t); }, [run]);
  return <span ref={ref} aria-hidden="true" className={`inline-block w-[1.1ch] ${active ? 'text-st-work' : 'text-fg-4'}`}>{run ? FRAMES[i] : '●'}</span>;
}

/** Linha SVG que se desenha ao aparecer; com movimento reduzido, já vem pronta. */
export function DrawPath({ d, delay = 0, ...rest }) {
  const reduced = useReducedMotion();
  return <motion.path d={d} fill="none" initial={reduced ? false : { pathLength: 0, opacity: 0 }} whileInView={{ pathLength: 1, opacity: 1 }} viewport={{ once: true }} transition={{ duration: 0.9, delay, ease: EASE }} {...rest} />;
}
