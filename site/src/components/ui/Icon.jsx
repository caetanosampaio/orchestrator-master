import React, { useId } from 'react';
import { logoSvg, appIconSvg } from '@forge/forge-logo.mjs';
import spriteRaw from '../../sprite.svg?raw';

// A logo do site é a MESMA do app (client/src/forge-logo.mjs): o recorte "mark" do ferreiro na bigorna. SVGs fixos gerados do código.
const MARK = logoSvg({ variant: 'mark', ink: 'currentColor', stroke: 3 });
const APP_ICON = appIconSvg({ size: 32, platform: 'win' });

/** O sprite com a logo do ferreiro (#logo-paths, #logo-glyph), os logos das IAs e os ícones de traço (#i-*). Conteúdo nosso e estático. Monte UMA vez (App). */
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

/** A marca do app (o ferreiro na bigorna, recorte "mark"), na cor do texto. Usada dentro de ladrilhos de papel e em linhas de texto. */
export function ForgeGlyph({ className = 'size-6' }) {
  return <span aria-hidden="true" className={`inline-block shrink-0 [&>svg]:block [&>svg]:size-full ${className}`} dangerouslySetInnerHTML={{ __html: MARK }} />;
}

/** A logo completa do ferreiro na bigorna. */
export function ForgeSmith({ className = 'size-40', strokeWidth = 1.25 }) {
  return (
    <svg viewBox="4 30 92 54" className={className} aria-hidden="true" focusable="false" style={{ strokeWidth }}>
      <use href="#logo-paths" />
    </svg>
  );
}

/** Marca: o ícone do app (o mesmo do Windows/Mac e da favicon) + FORGE. */
export function Brand({ href = '#topo', label = 'FORGE, início' }) {
  // o SVG tem um clipPath com id fixo: cada marca na página precisa do seu
  const clip = `fx-clip-${useId().replace(/:/g, '')}`, icon = APP_ICON.replaceAll('fx-clip-32-win', clip);
  return (
    <a href={href} aria-label={label} className="group inline-flex items-center gap-2.5 no-underline">
      <span aria-hidden="true" className="block size-8 [&>svg]:size-full" dangerouslySetInnerHTML={{ __html: icon }} />
      <span className="text-[15px] font-[650] tracking-[.08em] text-fg">FORGE</span>
    </a>
  );
}
