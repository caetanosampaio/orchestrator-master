import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { AiLogo, Icon, ForgeGlyph } from '../../components/ui/Icon.jsx';
import Marquee from '../../components/ui/Marquee.jsx';
import Smith from '../../components/smith/Smith.jsx';
import { RadioGroup } from '../smith/controls.jsx';
import { useLive } from './useLive.js';

/* Mini-visuais vivos do bento de Recursos. Tudo é desenho em HTML (nada de imagem), anima só na tela e para com movimento reduzido.
   Cor de estado só para estado, e sempre com o texto ao lado. */

const ST = {
  work: { dot: 'dot-work', label: 'executando' },
  wait: { dot: 'dot-wait', label: 'aguardando você' },
  ok: { dot: 'dot-ok', label: 'concluído' },
  err: { dot: 'dot-err', label: 'falha' },
};
const ease = [0.2, 0.8, 0.2, 1];

function State({ s, className = '' }) {
  return (
    <span className={`inline-flex min-w-0 items-center gap-1.5 ${className}`}>
      <span className={`dot ${ST[s].dot}`} aria-hidden="true" />
      <span className="truncate">{ST[s].label}</span>
    </span>
  );
}

/* ------------------------------------------------------------------ Terminais: grade, colunas, linhas, foco */
const LAYOUTS = [
  { value: 'grade', label: 'Grade', grid: 'grid-cols-2 grid-rows-2' },
  { value: 'colunas', label: 'Colunas', grid: 'grid-cols-4 grid-rows-1' },
  { value: 'linhas', label: 'Linhas', grid: 'grid-cols-1 grid-rows-4' },
  { value: 'foco', label: 'Foco', grid: 'grid-cols-[2fr_1fr] grid-rows-3' },
];
const SMITH_MOOD = { work: 'working', wait: 'idle', ok: 'cheer', err: 'idle' };
const PANES = [
  { id: 'm', role: 'Maestro', ai: 'claude', model: 'Opus · Alto', seq: ['work', 'work', 'wait', 'work'], log: ['list_panes · 4 agentes', 'send_task ×3 · pendentes', 'list_tasks · 2 em andamento'] },
  { id: 'a1', smith: true, role: 'Construtor', ai: 'claude', model: 'Sonnet · Médio', seq: ['work', 'work', 'work', 'ok'], log: ['Lendo src/checkout/total.js', 'Criando src/checkout/coupon.js', '$ npm test · 9 passando'] },
  { id: 'a2', role: 'Construtor', ai: 'codex', model: 'modelo da conta · Médio', seq: ['work', 'wait', 'work', 'work'], log: ['Criando test/coupon.test.mjs', 'permitir "npm test"?', '5 passando · commit na a2'] },
  { id: 'r', role: 'Revisor', ai: 'claude', model: 'Sonnet · Médio', seq: ['wait', 'work', 'work', 'ok'], log: ['git diff main...a1 a2', 'Conferindo o limite de uso', '0 bloqueadores · 1 sugestão'] },
];

