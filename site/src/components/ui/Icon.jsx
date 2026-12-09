import React from 'react';
import Boneco from '../../cast/Boneco.jsx';
import spriteRaw from '../../sprite.svg?raw';

// A marca do site é o ícone do app (client/src/forge-logo.mjs). SVG fixo gerado do código.

/** O sprite com a logo (#logo-paths, #logo-glyph), os logos das IAs e os ícones de traço (#i-*). Conteúdo nosso e estático. Monte UMA vez (App). */
export function Sprite() {
  return <div className="sr-only-svg" aria-hidden="true" dangerouslySetInnerHTML={{ __html: spriteRaw }} />;
}

/** Ids das IAs do catálogo (client/src/provider-catalog.js) -> símbolo do sprite. O Codex usa o logo da OpenAI. */
const AI_SYMBOL = { codex: 'openai' };
export const aiSymbol = (id) => AI_SYMBOL[id] ?? id;

/**
 * Ícone do sprite: <Icon name="check" />. Tamanho padrão 1em (acompanha o texto); passe `className="size-5"` para mudar.
 * O logo da OpenAI é monocromático: em fundo escuro ele herda a cor do texto. `title` torna o ícone anunciável; sem ele, é decorativo.
 */
export function Icon({ name, className = '', title, ...rest }) {
  const sized = /(^|\s)(size-|w-|h-)/.test(className) ? className : `size-[1em] ${className}`;
  return (
    <svg className={`shrink-0 ${sized}`} aria-hidden={title ? undefined : 'true'} role={title ? 'img' : undefined} focusable="false" {...rest}>
      {title && <title>{title}</title>}
      <use href={`#i-${name}`} />
    </svg>
  );
}

/** Logo de IA pelo id do catálogo (claude, codex, gemini...). */
export const AiLogo = ({ id, className = '', title }) => <Icon name={aiSymbol(id)} className={className} title={title} />;

/** Marca: o bonequinho do Claude (o que comanda a turma) + FORGE. */
export function Brand({ href = '#topo', label = 'FORGE, início' }) {
  return (
    <a href={href} aria-label={label} className="group inline-flex items-center gap-2.5 no-underline">
      <Boneco id="claude" size={32} />
      <span className="text-[15px] font-[650] tracking-[.08em] text-ink">FORGE</span>
    </a>
  );
}
