import React, { useId, useLayoutEffect, useRef } from 'react';
import { CAST, castFor, shades } from '../../cast.mjs';
import { BOT_COLORS, growHeight, ringCell } from '../../bots-view.js';
import { Icon } from '../ui.jsx';
import ModelSwitch from '../chat/ModelSwitch.jsx';

const PATHS = {
  pin: 'M9 4h6l-1 6 3 3H7l3-3zM12 13v7',
  bell: 'M6 16v-5a6 6 0 0 1 12 0v5l1.5 2h-15zM10 21h4',
  eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
  shield: 'M12 3l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6z',
  gauge: 'M4 18a8 8 0 1 1 16 0M12 18l4-5',
  chevR: 'M9 6l6 6-6 6',
  doc: 'M7 3h8l4 4v14H7zM15 3v4h4M10 12h6M10 16h6',
  folder: 'M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z',
  dot: 'M12 17a5 5 0 1 0 0-10 5 5 0 0 0 0 10z',
};
/** Ícone do menu do bot: os poucos que o `Icon` do app não tem (fixar, sino, olho, ponto) e os demais dele. */
export function BIcon({ name, size = 15 }) {
  if (!PATHS[name]) return <Icon name={name} size={size} />;
  return <svg className="px-ico ico" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false"><path d={PATHS[name]} /></svg>;
}

/**
 * Boneco do elenco (cast.mjs) na cor ESCOLHIDA para o bot (a do elenco é só o padrão): mesma forma, degradê e olhos do Boneco.jsx, parado e sem animação
 * (a lista tem vários e o movimento ficaria ruidoso). Decorativo.
 */
export function BotBoneco({ cast, color, size = 40, live = false, hop = false }) {
  const c = { ...castFor(cast), ...(color ? { color } : {}) }, s = shades(c), uid = useId().replace(/[^a-zA-Z0-9_-]/g, ''), g = `bt${uid}`, hl = `bth${uid}`, clip = `btc${uid}`;
  return (
    <svg className={`bt-boneco${live ? ' live' : ''}${hop ? ' hop' : ''}`} width={size} height={size} viewBox="0 0 100 100" focusable="false" aria-hidden="true">
      <defs>
        <linearGradient id={g} x1="0.15" y1="0" x2="0.5" y2="1"><stop offset="0" style={{ stopColor: s.light }} /><stop offset=".55" style={{ stopColor: s.base }} /><stop offset="1" style={{ stopColor: s.dark }} /></linearGradient>
        <radialGradient id={hl} cx=".34" cy=".3" r=".34"><stop offset="0" stopColor="#fff" stopOpacity=".5" /><stop offset="1" stopColor="#fff" stopOpacity="0" /></radialGradient>
        <clipPath id={clip}><path d={c.d} /></clipPath>
      </defs>
      <g transform={`rotate(${c.tilt} 50 90)`}>
        <path d={c.d} fill={`url(#${g})`} />
        <g clipPath={`url(#${clip})`}><path d={c.d} fill="none" stroke={s.dark} strokeWidth="9" opacity=".35" transform="translate(-2 -3)" style={{ stroke: s.dark }} /><rect width="100" height="100" fill={`url(#${hl})`} /></g>
        <g className="bt-eyes">{c.eyes.map(([x, y], i) => <rect key={i} x={x - 3.75} y={y - 8.5} width="7.5" height="17" rx="3.75" style={{ fill: s.eye }} />)}</g>
      </g>
    </svg>
  );
}

/** Escolha do boneco (fila do elenco) e da cor (grade): botões de rádio, o escolhido marcado. */
export function AvatarPicker({ cast, color, onCast, onColor, size = 30, cols = 9 }) {
  const cell = ringCell(Math.max(0, BOT_COLORS.indexOf(color)), cols);
  return (
    <div className="bt-pick">
      <div className="bt-colors" role="radiogroup" aria-label="Cor" style={{ '--cols': cols }}>
        <i className="bt-ring" aria-hidden="true" style={{ '--cx': cell.col, '--cy': cell.row }} />
        {BOT_COLORS.map((c) => <button key={c} type="button" role="radio" aria-checked={c === color} aria-label={`Cor ${c}`} className={`bt-color${c === color ? ' on' : ''}`} style={{ '--c': c }} onClick={() => onColor(c)} />)}
      </div>
      <div className="bt-casts" role="radiogroup" aria-label="Boneco">
        {CAST.map((c) => <button key={c.ai} type="button" role="radio" aria-checked={c.ai === cast} aria-label={`Boneco ${c.ai}`} className={`bt-cast${c.ai === cast ? ' on' : ''}`} onClick={() => onCast(c.ai)}><BotBoneco cast={c.ai} color={color} size={size} /></button>)}
      </div>
    </div>
  );
}

/**
 * Cérebro do bot: a IA (lista do servidor) e, ao lado, o MESMO seletor de modelo e esforço do chat (ModelSwitch em modo "pick":
 * "Padrão" deixa a CLI decidir). `options` = modelos/esforços da IA escolhida (slotOptions), ou null quando o servidor não informa.
 */
export function BrainPicker({ draft, providers, options, onProvider, onPick }) {
  const id = useId(), list = providers.length ? providers : [{ id: draft.provider, label: draft.provider }];
  const cur = list.find((p) => p.id === draft.provider) ?? { id: draft.provider, label: draft.provider };
  return (
    <div className="bt-brain">
      {list.length > 1 && (
        <label className="bt-row" htmlFor={id}><span>IA</span>
          <select id={id} value={draft.provider} onChange={(e) => onProvider(e.target.value)}>
            {list.map((p) => <option key={p.id} value={p.id}>{p.label || p.id}</option>)}
            {!list.some((p) => p.id === draft.provider) && <option value={draft.provider}>{draft.provider}</option>}
          </select>
        </label>
      )}
      <div className="bt-row"><span>Modelo</span><ModelSwitch mode="pick" provider={cur.id} providerLabel={cur.label} model={draft.model} effort={draft.effort} options={options} onSwitch={onPick} /></div>
    </div>
  );
}

/** Campo de texto que cresce com o conteúdo (até `max` px; passando disso rola sem barra visível). */
export function GrowText({ value, min = 72, max = 240, ...rest }) {
  const ref = useRef(null);
  useLayoutEffect(() => { const el = ref.current; if (!el) return; el.style.height = 'auto'; el.style.height = `${growHeight(el.scrollHeight + 2, min, max)}px`; el.style.overflowY = el.scrollHeight + 2 > max ? 'auto' : 'hidden'; }, [value, min, max]);
  return <textarea ref={ref} value={value} {...rest} />;
}
