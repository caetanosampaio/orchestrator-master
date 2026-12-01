import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Icon } from '../components/ui/Icon.jsx';
import PixelIcon from '../components/ui/PixelIcon.jsx';
import { Chapter, Reveal, SectionHeading, motion, steps, useInView, useReducedMotion } from '../components/ui/motion.jsx';
import PixelScene from '../pixel/PixelScene.jsx';
import { meadowScene, journeyScene, placeX } from '../pixel/scenes/day.js';
import { PedidoDemo, AprovacaoDemo, CopiasDemo, RevisaoDemo, EntregaDemo } from './how/demos.jsx';
import './hero/fx.css';

/** O caminho do pedido: cinco lugares num mapa; o ferreiro anda até o passo escolhido (avança sozinho; pausa no hover, no foco e fora da tela). */
const STEP_MS = 9000;
const STEPS = [
  {
    id: 'pedido', tab: 'Pedido', place: 'A aldeia', icon: 'scroll',
    title: 'Um pedido. O Maestro divide o trabalho.',
    text: 'Escreva o que precisa, do jeito que falaria com uma pessoa. O Maestro lê o projeto, consulta quem faz cada tipo de tarefa e envia partes pequenas, com arquivos separados, para cada agente.',
    items: ['Coordena por um servidor MCP local, na sua máquina', 'Cobra cada entrega e consolida o resultado', 'Consulta 16 tipos de tarefa antes de delegar'],
    Demo: PedidoDemo,
  },
  {
    id: 'aprovacao', tab: 'Aprovação', place: 'O portão', icon: 'seal',
    title: 'O portão só abre com o seu sinal.',
    text: 'Cada tarefa do Maestro mostra quem vai fazer, com qual IA e modelo, e em qual cópia do código. Você aprova uma a uma ou todas de uma vez. O modo autônomo existe, mas na instalação nova ele vem desligado.',
    items: ['Aprovar exige um token criado a cada abertura do app', 'Recusar não envia nada ao agente', 'Pedidos de permissão aparecem como "aguardando você"'],
    Demo: AprovacaoDemo,
  },
  {
    id: 'copias', tab: 'Cópias', place: 'As três minas', icon: 'lanes',
    title: 'Cada agente cava na sua própria mina.',
    text: 'Construtores trabalham em worktrees do git separados, ao mesmo tempo, sem pisar no arquivo do outro. O Batedor só lê; o Revisor espera as branches ficarem prontas.',
    items: ['Uma cópia por agente ou uma por equipe', 'Checagem de conflitos antes de integrar', 'Até 50 terminais abertos ao mesmo tempo'],
    Demo: CopiasDemo,
  },
  {
    id: 'revisao', tab: 'Revisão', place: 'A torre de vigia', icon: 'shield',
    title: 'Outro par de olhos, lá do alto.',
    text: 'Quem revisa não é quem escreveu: o Revisor lê as branches com outro contexto e, se você quiser, com outra IA. Os testes rodam de verdade, e a saída fica no terminal.',
    items: ['Achados por gravidade, com arquivo e linha', 'Revisão até de outra IA: Claude confere o Codex', 'Nas missões, o seu comando de verificação roda antes de integrar'],
    Demo: RevisaoDemo,
  },
  {
    id: 'entrega', tab: 'Entrega', place: 'O castelo', icon: 'castle',
    title: 'Não é uma conversa. É trabalho entregue.',
    text: 'Cada pedido termina em algo que você confere: código numa branch isolada, testes executados, revisão independente e o consumo de cada agente.',
    items: ['Código numa branch própria, pronta para integrar', 'Testes do seu projeto, com a saída real no terminal', 'Relatório com testes, achados e tokens por agente'],
    Demo: EntregaDemo,
  },
];

