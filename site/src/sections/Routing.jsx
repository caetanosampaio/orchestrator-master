import React, { useState } from 'react';
import { Chapter, Reveal, SectionHeading } from '../components/ui/motion.jsx';
import { Accent, Highlights, Pills } from './demos/ui.jsx';
import { Briefing, Schedule } from './demos/Missions.jsx';
import FlowDemo from './flows/FlowDemo.jsx';

/** O que uma missão faz (server/flows.js, flow-verify.js, flow-schedule.js, flow-push.js e o briefing do Planejador). */
const FACTS = [
  ['flow', 'Até 12 etapas, 4 em paralelo', 'Cada uma com papel, IA, modelo e esforço próprios, num terminal real e numa cópia própria do código.'],
  ['chat', 'Nasce de um briefing', 'Converse com o Planejador: ele lê o projeto e propõe a missão. Só vira missão quando você confirma.'],
  ['shield', 'Verifica antes de integrar', 'Seu comando de verificação roda antes. Não passou, nada é integrado. A integração automática você liga ou desliga.'],
  ['clock', 'Roda na hora marcada', 'Automações a cada tantas horas, todo dia ou nos dias da semana que você escolher, com o FORGE aberto.'],
];

/** Missões: uma missão em etapas rodando, o briefing com o Planejador e a automação. */
export default function Routing() {
  const [tab, setTab] = useState('briefing');
  return (
    <Chapter id="missoes" labelledBy="missoes-title">
      <div className="wrap">
        <SectionHeading center kicker="Missões" id="missoes-title"
          title={<>Trabalhos grandes viram <Accent>missões.</Accent></>}
          sub="Etapas com dependências, cada uma com papel, IA, modelo e esforço, rodando em terminais reais. Escolha um exemplo e rode." />
        <Reveal delay={0.08} className="mt-12"><FlowDemo /></Reveal>
        <Reveal delay={0.06} className="mx-auto mt-6 max-w-[720px]">
          <Pills className="justify-center" label="O que mais há numa missão" value={tab} options={[{ id: 'briefing', label: 'Briefing' }, { id: 'auto', label: 'Automação' }]} onChange={setTab} />
          {/* os dois ficam montados: trocar de aba não perde o que a pessoa já fez */}
          <div className="mt-3" hidden={tab !== 'briefing'}><Briefing /></div>
          <div className="mt-3" hidden={tab !== 'auto'}><Schedule /></div>
        </Reveal>
        <Highlights items={FACTS} className="mt-4" />
      </div>
    </Chapter>
  );
}
