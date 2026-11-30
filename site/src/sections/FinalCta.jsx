import React from 'react';
import DownloadButtons from '../components/ui/DownloadButtons.jsx';
import { Reveal, SectionHeading } from '../components/ui/motion.jsx';
import ForgeStage from './golem/ForgeStage.jsx';

/** Liga do golem final: Claude (Cobre) e Codex (Cobalto). */
const MIX = [{ id: 'claude', tokens: 60 }, { id: 'codex', tokens: 40 }];
const REQS = [
  ['Windows 10/11 x64', 'instalador ou portátil'],
  ['macOS', 'Intel; Apple Silicon em validação'],
  ['Uma assinatura de IA conectada', 'Claude, ChatGPT e mais de 8 compatíveis'],
  ['Git instalado', 'para as cópias isoladas'],
];

/** Chamada final (#baixar, alvo dos botões de download): o Titã da forja PARADO, em pose de vitória sobre a bigorna, e os botões. */
export default function FinalCta() {
  return (
    <section id="baixar" aria-labelledby="baixar-title" className="section overflow-hidden border-t border-white/[.06]">
      <div className="wrap relative grid items-center gap-12 lg:grid-cols-[1fr_1.05fr] lg:gap-16">
        <Reveal className="relative">
          <ForgeStage stage={5} mix={MIX} still maxH={360} title="O golem Titã da forja, de braços erguidos sobre a bigorna" />
        </Reveal>

        <div className="flex flex-col gap-8">
          <SectionHeading kicker="Comece agora" id="baixar-title"
            title={<>Ponha a sua equipe de agentes <span className="text-molten">para trabalhar.</span></>}
            sub="Baixe o FORGE, conecte a assinatura de IA que você já usa e escolha a pasta do projeto." />
          <Reveal delay={0.12}><DownloadButtons align="start" /></Reveal>
          <Reveal delay={0.16}>
            <ul className="grid gap-2 border-t border-white/[.07] pt-6 font-mono text-[12.5px] sm:grid-cols-2" aria-label="Requisitos">
              {REQS.map(([a, b]) => (
                <li key={a} className="flex gap-2 text-fg-3">
                  <span aria-hidden="true" className="mt-[7px] size-1 shrink-0 rounded-full bg-ember-400" />
                  <span><span className="text-fg-2">{a}</span> · {b}</span>
                </li>
              ))}
            </ul>
          </Reveal>
        </div>
      </div>
    </section>
  );
}
