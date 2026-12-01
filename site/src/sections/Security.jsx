import React from 'react';
import PixelIcon from '../components/ui/PixelIcon.jsx';
import { Chapter, Reveal, SectionHeading } from '../components/ui/motion.jsx';
import { castleScene } from '../pixel/scenes/night.js';
import Diagram from './security/Diagram.jsx';
import PendingTask from './security/PendingTask.jsx';

const POINTS = [
  { icon: 'castle', t: 'Só local.', d: 'O FORGE escuta apenas em 127.0.0.1 e valida a origem de cada requisição.' },
  { icon: 'seal', t: 'Você aprova.', d: 'Na instalação nova, cada tarefa do Maestro espera o seu sinal. Aprovar exige um token criado a cada abertura do app. O modo autônomo só liga com a sua confirmação.' },
  { icon: 'scroll', t: 'Configuração revisada.', d: 'Arquivos do projeto que executam comandos e não estão no Git pedem a sua confirmação.' },
  { icon: 'cloudoff', t: 'Direto ao provedor.', d: 'Seu código não passa por servidor do FORGE: cada CLI fala direto com a IA da sua assinatura, sem chave de API.' },
];

/** Segurança: o castelo à noite, com os quatro pontos, o caminho dos dados e uma tarefa pendente que você aprova ou recusa. */
export default function Security() {
  return (
    <Chapter id="seguranca" labelledBy="seguranca-title" scene={castleScene} className="!pb-[420px] md:!pb-[520px]">
      <div className="wrap grid items-start gap-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.08fr)] lg:gap-16">
        <div className="flex flex-col gap-8">
          <SectionHeading id="seguranca-title" icon="moon" kicker="Segurança"
            title={<span className="t-hard">Os agentes trabalham para você, <span className="text-molten">dentro das suas muralhas.</span></span>}
            sub={<span className="t-soft">Nada passa por um servidor nosso, e o quanto os agentes podem fazer sozinhos é uma escolha sua.</span>} />
          <ul className="grid gap-4 sm:grid-cols-2">
            {POINTS.map((p, i) => (
              <Reveal as="li" key={p.t} delay={0.05 * i} className="panel p-5">
                <PixelIcon name={p.icon} size={44} />
                <p className="mt-3 font-pixel text-[28px] leading-none text-fg">{p.t}</p>
                <p className="mt-2 text-[14.5px] leading-relaxed text-fg-2">{p.d}</p>
              </Reveal>
            ))}
          </ul>
        </div>
        <div className="flex flex-col gap-5">
          <Reveal delay={0.1} className="panel p-4 sm:p-6">
            <p className="mb-3 flex items-center gap-2.5 font-pixel text-[25px] text-fg"><PixelIcon name="shield" size={28} />Para onde vão os seus dados</p>
            <Diagram />
          </Reveal>
          <Reveal delay={0.18}><PendingTask /></Reveal>
          <Reveal>
            <p className="pix flex items-start gap-3 bg-[#5a2638] px-5 py-4 text-[15px] text-fg">
              <PixelIcon name="bell" size={28} />
              <span><b className="font-[620]">Atenção:</b> os agentes executam comandos com as suas permissões. Abra no FORGE só projetos em que você confia.</span>
            </p>
          </Reveal>
        </div>
      </div>
    </Chapter>
  );
}
