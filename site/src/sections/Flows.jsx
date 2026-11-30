import React from 'react';
import Backdrop from '../components/bg/Backdrop.jsx';
import SpotlightCard from '../components/ui/SpotlightCard.jsx';
import { Icon } from '../components/ui/Icon.jsx';
import { CountUp, Reveal, SectionHeading } from '../components/ui/motion.jsx';
import FlowDemo from './flows/FlowDemo.jsx';

const FACTS = [
  { n: 12, label: 'etapas por fluxo', text: 'no máximo, num grafo validado: sem ciclo e sem dependência solta.' },
  { n: 4, label: 'em paralelo, no máximo', text: 'com o limite que você escolhe para cada fluxo.' },
  { icon: 'layers', label: 'IAs misturadas no mesmo fluxo', text: 'cada etapa com a IA que faz melhor aquele tipo de tarefa.' },
  { icon: 'refresh', label: 'continuar no terminal anterior', text: 'uma etapa pode seguir no terminal de outra, com todo o contexto.' },
];

/** Fluxos: missões em etapas com dependências, demonstradas num grafo que roda de verdade (simulado) + os números do recurso. */
export default function Flows() {
  return (
    <section id="fluxos" aria-labelledby="fluxos-title" className="section">
      <Backdrop variant="soft" />
      <div className="wrap relative">
        <SectionHeading id="fluxos-title" kicker="Fluxos"
          title={<>Missões em etapas, com <span className="text-molten">dependências</span> de verdade.</>}
          sub="Monte o fluxo uma vez e rode quando quiser. Cada etapa tem papel, IA, modelo e esforço próprios, e só começa quando as anteriores terminam. Tudo em terminais reais, os mesmos do Cockpit." />

        <Reveal delay={0.1} className="mt-12 md:mt-14">
          <FlowDemo />
        </Reveal>

        <ul className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {FACTS.map((f, i) => (
            <Reveal as="li" key={f.label} delay={0.06 * i}>
              <SpotlightCard className="h-full p-5">
                <p className="flex items-baseline gap-2">
                  {f.icon
                    ? <span className="grid size-11 place-items-center rounded-xl border border-ember-400/30 bg-ember-500/10 text-ember-200"><Icon name={f.icon} className="size-5" /></span>
                    : <span className="text-molten text-[44px] font-[680] leading-none tracking-[-.05em]"><CountUp to={f.n} duration={1.2} /></span>}
                </p>
                <p className="mt-3 text-[15px] font-[600] text-fg">{f.label}</p>
                <p className="mt-1 text-[13.5px] leading-relaxed text-fg-3">{f.text}</p>
              </SpotlightCard>
            </Reveal>
          ))}
        </ul>
      </div>
    </section>
  );
}
