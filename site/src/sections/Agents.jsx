import React, { useEffect, useState } from 'react';
import { AiLogo } from '../components/ui/Icon.jsx';
import Button from '../components/ui/Button.jsx';
import PixelIcon from '../components/ui/PixelIcon.jsx';
import Smith from '../components/smith/Smith.jsx';
import { Chapter, Reveal, SectionHeading, motion, steps, useReducedMotion } from '../components/ui/motion.jsx';
import { yardScene } from '../pixel/scenes/world.js';
import { Bars, Chip, EFFORT, Frame, Note, Pills, ROLE, ROLE_COLOR } from './demos/ui.jsx';
import { MAX_AGENTS, MAX_SLOTS, ROLES, TEAMS } from './demos/teams.js';

const STAGE = Object.fromEntries(ROLES.map((r) => [r.id, r.stage]));
const AI_MODEL = { claude: ['Opus', 'high'], codex: ['Padrão da CLI', 'medium'], gemini: ['Pro', null], cursor: ['Automático', null], copilot: ['Automático', null] };
/** IAs que cabem em cada papel de um time: Cursor e Copilot só recebem tarefas (docs/AGENTES.md). */
const FIT = { maestro: ['claude', 'codex', 'gemini'], other: ['claude', 'codex', 'gemini', 'cursor', 'copilot'] };
const fits = (role) => FIT[role] ?? FIT.other;

/** A ficha de um papel: o retrato, o que faz, o que pode, o que não pode e as skills. */
function Sheet({ r }) {
  return (
    <article aria-labelledby={`papel-${r.id}`} className="parch light flex w-full flex-col">
      <div className="m-[6px] flex h-[150px] items-end justify-center border-b-4 border-edge" style={{ background: `linear-gradient(${ROLE_COLOR[r.id]}14, ${ROLE_COLOR[r.id]}4d), #0f0b26` }}><Smith stage={r.stage} mood="idle" mini quiet scale={4} /></div>
      <div className="flex flex-1 flex-col px-4 pb-6 pt-2">
        <h3 id={`papel-${r.id}`} className="flex items-center gap-2 text-[34px]"><i aria-hidden="true" className="size-4 border-2 border-[#140d26]" style={{ background: ROLE_COLOR[r.id] }} />{r.title}</h3>
        <p className="mt-1.5 text-[14px] text-fg-2">{r.what}</p>
        <dl className="mt-3 grid gap-1 text-[13px]">{r.stats.map(([k, v]) => <div key={k} className="flex items-center gap-2"><dt className="w-[58px] text-fg-3">{k}</dt><dd className="flex gap-[3px]" aria-label={`${v} de 5`}>{[1, 2, 3, 4, 5].map((i) => <i key={i} aria-hidden="true" className="size-3 border-2 border-[#4c3c8a]" style={{ background: i <= v ? '#ffb83d' : '#2c2258' }} />)}</dd></div>)}</dl>
        <ul className="mt-3 text-[13px] text-fg-2">{r.can.map((c) => <li key={c} className="flex gap-1.5"><PixelIcon name="check" size={16} className="mt-0.5" />{c}</li>)}<li className="flex gap-1.5 text-fg-3"><span aria-hidden="true" className="w-4 text-center font-[700] text-ember-300">×</span><span>não {r.cannot}</span></li></ul>
        <p className="mt-auto flex flex-wrap gap-1 pt-3">{r.skills.map((x) => <span key={x} className="bg-[#2c2258] px-1.5 font-mono text-[11px] leading-5 text-fg-2">{x}</span>)}</p>
      </div>
    </article>
  );
}

