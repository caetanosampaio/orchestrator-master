import React, { useEffect, useRef, useState } from 'react';
import { AiLogo, Icon } from '../components/ui/Icon.jsx';
import { Chapter, Reveal, SectionHeading, motion, useInView, useReducedMotion } from '../components/ui/motion.jsx';
import { Accent, Bars, Btn, Chip, Dot, EASE, EFFORT, Frame, Note, Pills, ROLE, ROLE_COLOR, card, field, useAnimPaused } from './demos/ui.jsx';
import { MAX_AGENTS, MAX_SLOTS, ROLES, TEAMS } from './demos/teams.js';

const AI_MODEL = { claude: ['Opus', 'high'], codex: ['Padrão da CLI', 'medium'], gemini: ['Pro', null], cursor: ['Automático', null], copilot: ['Automático', null] };
/** IAs que cabem em cada papel de um time: Cursor e Copilot só recebem tarefas (docs/AGENTES.md). */
const FIT = { maestro: ['claude', 'codex', 'gemini'], other: ['claude', 'codex', 'gemini', 'cursor', 'copilot'] };
const fits = (role) => FIT[role] ?? FIT.other;

/** A ficha de um papel: o que faz, o que pode, o que não pode e as skills. */
function Sheet({ r, full }) {
  return (
    <article aria-labelledby={`papel-${r.id}`} className={`${card} flex w-full flex-col overflow-hidden p-5 transition-colors hover:border-white/25`}>
      <span aria-hidden="true" className="h-1 w-10 rounded-[999px]" style={{ background: ROLE_COLOR[r.id] }} />
      <h3 id={`papel-${r.id}`} className="mt-3 text-[19px] font-semibold text-fg">{r.title}</h3>
      <p className="mt-1.5 text-[13.5px] leading-relaxed text-fg-2">{r.what}</p>
      {full && <>
      <dl className="mt-4 grid gap-1.5 text-[12.5px]">{r.stats.map(([k, v]) => <div key={k} className="flex items-center gap-2"><dt className="w-[58px] text-fg-3">{k}</dt><dd className="flex flex-1 items-center gap-1"><span className="sr-only">{v} de 5</span>{[1, 2, 3, 4, 5].map((i) => <i key={i} aria-hidden="true" className={`h-1.5 flex-1 rounded-[999px] ${i <= v ? 'bg-ember-300' : 'bg-white/10'}`} />)}</dd></div>)}</dl>
      <ul className="mt-4 text-[13px] text-fg-2">{r.can.map((c) => <li key={c} className="flex gap-2"><Icon name="check" className="mt-1 size-3 text-st-ok" />{c}</li>)}<li className="flex gap-2 text-fg-3"><span aria-hidden="true" className="w-3 text-center">×</span><span>não {r.cannot}</span></li></ul>
      <p className="mt-auto flex flex-wrap gap-1 pt-4 font-mono">{r.skills.map((x) => <span key={x} className="min-w-0 max-w-full rounded-md border border-white/10 px-1.5 text-[11px] leading-[18px] text-fg-3 [overflow-wrap:anywhere]">{x}</span>)}</p>
      </>}
    </article>
  );
}

