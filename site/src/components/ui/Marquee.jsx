import React from 'react';
import { useReducedMotion } from 'motion/react';

/**
 * Faixa que corre em loop (duplica o conteúdo). Pausa no hover. Com movimento reduzido não corre: mostra tudo de uma vez,
 * quebrando em linhas e centralizado (parada e cortada, metade dos itens sumiria). `duration` em segundos.
 */
export default function Marquee({ children, duration = 40, reverse = false, className = '' }) {
  const reduced = useReducedMotion();
  if (reduced) {
    return <div className={`flex flex-wrap justify-center gap-[var(--gap,3rem)] px-4 ${className}`}>{children}</div>;
  }
  return (
    <div className={`group/mq mask-fade-x flex overflow-hidden ${className}`} style={{ '--marquee-dur': `${duration}s` }}>
      {[0, 1].map((k) => (
        <div key={k} aria-hidden={k === 1 ? 'true' : undefined}
          className={`flex shrink-0 items-center pr-[var(--gap,3rem)] animate-marquee group-hover/mq:[animation-play-state:paused] ${reverse ? '[animation-direction:reverse]' : ''}`}
          style={{ gap: 'var(--gap, 3rem)' }}>
          {children}
        </div>
      ))}
    </div>
  );
}
