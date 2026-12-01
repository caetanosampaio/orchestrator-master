import React, { useState } from 'react';
import { AiLogo } from '../components/ui/Icon.jsx';
import Button from '../components/ui/Button.jsx';
import PixelIcon from '../components/ui/PixelIcon.jsx';
import { Chapter, Reveal, SectionHeading } from '../components/ui/motion.jsx';
import { gearScene } from '../pixel/scenes/world.js';
import { GROUPS } from './router/routes.js';
import { Bars, Chip, EFFORT, Frame, Note, Pills } from './demos/ui.jsx';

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
const PILOT = { ai: 'claude', model: 'Opus', effort: 'high', reserve: 'Sonnet' };

/** "Quem faz cada tarefa" (o harness): a tabela de fábrica inteira, editável aqui como no app, e o piloto do Maestro. */
export default function Harness() {
  const [rows, setRows] = useState(BASE), [open, setOpen] = useState('find-cause'), [filter, setFilter] = useState(null), [pilot, setPilot] = useState(PILOT), [pilotOpen, setPilotOpen] = useState(false);
  const set = (id, patch) => setRows((r) => ({ ...r, [id]: { ...r[id], ...patch } }));
  const setAi = (id, ai) => set(id, { ai, model: ai === 'codex' ? 'Padrão da CLI' : 'Sonnet', effort: EFF[ai].includes(rows[id].effort) ? rows[id].effort : 'xhigh' });
  const toggle = (id, sk) => { const cur = rows[id].skills; set(id, { skills: cur.includes(sk) ? cur.filter((x) => x !== sk) : cur.length < MAX_SKILLS ? [...cur, sk] : cur }); };
  const changed = Object.keys(BASE).filter((k) => !same(rows[k], BASE[k])).length;
  const use = { claude: 0, codex: 0 }; for (const r of Object.values(rows)) use[r.ai]++;
  return (
    <Chapter id="harness" labelledBy="harness-title" scene={gearScene} className="!pb-36 !pt-40">
      <div className="wrap">
        <SectionHeading center icon="anvil" kicker="Harness" id="harness-title" title={<span className="t-hard">A sala das máquinas: <span className="text-molten">quem faz cada tarefa.</span></span>}
          sub={<span className="t-soft text-fg">Para cada tipo de tarefa, qual IA faz, com qual modelo, quanto ela pensa, com qual agente e com quais skills. O Maestro consulta esta tabela antes de delegar. Clique numa linha e ajuste.</span>} />
        <Reveal className="mt-10">
          <Frame label="Harness de demonstração" title="Quem faz cada tarefa" right={<><span>{use.claude} no Claude · {use.codex} no Codex</span>{changed > 0 && <Button size="xs" variant="ghost" onClick={() => setRows(BASE)}>Restaurar a tabela ({changed})</Button>}</>}>
            <div className="border-b-2 border-black/40 bg-ink-850 px-4 py-3">
              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-[14px]">
                <span className="flex items-center gap-2 font-pixel text-[25px] text-fg"><PixelIcon name="star" size={26} />O Maestro</span>
                <span className="flex items-center gap-2 text-fg"><AiLogo id={pilot.ai} className="size-4" />{pilot.ai === 'claude' ? 'Claude Code' : 'Codex CLI'}</span><span className="text-fg">{pilot.model}</span>
                <span className="flex items-center gap-2 text-fg-2"><Bars effort={pilot.effort} />{EFFORT[pilot.effort][0]}</span><span className="text-fg-3">Reserva: {pilot.reserve}</span>
                <Button size="xs" variant="ghost" className="ml-auto" aria-expanded={pilotOpen} onClick={() => setPilotOpen((o) => !o)}>{pilotOpen ? 'Fechar' : 'Mudar'}</Button>
              </div>
              {pilotOpen && <div className="mt-3 grid gap-3 border-t-2 border-[#2c2258] pt-3 md:grid-cols-3">
                <div><p className="mb-1.5 text-[13px] text-fg-3">Modelo</p><Pills label="Modelo do Maestro" value={pilot.model} options={MODELS[pilot.ai].map((m) => ({ id: m, label: m }))} onChange={(model) => setPilot((p) => ({ ...p, model }))} /></div>
                <div><p className="mb-1.5 text-[13px] text-fg-3">Quanto pensa</p><Pills label="Esforço do Maestro" value={pilot.effort} options={EFF[pilot.ai].map((e) => ({ id: e, label: EFFORT[e][0] }))} onChange={(effort) => setPilot((p) => ({ ...p, effort }))} /></div>
                <div><p className="mb-1.5 text-[13px] text-fg-3">Reserva (quando o limite do principal acaba)</p><Pills label="Reserva do Maestro" value={pilot.reserve} options={MODELS[pilot.ai].map((m) => ({ id: m, label: m }))} onChange={(reserve) => setPilot((p) => ({ ...p, reserve }))} /></div>
              </div>}
            </div>
            <div className="flex flex-wrap items-center gap-3 border-b-2 border-black/40 bg-ink-900 px-4 py-2.5"><span className="text-[13px] text-fg-3">Filtrar por IA</span><Pills label="Filtrar por IA" value={filter} options={[{ id: null, label: 'Todas' }, ...AIS]} onChange={setFilter} /></div>
            <div className="overflow-x-auto"><div className="min-w-[860px]">
              <div aria-hidden="true" className="grid grid-cols-[1.5fr_.9fr_1fr_1fr_2fr] gap-3 px-4 py-2 text-[12.5px] text-fg-3"><span>Tipo de tarefa</span><span>IA</span><span>Modelo</span><span>Quanto pensa</span><span>Skills</span></div>
              {GROUPS.map((g) => { const list = g.tasks.filter((t) => !filter || rows[t.id].ai === filter); if (!list.length) return null; return (
                <div key={g.name}>
                  <p className="bg-[#221a47] px-4 py-1 font-pixel text-[21px] text-ember-300">{g.name}</p>
                  {list.map((t) => { const r = rows[t.id], on = open === t.id, ch = !same(r, BASE[t.id]); return (
                    <div key={t.id} className={on ? 'bg-[#1f1746]' : ''}>
                      <button type="button" aria-expanded={on} onClick={() => setOpen(on ? null : t.id)} className="grid w-full grid-cols-[1.5fr_.9fr_1fr_1fr_2fr] items-center gap-3 border-b border-[#221a47] px-4 py-2.5 text-left text-[14.5px] text-fg-2 outline-offset-[-3px] hover:bg-[#2c2258]">
                        <span className="flex items-center gap-2 text-fg"><span aria-hidden="true" className={`text-ember-300 ${on ? 'rotate-90' : ''}`}>▸</span>{t.label}{ch && <Chip tone="border-[#ffc95c] text-[#ffc95c]">mudou</Chip>}</span>
                        <span className="flex items-center gap-2"><AiLogo id={r.ai} className="size-4" />{r.ai === 'claude' ? 'Claude' : 'Codex'}</span><span>{r.model}</span><span className="flex items-center gap-2"><Bars effort={r.effort} />{EFFORT[r.effort][0]}</span>
                        <span className="flex flex-wrap gap-1">{r.skills.length ? r.skills.map((x) => <Chip key={x}>{x}</Chip>) : <span className="text-fg-4">nenhuma</span>}</span>
                      </button>
                      {on && <div className="grid gap-x-8 gap-y-4 border-b-2 border-[#3a2d70] px-5 pb-5 pt-4 lg:grid-cols-2">
                        <div><p className="mb-1.5 text-[13px] text-fg-3">IA: quem faz este tipo de tarefa</p><Pills label={`IA de ${t.label}`} value={r.ai} options={AIS} onChange={(v) => setAi(t.id, v)} /></div>
                        <div><p className="mb-1.5 text-[13px] text-fg-3">Modelo</p><Pills label={`Modelo de ${t.label}`} value={r.model} options={MODELS[r.ai].map((m) => ({ id: m, label: m }))} onChange={(model) => set(t.id, { model })} /></div>
                        <div><p className="mb-1.5 text-[13px] text-fg-3">Quanto pensa antes de responder</p><Pills label={`Esforço de ${t.label}`} value={r.effort} options={EFF[r.ai].map((e) => ({ id: e, label: EFFORT[e][0] }))} onChange={(effort) => set(t.id, { effort })} /></div>
                        <div><p className="mb-1.5 text-[13px] text-fg-3">Agente: a instrução com que ele trabalha</p><Pills label={`Agente de ${t.label}`} value={r.agent} options={AGENTS.map((a) => ({ id: a, label: a }))} onChange={(agent) => set(t.id, { agent })} /></div>
                        <div className="lg:col-span-2"><p className="mb-1.5 text-[13px] text-fg-3">Skills: o Maestro as cita na tarefa ({r.skills.length} de {MAX_SKILLS})</p><div role="group" aria-label={`Skills de ${t.label}`} className="flex flex-wrap gap-1.5">{SKILLS.map((x) => { const sel = r.skills.includes(x); return <button key={x} type="button" aria-pressed={sel} disabled={!sel && r.skills.length >= MAX_SKILLS} onClick={() => toggle(t.id, x)} className={`border-2 px-2 py-1 font-mono text-[12px] disabled:opacity-40 ${sel ? 'border-[#6fe0e0] bg-[#17444e] text-fg' : 'border-[#3a2d70] text-fg-3 hover:text-fg'}`}>{x}</button>; })}</div></div>
                        <div className="flex flex-wrap items-center gap-3 bg-ink-950 px-3 py-2 lg:col-span-2"><code className="min-w-0 flex-1 break-words text-[12.5px] text-fg-2">send_task(pane, tarefa, task_type: "{t.id}") → {r.ai === 'claude' ? 'Claude' : 'Codex'} · {r.model} · {EFFORT[r.effort][0]}{r.agent !== AGENTS[0] ? ` · ${r.agent}` : ''}</code><Button size="xs" variant="ghost" disabled={!ch} onClick={() => setRows((x) => ({ ...x, [t.id]: BASE[t.id] }))}>Restaurar padrão</Button></div>
                      </div>}
                    </div>); })}
                </div>); })}
            </div></div>
          </Frame>
        </Reveal>
        <ul className="mt-10 grid gap-5 md:grid-cols-3">{[['scroll', 'Um objetivo vira tarefas', '"Corrigir o login" vira 4 passos. Quem divide é o Maestro, o agente que pensa mais.'], ['anvil', 'Cada uma na IA certa', 'Ler o código vai para um modelo pequeno; escrever a parte nova, para um médio.'], ['hourglass', 'O limite da conta dura mais', 'O modelo caro só entra onde precisa decidir.']].map(([i, a, b], k) => <Reveal as="li" key={a} delay={k * 0.06} className="panel flex gap-4 p-5"><PixelIcon name={i} size={44} /><span><b className="block font-pixel text-[27px] leading-none text-fg">{a}</b><span className="mt-2 block text-[14.5px] text-fg-2">{b}</span></span></Reveal>)}</ul>
        <Note>Padrão de fábrica do FORGE. No app, a sua tabela vence a de fábrica, e dá para compartilhá-la com o time por um código.</Note>
      </div>
    </Chapter>
  );
}
