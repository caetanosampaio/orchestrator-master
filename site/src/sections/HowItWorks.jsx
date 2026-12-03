import React from 'react';
import { Chapter, Reveal, SectionHeading } from '../components/ui/motion.jsx';

/** O caminho do pedido em três passos, só texto. */
const STEPS = [
  ['Peça', 'Escreva o que precisa, como falaria com uma pessoa. O Maestro lê o projeto e divide o trabalho.'],
  ['Aprove', 'Você vê quem vai fazer o quê e dá o sinal. Cada agente trabalha na sua própria cópia do código.'],
  ['Receba', 'A entrega chega numa branch separada, testada e revisada. Você decide se ela entra no projeto.'],
];

export default function HowItWorks() {
  return (
    <Chapter id="como-funciona" labelledBy="como-title">
      <div className="wrap">
        <SectionHeading center id="como-title" kicker="Como funciona" title="Do pedido à entrega." />
        <ol className="mt-14 grid gap-10 md:grid-cols-3">
          {STEPS.map(([title, text], i) => (
            <Reveal as="li" key={title} delay={i * 0.08} className="border-t border-white/[.12] pt-6">
              <p className="font-mono text-[13px] text-fg-4">0{i + 1}</p>
              <h3 className="mt-4 text-[24px]">{title}</h3>
              <p className="mt-2 text-[16px] leading-relaxed text-fg-3">{text}</p>
            </Reveal>
          ))}
        </ol>
      </div>
    </Chapter>
  );
}
