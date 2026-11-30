import React, { memo, useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { AnimatePresence, motion, useInView, useReducedMotion } from 'motion/react';
import { AiLogo, Icon } from '../../components/ui/Icon.jsx';
import Button from '../../components/ui/Button.jsx';
import Golem, { STAGES, MOOD_LABEL, alloyOf } from '../../components/golem/Golem.jsx';
import { STATE_META, StateChip, TokenCount, Spinner, relRect, beamBetween } from './shared.jsx';
import { heroScript } from './script.js';

/**
 * Janela simulada do FORGE (a peça central do hero): barra lateral com o golem de liga, abas, 4 terminais com saída digitada por
 * roteiro, feixes do Maestro até os agentes quando ele envia tarefas, aprovação clicável e barra de status com o uso das assinaturas.
 * O roteiro (script.js) só anda com a janela na tela; com movimento reduzido mostra direto o estado final.
 */
const PANES = [
  { id: 'maestro', role: 'Maestro', ai: 'claude', model: 'Opus', foot: 'Opus · esforço Alto' },
  { id: 'builder', role: 'Construtor', ai: 'codex', model: 'modelo da conta', foot: 'forge/construtor-a1' },
  { id: 'scout', role: 'Batedor', ai: 'claude', model: 'Haiku', foot: 'somente leitura' },
  { id: 'review', role: 'Revisor', ai: 'claude', model: 'Sonnet', foot: 'Sonnet' },
];
const IDS = PANES.map((p) => p.id);
const MIX = [{ id: 'claude', tokens: 70 }, { id: 'codex', tokens: 30 }];
const ALLOY = alloyOf(MIX).name;
const STAGE = 4;
const CANCEL = Symbol('cancel');
const HEX = { ember: '#ffa057', emberHi: '#ffe2b8', ok: '#4fbf7f', okHi: '#c9f5da' };

const blank = () => ({ state: 'idle', task: '', tokens: 0, lines: [], hit: 0 });
const init = () => ({ panes: Object.fromEntries(IDS.map((id) => [id, blank()])), approving: false, beams: [] });

function reducer(s, a) {
  const P = (id, fn) => ({ ...s, panes: { ...s.panes, [id]: fn(s.panes[id]) } });
  switch (a.t) {
    case 'reset': return init();
    case 'line': return P(a.id, (p) => ({ ...p, lines: [...p.lines, a.line].slice(-12) }));
    case 'type': return P(a.id, (p) => ({ ...p, lines: p.lines.map((l) => (l.k === a.k ? { ...l, text: a.text } : l)) }));
    case 'clear': return P(a.id, (p) => ({ ...p, lines: [] }));
    case 'state': return P(a.id, (p) => ({ ...p, state: a.st }));
    case 'task': return P(a.id, (p) => ({ ...p, task: a.task }));
    case 'tok': return P(a.id, (p) => ({ ...p, tokens: p.tokens + a.n }));
    case 'hit': return P(a.id, (p) => ({ ...p, hit: p.hit + 1 }));
    case 'approve': return { ...s, approving: a.on };
    case 'beam+': return { ...s, beams: [...s.beams, a.beam] };
    case 'beam-': return { ...s, beams: s.beams.filter((b) => b.id !== a.id) };
    default: return s;
  }
}

const GLOBAL_LABEL = { wait: 'aguardando você', work: 'forjando', ok: 'entregue', idle: 'parado' };
function summarize(panes) {
  const list = IDS.map((id) => panes[id].state);
  const c = (st) => list.filter((x) => x === st).length;
  const g = c('wait') ? 'wait' : c('work') ? 'work' : list.every((x) => x === 'ok') ? 'ok' : 'idle';
  const parts = [`${list.length} agentes`];
  if (c('work')) parts.push(`${c('work')} executando`);
  if (c('wait')) parts.push(`${c('wait')} aguardando você`);
  if (c('ok')) parts.push(`${c('ok')} concluído${c('ok') > 1 ? 's' : ''}`);
  return { g, work: c('work'), text: parts.join(' · ') };
}

/** Humor do golem como no app: martela com agentes trabalhando, diminui o ritmo ao parar, comemora na entrega e depois esfria. */
function useGolemMood(working, delivered) {
  const [mood, setMood] = useState('idle');
  useEffect(() => {
    if (delivered) { setMood('cheer'); const t = setTimeout(() => setMood('cooling'), 4000); return () => clearTimeout(t); }
    if (working) { setMood('working'); return undefined; }
    setMood((m) => (m === 'working' || m === 'slowing' ? 'slowing' : 'idle'));
    const t = setTimeout(() => setMood('idle'), 2500);
    return () => clearTimeout(t);
  }, [working, delivered]);
  return mood;
}

const KIND = { user: 'text-fg', ok: 'text-st-ok', wait: 'text-st-wait', dim: 'text-fg-4', cmd: 'text-ember-300', plain: 'text-fg-2' };

function Line({ l, live, caret }) {
  const anim = { initial: { opacity: 0, y: 4 }, animate: { opacity: 1, y: 0 }, transition: { duration: 0.22 } };
  if (l.kind === 'tool') {
    const [verb, ...rest] = l.text.split(' ');
    return (
      <motion.p {...anim} className="shrink-0 truncate whitespace-pre">
        <Spinner active={live} /> <b className="font-[600] text-fg">{verb}</b><span className="text-fg-3"> {rest.join(' ')}</span>
      </motion.p>
    );
  }
  return (
    <motion.p {...anim} className={`shrink-0 truncate whitespace-pre ${KIND[l.kind] ?? KIND.plain}`}>
      {l.text}{caret && <span aria-hidden="true" className="ml-px inline-block h-[1.05em] w-[.55em] translate-y-[2px] animate-blink bg-ember-300/90" />}
    </motion.p>
  );
}

const Pane = memo(function Pane({ meta, p, approving = false, onApprove, reduced, paneRef, className }) {
  const working = p.state === 'work';
  const last = p.lines[p.lines.length - 1];
  const border = p.state === 'idle' ? 'border-white/[.08]' : STATE_META[p.state].border;
  return (
    <article ref={paneRef} aria-label={`${meta.role}, ${STATE_META[p.state].label}`}
      className={`relative h-[208px] min-w-0 flex-col overflow-hidden rounded-lg border bg-ink-950/80 transition-colors duration-500 sm:h-[218px] lg:h-[242px] ${border} ${className}`}>
      {working && <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-st-work to-transparent" />}
      <header className="flex items-center gap-2 border-b border-white/[.06] px-2.5 py-1.5">
        <AiLogo id={meta.ai} className="size-3.5" />
        <span className="text-[12px] font-[600] text-fg">{meta.role}</span>
        <span className="hidden font-mono text-[10.5px] text-fg-4 xl:inline">{meta.model}</span>
        {p.task && <span className="rounded bg-white/[.06] px-1.5 font-mono text-[10.5px] text-fg-3">{p.task}</span>}
        <StateChip state={p.state} className="ml-auto" />
      </header>
      <div aria-live="off" className="flex min-h-0 flex-1 flex-col justify-end gap-[3px] overflow-hidden px-2.5 py-2 font-mono text-[11px] leading-[1.45]">
        {p.lines.map((l) => (
          <Line key={l.k} l={l} live={working && l === last} caret={working && l === last && (l.kind === 'user' || l.kind === 'cmd')} />
        ))}
      </div>
      <AnimatePresence>
        {approving && (
          <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 8 }}
            className="mx-2 mb-2 flex items-center gap-2 rounded-lg border border-st-wait/40 bg-st-wait/[.08] px-2.5 py-1.5">
            <span className="dot dot-wait" aria-hidden="true" />
            <span className="min-w-0 text-[12px] leading-tight text-fg">3 tarefas pendentes<span className="block font-mono text-[10px] text-fg-3">na demonstração, segue sozinha</span></span>
            <Button size="xs" variant="molten" className="ml-auto" onClick={onApprove}>Aprovar</Button>
          </motion.div>
        )}
      </AnimatePresence>
      <footer className="flex items-center gap-1 truncate border-t border-white/[.06] px-2.5 py-1 font-mono text-[10.5px] text-fg-4">
        <TokenCount value={p.tokens} reduced={reduced} className="text-fg-3" /> tokens · {meta.foot}
      </footer>
      {p.hit > 0 && !reduced && (
        <motion.span key={p.hit} aria-hidden="true" initial={{ opacity: 1 }} animate={{ opacity: 0 }} transition={{ duration: 0.8 }}
          className="pointer-events-none absolute inset-0 rounded-lg ring-1 ring-white/25" />
      )}
    </article>
  );
});

