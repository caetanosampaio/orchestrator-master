import React, { useState } from 'react';
import { AiLogo, Icon } from '../../components/ui/Icon.jsx';
import { useLive } from '../features/useLive.js';
import { Chip, Meter, Pills, ROLE, ROLE_COLOR } from './ui.jsx';

/** Os painéis vivos das salas da guilda, embaixo de cada vinheta. */
const Box = React.forwardRef(function Box({ children, className = '' }, ref) { return <div ref={ref} className={`dark-scope border-[3px] border-[#3a2d70] bg-ink-950 p-3 text-[13px] ${className}`}>{children}</div>; });

const ACC = [['claude', 'Pessoal', 38, 12], ['claude', 'Trabalho', 74, 46], ['codex', 'Este computador', 21, 33]];
/** Os limites de cada conta: a janela de 5 h e a semana. */
export function AccountsDemo() {
  const [ref, tick] = useLive(1400);
  return <Box ref={ref}><ul className="flex flex-col gap-3">{ACC.map(([ai, n, a, b], i) => { const p = Math.min(97, a + (tick % 16)); return <li key={n}><p className="flex items-center gap-2 text-fg"><AiLogo id={ai} className="size-4" />{n}{i === 0 && <Chip>padrão</Chip>}</p><p className="mt-1 grid grid-cols-[52px_auto_1fr] items-center gap-2 text-[12px] text-fg-3"><span>5 h</span><Meter pct={p} /><span className="tabular-nums text-fg-2">{p}%</span><span>semana</span><Meter pct={b} /><span className="tabular-nums text-fg-2">{b}%</span></p></li>; })}</ul></Box>;
}

/** Skills por papel. */
const LOAD = { builder: ['implementar-em-passos-pequenos', 'design-de-interface', 'relato-de-conclusao'], reviewer: ['revisar-alteracoes', 'relato-de-conclusao', 'qualidade-e-testes'], scout: ['mapear-codigo', 'relato-de-conclusao'], maestro: ['delegar-com-clareza', 'cobrar-e-integrar', 'orquestrar-briefing'] };
export function SkillsDemo() {
  const [r, setR] = useState('builder');
  return <Box><Pills label="Papel" value={r} options={[['builder', 'Construtor'], ['reviewer', 'Revisor'], ['scout', 'Batedor'], ['maestro', 'Maestro']].map(([id, label]) => ({ id, label }))} onChange={setR} /><p className="mt-2.5 flex min-h-[70px] flex-wrap content-start gap-1">{LOAD[r].map((s) => <Chip key={s} tone="border-[#2aa5c9] text-[#8ff0f0]">{s}</Chip>)}</p><p className="mt-1 text-[12px] text-fg-3">No seu projeto: nenhum arquivo alterado.</p></Box>;
}

/** Sessões: a equipe de ontem reabrindo. */
const SES = [['maestro', 'claude', 'retomada'], ['construtor-a1', 'claude', 'retomada'], ['construtor-a2', 'codex', 'terminal novo'], ['revisor', 'claude', 'retomada']];
export function SessionsDemo() {
  const [ref, tick, live] = useLive(800), step = live ? tick % 11 : 9;
  return <Box ref={ref}><p className="flex items-center gap-1.5 text-fg-3"><Icon name="history" className="size-3.5" />{step === 0 ? 'reabrindo o FORGE…' : 'loja-api · equipe de ontem'}</p><ul className="mt-2 flex flex-col gap-1.5">{SES.map(([n, ai, how], i) => <li key={n} className={`flex items-center gap-2 ${step > i ? '' : 'opacity-35'}`}><AiLogo id={ai} className="size-3.5" /><span className="text-fg">{n}</span><span className={`ml-auto text-[12px] ${step > i ? 'text-st-ok' : 'text-fg-4'}`}>{step > i ? how : '…'}</span></li>)}</ul></Box>;
}

