import { useEffect, useRef, useState } from 'react';
import { useInView, useReducedMotion } from 'motion/react';
import { useAnimPaused } from '../demos/ui.jsx';

/**
 * Relógio dos mini-visuais: devolve `[ref, tick, live]`. O contador sobe a cada `ms` só enquanto o cartão está na tela e o movimento
 * não está reduzido (pausa fora da tela). `live` = está animando agora.
 */
export function useLive(ms = 2400) {
  const ref = useRef(null);
  const inView = useInView(ref, { margin: '0px 0px -8% 0px' });
  const reduced = useReducedMotion();
  const paused = useAnimPaused();
  const live = inView && !reduced && !paused;
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (!live) return undefined;
    const id = setInterval(() => setTick((n) => n + 1), ms);
    return () => clearInterval(id);
  }, [live, ms]);
  return [ref, tick, live, inView];
}