/** Montar um time: parte de um time pronto, muda a IA de cada vaga, acrescenta e tira vagas, e "abre" a equipe. */
function TeamBuilder() {
  const reduced = useReducedMotion(), [team, setTeam] = useState('build'), [slots, setSlots] = useState(TEAMS[5].slots), [sel, setSel] = useState(1), [opened, setOpened] = useState(-1);
  const T = TEAMS.find((x) => x.id === team), pick = (id) => { setTeam(id); setSlots(TEAMS.find((x) => x.id === id).slots); setSel(1); setOpened(-1); };
  const change = (i, p) => { setSlots((l) => l.map((x, k) => (k === i ? { ...x, ...p } : x))); setOpened(-1); };
  const setAi = (i, ai) => change(i, { ai, model: ai === 'claude' && slots[i].role !== 'maestro' ? 'Sonnet' : AI_MODEL[ai][0], effort: AI_MODEL[ai][1], skills: ai === 'claude' ? slots[i].skills : [] });
  useEffect(() => { if (opened < 0 || opened >= slots.length) return undefined; const t = setTimeout(() => setOpened((o) => o + 1), reduced ? 0 : 380); return () => clearTimeout(t); }, [opened, slots.length, reduced]);
  const cur = slots[Math.min(sel, slots.length - 1)], ci = Math.min(sel, slots.length - 1), done = opened >= slots.length, mixed = new Set(slots.map((x) => x.ai)).size;
  return (
    <Frame label="Montador de times de demonstração" title={<><PixelIcon name="flag" size={22} />Monte o seu time</>} right={<span>{slots.length} de {MAX_SLOTS} vagas · {mixed} {mixed === 1 ? 'IA' : 'IAs'}</span>}>
      <div className="border-b-2 border-black/40 bg-ink-850 px-4 py-3"><p className="mb-2 text-[13px] text-fg-3">Comece por um dos 7 times prontos</p><Pills label="Times prontos" value={team} options={TEAMS.map((t) => ({ id: t.id, label: t.name }))} onChange={pick} /><p className="mt-2 text-[14px] text-fg-2">{T.tag}</p></div>
      <div className="grid lg:grid-cols-[minmax(0,1fr)_320px]">
        <ul className="grid content-start gap-2.5 p-4 sm:grid-cols-2">
          {slots.map((x, i) => { const on = i === ci, live = opened > i; return (
            <motion.li key={`${team}-${i}`} initial={reduced ? false : { opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.22, delay: i * 0.05, ease: steps(4) }}>
              <button type="button" aria-pressed={on} onClick={() => setSel(i)} className={`flex h-full w-full items-end gap-2 border-2 p-2.5 text-left outline-offset-[-3px] ${on ? 'border-[#ffc95c] bg-[#2c2258]' : 'border-[#2c2258] bg-ink-950 hover:border-[#6f55bd]'}`}>
                <span className="h-[76px] w-[58px] shrink-0 overflow-hidden"><Smith stage={STAGE[x.role]} mood={live ? 'cheer' : 'idle'} mini quiet still={!live} scale={2} /></span>
                <span className="min-w-0 flex-1"><b className="block font-pixel text-[25px] leading-none" style={{ color: ROLE_COLOR[x.role] }}>{ROLE[x.role]}</b><span className="mt-1 flex items-center gap-1.5 text-[13px] text-fg"><AiLogo id={x.ai} className="size-3.5" />{x.model}</span>{x.effort && <span className="flex items-center gap-1.5 text-[12px] text-fg-3"><Bars effort={x.effort} />{EFFORT[x.effort][0]}</span>}<span className={`mt-1 flex items-center gap-1.5 text-[12px] ${live ? 'text-st-ok' : 'text-fg-4'}`}><span className={`dot ${live ? 'dot-ok' : 'dot-idle'}`} aria-hidden="true" />{live ? 'terminal aberto' : `vaga ${i + 1}`}</span></span>
              </button>
            </motion.li>); })}
          {slots.length < MAX_SLOTS && <li className="flex"><button type="button" onClick={() => { setSlots((l) => [...l, { role: 'builder', ai: 'codex', model: 'Padrão da CLI', effort: 'medium', skills: [] }]); setSel(slots.length); setOpened(-1); }} className="min-h-[112px] w-full border-2 border-dashed border-[#4c3c8a] font-pixel text-[25px] text-fg-3 hover:border-[#ffc95c] hover:text-fg">+ vaga</button></li>}
        </ul>
        <aside className="flex flex-col gap-4 border-t-2 border-black/40 bg-ink-950 p-4 lg:border-l-2 lg:border-t-0">
          <p className="font-pixel text-[26px] leading-none text-fg">Vaga {ci + 1}: {ROLE[cur.role]}</p>
          <div><p className="mb-1.5 text-[13px] text-fg-3">Papel</p><Pills label="Papel da vaga" value={cur.role} options={['maestro', 'builder', 'reviewer', 'scout'].map((r) => ({ id: r, label: ROLE[r] }))} onChange={(role) => change(ci, fits(role).includes(cur.ai) ? { role } : { role, ai: 'claude', model: 'Opus', effort: 'high' })} /></div>
          <div><p className="mb-1.5 text-[13px] text-fg-3">IA</p><Pills label="IA da vaga" value={cur.ai} options={fits(cur.role).map((a) => ({ id: a, label: a[0].toUpperCase() + a.slice(1), ai: a }))} onChange={(ai) => setAi(ci, ai)} /></div>
          <div><p className="mb-1.5 text-[13px] text-fg-3">Skills da vaga</p><p className="flex flex-wrap gap-1">{cur.skills.length ? cur.skills.map((x) => <Chip key={x} tone="border-[#2aa5c9] text-[#8ff0f0]">{x}</Chip>) : <span className="text-[13px] text-fg-4">as do papel</span>}</p></div>
          <div className="mt-auto flex flex-wrap gap-1"><Button size="sm" className="flex-1" onClick={() => setOpened(0)}>{done ? 'Abrir de novo' : opened >= 0 ? 'Abrindo…' : 'Abrir a equipe'}</Button><Button size="sm" variant="ghost" disabled={slots.length < 2} onClick={() => { setSlots((l) => l.filter((_, k) => k !== ci)); setSel(0); setOpened(-1); }}>Tirar vaga</Button></div>
          <p role="status" className="min-h-5 text-[13px] text-st-ok">{done ? `Equipe aberta: ${slots.length} terminais no Cockpit.` : ''}</p>
        </aside>
      </div>
    </Frame>
  );
}

