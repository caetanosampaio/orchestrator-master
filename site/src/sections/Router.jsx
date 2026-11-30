import React, { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { AiLogo, ForgeGlyph, Icon } from '../components/ui/Icon.jsx';
import { Reveal, SectionHeading, motion, useInView, useReducedMotion } from '../components/ui/motion.jsx';
import { COUNT, EFFORTS, GROUPS, MODELS, ROLES, TASKS } from './router/routes.js';
import './router/router.css';

const MODEL = Object.fromEntries(MODELS.map((m) => [m.id, m]));
const curve = (x1, y1, x2, y2) => { const dx = (x2 - x1) * 0.5; return `M${x1},${y1} C${x1 + dx},${y1} ${x2 - dx},${y2} ${x2},${y2}`; };

/**
 * "Quem faz cada tarefa": a tabela de rotas de fábrica em três colunas (tarefas | modelos | detalhe). Na tela larga, um feixe
 * animado liga a tarefa escolhida ao modelo e o modelo ao detalhe. Sozinha, a vitrine percorre as tarefas devagar; qualquer
 * clique, tecla ou o botão de pausa encerra o ciclo.
 */
export default function Router() {
  const reduced = useReducedMotion();
  const uid = useId().replace(/:/g, '');
  const card = useRef(null);
  const body = useRef(null);
  const taskEls = useRef({});
  const modelEls = useRef({});
  const detailEl = useRef(null);
  const inView = useInView(card, { margin: '0px 0px -15% 0px' });

  const [sel, setSel] = useState(TASKS[0].id);
  const [auto, setAuto] = useState(true);
  const [touched, setTouched] = useState(false);
  const [geo, setGeo] = useState(null);

  const task = TASKS.find((x) => x.id === sel);
  const model = MODEL[task.to];
  const [effLabel, effLevel] = EFFORTS[task.effort];

  // ciclo automático lento, só na tela e sem movimento reduzido
  useEffect(() => {
    if (!auto || !inView || reduced) return undefined;
    const id = setInterval(() => setSel((s) => TASKS[(TASKS.findIndex((x) => x.id === s) + 1) % TASKS.length].id), 3400);
    return () => clearInterval(id);
  }, [auto, inView, reduced]);

  const pick = (id) => { setSel(id); setAuto(false); setTouched(true); };

  // geometria dos fios (só usada na tela larga, onde as três colunas ficam lado a lado)
  useLayoutEffect(() => {
    const el = body.current; if (!el) return undefined;
    const measure = () => {
      const b = el.getBoundingClientRect();
      const tasks = {}, models = {};
      for (const [id, n] of Object.entries(taskEls.current)) { if (!n) continue; const r = n.getBoundingClientRect(); tasks[id] = { x: r.right - b.left, y: r.top + r.height / 2 - b.top }; }
      for (const [id, n] of Object.entries(modelEls.current)) { if (!n) continue; const r = n.getBoundingClientRect(); models[id] = { xl: r.left - b.left, xr: r.right - b.left, y: r.top + r.height / 2 - b.top }; }
      const d = detailEl.current?.getBoundingClientRect();
      setGeo({ w: b.width, h: b.height, tasks, models, detail: d ? { x: d.left - b.left, y: d.top - b.top + 44 } : null });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // setas para cima/baixo percorrem as tarefas (além do Tab)
  const onListKey = (e) => {
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) return;
    const i = TASKS.findIndex((x) => taskEls.current[x.id] === document.activeElement);
    if (i < 0) return;
    e.preventDefault();
    const n = TASKS.length;
    const j = e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : (i + (e.key === 'ArrowDown' ? 1 : -1) + n) % n;
    taskEls.current[TASKS[j].id]?.focus();
    pick(TASKS[j].id);
  };

  const t = geo?.tasks[sel], m = geo?.models[task.to], d = geo?.detail;
  const p1 = t && m ? curve(t.x + 6, t.y, m.xl - 6, m.y) : null;
  const p2 = m && d ? curve(m.xr + 6, m.y, d.x - 6, d.y) : null;

  return (
    <section id="rotas" aria-labelledby="rotas-title" className="section">
      <div className="wrap">
        <SectionHeading kicker="Quem faz cada tarefa" id="rotas-title"
          title={<>A IA certa, <span className="text-molten">no modelo certo.</span></>}
          sub="Antes de delegar, o Maestro consulta uma tabela de rotas: 16 tipos de tarefa, cada um com IA, modelo, esforço e skills. O padrão já vem pronto, e você muda qualquer linha." />

        <Reveal className="panel mt-12 overflow-hidden">
          <div ref={card}>
            {/* piloto: o modelo do próprio Maestro */}
            <div className="flex flex-wrap items-center gap-x-4 gap-y-3 border-b border-white/[.06] bg-white/[.02] px-4 py-3.5 sm:px-6">
              <span className="grid size-9 place-items-center rounded-lg bg-paper text-paper-ink" aria-hidden="true"><ForgeGlyph className="size-6" /></span>
              <span className="flex flex-col leading-tight"><b className="text-[15px] font-[600] text-fg">Piloto</b><span className="text-[12.5px] text-fg-3">o Maestro</span></span>
              <span className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-ink-950/60 px-3 py-1.5 font-mono text-[12px] text-fg-2">
                <AiLogo id="claude" className="size-3.5" />Opus · esforço Alto · reserva Sonnet
              </span>
              <button type="button" onClick={() => { setAuto((a) => !a); setTouched(true); }}
                className="ml-auto inline-flex h-8 items-center gap-1.5 rounded-lg border border-white/10 px-2.5 font-mono text-[12px] text-fg-3 hover:border-white/20 hover:text-fg">
                <Icon name={auto ? 'clock' : 'play'} className="size-3.5" />{auto ? 'Pausar o ciclo' : 'Retomar o ciclo'}
              </button>
            </div>

            <div ref={body} className={`relative grid grid-cols-[minmax(0,1fr)] gap-8 p-4 sm:p-6 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,.78fr)_minmax(0,1.1fr)] lg:gap-14 ${inView ? '' : 'rtb-paused'}`}>
              {/* fios: todos apagados; o da tarefa escolhida acende e corre */}
              {geo && (
                <svg aria-hidden="true" className="pointer-events-none absolute inset-0 hidden lg:block" width={geo.w} height={geo.h}>
                  <defs>
                    <linearGradient id={`${uid}-g1`} gradientUnits="userSpaceOnUse" x1={t?.x ?? 0} y1="0" x2={m?.xl ?? 1} y2="0">
                      <stop offset="0" stopColor="#e8571c" stopOpacity=".2" /><stop offset=".5" stopColor="#ff7a2e" /><stop offset="1" stopColor="#ffc98a" />
                    </linearGradient>
                    <linearGradient id={`${uid}-g2`} gradientUnits="userSpaceOnUse" x1={m?.xr ?? 0} y1="0" x2={d?.x ?? 1} y2="0">
                      <stop offset="0" stopColor="#ffc98a" /><stop offset="1" stopColor="#ff7a2e" stopOpacity=".3" />
                    </linearGradient>
                  </defs>
                  {TASKS.map((x) => {
                    const a = geo.tasks[x.id], b = geo.models[x.to];
                    return a && b && x.id !== sel ? <path key={x.id} d={curve(a.x + 6, a.y, b.xl - 6, b.y)} fill="none" stroke="rgb(255 255 255 / .05)" strokeWidth="1" /> : null;
                  })}
                  {p1 && (
                    <>
                      <motion.path key={`a-${sel}`} d={p1} fill="none" stroke={`url(#${uid}-g1)`} strokeWidth="1.6"
                        initial={reduced ? false : { pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.55, ease: [0.2, 0.8, 0.2, 1] }} />
                      <path d={p1} pathLength="100" fill="none" stroke="#efebe2" strokeWidth="2.4" strokeLinecap="round" className="rtb-run" />
                    </>
                  )}
                  {p2 && (
                    <>
                      <motion.path key={`b-${sel}`} d={p2} fill="none" stroke={`url(#${uid}-g2)`} strokeWidth="1.6"
                        initial={reduced ? false : { pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.45, delay: 0.35, ease: [0.2, 0.8, 0.2, 1] }} />
                      <path d={p2} pathLength="100" fill="none" stroke="#efebe2" strokeWidth="2" strokeLinecap="round" className="rtb-run rtb-slow" />
                    </>
                  )}
                </svg>
              )}

              {/* tarefas */}
              <div className="relative flex flex-col gap-4" onKeyDown={onListKey}>
                {GROUPS.map((g, gi) => (
                  <div key={g.name} role="group" aria-labelledby={`${uid}-grp-${gi}`}>
                    <p id={`${uid}-grp-${gi}`} className="mb-1.5 font-mono text-[11px] uppercase tracking-[.14em] text-fg-4">{g.name}</p>
                    <div className="grid gap-1 sm:grid-cols-2 lg:grid-cols-1">
                      {g.tasks.map((x) => {
                        const on = x.id === sel;
                        return (
                          <button key={x.id} ref={(n) => { taskEls.current[x.id] = n; }} type="button" aria-pressed={on} onClick={() => pick(x.id)}
                            className={`group flex h-9 items-center gap-2 rounded-lg border px-2.5 text-left text-[14px] transition-colors duration-200 ${on
                              ? 'border-ember-400/45 bg-ember-500/[.1] text-fg'
                              : 'border-transparent text-fg-3 hover:border-white/[.08] hover:bg-white/[.03] hover:text-fg-2'}`}>
                            <span className="truncate">{x.label}</span>
                            <AiLogo id={MODEL[x.to].ai} className={`ml-auto size-3.5 transition-opacity ${on ? 'opacity-100' : 'opacity-40 group-hover:opacity-70'}`} />
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>

              {/* modelos, com quantas tarefas cada um recebe no padrão */}
              <ul className="relative grid grid-cols-1 gap-2.5 self-center sm:grid-cols-2 lg:grid-cols-1 lg:gap-4" aria-label="Modelos e quantas tarefas cada um recebe">
                {MODELS.map((x) => {
                  const on = x.id === task.to;
                  return (
                    <li key={x.id} ref={(n) => { modelEls.current[x.id] = n; }}
                      className={`flex items-center gap-3 rounded-xl border p-3 transition-[border-color,background-color,box-shadow] duration-300 ${on
                        ? 'border-ember-300/50 bg-ink-800 shadow-[0_10px_40px_-16px_rgb(0_0_0/.7)]'
                        : 'border-white/[.07] bg-ink-900/80'}`}>
                      <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-white/[.05]"><AiLogo id={x.ai} className="size-[18px]" /></span>
                      <span className="flex min-w-0 flex-col leading-tight">
                        <b className={`truncate text-[14.5px] font-[600] ${on ? 'text-fg' : 'text-fg-2'}`}>{x.name}</b>
                        <span className="truncate text-[12px] text-fg-4">{x.cli}</span>
                      </span>
                      <span className={`ml-auto whitespace-nowrap font-mono text-[12px] tabular-nums ${on ? 'text-ember-200' : 'text-fg-4'}`}>
                        {COUNT[x.id]} {COUNT[x.id] === 1 ? 'tarefa' : 'tarefas'}
                      </span>
                    </li>
                  );
                })}
              </ul>

              {/* detalhe da tarefa escolhida (anunciado só depois que a pessoa interage, para o ciclo não falar sozinho) */}
              <div ref={detailEl} className="relative self-center rounded-2xl border border-white/[.08] bg-ink-950/70 p-5 sm:p-6" aria-live={touched && !auto ? 'polite' : 'off'}>
                <motion.div key={sel} initial={reduced ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35, ease: [0.2, 0.8, 0.2, 1] }}>
                  <p className="font-mono text-[11px] uppercase tracking-[.14em] text-ember-300">{task.group}</p>
                  <h3 className="mt-1.5 text-[22px] tracking-[-.03em]">{task.label}</h3>
                  <dl className="mt-4 grid grid-cols-[auto_1fr] gap-x-6 gap-y-2.5 text-[14px]">
                    <dt className="text-fg-4">Quem</dt><dd className="text-fg">{ROLES[task.role]}</dd>
                    <dt className="text-fg-4">IA</dt><dd className="flex items-center gap-1.5 text-fg"><AiLogo id={model.ai} className="size-4" />{model.cli}</dd>
                    <dt className="text-fg-4">Modelo</dt><dd className="text-fg">{model.name}</dd>
                    <dt className="text-fg-4">Esforço</dt>
                    <dd className="flex items-center gap-2.5 text-fg">
                      <span className="flex gap-1" aria-hidden="true">
                        {[1, 2, 3, 4, 5].map((k) => (
                          <motion.i key={k} className="block h-3 w-1.5 rounded-sm" initial={false}
                            animate={{ backgroundColor: k <= effLevel ? '#ff9a4d' : 'rgba(255,255,255,.12)' }} transition={{ duration: 0.25, delay: reduced ? 0 : k * 0.04 }} />
                        ))}
                      </span>
                      {effLabel}
                    </dd>
                  </dl>
                  <p className="mt-4 font-mono text-[11px] uppercase tracking-[.14em] text-fg-4">skills da tarefa</p>
                  <div className="mt-2 flex min-h-7 flex-wrap gap-1.5">
                    {task.skills.length
                      ? task.skills.map((s) => <span key={s} className="rounded-full border border-white/10 bg-white/[.04] px-2.5 py-1 font-mono text-[11.5px] text-fg-2">{s}</span>)
                      : <span className="py-1 text-[13px] text-fg-4">nenhuma: tarefa simples</span>}
                  </div>
                  <p className="mt-4 break-words rounded-lg border border-white/[.06] bg-ink-900 px-3 py-2 font-mono text-[12px] text-fg-3">
                    <span className="text-ember-300">send_task</span>(pane, tarefa, task_type: <span className="text-fg">"{task.id}"</span>)
                  </p>
                </motion.div>
              </div>
            </div>

            <p className="border-t border-white/[.06] px-4 py-3.5 text-[13.5px] text-fg-3 sm:px-6">
              Padrão de fábrica do FORGE. Troque a IA, o modelo, o esforço ou as skills de qualquer linha. Cada tarefa continua esperando a sua aprovação.
            </p>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