/** Montar um time: parte de um time pronto, muda a IA de cada vaga, acrescenta e tira vagas, e "abre" a equipe. */
function TeamBuilder() {
  const paused = useAnimPaused(), boxRef = useRef(null), inView = useInView(boxRef), reduced = useReducedMotion(), [team, setTeam] = useState('build'), [slots, setSlots] = useState(TEAMS[5].slots), [sel, setSel] = useState(1), [opened, setOpened] = useState(-1);
  const T = TEAMS.find((x) => x.id === team), pick = (id) => { setTeam(id); setSlots(TEAMS.find((x) => x.id === id).slots); setSel(1); setOpened(-1); };
  const change = (i, p) => { setSlots((l) => l.map((x, k) => (k === i ? { ...x, ...p } : x))); setOpened(-1); };
  const setAi = (i, ai) => change(i, { ai, model: ai === 'claude' && slots[i].role !== 'maestro' ? 'Sonnet' : AI_MODEL[ai][0], effort: AI_MODEL[ai][1], skills: ai === 'claude' ? slots[i].skills : [] });
  useEffect(() => { if (opened < 0 || opened >= slots.length) return undefined; if (paused) { setOpened(slots.length); return undefined; } if (!inView) return undefined; const t = setTimeout(() => setOpened((o) => o + 1), reduced ? 0 : 380); return () => clearTimeout(t); }, [opened, slots.length, reduced, paused, inView]);
  const cur = slots[Math.min(sel, slots.length - 1)], ci = Math.min(sel, slots.length - 1), done = opened >= slots.length, mixed = new Set(slots.map((x) => x.ai)).size;
  return (
    <div ref={boxRef}><Frame label="Montador de times de demonstração" title={<><Icon name="users" className="size-4" />Monte o seu time</>} right={<span>{slots.length} de {MAX_SLOTS} vagas · {mixed} {mixed === 1 ? 'IA' : 'IAs'}</span>}>
      <div className="border-b border-white/10 px-4 py-3"><p className="mb-2 text-[13px] text-fg-3">Comece por um dos 7 times prontos</p><Pills label="Times prontos" value={team} options={TEAMS.map((t) => ({ id: t.id, label: t.name }))} onChange={pick} /><p className="mt-2 text-[14px] text-fg-2">{T.tag}</p></div>
      <div className="grid lg:grid-cols-[minmax(0,1fr)_320px]">
        <ul className="grid content-start gap-2.5 p-4 sm:grid-cols-2">
          {slots.map((x, i) => { const on = i === ci, live = opened > i; return (
            <motion.li key={`${team}-${i}`} layout={!reduced} initial={reduced ? false : { opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35, delay: i * 0.05, ease: EASE }}>
              <button type="button" aria-pressed={on} onClick={() => setSel(i)} className={`flex h-full w-full items-start gap-3 rounded-xl border p-3 text-left outline-offset-[-2px] transition-colors ${on ? 'border-ember-300/60 bg-ember-300/[.07]' : 'border-white/10 bg-ink-950 hover:border-white/25'}`}>
                <span className="grid size-9 shrink-0 place-items-center rounded-lg border border-white/10 bg-white/[.04] text-fg"><AiLogo id={x.ai} className="size-4" /></span>
                <span className="min-w-0 flex-1"><span className="flex items-center gap-2 text-[14px] font-semibold text-fg"><i aria-hidden="true" className="size-2 rounded-[999px]" style={{ background: ROLE_COLOR[x.role] }} />{ROLE[x.role]}</span><span className="mt-0.5 block text-[13px] text-fg-2">{x.model}</span>{x.effort && <span className="flex items-center gap-1.5 text-[12px] text-fg-3"><Bars effort={x.effort} />{EFFORT[x.effort][0]}</span>}<span className={`mt-1 flex items-center gap-1.5 text-[12px] ${live ? 'text-st-ok' : 'text-fg-4'}`}><Dot state={live ? 'ok' : 'idle'} />{live ? 'terminal aberto' : `vaga ${i + 1}`}</span></span>
              </button>
            </motion.li>); })}
          {slots.length < MAX_SLOTS && <li className="flex"><button type="button" onClick={() => { setSlots((l) => [...l, { role: 'builder', ai: 'codex', model: 'Padrão da CLI', effort: 'medium', skills: [] }]); setSel(slots.length); setOpened(-1); }} className="min-h-[96px] w-full rounded-xl border border-dashed border-white/20 text-[14px] text-fg-3 hover:border-ember-300/60 hover:text-fg">+ vaga</button></li>}
        </ul>
        <aside className="flex flex-col gap-4 border-t border-white/10 bg-ink-950/60 p-4 lg:border-l lg:border-t-0">
          <p className="text-[15px] font-semibold text-fg">Vaga {ci + 1}: {ROLE[cur.role]}</p>
          <div><p className="mb-1.5 text-[13px] text-fg-3">Papel</p><Pills label="Papel da vaga" value={cur.role} options={['maestro', 'builder', 'reviewer', 'scout'].map((r) => ({ id: r, label: ROLE[r] }))} onChange={(role) => change(ci, fits(role).includes(cur.ai) ? { role } : { role, ai: 'claude', model: 'Opus', effort: 'high' })} /></div>
          <div><p className="mb-1.5 text-[13px] text-fg-3">IA</p><Pills label="IA da vaga" value={cur.ai} options={fits(cur.role).map((a) => ({ id: a, label: a[0].toUpperCase() + a.slice(1), ai: a }))} onChange={(ai) => setAi(ci, ai)} /></div>
          <div><p className="mb-1.5 text-[13px] text-fg-3">Skills da vaga</p><p className="flex flex-wrap gap-1">{cur.skills.length ? cur.skills.map((x) => <Chip key={x} tone="border-ember-300/35 text-ember-200">{x}</Chip>) : <span className="text-[13px] text-fg-4">as do papel</span>}</p></div>
          <div className="mt-auto flex flex-wrap gap-1.5"><Btn className="flex-1" onClick={() => setOpened(0)}>{done ? 'Abrir de novo' : opened >= 0 ? 'Abrindo…' : 'Abrir a equipe'}</Btn><Btn variant="ghost" disabled={slots.length < 2} onClick={() => { setSlots((l) => l.filter((_, k) => k !== ci)); setSel(0); setOpened(-1); }}>Tirar vaga</Btn></div>
          <p role="status" className="min-h-5 text-[13px] text-st-ok">{done ? `Equipe aberta: ${slots.length} terminais no Cockpit.` : ''}</p>
        </aside>
      </div>
    </Frame></div>
  );
}

