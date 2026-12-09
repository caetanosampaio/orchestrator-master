import React from 'react';
import AiLogo from '../components/ui/AiLogo.jsx';
import { Icon } from '../components/ui/Icon.jsx';

/** Glifo de estado do shell: executando (arco girando), aguardando, concluído, falha, parado. */
export function Glyph({ state = 'idle', size = 12 }) {
  const c = { work: 'var(--work)', wait: 'var(--wait)', ok: 'var(--ok)', err: 'var(--err)', idle: 'var(--dim)' }[state] ?? 'var(--dim)';
  return (
    <svg className={`fw-g ${state === 'work' ? 'fw-spin' : ''}`} width={size} height={size} viewBox="0 0 12 12" fill="none" aria-hidden="true">
      {state === 'work' && <><circle cx="6" cy="6" r="4.4" stroke={c} strokeOpacity=".25" strokeWidth="1.4" /><path d="M6 1.6a4.4 4.4 0 0 1 4.4 4.4" stroke={c} strokeWidth="1.4" strokeLinecap="round" /></>}
      {state === 'wait' && <><circle cx="6" cy="6" r="4.4" stroke={c} strokeWidth="1.4" /><circle cx="6" cy="6" r="1.5" fill={c} /></>}
      {state === 'ok' && <path d="M2.2 6.4 4.9 9 9.8 3.2" stroke={c} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />}
      {state === 'err' && <path d="M3 3l6 6M9 3l-6 6" stroke={c} strokeWidth="1.6" strokeLinecap="round" />}
      {state === 'idle' && <circle cx="6" cy="6" r="3.6" stroke={c} strokeWidth="1.3" />}
    </svg>
  );
}
export const Logo = ({ id, size = 14 }) => <AiLogo id={id} size={size} className="text-[#e7e6e2]" />;
export const Chip = ({ tone = '', children, className = '' }) => <span className={`fw-chip ${tone} ${className}`}>{children}</span>;
export const Btn = ({ pri, press, children }) => <span className={`fw-btn ${pri ? 'pri' : ''} ${press ? 'press' : ''}`}>{children}</span>;
export const Stack = ({ ids, size = 16 }) => <span className="inline-flex items-center">{ids.map((id, i) => <span key={id + i} className="grid place-items-center rounded-full border border-[#2a2c2f] bg-[#1b1d1f]" style={{ width: size + 6, height: size + 6, marginLeft: i ? -7 : 0 }}><Logo id={id} size={size - 2} /></span>)}</span>;
export const EFFORT = { low: ['Baixo', 1], medium: ['Médio', 2], high: ['Alto', 3], max: ['Máximo', 4] };
export const EffortBar = ({ effort }) => { const [n, k] = EFFORT[effort]; return <span className="inline-flex items-center gap-1.5"><span className="inline-flex gap-[2px]">{[1, 2, 3, 4].map((i) => <i key={i} style={{ width: 5, height: 9, borderRadius: 1.5, background: i <= k ? 'var(--tx2)' : '#2f3134' }} />)}</span><span className="text-[#85888f]">{n}</span></span>; };

/** Barra de status do rodapé do app: limites por conta (janela de 5 h · semana), executando, terminais em uso, conectado e Live. */
export function StatusBar({ limits, running, used, compact }) {
  return (
    <div className="fw-status">
      {limits.map(([ai, label, a, b, text]) => <span key={ai + label} className="g"><Logo id={ai} size={12} />{!compact && label && <span>{label}</span>}<span className="fw-bar"><i style={{ width: `${a}%` }} /></span><span>{text}</span></span>)}
      <span className="grow" />
      <span className="g"><Glyph state={running ? 'work' : 'idle'} size={11} />{running ? `${running} executando` : 'ocioso'}</span>
      {!compact && <span className="g"><Icon name="grid" className="size-3" />{used}/50</span>}
      <span className="g"><i style={{ width: 6, height: 6, borderRadius: 9, background: 'var(--ok)', display: 'inline-block' }} />{!compact && 'conectado'}</span>
      {!compact && <span className="g"><Icon name="live" className="size-3" />Live</span>}
    </div>
  );
}
