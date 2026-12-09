import React from 'react';
import Boneco from '../cast/Boneco.jsx';
import { CAST } from '../cast/cast.mjs';
import DownloadButtons from '../components/ui/DownloadButtons.jsx';
import { Reveal } from '../components/ui/motion.jsx';

/** Chamada final: a turma inteira comemorando, em onda (humor "concluído", cada um com um atraso). */
export default function FinalCta() {
  return (
    <section id="baixar" aria-labelledby="cta-t" className="section pb-10 md:pb-16">
      <div className="wrap">
        <Reveal><h2 id="cta-t" className="giant max-w-[14ch]">Todo mundo pronto. Falta só você.</h2></Reveal>
        <Reveal delay={0.08} className="mt-8"><DownloadButtons /></Reveal>
        <div className="stage mt-16" aria-hidden="true" style={{ '--drop': '0px' }}>
          {CAST.map((c, i) => <div key={c.ai} className="cell"><span className="block aspect-square w-full [&>svg]:size-full"><Boneco id={c.ai} size={0} state="done" delay={i * 0.16} /></span></div>)}
        </div>
      </div>
    </section>
  );
}
