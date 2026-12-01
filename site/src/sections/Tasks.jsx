import React, { useEffect, useReducer, useRef, useState } from 'react';
import { AiLogo, Icon } from '../components/ui/Icon.jsx';
import Button from '../components/ui/Button.jsx';
import PixelIcon from '../components/ui/PixelIcon.jsx';
import { Chapter, Reveal, SectionHeading, motion, steps, useInView, useReducedMotion } from '../components/ui/motion.jsx';
import { forestScene } from '../pixel/scenes/world.js';
import { Chip, Frame, Note, Switch } from './demos/ui.jsx';

/** Pedidos prontos: o que o Maestro faria com cada um. [tipo, título, papel, ia, modelo, destino, resumo do report_done] */
const ASKS = [
  { id: 'cupom', label: 'Cupom no checkout, com testes', tasks: [['map-risks', 'Mapear regras de preço e casos de borda', 'Batedor', 'claude', 'Haiku', 'somente leitura', '3 casos de borda mapeados'], ['new-feature', 'Implementar o cupom no checkout', 'Construtor', 'claude', 'Sonnet', 'forge/cupom-a1', '3 arquivos · 9 testes passando'], ['write-tests', 'Escrever os testes do cupom', 'Construtor', 'codex', 'GPT-5 Codex', 'forge/cupom-a2', '14 de 14 passando'], ['review-code', 'Revisar a entrega', 'Revisor', 'gemini', 'Pro', 'lê as branches', '0 bloqueadores · 1 sugestão']] },
  { id: 'login', label: 'O login falha às vezes', tasks: [['find-cause', 'Reproduzir e achar a causa', 'Batedor', 'claude', 'Opus', 'somente leitura', 'causa: sessão renovada duas vezes'], ['fix-bug', 'Corrigir com teste de regressão', 'Construtor', 'claude', 'Sonnet', 'forge/login-a1', 'teste falhava antes, passa agora'], ['security', 'Revisar a segurança da correção', 'Revisor', 'claude', 'Opus', 'lê a branch', 'nada crítico']] },
  { id: 'home', label: 'Página inicial nova', tasks: [['copy-style', 'Levantar o estilo do site atual', 'Batedor', 'claude', 'Opus', 'somente leitura', 'cores, fontes e espaçamentos'], ['make-page', 'Fazer a página inicial', 'Construtor', 'codex', 'GPT-5 Codex', 'forge/home-a1', 'build ok · responsiva'], ['write-text', 'Escrever os textos da página', 'Construtor', 'claude', 'Sonnet', 'forge/home-a2', '6 blocos de texto'], ['review-text', 'Revisar os textos', 'Revisor', 'claude', 'Haiku', 'lê a branch', '2 ajustes de tom']] },
  { id: 'docs', label: 'Documentar a API', tasks: [['map-code', 'Mapear rotas e contratos', 'Batedor', 'claude', 'Haiku', 'somente leitura', '23 rotas mapeadas'], ['docs', 'Escrever a documentação', 'Construtor', 'claude', 'Haiku', 'forge/docs-a1', 'docs/api.md criado']] },
];
// os estados e rótulos são os do app (client/src/maestro-view.js > TASK_LABEL)
const COLS = [['pending', 'Aguardando você', '#f08c3a', 'bell'], ['delivered', 'Entregue', '#e3b341', 'fire'], ['done', 'Concluída', '#4fbf7f', 'check'], ['rejected', 'Recusada', '#ef5f5f', 'cloudoff']];
const hex = (n) => `task_${(0x1a2b3c4d + n * 0x1f3d5b79 >>> 0).toString(16).padStart(8, '0')}`;
const clock = (n) => { const m = 14 * 60 + 2 + Math.floor(n / 2); return `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };

/** O quadro já começa com um pedido em andamento; o resto do pedido chega nos primeiros segundos. */
const made = ([type, title, role, ai, model, where, sum], n, st, p = 0) => ({ id: hex(n), type, title, role, ai, model, where, sum, st, p, age: 0 });
const C0 = ASKS[0].tasks;
const start = { seq: 3, tick: 4, auto: false, ask: 'cupom', queue: C0.slice(3), tasks: [made(C0[0], 0, 'done', 1), made(C0[1], 1, 'delivered', 0.3), made(C0[2], 2, 'pending')],
  log: [{ k: 'i4', at: '14:04', text: `${hex(0)}: ${C0[0][6]}`, tone: 'ok' }, { k: 'i3', at: '14:03', text: 'Maestro: send_task (write-tests)', tone: 'dim' }, { k: 'i2', at: '14:03', text: `Você aprovou ${hex(1)}`, tone: 'ok' }, { k: 'i1', at: '14:02', text: 'Você: Cupom no checkout, com testes', tone: 'you' }] };
function reducer(s, a) {
  const say = (st, text, tone) => ({ ...st, log: [{ k: `${st.tick}-${st.log.length}-${text}`, at: clock(st.tick), text, tone }, ...st.log].slice(0, 9) });
  const send = (st, id) => say({ ...st, tasks: st.tasks.map((t) => (t.id === id && t.st === 'pending' ? { ...t, st: 'delivered', p: 0 } : t)) }, `${id} entregue`, 'work');
  switch (a.t) {
    case 'ask': { const A = ASKS.find((x) => x.id === a.id); return say({ ...s, ask: a.id, tasks: s.tasks.filter((t) => t.st === 'delivered' || t.st === 'pending' || t.st === 'done').slice(-8), queue: [...s.queue, ...A.tasks] }, `Você: ${A.label}`, 'you'); }
    case 'approve': return say(send(s, a.id), `Você aprovou ${a.id}`, 'ok');
    case 'all': return s.tasks.filter((t) => t.st === 'pending').reduce((st, t) => send(st, t.id), say(s, 'Você aprovou todas', 'ok'));
    case 'reject': return say({ ...s, tasks: s.tasks.map((t) => (t.id === a.id ? { ...t, st: 'rejected' } : t)) }, `Você recusou ${a.id}: nada foi enviado`, 'err');
    case 'auto': return say({ ...s, auto: a.on }, a.on ? 'Modo autônomo ligado por você' : 'Modo autônomo desligado', 'you');
    case 'tick': {
      let st = { ...s, tick: s.tick + 1 };
      if (st.queue.length) { const [type, title, role, ai, model, where, sum] = st.queue[0], id = hex(st.seq); st = say({ ...st, seq: st.seq + 1, queue: st.queue.slice(1), tasks: [...st.tasks, { id, type, title, role, ai, model, where, sum, st: 'pending', p: 0, age: 0 }] }, `Maestro: send_task (${type})`, 'dim'); }
      for (const t of st.tasks) if (t.st === 'pending' && t.age >= 1 && st.auto) st = send(st, t.id);
      const busy = st.tasks.filter((t) => t.st === 'delivered'); let finished = null;
      st = { ...st, tasks: st.tasks.map((t) => { if (t.st === 'pending') return { ...t, age: t.age + 1 }; if (t.st !== 'delivered') return t; const reviewWaits = t.role === 'Revisor' && busy.some((x) => x.role !== 'Revisor'), p = reviewWaits ? t.p : Math.min(1, t.p + 0.14); if (p >= 1) { finished = t; return { ...t, p, st: 'done' }; } return { ...t, p, held: reviewWaits }; }) };
      return finished ? say(st, `${finished.id}: ${finished.sum}`, 'ok') : st;
    }
    default: return s;
  }
}

function Card({ t, dispatch, reduced }) {
  return (
    <motion.li layout={!reduced} initial={reduced ? false : { opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.22, ease: steps(5) }} className="parch light px-3.5 pb-4 pt-3">
      <p className="flex items-center justify-between gap-2 text-[11.5px] text-fg-3"><span className="font-mono">{t.id}</span><span className="bg-[#2c2258] px-1.5 font-mono">{t.type}</span></p>
      <p className="mt-1 font-pixel text-[23px] leading-[1.02] text-fg">{t.title}</p>
      <p className="mt-1.5 flex items-center gap-1.5 text-[12.5px] text-fg-2"><AiLogo id={t.ai} className="size-3.5" />{t.role} · {t.model}</p>
      <p className="truncate text-[12px] text-fg-3">{t.st === 'done' ? t.sum : t.st === 'rejected' ? 'o agente não recebeu nada' : t.held ? 'espera as entregas' : t.where}</p>
      {t.st === 'delivered' && <span aria-hidden="true" className="mt-2 flex h-2.5 gap-[2px]">{Array.from({ length: 12 }, (_, i) => <i key={i} className="flex-1" style={{ background: i < Math.round(t.p * 12) ? '#ff9f46' : '#2c2258' }} />)}</span>}
      {t.st === 'pending' && <div className="-mx-1 mt-2 flex gap-1"><Button size="xs" className="flex-1" aria-label={`Aprovar ${t.title}`} onClick={() => dispatch({ t: 'approve', id: t.id })}>Aprovar</Button><Button size="xs" variant="ghost" aria-label={`Recusar ${t.title}`} onClick={() => dispatch({ t: 'reject', id: t.id })}>Recusar</Button></div>}
    </motion.li>
  );
}

/** Tarefas: escolha um pedido, veja o Maestro dividir, aprove ou recuse cada parte e acompanhe até a entrega. */
export default function Tasks() {
  const reduced = useReducedMotion(), ref = useRef(null), inView = useInView(ref, { amount: 0.15 });
  const [s, dispatch] = useReducer(reducer, start), [confirm, setConfirm] = useState(false);
  useEffect(() => { if (!inView) return undefined; const id = setInterval(() => dispatch({ t: 'tick' }), 900); return () => clearInterval(id); }, [inView]);
  const pend = s.tasks.filter((t) => t.st === 'pending'), TONE = { you: 'text-ember-300', ok: 'text-st-ok', work: 'text-st-work', err: 'text-st-err', dim: 'text-fg-3' };
  return (
    <Chapter id="tarefas" labelledBy="tarefas-title" scene={forestScene} light className="!pb-36">
      <div className="wrap !max-w-[1300px]">
        <SectionHeading center icon="scroll" kicker="Tarefas" id="tarefas-title" title={<>Um pedido vira <span className="text-molten">tarefas claras.</span></>}
          sub="O Maestro divide, escolhe quem faz e propõe. Você aprova, recusa ou deixa no automático. Este quadro é seu: use." />
        <Reveal delay={0.08} className="mt-10">
          <div ref={ref}>
            <Frame label="Quadro de tarefas de demonstração" title={<><PixelIcon name="seal" size={22} />Maestro</>} right={<span>{pend.length ? `${pend.length} aguardando você` : 'nada esperando por você'} · {s.tasks.filter((t) => t.st === 'done').length} concluídas</span>}>
              <div className="flex flex-wrap items-center gap-2 border-b-2 border-black/40 bg-ink-850 px-4 py-3">
                <span className="mr-1 font-pixel text-[22px] text-fg">Peça algo:</span>
                {ASKS.map((a) => <button key={a.id} type="button" onClick={() => dispatch({ t: 'ask', id: a.id })} className={`min-h-9 border-2 px-3 text-left text-[14px] ${s.ask === a.id ? 'border-[#ffc95c] bg-[#4a3286] text-fg' : 'border-[#3a2d70] text-fg-2 hover:border-[#6f55bd] hover:text-fg'}`}>{a.label}</button>)}
                <span className="ml-auto flex items-center gap-3"><Switch on={s.auto} onChange={(on) => (on ? setConfirm(true) : dispatch({ t: 'auto', on: false }))} label="Modo autônomo">Autônomo</Switch><Button size="sm" disabled={!pend.length} onClick={() => dispatch({ t: 'all' })}>Aprovar todas</Button></span>
              </div>
              {confirm && <div role="group" aria-label="Confirmar o modo autônomo" className="flex flex-wrap items-center gap-3 border-b-2 border-black/40 bg-[#5a2638] px-4 py-3 text-[14px] text-fg"><PixelIcon name="bell" size={26} /><span className="min-w-[220px] flex-1">No autônomo, as tarefas são entregues na hora (até 12 por minuto) e os terminais novos abrem com acesso total. Ligar?</span><Button size="xs" onClick={() => { setConfirm(false); dispatch({ t: 'auto', on: true }); }}>Ligar</Button><Button size="xs" variant="ghost" onClick={() => setConfirm(false)}>Cancelar</Button></div>}
              <div className="grid lg:grid-cols-[minmax(0,1fr)_270px]">
                <div className="grid gap-x-3 gap-y-6 bg-[#1c1430] p-4 sm:grid-cols-2 xl:grid-cols-4 lg:min-h-[560px]" style={{ backgroundImage: 'repeating-linear-gradient(0deg, #00000022 0 3px, transparent 3px 44px)' }}>
                  {COLS.map(([st, label, color, icon]) => { const items = s.tasks.filter((t) => t.st === st).slice(-4); return (
                    <section key={st} aria-label={label} className="min-w-0">
                      <h3 className="flex items-center gap-1.5 whitespace-nowrap text-[23px]"><PixelIcon name={icon} size={24} />{label}<span className="ml-auto px-2 text-[21px] text-[#140d26]" style={{ background: color }}>{items.length}</span></h3>
                      <ul className="mt-2 flex flex-col gap-2">{items.map((t) => <Card key={t.id} t={t} dispatch={dispatch} reduced={reduced} />)}</ul>
                      {!items.length && <p className="mt-2 border-2 border-dashed border-[#3a2d70] px-3 py-5 text-center text-[13px] text-fg-3">vazio</p>}
                    </section>); })}
                </div>
                <aside className="border-t-2 border-black/40 bg-ink-950 p-4 lg:border-l-2 lg:border-t-0">
                  <p className="flex items-center gap-2 font-pixel text-[22px] text-fg"><Icon name="history" className="size-4" />Linha do tempo</p>
                  <ol className="mt-2 flex flex-col gap-2 text-[13px]">{s.log.map((l) => <li key={l.k} className="flex gap-2"><time className="shrink-0 font-mono text-[12px] text-fg-4">{l.at}</time><span className={TONE[l.tone]}>{l.text}</span></li>)}</ol>
                  <p className="mt-4 flex flex-wrap gap-1.5">{['list_panes', 'list_routes', 'send_task', 'read_pane_output', 'list_tasks', 'report_done'].map((x) => <Chip key={x}>{x}</Chip>)}</p>
                  <p className="mt-2 text-[12.5px] text-fg-3">As ferramentas que o Maestro usa, por um servidor MCP local.</p>
                </aside>
              </div>
            </Frame>
          </div>
        </Reveal>
        <Note>Uma tarefa que ninguém aprova expira sozinha em 10 minutos. Nada é enviado sem o seu sinal, a menos que você ligue o autônomo.</Note>
      </div>
    </Chapter>
  );
}
