import { useEffect, useRef, useState } from 'react';
import { useInView } from 'motion/react';
import { useStill } from '../components/ui/motion.jsx';

/**
 * Relógio de uma cena: um único requestAnimationFrame, tempo `t` (segundos) em loop de `duration`, pintado ~10x por segundo.
 * Só corre com a cena na tela e sem pausa; em reduced-motion ou pausado, devolve `end` (o estado final, estático). `key` reinicia ao trocar de cena.
 */
export function useClock(duration, end, key) {
  const ref = useRef(null), inView = useInView(ref, { margin: '0px 0px -5% 0px' }), still = useStill();
  const [t, setT] = useState(0);
  useEffect(() => {
    setT(0);
    if (still || !inView) return undefined;
    let raf = 0, last = performance.now(), cur = 0, paint = 0;
    const loop = (now) => {
      cur = (cur + Math.min(0.25, (now - last) / 1000)) % duration; last = now; // teto: ao voltar de uma aba oculta o rAF retoma com um salto grande e a cena pularia
      if (now - paint > 90) { paint = now; setT(cur); }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [still, inView, duration, key]);
  return { ref, t: still ? end : t, still };
}

export const fmt = (s) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
export const fmtTok = (n) => (n < 1000 ? String(Math.round(n)) : `${(n / 1000).toFixed(1).replace('.', ',')}k`);
export const typed = (text, t, t0, cps = 28) => text.slice(0, Math.max(0, Math.min(text.length, Math.floor((t - t0) * cps))));
export const between = (t, a, b) => t >= a && t < b;
const FR = ['·', '✢', '✳', '✶', '✻', '✽', '✻', '✶', '✳', '✢'];
export const spin = (t) => FR[Math.floor(t * 10) % FR.length];
