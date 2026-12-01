import React from 'react';
import DownloadButtons from '../components/ui/DownloadButtons.jsx';
import PixelIcon from '../components/ui/PixelIcon.jsx';
import { Chapter, Reveal, SectionHeading } from '../components/ui/motion.jsx';
import { moonriseScene } from '../pixel/scenes/night.js';

const REQS = [
  ['Windows 10/11 x64', 'instalador ou portátil'],
  ['macOS', 'Intel; Apple Silicon em validação'],
  ['Uma assinatura de IA', 'Claude, ChatGPT ou outra das mais de 8'],
  ['Git instalado', 'para as cópias isoladas'],
];

/** Chamada final (#baixar, alvo dos botões de download): a lua cheia sobe e o ferreiro comemora no alto da colina. */
export default function FinalCta() {
  return (
    <Chapter id="baixar" labelledBy="baixar-title" scene={moonriseScene} light className="!pb-[430px]">
      <div className="wrap flex flex-col items-center">
        <SectionHeading center icon="moon" kicker="Comece agora" id="baixar-title"
          title={<>Acenda a <span className="text-molten">sua forja.</span></>}
          sub={<span className="font-[520] text-fg t-soft">Baixe o FORGE, conecte a assinatura de IA que você já usa e escolha a pasta do projeto.</span>} />
        <Reveal delay={0.12} className="mt-8"><DownloadButtons align="center" ghost="ghost" /></Reveal>
        <Reveal delay={0.16} className="w-full max-w-[880px]">
          <ul className="parch light mt-7 grid gap-x-8 gap-y-2.5 px-6 pb-7 pt-5 text-[15.5px] sm:grid-cols-2" aria-label="Requisitos">
            {REQS.map(([a, b]) => <li key={a} className="flex gap-2.5"><PixelIcon name="check" size={20} className="mt-0.5" /><span><b className="font-[620] text-fg">{a}</b>: {b}</span></li>)}
          </ul>
        </Reveal>
      </div>
    </Chapter>
  );
}
