import React, { useEffect, useRef, useState } from 'react';
import { animate } from 'motion/react';
import './fx.css';

/**
 * Peças pequenas usadas pelas demonstrações do Hero, Como funciona, Fluxos e Segurança.
 * Ficam aqui (e não em components/) porque só essas quatro seções as usam.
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

/** Tokens no formato do app: 950, 1,2k, 41,8k. */
export const fmtTokens = (n) => (n < 1000 ? String(Math.round(n)) : `${(n / 1000).toFixed(1).replace('.', ',')}k`);

/** Contador de tokens que sobe suave até o valor novo, escrevendo direto no DOM (sem re-render por quadro). */
export function TokenCount({ value, reduced = false, className = '' }) {
  const ref = useRef(null);
  const prev = useRef(value);
  useEffect(() => {
    const el = ref.current; if (!el) return undefined;
    const from = prev.current; prev.current = value;
    if (reduced || from === value) { el.textContent = fmtTokens(value); return undefined; }
    const ctl = animate(from, value, { duration: 0.6, ease: [0.2, 0.8, 0.2, 1], onUpdate: (v) => { el.textContent = fmtTokens(v); } });
    return () => ctl.stop();
  }, [value, reduced]);
  return <span ref={ref} className={`tabular-nums ${className}`}>{fmtTokens(value)}</span>;
}

const FRAMES = '⠋⠙⠹⠸⠼⠴⠦⠧⠇⠏';
/** Spinner de terminal: gira só enquanto `active` (um intervalo por spinner vivo; no máximo alguns na tela). */
export function Spinner({ active, className = '' }) {
  const [i, setI] = useState(0);
  useEffect(() => {
    if (!active) return undefined;
    const t = setInterval(() => setI((x) => (x + 1) % FRAMES.length), 90);
    return () => clearInterval(t);
  }, [active]);
  return <span aria-hidden="true" className={`inline-block w-[1.1ch] ${active ? 'text-st-work' : 'text-fg-4'} ${className}`}>{active ? FRAMES[i] : '●'}</span>;
}

/**
 * Posição de `el` relativa a `root` somando offsetLeft/Top. Ignora transforms (a janela do hero entra inclinada em 3D e o
 * Reveal desloca os blocos), então os feixes ficam certos mesmo durante as animações. null = elemento oculto ou fora de `root`.
 */
export function relRect(el, root) {
  if (!el || !root) return null;
  let x = 0, y = 0, n = el;
  while (n && n !== root) { x += n.offsetLeft; y += n.offsetTop; n = n.offsetParent; }
  if (n !== root || !el.offsetWidth) return null;
  return { x, y, w: el.offsetWidth, h: el.offsetHeight };
}

/** Ponto na borda do retângulo `r` na direção do ponto `t` (com recuo `k` para dentro). */
function edgeToward(r, t, k = 0.9) {
  const cx = r.x + r.w / 2, cy = r.y + r.h / 2, dx = t.x - cx, dy = t.y - cy;
  const s = Math.min((r.w / 2) / (Math.abs(dx) || 1e-6), (r.h / 2) / (Math.abs(dy) || 1e-6)) * k;
  return { x: cx + dx * s, y: cy + dy * s };
}

/** Curva suave entre as bordas de dois retângulos (para os feixes entre terminais). */
export function beamBetween(a, b, bend = 0.16, k = 0.9) {
  const ac = { x: a.x + a.w / 2, y: a.y + a.h / 2 }, bc = { x: b.x + b.w / 2, y: b.y + b.h / 2 };
  const p1 = edgeToward(a, bc, k), p2 = edgeToward(b, ac, k);
  const dx = p2.x - p1.x, dy = p2.y - p1.y, len = Math.hypot(dx, dy) || 1;
  const off = Math.min(46, len * bend);
  const cx = (p1.x + p2.x) / 2 - (dy / len) * off, cy = (p1.y + p2.y) / 2 + (dx / len) * off;
  const r = (v) => v.toFixed(1);
  return { d: `M${r(p1.x)} ${r(p1.y)} Q${r(cx)} ${r(cy)} ${r(p2.x)} ${r(p2.y)}`, x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y };
}

/** Observa o tamanho de um elemento e chama `cb` (debounce por quadro). Usado para recalcular os feixes. */
export function useResize(ref, cb) {
  const cbRef = useRef(cb);
  cbRef.current = cb;
  useEffect(() => {
    const el = ref.current; if (!el) return undefined;
    let raf = 0;
    const run = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => cbRef.current()); };
    const ro = new ResizeObserver(run);
    ro.observe(el);
    document.fonts?.ready?.then(run);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); };
  }, [ref]);
}

/** Cartão-moldura de terminal (barra mono no topo) usado nas mini demonstrações. */
export function TermCard({ title, right, children, className = '' }) {
  return (
    <div className={`overflow-hidden rounded-xl border border-white/[.08] bg-ink-950/80 shadow-[0_30px_80px_-30px_rgb(0_0_0/.8)] ${className}`}>
      <div className="flex items-center gap-2 border-b border-white/[.06] bg-white/[.02] px-3 py-2 font-mono text-[11.5px] text-fg-3">
        <span className="flex gap-1" aria-hidden="true"><i className="size-2 rounded-full bg-white/15" /><i className="size-2 rounded-full bg-white/10" /><i className="size-2 rounded-full bg-white/[.07]" /></span>
        <span className="flex min-w-0 items-center gap-1.5 truncate">{title}</span>
        {right && <span className="ml-auto shrink-0 text-fg-4">{right}</span>}
      </div>
      {children}
    </div>
  );
}
