import React, { useEffect, useId, useRef } from 'react';
import { castFor, shades, moodOf, CAST } from './cast.mjs';
import { subscribeLook } from './look.js';

/**
 * Bonequinho de uma IA (cópia de client/src/components/Boneco.jsx, mesmos dados em cast.mjs).
 * Humor pelo estado: parado = respira, pisca; trabalhando = pulinhos; aguardando = balança; concluído = "^^"; falha = "x"; encerrado = dorme.
 * `look`: os olhos seguem o cursor (ou o toque). Decorativo: o texto da página diz tudo.
 */
export default function Boneco({ id, state = 'idle', size = 44, delay = 0, look = false, className = '' }) {
  const c = castFor(id), s = shades(c), mood = moodOf(state);
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, ''), g = `bg${uid}`, hl = `bh${uid}`, clip = `bc${uid}`, grain = `bn${uid}`;
  const ref = useRef(null);
  useEffect(() => (look ? subscribeLook(ref.current) : undefined), [look]);
  const rich = size >= 40 || size === 0; // size 0 = tamanho vem do CSS (grande)
  const style = { '--bnc-d': `${delay}s` };
  const mid = [(c.eyes[0][0] + c.eyes[1][0]) / 2, (c.eyes[0][1] + c.eyes[1][1]) / 2];
  const eye = ([x, y], i) => {
    if (mood === 'done') return <path key={i} d={`M${x - 5.5} ${y + 2} Q${x} ${y - 8} ${x + 5.5} ${y + 2}`} stroke={s.eye} strokeWidth="4.6" strokeLinecap="round" fill="none" />;
    if (mood === 'off') return <path key={i} d={`M${x - 5} ${y + 1} Q${x} ${y + 5} ${x + 5} ${y + 1}`} stroke={s.eye} strokeWidth="3.6" strokeLinecap="round" fill="none" />;
    if (mood === 'err') return <path key={i} d={`M${x - 4} ${y - 4}L${x + 4} ${y + 4}M${x + 4} ${y - 4}L${x - 4} ${y + 4}`} stroke={s.eye} strokeWidth="3.8" strokeLinecap="round" fill="none" />;
    const h = mood === 'work' ? 10 : 17;
    return (
      <g key={i} className="bnc-eye">
        <rect x={x - 3.75} y={y - h / 2} width="7.5" height={h} rx="3.75" fill={s.eye} />
        <circle cx={x + 1.1} cy={y - h / 2 + 3.4} r="1.5" fill="#fff" opacity=".9" />
      </g>
    );
  };
  const dim = size ? { width: size, height: size } : {};
  return (
    <svg ref={ref} className={`bnc m-${mood}${look ? ' look' : ''}${className ? ` ${className}` : ''}`} style={style} {...dim} viewBox="0 0 100 100" focusable="false" aria-hidden="true" data-ai={c.ai || 'outra'}>
      <defs>
        <linearGradient id={g} x1="0.15" y1="0" x2="0.5" y2="1"><stop offset="0" stopColor={s.light} /><stop offset=".55" stopColor={s.base} /><stop offset="1" stopColor={s.dark} /></linearGradient>
        <radialGradient id={hl} cx=".34" cy=".3" r=".34"><stop offset="0" stopColor="#fff" stopOpacity=".55" /><stop offset="1" stopColor="#fff" stopOpacity="0" /></radialGradient>
        <clipPath id={clip}><path d={c.d} /></clipPath>
        {rich && <filter id={grain} x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".85" numOctaves="2" stitchTiles="stitch" /><feColorMatrix values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -1.1 .95" /></filter>}
      </defs>
      <ellipse className="bnc-shadow" cx="50" cy="93" rx="27" ry="3.6" />
      <g transform={`rotate(${c.tilt} 50 90)`}>
        <g className="bnc-body">
          <path d={c.d} fill={`url(#${g})`} />
          <g clipPath={`url(#${clip})`}>
            <path d={c.d} fill="none" stroke={s.dark} strokeWidth="9" opacity=".35" transform="translate(-2 -3)" />
            <rect x="0" y="0" width="100" height="100" fill={`url(#${hl})`} />
            {rich && <rect x="0" y="0" width="100" height="100" filter={`url(#${grain})`} opacity=".16" style={{ mixBlendMode: 'multiply' }} />}
          </g>
          {mood !== 'off' && c.eyes.map(([x, y], i) => <ellipse key={`k${i}`} cx={x + (i ? 5 : -5)} cy={y + 12} rx="5" ry="2.6" fill={s.blush} opacity={mood === 'done' ? 0.55 : 0.3} />)}
          <g className="bnc-track"><g className="bnc-eyes">{c.eyes.map(eye)}</g></g>
          {mood === 'done' && <path d={`M${mid[0] - 5} ${mid[1] + 12} Q${mid[0]} ${mid[1] + 18} ${mid[0] + 5} ${mid[1] + 12}`} stroke={s.eye} strokeWidth="3" strokeLinecap="round" fill="none" />}
          {mood === 'err' && <ellipse cx={mid[0]} cy={mid[1] + 15} rx="3.2" ry="4" fill={s.eye} />}
          {mood === 'work' && <path d={`M${mid[0] - 3} ${mid[1] + 13}h6`} stroke={s.eye} strokeWidth="2.8" strokeLinecap="round" />}
        </g>
      </g>
    </svg>
  );
}

/** Uma fila de bonecos (todas as IAs ou as `ids`), cada um com um pequeno atraso para a turma se mexer em onda. */
export function CastRow({ state = 'idle', size = 44, ids = null, step = 0.09, className = '' }) {
  const list = ids ?? CAST.map((c) => c.ai);
  return <span className={`bnc-row${className ? ` ${className}` : ''}`} aria-hidden="true">{list.map((id, i) => <Boneco key={id} id={id} state={state} size={size} delay={i * step} />)}</span>;
}
