import React from 'react';

/** Botões do site: `primary` (tinta sólida), `ghost` (contorno), `link`. Com `href` vira <a>; sem, <button type="button">. */
const SIZES = { sm: 'h-10 px-4 text-[14px] gap-2', md: 'h-12 px-5 text-[16px] gap-2', lg: 'h-14 px-6 text-[17px] gap-2.5' };
const VARIANTS = {
  primary: 'bg-ink text-bg font-[580] hover:bg-ink-2',
  ghost: 'border border-ink/80 text-ink font-[560] hover:bg-ink hover:text-bg',
};

export default function Button({ href, variant = 'primary', size = 'md', className = '', children, ...rest }) {
  const cls = ['inline-flex select-none items-center justify-center whitespace-nowrap rounded-xl no-underline transition-[transform,background-color,color] duration-200 ease-forge active:translate-y-px disabled:opacity-45', SIZES[size] ?? SIZES.md, VARIANTS[variant] ?? VARIANTS.primary, className].join(' ');
  return href ? <a href={href} className={cls} {...rest}>{children}</a> : <button type="button" className={cls} {...rest}>{children}</button>;
}
