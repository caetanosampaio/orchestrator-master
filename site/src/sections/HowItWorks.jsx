import React, { useRef, useState } from 'react';
import { AnimatePresence, motion, useInView, useReducedMotion } from 'motion/react';
import Backdrop from '../components/bg/Backdrop.jsx';
import { Icon } from '../components/ui/Icon.jsx';
import { Reveal, SectionHeading } from '../components/ui/motion.jsx';
import { PedidoDemo, AprovacaoDemo, CopiasDemo, RevisaoDemo, EntregaDemo } from './how/demos.jsx';
import './hero/fx.css';

/** "Do pedido ao merge": passos que avançam sozinhos (pausam no hover, no foco e fora da tela), cada um com uma mini demonstração. */
const STEP_MS = 8000;
const STEPS = [
  {
    id: 'pedido', icon: 'chat', tab: 'Pedido', sub: 'O Maestro divide',
    title: 'Um pedido. O Maestro divide o trabalho.',
    text: 'Escreva o que precisa, do jeito que falaria com uma pessoa. O Maestro lê o projeto, consulta quem faz cada tipo de tarefa e envia partes pequenas, com arquivos separados, para cada agente.',
    items: ['Coordena por um servidor MCP local, na sua máquina', 'Cobra cada entrega e consolida o resultado', 'Nunca integra nada sozinho na sua branch'],
    Demo: PedidoDemo,
  },
  {
    id: 'aprovacao', icon: 'approve', tab: 'Aprovação', sub: 'Você dá o sinal',
    title: 'Nada roda sem o seu sinal verde.',
    text: 'Cada tarefa mostra quem vai fazer, com qual IA e modelo, e em qual cópia do código. Você aprova uma a uma ou todas de uma vez. O modo autônomo existe, mas só liga se você ligar.',
    items: ['Aprovar exige um token criado a cada abertura do app', 'Recusar não envia nada ao agente', 'Pedidos de permissão dos agentes aparecem como "aguardando você"'],
    Demo: AprovacaoDemo,
  },
  {
    id: 'copias', icon: 'lanes', tab: 'Cópias isoladas', sub: 'Em paralelo',
    title: 'Cada agente na sua própria cópia do código.',
    text: 'Construtores trabalham em worktrees do git separados, ao mesmo tempo, sem pisar no arquivo do outro. O Batedor só lê; o Revisor espera as branches ficarem prontas.',
    items: ['Uma cópia por agente ou uma por equipe', 'Checagem de conflitos antes de integrar', 'Até 50 terminais abertos ao mesmo tempo'],
    Demo: CopiasDemo,
  },
  {
    id: 'revisao', icon: 'review', tab: 'Revisão', sub: 'Outro agente confere',
    title: 'Revisado por outro agente. Integrado por você.',
    text: 'Quem revisa não é quem escreveu: o Revisor lê as branches com outro contexto e, se você quiser, com outra IA. Os testes rodam de verdade, e a saída fica no terminal.',
    items: ['Achados por gravidade, com arquivo e linha', 'Revisão até de outra IA: Claude confere o Codex', 'O merge é sempre uma decisão sua'],
    Demo: RevisaoDemo,
  },
  {
    id: 'entrega', icon: 'file-check', tab: 'Entrega', sub: 'Trabalho conferível',
    title: 'Não é uma conversa. É trabalho entregue.',
    text: 'Cada pedido termina em algo que você confere: código numa branch isolada, testes executados, revisão independente e o consumo de cada agente.',
    items: ['Código numa branch própria: nada chega à main sem você', 'Testes do seu projeto, com a saída real no terminal', 'Relatório com testes, achados e tokens por agente'],
    Demo: EntregaDemo,
  },
];