/** Feixe de um terminal ao outro: desenha do remetente ao destino e acende o ponto de chegada (o "animated beam"). */
function Beam({ b }) {
  const ok = b.kind === 'ok';
  const c = ok ? HEX.ok : HEX.ember, hi = ok ? HEX.okHi : HEX.emberHi, gid = `hb-${b.id}`;
  const draw = { initial: { pathLength: 0 }, animate: { pathLength: 1 }, transition: { duration: 0.6, ease: [0.2, 0.8, 0.2, 1] } };
  return (
    <svg aria-hidden="true" className="pointer-events-none absolute inset-0 z-20 h-full w-full overflow-visible" viewBox={`0 0 ${b.w} ${b.h}`} preserveAspectRatio="none">
      <defs>
        <linearGradient id={gid} gradientUnits="userSpaceOnUse" x1={b.x1} y1={b.y1} x2={b.x2} y2={b.y2}>
          <stop offset="0" stopColor={c} stopOpacity="0" />
          <stop offset=".55" stopColor={c} stopOpacity=".95" />
          <stop offset="1" stopColor={hi} />
        </linearGradient>
      </defs>
      <motion.g initial={{ opacity: 1 }} animate={{ opacity: 0 }} transition={{ delay: 0.95, duration: 0.5 }}>
        <motion.path d={b.d} fill="none" stroke={c} strokeOpacity=".25" strokeWidth="8" strokeLinecap="round" {...draw} />
        <motion.path d={b.d} fill="none" stroke={`url(#${gid})`} strokeWidth="2.2" strokeLinecap="round" {...draw} />
        <circle cx={b.x1} cy={b.y1} r="2.5" fill={c} />
        <motion.circle cx={b.x2} cy={b.y2} r="4" fill={hi} initial={{ scale: 0, opacity: 0 }} animate={{ scale: [0, 1.9, 1], opacity: [0, 1, 1] }} transition={{ delay: 0.52, duration: 0.4 }} />
      </motion.g>
    </svg>
  );
}

