import React from 'react';
import Backdrop from '../components/bg/Backdrop.jsx';
import SpotlightCard from '../components/ui/SpotlightCard.jsx';
import { Icon } from '../components/ui/Icon.jsx';
import { Reveal, SectionHeading } from '../components/ui/motion.jsx';
import Diagram from './security/Diagram.jsx';
import PendingTask from './security/PendingTask.jsx';

const POINTS = [
  { icon: 'desktop', t: 'Só local.', d: 'O FORGE escuta apenas em 127.0.0.1 e valida a origem de cada requisição.' },
  { icon: 'approve', t: 'Você aprova.', d: 'Cada tarefa fica pendente até o seu sinal, e aprovar exige um token criado a cada abertura do app. O modo autônomo só liga se você ligar.' },
  { icon: 'file-check', t: 'Configuração revisada.', d: 'Arquivos do projeto que executam comandos e não estão no Git pedem a sua confirmação.' },
  { icon: 'cloud-off', t: 'Direto ao provedor.', d: 'Seu código não passa por servidor do FORGE: cada CLI fala direto com a IA da sua assinatura, sem chave de API.' },
];

/** Segurança: os quatro pontos, o diagrama do caminho dos dados e uma tarefa pendente que você aprova ou recusa. */
export default function Security() {
  return (
    <section id="seguranca" aria-labelledby="seguranca-title" className="section">
      <Backdrop variant="soft" />
      <div className="wrap relative grid items-start gap-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.08fr)] lg:gap-16">
        <div className="flex flex-col gap-8">
          <SectionHeading id="seguranca-title" kicker="Segurança"
            title={<>Os agentes trabalham para você, <span className="text-molten">na sua máquina</span>.</>}
            sub="Nada roda sem o seu sinal, nada sai da sua máquina por um servidor nosso e nada entra na sua main sem você integrar." />
          <ul className="grid gap-3 sm:grid-cols-2">
            {POINTS.map((p, i) => (
              <Reveal as="li" key={p.t} delay={0.05 * i}>
                <SpotlightCard className="h-full p-5">
                  <span className="grid size-10 place-items-center rounded-xl border border-ember-400/30 bg-ember-500/10 text-ember-200" aria-hidden="true">
                    <Icon name={p.icon} className="size-5" />
                  </span>
                  <p className="mt-4 text-[15.5px] font-[620] text-fg">{p.t}</p>
                  <p className="mt-1 text-[13.5px] leading-relaxed text-fg-3">{p.d}</p>
                </SpotlightCard>
              </Reveal>
            ))}
          </ul>
          <Reveal>
            <p className="flex items-start gap-3 rounded-xl border border-st-wait/30 bg-st-wait/[.06] px-4 py-3 text-[14px] text-fg-2">
              <span className="dot dot-wait mt-[7px]" aria-hidden="true" />
              <span><b className="font-[620] text-fg">Atenção:</b> os agentes executam comandos com as suas permissões. Abra no FORGE só projetos em que você confia.</span>
            </p>
          </Reveal>
        </div>

        <div className="flex flex-col gap-4 lg:sticky lg:top-24">
          <Reveal delay={0.1}>
            <div className="panel p-4 sm:p-5">
              <p className="mb-3 flex items-center gap-2 font-mono text-[11.5px] text-fg-3"><Icon name="shield" className="size-3.5 text-ember-300" />Para onde vão os seus dados</p>
              <Diagram />
            </div>
          </Reveal>
          <Reveal delay={0.18}>
            <PendingTask />
          </Reveal>
        </div>
      </div>
    </section>
  );
}
