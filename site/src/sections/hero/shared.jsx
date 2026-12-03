import React, { useEffect, useRef, useState } from 'react';
import { useInView } from 'motion/react';
import { useAnimPaused } from '../../components/ui/motion.jsx';
import './fx.css';

/**
 * Peças pequenas usadas pelas demonstrações da janela do app (hero e Como funciona).
 */

/** Estados dos agentes/etapas: ponto (classe do tema) + texto. A cor de estado nunca aparece sem o texto. */
export const STATE_META = {
  idle: { dot: 'dot-idle', label: 'ocioso', text: 'text-fg-3', border: 'border-white/[.08]', bg: 'bg-white/[.03]' },
  pending: { dot: 'dot-idle', label: 'na fila', text: 'text-fg-3', border: 'border-white/[.08]', bg: 'bg-white/[.03]' },
  work: { dot: 'dot-work', label: 'executando', text: 'text-st-work', border: 'border-st-work/35', bg: 'bg-st-work/[.08]' },
  wait: { dot: 'dot-wait', label: 'aguardando você', text: 'text-st-wait', border: 'border-st-wait/40', bg: 'bg-st-wait/[.09]' },
  ok: { dot: 'dot-ok', label: 'concluído', text: 'text-st-ok', border: 'border-st-ok/35', bg: 'bg-st-ok/[.08]' },
  err: { dot: 'dot-err', label: 'falha', text: 'text-st-err', border: 'border-st-err/40', bg: 'bg-st-err/[.08]' },
};

/** Chip de estado: ponto + rótulo (o rótulo pode ser trocado, ex.: "concluída", "pronta"). */
export function StateChip({ state = 'idle', label, className = '' }) {
  const m = STATE_META[state] ?? STATE_META.idle;
  return (
    <span className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-2 py-[2px] font-mono text-[10.5px] leading-4 ${m.border} ${m.bg} ${m.text} ${className}`}>
      <span className={`dot size-1.5 ${m.dot}`} aria-hidden="true" />{label ?? m.label}
    </span>
  );
}

const FRAMES = '⠋⠙⠹⠸⠼⠴⠦⠧⠇⠏';
/** Spinner de terminal: gira só enquanto `active`, na tela e sem a pausa global (um intervalo por spinner vivo). */
export function Spinner({ active, hold = false, className = '' }) {
  const [i, setI] = useState(0);
  const ref = useRef(null), inView = useInView(ref), paused = useAnimPaused();
  const run = active && inView && !paused && !hold;
  useEffect(() => {
    if (!run) return undefined;
    const t = setInterval(() => setI((x) => (x + 1) % FRAMES.length), 90);
    return () => clearInterval(t);
  }, [run]);
  return <span ref={ref} aria-hidden="true" className={`inline-block w-[1.1ch] ${active ? 'text-st-work' : 'text-fg-4'} ${className}`}>{active ? FRAMES[i] : '●'}</span>;
}

/** Cartão-moldura de terminal (barra mono no topo) usado nas mini demonstrações. */
export function TermCard({ title, right, children, className = '' }) {
  return (
    <div className={`pix dark-scope bg-ink-950 ${className}`}>
      <div className="flex items-center gap-2 border-b border-white/[.06] bg-white/[.02] px-3 py-2 font-mono text-[11.5px] text-fg-3">
        <span className="flex gap-1" aria-hidden="true"><i className="size-2 rounded-full bg-white/15" /><i className="size-2 rounded-full bg-white/10" /><i className="size-2 rounded-full bg-white/[.07]" /></span>
        <span className="flex min-w-0 items-center gap-1.5 truncate">{title}</span>
        {right && <span className="ml-auto shrink-0 text-fg-4">{right}</span>}
      </div>
      {children}
    </div>
  );
}
