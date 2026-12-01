import React from 'react';
import { glyphTone } from '../forge-shell.js';

/**
 * Glifo de estado em tempo real, em pixel art (o mesmo na sidebar, nas abas, nos terminais, no painel Live e nas missões). Grade de 6x6 blocos, sem meio-tom.
 * A FORMA diz o estado, a cor só reforça: anel de blocos correndo = executando, três blocos piscando = iniciando, sino que toca = aguardando você,
 * check que se desenha = concluído, quadrado vazio = ocioso, x = falha, traço = encerrado.
 * Decorativo: o texto ao lado (ou o aria-label da linha) diz o mesmo. As animações param com "Animações reduzidas" e prefers-reduced-motion (pixel.css, forge.css).
 */
const RING = [[2, 0, 2, 1], [4, 1, 1, 1], [5, 2, 1, 2], [4, 4, 1, 1], [2, 5, 2, 1], [1, 4, 1, 1], [0, 2, 1, 2], [1, 1, 1, 1]]; // oito blocos, no sentido do relógio
const ART = {
  done: [[0, 3, 1, 1], [1, 4, 1, 1], [2, 4, 1, 1], [3, 3, 1, 1], [4, 2, 1, 1], [5, 1, 1, 1]],
  idle: [[1, 1, 4, 1], [1, 2, 1, 2], [4, 2, 1, 2], [1, 4, 4, 1]],
  err: [[0, 0, 1, 1], [1, 1, 1, 1], [2, 2, 2, 2], [4, 1, 1, 1], [5, 0, 1, 1], [1, 4, 1, 1], [0, 5, 1, 1], [4, 4, 1, 1], [5, 5, 1, 1]],
  off: [[1, 3, 4, 1]],
  wait: [[2, 0, 2, 1], [1, 1, 4, 3], [0, 4, 6, 1], [2, 5, 2, 1]],
};
const R = ({ c, cls, i }) => <rect className={cls} x={c[0]} y={c[1]} width={c[2]} height={c[3]} style={i === undefined ? undefined : { '--k': i }} />;

export default function StatusGlyph({ state = 'idle', size = 14, className = '' }) {
  const t = glyphTone(state), px = Math.max(1, Math.round(size / 7)) * 6; // múltiplo de 6: cada bloco ocupa um número inteiro de pixels
  return (
    <span className={`fx-glyph-box${className ? ` ${className}` : ''}`} style={{ width: px, height: px }} aria-hidden="true">
      <svg className={`fx-glyph px-g g-${t}`} width={px} height={px} viewBox="0 0 6 6" shapeRendering="crispEdges" focusable="false">
        {t === 'work' && RING.map((c, i) => <R key={i} c={c} i={i} cls="g-arc" />)}
        {t === 'boot' && [0, 1, 2].map((i) => <R key={i} c={[i * 2, 3, 1, 1]} i={i} cls="g-arc" />)}
        {ART[t]?.map((c, i) => <R key={i} c={c} i={i} cls={t === 'done' ? 'g-check' : t === 'err' ? 'g-x' : t === 'off' ? 'g-dash' : t === 'wait' ? 'g-core' : 'g-ring'} />)}
      </svg>
    </span>
  );
}
