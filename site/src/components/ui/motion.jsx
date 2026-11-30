import React, { useEffect, useRef, useState } from 'react';
import { motion, useReducedMotion, useInView } from 'motion/react';

/** Entrada suave ao rolar (sobe e aparece). Com movimento reduzido, aparece direto. `delay` em segundos. `as` = tag (div, li, section...). */
export function Reveal({ as = 'div', delay = 0, y = 18, className = '', children, ...rest }) {
  const reduced = useReducedMotion();
  const Tag = motion[as] ?? motion.div;
  if (reduced) return React.createElement(as, { className, ...rest }, children);
  return (
    <Tag
      className={className}
      initial={{ opacity: 0, y, filter: 'blur(6px)' }}
      whileInView={{ opacity: 1, y: 0, filter: 'blur(0px)', transitionEnd: { filter: 'none' } }}
      viewport={{ once: true, margin: '0px 0px -12% 0px' }}
      transition={{ duration: 0.7, delay, ease: [0.2, 0.8, 0.2, 1] }}
      {...rest}
    >
      {children}
    </Tag>
  );
}

/** Cabeçalho de seção padrão: kicker, título e texto de apoio. `center` centraliza. `title` aceita nós (use <span className="text-molten"> para o destaque). */
export function SectionHeading({ kicker, title, sub, center = false, id, className = '' }) {
  return (
    <div className={`${center ? 'mx-auto text-center items-center' : ''} flex max-w-3xl flex-col gap-4 ${className}`}>
      {kicker && <Reveal><p className="kicker"><span className="h-px w-6 bg-gradient-to-r from-transparent to-ember-400" aria-hidden="true" />{kicker}</p></Reveal>}
      <Reveal delay={0.05}><h2 id={id} className="text-[clamp(32px,4.6vw,54px)] font-[640] tracking-[-.04em]">{title}</h2></Reveal>
      {sub && <Reveal delay={0.1}><p className={`lede ${center ? 'mx-auto' : ''} max-w-[62ch]`}>{sub}</p></Reveal>}
    </div>
  );
}

/** true enquanto o elemento está na tela (para pausar animações caras fora dela). */
export function useOnScreen(ref, margin = '0px') {
  return useInView(ref, { margin });
}

/** Número que conta até `to` quando aparece (pt-BR). */
export function CountUp({ to, decimals = 0, duration = 1.4, className = '', suffix = '' }) {
  const ref = useRef(null);
  const inView = useInView(ref, { once: true });
  const reduced = useReducedMotion();
  const [v, setV] = useState(reduced ? to : 0);
  useEffect(() => {
    if (!inView || reduced) { if (reduced) setV(to); return undefined; }
    let raf, t0;
    const tick = (t) => { t0 ??= t; const p = Math.min(1, (t - t0) / (duration * 1000)); setV(to * (1 - (1 - p) ** 3)); if (p < 1) raf = requestAnimationFrame(tick); };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [inView, reduced, to, duration]);
  return <span ref={ref} className={`tabular-nums ${className}`}>{v.toLocaleString('pt-BR', { minimumFractionDigits: decimals, maximumFractionDigits: decimals })}{suffix}</span>;
}

export { motion, useReducedMotion, useInView };
