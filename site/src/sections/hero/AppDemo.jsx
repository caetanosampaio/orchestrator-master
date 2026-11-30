import React, { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import { AnimatePresence, motion, useInView, useReducedMotion } from 'motion/react';
import { AiLogo, Icon } from '../../components/ui/Icon.jsx';
import Golem, { STAGES, MOOD_LABEL, alloyOf } from '../../components/golem/Golem.jsx';
import { STATE_META, StateChip, TokenCount, Spinner } from './shared.jsx';
import { appScript } from './app-script.js';

/**
 * A janela do FORGE no hero, como o app é de verdade: workspaces e agentes à esquerda, a sessão do Maestro no centro (pedido,
 * plano, aprovação, entregas, revisão, integração) e a tarefa à direita, com linha do tempo e o terminal do agente da vez.
 * O roteiro (app-script.js) só anda com a janela na tela; com movimento reduzido mostra direto o estado final.
 */
const AGENTS = {
  maestro: { name: 'Maestro', ai: 'claude', model: 'Opus' },
  a1: { name: 'construtor-a1', ai: 'claude', model: 'Sonnet' },
  a2: { name: 'construtor-a2', ai: 'codex', model: 'modelo da conta' },
  scout: { name: 'batedor', ai: 'claude', model: 'Haiku' },
  review: { name: 'revisor', ai: 'gemini', model: 'Gemini' },
};
const IDS = Object.keys(AGENTS);
const SUBS = [['a1', 'task_a1'], ['a2', 'task_b2'], ['scout', 'task_c3'], ['review', 'task_d4']];
const MIX = [{ id: 'claude', tokens: 55 }, { id: 'codex', tokens: 25 }, { id: 'gemini', tokens: 20 }];
const ALLOY = alloyOf(MIX).name;
const STAGE = 4;
const CANCEL = Symbol('cancel');
const ASK = {
  plan: { title: 'Aprovar o plano?', sub: '4 tarefas · nenhuma mexe na main', yes: 'Aprovar', no: 'Ajustar' },
  merge: { title: 'Integrar na main?', sub: 'forge/cupom-a1 · +115 −2 · revisada', yes: 'Integrar', no: 'Ver diff' },
};

const init = () => ({
  feed: [], agents: Object.fromEntries(IDS.map((id) => [id, 'idle'])), subs: {}, status: ['Rascunho', 'idle'],
  tl: [], term: { who: 'maestro', lines: [] }, tok: { claude: 0, codex: 0, gemini: 0 }, ask: null, compose: '', done: false,
});
function reducer(s, a) {
  switch (a.t) {
    case 'reset': return init();
    case 'feed': return { ...s, feed: [...s.feed, a.item].slice(-14) };
    case 'patch': return { ...s, feed: s.feed.map((f) => (f.k === a.k ? { ...f, ...a.patch } : f)) };
    case 'agent': return { ...s, agents: { ...s.agents, [a.id]: a.st } };
    case 'sub': return { ...s, subs: { ...s.subs, [a.id]: a.st } };
    case 'status': return { ...s, status: [a.label, a.tone] };
    case 'tl': return { ...s, tl: [...s.tl, a.item].slice(-6) };
    case 'term': return { ...s, term: { who: a.who, lines: [] } };
    case 'tline': return { ...s, term: { ...s.term, lines: [...s.term.lines, a.line].slice(-7) } };
    case 'tok': return { ...s, tok: { ...s.tok, [a.ai]: s.tok[a.ai] + a.n } };
    case 'ask': return { ...s, ask: a.kind };
    case 'compose': return { ...s, compose: a.text };
    case 'done': return { ...s, done: true };
    default: return s;
  }
}

/** Texto com `código` em mono. */
function Rich({ text }) {
  return text.split('`').map((part, i) => (i % 2
    ? <code key={i} className="rounded bg-white/[.07] px-1 py-px font-mono text-[.9em] text-fg">{part}</code>
    : <React.Fragment key={i}>{part}</React.Fragment>));
}

/** Ponto de estado do agente na barra lateral (trabalhando gira, aguardando respira, concluído fica verde). */
function AgentGlyph({ st }) {
  if (st === 'work') return <Spinner active className="text-[11px] leading-none" />;
  return <span aria-hidden="true" className={`dot size-1.5 ${STATE_META[st === 'pending' ? 'idle' : st]?.dot ?? 'dot-idle'}`} />;
}

function Sidebar({ agents, mood, burst }) {
  const NAVI = [['grid', 'Início'], ['flow', 'Fluxos'], ['route', 'Quem faz cada tarefa'], ['users', 'Equipes']];
  const working = IDS.filter((id) => agents[id] === 'work').length;
  return (
    <aside aria-hidden="true" className="hidden w-[228px] shrink-0 flex-col gap-3 border-r border-white/[.06] bg-ink-950/40 p-3 lg:flex">
      <div className="flex items-center gap-2 rounded-lg border border-white/[.07] bg-white/[.02] px-2.5 py-1.5 text-[12px] text-fg-4">
        <Icon name="search" className="size-3.5" />Buscar<kbd className="ml-auto rounded border border-white/10 px-1 font-mono text-[10px]">Ctrl K</kbd>
      </div>
      <ul className="flex flex-col gap-px text-[12.5px] text-fg-3">
        {NAVI.map(([ic, label]) => <li key={label} className="flex items-center gap-2 rounded-md px-2 py-1.5"><Icon name={ic} className="size-3.5" />{label}</li>)}
      </ul>
      <div>
        <p className="mb-1.5 px-2 font-mono text-[10px] uppercase tracking-[.14em] text-fg-4">Workspaces</p>
        <div className="rounded-lg bg-white/[.05] p-1.5">
          <div className="flex items-center gap-2 px-1 py-1 text-[12.5px] text-fg">
            <span className="font-[600]">loja-api</span>
            <span className="ml-auto font-mono text-[10.5px] text-fg-4">{working ? `${working} executando` : '5 agentes'}</span>
          </div>
          <ul className="mt-0.5 flex flex-col">
            {IDS.map((id) => (
              <li key={id} className="flex items-center gap-2 rounded px-1 py-[5px] text-[11.5px]">
                <span className="grid w-3 place-items-center"><AgentGlyph st={agents[id]} /></span>
                <AiLogo id={AGENTS[id].ai} className="size-3" />
                <span className={`truncate ${agents[id] === 'idle' ? 'text-fg-3' : 'text-fg-2'}`}>{AGENTS[id].name}</span>
                <span className="ml-auto shrink-0 font-mono text-[10px] text-fg-4">{AGENTS[id].model === 'modelo da conta' ? 'conta' : AGENTS[id].model}</span>
              </li>
            ))}
          </ul>
        </div>
        <ul className="mt-1 flex flex-col text-[12.5px] text-fg-3">
          <li className="flex items-center gap-2 px-2.5 py-1.5"><span className="dot dot-ok size-1.5" />site<span className="ml-auto font-mono text-[10.5px] text-fg-4">concluído</span></li>
          <li className="flex items-center gap-2 px-2.5 py-1.5"><span className="dot dot-idle size-1.5" />app-mobile<span className="ml-auto font-mono text-[10.5px] text-fg-4">parado</span></li>
        </ul>
      </div>
      <div className="mt-auto flex items-center gap-3 rounded-xl border border-white/[.07] bg-white/[.02] p-2.5">
        <div className="flex h-[72px] w-[64px] shrink-0 items-end justify-center"><Golem stage={STAGE} mix={MIX} mood={mood} burst={burst} scale={2} /></div>
        <div className="min-w-0">
          <p className="truncate text-[12px] font-[600] text-fg">{STAGES[STAGE].label}</p>
          <p className="truncate font-mono text-[10px] text-fg-4">{ALLOY}</p>
          <p className="mt-0.5 font-mono text-[10.5px] text-fg-3">{MOOD_LABEL[mood]}</p>
        </div>
      </div>
    </aside>
  );
}

const enter = { initial: { opacity: 0, y: 8 }, animate: { opacity: 1, y: 0 }, transition: { duration: 0.3, ease: [0.2, 0.8, 0.2, 1] } };

function FeedItem({ f }) {
  if (f.type === 'user') {
    return (
      <motion.div {...enter} className="flex justify-end">
        <p className="max-w-[80%] rounded-xl rounded-br-sm border border-white/[.08] bg-white/[.06] px-3 py-2 text-[13px] text-fg">{f.text}</p>
      </motion.div>
    );
  }
  if (f.type === 'event') {
    const ok = f.tone === 'ok';
    return (
      <motion.div {...enter} className="flex items-center gap-2 text-[12.5px] text-fg-3">
        <span className={`grid size-4 shrink-0 place-items-center ${ok ? 'text-st-ok' : 'text-fg-4'}`}>
          {f.live ? <Spinner active className="text-[12px]" /> : <Icon name={f.icon} className="size-3.5" />}
        </span>
        <span className="min-w-0 truncate"><Rich text={f.text} /></span>
        {f.meta && <span className="shrink-0 truncate rounded-md border border-white/[.07] bg-white/[.03] px-1.5 py-px font-mono text-[10.5px] text-fg-3">{f.meta}</span>}
      </motion.div>
    );
  }
  const a = AGENTS[f.who];
  return (
    <motion.div {...enter} className="flex gap-2.5">
      <span className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-md border border-white/[.08] bg-white/[.04]"><AiLogo id={a.ai} className="size-3.5" /></span>
      <div className="min-w-0 flex-1">
        <p className="text-[12px] text-fg-4"><b className="font-[600] text-fg-2">{a.name}</b> · {a.model}</p>
        <p className="mt-0.5 text-[13px] leading-relaxed text-fg-2"><Rich text={f.text} /></p>
        {f.rows && (
          <ul className="mt-1.5 overflow-hidden rounded-lg border border-white/[.07] font-mono text-[11px]">
            {f.rows.map(([task, who, ai, what]) => (
              <li key={task} className="flex items-center gap-2 border-b border-white/[.05] px-2.5 py-1.5 last:border-b-0">
                <span className="w-[54px] shrink-0 text-fg">{task}</span>
                <AiLogo id={ai} className="size-3 shrink-0" />
                <span className="w-[96px] shrink-0 truncate text-fg-2">{who}</span>
                <span className="truncate text-fg-4">{what}</span>
              </li>
            ))}
          </ul>
        )}
        {f.worked && <p className="mt-1 inline-flex items-center gap-1 text-[11.5px] text-fg-4">Trabalhou por {f.worked}<Icon name="chev" className="size-3 -rotate-90" /></p>}
      </div>
    </motion.div>
  );
}

function AskCard({ kind, onYes }) {
  const a = ASK[kind];
  return (
    <motion.div {...enter} exit={{ opacity: 0, y: 6, transition: { duration: 0.2 } }}
      className="flex items-center gap-3 rounded-xl border border-st-wait/35 bg-st-wait/[.06] px-3 py-2.5">
      <span className="dot dot-wait" aria-hidden="true" />
      <span className="min-w-0 flex-1">
        <span className="block text-[13px] font-[600] text-fg">{a.title}</span>
        <span className="block truncate font-mono text-[10.5px] text-fg-3">{a.sub} · na demonstração, segue sozinha</span>
      </span>
      <span className="hidden rounded-md border border-white/10 px-2.5 py-1 text-[12px] text-fg-3 sm:inline">{a.no}</span>
      <button type="button" onClick={onYes} className="rounded-md bg-paper px-3 py-1 text-[12px] font-[600] text-paper-ink transition-colors hover:bg-white">{a.yes}</button>
    </motion.div>
  );
}

const TERM_KIND = { ok: 'text-st-ok', dim: 'text-fg-4', cmd: 'text-fg', plain: 'text-fg-2' };
function TaskPanel({ s }) {
  const [label, tone] = s.status;
  const t = AGENTS[s.term.who];
  const last = s.term.lines[s.term.lines.length - 1];
  const live = s.agents[s.term.who] === 'work';
  return (
    <aside aria-hidden="true" className="hidden w-[300px] shrink-0 flex-col border-l border-white/[.06] xl:flex">
      <div className="flex items-center gap-1 border-b border-white/[.06] px-3 py-2 text-[12px]">
        <span className="rounded-md bg-white/[.07] px-2 py-0.5 text-fg">Tarefa</span>
        <span className="px-2 py-0.5 text-fg-4">Mudanças</span>
        <span className="px-2 py-0.5 text-fg-4">Consumo</span>
      </div>
      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-hidden p-3.5">
        <div>
          <p className="text-[14px] font-[600] leading-snug text-fg"><span className="text-fg-4">#12</span> Cupom de desconto no checkout</p>
          <div className="mt-1.5 flex items-center gap-2"><StateChip state={tone} label={label} /><span className="truncate font-mono text-[10.5px] text-fg-4">loja-api</span></div>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {SUBS.map(([id, task]) => (s.subs[id] ? (
            <span key={id} className="inline-flex items-center gap-1.5 rounded-md border border-white/[.08] bg-white/[.03] px-1.5 py-0.5 font-mono text-[10.5px] text-fg-2">
              <AgentGlyph st={s.subs[id]} />{task}
            </span>
          ) : null))}
          {s.subs.a1 && <span className="inline-flex items-center gap-1 rounded-md border border-white/[.08] px-1.5 py-0.5 font-mono text-[10.5px] text-fg-3"><Icon name="branch" className="size-3" />forge/cupom-a1</span>}
        </div>
        <dl className="grid grid-cols-[70px_1fr] gap-x-2 text-[11.5px]">
          <dt className="text-fg-4">Pronto se</dt><dd className="text-fg-2">cupom aplicado antes do frete, com testes passando</dd>
        </dl>
        <div className="min-h-0 flex-1 overflow-hidden">
          <p className="mb-1.5 text-[11px] text-fg-4">Atividade</p>
          {/* só as 5 últimas, uma linha cada: o terminal embaixo nunca é coberto */}
          <ul className="flex flex-col gap-1.5">
            <AnimatePresence initial={false}>
              {s.tl.slice(-5).map((e) => (
                <motion.li key={e.k} {...enter} className="flex gap-2 text-[11.5px] leading-snug">
                  <span className="w-9 shrink-0 font-mono text-[10.5px] text-fg-4">{e.time}</span>
                  <span className="min-w-0 truncate text-fg-3"><b className="font-[600] text-fg-2">{e.who}</b> {e.text}</span>
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>
        </div>
        {/* o terminal de verdade de quem está trabalhando agora */}
        <div className="shrink-0 overflow-hidden rounded-lg border border-white/[.07] bg-ink-950">
          <div className="flex items-center gap-1.5 border-b border-white/[.06] px-2.5 py-1.5 font-mono text-[10.5px] text-fg-3">
            <AiLogo id={t.ai} className="size-3" />{t.name}<span className="ml-auto">{live ? 'ao vivo' : 'terminal'}</span>
          </div>
          <div className="flex h-[124px] flex-col justify-end gap-[3px] overflow-hidden px-2.5 py-2 font-mono text-[10.5px] leading-[1.45]">
            {s.term.lines.map((l) => (
              <motion.p key={l.k} initial={{ opacity: 0 }} animate={{ opacity: 1 }} className={`truncate whitespace-pre ${TERM_KIND[l.kind] ?? ''}`}>
                {l.kind === 'tool'
                  ? <><Spinner active={live && l === last} /> <b className="font-[600] text-fg">{l.text.split(' ')[0]}</b><span className="text-fg-3"> {l.text.split(' ').slice(1).join(' ')}</span></>
                  : l.text}
              </motion.p>
            ))}
          </div>
        </div>
      </div>
    </aside>
  );
}

function Usage({ ai, five }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <AiLogo id={ai} className="size-3.5" />
      <span aria-hidden="true" className="h-1 w-9 overflow-hidden rounded-full bg-white/10"><span className="block h-full rounded-full bg-fg-3 transition-[width] duration-700 ease-forge" style={{ width: `${five}%` }} /></span>
      <b className="font-[600] text-fg-2">{five}%</b>
    </span>
  );
}

/** Humor do golem como no app: martela com agentes trabalhando, comemora na entrega e depois esfria. */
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

export default function AppDemo() {
  const reduced = useReducedMotion();
  const rootRef = useRef(null);
  const inView = useInView(rootRef, { amount: 0.15 });
  const [s, dispatch] = useReducer(reducer, undefined, init);

  // Diretor do roteiro: `run` cancela execuções antigas; `wakers` seguram o roteiro enquanto a janela está fora da tela.
  const run = useRef(0), vis = useRef(false), wakers = useRef([]), seq = useRef(0), askFn = useRef(null), started = useRef(false);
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
    const d = (a) => { alive(); dispatch(a); };
    return {
      sleep,
      name: (a) => AGENTS[a].name,
      feed: (item) => { const k = ++seq.current; d({ t: 'feed', item: { ...item, k } }); return k; },
      patch: (k, patch) => d({ t: 'patch', k, patch }),
      agent: (a, st) => d({ t: 'agent', id: a, st }),
      sub: (a, st) => d({ t: 'sub', id: a, st }),
      status: (label, tone) => d({ t: 'status', label, tone }),
      tl: (time, who, text) => d({ t: 'tl', item: { k: ++seq.current, time, who, text } }),
      term: (who) => d({ t: 'term', who }),
      tline: (kind, text) => d({ t: 'tline', line: { k: ++seq.current, kind, text } }),
      tok: (ai, n) => d({ t: 'tok', ai, n: Math.round(n * (0.6 + Math.random() * 0.8)) }),
      done: () => d({ t: 'done' }),
      async compose(text) {
        if (!reduced) for (let i = 1; i <= text.length; i++) { d({ t: 'compose', text: text.slice(0, i) }); await sleep(22 + Math.random() * 30); }
        await sleep(350);
        d({ t: 'compose', text: '' });
      },
      ask: (kind) => new Promise((resolve, reject) => {
        d({ t: 'ask', kind });
        let done = false;
        const finish = () => {
          if (done) return;
          done = true;
          if (askFn.current === finish) askFn.current = null;
          dispatch({ t: 'ask', kind: null });
          if (id === run.current) resolve(); else reject(CANCEL);
        };
        askFn.current = finish;
        if (reduced) { finish(); return; }
        // Sem clique, a demonstração segue sozinha (o produto real nunca decide por você).
        sleep(4800).then(finish, () => { if (!done) { done = true; reject(CANCEL); } });
      }),
    };
  }, [reduced]);

  const loop = useCallback(async () => {
    const id = ++run.current;
    wakeAll();
    const stale = askFn.current; askFn.current = null; stale?.();
    dispatch({ t: 'reset' });
    try {
      await appScript(director(id));
      if (reduced) return;
      await director(id).sleep(8000);
      loop();
    } catch (e) { if (e !== CANCEL) throw e; }
  }, [director, reduced]);

  useEffect(() => { if (inView && !started.current) { started.current = true; loop(); } }, [inView, loop]);
  useEffect(() => () => { run.current++; started.current = false; wakeAll(); }, []);
  const answer = useCallback(() => askFn.current?.(), []);

  const working = IDS.filter((x) => s.agents[x] === 'work').length;
  const mood = useGolemMood(working > 0, s.done);
  const pct = (base, n) => Math.min(96, base + Math.round(n / 1800));

  return (
    <figure ref={rootRef} className={`relative m-0 ${inView ? '' : 'fx-paused'}`}
      aria-label="Demonstração simulada do FORGE: você pede um cupom de desconto, o Maestro planeja em 4 tarefas, você aprova, três agentes de IAs diferentes trabalham em paralelo em cópias isoladas, um revisor de outra IA confere e você decide integrar na main.">
      <div className="overflow-hidden rounded-2xl border border-white/10 bg-ink-900 shadow-[0_1px_0_rgb(255_255_255/.05)_inset,0_50px_120px_-40px_rgb(0_0_0/.9)]">
        {/* barra de título com as abas abertas */}
        <div className="flex h-10 items-center gap-3 border-b border-white/[.06] bg-ink-950/70 px-3.5">
          <span className="flex gap-1.5" aria-hidden="true"><i className="size-2.5 rounded-full bg-white/[.16]" /><i className="size-2.5 rounded-full bg-white/[.11]" /><i className="size-2.5 rounded-full bg-white/[.07]" /></span>
          <span className="font-mono text-[12px] text-fg-3">FORGE</span>
          <div aria-hidden="true" className="ml-2 flex min-w-0 items-center gap-1 overflow-hidden text-[12px]">
            <span className="flex items-center gap-1.5 rounded-md bg-white/[.07] px-2.5 py-1 text-fg"><AiLogo id="claude" className="size-3.5" />Maestro{s.agents.maestro === 'work' && <Spinner active className="text-[11px]" />}</span>
            <span className="hidden items-center gap-1.5 px-2.5 py-1 text-fg-3 sm:flex"><AiLogo id="claude" className="size-3.5" />construtor-a1</span>
            <span className="hidden items-center gap-1.5 px-2.5 py-1 text-fg-3 md:flex"><AiLogo id="gemini" className="size-3.5" />revisor</span>
            <Icon name="plus" className="size-3.5 text-fg-4" />
          </div>
          <span className="ml-auto shrink-0"><StateChip state={s.status[1]} label={s.status[0].toLowerCase()} /></span>
        </div>

        <div className="flex h-[520px] sm:h-[560px]">
          <Sidebar agents={s.agents} mood={mood} burst={working >= 3} />

          {/* a sessão do Maestro */}
          <div className="flex min-w-0 flex-1 flex-col">
            <div className="flex min-h-0 flex-1 flex-col justify-end gap-3 overflow-hidden px-4 py-4 sm:px-6">
              {s.feed.map((f) => <FeedItem key={f.k} f={f} />)}
              <AnimatePresence>{s.ask && <AskCard key={s.ask} kind={s.ask} onYes={answer} />}</AnimatePresence>
            </div>
            <div className="px-3 pb-3 sm:px-5 sm:pb-4">
              <div className="rounded-xl border border-white/[.09] bg-ink-950/60 px-3 py-2.5">
                <p className="min-h-5 truncate text-[13px]">
                  {s.compose
                    ? <span className="text-fg">{s.compose}<span aria-hidden="true" className="ml-px inline-block h-[1.05em] w-[2px] translate-y-[3px] animate-blink bg-fg-2" /></span>
                    : <span className="text-fg-4">Peça algo ao Maestro, @ para citar um agente</span>}
                </p>
                <div className="mt-2 flex items-center gap-2 text-[11.5px] text-fg-4">
                  <Icon name="plus" className="size-3.5" />
                  <span className="ml-auto inline-flex items-center gap-1.5 text-fg-3"><AiLogo id="claude" className="size-3" />Claude Opus · Alto</span>
                  <span className="grid size-6 place-items-center rounded-full bg-paper text-paper-ink"><Icon name="chev" className="size-3.5 rotate-180" /></span>
                </div>
              </div>
            </div>
          </div>

          <TaskPanel s={s} />
        </div>

        {/* barra de status: uso das assinaturas e estado da equipe */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-white/[.06] bg-ink-950/70 px-3.5 py-2 font-mono text-[11px] text-fg-3">
          <Usage ai="claude" five={pct(34, s.tok.claude)} />
          <Usage ai="codex" five={pct(18, s.tok.codex)} />
          <span className="max-sm:hidden"><Usage ai="gemini" five={pct(9, s.tok.gemini)} /></span>
          <span className="hidden text-fg-4 md:inline">5 agentes{working ? ` · ${working} executando` : ''}</span>
          <span className="hidden text-fg-4 lg:inline"><TokenCount value={s.tok.claude + s.tok.codex + s.tok.gemini} reduced={reduced} className="text-fg-3" /> tokens nesta tarefa</span>
          <button type="button" onClick={loop}
            className="ml-auto inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-fg-2 underline decoration-white/25 underline-offset-4 transition-colors hover:bg-white/[.05] hover:text-fg">
            <Icon name="refresh" className="size-3.5" />Rodar de novo
          </button>
        </div>
      </div>
    </figure>
  );
}
