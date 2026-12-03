import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useInView, useReducedMotion } from 'motion/react';
import { AiLogo, Icon } from '../../components/ui/Icon.jsx';
import { Btn, Dot, State, useAnimPaused } from '../demos/ui.jsx';
import { relRect, useResize } from './geometry.js';
import './flow.css';
import { FLOWS, FLOW_KEYS, PROV, MODELS, EFFORTS, ROLE, MAX_PARALLEL, phasesOf, edgesOf } from './data.js';

/**
 * Missão em grafo, rodando. A simulação fica num ref e anda por requestAnimationFrame só com o bloco
 * na tela; o React só re-renderiza quando algo discreto muda (estado de etapa, linha de log, status). Barras e relógio são escritos
 * direto no DOM. Com movimento reduzido, "Rodar" mostra direto o fluxo concluído.
 */
const ACTIVE = new Set(['running', 'waiting']);
const CHIP = { pending: ['idle', 'na fila'], running: ['work', 'executando'], waiting: ['wait', 'aguardando você'], completed: ['ok', 'concluída'] };
const BAR = { pending: 'bg-white/20', running: 'bg-st-work', waiting: 'bg-st-wait', completed: 'bg-st-ok' };
const WAIT_S = 2.6; // sem clique em "Permitir", a demonstração segue sozinha depois disso

const pad = (n) => String(n).padStart(2, '0');
const fmtClock = (t) => { const s = Math.floor(t * 20); return `${pad(Math.floor(s / 60))}:${pad(s % 60)}`; };
const randRun = () => `run_${Array.from({ length: 8 }, () => '0123456789abcdef'[Math.floor(Math.random() * 16)]).join('')}`;
const depsText = (s) => (s.deps.length ? `depois de ${s.deps.join(' e ')}` : 'sem dependências');

function freshSim(f) {
  const st = Object.fromEntries(f.steps.map((s) => [s.id, { state: 'pending', p: 0, li: -1, waited: false, waitT: 0, user: false, log: depsText(s) }]));
  st.delivery = { state: 'pending', p: 0, log: 'aguardando as etapas' };
  return { t: 0, st, status: `${f.steps.length} etapas · até ${f.par} em paralelo · pronto para rodar` };
}
const activeOf = (f, sim) => f.steps.filter((s) => ACTIVE.has(sim.st[s.id].state)).length;
const snap = (f, sim) => ({
  nodes: Object.fromEntries(Object.entries(sim.st).map(([id, x]) => [id, { state: x.state, log: x.log }])),
  status: sim.status, active: activeOf(f, sim),
});

/** Um passo da simulação; devolve true se algo discreto mudou (para o React re-renderizar). */
function advance(f, sim, dt) {
  let changed = false;
  for (const s of f.steps) { // começa o que está pronto, sem passar do limite de paralelo
    const x = sim.st[s.id];
    if (x.state !== 'pending' || !s.deps.every((d) => sim.st[d].state === 'completed') || activeOf(f, sim) >= f.par) continue;
    x.state = 'running';
    x.log = s.cont ? `continua no terminal de ${s.cont}` : `terminal aberto · ${PROV[s.prov]}`;
    changed = true;
  }
  for (const s of f.steps) {
    const x = sim.st[s.id];
    if (x.state === 'running') {
      x.p = Math.min(1, x.p + dt / s.dur);
      if (s.wait && !x.waited && x.p >= s.wait.at) { // o agente pediu permissão: a etapa espera você
        x.waited = true; x.waitT = WAIT_S; x.state = 'waiting'; x.log = `⏸ ${s.wait.text}`;
        sim.status = `⏸ ${s.id} aguardando você: ${s.wait.text}`;
        changed = true;
        continue;
      }
      const li = Math.min(s.log.length - 1, Math.floor(x.p * s.log.length));
      if (li !== x.li && x.p > 0.08) { x.li = li; x.log = s.log[li]; changed = true; }
      if (x.p >= 1) { x.state = 'completed'; x.log = `✓ ${s.log[s.log.length - 1]}`; changed = true; }
    } else if (x.state === 'waiting') {
      x.waitT -= dt;
      if (x.waitT <= 0) {
        x.state = 'running';
        x.log = x.user ? `✓ ${s.wait.ok}` : '✓ seguiu (demonstração)';
        sim.status = x.user ? `Rodando: ${s.id} seguiu com a sua permissão.` : `Rodando: ${s.id} seguiu (na demonstração, a permissão é automática).`;
        changed = true;
      }
    }
  }
  const dl = sim.st.delivery;
  if (dl.state === 'pending' && f.steps.every((s) => sim.st[s.id].state === 'completed')) { dl.state = 'running'; dl.log = 'montando o relatório…'; changed = true; }
  if (dl.state === 'running') {
    dl.p = Math.min(1, dl.p + dt / 1.3);
    if (dl.p >= 1) { dl.state = 'completed'; dl.log = f.done; changed = true; }
  }
  return changed;
}

