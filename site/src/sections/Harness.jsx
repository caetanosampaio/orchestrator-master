import React, { useState } from 'react';
import { AnimatePresence } from 'motion/react';
import { AiLogo, Icon } from '../components/ui/Icon.jsx';
import { Chapter, Reveal, SectionHeading, motion, useReducedMotion } from '../components/ui/motion.jsx';
import { GROUPS } from './router/routes.js';
import { Accent, Bars, Btn, Chip, DrawPath, EASE, EFFORT, Frame, Highlights, Note, Pills, card, pill } from './demos/ui.jsx';

/** Modelos de cada IA como o app oferece (server/providers/claude.js e codex.js). No Codex, "Padrão da CLI" = o modelo da conta. */
const MODELS = { claude: ['Fable', 'Opus', 'Sonnet', 'Haiku'], codex: ['Padrão da CLI', 'GPT-5 Codex', 'GPT-5', 'GPT-5 mini'] };
const AIS = [{ id: 'claude', label: 'Claude', ai: 'claude' }, { id: 'codex', label: 'Codex', ai: 'codex' }];
const EFF = { claude: ['low', 'medium', 'high', 'xhigh', 'max'], codex: ['low', 'medium', 'high', 'xhigh'] };
const AGENTS = ['Padrão do papel', 'revisor-rigoroso', 'testes-primeiro', 'sem-dependencias'];
const SKILLS = ['implementar-em-passos-pequenos', 'revisar-alteracoes', 'mapear-codigo', 'relato-de-conclusao', 'design-de-interface', 'backend-api', 'frontend-design', 'qualidade-e-testes', 'seguranca-pratica', 'depuracao-metodica', 'conteudo-e-copy', 'pesquisa-web-segura'];
const MAX_SKILLS = 6;
const fromRoute = (t) => { const [ai, m] = t.to.split(':'); return { ai, model: ai === 'codex' ? 'Padrão da CLI' : m[0].toUpperCase() + m.slice(1), effort: t.effort, agent: AGENTS[0], skills: t.skills }; };
const BASE = Object.fromEntries(GROUPS.flatMap((g) => g.tasks.map((t) => [t.id, fromRoute(t)])));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const PILOT = { ai: 'claude', model: 'Opus', effort: 'high' };

const COLS = 'lg:grid-cols-[1.5fr_.8fr_1fr_1fr_2fr]';

/** Roteamento: cada grupo de tarefa ligado às IAs que o atendem na tabela atual. As linhas se desenham ao aparecer. */
function RouteMap({ rows }) {
  const ends = AIS.map((a, i) => ({ ...a, y: 25 + i * 50, total: Object.values(rows).filter((r) => r.ai === a.id).length }));
  const links = GROUPS.flatMap((g, i) => ends.map((e) => ({ key: `${g.name}-${e.id}`, y1: 10 + i * 20, y2: e.y, n: g.tasks.filter((t) => rows[t.id].ai === e.id).length }))).filter((l) => l.n);
  return (
    <Reveal className={`${card} mt-10 p-4 sm:p-6`}>
      <p className="flex items-center gap-2 text-[14px] font-semibold text-fg"><Icon name="route" className="size-4 text-ember-300" />Roteamento atual: para onde vai cada grupo de tarefa</p>
      <div className="mt-4 grid grid-cols-[minmax(0,1.3fr)_minmax(36px,1fr)_minmax(0,1fr)] sm:h-[280px]">
        <ul className="grid grid-rows-5 gap-1.5">
          {GROUPS.map((g) => <li key={g.name} className="flex min-h-[46px] flex-col justify-center rounded-lg border border-white/10 bg-ink-950 px-3 py-1"><span className="text-[13px] font-semibold leading-tight text-fg">{g.name}</span><span className="text-[11.5px] text-fg-3">{AIS.map((a) => [a.label, g.tasks.filter((t) => rows[t.id].ai === a.id).length]).filter(([, n]) => n).map(([l, n]) => `${n} no ${l}`).join(' · ')}</span></li>)}
        </ul>
        <svg aria-hidden="true" viewBox="0 0 100 100" preserveAspectRatio="none" className="h-full w-full text-ember-300/55">
          {links.map((l, i) => <DrawPath key={l.key} d={`M0 ${l.y1} C50 ${l.y1} 50 ${l.y2} 100 ${l.y2}`} delay={i * 0.07} stroke="currentColor" strokeWidth={0.5 + l.n * 0.35} />)}
        </svg>
        <ul className="grid grid-rows-2 gap-1.5">
          {ends.map((e) => <li key={e.id} className="my-auto rounded-xl border border-ember-300/40 bg-ember-300/10 px-3 py-3"><span className="flex items-center gap-2 text-[14px] font-semibold text-fg"><AiLogo id={e.ai} className="size-4" />{e.label}</span><span className="mt-0.5 block text-[12.5px] tabular-nums text-fg-2">{e.total} tipos de tarefa</span></li>)}
        </ul>
      </div>
    </Reveal>
  );
}

