import React, { useRef, useState } from 'react';
import Boneco from '../cast/Boneco.jsx';
import { CAST } from '../cast/cast.mjs';
import DownloadButtons from '../components/ui/DownloadButtons.jsx';
import { VERSION_TAG } from '../data.js';

/** O humor muda a cada clique: parado -> trabalhando -> concluído -> falha -> aguardando -> parado. */
const NEXT = { idle: 'work', work: 'done', done: 'err', err: 'wait', wait: 'idle' };
const still = () => document.documentElement.dataset.anim === 'paused' || window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function Pet({ id, i }) {
  const [mood, setMood] = useState('idle'), box = useRef(null);
  const poke = () => {
    setMood((m) => NEXT[m] ?? 'idle');
    if (!still()) box.current?.animate([
      { transform: 'translateY(0) scale(1.08,.9)' }, { transform: 'translateY(-62%) scale(.95,1.06)', offset: 0.45 }, { transform: 'translateY(0) scale(1.06,.94)', offset: 0.8 }, { transform: 'none' },
    ], { duration: 560, easing: 'cubic-bezier(.3,.6,.4,1)' });
  };
  return (
    <div className="cell">
      <div ref={box} className="cell-in" style={{ '--dl': `${0.15 + ((i * 7) % 10) * 0.12}s` }} onPointerDown={poke}>
        <Boneco id={id} size={0} state={mood} look delay={i * 0.09} />
      </div>
    </div>
  );
}

/** Hero: título gigante, a turma cai do alto e quica até o chão da dobra, os olhos seguem o cursor e cada clique troca o humor. */
export default function Hero() {
  return (
    <section id="topo" className="relative flex min-h-[100svh] flex-col overflow-clip pt-32 sm:pt-24 md:pt-28">
      <div className="wrap relative z-10">
        <p className="kicker">{VERSION_TAG}</p>
        <h1 className="mt-5 max-w-[15ch] text-[clamp(3rem,min(11.4vw,13.5vh),9rem)] leading-[.9] tracking-[-.06em] md:max-w-[14ch]">Seus agentes de IA, finalmente trabalhando juntos.</h1>
        <div className="mt-8 grid items-end gap-6 md:mt-10 md:grid-cols-[1fr_auto]">
          <p className="lede max-w-[34ch] md:max-w-[40ch]">Claude, Codex e mais de 8 IAs, cada uma na sua cópia do código, com um Maestro que divide o trabalho e você aprova.</p>
          <DownloadButtons />
        </div>
      </div>
      <div className="wrap relative mt-auto w-full pt-10 md:pt-6" style={{ '--drop': '-85vh' }}>
        <p className="sr-only">Os 10 bonequinhos das IAs: {CAST.map((c) => c.ai).join(', ')}. Decorativos.</p>
        <div className="stage" aria-hidden="true">{CAST.map((c, i) => <Pet key={c.ai} id={c.ai} i={i} />)}</div>
      </div>
    </section>
  );
}
