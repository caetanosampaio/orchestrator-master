import React, { useEffect, useRef } from 'react';
import { playScene } from './player.js';

/** Pixels de tela por pixel do desenho: acompanha a largura da janela, sempre inteiro (bordas nítidas). */
export const sceneScale = (w) => (w < 640 ? 2 : w < 1900 ? 3 : 4);

/**
 * Uma cena em pixel art que preenche o pai (posicionado). `scene(W, H)` pinta as camadas paradas e devolve `draw(g, t, props)`; quem roda o relógio é player.js.
 * `scale` fixa a escala; sem ela, sceneScale(janela). `label` = texto alternativo; sem ele, a cena é decorativa.
 */
export default function PixelScene({ scene, scale, className = 'absolute inset-0', fps = 14, props = null, label }) {
  const el = useRef(null), live = useRef(props), player = useRef(null);
  live.current = props;
  useEffect(() => { player.current?.refresh(); }, [props]);
  useEffect(() => { player.current = playScene(el.current, el.current.parentElement, scene, { scale: scale ?? sceneScale, fps, read: () => live.current }); return () => { player.current.stop(); player.current = null; }; }, [scene, scale, fps]);
  return <div className={`pointer-events-none overflow-hidden ${className}`} {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })}><canvas ref={el} className="pixel block max-w-none" /></div>;
}
