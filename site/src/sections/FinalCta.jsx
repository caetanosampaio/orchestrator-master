import React from 'react';
import DownloadButtons from '../components/ui/DownloadButtons.jsx';
import { Reveal } from '../components/ui/motion.jsx';

/** Chamada final: texto gigante e os botões de download, sem figuras. */
export default function FinalCta() {
  return (
    <section id="baixar" aria-labelledby="cta-t" className="section pb-24 md:pb-36">
      <div className="wrap">
        <Reveal><h2 id="cta-t" className="giant max-w-[13ch] text-[clamp(2.8rem,10vw,9rem)]">Coloque a sua turma para trabalhar.</h2></Reveal>
        <Reveal delay={0.08} className="mt-10"><DownloadButtons /></Reveal>
      </div>
    </section>
  );
}
