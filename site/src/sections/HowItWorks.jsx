import React, { useEffect, useRef, useState } from 'react';
import { Icon } from '../components/ui/Icon.jsx';
import PixelIcon from '../components/ui/PixelIcon.jsx';
import { Chapter, Reveal, SectionHeading, motion, useInView, useReducedMotion, useAnimPaused } from '../components/ui/motion.jsx';
import { PedidoDemo, AprovacaoDemo, CopiasDemo, RevisaoDemo, EntregaDemo } from './how/demos.jsx';
import './hero/fx.css';

/** O caminho do pedido em cinco passos (avança sozinho; pausa no hover, no foco e fora da tela). */
const STEP_MS = 9000;
const STEPS = [
  {
    id: 'pedido', tab: 'Pedido', icon: 'scroll',
    title: 'Um pedido. O Maestro divide o trabalho.',
    text: 'Escreva o que precisa, do jeito que falaria com uma pessoa. O Maestro lê o projeto, consulta quem faz cada tipo de tarefa e envia partes pequenas, com arquivos separados, para cada agente.',
    items: ['Coordena por um servidor MCP local, na sua máquina', 'Cobra cada entrega e consolida o resultado', 'Consulta 16 tipos de tarefa antes de delegar'],
    Demo: PedidoDemo,
  },
  {
    id: 'aprovacao', tab: 'Aprovação', icon: 'seal',
    title: 'Nada começa sem o seu sinal.',
    text: 'Cada tarefa do Maestro mostra quem vai fazer, com qual IA e modelo, e em qual cópia do código. Você aprova uma a uma ou todas de uma vez. O modo autônomo existe, mas na instalação nova ele vem desligado.',
    items: ['Aprovar exige um token criado a cada abertura do app', 'Recusar não envia nada ao agente', 'Pedidos de permissão aparecem como "aguardando você"'],
    Demo: AprovacaoDemo,
  },
  {
    id: 'copias', tab: 'Cópias', icon: 'lanes',
    title: 'Cada agente na sua própria cópia.',
    text: 'Construtores trabalham em worktrees do git separados, ao mesmo tempo, sem pisar no arquivo do outro. O Batedor só lê; o Revisor espera as branches ficarem prontas.',
    items: ['Uma cópia por agente ou uma por equipe', 'Checagem de conflitos antes de integrar', 'Até 50 terminais abertos ao mesmo tempo'],
    Demo: CopiasDemo,
  },
  {
    id: 'revisao', tab: 'Revisão', icon: 'shield',
    title: 'Outro par de olhos confere.',
    text: 'Quem revisa não é quem escreveu: o Revisor lê as branches com outro contexto e, se você quiser, com outra IA. Os testes rodam de verdade, e a saída fica no terminal.',
    items: ['Achados por gravidade, com arquivo e linha', 'Revisão até de outra IA: Claude confere o Codex', 'Nas missões, o seu comando de verificação roda antes de integrar'],
    Demo: RevisaoDemo,
  },
  {
    id: 'entrega', tab: 'Entrega', icon: 'check',
    title: 'Não é uma conversa. É trabalho entregue.',
    text: 'Cada pedido termina em algo que você confere: código numa branch isolada, testes executados, revisão independente e o consumo de cada agente.',
    items: ['Código numa branch própria, pronta para integrar', 'Testes do seu projeto, com a saída real no terminal', 'Relatório com testes, achados e tokens por agente'],
    Demo: EntregaDemo,
  },
];