export function TerminalsMini() {
  const [ref, tick, live] = useLive(2600);
  const [manual, setManual] = useState(null);
  // sozinho, troca de layout a cada dois passos; depois de um clique, fica no escolhido
  const layout = manual ?? LAYOUTS[Math.floor(tick / 2) % LAYOUTS.length].value;
  const L = LAYOUTS.find((l) => l.value === layout);
  return (
    <div ref={ref} className="flex flex-1 flex-col gap-3">
      {/* no desktop, a grade ocupa a altura que sobra no cartão grande (duas linhas do bento) */}
      <div aria-hidden="true" className={`grid h-[268px] gap-2 rounded-xl border border-white/[.06] bg-ink-950/60 p-2 lg:h-auto lg:min-h-[268px] lg:flex-1 ${L.grid}`}>
        {PANES.map((p, i) => {
          const s = p.seq[tick % p.seq.length];
          return (
            <motion.div key={p.id} layout transition={{ type: 'spring', stiffness: 320, damping: 32 }}
              className={`relative min-h-0 min-w-0 overflow-hidden rounded-lg border bg-ink-900/90 p-2.5 ${s === 'wait' ? 'border-st-wait/40' : 'border-white/[.07]'} ${layout === 'foco' && i === 0 ? 'row-span-3' : ''}`}>
              <motion.div layout="position" className="flex flex-col gap-1">
                <p className="flex min-w-0 items-center gap-1.5 text-[12px] font-[560] text-fg">
                  <AiLogo id={p.ai} className="size-3.5" /><span className="truncate">{p.role}</span>
                  <span className="ml-auto hidden truncate font-mono text-[10.5px] font-normal text-fg-4 sm:inline">{p.model}</span>
                </p>
                <State s={s} className="font-mono text-[11px] text-fg-3" />
                <div className="mt-1 space-y-0.5 font-mono text-[11px] text-fg-4">
                  {p.log.slice(0, (tick % 3) + 1).map((l) => <p key={l} className="truncate">{l}</p>)}
                  {s === 'work' && live && <span className="inline-block h-3 w-1.5 translate-y-0.5 bg-fg-3 animate-blink" />}
                </div>
              </motion.div>
              {/* o ferreiro num dos terminais: martela enquanto o construtor trabalha e comemora quando termina */}
              {p.smith && layout !== 'linhas' && (
                <span className="pointer-events-none absolute bottom-1 right-1">
                  <span className={layout === 'grade' ? 'hidden lg:block' : 'hidden'}><Smith stage={3} mood={SMITH_MOOD[s]} scale={2} /></span>
                  <span className={layout === 'grade' ? 'lg:hidden' : ''}><Smith stage={3} mood={SMITH_MOOD[s]} scale={1} /></span>
                </span>
              )}
            </motion.div>
          );
        })}
      </div>
      <RadioGroup label="Layout dos terminais (demonstração)" value={layout} onChange={setManual}
        className="relative grid grid-cols-4 gap-1 rounded-xl border border-white/[.07] bg-ink-950/50 p-1"
        options={LAYOUTS}
        itemClass={(on) => `relative h-8 rounded-lg font-mono text-[12px] transition-colors ${on ? 'text-fg' : 'text-fg-3 hover:text-fg-2'}`}
        renderItem={(o, on) => (
          <>
            {on && <motion.span layoutId="feat-layout-pill" className="absolute inset-0 rounded-lg bg-white/[.08] ring-1 ring-white/10" transition={{ type: 'spring', stiffness: 380, damping: 32 }} />}
            <span className="relative">{o.label}</span>
          </>
        )} />
    </div>
  );
}