const SEED = [{ n: 'revisor-rigoroso', i: 'Aponte defeitos por gravidade, com arquivo e linha. Nunca aprove sem rodar os testes da área.' }, { n: 'testes-primeiro', i: 'Escreva o teste que falha antes da correção. Nunca enfraqueça um teste para ele passar.' }, { n: 'sem-dependencias', i: 'Resolva com o que o projeto já tem. Dependência nova só com justificativa e o meu sinal.' }];
/** Os seus agentes: instruções com nome. Dá para criar e excluir aqui (nada sai desta página). */
function CustomAgents() {
  const [list, setList] = useState(SEED), [name, setName] = useState(''), [text, setText] = useState('');
  const add = (e) => { e.preventDefault(); const n = name.trim().slice(0, 40), i = text.trim().slice(0, 1500); if (!n || !i || list.length >= MAX_AGENTS) return; setList((l) => [{ n, i, mine: true }, ...l]); setName(''); setText(''); };
  return (
    <Frame label="Agentes personalizados de demonstração" title={<><Icon name="plus" className="size-4" />Seus agentes</>} right={<span>{list.length} de {MAX_AGENTS}</span>} className="flex h-full flex-col">
      <form onSubmit={add} className="flex flex-col gap-2.5 border-b border-white/10 p-4">
        <label className="flex flex-col gap-1 text-[13px] text-fg-3">Nome<input value={name} maxLength={40} onChange={(e) => setName(e.target.value)} placeholder="ex.: guardiao-da-api" autoComplete="off" spellCheck="false" className={`${field} h-10 font-mono text-[14px]`} /></label>
        <label className="flex flex-col gap-1 text-[13px] text-fg-3">Instrução<textarea value={text} maxLength={1500} rows={3} onChange={(e) => setText(e.target.value)} placeholder="Como ele deve trabalhar, e o que nunca fazer." className={`${field} resize-none py-2 text-[14px]`} /></label>
        <Btn type="submit" disabled={!name.trim() || !text.trim() || list.length >= MAX_AGENTS}>Criar agente</Btn>
      </form>
      <ul className="flex max-h-[420px] flex-col gap-2 overflow-y-auto p-4">
        {!list.length && <li className="rounded-xl border border-dashed border-white/15 px-3 py-6 text-center text-[13px] text-fg-3">Nenhum agente seu ainda. Crie o primeiro acima.</li>}
        {list.map((a, k) => <li key={`${a.n}-${list.length - k}`} className="rounded-xl border border-white/10 bg-ink-950 p-3"><p className="flex items-center gap-2"><b className="min-w-0 truncate font-mono text-[14px] font-semibold text-fg">{a.n}</b>{a.mine && <Chip tone="border-ember-300/60 text-ember-300">novo</Chip>}<button type="button" aria-label={`Excluir ${a.n}`} onClick={() => setList((l) => l.filter((_, i) => i !== k))} className="ml-auto grid size-8 shrink-0 place-items-center rounded-md text-fg-3 hover:bg-st-err/20 hover:text-fg">×</button></p><p className="mt-1 break-words text-[13.5px] text-fg-2">{a.i}</p></li>)}
      </ul>
    </Frame>
  );
}

