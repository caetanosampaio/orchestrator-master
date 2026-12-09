import React, { useState } from 'react';
import Boneco from '../cast/Boneco.jsx';
import { AIS } from '../data.js';
import { Reveal } from '../components/ui/motion.jsx';

/** A turma: cada boneco mostra o nome da IA ao passar o mouse, focar ou tocar. */
export default function Turma() {
  const [on, setOn] = useState(null);
  return (
    <section id="turma" aria-labelledby="turma-t" className="section">
      <div className="wrap">
        <Reveal><h2 id="turma-t" className="giant max-w-[16ch]">Todas as suas assinaturas, numa janela só.</h2></Reveal>
        <Reveal delay={0.05}><p className="lede mt-6 max-w-[46ch]">Cada IA tem o seu bonequinho, o seu terminal e a sua assinatura. O FORGE usa o login que você já tem.</p></Reveal>
        <ul className="mt-12 grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-5 md:gap-4">
          {AIS.map((a, i) => (
            <Reveal as="li" key={a.id} delay={(i % 5) * 0.05}>
              <button type="button" className="mural-btn card" aria-pressed={on === a.id} onClick={() => setOn(a.id)}
                onMouseEnter={() => setOn(a.id)} onMouseLeave={() => setOn(null)}>
                <Boneco id={a.id} size={88} state={on === a.id ? 'work' : 'idle'} delay={i * 0.11} look />
                <span className="mural-name">{a.name}</span>
              </button>
            </Reveal>
          ))}
        </ul>
      </div>
    </section>
  );
}
