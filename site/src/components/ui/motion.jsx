import React, { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { motion, useReducedMotion, useInView } from 'motion/react';
import PixelIcon from './PixelIcon.jsx';

const EASE = [0.2, 0.8, 0.2, 1];
const easeOut = (x) => 1 - (1 - x) ** 3;
/** Curva de saída suave. O nome (e o parâmetro, ignorado) são os da API anterior, que as seções importam. */
export const steps = () => easeOut;

/** Entrada ao rolar: sobe um pouco e aparece. Com movimento reduzido, aparece direto. `delay` em segundos. `as` = tag. `early` = começa antes de o bloco entrar na tela. */
export function Reveal({ as = 'div', delay = 0, y = 18, className = '', early = false, children, ...rest }) {
  const reduced = useReducedMotion();
  const Tag = motion[as] ?? motion.div;
  if (reduced) return React.createElement(as, { className, ...rest }, children);
  return (
    <Tag className={className} initial={{ opacity: 0, y }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: early ? '0px 0px 25% 0px' : '0px 0px -10% 0px' }}
      transition={{ duration: 0.65, delay, ease: EASE }} {...rest}>
      {children}
    </Tag>
  );
}

/** Uma seção da página, com o fio de luz que a separa da anterior. `scene` é aceita e ignorada (não há mais cenas de fundo). */
export function Chapter({ id, labelledBy, scene: _scene, light = false, beam = true, className = '', children, ...rest }) {
  return (
    <section id={id} aria-labelledby={labelledBy} className={`section overflow-clip ${light ? 'light' : ''} ${className}`} {...rest}>
      {beam && <span aria-hidden="true" className="beam-line" />}
      {children}
    </section>
  );
}

/** Cabeçalho de seção: etiqueta (ícone + texto), título e apoio. `center` centraliza. */
export function SectionHeading({ icon, kicker, title, sub, center = false, id, className = '' }) {
  return (
    <div className={`${center ? 'mx-auto items-center text-center' : ''} flex max-w-3xl flex-col gap-4 ${className}`}>
      {kicker && <Reveal className={center ? 'self-center' : 'self-start'}><p className="kicker">{icon && <PixelIcon name={icon} size={18} />}{kicker}</p></Reveal>}
      <Reveal delay={0.05}><h2 id={id} className="text-[clamp(32px,4.4vw,52px)] leading-[1.06] font-[620] tracking-[-.04em]">{title}</h2></Reveal>
      {sub && <Reveal delay={0.1}><p className={`lede max-w-[62ch] ${center ? 'mx-auto' : ''}`}>{sub}</p></Reveal>}
    </div>
  );
}

const watchAnim = (cb) => {
  const mo = new MutationObserver(cb);
  mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-anim'] });
  return () => mo.disconnect();
};
const isAnimPaused = () => document.documentElement.dataset.anim === 'paused';
/** true quando o visitante pausou as animações (data-anim="paused" no <html>; ver components/ui/anim.js). Todo loop em JS deve parar. */
export function useAnimPaused() { return useSyncExternalStore(watchAnim, isAnimPaused, () => false); }

/** Número que conta até `to` quando aparece (pt-BR). */
export function CountUp({ to, duration = 1.2, className = '', decimals = 0 }) {
  const ref = useRef(null), inView = useInView(ref, { once: true }), reducedMotion = useReducedMotion(), paused = useAnimPaused();
  const reduced = reducedMotion || paused;
  const [v, setV] = useState(reduced ? to : 0);
  useEffect(() => {
    if (!inView || reduced) { if (reduced) setV(to); return undefined; }
    let raf, t0;
    const tick = (t) => { t0 ??= t; const p = Math.min(1, (t - t0) / (duration * 1000)); setV(to * easeOut(p)); if (p < 1) raf = requestAnimationFrame(tick); };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [inView, reduced, to, duration]);
  return <span ref={ref} className={`tabular-nums ${className}`}>{v.toLocaleString('pt-BR', { minimumFractionDigits: decimals, maximumFractionDigits: decimals })}</span>;
}

export { motion, useReducedMotion, useInView };