const SEED = [{ n: 'revisor-rigoroso', i: 'Aponte defeitos por gravidade, com arquivo e linha. Nunca aprove sem rodar os testes da área.' }, { n: 'testes-primeiro', i: 'Escreva o teste que falha antes da correção. Nunca enfraqueça um teste para ele passar.' }, { n: 'sem-dependencias', i: 'Resolva com o que o projeto já tem. Dependência nova só com justificativa e o meu sinal.' }];
/** Os seus agentes: instruções com nome. Dá para criar e excluir aqui (nada sai desta página). */
function CustomAgents() {
  const [list, setList] = useState(SEED), [name, setName] = useState(''), [text, setText] = useState('');
  const add = (e) => { e.preventDefault(); const n = name.trim().slice(0, 40), i = text.trim().slice(0, 1500); if (!n || !i || list.length >= MAX_AGENTS) return; setList((l) => [{ n, i, mine: true }, ...l]); setName(''); setText(''); };
  return (
    <Frame label="Agentes personalizados de demonstração" title={<><PixelIcon name="scroll" size={22} />Seus agentes</>} right={<span>{list.length} de {MAX_AGENTS}</span>} className="flex h-full flex-col">
      <form onSubmit={add} className="flex flex-col gap-2 border-b-2 border-black/40 bg-ink-850 p-4">
        <label className="flex flex-col gap-1 text-[13px] text-fg-3">Nome<input value={name} maxLength={40} onChange={(e) => setName(e.target.value)} placeholder="ex.: guardiao-da-api" autoComplete="off" spellCheck="false" className="h-10 border-2 border-[#3a2d70] bg-ink-950 px-3 font-mono text-[14px] text-fg placeholder:text-fg-4" /></label>
        <label className="flex flex-col gap-1 text-[13px] text-fg-3">Instrução<textarea value={text} maxLength={1500} rows={3} onChange={(e) => setText(e.target.value)} placeholder="Como ele deve trabalhar, e o que nunca fazer." className="resize-none border-2 border-[#3a2d70] bg-ink-950 px-3 py-2 text-[14px] text-fg placeholder:text-fg-4" /></label>
        <Button type="submit" size="sm" disabled={!name.trim() || !text.trim() || list.length >= MAX_AGENTS}>Criar agente</Button>
      </form>
      <ul className="flex max-h-[420px] flex-col gap-2 overflow-y-auto p-4">{list.map((a, k) => <li key={`${a.n}-${list.length - k}`} className="border-2 border-[#2c2258] bg-ink-950 p-3"><p className="flex items-center gap-2"><b className="min-w-0 truncate font-mono text-[14px] font-[600] text-fg">{a.n}</b>{a.mine && <Chip tone="border-[#ffc95c] text-[#ffc95c]">novo</Chip>}<button type="button" aria-label={`Excluir ${a.n}`} onClick={() => setList((l) => l.filter((_, i) => i !== k))} className="ml-auto grid size-7 place-items-center text-fg-3 hover:bg-[#5a2638] hover:text-fg">×</button></p><p className="mt-1 break-words text-[13.5px] text-fg-2">{a.i}</p></li>)}</ul>
    </Frame>
  );
}

