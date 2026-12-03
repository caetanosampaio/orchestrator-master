import React, { useEffect, useReducer, useRef, useState } from 'react';
import { AiLogo, Icon } from '../components/ui/Icon.jsx';
import { Chapter, Reveal, SectionHeading, motion, useInView, useReducedMotion } from '../components/ui/motion.jsx';
import { Accent, Btn, Chip, Dot, EASE, Frame, Note, Switch, pill, useAnimPaused } from './demos/ui.jsx';

/** Pedidos prontos: o que o Maestro faria com cada um. [tipo, título, papel, ia, modelo, destino, resumo do report_done] */
const ASKS = [
  { id: 'cupom', label: 'Cupom no checkout, com testes', tasks: [['map-risks', 'Mapear regras de preço e casos de borda', 'Batedor', 'claude', 'Haiku', 'somente leitura', '3 casos de borda mapeados'], ['new-feature', 'Implementar o cupom no checkout', 'Construtor', 'claude', 'Sonnet', 'forge/cupom-a1', '3 arquivos · 9 testes passando'], ['write-tests', 'Escrever os testes do cupom', 'Construtor', 'codex', 'GPT-5 Codex', 'forge/cupom-a2', '14 de 14 passando'], ['review-code', 'Revisar a entrega', 'Revisor', 'gemini', 'Pro', 'lê as branches', '0 bloqueadores · 1 sugestão']] },
  { id: 'login', label: 'O login falha às vezes', tasks: [['find-cause', 'Reproduzir e achar a causa', 'Batedor', 'claude', 'Opus', 'somente leitura', 'causa: sessão renovada duas vezes'], ['fix-bug', 'Corrigir com teste de regressão', 'Construtor', 'claude', 'Sonnet', 'forge/login-a1', 'teste falhava antes, passa agora'], ['security', 'Revisar a segurança da correção', 'Revisor', 'claude', 'Opus', 'lê a branch', 'nada crítico']] },
  { id: 'home', label: 'Página inicial nova', tasks: [['copy-style', 'Levantar o estilo do site atual', 'Batedor', 'claude', 'Opus', 'somente leitura', 'cores, fontes e espaçamentos'], ['make-page', 'Fazer a página inicial', 'Construtor', 'codex', 'GPT-5 Codex', 'forge/home-a1', 'build ok · responsiva'], ['write-text', 'Escrever os textos da página', 'Construtor', 'claude', 'Sonnet', 'forge/home-a2', '6 blocos de texto'], ['review-text', 'Revisar os textos', 'Revisor', 'claude', 'Haiku', 'lê a branch', '2 ajustes de tom']] },
  { id: 'docs', label: 'Documentar a API', tasks: [['map-code', 'Mapear rotas e contratos', 'Batedor', 'claude', 'Haiku', 'somente leitura', '23 rotas mapeadas'], ['docs', 'Escrever a documentação', 'Construtor', 'claude', 'Haiku', 'forge/docs-a1', 'docs/api.md criado']] },
];
// os estados e rótulos são os do app (client/src/maestro-view.js > TASK_LABEL)
const COLS = [['pending', 'Aguardando você', 'wait'], ['delivered', 'Entregue', 'work'], ['done', 'Concluída', 'ok'], ['rejected', 'Recusada', 'err']];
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
    case 'settle': { // animações pausadas: vai direto ao resultado da ação, sem relógio
      let st = s;
      for (let i = 0; i < 200 && (st.queue.length || st.tasks.some((t) => t.st === 'delivered' || (st.auto && t.st === 'pending'))); i++) st = reducer(st, { t: 'tick' });
      return st;
    }
    default: return s;
  }
}

function Card({ t, dispatch, reduced }) {
  return (
    <motion.li layout={!reduced} initial={reduced ? false : { opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, ease: EASE }} className="rounded-xl border border-white/10 bg-ink-850 p-3.5">
      <p className="flex items-center justify-between gap-2 text-[11.5px] text-fg-3"><span className="font-mono">{t.id}</span><Chip>{t.type}</Chip></p>
      <p className="mt-2 text-[14px] font-semibold leading-snug text-fg">{t.title}</p>
      <p className="mt-1.5 flex items-center gap-1.5 text-[12.5px] text-fg-2"><AiLogo id={t.ai} className="size-3.5" />{t.role} · {t.model}</p>
      <p className="truncate text-[12px] text-fg-3">{t.st === 'done' ? t.sum : t.st === 'rejected' ? 'o agente não recebeu nada' : t.held ? 'espera as entregas' : t.where}</p>
      {t.st === 'delivered' && <span aria-hidden="true" className="mt-2.5 block h-1 overflow-hidden rounded-[999px] bg-white/10"><span className="block h-full rounded-[999px] bg-st-work transition-[width] duration-700" style={{ width: `${Math.round(t.p * 100)}%` }} /></span>}
      {t.st === 'pending' && <div className="mt-2.5 flex gap-1.5"><Btn className="flex-1" aria-label={`Aprovar ${t.title}`} onClick={() => dispatch({ t: 'approve', id: t.id })}>Aprovar</Btn><Btn variant="ghost" className="flex-1" aria-label={`Recusar ${t.title}`} onClick={() => dispatch({ t: 'reject', id: t.id })}>Recusar</Btn></div>}
    </motion.li>
  );
}