export default function Agents() {
  const [full, setFull] = useState(false), [mine, setMine] = useState(false);
  return (
    <Chapter id="agentes" labelledBy="agentes-title">
      <div className="wrap !max-w-[1300px]">
        <SectionHeading center kicker="Agentes e equipes" id="agentes-title" title={<>Cada um com o seu <Accent>ofício.</Accent></>}
          sub="Cinco papéis, com permissões e skills próprias. Escolha a IA de cada um, crie os seus agentes e abra a equipe com um clique." />
        <ul className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">{ROLES.map((r, i) => <Reveal as="li" key={r.id} delay={i * 0.06} className="flex"><Sheet r={r} full={full} /></Reveal>)}</ul>
        <div className="mt-4 flex justify-center"><Btn variant="ghost" aria-expanded={full} onClick={() => setFull((v) => !v)}>{full ? 'Esconder os detalhes dos papéis' : 'Ver permissões e skills de cada papel'}</Btn></div>
        <Reveal className="mt-4"><TeamBuilder /></Reveal>
        <div className="mt-4 flex justify-center"><Btn variant="ghost" aria-expanded={mine} onClick={() => setMine((v) => !v)}>{mine ? 'Esconder os seus agentes' : 'Criar os seus próprios agentes'}</Btn></div>
        {/* escondido, não desmontado: o que a pessoa criou continua ali ao reabrir */}
        <div hidden={!mine}><div className="mt-4 grid items-stretch gap-4 lg:grid-cols-[1fr_1.15fr]">
          <Reveal><CustomAgents /></Reveal>
          <Reveal delay={0.06} className={`${card} flex flex-col justify-center gap-5 p-7 sm:p-9`}>
            <h3 className="text-[clamp(26px,3vw,36px)] font-semibold leading-tight text-fg">Uma instrução com nome, usada onde você quiser.</h3>
            <p className="text-[16px] text-fg-2">Escreva como aquele agente deve trabalhar e o que ele nunca deve fazer. Depois é só escolhê-lo numa linha do harness, ou entregá-lo ao Maestro.</p>
            <ul className="flex flex-col gap-3 text-[15px] text-fg-2">{['Até 20 agentes seus, com instrução de até 1.500 caracteres', 'Vão junto quando você compartilha o harness por código', 'Skills e MCPs por papel, sem tocar nos arquivos do seu projeto', '17 skills prontas: de depuração metódica a segurança prática'].map((x) => <li key={x} className="flex gap-2.5"><Icon name="check" className="mt-1 size-4 text-ember-300" />{x}</li>)}</ul>
          </Reveal>
        </div></div>
        <Note>O que você cria aqui fica só nesta página e some ao recarregar. Os traços das fichas são ilustrativos.</Note>
      </div>
    </Chapter>
  );
}
