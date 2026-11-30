import React, { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { golemSprite } from '@forge/pixel-golem.js';
import Golem from '../../components/golem/Golem.jsx';
import { motion, useInView, useReducedMotion } from '../../components/ui/motion.jsx';
import './forge-stage.css';

/** Compasso do martelo de cada humor (o mesmo --beat de client/src/golem.css). */
const beatOf = (mood, burst) => (mood === 'working' ? (burst ? 0.42 : 0.6) : mood === 'slowing' ? 1.25 : 0);

/**
 * Escala inteira (bordas nítidas) para caber no contêiner. A base é o maior sprite (Titã mítico, 42 x 43): todas as fases usam a mesma
 * escala, então a Faísca aparece pequena e o Titã grande, e a evolução se vê no tamanho.
 */
export function useFitScale(ref, { maxH = 380, min = 3, max = 10, base = { w: 42, h: 43 } } = {}) {
  const [scale, setScale] = useState(6);
  useLayoutEffect(() => {
    const el = ref.current; if (!el) return undefined;
    const fit = (cw) => setScale(Math.max(min, Math.min(max, Math.floor(Math.min((cw * 0.92) / base.w, maxH / base.h)))));
    fit(el.getBoundingClientRect().width);
    const ro = new ResizeObserver(([e]) => fit(e.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref, maxH, min, max, base.w, base.h]);
  return scale;
}

/** Faíscas extras no ponto do golpe (média das faíscas de impacto do sprite). Fases sem braços (Faísca, Brasa) não têm golpe. */
function Sparks({ stage, scale, beat }) {
  const sp = golemSprite(stage);
  const pts = useMemo(() => Array.from({ length: 9 }, (_, i) => {
    const a = -Math.PI / 2 + (i - 4) * 0.32 + (Math.random() - 0.5) * 0.2;
    const r = 34 + Math.random() * 46;
    return { dx: Math.cos(a) * r * (i % 2 ? 1 : -1), dy: Math.sin(a) * r, d: (Math.random() * 0.06).toFixed(3) };
  }), []);
  if (!sp.fx.hit.length || !beat) return null;
  const x = (sp.fx.hit.reduce((a, [hx]) => a + hx, 0) / sp.fx.hit.length + 0.5) * scale;
  const y = (sp.fx.hit.reduce((a, [, hy]) => a + hy, 0) / sp.fx.hit.length + 0.5) * scale;
  return (
    <span aria-hidden="true" className="pointer-events-none absolute" style={{ left: x, top: y }}>
      {pts.map((p, i) => (
        <i key={i} className="fgs-spark" style={{ '--dx': `${p.dx}px`, '--dy': `${p.dy}px`, '--beat': `${beat}s`, animationDelay: `${p.d}s` }} />
      ))}
    </span>
  );
}

/**
 * Palco da forja: halo de brasa, o golem e o pedestal de bigorna com a borda em brasa. Pausa as animações fora da tela.
 * `plaque` = texto na placa do pedestal (escapado pelo React). `flashKey` muda = flash de evolução. `still` = golem parado em pose de vitória, sem halo nem brasa.
 */
export default function ForgeStage({ stage, mix, mood = 'working', burst = false, quiet = true, maxH = 380, plaque, flashKey = 0, golemKey = 0, title, className = '', still = false }) {
  const box = useRef(null);
  const reduced = useReducedMotion();
  const onScreen = useInView(box, { margin: '120px 0px' });
  const scale = useFitScale(box, { maxH });
  const beat = beatOf(mood, burst);
  const sp = golemSprite(stage);
  const hot = !still && (mood === 'working' || mood === 'slowing');
  const pedW = Math.max(240, Math.min(480, 42 * scale * 1.22));

  return (
    <div ref={box} className={`relative flex w-full flex-col items-center ${onScreen ? '' : 'fgs-paused'} ${className}`} style={{ '--beat': `${beat || 0.6}s` }}>
      {/* halo atrás do golem: mais forte enquanto ele martela */}
      {!still && <div aria-hidden="true" className={`pointer-events-none absolute left-1/2 top-[38%] aspect-square w-[min(560px,115%)] -translate-x-1/2 -translate-y-1/2 rounded-full blur-[50px] transition-opacity duration-700 ${hot ? 'opacity-100' : 'opacity-45'}`}
        style={{ background: 'radial-gradient(closest-side, rgb(255 122 46 / .16), rgb(232 87 28 / .05) 55%, transparent)' }} />}

      {/* o golem fica numa caixa de altura fixa, apoiado embaixo: trocar de fase não pula o layout */}
      <div className="relative flex w-full items-end justify-center" style={{ height: 43 * scale + 6 }}>
        {/* flash de evolução: só depois de uma troca de fase (flashKey > 0), nunca na montagem */}
        {flashKey > 0 && (
          <span key={`ring-${flashKey}`} aria-hidden="true" className="fgs-ring pointer-events-none absolute bottom-[20%] left-1/2 -ml-[90px] size-[180px] rounded-full opacity-0"
            style={{ background: 'radial-gradient(closest-side, rgb(255 236 200 / .95), rgb(255 150 70 / .55) 45%, transparent 72%)' }} />
        )}
        <motion.div key={flashKey > 0 ? `pop-${flashKey}` : 'still'} className="relative" style={{ width: sp.w * scale, height: sp.h * scale }}
          initial={flashKey > 0 && !reduced ? { scale: 0.82, filter: 'brightness(2.4)' } : false}
          animate={{ scale: 1, filter: 'brightness(1)' }} transition={{ type: 'spring', stiffness: 260, damping: 16 }}>
          <Golem key={golemKey} stage={stage} mix={mix} mood={mood} burst={burst} quiet={quiet} scale={scale} title={title} pose={still ? 'victory' : undefined} />
          {hot && <Sparks key={`${stage}-${mood}-${golemKey}`} stage={stage} scale={scale} beat={beat} />}
        </motion.div>
      </div>

      {/* pedestal: a bigorna da forja, com a borda de cima em brasa */}
      <div className="relative -mt-px" style={{ width: pedW }}>
      <svg aria-hidden="true" viewBox="0 0 400 96" className="block h-auto w-full">
        <defs>
          <linearGradient id="fgs-face" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#2e2d2b" /><stop offset="1" stopColor="#121110" /></linearGradient>
          <linearGradient id="fgs-top" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#b93d12" /><stop offset=".5" stopColor="#ffc98a" /><stop offset="1" stopColor="#b93d12" /></linearGradient>
          <radialGradient id="fgs-heat" cx=".5" cy="0" r=".6"><stop offset="0" stopColor="rgb(255 140 60 / .55)" /><stop offset="1" stopColor="rgb(255 140 60 / 0)" /></radialGradient>
        </defs>
        <path d="M24 4 H376 L360 26 H40 Z" fill="#3a3836" />
        <path d="M40 26 H360 L340 60 H60 Z" fill="url(#fgs-face)" />
        <path d="M60 60 H340 L362 92 H38 Z" fill="#1c1b1a" />
        <rect x="24" y="2" width="352" height="3" rx="1.5" fill={still ? '#5f5a53' : 'url(#fgs-top)'} className={hot ? 'fgs-pulse' : ''} opacity={hot ? 1 : 0.55} />
        {!still && <path d="M24 4 H376 L360 26 H40 Z" fill="url(#fgs-heat)" className={hot ? 'fgs-pulse' : ''} opacity={hot ? 1 : 0.4} />}
        {[70, 330].map((cx) => <circle key={cx} cx={cx} cy="15" r="2.4" fill="#7d7973" />)}
      </svg>
      {/* placa na face do pedestal (faixa de 27% a 62% da altura do desenho) */}
      {plaque !== undefined && (
        <p className="absolute inset-x-[18%] top-[27%] flex h-[35%] items-center justify-center font-mono text-[11px] uppercase tracking-[.18em] text-ember-200/90">
          <span className="truncate">{plaque}</span>
        </p>
      )}
      </div>
    </div>
  );
}