function Node({ id, step, n, nodeRef, barRef, onAllow }) {
  const [chip, label] = id === 'delivery' && n.state === 'completed' ? ['ok', 'pronta'] : CHIP[n.state];
  const run = n.state === 'running', wait = n.state === 'waiting';
  const box = useRef(null), held = useRef(false);
  useLayoutEffect(() => { if (!wait && held.current) { held.current = false; box.current?.focus({ preventScroll: true }); } }, [wait]);
  return (
    <div ref={(el) => { box.current = el; nodeRef(el); }} tabIndex={-1} role="group"
      aria-label={step ? `Etapa ${id}: ${step.title}, ${ROLE[step.role]} no ${PROV[step.prov]}` : 'Entrega: relatório da missão'}
      className={`relative rounded-xl border p-3 transition-[border-color,box-shadow,background-color] duration-500 ${
        wait ? 'border-st-wait/45 bg-st-wait/[.05]'
          : run ? 'border-st-work/40 bg-ink-950/85'
            : n.state === 'completed' ? 'border-st-ok/30 bg-ink-950/85' : 'border-white/[.08] bg-ink-950/70'}`}>
      {step?.cont && (
        <span className="absolute -top-2.5 left-3 rounded-full border border-ember-400/40 bg-ink-900 px-2 font-mono text-[10px] text-ember-200">mesmo terminal de {step.cont}</span>
      )}
      <div className="flex items-center gap-2">
        <span className="font-mono text-[11px] text-fg-4">{step ? id : 'entrega'}</span>
        <State state={chip} label={label} className="ml-auto" />
      </div>
      <b className="mt-1.5 line-clamp-2 text-[14px] font-semibold leading-snug text-fg">{step ? step.title : 'Relatório da missão'}</b>
      <p className="mt-1 flex items-center gap-1.5 truncate text-[11.5px] text-fg-3">
        {step ? <AiLogo id={step.prov} className="size-3.5" /> : <Icon name="check" className="size-3.5" />}
        <span className="truncate">{step ? `${ROLE[step.role]} · ${MODELS[step.model]} · ${EFFORTS[step.effort]}` : 'só após todas as etapas'}</span>
      </p>
      <div className="mt-2.5 h-1 overflow-hidden rounded-full bg-white/[.07]">
        <span ref={barRef} className={`block h-full w-full origin-left rounded-full transition-colors duration-300 ${BAR[n.state]}`} style={{ transform: 'scaleX(0)' }} />
      </div>
      <div className="mt-2 flex h-6 items-center gap-2">
        <AnimatePresence mode="wait" initial={false}>
          <motion.span key={n.log} initial={{ opacity: 0, y: 3 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.18 }}
            className={`min-w-0 truncate font-mono text-[11px] ${wait ? 'text-st-wait' : n.log.startsWith('✓') ? 'text-st-ok' : 'text-fg-3'}`}>
            {n.log}
          </motion.span>
        </AnimatePresence>
        {wait && (
          <button type="button" onFocus={() => { held.current = true; }} onBlur={(e) => { if (e.relatedTarget) held.current = false; }} onClick={() => onAllow(id)}
            className="ml-auto shrink-0 rounded-md border border-st-wait/50 bg-st-wait/10 px-2 py-0.5 font-mono text-[11px] text-st-wait transition-colors hover:bg-st-wait/20">
            Permitir
          </button>
        )}
      </div>
    </div>
  );
}

