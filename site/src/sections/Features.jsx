import React from 'react';
import PixelIcon from '../components/ui/PixelIcon.jsx';
import { Chapter, Reveal, SectionHeading } from '../components/ui/motion.jsx';
import PixelScene from '../pixel/PixelScene.jsx';
import { hallScene, hourglasses, party, mirror, library, camp } from '../pixel/scenes/inside.js';
import { AccountsDemo, ActivityDemo, LiveDemo, SessionsDemo, SkillsDemo, SquadDemo } from './demos/hall.jsx';

/** As salas da guilda: cada recurso tem a sua vinheta em pixel art (e, embaixo dela, o painel do app em ação). */
const ROOMS = [
  { id: 'contas', scene: hourglasses, Demo: AccountsDemo, title: 'Contas e limites à vista', text: 'A areia de cada assinatura na barra de status: a janela de 5 horas e a semana, por conta. No Claude Code, várias contas com login pelo navegador.' },
  { id: 'equipes', scene: party, Demo: SquadDemo, title: 'Equipes prontas e as suas', text: 'Sete times prontos para situações reais, ou monte o seu, vaga por vaga: papel, IA, modelo, esforço e skills.' },
  { id: 'live', scene: mirror, Demo: LiveDemo, title: 'Painel Live', text: 'O espelho do projeto: o servidor local e o que cada agente está mudando, ao lado dos terminais.' },
  { id: 'skills', scene: library, Demo: SkillsDemo, title: 'Skills por papel', text: 'Cada papel recebe as próprias skills e MCPs, sem tocar nos arquivos do seu projeto.' },
  { id: 'sessoes', scene: camp, Demo: SessionsDemo, title: 'Sessões retomadas', text: 'Feche o app e volte depois: a equipe reabre de onde parou. Conversas do Claude Code podem ser retomadas ou bifurcadas.' },
];

function Room({ r, i, className = '' }) {
  return (
    <Reveal as="li" delay={(i % 3) * 0.07} className={`flex ${className}`}>
      <article aria-labelledby={`feat-${r.id}`} className="parch light flex w-full flex-col">
        <div className="relative m-[6px] h-[186px] shrink-0 border-b-4 border-edge bg-ink-900"><PixelScene scene={r.scene} scale={3} /></div>
        <div className="flex flex-1 flex-col gap-2 px-5 pb-7 pt-3">
          <h3 id={`feat-${r.id}`} className="text-[31px] font-[700]">{r.title}</h3>
          <p className="text-[15px] text-fg-2">{r.text}</p>
          {r.Demo && <div className="mt-auto pt-3"><r.Demo /></div>}
        </div>
      </article>
    </Reveal>
  );
}

export default function Features() {
  return (
    <Chapter id="recursos" labelledBy="recursos-title" scene={hallScene} className="!pt-36">
      <div className="wrap">
        <SectionHeading center icon="lantern" kicker="Recursos" id="recursos-title"
          title={<span className="t-hard">Bem-vindo ao <span className="text-molten">salão da guilda.</span></span>}
          sub={<span className="t-soft text-fg">Cada parte do FORGE foi feita para várias IAs trabalharem ao mesmo tempo, com você no comando.</span>} />
        <ul className="mt-14 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-6">
          {ROOMS.map((r, i) => <Room key={r.id} r={r} i={i} className={i < 2 ? 'lg:col-span-3' : 'lg:col-span-2'} />)}
          <Reveal as="li" className="flex md:col-span-2 lg:col-span-6"><article aria-labelledby="feat-atividade" className="panel flex w-full flex-col gap-4 p-6 sm:p-8"><h3 id="feat-atividade" className="flex items-center gap-3 text-[38px]"><PixelIcon name="fire" size={40} />Quanto a sua forja trabalhou</h3><ActivityDemo /></article></Reveal>
        </ul>
      </div>
    </Chapter>
  );
}
