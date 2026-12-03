import React, { useRef } from 'react';
import { Chapter, Reveal, SectionHeading, useAnimPaused, useInView } from '../components/ui/motion.jsx';
import { Branches, Limits, Resume, Review, Route, Steps } from './features/visuals.jsx';

/** Seis recursos, cada um com uma ilustração animada e uma frase. */
const ITEMS = [
  [Route, 'A IA certa', 'Cada tipo de tarefa vai para a IA e o modelo que você escolher.'],
  [Branches, 'Cópias isoladas', 'Cada agente trabalha na sua cópia do código, sem pisar no outro.'],
  [Review, 'Revisão de fora', 'Quem confere não é quem escreveu, e pode ser outra IA.'],
  [Steps, 'Missões', 'Trabalhos grandes em etapas, na hora ou com horário marcado.'],
  [Limits, 'Limites à vista', 'O uso de cada assinatura, sempre na tela.'],
  [Resume, 'Volta de onde parou', 'Feche o app e, ao voltar, a equipe reabre.'],
];

export default function Features() {
  const ref = useRef(null), inView = useInView(ref), paused = useAnimPaused();
  return (
    <Chapter id="recursos" labelledBy="recursos-title">
      <div className="wrap">
        <SectionHeading center id="recursos-title" kicker="Recursos" title="Tudo para a equipe trabalhar."
          sub="Você pede, acompanha e decide. O FORGE cuida do resto." />
        <Reveal className="mt-14">
          {/* um contêiner só, com fios de 1px entre as caixas; fora da tela as animações param */}
          <ul ref={ref} className={`fv grid gap-px overflow-hidden rounded-2xl border border-white/[.08] bg-white/[.08] sm:grid-cols-2 lg:grid-cols-3 ${inView && !paused ? '' : 'fv-paused'}`}>
            {ITEMS.map(([Visual, title, text]) => (
              <li key={title} className="flex min-w-0 flex-col bg-ink-950 transition-colors hover:bg-ink-900">
                <div aria-hidden="true" className="fv-stage grid h-[240px] place-items-center overflow-hidden"><Visual /></div>
                <div className="px-6 pb-7 pt-1">
                  <h3 className="text-[18px]">{title}</h3>
                  <p className="mt-2 text-[15px] leading-relaxed text-fg-3">{text}</p>
                </div>
              </li>
            ))}
          </ul>
        </Reveal>
      </div>
    </Chapter>
  );
}
