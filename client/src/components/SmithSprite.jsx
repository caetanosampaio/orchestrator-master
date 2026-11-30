import React, { useEffect, useLayoutEffect, useRef } from 'react';
import { playSmith, smithSize, zoomFor } from '../smith-player.js';

/**
 * O ferreiro em PIXEL ART, animado num canvas de fundo transparente (pixel-smith.js desenha cada quadro; smith-player.js roda o relógio). `scale` = pixels de tela por
 * pixel do desenho (inteiro: bordas nítidas). `mood` (smith.js > liveMood), como uma forja que esfria aos poucos:
 *   'working' (gastando tokens): o golpe completo — gira o martelo com um rastro de brasa, bate, as faíscas saltam e quicam no chão; `burst` (os tokens acabaram de
 *     subir) bate mais rápido e com mais faíscas; 'slowing' (parou agora): só termina o golpe que já começou. Em TODO o resto ele fica em pé, com o martelo no chão:
 *   'cheer' (um trabalho terminou): pula com o braço erguido; 'cooling': toma fôlego e sai vapor da barra; 'idle': respira; 'drowsy': cabeceia; 'sleep': cochila, com Zzz.
 * `alert` = um agente espera você: um "!" pisca sobre ele. `quiet` = sem Zzz nem "!". `mini` = só ele, sem a bigorna (a trilha de níveis). `still` = parado.
 */
export default function SmithSprite({ stage = 0, mood = 'idle', burst = false, alert = false, quiet = false, mini = false, still = false, scale = 2, className = '' }) {
  const el = useRef(null), player = useRef(null), props = useRef(null);
  props.current = { stage, mood, burst, alert, quiet, mini, still, zoom: zoomFor(scale) };
  useLayoutEffect(() => { player.current = playSmith(el.current, () => props.current); return () => { player.current.stop(); player.current = null; }; }, []); // layout: já pintado quando aparece (remontar não pisca)
  useEffect(() => { player.current?.refresh(); }, [stage, mood, burst, alert, quiet, mini, still]);
  const { w, h } = smithSize(mini);
  return <canvas ref={el} className={`smith-px${zoomFor(scale) > 1 ? ' soft' : ''} ${className}`.trim()} style={{ width: w * scale, height: h * scale }} aria-hidden="true" />;
}
