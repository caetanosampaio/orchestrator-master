import React from 'react';
import { Reveal } from '../components/ui/motion.jsx';

const SEM = ['Uma aba solta para cada IA', 'Contexto copiado à mão de um agente para o outro', 'Um agente pisa no trabalho do outro, na mesma pasta', 'Você vira o roteador de tudo'];
const COM = ['Terminais lado a lado, com o estado de cada agente à vista', 'Cada agente na sua cópia do código (worktree do git)', 'Um Maestro que divide o pedido e envia as tarefas', 'Você aprova e decide o que entra no projeto'];

const List = ({ items, mark, tone }) => (
  <ul className="mt-6 grid gap-4">
    {items.map((t) => <li key={t} className="flex gap-3 text-[18px] leading-snug"><span aria-hidden="true" className={`mt-[2px] grid size-6 shrink-0 place-items-center rounded-full text-[13px] font-bold ${tone}`}>{mark}</span><span className="text-ink-2">{t}</span></li>)}
  </ul>
);

/** O problema e a saída, em duas colunas curtas. Sem números. */
export default function Problema() {
  return (
    <section id="problema" aria-labelledby="prob-t" className="section">
      <div className="wrap">
        <Reveal><h2 id="prob-t" className="giant max-w-[12ch]">Vários agentes, sem caos.</h2></Reveal>
        <div className="mt-12 grid gap-4 md:grid-cols-2">
          <Reveal className="card p-7 sm:p-9">
            <h3 className="text-[28px]">Sem o FORGE</h3>
            <List items={SEM} mark="✕" tone="bg-line-2 text-ink-2" />
          </Reveal>
          <Reveal delay={0.08} className="rounded-2xl border border-[#2c4a39] bg-[#0a140f] p-7 sm:p-9">
            <h3 className="text-[28px]">Com o FORGE</h3>
            <List items={COM} mark="✓" tone="bg-st-ok text-[#06210f]" />
          </Reveal>
        </div>
      </div>
    </section>
  );
}