export default function HowItWorks() {
  const reduced = useReducedMotion();
  const rootRef = useRef(null), mapRef = useRef(null), tabRefs = useRef([]);
  const inView = useInView(rootRef, { amount: 0.3 });
  const [cur, setCur] = useState(0), [round, setRound] = useState(0), [auto, setAuto] = useState(true), [hover, setHover] = useState(false), [focus, setFocus] = useState(false);
  const autoOn = auto && !reduced, playing = autoOn && !hover && !focus && inView;
  const select = (i, focusTab = false) => { const n = (i + STEPS.length) % STEPS.length; setCur(n); setRound((r) => r + 1); if (focusTab) tabRefs.current[n]?.focus(); };
  const onKey = (e) => {
    const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (d) { e.preventDefault(); select(cur + d, true); } else if (e.key === 'Home') { e.preventDefault(); select(0, true); } else if (e.key === 'End') { e.preventDefault(); select(STEPS.length - 1, true); }
  };
  // no celular o mapa é mais largo que a tela: ele rola até o lugar atual (sem mexer na página)
  useEffect(() => { const m = mapRef.current; if (m && m.scrollWidth > m.clientWidth) m.scrollTo({ left: placeX(cur) * m.scrollWidth - m.clientWidth / 2, behavior: reduced ? 'auto' : 'smooth' }); }, [cur, reduced]);
  const sceneProps = useMemo(() => ({ step: cur, still: reduced }), [cur, reduced]);
  const step = STEPS[cur], Demo = step.Demo;

  return (
    <Chapter id="como-funciona" labelledBy="como-title" scene={meadowScene} light className="!pb-40">
      <div className="wrap">
        <SectionHeading id="como-title" center icon="castle" kicker="Como funciona"
          title={<>Do pedido ao <span className="text-molten">castelo.</span></>}
          sub="Você escreve o pedido. O Maestro planeja, você aprova, os agentes trabalham em cópias isoladas, outro agente revisa e a entrega chega pronta para conferir." />
        <Reveal delay={0.1} className="mt-12">
          <div ref={rootRef} onPointerEnter={(e) => { if (e.pointerType === 'mouse') setHover(true); }} onPointerLeave={() => setHover(false)}
            // pausa com foco de teclado (um clique de mouse não deve congelar a troca automática para sempre)
            onFocus={(e) => { if (e.target.matches?.(':focus-visible')) setFocus(true); }} onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setFocus(false); }}>
            <div className="pix bg-ink-900">
              <div ref={mapRef} className="overflow-x-auto [scrollbar-width:none]">
                <div className="min-w-[900px] lg:min-w-0">
                  <div className="relative h-[291px]"><PixelScene scene={journeyScene} scale={3} props={sceneProps} /></div>
                  <div role="tablist" aria-label="Passos, do pedido ao castelo" onKeyDown={onKey} className="grid grid-cols-5 border-t-4 border-edge bg-[#2c2258]">
                    {STEPS.map((s, i) => {
                      const on = i === cur;
                      return (
                        <button key={s.id} ref={(el) => { tabRefs.current[i] = el; }} type="button" role="tab" id={`como-tab-${s.id}`} aria-selected={on} aria-controls="como-panel" tabIndex={on ? 0 : -1} onClick={() => select(i)}
                          className={`relative flex items-center gap-3 px-3 pb-3.5 pt-4 text-left outline-offset-[-5px] lg:px-4 ${i ? 'border-l-4 border-edge' : ''} ${on ? 'bg-[#ffc95c] text-[#2a0f2e]' : 'text-[#eadff2] hover:bg-[#3a2d70]'}`}>
                          <span aria-hidden="true" className="absolute inset-x-0 top-0 h-[6px] bg-black/25">
                            {i < cur && <span className="block h-full w-full bg-[#8cc557]" />}
                            {on && autoOn && <span key={`${cur}-${round}`} className="fx-progress block h-full w-full bg-[#d9604f]" style={{ '--fx-dur': `${STEP_MS}ms`, animationPlayState: playing ? 'running' : 'paused' }} onAnimationEnd={(e) => { if (e.target === e.currentTarget) select(cur + 1); }} />}
                            {on && !autoOn && <span className="block h-full w-full bg-[#d9604f]" />}
                          </span>
                          <PixelIcon name={s.icon} size={36} />
                          <span className="min-w-0"><b className="block font-pixel text-[27px] font-[600] leading-tight">{s.tab}</b><span className="block truncate text-[13px] opacity-80">{s.place}</span></span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
            {!reduced && (
              <div className="mt-3 flex justify-end">
                <button type="button" onClick={() => setAuto((a) => !a)} aria-pressed={!auto} className="inline-flex items-center gap-2 bg-[#1d1640] px-3 py-1 font-pixel text-[20px] text-fg hover:bg-[#2c2258]">
                  {auto ? <><span aria-hidden="true" className="inline-flex gap-[3px]"><i className="h-2.5 w-[3px] bg-current" /><i className="h-2.5 w-[3px] bg-current" /></span>Pausar a caminhada</> : <><Icon name="play" className="size-3" />Retomar a caminhada</>}
                </button>
              </div>
            )}
            <div id="como-panel" role="tabpanel" aria-labelledby={`como-tab-${step.id}`} className="parch light mt-5 p-6 sm:p-8 md:p-10 lg:min-h-[540px]">
              <motion.div key={step.id} initial={reduced ? false : { opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.28, ease: steps(4) }}
                className="grid items-start gap-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-12">
                <div className="flex flex-col gap-4 lg:pt-2">
                  <p className="font-pixel text-[23px] text-ember-300">Passo {cur + 1} de {STEPS.length} · {step.place.toLowerCase()}</p>
                  <h3 className="text-[clamp(38px,3.6vw,50px)] font-[700]">{step.title}</h3>
                  <p className="text-[16px] leading-relaxed text-fg-2">{step.text}</p>
                  <ul className="mt-1 flex flex-col gap-3">
                    {step.items.map((t) => <li key={t} className="flex items-start gap-2.5 text-[15px] text-fg-2"><PixelIcon name="check" size={20} className="mt-0.5" />{t}</li>)}
                  </ul>
                </div>
                <div className="pix dark-scope min-w-0 bg-ink-800 p-4 sm:p-5"><Demo /></div>
              </motion.div>
            </div>
          </div>
        </Reveal>
      </div>
    </Chapter>
  );
}
