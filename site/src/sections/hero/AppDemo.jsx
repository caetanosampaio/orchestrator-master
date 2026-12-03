import React, { useEffect, useRef, useState } from 'react';
import { motion, useInView, useReducedMotion } from 'motion/react';
import { AiLogo, Icon } from '../../components/ui/Icon.jsx';
import Smith from '../../components/smith/Smith.jsx';
import { useAnimPaused } from '../../components/ui/motion.jsx';
import { StateChip, Spinner } from './shared.jsx';
import { PANES, END } from './app-script.js';

/**
 * A janela do FORGE no hero: workspaces à esquerda e a grade de terminais, com o Maestro delegando. O roteiro só anda com
 * a janela na tela, pode ser pausado e recomeça sozinho; com movimento reduzido mostra direto o estado final.
 */
const STEP_MS = 750;
const HOLD = 8; // passos parados no final antes de recomeçar
const KIND = { ok: 'text-st-ok', cmd: 'text-fg', plain: 'text-fg-3', tool: 'text-fg-2', send: 'text-ember-300' };
const LABEL = { idle: 'ocioso', work: 'executando', wait: 'aguardando você', ok: 'concluído' };

const stateOf = (p, t) => {
  if (t < p.start) return 'idle';
  if (p.id === 'maestro') return t >= p.done ? 'wait' : 'work';
  return t >= p.done ? 'ok' : 'work';
};

function Pane({ p, t, hold, className = '' }) {
  const st = stateOf(p, t);
  const lines = p.lines.filter(([at]) => at <= t).slice(p.id === 'maestro' ? -10 : -5);
  const received = p.id !== 'maestro' && t >= p.start && t <= p.start + 1;
  return (
    <div className={`flex min-w-0 flex-col overflow-hidden rounded-xl border bg-ink-950 transition-[border-color,box-shadow] duration-500 ${received ? 'border-ember-300/70' : p.id === 'maestro' ? 'border-ember-300/25' : 'border-white/[.08]'} ${className}`}>
      <div className="flex items-center gap-2 border-b border-white/[.06] bg-white/[.02] px-2.5 py-1.5">
        <AiLogo id={p.ai} className="size-3.5" />
        <span className="truncate text-[12px] font-[600] text-fg">{p.name}</span>
        <span className="shrink-0 font-mono text-[10px] text-fg-4">{p.model}</span>
        <StateChip state={st} label={LABEL[st]} className="ml-auto" />
      </div>
      <div className={`flex min-h-0 flex-1 flex-col justify-end gap-1 overflow-hidden px-2.5 py-2 font-mono text-[11px] leading-[1.5] ${p.id === 'maestro' ? 'lg:justify-start' : ''}`}>
        {!lines.length && <p className="text-fg-4">aguardando tarefa</p>}
        {lines.map(([at, kind, text]) => (
          <motion.p key={at + text} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25 }}
            className={`shrink-0 ${p.id === 'maestro' ? 'break-words' : 'truncate'} ${KIND[kind]}`}>{text}</motion.p>
        ))}
        {st === 'work' && <p className="shrink-0 text-fg-4"><Spinner active hold={hold} /> trabalhando</p>}
      </div>
      <div className="flex items-center gap-2 border-t border-white/[.06] px-2.5 py-1 font-mono text-[10px] text-fg-4">
        <span className="truncate">{p.where}</span>
        <span className="ml-auto shrink-0">{t < p.start ? 'sem consumo' : p.cost}</span>
      </div>
    </div>
  );
}

