import React, { useEffect, useRef, useState } from 'react';
import { AiLogo, Icon } from '../../components/ui/Icon.jsx';
import Button from '../../components/ui/Button.jsx';
import PixelIcon from '../../components/ui/PixelIcon.jsx';
import Smith from '../../components/smith/Smith.jsx';
import { useInView, useReducedMotion } from '../../components/ui/motion.jsx';
import { Chip, Frame, Pills, Switch } from './ui.jsx';

/** O briefing: a conversa com o Planejador, que termina numa proposta. */
const TALK = [['you', 'Quero exportar os pedidos em CSV, com filtro por data.'], ['plan', 'Li o projeto. Os pedidos saem de src/orders. O arquivo deve abrir no Excel em português?'], ['you', 'Sim, com ponto e vírgula. E precisa de teste.'], ['tool', 'mission_options · agentes, papéis e limites'], ['plan', 'Proposta pronta: 4 etapas, 2 em paralelo. Revise antes de criar.'], ['tool', 'propose_mission · 4 etapas']];
const STEPS = [['Mapear as rotas de pedidos', 'Batedor', 'claude', 'Haiku'], ['Gerar o CSV com filtro', 'Construtor', 'codex', 'GPT-5 Codex'], ['Escrever os testes', 'Construtor', 'claude', 'Sonnet'], ['Revisar e conferir o CSV', 'Revisor', 'claude', 'Opus']];
export function Briefing() {
  const ref = useRef(null), inView = useInView(ref, { amount: 0.3 }), reduced = useReducedMotion(), [n, setN] = useState(0), [made, setMade] = useState(false);
  useEffect(() => { if (reduced) { setN(TALK.length); return undefined; } if (!inView || n >= TALK.length) return undefined; const t = setTimeout(() => setN((x) => x + 1), n ? 1500 : 500); return () => clearTimeout(t); }, [inView, n, reduced]);
  const ready = n >= TALK.length;
  return (
    <div ref={ref} className="h-full"><Frame label="Briefing de missão de demonstração" className="h-full" title={<><PixelIcon name="scroll" size={22} />Planejador de missão</>} right={<button type="button" onClick={() => { setN(0); setMade(false); }} className="inline-flex items-center gap-1.5 text-fg-2 hover:text-fg"><Icon name="refresh" className="size-3.5" />De novo</button>}>
      <div className="flex min-h-[470px] flex-col gap-2.5 p-4">
        {TALK.slice(0, n).map(([who, t], i) => who === 'tool' ? <p key={i} className="pl-12 font-mono text-[12px] text-fg-4">⚙ {t}</p> : <p key={i} className={`max-w-[88%] border-2 px-3 py-2 text-[14px] ${who === 'you' ? 'self-end border-[#6f55bd] bg-[#2c2258] text-fg' : 'border-[#8a5a2a] bg-[#3a2418] text-fg'}`}>{who === 'plan' && <b className="mr-1.5 font-pixel text-[19px] font-[400] text-[#f59e0b]">Planejador</b>}{t}</p>)}
        {!ready && <span aria-hidden="true" className="ml-1 h-4 w-2 animate-blink bg-fg-3" />}
        {ready && <div className="mt-auto border-2 border-[#ffc95c] bg-ink-950 p-3"><p className="flex items-center justify-between gap-2 font-pixel text-[24px] leading-none text-fg">Exportar pedidos em CSV<Chip>proposta</Chip></p><ol className="mt-2 grid gap-1 text-[13.5px] sm:grid-cols-2">{STEPS.map(([t, r, ai, m], i) => <li key={t} className="flex items-center gap-1.5 text-fg-2"><span className="font-mono text-fg-4">s{i + 1}</span><AiLogo id={ai} className="size-3.5 shrink-0" /><span className="truncate" title={`${r} · ${m}`}>{t}</span></li>)}</ol><div className="-mx-1 mt-2 flex flex-wrap items-center gap-2"><Button size="sm" disabled={made} onClick={() => setMade(true)}>{made ? 'Missão criada' : 'Criar a missão'}</Button><span role="status" className="text-[13px] text-st-ok">{made ? 'Criada por você. Rode quando quiser.' : ''}</span></div></div>}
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
    <Frame label="Automação de demonstração" className="h-full" title={<><PixelIcon name="bell" size={22} />Automação</>} right={<Chip tone="border-st-ok/60 text-st-ok">ativa</Chip>}>
      <div className="flex min-h-[470px] flex-col gap-4 p-4">
        <p className="font-pixel text-[28px] leading-none text-fg">Revisar dependências e testes</p>
        <div><p className="mb-1.5 text-[13px] text-fg-3">Quando roda</p><Pills label="Quando roda" value={kind} options={KIND} onChange={setKind} /></div>
        <div className="flex flex-wrap items-center gap-3 text-[14px] text-fg-2">{kind === 'interval' ? <label className="flex items-center gap-2">A cada <input type="number" min={1} max={168} value={hours} onChange={(e) => setHours(Math.min(168, Math.max(1, Math.round(Number(e.target.value)) || 1)))} className="h-9 w-20 border-2 border-[#3a2d70] bg-ink-950 px-2 text-fg" /> h</label> : <label className="flex items-center gap-2">Às <input type="time" value={time} onChange={(e) => e.target.value && setTime(e.target.value)} className="h-9 border-2 border-[#3a2d70] bg-ink-950 px-2 text-fg" /></label>}
          {kind === 'weekly' && <span role="group" aria-label="Dias da semana" className="flex gap-1">{DAYS.map((d, i) => { const on = days.includes(i); return <button key={i} type="button" aria-pressed={on} aria-label={['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'][i]} onClick={() => setDays((l) => (on ? l.filter((x) => x !== i) : [...l, i]))} className={`size-9 border-2 font-pixel text-[21px] leading-none ${on ? 'border-[#ffc95c] bg-[#4a3286] text-fg' : 'border-[#3a2d70] text-fg-3'}`}>{d}</button>; })}</span>}</div>
        <div className="grid gap-3 border-t-2 border-[#2c2258] pt-4"><Switch on={verify} onChange={setVerify} label="Verificar antes de integrar">Verificar antes de integrar {verify && <code className="bg-ink-950 px-1.5 text-[12px] text-ember-300">npm test</code>}</Switch><Switch on={auto} onChange={setAuto} label="Integrar sozinha no fim">Integrar sozinha no fim</Switch><Switch on={push} onChange={setPush} label="Enviar ao remoto">Enviar ao remoto depois</Switch><Switch on={full} onChange={setFull} label="Acesso total">Acesso total (sem pedir confirmação)</Switch></div>
        <div className="mt-auto flex items-end gap-4 bg-ink-950 p-3"><Smith stage={3} mood="idle" mini scale={2} /><p className="pb-1 text-[14px] text-fg-2"><b className="block font-pixel text-[24px] font-[400] leading-none text-ember-300">Roda {when}</b><span className="mt-1.5 block">{verify ? 'Só integra se a verificação passar' : 'Sem verificação'}{auto ? '' : ', e espera você integrar'}{push ? '; depois envia ao remoto' : ''}. {full ? 'Com acesso total, por escolha sua.' : 'Cada permissão espera por você.'}</span></p></div>
      </div>
    </Frame>
  );
}
