import React, { useLayoutEffect, useRef, useState } from 'react';
import { SIZE } from '@forge/pixel-smith.js';
import Smith from '../../components/smith/Smith.jsx';
import { motion, useReducedMotion } from '../../components/ui/motion.jsx';
import './forge-stage.css';

/** Escala inteira (bordas nítidas) para o desenho caber na largura do contêiner e em `maxH`. */
export function useFitScale(ref, { maxH = 260, min = 2, max = 10 } = {}) {
  const [scale, setScale] = useState(5);
  useLayoutEffect(() => {
    const el = ref.current; if (!el) return undefined;
    const fit = (cw) => setScale(Math.max(min, Math.min(max, Math.floor(Math.min(cw / SIZE.w, maxH / SIZE.h)))));
    fit(el.getBoundingClientRect().width);
    const ro = new ResizeObserver(([e]) => fit(e.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref, maxH, min, max]);
  return scale;
}

/**
 * Palco da forja: um halo de brasa discreto, o ferreiro na bigorna e o chão. A bigorna, as faíscas e o rastro fazem parte do desenho.
 * `plaque` = texto na placa embaixo (escapado pelo React). `flashKey` muda = flash de subida de nível. `still` = parado, de braço erguido, sem halo.
 */
export default function ForgeStage({ stage, mood = 'working', burst = false, quiet = true, maxH = 260, plaque, flashKey = 0, smithKey = 0, title, className = '', still = false }) {
  const box = useRef(null);
  const reduced = useReducedMotion();
  const scale = useFitScale(box, { maxH });
  const hot = !still && (mood === 'working' || mood === 'slowing');
  const width = SIZE.w * scale;

  return (
    <div ref={box} className={`relative flex w-full flex-col items-center ${className}`}>
      {/* halo na altura da bigorna: mais forte enquanto ele martela */}
      {!still && <div aria-hidden="true" className={`pointer-events-none absolute left-[62%] top-[60%] aspect-square w-[min(460px,90%)] -translate-x-1/2 -translate-y-1/2 rounded-full blur-[50px] transition-opacity duration-700 ${hot ? 'opacity-100' : 'opacity-40'}`}
        style={{ background: 'radial-gradient(closest-side, rgb(255 122 46 / .12), rgb(232 87 28 / .04) 55%, transparent)' }} />}

      {/* caixa de altura fixa: trocar de nível não pula o layout */}
      <div className="relative flex w-full items-end justify-center" style={{ height: SIZE.h * scale }}>
        {/* flash de subida de nível: só depois de uma troca (flashKey > 0), nunca na montagem */}
        {flashKey > 0 && (
          <span key={`ring-${flashKey}`} aria-hidden="true" className="fgs-ring pointer-events-none absolute bottom-0 left-[72%] -ml-[90px] size-[180px] rounded-full opacity-0"
            style={{ background: 'radial-gradient(closest-side, rgb(255 236 200 / .95), rgb(255 150 70 / .55) 45%, transparent 72%)' }} />
        )}
        <motion.div key={flashKey > 0 ? `pop-${flashKey}` : 'still'} className="relative" style={{ width, height: SIZE.h * scale }}
          initial={flashKey > 0 && !reduced ? { scale: 0.94, filter: 'brightness(2.2)' } : false}
          animate={{ scale: 1, filter: 'brightness(1)' }} transition={{ type: 'spring', stiffness: 260, damping: 18 }}>
          <Smith key={smithKey} stage={stage} mood={still ? 'cheer' : mood} burst={burst} quiet={quiet} scale={scale} title={title} still={still} />
        </motion.div>
      </div>

      {/* o chão da forja: uma linha que some nas pontas e a placa com o nome */}
      <div aria-hidden="true" className="h-px" style={{ width, background: 'linear-gradient(90deg, transparent, rgb(255 255 255 / .16) 22%, rgb(255 255 255 / .16) 82%, transparent)' }} />
      {plaque !== undefined && (
        <p className="mt-3 max-w-full truncate rounded-md border border-white/[.08] bg-white/[.03] px-4 py-1.5 text-center font-mono text-[11px] uppercase tracking-[.18em] text-ember-200/90">{plaque}</p>
      )}
    </div>
  );
}
