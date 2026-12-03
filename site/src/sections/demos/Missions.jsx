import React, { useEffect, useRef, useState } from 'react';
import { AiLogo, Icon } from '../../components/ui/Icon.jsx';
import { motion, useInView, useReducedMotion } from '../../components/ui/motion.jsx';
import { Btn, Chip, EASE, Frame, Pills, Switch, field, pill, useAnimPaused } from './ui.jsx';

/** O briefing: a conversa com o Planejador, que termina numa proposta. */
const TALK = [['you', 'Quero exportar os pedidos em CSV, com filtro por data.'], ['plan', 'Li o projeto. Os pedidos saem de src/orders. O arquivo deve abrir no Excel em português?'], ['you', 'Sim, com ponto e vírgula. E precisa de teste.'], ['tool', 'mission_options · agentes, papéis e limites'], ['plan', 'Proposta pronta: 4 etapas, 2 em paralelo. Revise antes de criar.'], ['tool', 'propose_mission · 4 etapas']];
const STEPS = [['Mapear as rotas de pedidos', 'Batedor', 'claude', 'Haiku'], ['Gerar o CSV com filtro', 'Construtor', 'codex', 'GPT-5 Codex'], ['Escrever os testes', 'Construtor', 'claude', 'Sonnet'], ['Revisar e conferir o CSV', 'Revisor', 'claude', 'Opus']];
export function Briefing() {
  const ref = useRef(null), inView = useInView(ref, { amount: 0.3 }), reduced = useReducedMotion(), paused = useAnimPaused(), [n, setN] = useState(0), [made, setMade] = useState(false);
  useEffect(() => { if (reduced || (paused && n === 0)) { setN(TALK.length); return undefined; } if (!inView || paused || n >= TALK.length) return undefined; const t = setTimeout(() => setN((x) => x + 1), n ? 1500 : 500); return () => clearTimeout(t); }, [inView, n, reduced, paused]);
  const ready = n >= TALK.length;
  return (
    <div ref={ref} className="h-full"><Frame label="Briefing de missão de demonstração" className="h-full" title={<><Icon name="chat" className="size-4" />Planejador de missão</>} right={<button type="button" onClick={() => { setN(0); setMade(false); }} className="inline-flex min-h-8 items-center gap-1.5 rounded-md text-fg-2 hover:text-fg"><Icon name="refresh" className="size-3.5" />De novo</button>}>
      <div className="flex min-h-[470px] flex-col gap-2.5 p-4">
        {TALK.slice(0, n).map(([who, t], i) => who === 'tool' ? <p key={i} className="pl-4 font-mono text-[12px] text-fg-4">⚙ {t}</p> : <motion.p key={i} initial={reduced ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35, ease: EASE }} className={`max-w-[88%] rounded-xl border px-3 py-2 text-[14px] text-fg ${who === 'you' ? 'self-end border-white/15 bg-white/[.07]' : 'border-ember-300/25 bg-ember-300/[.07]'}`}>{who === 'plan' && <b className="mr-1.5 font-semibold text-ember-300">Planejador</b>}{t}</motion.p>)}
        {!ready && <span aria-hidden="true" className="ml-1 h-4 w-2 rounded-sm bg-fg-3 motion-safe:animate-pulse [:root[data-anim=paused]_&]:!animate-none" />}
        {ready && <div className="mt-auto rounded-xl border border-ember-300/45 bg-ink-950 p-3"><p className="flex items-center justify-between gap-2 text-[15px] font-semibold text-fg">Exportar pedidos em CSV<Chip>proposta</Chip></p><ol className="mt-2 grid gap-1 text-[13.5px] sm:grid-cols-2">{STEPS.map(([t, r, ai, m], i) => <li key={t} className="flex items-center gap-1.5 text-fg-2"><span className="font-mono text-fg-4">s{i + 1}</span><AiLogo id={ai} className="size-3.5 shrink-0" /><span className="truncate" title={`${r} · ${m}`}>{t}</span></li>)}</ol><div className="mt-3 flex flex-wrap items-center gap-2"><Btn aria-disabled={made} onClick={() => setMade(true)}>{made ? 'Missão criada' : 'Criar a missão'}</Btn><span role="status" className="text-[13px] text-st-ok">{made ? 'Criada por você. Rode quando quiser.' : ''}</span></div></div>}
      </div>
    </Frame></div>
  );
}

