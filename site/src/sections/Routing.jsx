import React from 'react';
import PixelIcon from '../components/ui/PixelIcon.jsx';
import { Chapter, Reveal, SectionHeading } from '../components/ui/motion.jsx';
import { caveScene } from '../pixel/scenes/inside.js';
import { Briefing, Schedule } from './demos/Missions.jsx';
import FlowDemo from './flows/FlowDemo.jsx';

/** O que uma missão faz (server/flows.js, flow-verify.js, flow-schedule.js, flow-push.js e o briefing do Planejador). */
const FACTS = [
  ['gem', 'Até 12 etapas, 4 em paralelo', 'Cada uma com papel, IA, modelo e esforço próprios, num terminal real e numa cópia própria do código.'],
  ['scroll', 'Nasce de um briefing', 'Converse com o Planejador: ele lê o projeto e propõe a missão. Só vira missão quando você confirma.'],
  ['shield', 'Verifica antes de integrar', 'Seu comando de verificação roda antes. Não passou, nada é integrado. A integração automática você liga ou desliga.'],
  ['bell', 'Roda na hora marcada', 'Automações a cada tantas horas, todo dia ou nos dias da semana que você escolher, com o FORGE aberto.'],
];

/** Missões, na caverna de cristais: uma missão em etapas rodando, o briefing com o Planejador e a automação. */
export default function Routing() {
  return (
    <Chapter id="missoes" labelledBy="missoes-title" scene={caveScene} className="!pb-40" style={{ '--hot': '#8ff0f0' }}>
      <div className="wrap">
        <SectionHeading center icon="gem" kicker="Missões" id="missoes-title"
          title={<span className="t-hard">Trabalhos grandes viram <span className="text-molten">missões.</span></span>}
          sub="Etapas com dependências, cada uma com papel, IA, modelo e esforço, rodando em terminais reais. Escolha um exemplo e rode." />
        <Reveal delay={0.08} className="mt-12"><FlowDemo /></Reveal>
        <div className="mt-10 grid gap-8 lg:grid-cols-2"><Reveal><Briefing /></Reveal><Reveal delay={0.06}><Schedule /></Reveal></div>
        <ul className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {FACTS.map(([icon, t, d], i) => (
            <Reveal as="li" key={t} delay={i * 0.06} className="panel p-5">
              <PixelIcon name={icon} size={48} />
              <h3 className="mt-3 text-[28px]">{t}</h3>
              <p className="mt-1.5 text-[14.5px] text-fg-2">{d}</p>
            </Reveal>
          ))}
        </ul>
      </div>
    </Chapter>
  );
}
