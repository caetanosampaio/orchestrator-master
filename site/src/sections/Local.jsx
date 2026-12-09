import React from 'react';
import { Icon } from '../components/ui/Icon.jsx';
import { Reveal } from '../components/ui/motion.jsx';

const ITEMS = [
  ['desktop', 'Roda na sua máquina', 'O FORGE escuta só em 127.0.0.1. Nada de servidor do FORGE no meio.'],
  ['key', 'Sem chave de API', 'Usa a CLI de cada IA com o login da sua assinatura. O consumo sai do seu plano.'],
  ['cloud-off', 'Seu código fica com você', 'Quem fala com o provedor é a CLI oficial de cada IA, como quando você as usa sozinhas.'],
];

/** Faixa curta em cartão: só o que o FAQ já afirma. */
export default function Local() {
  return (
    <section id="local" aria-labelledby="local-t" className="px-4 py-6 md:px-8">
      <div className="mx-auto max-w-[1280px] rounded-[20px] border border-line-2 bg-card px-6 py-12 sm:px-12 sm:py-16">
        <Reveal><h2 id="local-t" className="max-w-[16ch] text-[clamp(2.2rem,5.6vw,4.6rem)] leading-[.96] ">Roda na sua máquina.</h2></Reveal>
        <ul className="mt-10 grid gap-8 md:grid-cols-3">
          {ITEMS.map(([icon, t, d], i) => (
            <Reveal as="li" key={t} delay={i * 0.07}><Icon name={icon} className="size-7 text-ink" /><h3 className="mt-4 text-[24px] ">{t}</h3><p className="mt-2 text-[16.5px] text-ink-2">{d}</p></Reveal>
          ))}
        </ul>
      </div>
    </section>
  );
}