/** O que está mudando agora no projeto, por agente. */
const CH = [['construtor-a1', 'claude', 'src/checkout/coupon.ts', '+48'], ['construtor-a2', 'codex', 'test/coupon.test.ts', '+61'], ['construtor-a3', 'cursor', 'src/pages/Cart.tsx', '+17 -3'], ['construtor-a1', 'claude', 'src/checkout/total.ts', '+6 -2']];
export function LiveDemo() {
  const [ref, tick, live] = useLive(1300), n = live ? 1 + (tick % CH.length) : CH.length;
  return <Box ref={ref}><p className="flex items-center gap-2 text-fg-3"><span className="dot dot-ok" aria-hidden="true" />localhost:5173<span className="ml-auto">{n} {n === 1 ? 'arquivo' : 'arquivos'}</span></p><ul className="mt-2 flex min-h-[112px] flex-col gap-1.5">{CH.slice(0, n).map(([w, ai, f, d], i) => <li key={i} className="flex items-center gap-2"><AiLogo id={ai} className="size-3.5 shrink-0" /><span className="min-w-0 flex-1 truncate font-mono text-[12px] text-fg" title={w}>{f}</span><span className="font-mono text-[12px] text-[#7fe0a4]">{d}</span></li>)}</ul></Box>;
}

/** Atividade de tokens por dia e por IA (Início do app), em blocos. */
const WEEKS = 18, lvl = (w, d, k) => { const x = Math.sin(w * 12.9898 + d * 78.233 + k * 37.7) * 43758.5453, r = x - Math.floor(x); return d === 0 || d === 6 ? (r > 0.72 ? 1 : 0) : Math.min(4, Math.floor(r * (2.4 + (w / WEEKS) * 2.8))); };
const TONES = ['#2c2258', '#6b2c56', '#c25a4c', '#ff9f46', '#ffe08a'], SETS = [['all', 'Todas'], ['claude', 'Claude'], ['codex', 'Codex']];
export function ActivityDemo() {
  const [ai, setAi] = useState('all'), k = SETS.findIndex(([id]) => id === ai);
  const cells = Array.from({ length: WEEKS * 7 }, (_, i) => lvl(Math.floor(i / 7), i % 7, k)), total = cells.reduce((a, v) => a + v * v * 11300, 0);
  return (
    <div className="dark-scope flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3"><p><b className="font-pixel text-[46px] font-[400] leading-none text-fg">{(total / 1e6).toFixed(1).replace('.', ',')} mi</b><span className="ml-2 text-[14px] text-fg-2">tokens em {WEEKS} semanas (entrada e saída, sem cache)</span></p><Pills label="Filtrar por IA" value={ai} options={SETS.map(([id, label]) => ({ id, label, ai: id === 'all' ? undefined : id }))} onChange={setAi} /></div>
      <div role="img" aria-label="Calendário de atividade de exemplo: mais tokens nos dias úteis e nas semanas recentes" className="grid grid-flow-col gap-[3px]" style={{ gridTemplateRows: 'repeat(7, minmax(0, 1fr))', gridTemplateColumns: `repeat(${WEEKS}, minmax(0, 1fr))` }}>{cells.map((v, i) => <i key={i} className="aspect-[2/1]" style={{ background: TONES[v] }} />)}</div>
      <p className="flex items-center gap-2 text-[13px] text-fg-3">menos{TONES.map((c) => <i key={c} className="size-3" style={{ background: c }} />)}mais<span className="ml-auto">dados de exemplo</span></p>
    </div>
  );
}

/** Squads de fábrica (client/src/team-view.js > PRESETS): um clique abre o que falta, sem encerrar ninguém. */
const SQ = { Dupla: ['builder', 'reviewer'], Squad: ['maestro', 'builder', 'builder', 'reviewer'], 'Squad de 6': ['maestro', 'scout', 'builder', 'builder', 'builder', 'reviewer'] };
export function SquadDemo() {
  const [k, setK] = useState('Squad de 6'), [ref, tick, live] = useLive(900), n = SQ[k].length, on = live ? tick % (n + 4) : n;
  return <Box ref={ref}><Pills label="Squad" value={k} options={Object.keys(SQ).map((x) => ({ id: x, label: x }))} onChange={setK} /><ul className="mt-3 grid min-h-[132px] content-start gap-1.5 sm:grid-cols-2">{SQ[k].map((r, i) => <li key={i} className={`flex items-center gap-2 border-2 px-2 py-1.5 ${on > i ? 'border-[#3a2d70]' : 'border-dashed border-[#2c2258] opacity-50'}`}><i aria-hidden="true" className="size-3" style={{ background: ROLE_COLOR[r] }} /><span className="text-fg">{ROLE[r]}</span><span className={`ml-auto text-[12px] ${on > i ? 'text-st-ok' : 'text-fg-4'}`}>{on > i ? 'aberto' : 'vaga'}</span></li>)}</ul></Box>;
}