/** "Quem faz cada tarefa" (o harness): a tabela de fábrica inteira, editável aqui como no app, e o piloto do Maestro. */
export default function Harness() {
  const reduced = useReducedMotion();
  const [rows, setRows] = useState(BASE), [open, setOpen] = useState('find-cause'), [filter, setFilter] = useState(null), [pilot, setPilot] = useState(PILOT), [pilotOpen, setPilotOpen] = useState(false);
  const set = (id, patch) => setRows((r) => ({ ...r, [id]: { ...r[id], ...patch } }));
  const setAi = (id, ai) => set(id, { ai, model: ai === 'codex' ? 'Padrão da CLI' : 'Sonnet', effort: EFF[ai].includes(rows[id].effort) ? rows[id].effort : 'xhigh' });
  const toggle = (id, sk) => { const cur = rows[id].skills; set(id, { skills: cur.includes(sk) ? cur.filter((x) => x !== sk) : cur.length < MAX_SKILLS ? [...cur, sk] : cur }); };
  const changed = Object.keys(BASE).filter((k) => !same(rows[k], BASE[k])).length;
  const use = { claude: 0, codex: 0 }; for (const r of Object.values(rows)) use[r.ai]++;
  return (
    <Chapter id="harness" labelledBy="harness-title">
      <div className="wrap">
        <SectionHeading center kicker="Harness" id="harness-title" title={<>Cada tarefa com <Accent>quem faz melhor.</Accent></>}
          sub="Para cada tipo de tarefa, qual IA faz, com qual modelo, quanto ela pensa, com qual agente e com quais skills. O Maestro consulta esta tabela antes de delegar. Clique numa linha e ajuste." />
        <RouteMap rows={rows} />
        <Reveal className="mt-4">
          <Frame label="Harness de demonstração" title="Quem faz cada tarefa" right={<><span>{use.claude} no Claude · {use.codex} no Codex</span>{changed > 0 && <Btn variant="ghost" onClick={() => setRows(BASE)}>Restaurar a tabela ({changed})</Btn>}</>}>
            <div className="border-b border-white/10 px-4 py-3">
              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-[14px]">
                <span className="flex items-center gap-2 font-semibold text-fg"><Icon name="flow" className="size-4 text-ember-300" />O Maestro</span>
                <span className="flex items-center gap-2 text-fg"><AiLogo id={pilot.ai} className="size-4" />{pilot.ai === 'claude' ? 'Claude Code' : 'Codex CLI'}</span><span className="text-fg">{pilot.model}</span>
                <span className="flex items-center gap-2 text-fg-2"><Bars effort={pilot.effort} />{EFFORT[pilot.effort][0]}</span>
                <Btn variant="ghost" className="ml-auto" aria-expanded={pilotOpen} onClick={() => setPilotOpen((o) => !o)}>{pilotOpen ? 'Fechar' : 'Mudar'}</Btn>
              </div>
              {pilotOpen && <div className="mt-3 grid gap-3 border-t border-white/10 pt-3 md:grid-cols-2">
                <div><p className="mb-1.5 text-[13px] text-fg-3">Modelo</p><Pills label="Modelo do Maestro" value={pilot.model} options={MODELS[pilot.ai].map((m) => ({ id: m, label: m }))} onChange={(model) => setPilot((p) => ({ ...p, model }))} /></div>
                <div><p className="mb-1.5 text-[13px] text-fg-3">Quanto pensa</p><Pills label="Esforço do Maestro" value={pilot.effort} options={EFF[pilot.ai].map((e) => ({ id: e, label: EFFORT[e][0] }))} onChange={(effort) => setPilot((p) => ({ ...p, effort }))} /></div>
              </div>}
            </div>
            <div className="flex flex-wrap items-center gap-3 border-b border-white/10 px-4 py-2.5"><span className="text-[13px] text-fg-3">Filtrar por IA</span><Pills label="Filtrar por IA" value={filter} options={[{ id: null, label: 'Todas' }, ...AIS]} onChange={setFilter} /></div>
            <div aria-hidden="true" className={`hidden gap-3 px-4 py-2 text-[12px] font-semibold uppercase tracking-wider text-fg-4 lg:grid ${COLS}`}><span>Tipo de tarefa</span><span>IA</span><span>Modelo</span><span>Quanto pensa</span><span>Skills</span></div>
            {GROUPS.map((g) => { const list = g.tasks.filter((t) => !filter || rows[t.id].ai === filter); if (!list.length) return null; return (
              <div key={g.name}>
                <p className="border-y border-white/[.06] bg-ink-950/60 px-4 py-1.5 text-[12px] font-semibold text-ember-300">{g.name}</p>
                {list.map((t) => { const r = rows[t.id], on = open === t.id, ch = !same(r, BASE[t.id]); return (
                  <div key={t.id} className={on ? 'bg-white/[.03]' : ''}>
                    <button type="button" aria-expanded={on} onClick={() => setOpen(on ? null : t.id)} className={`grid w-full grid-cols-2 items-center gap-x-3 gap-y-1.5 border-b border-white/[.06] px-4 py-2.5 text-left text-[14px] text-fg-2 outline-offset-[-3px] hover:bg-white/[.05] ${COLS}`}>
                      <span className="flex items-center gap-2 font-medium text-fg max-lg:col-span-2"><Icon name="chev" className={`size-3.5 text-ember-300 transition-transform ${on ? '' : '-rotate-90'}`} />{t.label}{ch && <Chip tone="border-ember-300/60 text-ember-300">mudou</Chip>}</span>
                      <span className="flex items-center gap-2"><AiLogo id={r.ai} className="size-4" />{r.ai === 'claude' ? 'Claude' : 'Codex'}</span><span>{r.model}</span><span className="flex items-center gap-2"><Bars effort={r.effort} />{EFFORT[r.effort][0]}</span>
                      <span className="flex flex-wrap gap-1 max-lg:col-span-2">{r.skills.length ? r.skills.map((x) => <Chip key={x}>{x}</Chip>) : <span className="text-fg-4">nenhuma skill</span>}</span>
                    </button>
                    <AnimatePresence initial={false}>
                      {on && <motion.div initial={reduced ? false : { height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={reduced ? undefined : { height: 0, opacity: 0 }} transition={{ duration: 0.3, ease: EASE }} className="overflow-hidden">
                        <div className="grid gap-x-8 gap-y-4 border-b border-white/10 px-4 pb-5 pt-4 lg:grid-cols-2">
                          <div><p className="mb-1.5 text-[13px] text-fg-3">IA: quem faz este tipo de tarefa</p><Pills label={`IA de ${t.label}`} value={r.ai} options={AIS} onChange={(v) => setAi(t.id, v)} /></div>
                          <div><p className="mb-1.5 text-[13px] text-fg-3">Modelo</p><Pills label={`Modelo de ${t.label}`} value={r.model} options={MODELS[r.ai].map((m) => ({ id: m, label: m }))} onChange={(model) => set(t.id, { model })} /></div>
                          <div><p className="mb-1.5 text-[13px] text-fg-3">Quanto pensa antes de responder</p><Pills label={`Esforço de ${t.label}`} value={r.effort} options={EFF[r.ai].map((e) => ({ id: e, label: EFFORT[e][0] }))} onChange={(effort) => set(t.id, { effort })} /></div>
                          <div><p className="mb-1.5 text-[13px] text-fg-3">Agente: a instrução com que ele trabalha</p><Pills label={`Agente de ${t.label}`} value={r.agent} options={AGENTS.map((a) => ({ id: a, label: a }))} onChange={(agent) => set(t.id, { agent })} /></div>
                          <div className="lg:col-span-2"><p className="mb-1.5 text-[13px] text-fg-3">Skills: o Maestro as cita na tarefa ({r.skills.length} de {MAX_SKILLS})</p><div role="group" aria-label={`Skills de ${t.label}`} className="flex flex-wrap gap-1.5">{SKILLS.map((x) => <button key={x} type="button" aria-pressed={r.skills.includes(x)} disabled={!r.skills.includes(x) && r.skills.length >= MAX_SKILLS} onClick={() => toggle(t.id, x)} className={`${pill(r.skills.includes(x))} font-mono !text-[12px] disabled:opacity-40`}>{r.skills.includes(x) && <Icon name="check" className="size-3" />}{x}</button>)}</div></div>
                          <div className="flex flex-wrap items-center gap-3 rounded-lg border border-white/10 bg-ink-950 px-3 py-2 lg:col-span-2"><code className="min-w-0 flex-1 basis-[220px] break-words text-[12.5px] text-fg-2">send_task(pane, tarefa, task_type: "{t.id}") → {r.ai === 'claude' ? 'Claude' : 'Codex'} · {r.model} · {EFFORT[r.effort][0]}{r.agent !== AGENTS[0] ? ` · ${r.agent}` : ''}</code><Btn variant="ghost" disabled={!ch} onClick={() => setRows((x) => ({ ...x, [t.id]: BASE[t.id] }))}>Restaurar padrão</Btn></div>
                        </div>
                      </motion.div>}
                    </AnimatePresence>
                  </div>); })}
              </div>); })}
          </Frame>
        </Reveal>
        <Highlights cols="md:grid-cols-3" className="mt-4" items={[['flow', 'Um objetivo vira tarefas', '"Corrigir o login" vira 4 passos. Quem divide é o Maestro, o agente que pensa mais.'], ['route', 'Cada uma na IA certa', 'Ler o código vai para um modelo pequeno; escrever a parte nova, para um médio.'], ['clock', 'O limite da conta dura mais', 'O modelo caro só entra onde precisa decidir.']]} />
        <Note>Padrão de fábrica do FORGE. No app, a sua tabela vence a de fábrica, e dá para compartilhá-la com o time por um código.</Note>
      </div>
    </Chapter>
  );
}
