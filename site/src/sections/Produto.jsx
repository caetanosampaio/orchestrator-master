import React, { useEffect, useState } from 'react';
import { Reveal } from '../components/ui/motion.jsx';
import { useClock } from '../app/clock.js';
import Terminais, * as T1 from '../app/scenes/Terminais.jsx';
import MaestroChat, * as T2 from '../app/scenes/MaestroChat.jsx';
import Revisao, * as T3 from '../app/scenes/Revisao.jsx';
import MissaoCanvas, * as T4 from '../app/scenes/MissaoCanvas.jsx';
import Harness, * as T5 from '../app/scenes/Harness.jsx';
import Contas, * as T6 from '../app/scenes/Contas.jsx';

/** Uma cena por recurso, na ordem da rolagem. Sem abas e sem clique: cada uma toca sozinha quando entra na tela e para quando sai. */
const SCENES = [
  { id: 'terminais', n: '01', kicker: 'Terminais em paralelo', title: 'Seis agentes. Uma janela.', C: Terminais, M: T1,
    text: 'Cada agente roda a CLI de verdade no próprio terminal, com o estado, o modelo, a branch, os tokens e o tempo à vista. Pediu permissão? Você libera ali mesmo.',
    foot: '4 terminais por workspace no Grátis, até 50 no Pro.',
    label: 'Grade de terminais (seis em telas largas): o Maestro envia tarefas, dois construtores editam e testam, um batedor mapeia riscos, um terminal do Gemini pede permissão e um revisor confere. O painel Equipe mostra estado, tempo e tokens.' },
  { id: 'maestro', n: '02', kicker: 'Maestro no chat', title: 'Você pede. O Maestro divide.', C: MaestroChat, M: T2,
    text: 'Escreva como falaria com uma pessoa. O Maestro lê o projeto, mostra o tipo de cada tarefa, a IA, o modelo e o esforço, e só envia com o seu sinal. Cada agente avisa quando termina.',
    foot: 'O chat completo é do Claude Code hoje; as outras IAs trabalham pelo terminal.',
    label: 'Conversa com o Maestro: o pedido, os comandos que ele rodou, o cartão para permitir o envio de quatro tarefas, a espera pelos agentes e os relatórios chegando.' },
  { id: 'revisao', n: '03', kicker: 'Cópias isoladas e revisão', title: 'Cada um na sua cópia. Outra IA revisa.', C: Revisao, M: T3,
    text: 'O construtor trabalha numa worktree do git, na própria branch, sem tocar na sua. Outro agente, até de outra IA, lê o diff e comenta. Você checa a integração e decide se entra.',
    foot: 'O servidor recusa apagar uma worktree com trabalho não integrado.',
    label: 'O diff da branch de um construtor com números de linha, o comentário do revisor do Codex na linha 44 e o painel de worktree checando e concluindo a integração.' },
  { id: 'missoes', n: '04', kicker: 'Missão em canvas', title: 'Desenhe quem conversa com quem.', C: MissaoCanvas, M: T4,
    text: 'Monte a missão no canvas: cada janela é uma IA de verdade num terminal real, na sua cópia do código, e cada linha diz quem passa trabalho a quem. Etapas em paralelo, verificação antes de integrar e, nos pontos de decisão, quem aprova é você.',
    foot: 'No Pro: até 12 etapas, 4 em paralelo, com verificação e agenda.',
    label: 'Canvas de uma missão: o diálogo Novo terminal cria um terminal do Codex, uma linha tracejada o liga ao Maestro, as tarefas correm pelas linhas até dois construtores e um revisor, você aceita a etapa no cartão de decisão, o npm test passa e a entrega é integrada.' },
  { id: 'harness', n: '05', kicker: 'Quem faz cada tarefa', title: 'Cada tarefa, a IA certa.', C: Harness, M: T5,
    text: '16 tipos de tarefa em 5 grupos, cada um com IA, modelo, esforço e skills. O Maestro lê a tabela e manda o tipo em cada tarefa; a aprovação continua sua.',
    foot: 'No Pro você edita as rotas; no Grátis vale o padrão de fábrica.',
    label: 'A tabela Quem faz cada tarefa, com 16 tipos de tarefa, IA, modelo, esforço e skills, e uma linha sendo editada.' },
  { id: 'contas', n: '06', kicker: 'Contas e limites', title: 'Limites à vista. Sessão de volta.', C: Contas, M: T6,
    text: 'A janela de 5 h e a semana de cada assinatura na barra de status, várias contas por IA e o consumo por agente. Reabra o app e retome a equipe de onde parou.',
    foot: 'Várias contas e consumo por agente no Pro.',
    label: 'Contas de cada IA com janela de 5 horas e semana, consumo por agente e a retomada da sessão.' },
];

export const useWide = (q = '(min-width: 1024px)') => {
  const [w, setW] = useState(() => (typeof window === 'undefined' ? true : window.matchMedia(q).matches));
  useEffect(() => { const m = window.matchMedia(q), f = () => setW(m.matches); m.addEventListener('change', f); return () => m.removeEventListener('change', f); }, [q]);
  return w;
};

function Scene({ S, wide }) {
  const { ref, t } = useClock(S.M.DURATION, S.M.END, S.id);
  return (
    <section id={S.id} aria-labelledby={`${S.id}-t`} className="relative flex min-h-[100svh] items-center py-16 md:py-24">
      <div className="wrap">
        <div className="grid gap-x-12 gap-y-5 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:items-end">
          <div>
            <Reveal><p className="kicker"><span className="mr-2 font-mono text-ink-2">{S.n}</span>{S.kicker}</p></Reveal>
            <Reveal delay={0.04}><h3 id={`${S.id}-t`} className="mt-4 text-[clamp(2.3rem,5.6vw,4.6rem)] leading-[.95] tracking-[-.05em]">{S.title}</h3></Reveal>
          </div>
          <Reveal delay={0.08}>
            <p className="max-w-[50ch] text-[17.5px] leading-relaxed text-ink-2">{S.text}</p>
            <p className="mt-3 text-[14px] text-ink-3">{S.foot}</p>
          </Reveal>
        </div>
        <div ref={ref} className="mt-10 min-w-0">
          <div role="img" aria-label={`Demonstração ilustrativa: ${S.label}`} className="[container-type:inline-size]">
            <div aria-hidden="true" key={String(wide)}><S.C t={t} compact={!wide} /></div>
          </div>
          <p className="mt-3 text-[13px] text-ink-3">Demonstração ilustrativa. Projeto, arquivos, contas e números são fictícios.</p>
        </div>
      </div>
    </section>
  );
}

/** O produto, recurso por recurso: um título grande e a janela do FORGE trabalhando, uma cena por tela. */
export default function Produto() {
  const wide = useWide('(min-width: 1100px)');
  return (
    <div id="produto">
      <div className="wrap pt-20 md:pt-28">
        <Reveal><h2 className="giant max-w-[14ch]">Veja o FORGE trabalhando.</h2></Reveal>
        <Reveal delay={0.05}><p className="lede mt-6 max-w-[48ch]">Seis cenas da janela do app, do pedido à entrega. Role e acompanhe: cada uma toca sozinha.</p></Reveal>
      </div>
      {SCENES.map((S) => <Scene key={S.id} S={S} wide={wide} />)}
    </div>
  );
}
