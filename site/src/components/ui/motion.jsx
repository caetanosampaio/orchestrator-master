import React, { useSyncExternalStore } from 'react';
import { motion, useReducedMotion } from 'motion/react';

export { motion, useReducedMotion };
const EASE = [0.2, 0.8, 0.2, 1];

/** Entrada ao rolar: sobe um pouco e aparece. Com movimento reduzido, aparece direto. */
export function Reveal({ as = 'div', delay = 0, y = 22, className = '', children, ...rest }) {
  const reduced = useReducedMotion();
  const Tag = motion[as] ?? motion.div;
  if (reduced) return React.createElement(as, { className, ...rest }, children);
  return (
    <Tag className={className} initial={{ opacity: 0, y }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: '0px 0px -8% 0px' }} transition={{ duration: 0.7, delay, ease: EASE }} {...rest}>
      {children}
    </Tag>
  );
}

const watchAnim = (cb) => {
  const mo = new MutationObserver(cb);
  mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-anim'] });
  return () => mo.disconnect();
};
const isAnimPaused = () => document.documentElement.dataset.anim === 'paused';
/** true quando o visitante pausou as animações (data-anim="paused" no <html>; ver anim.js). Todo loop em JS deve parar. */
export function useAnimPaused() { return useSyncExternalStore(watchAnim, isAnimPaused, () => false); }

/** true quando o movimento deve ficar parado: preferência do sistema ou pausa do visitante. */
export function useStill() { const r = useReducedMotion(), p = useAnimPaused(); return !!r || p; }

export { EASE };