export default function HowItWorks() {
  const reduced = useReducedMotion();
  const rootRef = useRef(null);
  const tabRefs = useRef([]);
  const inView = useInView(rootRef, { amount: 0.3 });
  const [cur, setCur] = useState(0);
  const [round, setRound] = useState(0); // reinicia a barra quando a pessoa escolhe o mesmo passo
  const [auto, setAuto] = useState(true);
  const [hover, setHover] = useState(false);
  const [focus, setFocus] = useState(false);
  const autoOn = auto && !reduced;
  const playing = autoOn && !hover && !focus && inView;

  const select = (i, { focusTab = false } = {}) => {
    const n = (i + STEPS.length) % STEPS.length;
    setCur(n); setRound((r) => r + 1);
    if (focusTab) tabRefs.current[n]?.focus();
  };
  const onKey = (e) => {
    const keys = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };
    if (e.key in keys) { e.preventDefault(); select(cur + keys[e.key], { focusTab: true }); }
    else if (e.key === 'Home') { e.preventDefault(); select(0, { focusTab: true }); }
    else if (e.key === 'End') { e.preventDefault(); select(STEPS.length - 1, { focusTab: true }); }
  };
  const step = STEPS[cur];
  const Demo = step.Demo;

  return (
    <section id="como-funciona" aria-labelledby="como-title" className="section">
      <Backdrop variant="grid" />
      <div className="wrap relative">
        <SectionHeading id="como-title" center kicker="Como funciona"
          title={<>Do pedido ao <span className="text-molten">merge</span>, sem trocar de janela.</>}
          sub="Você escreve o pedido. O Maestro planeja, você aprova, os agentes trabalham em cópias isoladas, outro agente revisa e a entrega chega pronta para você conferir." />

        <Reveal delay={0.1} className="mt-14 md:mt-16">
          <div ref={rootRef}
            onPointerEnter={(e) => { if (e.pointerType === 'mouse') setHover(true); }} onPointerLeave={() => setHover(false)}
            // pausa com foco de teclado (um clique de mouse não deve congelar a troca automática para sempre)
            onFocus={(e) => { if (e.target.matches?.(':focus-visible')) setFocus(true); }} onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setFocus(false); }}>
            {/* stepper: abas com barra de progresso */}
            <div className="flex items-center gap-3">
              <div role="tablist" aria-label="Passos, do pedido ao merge" onKeyDown={onKey}
                className="-mx-4 flex min-w-0 flex-1 snap-x gap-1.5 overflow-x-auto px-4 pb-1 [scrollbar-width:none] md:mx-0 md:grid md:grid-cols-5 md:overflow-visible md:px-0">
                {STEPS.map((s, i) => {
                  const on = i === cur;
                  return (
                    <button key={s.id} ref={(el) => { tabRefs.current[i] = el; }} type="button" role="tab" id={`como-tab-${s.id}`}
                      aria-selected={on} aria-controls="como-panel" tabIndex={on ? 0 : -1} onClick={() => select(i)}
                      className={`group relative min-w-[150px] shrink-0 snap-start rounded-xl px-3.5 pb-3 pt-4 text-left transition-colors duration-300 md:min-w-0 ${on ? 'text-fg' : 'text-fg-3 hover:bg-white/[.03] hover:text-fg-2'}`}>
                      {on && <motion.span layoutId="como-pill" aria-hidden="true" className="absolute inset-0 rounded-xl border border-white/10 bg-white/[.045]" transition={{ type: 'spring', bounce: 0.18, duration: 0.5 }} />}
                      {/* trilho: cheio nos passos já vistos, enchendo no atual */}
                      <span aria-hidden="true" className="absolute inset-x-3.5 top-0 h-[2px] overflow-hidden rounded-full bg-white/[.08]">
                        {i < cur && <span className="block h-full w-full bg-ember-400/60" />}
                        {on && autoOn && (
                          <span key={`${cur}-${round}`} className="fx-progress block h-full w-full bg-gradient-to-r from-ember-600 to-ember-300"
                            style={{ '--fx-dur': `${STEP_MS}ms`, animationPlayState: playing ? 'running' : 'paused' }}
                            onAnimationEnd={(e) => { if (e.target === e.currentTarget) select(cur + 1); }} />
                        )}
                        {on && !autoOn && <span className="block h-full w-full bg-ember-400" />}
                      </span>
                      <span className="relative flex items-center gap-2.5">
                        <span className={`grid size-8 shrink-0 place-items-center rounded-lg border transition-colors duration-300 ${on ? 'border-ember-400/40 bg-ember-500/10 text-ember-200' : 'border-white/[.08] text-fg-3'}`}>
                          <Icon name={s.icon} className="size-4" />
                        </span>
                        <span className="min-w-0">
                          <span className="block font-mono text-[10.5px] text-fg-4">0{i + 1}</span>
                          <span className="block truncate text-[14px] font-[600]">{s.tab}</span>
                        </span>
                      </span>
                      <span className="relative mt-1.5 hidden truncate text-[12.5px] text-fg-4 lg:block">{s.sub}</span>
                    </button>
                  );
                })}
              </div>
            </div>
            {!reduced && (
              <div className="mt-2 flex justify-end">
                <button type="button" onClick={() => setAuto((a) => !a)} aria-pressed={!auto}
                  className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 font-mono text-[11.5px] text-fg-3 transition-colors hover:bg-white/[.04] hover:text-fg">
                  {auto ? <><span aria-hidden="true" className="inline-flex gap-[3px]"><i className="h-2.5 w-[3px] rounded-sm bg-current" /><i className="h-2.5 w-[3px] rounded-sm bg-current" /></span>Pausar a troca automática</> : <><Icon name="play" className="size-3" />Retomar a troca automática</>}
                </button>
              </div>
            )}

            {/* painel do passo atual */}
            <div id="como-panel" role="tabpanel" aria-labelledby={`como-tab-${step.id}`}
              className="panel relative mt-4 overflow-hidden p-5 sm:p-7 md:p-9 lg:min-h-[520px]">
              <div aria-hidden="true" className="pointer-events-none absolute -right-24 -top-24 size-[380px] rounded-full bg-[radial-gradient(closest-side,rgb(255_255_255/.035),transparent)]" />
              <AnimatePresence mode="wait" initial={false}>
                <motion.div key={step.id}
                  initial={reduced ? false : { opacity: 0, y: 14, filter: 'blur(6px)' }} animate={{ opacity: 1, y: 0, filter: 'blur(0px)', transitionEnd: { filter: 'none' } }}
                  exit={reduced ? undefined : { opacity: 0, y: -10, filter: 'blur(6px)' }} transition={{ duration: 0.4, ease: [0.2, 0.8, 0.2, 1] }}
                  className="relative grid items-start gap-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-12">
                  <div className="flex flex-col gap-4 lg:pt-2">
                    <p className="font-mono text-[12px] text-ember-300">Passo 0{cur + 1} de 0{STEPS.length}</p>
                    <h3 className="text-[clamp(24px,2.8vw,32px)] font-[640] tracking-[-.035em]">{step.title}</h3>
                    <p className="text-[15.5px] leading-relaxed text-fg-3">{step.text}</p>
                    <ul className="mt-1 flex flex-col gap-2.5">
                      {step.items.map((t) => (
                        <li key={t} className="flex items-start gap-2.5 text-[14.5px] text-fg-2">
                          <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-ember-500/15 text-ember-300"><Icon name="check" className="size-3" /></span>{t}
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div className="min-w-0"><Demo /></div>
                </motion.div>
              </AnimatePresence>
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
