import React from 'react';
import AiLogo from '../components/ui/AiLogo.jsx';
import { AIS } from '../data.js';
import { Reveal } from '../components/ui/motion.jsx';

/** Faixa "Funciona com": o logo real e o nome de cada IA do catálogo. */
export default function FuncionaCom() {
  return (
    <section aria-labelledby="fc-t" className="border-y border-line py-10 md:py-12">
      <div className="wrap">
        <Reveal><h2 id="fc-t" className="kicker">Funciona com as assinaturas que você já tem</h2></Reveal>
        <ul className="mt-6 grid grid-cols-2 gap-x-4 gap-y-5 sm:grid-cols-3 md:grid-cols-5">
          {AIS.map((a) => (
            <li key={a.id} className="flex items-center gap-3 text-[17px] font-[560] tracking-[-.02em]"><AiLogo id={a.id} size={30} className="text-ink" />{a.name}</li>
          ))}
        </ul>
      </div>
    </section>
  );
}
