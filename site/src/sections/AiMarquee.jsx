import React from 'react';
import Marquee from '../components/ui/Marquee.jsx';
import { AiLogo } from '../components/ui/Icon.jsx';
import { Reveal } from '../components/ui/motion.jsx';
import { AIS } from '../data.js';

/** Faixa das IAs compatíveis, todas no mesmo peso, correndo em loop. A lista legível (para leitor de tela) fica fora da animação. */
export default function AiMarquee() {
  const pill = (ai) => (
    <span key={ai.id} className="inline-flex items-center gap-2.5 whitespace-nowrap rounded-full border border-white/[.09] bg-white/[.025] px-4 py-2 text-[15px] text-fg-2">
      <AiLogo id={ai.id} className="size-5" />
      {ai.name}
    </span>
  );
  return (
    <section aria-labelledby="ias-title" className="relative py-10">
      {/* só um fio fino embaixo, que some nas pontas: sem fundo próprio, o hero escorre por trás e não há emenda */}
      <span aria-hidden="true" className="absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-transparent via-white/10 to-transparent" />
      <div className="wrap">
        <Reveal><p id="ias-title" className="mb-6 text-center font-mono text-[12px] uppercase tracking-[.16em] text-fg-4">Funciona com as assinaturas que você já tem · mais de 8 IAs</p></Reveal>
      </div>
      <ul className="sr-only">{AIS.map((ai) => <li key={ai.id}>{ai.name}</li>)}</ul>
      <div aria-hidden="true" style={{ '--gap': '1rem' }}>
        <Marquee duration={45}>{AIS.map(pill)}</Marquee>
      </div>
    </section>
  );
}
