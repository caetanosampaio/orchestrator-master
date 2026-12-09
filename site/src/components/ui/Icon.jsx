import React from 'react';
import spriteRaw from '../../sprite.svg?raw';

/** O sprite com os ícones de traço (#i-*). Conteúdo nosso e estático. Monte UMA vez (App). Os logos das IAs ficam em AiLogo.jsx. */
export function Sprite() {
  return <div className="sr-only-svg" aria-hidden="true" dangerouslySetInnerHTML={{ __html: spriteRaw }} />;
}

/** Ícone do sprite: <Icon name="check" />. Tamanho padrão 1em; passe `className="size-5"` para mudar. `title` torna o ícone anunciável; sem ele, é decorativo. */
export function Icon({ name, className = '', title, ...rest }) {
  const sized = /(^|\s)(size-|w-|h-)/.test(className) ? className : `size-[1em] ${className}`;
  return (
    <svg className={`shrink-0 ${sized}`} aria-hidden={title ? undefined : 'true'} role={title ? 'img' : undefined} focusable="false" {...rest}>
      {title && <title>{title}</title>}
      <use href={`#i-${name}`} />
    </svg>
  );
}

/** Marca: só o texto FORGE, em peso forte (sem figura). */
export function Brand({ href = '#topo', label = 'FORGE, início' }) {
  return <a href={href} aria-label={label} className="inline-flex items-center no-underline"><span className="text-[19px] font-[800] tracking-[.1em] text-ink">FORGE</span></a>;
}
