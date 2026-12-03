import React from 'react';

/**
 * Botões do site:
 *  - `molten` / `primary` / `paper`: a ação principal, branco sólido;
 *  - `ghost`: contorno de 1px;
 *  - `link`: texto sublinhado.
 * Com `href` vira <a>; sem, <button type="button">. `size`: xs | sm | md | lg.
 */
const SIZES = {
  xs: 'h-8 px-3 text-[13px] gap-1.5 rounded-lg',
  sm: 'h-10 px-3.5 text-[14px] gap-2 rounded-lg',
  md: 'h-11 px-5 text-[15px] gap-2 rounded-lg',
  lg: 'h-11 px-5 text-[15px] gap-2.5 rounded-lg',
};
const SOLID = 'bg-paper text-paper-ink font-[550] hover:bg-white/85';
const VARIANTS = {
  molten: SOLID,
  primary: SOLID,
  paper: SOLID,
  ghost: 'border border-white/10 text-fg font-[500] hover:bg-white/[.05]',
  link: 'px-1 py-1 text-[13px] text-fg-3 underline underline-offset-4 decoration-white/25 hover:text-fg',
};

export default function Button({ href, variant = 'molten', size = 'md', className = '', children, ...rest }) {
  const cls = [
    'inline-flex select-none items-center justify-center whitespace-nowrap no-underline',
    'transition-[transform,background-color,border-color,color] duration-200 ease-forge active:translate-y-px',
    'disabled:cursor-not-allowed disabled:opacity-45',
    variant === 'link' ? 'gap-1.5' : SIZES[size] ?? SIZES.md,
    VARIANTS[variant] ?? VARIANTS.molten,
    className,
  ].join(' ');
  return href ? <a href={href} className={cls} {...rest}>{children}</a> : <button type="button" className={cls} {...rest}>{children}</button>;
}
