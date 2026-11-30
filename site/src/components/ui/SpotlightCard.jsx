import React, { useRef } from 'react';

/**
 * Cartão com holofote que segue o mouse (o "spotlight card" do 21st.dev): uma luz neutra e fraca no fundo e no contorno, sob o cursor.
 * Sem mouse (toque) ou com movimento reduzido, fica só o cartão. `as` = tag; `glow` = cor do brilho (CSS).
 */
export default function SpotlightCard({ as: Tag = 'div', glow = 'rgb(255 255 255 / .045)', className = '', children, ...rest }) {
  const ref = useRef(null);
  const onMove = (e) => {
    const el = ref.current; if (!el) return;
    const r = el.getBoundingClientRect();
    el.style.setProperty('--mx', `${e.clientX - r.left}px`);
    el.style.setProperty('--my', `${e.clientY - r.top}px`);
  };
  return (
    <Tag
      ref={ref}
      onPointerMove={onMove}
      style={{ '--glow': glow }}
      className={[
        'group/spot relative overflow-hidden rounded-2xl border border-white/[.08] bg-ink-850/80',
        'shadow-[0_1px_0_rgb(255_255_255/.04)_inset] transition-colors duration-300 hover:border-white/[.14]',
        className,
      ].join(' ')}
      {...rest}
    >
      <span aria-hidden="true" className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-300 group-hover/spot:opacity-100 motion-reduce:hidden"
        style={{ background: 'radial-gradient(420px circle at var(--mx, 50%) var(--my, 0%), var(--glow), transparent 45%)' }} />
      <span aria-hidden="true" className="pointer-events-none absolute inset-0 rounded-[inherit] opacity-0 transition-opacity duration-300 group-hover/spot:opacity-100 motion-reduce:hidden"
        style={{ padding: 1, background: 'radial-gradient(260px circle at var(--mx, 50%) var(--my, 0%), rgb(255 255 255 / .16), transparent 60%)',
          WebkitMask: 'linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0)', WebkitMaskComposite: 'xor', maskComposite: 'exclude' }} />
      <div className="relative">{children}</div>
    </Tag>
  );
}