const DAYS = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'], KIND = [{ id: 'interval', label: 'A cada N horas' }, { id: 'daily', label: 'Todo dia' }, { id: 'weekly', label: 'Dias da semana' }];
/** A missão por dentro: agenda, verificação, integração, envio e acesso, como no formulário do app. */
export function Schedule() {
  const [kind, setKind] = useState('weekly'), [hours, setHours] = useState(6), [time, setTime] = useState('08:00'), [days, setDays] = useState([1, 3, 5]), [verify, setVerify] = useState(true), [auto, setAuto] = useState(true), [push, setPush] = useState(false), [full, setFull] = useState(false);
  const when = kind === 'interval' ? `a cada ${hours} ${hours === 1 ? 'hora' : 'horas'}` : kind === 'daily' ? `todo dia às ${time}` : days.length ? `${['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'].filter((_, i) => days.includes(i)).join(', ')} às ${time}` : 'escolha ao menos um dia';
  return (
    <Frame label="Automação de demonstração" className="h-full" title={<><Icon name="clock" className="size-4" />Automação</>} right={<Chip tone="border-st-ok/60 text-st-ok">ativa</Chip>}>
      <div className="flex min-h-[470px] flex-col gap-4 p-4">
        <p className="text-[17px] font-semibold text-fg">Revisar dependências e testes</p>
        <div><p className="mb-1.5 text-[13px] text-fg-3">Quando roda</p><Pills label="Quando roda" value={kind} options={KIND} onChange={setKind} /></div>
        <div className="flex flex-wrap items-center gap-3 text-[14px] text-fg-2">{kind === 'interval' ? <label className="flex items-center gap-2">A cada <input type="number" min={1} max={168} value={hours} onChange={(e) => setHours(Math.min(168, Math.max(1, Math.round(Number(e.target.value)) || 1)))} className={`${field} h-9 w-20`} /> h</label> : <label className="flex items-center gap-2">Às <input type="time" value={time} onChange={(e) => e.target.value && setTime(e.target.value)} className={`${field} h-9`} /></label>}
          {kind === 'weekly' && <span role="group" aria-label="Dias da semana" className="flex gap-1">{DAYS.map((d, i) => { const on = days.includes(i); return <button key={i} type="button" aria-pressed={on} aria-label={['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'][i]} onClick={() => setDays((l) => (on ? l.filter((x) => x !== i) : [...l, i]))} className={`${pill(on)} size-9 justify-center !px-0`}>{d}</button>; })}</span>}</div>
        <div className="grid gap-3 border-t border-white/10 pt-4"><Switch on={verify} onChange={setVerify} label="Verificar antes de integrar">Verificar antes de integrar {verify && <code className="rounded bg-ink-950 px-1.5 text-[12px] text-ember-300">npm test</code>}</Switch><Switch on={auto} onChange={setAuto} label="Integrar sozinha no fim">Integrar sozinha no fim</Switch><Switch on={push} onChange={setPush} label="Enviar ao remoto">Enviar ao remoto depois</Switch><Switch on={full} onChange={setFull} label="Acesso total">Acesso total (sem pedir confirmação)</Switch></div>
        <div role="status" className="mt-auto rounded-xl border border-white/10 bg-ink-950 p-3"><p className="text-[14px] text-fg-2"><b className="block text-[15px] font-semibold text-ember-300">Roda {when}</b><span className="mt-1.5 block">{verify ? 'Só integra se a verificação passar' : 'Sem verificação'}{auto ? '' : ', e espera você integrar'}{push ? '; depois envia ao remoto' : ''}. {full ? 'Com acesso total, por escolha sua.' : 'Cada permissão espera por você.'}</span></p></div>
      </div>
    </Frame>
  );
}
