import React from 'react';
import { Birgona } from './Birgona.jsx';
import { SPARK_PATHS } from '../birgona-core.mjs';

/** O mascote do FORGE: a Birgona (ver Birgona.jsx). `size` = largura em pixels; `label` = texto acessível (sem ele, decorativo). */
export function ForgeMascot({ size = 64, label = null, className = '', mood = 'idle' }) {
  return <Birgona size={size} mood={mood} title={label} className={`fm${className ? ` ${className}` : ''}`} />;
}
/** A faísca: a estrela de quatro pontas da logo, que acompanha a Birgona nas ilustrações. */
export function SparkSprite({ size = 22, className = '' }) {
  return (
    <svg className={`fm birgona-spark${className ? ` ${className}` : ''}`} width={size} height={size} viewBox="18.5 8.5 13 13" fill="currentColor" focusable="false" aria-hidden="true">
      <path d={SPARK_PATHS[2]} />
    </svg>
  );
}
/** A cena da introdução: a Birgona com duas faíscas ao lado. */
export function ForgeScene({ size = 120 }) {
  return (
    <span className="fm-scene" aria-hidden="true">
      <SparkSprite size={size * 0.2} className="fm-spark a" /><ForgeMascot size={size} /><SparkSprite size={size * 0.15} className="fm-spark b" />
    </span>
  );
}