/** Tarefas: escolha um pedido, veja o Maestro dividir, aprove ou recuse cada parte e acompanhe até a entrega. */
export default function Tasks() {
  const reduced = useReducedMotion(), ref = useRef(null), inView = useInView(ref, { amount: 0.15 }), paused = useAnimPaused();
  // o botão usado some (ou desativa): o foco vai para a próxima tarefa pendente ou, sem nenhuma, para a coluna; do autônomo, para a chave
  const pendRef = useRef(null), autoRef = useRef(null), [refocus, setRefocus] = useState(null);
  useEffect(() => {
    if (!refocus) return;
    if (refocus === 'auto') autoRef.current?.querySelector('button')?.focus();
    else (pendRef.current?.querySelector('li button') ?? pendRef.current)?.focus();
    setRefocus(null);
  }, [refocus]);
  const run = (a) => { dispatch(a); if (paused) dispatch({ t: 'settle' }); };
  const act = (a) => { run(a); if (a.t !== 'auto') setRefocus('pend'); };
  const answer = (on) => { setConfirm(false); if (on) run({ t: 'auto', on: true }); setRefocus('auto'); };
  const [s, dispatch] = useReducer(reducer, start), [confirm, setConfirm] = useState(false);
  useEffect(() => { if (!inView || paused) return undefined; const id = setInterval(() => dispatch({ t: 'tick' }), 900); return () => clearInterval(id); }, [inView, paused]);
  const pend = s.tasks.filter((t) => t.st === 'pending'), TONE = { you: 'text-ember-300', ok: 'text-st-ok', work: 'text-st-work', err: 'text-st-err', dim: 'text-fg-3' };
  return (
    <Chapter id="tarefas" labelledBy="tarefas-title">
      <div className="wrap !max-w-[1300px]">
        <SectionHeading center kicker="Tarefas" id="tarefas-title" title={<>Um pedido vira <Accent>tarefas claras.</Accent></>}
          sub="O Maestro divide, escolhe quem faz e propõe. Você aprova, recusa ou deixa no automático. Este quadro é seu: use." />
        <Reveal delay={0.08} className="mt-10">
          <div ref={ref}>
            <Frame label="Quadro de tarefas de demonstração" title={<><Icon name="approve" className="size-4" />Maestro</>} right={<span>{pend.length ? `${pend.length} aguardando você` : 'nada esperando por você'} · {s.tasks.filter((t) => t.st === 'done').length} concluídas</span>}>
              <div className="flex flex-wrap items-center gap-2 border-b border-white/10 px-4 py-3">
                <span className="mr-1 text-[13px] font-semibold text-fg">Peça algo:</span>
                {ASKS.map((a) => <button key={a.id} type="button" onClick={() => run({ t: 'ask', id: a.id })} className={`${pill(s.ask === a.id)} text-left`}>{a.label}</button>)}
                <span className="ml-auto flex flex-wrap items-center gap-3"><span ref={autoRef}><Switch on={s.auto} onChange={(on) => (on ? setConfirm(true) : dispatch({ t: 'auto', on: false }))} label="Modo autônomo">Autônomo</Switch></span><Btn disabled={!pend.length} onClick={() => act({ t: 'all' })}>Aprovar todas</Btn></span>
              </div>
              {confirm && <div role="group" aria-label="Confirmar o modo autônomo" className="flex flex-wrap items-center gap-3 border-b border-st-wait/40 bg-st-wait/10 px-4 py-3 text-[14px] text-fg"><Icon name="shield" className="size-5 text-st-wait" /><span className="min-w-[220px] flex-1">No autônomo, as tarefas são entregues na hora (até 12 por minuto) e os terminais novos abrem com acesso total. Ligar?</span><Btn onClick={() => answer(true)}>Ligar</Btn><Btn variant="ghost" autoFocus onClick={() => answer(false)}>Cancelar</Btn></div>}
              <div className="grid lg:grid-cols-[minmax(0,1fr)_270px]">
                <div className="grid content-start gap-x-3 gap-y-6 p-4 sm:grid-cols-2 xl:grid-cols-4 lg:min-h-[560px]">
                  {COLS.map(([st, label, state]) => { const items = s.tasks.filter((t) => t.st === st).slice(-4); return (
                    <section key={st} ref={st === 'pending' ? pendRef : undefined} tabIndex={st === 'pending' ? -1 : undefined} aria-label={label} className="min-w-0 rounded-lg">
                      <h3 className="flex items-center gap-2 whitespace-nowrap border-b border-white/10 pb-2 text-[13px] font-semibold text-fg"><Dot state={state} />{label}<span className="ml-auto rounded-md bg-white/10 px-1.5 text-[12px] tabular-nums text-fg-2">{items.length}</span></h3>
                      <ul className="mt-2.5 flex flex-col gap-2">{items.map((t) => <Card key={t.id} t={t} dispatch={act} reduced={reduced} />)}</ul>
                      {!items.length && <p className="mt-2.5 rounded-xl border border-dashed border-white/15 px-3 py-5 text-center text-[13px] text-fg-3">vazio</p>}
                    </section>); })}
                </div>
                <aside className="border-t border-white/10 bg-ink-950/60 p-4 lg:border-l lg:border-t-0">
                  <p className="flex items-center gap-2 text-[13px] font-semibold text-fg"><Icon name="history" className="size-4" />Linha do tempo</p>
                  <ol className="mt-3 flex flex-col gap-2 text-[13px]">{s.log.map((l) => <li key={l.k} className="flex gap-2"><time className="shrink-0 font-mono text-[12px] text-fg-4">{l.at}</time><span className={`min-w-0 break-words ${TONE[l.tone]}`}>{l.text}</span></li>)}</ol>
                  <p className="mt-4 flex flex-wrap gap-1.5 font-mono">{['list_panes', 'list_routes', 'send_task', 'read_pane_output', 'list_tasks', 'report_done'].map((x) => <Chip key={x}>{x}</Chip>)}</p>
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