export default function AppDemo() {
  const reduced = useReducedMotion();
  const ref = useRef(null);
  const inView = useInView(ref, { amount: 0.2 });
  const allPaused = useAnimPaused();
  // com as animações já pausadas na chegada, mostra o resultado em vez de terminais vazios
  const [tick, setTick] = useState(() => (document.documentElement.dataset.anim === 'paused' ? END : 0)), [paused, setPaused] = useState(false);
  // pausar tudo no meio também leva ao resultado, para nenhum terminal ficar parado "aguardando tarefa"
  useEffect(() => { if (allPaused) setTick(END); }, [allPaused]);
  useEffect(() => {
    if (reduced || paused || allPaused || !inView) return undefined;
    const i = setInterval(() => setTick((x) => (x >= END + HOLD ? 0 : x + 1)), STEP_MS);
    return () => clearInterval(i);
  }, [reduced, paused, allPaused, inView]);
  const t = reduced ? END : Math.min(tick, END);
  const working = PANES.filter((p) => stateOf(p, t) === 'work').length;
  const done = t >= PANES[0].done;
  const [maestro, ...agents] = PANES;

  return (
    <figure ref={ref} className={`m-0 ${paused || allPaused || !inView ? 'fx-paused' : ''}`}>
      <figcaption className="sr-only">Demonstração simulada do FORGE: você pede um cupom de desconto, o Maestro divide em 4 tarefas e delega a um batedor, dois construtores e um revisor, que trabalham em terminais lado a lado; no fim o Maestro pergunta se integra na main.</figcaption>
      <div className="pix wood bg-ink-900 text-left">
        <div className="flex h-10 items-center gap-3 border-b border-white/[.06] px-3.5">
          <span className="flex gap-1.5" aria-hidden="true">{[0, 1, 2].map((i) => <i key={i} className="size-2.5 rounded-full bg-white/[.13]" />)}</span>
          <span className="text-[12px] font-[650] tracking-[.1em] text-fg-2">FORGE</span>
          <span className="truncate font-mono text-[11px] text-fg-4">loja-api</span>
          <span className="ml-auto shrink-0 font-mono text-[11px] text-fg-3">{working ? `${working} executando` : done ? 'pronto para integrar' : '5 terminais'}</span>
        </div>

        <div className="flex" aria-hidden="true">
          <div className="hidden w-[176px] shrink-0 flex-col border-r border-white/[.06] p-2.5 font-mono text-[12px] lg:flex">
            <p className="mb-2 px-2 text-[10px] uppercase tracking-[.14em] text-fg-4">Workspaces</p>
            {[['loja-api', done ? 'dot-ok' : 'dot-work', true], ['site', 'dot-ok'], ['app-mobile', 'dot-idle']].map(([n, dot, on]) => (
              <p key={n} className={`flex items-center gap-2 rounded-lg px-2 py-1.5 ${on ? 'bg-white/[.06] text-fg' : 'text-fg-3'}`}><span className={`dot size-1.5 ${dot}`} />{n}</p>
            ))}
            {/* o ferreiro do app, discreto, no rodapé da barra */}
            <div className="-mx-2.5 mt-auto flex justify-center"><Smith stage={4} mood={done ? 'cheer' : working ? 'working' : 'idle'} scale={2} still={reduced || paused || !inView} /></div>
          </div>
          <div className="grid min-w-0 flex-1 gap-2 p-2 sm:grid-cols-2 lg:h-[500px] lg:grid-cols-[1.15fr_1fr_1fr] lg:grid-rows-2">
            <Pane p={maestro} t={t} hold={paused} className="h-[260px] sm:col-span-2 sm:h-[230px] lg:col-span-1 lg:row-span-2 lg:h-auto" />
            {agents.map((p) => <Pane key={p.id} p={p} t={t} hold={paused} className="h-[168px] lg:h-auto lg:min-h-0" />)}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-white/[.06] px-3.5 py-1.5 font-mono text-[11px] text-fg-3">
          <span aria-hidden="true" className="inline-flex items-center gap-1.5"><AiLogo id="claude" className="size-3" />{34 + Math.round(t / 2)}%</span>
          <span aria-hidden="true" className="inline-flex items-center gap-1.5"><AiLogo id="codex" className="size-3" />{18 + Math.round(t / 4)}%</span>
          <span aria-hidden="true" className="hidden text-fg-4 sm:inline">limites das assinaturas</span>
          {!reduced && allPaused && <span className="ml-auto inline-flex min-h-8 items-center text-fg-4">animações pausadas no menu</span>}
          {!reduced && !allPaused && (
            <button type="button" onClick={() => setPaused((v) => !v)} className="ml-auto inline-flex min-h-8 items-center gap-1.5 rounded-md px-2 text-fg-2 hover:bg-white/[.06] hover:text-fg">
              <Icon name={paused ? 'play' : 'clock'} className="size-3.5" />{paused ? 'Retomar demonstração' : 'Pausar demonstração'}
            </button>
          )}
        </div>
      </div>
    </figure>
  );
}