export default function Agents() {
  return (
    <Chapter id="agentes" labelledBy="agentes-title" scene={yardScene} className="!pb-60">
      <div className="wrap !max-w-[1300px]">
        <SectionHeading center icon="flag" kicker="Agentes e equipes" id="agentes-title" title={<span className="t-hard">Cada um com o seu <span className="text-molten">ofício.</span></span>}
          sub={<span className="t-soft text-fg">Cinco papéis, com permissões e skills próprias. Escolha a IA de cada um, crie os seus agentes e abra a equipe com um clique.</span>} />
        <ul className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">{ROLES.map((r, i) => <Reveal as="li" key={r.id} delay={i * 0.05} className="flex"><Sheet r={r} /></Reveal>)}</ul>
        <Reveal className="mt-12"><TeamBuilder /></Reveal>
        <div className="mt-10 grid items-stretch gap-8 lg:grid-cols-[1fr_1.15fr]">
          <Reveal><CustomAgents /></Reveal>
          <Reveal delay={0.06} className="parch light flex flex-col justify-center gap-5 p-7 sm:p-9">
            <PixelIcon name="book" size={64} />
            <h3 className="text-[clamp(38px,4vw,54px)]">Uma instrução com nome, usada onde você quiser.</h3>
            <p className="text-[16px] text-fg-2">Escreva como aquele agente deve trabalhar e o que ele nunca deve fazer. Depois é só escolhê-lo numa linha do harness, ou entregá-lo ao Maestro.</p>
            <ul className="flex flex-col gap-2.5 text-[15.5px] text-fg-2">{['Até 20 agentes seus, com instrução de até 1.500 caracteres', 'Vão junto quando você compartilha o harness por código', 'Skills e MCPs por papel, sem tocar nos arquivos do seu projeto', '17 skills prontas: de depuração metódica a segurança prática'].map((x) => <li key={x} className="flex gap-2.5"><PixelIcon name="check" size={20} className="mt-0.5" />{x}</li>)}</ul>
          </Reveal>
        </div>
        <Note>O que você cria aqui fica só nesta página e some ao recarregar. Os traços das fichas são ilustrativos.</Note>
      </div>
    </Chapter>
  );
}
