import React, { useLayoutEffect, useRef, useState } from 'react';
import { paintLevelUp, BEAM, HIT_MS, END_MS } from '../pixel-levelup.js';
import { reducedMotion, blit, zoomFor } from '../smith-player.js';

/**
 * A luz da subida de nível por cima do ferreiro (pixel-levelup.js desenha cada instante): toca uma vez e chama `onHit` (a roupa nova aparece) e `onEnd`. Fica alinhada pelo
 * chão do desenho e não recebe cliques. Com "Animações reduzidas", só o número aparece, parado, sem facho nem clarão. `level` = o nível novo; `label` = o nome dele.
 */
export default function SmithLevelUp({ level, label, scale = 2, onHit, onEnd }) {
  const el = useRef(null), cb = useRef({});
  cb.current = { onHit, onEnd };
  useLayoutEffect(() => {
    const start = performance.now(), still = reducedMotion();
    let raf = 0, last = -Infinity, hit = false;
    const draw = (t) => { blit(el.current, paintLevelUp({ level, t, textOnly: still }), zoomFor(scale)); };
    const doHit = () => { if (!hit) { hit = true; cb.current.onHit?.(); } };
    if (still) { draw(1400); doHit(); }
    const tick = (now) => { const t = now - start; if (!still && t - last >= 33) { last = t; draw(t); } if (t >= HIT_MS) doHit(); if (t < END_MS) raf = requestAnimationFrame(tick); else cb.current.onEnd?.(); };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [level, scale]);
  return <>
    <canvas ref={el} className={`smith-px smith-up${zoomFor(scale) > 1 ? ' soft' : ''}`} style={{ width: BEAM.w * scale, height: BEAM.h * scale }} aria-hidden="true" />
    <span className="sr" role="status">{`O ferreiro subiu para o nível ${level}${label ? `: ${label}` : ''}`}</span>
  </>;
}

/** Roda uma subida de nível de cada vez: { up, hit, start, node }. `up` = { from, to } em curso (índices); `hit` = a luz já tocou nele (hora de mostrar a roupa nova). */
export function useLevelUp(stages, scale, onDone) {
  const [up, setUp] = useState(null), [hit, setHit] = useState(false), done = useRef(onDone);
  done.current = onDone;
  const node = up ? <SmithLevelUp key={`${up.from}-${up.to}`} level={up.to + 1} label={stages[up.to]?.label} scale={scale} onHit={() => setHit(true)} onEnd={() => { done.current?.(up); setUp(null); }} /> : null;
  return { up, hit, start: (from, to) => { setHit(false); setUp({ from, to }); }, stop: () => setUp(null), node };
}
