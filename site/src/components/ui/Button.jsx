import React from 'react';

/**
 * Botões de pixel: contorno em degraus, chanfro claro em cima e escuro embaixo; ao apertar, afundam.
 *  - `molten` / `primary`: a ação principal, ouro;
 *  - `ghost`: índigo com fio claro;
 *  - `paper`: pergaminho (sobre cenas claras).
 * Com `href` vira <a>; sem, <button type="button">. `size`: xs | sm | md | lg.
 */
const SIZES = {
  xs: 'h-9 px-3 text-[20px] gap-1.5',
  sm: 'h-11 px-4 text-[23px] gap-2',
  md: 'h-13 px-5 text-[26px] gap-2',
  lg: 'h-15 px-6 text-[29px] gap-3',
};
const EDGE = '0 -3px 0 0 #140d26, 0 3px 0 0 #140d26, -3px 0 0 0 #140d26, 3px 0 0 0 #140d26';
const VARIANTS = {
  molten: ['bg-[#ffb83d] text-[#2a0f2e] hover:bg-[#ffcb63]', 'inset 0 3px 0 0 #fff0ae, inset 0 -5px 0 0 #d96f3a'],
  ghost: ['bg-[#33246e] text-[#fff6e0] hover:bg-[#43308a]', 'inset 0 3px 0 0 #7a5fc4, inset 0 -5px 0 0 #1f1650'],
  paper: ['bg-[#fff1d0] text-[#2a0f2e] hover:bg-[#fffaea]', 'inset 0 3px 0 0 #ffffff, inset 0 -5px 0 0 #d9b276'],
};
VARIANTS.primary = VARIANTS.molten;

export default function Button({ href, variant = 'molten', size = 'md', className = '', style, children, ...rest }) {
  const [look, bevel] = VARIANTS[variant] ?? VARIANTS.molten;
  const cls = [
    'm-[3px] inline-flex select-none items-center justify-center whitespace-nowrap pb-[3px] font-pixel font-[600] no-underline',
    'active:translate-y-[3px] disabled:cursor-not-allowed disabled:opacity-50', SIZES[size], look, className,
  ].join(' ');
  const props = { className: cls, style: { boxShadow: `${EDGE}, ${bevel}`, ...style }, ...rest };
  return href ? <a href={href} {...props}>{children}</a> : <button type="button" {...props}>{children}</button>;
}
