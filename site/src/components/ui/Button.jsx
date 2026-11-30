import React from 'react';

/**
 * Botões do site, sóbrios (sem glow, sem brilho correndo):
 *  - `molten`: a ação principal, creme sólido com texto grafite (o nome ficou do laranja antigo);
 *  - `primary`: o mesmo papel claro;
 *  - `ghost`: vidro com contorno;
 *  - `link`: texto mono sublinhado.
 * Com `href` vira <a>; sem, <button type="button">. `size`: sm | md | lg.
 */
const SIZES = {
  xs: 'h-8 px-3 text-[13px] gap-1.5 rounded-lg',
  sm: 'h-9 px-3.5 text-[14px] gap-2 rounded-lg',
  md: 'h-11 px-5 text-[15px] gap-2 rounded-xl',
  lg: 'h-13 px-7 text-[16px] gap-2.5 rounded-xl',
};
const VARIANTS = {
  molten: 'bg-paper text-paper-ink font-[600] shadow-[inset_0_-1px_0_rgb(0_0_0/.12)] hover:bg-white',
  primary: 'bg-paper text-paper-ink font-[600] shadow-[inset_0_-1px_0_rgb(0_0_0/.12)] hover:bg-white',
  ghost: 'border border-white/[.12] bg-white/[.03] text-fg font-[550] hover:bg-white/[.07] hover:border-white/25',
  link: 'h-auto px-1 py-1 font-mono text-[12px] text-fg-3 underline underline-offset-4 decoration-white/20 hover:text-fg',
};

export default function Button({ href, variant = 'molten', size = 'md', className = '', children, ...rest }) {
  const cls = [
    'inline-flex select-none items-center justify-center whitespace-nowrap no-underline',
    'transition-[transform,box-shadow,background-color,border-color,color] duration-200 ease-forge active:translate-y-px',
    'disabled:cursor-not-allowed disabled:opacity-45 aria-disabled:pointer-events-none aria-disabled:opacity-45',
    variant === 'link' ? '' : SIZES[size],
    VARIANTS[variant],
    className,
  ].join(' ');
  const inner = <span className="relative inline-flex items-center gap-[inherit]">{children}</span>;
  if (href) return <a href={href} className={cls} {...rest}>{inner}</a>;
  return <button type="button" className={cls} {...rest}>{inner}</button>;
}