export default function FlowDemo() {
  const reduced = useReducedMotion(), paused = useAnimPaused();
  const rootRef = useRef(null), canvasRef = useRef(null), clockRef = useRef(null), tabRefs = useRef({});
  const nodeEls = useRef({}), barEls = useRef({});
  const inView = useInView(rootRef, { amount: 0.3 });
  const [key, setKey] = useState('feature');
  const keyRef = useRef(key);
  const flow = FLOWS[key];
  const cols = useMemo(() => phasesOf(flow), [flow]);
  const edgeList = useMemo(() => edgesOf(flow), [flow]);
  const sim = useRef(null);
  if (!sim.current) sim.current = freshSim(FLOWS.feature);
  const [view, setView] = useState(() => snap(FLOWS.feature, sim.current));
  const [phase, setPhase] = useState('idle'); // idle | running | done
  const [runId, setRunId] = useState('run_—');
  const played = useRef(new Set());
  const autoNext = useRef(false);

  const commit = useCallback(() => setView(snap(FLOWS[keyRef.current], sim.current)), []);
  // barras: sempre o valor da simulação (escrito direto, sem estado do React)
  const paintBars = () => { for (const [id, x] of Object.entries(sim.current.st)) { const el = barEls.current[id]; if (el) el.style.transform = `scaleX(${x.p.toFixed(3)})`; } };
  useLayoutEffect(paintBars);

  const finish = useCallback((f) => {
    sim.current.status = reduced || paused ? `✓ Run concluído · ${f.done}` : `✓ Run concluído em ${fmtClock(sim.current.t)} · ${f.done}`;
    setPhase('done');
    commit();
  }, [reduced, paused, commit]);

  const start = useCallback(() => {
    const k = keyRef.current, f = FLOWS[k];
    sim.current = freshSim(f);
    played.current.add(k);
    setRunId(randRun());
    if (clockRef.current) clockRef.current.textContent = '00:00';
    if (reduced || paused) { // sem animação: o pedido de rodar mostra o fluxo concluído
      for (const s of f.steps) Object.assign(sim.current.st[s.id], { state: 'completed', p: 1, log: `✓ ${s.log[s.log.length - 1]}` });
      Object.assign(sim.current.st.delivery, { state: 'completed', p: 1, log: f.done });
      finish(f);
      return;
    }
    sim.current.status = `Rodando ${f.steps.length} etapas, até ${f.par} em paralelo.`;
    setPhase('running');
    commit();
  }, [reduced, paused, finish, commit]);

  const pick = (k, focus = false) => {
    if (focus) tabRefs.current[k]?.focus();
    if (k === keyRef.current) return;
    keyRef.current = k;
    autoNext.current = true;
    sim.current = freshSim(FLOWS[k]);
    if (clockRef.current) clockRef.current.textContent = '00:00';
    setKey(k); setPhase('idle'); setRunId('run_—');
    setView(snap(FLOWS[k], sim.current));
  };
  const onTabKey = (e) => {
    const dir = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (!dir) return;
    e.preventDefault();
    const i = FLOW_KEYS.indexOf(keyRef.current);
    pick(FLOW_KEYS[(i + dir + FLOW_KEYS.length) % FLOW_KEYS.length], true);
  };
  const allow = useCallback((id) => {
    const s = sim.current, x = s.st[id];
    if (x?.state !== 'waiting') return;
    x.user = true; x.waitT = 0;
    if (!paused) return;
    // pausado não há laço: o clique leva a simulação até o fim de uma vez
    const f = FLOWS[keyRef.current];
    for (let i = 0; i < 5000 && s.st.delivery.state !== 'completed'; i++) { s.t += 0.1; advance(f, s, 0.1); }
    if (clockRef.current) clockRef.current.textContent = fmtClock(s.t);
    finish(f);
  }, [paused, finish]);

  // laço da simulação: só com o bloco na tela (sai da tela = pausa; volta = continua de onde parou)
  useEffect(() => {
    if (phase !== 'running' || !inView || paused) return undefined;
    const f = FLOWS[key];
    let raf = 0, last = performance.now();
    const frame = (now) => {
      const dt = Math.min(0.1, (now - last) / 1000); last = now;
      const s = sim.current;
      s.t += dt;
      const changed = advance(f, s, dt);
      paintBars();
      if (clockRef.current) clockRef.current.textContent = fmtClock(s.t);
      if (s.st.delivery.state === 'completed') { finish(f); return; }
      if (changed) commit();
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [phase, inView, paused, key, finish, commit]);

  // roda sozinho na primeira vez que aparece e ao trocar de exemplo
  useEffect(() => {
    if (!inView || paused || phase !== 'idle') return undefined;
    if (!autoNext.current && played.current.has(key)) return undefined;
    const t = setTimeout(() => { autoNext.current = false; start(); }, 550);
    return () => clearTimeout(t);
  }, [inView, paused, phase, key, start]);

  // fios entre as etapas (só no layout lado a lado; empilhado no celular, a dependência aparece em texto)
  const [geo, setGeo] = useState({ w: 0, h: 0, edges: [] });
  const layout = useCallback(() => {
    const box = canvasRef.current; if (!box) return;
    const out = [];
    for (const e of edgeList) {
      const a = relRect(nodeEls.current[e.from], box), b = relRect(nodeEls.current[e.to], box);
      if (!a || !b) continue;
      if (b.x < a.x + a.w - 2) { setGeo({ w: box.offsetWidth, h: box.offsetHeight, edges: [] }); return; }
      const x1 = a.x + a.w, y1 = a.y + a.h / 2, x2 = b.x, y2 = b.y + b.h / 2, dx = (x2 - x1) / 2;
      out.push({ ...e, d: `M${x1} ${y1} C${x1 + dx} ${y1} ${x2 - dx} ${y2} ${x2} ${y2}`, x2, y2, mx: (x1 + x2) / 2, my: (y1 + y2) / 2, roomy: x2 - x1 >= 64 });
    }
    setGeo({ w: box.offsetWidth, h: box.offsetHeight, edges: out });
  }, [edgeList]);
  useLayoutEffect(() => { layout(); }, [layout]);
  useResize(canvasRef, layout);

  const nCols = cols.length + 1;
  const busy = phase === 'running' && !paused; // pausado no meio, o botão conclui
  const btnLabel = busy ? 'Rodando…' : phase === 'running' ? 'Concluir' : phase === 'done' ? 'Rodar de novo' : 'Rodar missão';

  return (
    <div ref={rootRef} className={`relative overflow-hidden rounded-2xl border border-white/10 bg-ink-900 ${inView && !paused ? '' : 'fx-paused'}`}>
      {/* topo: exemplos, run, relógio e botão */}
      <div className="relative flex flex-col gap-3 border-b border-white/[.06] p-3 sm:p-4 lg:flex-row lg:items-center">
        <div role="tablist" aria-label="Exemplos de missão" onKeyDown={onTabKey}
          className="flex min-w-0 gap-1 overflow-x-auto rounded-xl border border-white/[.07] bg-ink-950/60 p-1 [scrollbar-width:none]">
          {FLOW_KEYS.map((k) => {
            const on = k === key, f = FLOWS[k];
            return (
              <button key={k} ref={(el) => { tabRefs.current[k] = el; }} type="button" role="tab" id={`flow-tab-${k}`} aria-selected={on} aria-controls="flow-panel"
                tabIndex={on ? 0 : -1} onClick={() => pick(k)}
                className={`relative shrink-0 rounded-lg px-3 py-1.5 text-[13px] transition-colors ${on ? 'text-fg' : 'text-fg-3 hover:text-fg-2'}`}>
                {on && <motion.span layoutId="flow-tab-pill" aria-hidden="true" className="absolute inset-0 rounded-lg border border-white/10 bg-white/[.08]" transition={{ type: 'spring', bounce: 0.18, duration: 0.45 }} />}
                <span className="relative flex items-center gap-2"><Icon name={f.icon} className="size-3.5" />{f.tab}</span>
              </button>
            );
          })}
        </div>
        <div className="flex items-center gap-3 lg:ml-auto">
          <span className="font-mono text-[11.5px] text-fg-4">{runId}</span>
          <span className="flex items-center gap-1.5 font-mono text-[12px] text-fg-2"><Icon name="clock" className="size-3.5 text-fg-4" /><span ref={clockRef} className="tabular-nums">00:00</span></span>
          <Btn variant={busy ? 'ghost' : 'primary'} onClick={busy ? undefined : start} aria-disabled={busy} className="ml-auto lg:ml-0">
            <Icon name={phase === 'done' ? 'refresh' : 'play'} className="size-3.5" />{btnLabel}
          </Btn>
        </div>
      </div>

      <div id="flow-panel" role="tabpanel" aria-labelledby={`flow-tab-${key}`} className="relative p-4 sm:p-6">
        <p className="mb-5 flex items-start gap-2 text-[14.5px] text-fg-2"><span className="mt-0.5 font-mono text-[11px] uppercase tracking-[.12em] text-fg-4">Objetivo</span>{flow.goal}</p>
        <div ref={canvasRef} className="relative">
          <svg aria-hidden="true" className="pointer-events-none absolute inset-0 h-full w-full overflow-visible" viewBox={`0 0 ${geo.w || 1} ${geo.h || 1}`} preserveAspectRatio="none">
            {geo.edges.map((e) => {
              const f = view.nodes[e.from]?.state, t = view.nodes[e.to]?.state;
              const done = f === 'completed' && t === 'completed', live = f === 'completed' && ACTIVE.has(t);
              return (
                <g key={`${e.from}-${e.to}`}>
                  <path d={e.d} fill="none" strokeWidth="1.5" strokeDasharray={e.cont ? '4 4' : undefined}
                    className={`transition-[stroke] duration-500 ${done ? 'stroke-st-ok/55' : live ? 'stroke-ember-400/40' : 'stroke-white/[.14]'}`} />
                  {live && (
                    <>
                      <path d={e.d} pathLength="1" fill="none" strokeWidth="7" strokeLinecap="round" className="fx-flow stroke-ember-400/25" style={{ '--fx-dur': '1.1s' }} />
                      <path d={e.d} pathLength="1" fill="none" strokeWidth="2.2" strokeLinecap="round" className="fx-flow stroke-ember-200" style={{ '--fx-dur': '1.1s' }} />
                    </>
                  )}
                  <circle cx={e.x2} cy={e.y2} r="3" className={done ? 'fill-st-ok' : live ? 'fill-ember-300' : 'fill-white/25'} />
                  {e.cont && e.roomy && <text x={e.mx} y={e.my - 8} textAnchor="middle" className="fill-ember-200 font-mono text-[10px]">continua</text>}
                </g>
              );
            })}
          </svg>
          <div className={`flex flex-col gap-5 lg:grid lg:gap-y-0 ${nCols >= 5 ? "lg:gap-x-8" : "lg:gap-x-12"}`} style={{ gridTemplateColumns: `repeat(${nCols}, minmax(0, 1fr))` }}>
            {[...cols, null].map((col, c) => (
              <div key={c} className="flex flex-col gap-3">
                <p className="font-mono text-[10.5px] uppercase tracking-[.14em] text-fg-4 lg:text-center">{col ? `fase ${c + 1}` : 'entrega'}</p>
                {/* rótulos alinhados no topo; as etapas centralizadas na altura da coluna mais alta */}
                <div className="flex flex-1 flex-col justify-center gap-3">
                  {(col ?? [null]).map((s) => {
                    const id = s ? s.id : 'delivery';
                    return (
                      <Node key={`${key}-${id}`} id={id} step={s} n={view.nodes[id]} onAllow={allow}
                        nodeRef={(el) => { nodeEls.current[id] = el; }} barRef={(el) => { barEls.current[id] = el; }} />
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="relative flex flex-col gap-3 border-t border-white/[.06] px-4 py-3 sm:flex-row sm:items-center sm:px-6">
        <div className="flex items-center gap-2.5 text-[12.5px] text-fg-3">
          em paralelo agora
          <span className="flex gap-1" aria-hidden="true">
            {Array.from({ length: MAX_PARALLEL }, (_, i) => (
              <i key={i} className={`h-2 w-4 rounded-sm transition-colors duration-300 ${i >= flow.par ? 'border border-dashed border-white/15' : i < view.active ? 'bg-st-work' : 'bg-white/10'}`} />
            ))}
          </span>
          <span className="font-mono text-fg-2">{view.active} de {flow.par}</span>
        </div>
        <ul className="flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-fg-3 sm:ml-auto" aria-label="Legenda dos estados">
          {[['idle', 'na fila'], ['work', 'executando'], ['wait', 'aguardando você'], ['ok', 'concluída']].map(([d, t]) => (
            <li key={t} className="flex items-center gap-1.5"><Dot state={d} />{t}</li>
          ))}
        </ul>
      </div>
      <p role="status" className="relative border-t border-white/[.06] bg-ink-950/50 px-4 py-2.5 font-mono text-[12px] text-fg-2 sm:px-6">{view.status}</p>
    </div>
  );
}
