import React from 'react';
import SpotlightCard from '../components/ui/SpotlightCard.jsx';
import { Icon } from '../components/ui/Icon.jsx';
import { Reveal, SectionHeading } from '../components/ui/motion.jsx';
import { AccountsMini, LiveMini, SessionsMini, SkillsMini, TeamMini, TerminalsMini } from './features/minis.jsx';

/**
 * Recursos em bento assimétrico: cada cartão tem um mini-visual vivo (desenho em HTML, não imagem) que anima só na tela.
 * `span` = classes de coluna/linha da grade de 6 colunas (lg); no celular, uma coluna; no tablet, duas.
 */
const CARDS = [
  { id: 'terminais', icon: 'grid', span: 'md:col-span-2 lg:col-span-4 lg:row-span-2', Mini: TerminalsMini, big: true,
    title: 'Terminais reais, do jeito que você trabalha.',
    text: 'Cada agente roda num terminal de verdade. Grade, colunas, linhas ou foco: arraste as divisórias e o layout fica salvo por projeto. O estado de cada um aparece na grade, na barra lateral e no ícone do app.' },
  { id: 'contas', icon: 'chart', span: 'lg:col-span-2', Mini: AccountsMini,
    title: 'Suas contas, seus limites, à vista.',
    text: 'Várias contas por IA, com login pelo navegador. A barra de status mostra a janela de 5 horas e a semana de cada assinatura.' },
  { id: 'equipes', icon: 'users', span: 'lg:col-span-2', Mini: TeamMini,
    title: 'Equipes prontas e as suas',
    text: 'Abra um time pronto ou monte o seu, vaga por vaga: papel, IA, modelo, esforço e skills.' },
  { id: 'live', icon: 'live', span: 'lg:col-span-2', Mini: LiveMini,
    title: 'Painel Live',
    text: 'O servidor local do projeto ao lado dos terminais, enquanto os agentes trabalham.' },
  { id: 'skills', icon: 'layers', span: 'lg:col-span-2', Mini: SkillsMini,
    title: 'Skills por papel',
    text: 'Cada papel recebe as próprias skills e MCPs, sem tocar nos arquivos do seu projeto.' },
  { id: 'sessoes', icon: 'history', span: 'lg:col-span-2', Mini: SessionsMini,
    title: 'Sessões retomadas',
    text: 'Feche o app e volte depois: a equipe reabre de onde parou. Conversas do Claude Code podem ser retomadas ou bifurcadas.' },
];

export default function Features() {
  return (
    <section id="recursos" aria-labelledby="recursos-title" className="section">
      <div className="wrap">
        <SectionHeading center kicker="Recursos" id="recursos-title"
          title={<>Seu dia de trabalho, com uma <span className="text-molten">equipe de agentes.</span></>}
          sub="Do pedido ao merge, sem trocar de janela. Cada parte do FORGE foi feita para várias IAs trabalharem ao mesmo tempo, com você no controle." />

        <ul className="mt-14 grid grid-flow-dense grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-6">
          {CARDS.map(({ id, icon, span, Mini, title, text, big }, i) => (
            <Reveal as="li" key={id} delay={Math.min(i, 5) * 0.05} className={`flex ${span}`}>
              <SpotlightCard as="article" aria-labelledby={`feat-${id}`} className="flex w-full flex-col [&>div]:flex [&>div]:h-full [&>div]:flex-col">
                <div className={`flex h-full flex-col gap-5 p-5 ${big ? 'sm:p-7' : 'sm:p-6'}`}>
                  <div className={big ? 'order-2 flex flex-1 flex-col' : ''}><Mini /></div>
                  <div className={`flex flex-col gap-2 ${big ? 'order-1' : 'mt-auto'}`}>
                    <h3 id={`feat-${id}`} className={`flex items-center gap-2.5 tracking-[-.025em] ${big ? 'text-[24px] sm:text-[28px]' : 'text-[18px]'}`}>
                      <span aria-hidden="true" className="grid size-8 shrink-0 place-items-center rounded-lg border border-white/[.08] bg-white/[.04] text-ember-300">
                        <Icon name={icon} className="size-[18px]" />
                      </span>
                      {title}
                    </h3>
                    <p className={`text-fg-3 ${big ? 'max-w-[60ch] text-[16px]' : 'text-[14.5px]'}`}>{text}</p>
                  </div>
                </div>
              </SpotlightCard>
            </Reveal>
          ))}
        </ul>
      </div>
    </section>
  );
}
