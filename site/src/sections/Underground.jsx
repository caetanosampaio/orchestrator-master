import React from 'react';
import { AiLogo } from '../components/ui/Icon.jsx';
import Marquee from '../components/ui/Marquee.jsx';
import { Chapter } from '../components/ui/motion.jsx';
import { AIS } from '../data.js';

/** Logo abaixo do topo: a faixa das IAs compatíveis. */
export default function Underground() {
  return (
    <Chapter labelledBy="ias-title" className="!pt-14 !pb-16">
      <div className="wrap">
        <h2 id="ias-title" className="text-center text-[15px] font-[500] tracking-normal text-fg-3">Funciona com as assinaturas que você já tem: mais de 8 IAs</h2>
      </div>
      <ul className="sr-only">{AIS.map((ai) => <li key={ai.id}>{ai.name}</li>)}</ul>
      <div aria-hidden="true" className="mt-7" style={{ '--gap': '3rem' }}>
        <Marquee duration={50}>
          {AIS.map((ai) => (
            <span key={ai.id} className="flex shrink-0 items-center gap-2.5 text-[15px] font-[500] text-fg-3"><AiLogo id={ai.id} className="size-6 text-fg-2" />{ai.short}</span>
          ))}
        </Marquee>
      </div>
    </Chapter>
  );
}
