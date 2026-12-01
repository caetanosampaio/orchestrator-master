import React, { useEffect, useRef, useState } from 'react';
import { motion, useReducedMotion, useInView } from 'motion/react';
import PixelScene from '../../pixel/PixelScene.jsx';
import PixelIcon from './PixelIcon.jsx';

/** Movimento em passos, como um sprite: nada desliza liso neste mundo. */
export const steps = (n) => (x) => Math.round(x * n) / n;

/** Entrada ao rolar: sobe em degraus e aparece. Com movimento reduzido, aparece direto. `delay` em segundos. `as` = tag. */
export function Reveal({ as = 'div', delay = 0, y = 24, className = '', children, ...rest }) {
  const reduced = useReducedMotion();
  const Tag = motion[as] ?? motion.div;
  if (reduced) return React.createElement(as, { className, ...rest }, children);
  return (
    <Tag className={className} initial={{ opacity: 0, y }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: '0px 0px -10% 0px' }}
      transition={{ duration: 0.36, delay, ease: steps(6) }} {...rest}>
      {children}
    </Tag>
  );
}

/**
 * Um capítulo da página: a cena em pixel art ao fundo, a viga que separa do anterior e o conteúdo por cima.
 * `scene` precisa ser estável (função de módulo). `light` = a cena é clara: os textos ficam escuros.
 */
export function Chapter({ id, labelledBy, scene, light = false, beam = true, className = '', children, ...rest }) {
  return (
    <section id={id} aria-labelledby={labelledBy} className={`section overflow-clip ${light ? 'light' : ''} ${className}`} {...rest}>
      <PixelScene scene={scene} />
      {beam && <span aria-hidden="true" className="beam-line" />}
      {children}
    </section>
  );
}

/** Cabeçalho de capítulo: a hora do dia (ícone + texto), o título e o apoio. `center` centraliza. */
export function SectionHeading({ icon, kicker, title, sub, center = false, id, className = '' }) {
  return (
    <div className={`${center ? 'mx-auto items-center text-center' : ''} flex max-w-3xl flex-col gap-4 ${className}`}>
      {kicker && <Reveal className={center ? 'self-center' : 'self-start'}><p className="kicker">{icon && <PixelIcon name={icon} size={24} />}{kicker}</p></Reveal>}
      <Reveal delay={0.05}><h2 id={id} className="t-title text-[clamp(46px,6vw,78px)] leading-[.92] font-[700]">{title}</h2></Reveal>
      {sub && <Reveal delay={0.1}><p className={`lede max-w-[62ch] ${center ? 'mx-auto' : ''}`}>{sub}</p></Reveal>}
    </div>
  );
}

/** true enquanto o elemento está na tela (para pausar animações caras fora dela). */
export function useOnScreen(ref, margin = '0px') { return useInView(ref, { margin }); }

/** Número que conta até `to` quando aparece (pt-BR). */
export function CountUp({ to, duration = 1.2, className = '' }) {
  const ref = useRef(null), inView = useInView(ref, { once: true }), reduced = useReducedMotion();
  const [v, setV] = useState(reduced ? to : 0);
  useEffect(() => {
    if (!inView || reduced) { if (reduced) setV(to); return undefined; }
    let raf, t0;
    const tick = (t) => { t0 ??= t; const p = Math.min(1, (t - t0) / (duration * 1000)); setV(Math.round(to * p)); if (p < 1) raf = requestAnimationFrame(tick); };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [inView, reduced, to, duration]);
  return <span ref={ref} className={`tabular-nums ${className}`}>{v.toLocaleString('pt-BR')}</span>;
}

export { motion, useReducedMotion, useInView };