function Usage({ ai, name, five, week, className = '' }) {
  return (
    <span className={`inline-flex items-center gap-2 ${className}`}>
      <AiLogo id={ai} className="size-3.5" />
      <span className="sr-only">{name}:</span>
      <span aria-hidden="true" className="h-1 w-10 overflow-hidden rounded-full bg-white/10 sm:w-14">
        <span className="block h-full rounded-full bg-fg-3 transition-[width] duration-700 ease-forge" style={{ width: `${five}%` }} />
      </span>
      <span><b className="font-[600] text-fg-2">{five}%</b> 5 h · <b className="font-[600] text-fg-2">{week}%</b> semana</span>
    </span>
  );
}

function Sidebar({ led, mood, burst }) {
  const NAVI = [['grid', 'Cockpit', true], ['flow', 'Fluxos'], ['route', 'Quem faz cada tarefa'], ['users', 'Equipes']];
  const WS = [['loja-api', led, 4, true], ['site', 'ok', 2], ['app-mobile', 'idle', 0]];
  const ledCls = { work: 'dot-work', wait: 'dot-wait', ok: 'dot-ok', idle: 'dot-idle' };
  return (
    <aside aria-hidden="true" className="hidden w-[212px] shrink-0 flex-col gap-4 border-r border-white/[.06] bg-ink-950/50 p-3 lg:flex">
      <div className="flex items-center gap-2 rounded-lg border border-white/[.07] bg-white/[.03] px-2.5 py-1.5 text-[12px] text-fg-4">
        <Icon name="search" className="size-3.5" />Buscar<kbd className="ml-auto rounded border border-white/10 px-1 font-mono text-[10px] text-fg-4">Ctrl K</kbd>
      </div>
      <ul className="flex flex-col gap-0.5 text-[12.5px]">
        {NAVI.map(([ic, label, on]) => (
          <li key={label} className={`flex items-center gap-2 rounded-md px-2 py-1.5 ${on ? 'bg-white/[.06] text-fg' : 'text-fg-3'}`}>
            <Icon name={ic} className="size-3.5" />{label}
          </li>
        ))}
      </ul>
      <div>
        <p className="mb-1.5 px-2 font-mono text-[10px] uppercase tracking-[.14em] text-fg-4">Workspaces</p>
        <ul className="flex flex-col gap-0.5 text-[12.5px]">
          {WS.map(([name, st, n, on]) => (
            <li key={name} className={`flex items-center gap-2 rounded-md px-2 py-1.5 ${on ? 'bg-white/[.04] text-fg' : 'text-fg-3'}`}>
              <span className={`dot size-1.5 ${ledCls[st]}`} />{name}<em className="ml-auto font-mono text-[10.5px] not-italic text-fg-4">{n}</em>
            </li>
          ))}
        </ul>
      </div>
      <div className="mt-auto rounded-xl border border-white/[.07] bg-white/[.02] p-3">
        <div className="flex h-[96px] items-end justify-center">
          <Golem stage={STAGE} mix={MIX} mood={mood} burst={burst} scale={2} />
        </div>
        <p className="mt-2 text-[12px] font-[600] text-fg">{STAGES[STAGE].label}</p>
        <p className="font-mono text-[10.5px] text-fg-4">{ALLOY}</p>
        <p className="mt-1 font-mono text-[10.5px] text-ember-300">{MOOD_LABEL[mood]}</p>
      </div>
    </aside>
  );
}