/* ------------------------------------------------------------------ Contas e uso: barras enchendo */
const USAGE = [
  { ai: 'claude', label: 'Claude · 5 h', v: 38, step: 3 },
  { ai: 'claude', label: 'Claude · semana', v: 12, step: 1 },
  { ai: 'codex', label: 'Codex · 5 h', v: 21, step: 2 },
];
export function AccountsMini() {
  const [ref, tick, , inView] = useLive(2200);
  return (
    <div ref={ref} aria-hidden="true" className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-1.5">
        {[['claude', 'Pessoal · padrão'], ['claude', 'Trabalho'], ['codex', 'Codex']].map(([ai, t]) => (
          <span key={t} className="inline-flex items-center gap-1.5 rounded-full border border-white/[.08] bg-white/[.03] px-2.5 py-1 text-[11.5px] text-fg-2">
            <AiLogo id={ai} className="size-3.5" />{t}<Icon name="check" className="size-3 text-fg-3" />
          </span>
        ))}
      </div>
      <div className="flex flex-col gap-2.5 rounded-xl border border-white/[.06] bg-ink-950/60 p-3">
        {USAGE.map((u) => {
          const v = inView ? Math.min(92, u.v + (tick % 10) * u.step) : 0;
          return (
            <div key={u.label} className="grid grid-cols-[auto_1fr_auto] items-center gap-2.5 text-[12px]">
              <span className="flex w-[118px] items-center gap-1.5 text-fg-3"><AiLogo id={u.ai} className="size-3.5" />{u.label}</span>
              <span className="h-1.5 overflow-hidden rounded-full bg-white/[.07]">
                <motion.span className="block h-full rounded-full bg-gradient-to-r from-ember-600 to-ember-300" initial={{ width: 0 }} animate={{ width: `${v}%` }} transition={{ duration: 1.1, ease }} />
              </span>
              <span className="w-9 text-right font-mono tabular-nums text-fg-2">{v}%</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ Maestro com MCP: ferramentas acendendo em sequência */
const TOOLS = [
  ['list_panes', 'vê quem está na equipe'],
  ['list_routes', 'consulta quem faz cada tarefa'],
  ['send_task', 'envia, pendente até você aprovar'],
  ['list_tasks', 'cobra o andamento'],
  ['report_done', 'o agente entrega e relata'],
];
export function McpMini() {
  const [ref, tick, live] = useLive(1500);
  const at = live ? tick % TOOLS.length : 2;
  return (
    <div ref={ref} aria-hidden="true" className="rounded-xl border border-white/[.06] bg-ink-950/60 p-3">
      <p className="mb-2.5 flex items-center gap-2 font-mono text-[11px] text-fg-4"><ForgeGlyph className="size-3.5 text-fg-3" />forge · servidor MCP local</p>
      <ol className="relative flex flex-col gap-1.5">
        <span className="absolute bottom-3 left-[7px] top-3 w-px bg-white/10" />
        {TOOLS.map(([t, d], i) => {
          const on = i === at, done = i < at;
          return (
            <li key={t} className="relative flex items-center gap-2.5">
              <span className={`relative z-10 grid size-[15px] place-items-center rounded-full border transition-colors duration-300 ${on ? 'border-ember-300 bg-ember-500/30' : done ? 'border-ember-400/40 bg-ink-800' : 'border-white/15 bg-ink-800'}`}>
                {done && <Icon name="check" className="size-2.5 text-ember-300" />}
              </span>
              <span className={`rounded-md px-1.5 py-0.5 font-mono text-[12px] transition-colors duration-300 ${on ? 'bg-ember-500/15 text-ember-200' : 'text-fg-3'}`}>{t}</span>
              <span className={`truncate text-[11.5px] transition-opacity duration-300 ${on ? 'text-fg-2 opacity-100' : 'text-fg-4 opacity-0 sm:opacity-60'}`}>{d}</span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

/* ------------------------------------------------------------------ Equipes: vagas com IA, modelo e esforço */
const SLOTS = [
  { role: 'Maestro', ai: 'claude', model: 'Opus', eff: 'Alto' },
  { role: 'Construtor', ai: 'codex', model: 'modelo da conta', eff: 'Médio' },
  { role: 'Construtor', ai: 'claude', model: 'Sonnet', eff: 'Médio' },
  { role: 'Revisor', ai: 'claude', model: 'Sonnet', eff: 'Médio' },
];
const TEAMS = ['Web', 'Backend', 'Full stack', 'Bugs', 'Pesquisa', 'Construção', 'Auditoria', 'Dupla', 'Squad', 'Squad de 6'];
export function TeamMini() {
  const [ref, tick, , inView] = useLive(1800);
  const filled = inView ? Math.min(SLOTS.length, (tick % (SLOTS.length + 3)) + 1) : 0;
  return (
    <div ref={ref} aria-hidden="true" className="flex flex-col gap-3">
      <div className="flex flex-col gap-1.5 rounded-xl border border-white/[.06] bg-ink-950/60 p-2.5">
        {SLOTS.map((s, i) => (
          <div key={i} className={`flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-[12px] transition-all duration-500 ${i < filled ? 'border-white/[.08] bg-white/[.03] opacity-100' : 'border-dashed border-white/10 opacity-50'}`}>
            {i < filled ? (
              <>
                <AiLogo id={s.ai} className="size-3.5" />
                <span className="font-[560] text-fg">{s.role}</span>
                <span className="ml-auto truncate font-mono text-[11px] text-fg-3">{s.model} · {s.eff}</span>
              </>
            ) : (
              <span className="flex items-center gap-1.5 font-mono text-[11px] text-fg-4"><Icon name="plus" className="size-3" />vaga {i + 1}</span>
            )}
          </div>
        ))}
      </div>
      <div style={{ '--gap': '.375rem' }}>
        <Marquee duration={28}>
          {TEAMS.map((t) => <span key={t} className="whitespace-nowrap rounded-full border border-white/[.07] px-2.5 py-1 font-mono text-[11px] text-fg-3">{t}</span>)}
        </Marquee>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ Painel Live: o servidor local ao lado dos terminais */
export function LiveMini() {
  const [ref, tick] = useLive(2800);
  const v = tick % 3;
  return (
    <div ref={ref} aria-hidden="true" className="overflow-hidden rounded-xl border border-white/[.07] bg-ink-950/60">
      <div className="flex items-center gap-2 border-b border-white/[.06] px-3 py-2">
        <span className="flex gap-1">{[0, 1, 2].map((i) => <i key={i} className="size-2 rounded-full bg-white/15" />)}</span>
        <span className="flex-1 truncate rounded-md bg-white/[.05] px-2 py-0.5 font-mono text-[11px] text-fg-3">localhost:5173</span>
        <span className="inline-flex items-center gap-1 font-mono text-[10.5px] text-fg-3"><Icon name="refresh" className={`size-3 ${tick ? 'text-ember-300' : ''}`} />ao vivo</span>
      </div>
      <div className="relative space-y-2 p-3">
        <div className="flex items-center justify-between"><i className="h-2 w-12 rounded bg-white/15" /><span className="flex gap-1.5">{[0, 1, 2].map((i) => <i key={i} className="h-1.5 w-6 rounded bg-white/10" />)}</span></div>
        <motion.div key={v} initial={{ opacity: 0.3 }} animate={{ opacity: 1 }} transition={{ duration: 0.6 }} className="space-y-1.5 pt-1">
          <i className="block h-3 w-3/4 rounded bg-white/20" />
          <i className="block h-2 w-1/2 rounded bg-white/10" />
          <i className={`mt-2 block h-4 rounded ${v === 1 ? 'w-20 bg-ember-400/80' : 'w-16 bg-white/25'}`} />
        </motion.div>
        <div className="grid grid-cols-3 gap-1.5 pt-1">{[0, 1, 2].map((i) => <i key={i} className={`h-8 rounded-md ${v === 2 && i === 1 ? 'bg-ember-500/25 ring-1 ring-ember-400/40' : 'bg-white/[.06]'}`} />)}</div>
        <AnimatePresence>
          {tick > 0 && (
            <motion.p key={tick} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.35 }}
              className="absolute bottom-2 right-2 rounded-md border border-white/10 bg-ink-800/95 px-2 py-1 font-mono text-[10.5px] text-fg-2">
              Construtor salvou src/App.jsx · recarregado
            </motion.p>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ Estado em tempo real */
const ROWS = [
  { who: 'Maestro', ai: 'claude', seq: ['work', 'work', 'wait', 'work', 'work'] },
  { who: 'Construtor a1', ai: 'claude', seq: ['work', 'work', 'work', 'ok', 'ok'] },
  { who: 'Construtor a2', ai: 'codex', seq: ['wait', 'work', 'err', 'work', 'ok'] },
  { who: 'Revisor', ai: 'claude', seq: ['ok', 'wait', 'work', 'work', 'work'] },
];
export function StatesMini() {
  const [ref, tick] = useLive(2000);
  const now = ROWS.map((r) => r.seq[tick % r.seq.length]);
  const count = (s) => now.filter((x) => x === s).length;
  return (
    <div ref={ref} aria-hidden="true" className="rounded-xl border border-white/[.06] bg-ink-950/60 p-3">
      <p className="mb-2 font-mono text-[11px] text-fg-4">executando: {count('work')} · aguardando você: {count('wait')} · concluído: {count('ok')}</p>
      <ul className="flex flex-col gap-1">
        {ROWS.map((r, i) => (
          <li key={r.who} className="flex items-center gap-2 rounded-md px-1.5 py-1 text-[12px]">
            <AiLogo id={r.ai} className="size-3.5" />
            <span className="text-fg-2">{r.who}</span>
            <motion.span key={now[i]} initial={{ opacity: 0, x: 6 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.3 }} className="ml-auto">
              <State s={now[i]} className="font-mono text-[11px] text-fg-3" />
            </motion.span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/* ------------------------------------------------------------------ Skills por papel */
const LOADOUTS = [
  { role: 'Construtor', skills: ['implementar-em-passos-pequenos', 'relato-de-conclusao'] },
  { role: 'Revisor', skills: ['revisar-alteracoes', 'relato-de-conclusao'] },
  { role: 'Batedor', skills: ['mapear-codigo'] },
];
export function SkillsMini() {
  const [ref, tick] = useLive(2600);
  const L = LOADOUTS[tick % LOADOUTS.length];
  return (
    <div ref={ref} aria-hidden="true" className="rounded-xl border border-white/[.06] bg-ink-950/60 p-3">
      <div className="flex gap-1">
        {LOADOUTS.map((l) => (
          <span key={l.role} className={`rounded-md px-2 py-1 font-mono text-[11px] transition-colors ${l === L ? 'bg-white/[.08] text-fg' : 'text-fg-4'}`}>{l.role.toLowerCase()}</span>
        ))}
      </div>
      <AnimatePresence mode="wait">
        <motion.div key={L.role} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.25 }} className="mt-2.5 flex flex-wrap gap-1.5">
          {L.skills.map((s) => <span key={s} className="rounded-full border border-ember-400/25 bg-ember-500/[.08] px-2 py-0.5 font-mono text-[11px] text-ember-200">{s}</span>)}
          <span className="rounded-full border border-white/[.08] px-2 py-0.5 font-mono text-[11px] text-fg-3">MCPs</span>
          <span className="rounded-full border border-white/[.08] px-2 py-0.5 font-mono text-[11px] text-fg-3">instrução</span>
        </motion.div>
      </AnimatePresence>
      <p className="mt-2.5 font-mono text-[10.5px] text-fg-4">seu projeto: nenhum arquivo alterado</p>
    </div>
  );
}

/* ------------------------------------------------------------------ Autônomo: desligado por padrão (interativo) */
export function AutoMini() {
  const [on, setOn] = useState(false);
  return (
    <div className="rounded-xl border border-white/[.06] bg-ink-950/60 p-3">
      <div className="flex items-center justify-between gap-3">
        <span id="feat-auto-label" className="text-[13px] text-fg">Modo autônomo <span className="text-fg-4">(demonstração)</span></span>
        <button type="button" role="switch" aria-checked={on} aria-labelledby="feat-auto-label" onClick={() => setOn((x) => !x)}
          className={`relative h-6 w-11 shrink-0 rounded-full border transition-colors duration-300 ${on ? 'border-ember-300/60 bg-ember-500/70' : 'border-white/15 bg-white/[.08]'}`}>
          <motion.span aria-hidden="true" className="absolute top-0.5 size-[18px] rounded-full bg-fg shadow" animate={{ left: on ? 22 : 2 }} transition={{ type: 'spring', stiffness: 500, damping: 32 }} />
        </button>
      </div>
      <p className="mt-1 font-mono text-[11px] text-fg-3">{on ? 'ligado por você' : 'desligado · o padrão'}</p>
      <div className="mt-2.5 flex items-center gap-2 rounded-lg border border-white/[.06] bg-ink-900/80 px-2.5 py-2 text-[12px]" aria-live="polite">
        <span className="font-mono text-fg-4">task_b2</span>
        <span className="truncate text-fg-2">Implementar o cupom</span>
        <State s={on ? 'work' : 'wait'} className="ml-auto font-mono text-[11px] text-fg-3" />
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ Sessões retomadas */
const SESSIONS = [
  { who: 'maestro', cli: 'Claude Code', ai: 'claude' },
  { who: 'construtor-a1', cli: 'Claude Code', ai: 'claude' },
  { who: 'construtor-a2', cli: 'Codex CLI', ai: 'codex' },
  { who: 'revisor', cli: 'Claude Code', ai: 'claude' },
];
export function SessionsMini() {
  const [ref, tick, live] = useLive(900);
  const step = live ? tick % (SESSIONS.length + 5) : SESSIONS.length + 1;
  return (
    <div ref={ref} aria-hidden="true" className="rounded-xl border border-white/[.06] bg-ink-950/60 p-3">
      <p className="mb-2 flex items-center gap-1.5 font-mono text-[11px] text-fg-4">
        <Icon name="history" className="size-3.5" />{step === 0 ? 'reabrindo o FORGE…' : 'loja-api · equipe de ontem'}
      </p>
      <ul className="flex flex-col gap-1">
        {SESSIONS.map((s, i) => {
          const back = step > i;
          return (
            <li key={s.who} className={`flex items-center gap-2 rounded-md px-1.5 py-1 text-[12px] transition-opacity duration-300 ${back ? 'opacity-100' : 'opacity-35'}`}>
              <AiLogo id={s.ai} className="size-3.5" />
              <span className="font-mono text-fg-2">{s.who}</span>
              <span className="truncate text-fg-4">{s.cli}</span>
              <span className="ml-auto inline-flex items-center gap-1 font-mono text-[11px] text-fg-3">
                {back ? <><Icon name="check" className="size-3 text-ember-300" />retomada</> : '…'}
              </span>
            </li>
          );
        })}
      </ul>
      <div className="mt-2 flex gap-1.5">
        <span className="rounded-md border border-white/10 px-2 py-0.5 font-mono text-[11px] text-fg-2">retomar</span>
        <span className="rounded-md border border-white/10 px-2 py-0.5 font-mono text-[11px] text-fg-2">bifurcar</span>
        <span className="self-center font-mono text-[10.5px] text-fg-4">conversas do Claude Code</span>
      </div>
    </div>
  );
}
