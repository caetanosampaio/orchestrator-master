import React from 'react';
import { Icon } from '../components/ui/Icon.jsx';
import { Chapter, CountUp, Reveal, SectionHeading } from '../components/ui/motion.jsx';
import { Accent, card } from './demos/ui.jsx';
import { AccountsDemo, ActivityDemo, LiveDemo, SessionsDemo, SkillsDemo, SquadDemo } from './demos/hall.jsx';

/** Cada recurso com o painel do app em ação. */
const ROOMS = [
  { id: 'contas', icon: 'chart', Demo: AccountsDemo, title: 'Contas e limites à vista', text: 'O uso de cada assinatura na barra de status: a janela de 5 horas e a semana, por conta. No Claude Code, várias contas com login pelo navegador.' },
  { id: 'equipes', icon: 'users', Demo: SquadDemo, title: 'Equipes prontas e as suas', text: 'Sete times prontos para situações reais, ou monte o seu, vaga por vaga: papel, IA, modelo, esforço e skills.' },
  { id: 'live', icon: 'eye', Demo: LiveDemo, title: 'Painel Live', text: 'O espelho do projeto: o servidor local e o que cada agente está mudando, ao lado dos terminais.' },
  { id: 'skills', icon: 'book', Demo: SkillsDemo, title: 'Skills por papel', text: 'Cada papel recebe as próprias skills e MCPs, sem tocar nos arquivos do seu projeto.' },
  { id: 'sessoes', icon: 'history', Demo: SessionsDemo, title: 'Sessões retomadas', text: 'Feche o app e volte depois: a equipe reabre de onde parou. Conversas do Claude Code podem ser retomadas ou bifurcadas.' },
];
const NUMBERS = [[50, 'terminais em paralelo'], [16, 'tipos de tarefa no harness'], [17, 'skills prontas'], [7, 'times prontos']];

export default function Features() {
  return (
    <Chapter id="recursos" labelledBy="recursos-title">
      <div className="wrap">
        <SectionHeading center kicker="Recursos" id="recursos-title"
          title={<>Tudo o que a equipe <Accent>precisa, junto.</Accent></>}
          sub="Cada parte do FORGE foi feita para várias IAs trabalharem ao mesmo tempo, com você no comando." />
        <dl className={`${card} mt-10 grid grid-cols-2 gap-y-6 px-4 py-6 lg:grid-cols-4`}>
          {NUMBERS.map(([n, label]) => <div key={label} className="flex flex-col-reverse items-center text-center"><dt className="text-[13.5px] text-fg-3">{label}</dt><dd className="text-[40px] font-semibold leading-none text-ember-300"><CountUp to={n} /></dd></div>)}
        </dl>
        <ul className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-6">
          {ROOMS.map((r, i) => (
            <Reveal as="li" key={r.id} delay={(i % 3) * 0.07} className={`flex ${i < 2 ? 'lg:col-span-3' : 'lg:col-span-2'}`}>
              <article aria-labelledby={`feat-${r.id}`} className={`${card} flex w-full min-w-0 flex-col p-5 transition-colors hover:border-ember-300/35`}>
                <h3 id={`feat-${r.id}`} className="flex items-center gap-2.5 text-[18px] font-semibold text-fg"><Icon name={r.icon} className="size-4 text-ember-300" />{r.title}</h3>
                <p className="mt-2 text-[14.5px] leading-relaxed text-fg-2">{r.text}</p>
                <div className="mt-auto pt-4"><r.Demo /></div>
              </article>
            </Reveal>
          ))}
          <Reveal as="li" className="flex md:col-span-2 lg:col-span-6"><article aria-labelledby="feat-atividade" className={`${card} flex w-full min-w-0 flex-col gap-4 p-5 sm:p-7`}><h3 id="feat-atividade" className="flex items-center gap-2.5 text-[18px] font-semibold text-fg"><Icon name="bolt" className="size-4 text-ember-300" />Quanto a sua equipe trabalhou</h3><ActivityDemo /></article></Reveal>
        </ul>
      </div>
    </Chapter>
  );
}
