import React from 'react';
import { Reveal } from '../components/ui/motion.jsx';

/** Índice curto dos recursos (de data.js e do FAQ). `plano`: o que data.js diz. */
const ITEMS = [
  ['Terminais em paralelo', 'Cada agente num terminal de verdade. 4 por workspace no Grátis, até 50 no Pro.', 'Grátis · Pro', 0],
  ['Maestro que divide o trabalho', 'Lê o pedido e envia as tarefas aos agentes, sempre com a sua aprovação.', 'Grátis', 1],
  ['Quem faz cada tarefa', '16 tipos de tarefa por IA, modelo e esforço. No Pro, você edita as rotas.', 'Pro', 3],
  ['Cópias isoladas do código', 'Cada construtor trabalha numa cópia (worktree do git), na própria branch.', 'Grátis', 0],
  ['Revisão por outra IA', 'Outro agente, até de outra IA, revisa antes de a entrega entrar no código.', 'Grátis', 2],
  ['Missões em canvas', 'Terminais ligados por linhas: quem passa trabalho a quem. Até 12 etapas, 4 em paralelo, com verificação e agenda.', 'Pro', 2],
  ['Chat ou terminal', 'A mesma sessão, com as mesmas permissões. O chat completo é do Claude Code hoje.', null, 1],
  ['Contas e limites', 'Janela de 5 h e semana de cada assinatura. Consumo por agente e várias contas no Pro.', 'Grátis · Pro', 4],
  ['Skills, agentes e times', 'No Pro: 17 skills prontas, até 20 agentes e times montados vaga por vaga.', 'Pro', 3],
  ['Volta de onde parou', 'Reabra o app e retome a sessão da equipe. No Pro, também dá para bifurcar.', 'Grátis · Pro', 4],
];

export default function Recursos() {
  return (
    <section id="recursos" aria-labelledby="rec-t" className="section">
      <div className="wrap">
        <Reveal><h2 id="rec-t" className="giant max-w-[14ch]">Tudo para a equipe trabalhar.</h2></Reveal>
        <ul className="mt-12 grid border-t border-line-2 md:grid-cols-2 md:gap-x-12">
          {ITEMS.map(([title, text, plano]) => (
            <Reveal as="li" key={title} className="border-b border-line-2 py-6">
              <div className="flex items-start justify-between gap-3"><h3 className="text-[26px] leading-[1.05]">{title}</h3>{plano && <span className="mt-1 shrink-0 rounded-full border border-line-2 px-2.5 py-0.5 text-[12px] font-[600] text-ink-2">{plano}</span>}</div>
              <p className="mt-2 max-w-[48ch] text-[16.5px] text-ink-2">{text}</p>
            </Reveal>
          ))}
        </ul>
        <p className="mt-6 text-[14.5px] text-ink-3">Veja vários deles em ação em <a href="#produto" className="text-ink underline underline-offset-4">Veja o FORGE trabalhando</a> e em <a href="#bots" className="text-ink underline underline-offset-4">Bots</a>. Os recursos de cada plano estão em <a href="#planos" className="text-ink underline underline-offset-4">Preços</a>.</p>
      </div>
    </section>
  );
}