export default function HeroDemo() {
  const reduced = useReducedMotion();
  const rootRef = useRef(null);
  const panesRef = useRef(null);
  const paneEls = useRef({});
  const inView = useInView(rootRef, { amount: 0.15 });
  const [s, dispatch] = useReducer(reducer, undefined, init);

  // Diretor do roteiro: `run` cancela execuções antigas; `wakers` seguram o roteiro enquanto a janela está fora da tela.
  const run = useRef(0), vis = useRef(false), wakers = useRef([]), seq = useRef(0), approveFn = useRef(null), started = useRef(false);
  const wakeAll = () => { const w = wakers.current; wakers.current = []; w.forEach((f) => f()); };

  useEffect(() => { vis.current = inView; if (inView) wakeAll(); }, [inView]);

  const director = useCallback((id) => {
    const alive = () => { if (id !== run.current) throw CANCEL; };
    const sleep = async (ms) => {
      if (reduced) { alive(); return; }
      await new Promise((r) => setTimeout(r, ms));
      while (!vis.current && id === run.current) await new Promise((r) => wakers.current.push(r));
      alive();
    };
    const tok = (pane, n) => dispatch({ t: 'tok', id: pane, n });
    const line = (pane, text, kind = 'plain') => { alive(); const k = ++seq.current; dispatch({ t: 'line', id: pane, line: { k, kind, text } }); return k; };
    return {
      sleep, line,
      state: (pane, st) => { alive(); dispatch({ t: 'state', id: pane, st }); },
      task: (pane, task) => dispatch({ t: 'task', id: pane, task }),
      clear: (pane) => { alive(); dispatch({ t: 'clear', id: pane }); },
      async typeLine(pane, text, kind = 'user') {
        const k = line(pane, reduced ? text : '', kind);
        if (reduced) return;
        for (let i = 1; i <= text.length; i++) { dispatch({ t: 'type', id: pane, k, text: text.slice(0, i) }); await sleep(20 + Math.random() * 28); }
      },
      async lines(pane, items, { gap = 520, tok: base = 900 } = {}) {
        for (const [kind, text, wait] of items) {
          await sleep(wait ?? gap + Math.random() * 260);
          line(pane, text, kind);
          tok(pane, Math.round(base * (0.5 + Math.random())));
        }
      },
      // Feixe do terminal `from` ao `to`; resolve quando chega (o destino pisca). Terminal oculto (celular) = sem feixe.
      fire: (from, to, kind = 'task') => new Promise((res) => {
        if (id !== run.current) { res(); return; }
        const box = panesRef.current;
        const a = relRect(paneEls.current[from], box), b = relRect(paneEls.current[to], box);
        if (reduced || !a || !b) { res(); return; }
        const bid = ++seq.current;
        dispatch({ t: 'beam+', beam: { id: bid, kind, w: box.offsetWidth, h: box.offsetHeight, ...beamBetween(a, b, 0.22, 0.45) } });
        setTimeout(() => { dispatch({ t: 'hit', id: to }); res(); }, 580);
        setTimeout(() => dispatch({ t: 'beam-', id: bid }), 1550);
      }),
      waitApproval: () => new Promise((resolve, reject) => {
        dispatch({ t: 'approve', on: true });
        let done = false;
        const finish = () => {
          if (done) return;
          done = true;
          if (approveFn.current === finish) approveFn.current = null;
          dispatch({ t: 'approve', on: false });
          if (id === run.current) resolve(); else reject(CANCEL);
        };
        approveFn.current = finish;
        if (reduced) { finish(); return; }
        // Sem clique, a demonstração segue sozinha (o produto real nunca aprova por você).
        sleep(5200).then(finish, () => { if (!done) { done = true; reject(CANCEL); } });
      }),
    };
  }, [reduced]);

  const loop = useCallback(async () => {
    const id = ++run.current;
    wakeAll();
    const stale = approveFn.current; approveFn.current = null; stale?.();
    dispatch({ t: 'reset' });
    try {
      await heroScript(director(id));
      if (reduced) return;
      await director(id).sleep(7000);
      loop();
    } catch (e) { if (e !== CANCEL) throw e; }
  }, [director, reduced]);

  useEffect(() => { if (inView && !started.current) { started.current = true; loop(); } }, [inView, loop]);
  useEffect(() => () => { run.current++; started.current = false; wakeAll(); }, []);

  const approve = useCallback(() => approveFn.current?.(), []);
  const refs = useMemo(() => Object.fromEntries(IDS.map((id) => [id, (el) => { paneEls.current[id] = el; }])), []);

  const sum = summarize(s.panes);
  const mood = useGolemMood(sum.work > 0, s.panes.maestro.state === 'ok');
  const claudeTok = s.panes.maestro.tokens + s.panes.scout.tokens + s.panes.review.tokens;
  const codexTok = s.panes.builder.tokens;

  return (
    <figure ref={rootRef} className={`relative m-0 ${inView ? '' : 'fx-paused'}`}
      aria-label="Demonstração simulada do FORGE: o Maestro divide um pedido entre três agentes, você aprova, eles trabalham em paralelo, outro agente revisa e a entrega fica pronta. O golem de liga da barra lateral martela enquanto há agentes trabalhando.">
      <div className="rounded-2xl">
        <div className="overflow-hidden rounded-2xl border border-white/10 bg-ink-900/95 shadow-[0_1px_0_rgb(255_255_255/.06)_inset,0_50px_120px_-40px_rgb(0_0_0/.9)] backdrop-blur">
          {/* barra de título */}
          <div className="flex h-10 items-center gap-3 border-b border-white/[.06] bg-ink-950/70 px-3.5">
            <span className="flex gap-1.5" aria-hidden="true"><i className="size-2.5 rounded-full bg-white/[.16]" /><i className="size-2.5 rounded-full bg-white/[.11]" /><i className="size-2.5 rounded-full bg-white/[.07]" /></span>
            <span className="min-w-0 truncate font-mono text-[12px] text-fg-3">FORGE · loja-api · Squad</span>
            <span className="ml-auto"><StateChip state={sum.g} label={GLOBAL_LABEL[sum.g]} /></span>
          </div>

          <div className="flex">
            <Sidebar led={sum.g} mood={mood} burst={sum.work >= 3} />
            <div className="min-w-0 flex-1 p-2 sm:p-3">
              {/* abas dos agentes */}
              <div aria-hidden="true" className="mb-2 flex items-center gap-1 overflow-hidden text-[11.5px]">
                <span className="flex items-center gap-1.5 rounded-md bg-white/[.07] px-2.5 py-1 text-fg"><Icon name="grid" className="size-3.5" />Todos</span>
                {PANES.map((m, i) => (
                  <span key={m.id} className={`items-center gap-1.5 rounded-md px-2.5 py-1 text-fg-3 ${i >= 2 ? 'hidden sm:flex' : 'flex'}`}>
                    <AiLogo id={m.ai} className="size-3.5" />{m.role}<span className={`dot size-1.5 ${STATE_META[s.panes[m.id].state].dot}`} />
                  </span>
                ))}
                <span className="flex items-center rounded-md px-2 py-1 text-fg-4"><Icon name="plus" className="size-3.5" /></span>
              </div>

              {/* terminais (no celular, só o Maestro e o Construtor) */}
              <div ref={panesRef} className="relative grid grid-cols-1 gap-2 sm:grid-cols-2">
                {PANES.map((m, i) => (
                  <Pane key={m.id} meta={m} p={s.panes[m.id]} paneRef={refs[m.id]} reduced={reduced}
                    className={i >= 2 ? 'hidden sm:flex' : 'flex'}
                    {...(m.id === 'maestro' ? { approving: s.approving, onApprove: approve } : {})} />
                ))}
                {s.beams.map((b) => <Beam key={b.id} b={b} />)}
              </div>
            </div>
          </div>

          {/* barra de status */}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-white/[.06] bg-ink-950/70 px-3.5 py-2 font-mono text-[11px] text-fg-3">
            <Usage ai="claude" name="Claude" five={Math.min(96, 36 + Math.round(claudeTok / 2500))} week={12 + Math.round(claudeTok / 9000)} />
            <Usage ai="codex" name="Codex" five={Math.min(96, 19 + Math.round(codexTok / 2500))} week={9 + Math.round(codexTok / 9000)} className="max-sm:hidden" />
            <span className="hidden min-w-0 flex-1 truncate text-fg-4 md:block">{sum.text}</span>
            <button type="button" onClick={loop}
              className="ml-auto inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-fg-2 underline decoration-white/25 underline-offset-4 transition-colors hover:bg-white/[.05] hover:text-fg">
              <Icon name="refresh" className="size-3.5" />Rodar de novo
            </button>
          </div>
        </div>
      </div>
    </figure>
  );
}
