import React from 'react';

/**
 * Fundo de seção, sóbrio: uma luz neutra e fraca no alto e a grade com máscara radial só no hero e em "grid" (sem aurora colorida nem brilho de forja).
 * `variant`: 'hero' (luz um pouco mais presente), 'soft' (seções comuns), 'grid' (só a grade). Puramente decorativo.
 */
export default function Backdrop({ variant = 'soft', className = '' }) {
  return (
    <div aria-hidden="true" className={`pointer-events-none absolute inset-0 overflow-hidden ${className}`}>
      {variant !== 'grid' && (
        <div className="absolute -top-[35%] left-1/2 h-[75%] w-[80%] -translate-x-1/2 rounded-full blur-[120px]"
          style={{ background: `radial-gradient(closest-side, rgb(239 235 226 / ${variant === 'hero' ? '.07' : '.035'}), transparent)` }} />
      )}
      {variant !== 'soft' && <div className={`absolute inset-0 bg-grid ${variant === 'hero' ? 'opacity-35' : 'opacity-25'}`}
        style={{ maskImage: 'radial-gradient(ellipse 70% 60% at 50% 30%, #000 15%, transparent 72%)', WebkitMaskImage: 'radial-gradient(ellipse 70% 60% at 50% 30%, #000 15%, transparent 72%)' }} />}
    </div>
  );
}
