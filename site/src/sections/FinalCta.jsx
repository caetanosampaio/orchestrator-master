import React from 'react';
import DownloadButtons from '../components/ui/DownloadButtons.jsx';
import PixelIcon from '../components/ui/PixelIcon.jsx';
import { Chapter, Reveal, SectionHeading } from '../components/ui/motion.jsx';

const REQS = [
  ['Windows 10/11 x64', 'instalador ou portátil'],
  ['macOS', 'Intel; Apple Silicon em validação'],
  ['Uma assinatura de IA', 'Claude, ChatGPT ou outra das mais de 8'],
  ['Git instalado', 'para as cópias isoladas'],
];

/** Chamada final (#baixar, alvo dos botões de download). */
export default function FinalCta() {
  return (
    <Chapter id="baixar" labelledBy="baixar-title">
      <div className="wrap">
        <div className="parch flex flex-col items-center px-5 py-12 sm:px-10 sm:py-16">
          <SectionHeading center kicker="Comece agora" icon="fire" id="baixar-title"
            title={<>Acenda a <span className="text-molten">sua forja.</span></>}
            sub="Baixe o FORGE, conecte a assinatura de IA que você já usa e escolha a pasta do projeto." />
          <Reveal delay={0.12} className="mt-8"><DownloadButtons align="center" /></Reveal>
          <Reveal delay={0.16} className="w-full max-w-[820px]">
            <ul className="mt-10 grid gap-x-8 gap-y-3 border-t border-white/[.08] pt-7 text-[14.5px] text-fg-3 sm:grid-cols-2" aria-label="Requisitos">
              {REQS.map(([a, b]) => <li key={a} className="flex gap-2.5"><PixelIcon name="check" size={18} className="mt-1" /><span><b className="font-[600] text-fg-2">{a}</b>: {b}</span></li>)}
            </ul>
          </Reveal>
        </div>
      </div>
    </Chapter>
  );
}