export default function HowItWorks() {
  const reduced = useReducedMotion(), paused = useAnimPaused();
  const rootRef = useRef(null), tabRefs = useRef([]);
  const inView = useInView(rootRef, { amount: 0.3 });
  const [cur, setCur] = useState(0), [round, setRound] = useState(0), [auto, setAuto] = useState(true), [hover, setHover] = useState(false), [focus, setFocus] = useState(false);
  const autoOn = auto && !reduced && !paused, playing = autoOn && !hover && !focus && inView;
  const select = (i, focusTab = false) => { const n = (i + STEPS.length) % STEPS.length; setCur(n); setRound((r) => r + 1); if (focusTab) tabRefs.current[n]?.focus(); };
  const onKey = (e) => {
    const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (d) { e.preventDefault(); select(cur + d, true); } else if (e.key === 'Home') { e.preventDefault(); select(0, true); } else if (e.key === 'End') { e.preventDefault(); select(STEPS.length - 1, true); }
  };
  const step = STEPS[cur], Demo = step.Demo;

  return (
    <Chapter id="como-funciona" labelledBy="como-title">
      <div className="wrap">
        <SectionHeading id="como-title" center icon="lanes" kicker="Como funciona"
          title={<>Do pedido à <span className="text-molten">entrega.</span></>}
          sub="Você escreve o pedido. O Maestro planeja, você aprova, os agentes trabalham em cópias isoladas, outro agente revisa e a entrega chega pronta para conferir." />
        <Reveal delay={0.1} className="mt-12">
          <div ref={rootRef} className={inView ? undefined : 'fx-paused'} onPointerEnter={(e) => { if (e.pointerType === 'mouse') setHover(true); }} onPointerLeave={() => setHover(false)}
            // pausa com foco de teclado (um clique de mouse não deve congelar a troca automática para sempre)
            onFocus={(e) => { if (e.target.matches?.(':focus-visible')) setFocus(true); }} onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setFocus(false); }}>
            <div role="tablist" aria-label="Passos, do pedido à entrega" onKeyDown={onKey} className="panel grid grid-cols-2 gap-1 p-1.5 sm:grid-cols-5">
              {STEPS.map((s, i) => {
                const on = i === cur;
                return (
                  <button key={s.id} ref={(el) => { tabRefs.current[i] = el; }} type="button" role="tab" id={`como-tab-${s.id}`} aria-selected={on} aria-controls="como-panel" tabIndex={on ? 0 : -1} onClick={() => select(i)}
                    className={`relative flex items-center gap-2.5 overflow-hidden rounded-xl px-3 py-3 text-left transition-colors -outline-offset-2 max-sm:last:col-span-2 ${on ? 'bg-white/[.08] text-fg' : 'text-fg-3 hover:bg-white/[.04] hover:text-fg'}`}>
                    <PixelIcon name={s.icon} size={24} />
                    <span className="min-w-0 truncate text-[14px] font-[600]"><span className={`mr-1.5 font-mono text-[12px] ${on ? 'text-ember-300' : 'text-fg-4'}`}>{i + 1}</span>{s.tab}</span>
                    <span aria-hidden="true" className="absolute inset-x-3 bottom-0 h-0.5 overflow-hidden rounded-full">
                      {on && autoOn && <span key={`${cur}-${round}`} className="fx-progress block h-full w-full bg-ember-300" style={{ '--fx-dur': `${STEP_MS}ms`, animationPlayState: playing ? 'running' : 'paused' }} onAnimationEnd={(e) => { if (e.target === e.currentTarget) select(cur + 1); }} />}
                      {on && !autoOn && <span className="block h-full w-full bg-ember-300" />}
                    </span>
                  </button>
                );
              })}
            </div>
            {!reduced && paused && <p className="mt-3 flex min-h-9 items-center justify-end text-[13px] text-fg-4">Passos pausados pelo botão do menu</p>}
            {!reduced && !paused && (
              <div className="mt-3 flex justify-end">
                <button type="button" onClick={() => setAuto((a) => !a)} className="inline-flex min-h-9 items-center gap-2 rounded-lg border border-white/10 px-3 text-[13px] text-fg-2 hover:bg-white/[.05] hover:text-fg">
                  {auto ? <><span aria-hidden="true" className="inline-flex gap-[3px]"><i className="h-2.5 w-[3px] bg-current" /><i className="h-2.5 w-[3px] bg-current" /></span>Pausar os passos</> : <><Icon name="play" className="size-3" />Retomar os passos</>}
                </button>
              </div>
            )}
            <div id="como-panel" role="tabpanel" aria-labelledby={`como-tab-${step.id}`} className="parch mt-4 p-5 sm:p-8 md:p-10 lg:min-h-[540px]">
              <motion.div key={step.id} initial={reduced ? false : { opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.28, ease: [0.2, 0.8, 0.2, 1] }}
                className="grid items-start gap-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-12">
                <div className="flex flex-col gap-4 lg:pt-2">
                  <p className="font-mono text-[12px] text-ember-300">Passo {cur + 1} de {STEPS.length}</p>
                  <h3 className="text-[clamp(24px,2.6vw,32px)]">{step.title}</h3>
                  <p className="text-[16px] leading-relaxed text-fg-2">{step.text}</p>
                  <ul className="mt-1 flex flex-col gap-3">
                    {step.items.map((t) => <li key={t} className="flex items-start gap-2.5 text-[15px] text-fg-2"><PixelIcon name="check" size={20} className="mt-0.5" />{t}</li>)}
                  </ul>
                </div>
                <div className="min-w-0 rounded-2xl border border-white/[.07] bg-ink-900 p-3 sm:p-5"><Demo key={String(paused)} /></div>
              </motion.div>
            </div>
          </div>
        </Reveal>
      </div>
    </Chapter>
  );
}
