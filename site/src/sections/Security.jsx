import React from 'react';
import { Icon } from '../components/ui/Icon.jsx';
import { Chapter, Reveal, SectionHeading } from '../components/ui/motion.jsx';
import { Accent, Highlights, card } from './demos/ui.jsx';
import Diagram from './security/Diagram.jsx';

const POINTS = [
  ['desktop', 'Só local.', 'O FORGE escuta apenas em 127.0.0.1 e valida a origem de cada requisição.'],
  ['approve', 'Você aprova.', 'Na instalação nova, cada tarefa do Maestro espera o seu sinal. Aprovar exige um token criado a cada abertura do app. O modo autônomo só liga com a sua confirmação.'],
  ['file-check', 'Configuração revisada.', 'Arquivos do projeto que executam comandos e não estão no Git pedem a sua confirmação.'],
  ['cloud-off', 'Direto ao provedor.', 'Seu código não passa por servidor do FORGE: cada CLI fala direto com a IA da sua assinatura, sem chave de API.'],
];

/** Segurança: os quatro pontos e o caminho dos dados. */
export default function Security() {
  return (
    <Chapter id="seguranca" labelledBy="seguranca-title">
      <div className="wrap grid items-start gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.08fr)] lg:gap-14">
        <div className="flex min-w-0 flex-col gap-8">
          <SectionHeading id="seguranca-title" kicker="Segurança"
            title={<>Os agentes trabalham para você, <Accent>com limites claros.</Accent></>}
            sub="Nada passa por um servidor nosso, e o quanto os agentes podem fazer sozinhos é uma escolha sua." />
          <Highlights cols="sm:grid-cols-2" items={POINTS} />
        </div>
        <div className="flex min-w-0 flex-col gap-4">
          <Reveal delay={0.1} className={`${card} p-4 sm:p-6`}>
            <p className="mb-3 flex items-center gap-2.5 text-[15px] font-semibold text-fg"><Icon name="shield" className="size-4 text-ember-300" />Para onde vão os seus dados</p>
            <Diagram />
          </Reveal>
        </div>
      </div>
    </Chapter>
  );
}
