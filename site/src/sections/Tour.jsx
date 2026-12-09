import React, { useEffect, useState } from 'react';
import { Reveal } from '../components/ui/motion.jsx';
import { useClock } from '../app/clock.js';
import Terminais, * as T1 from '../app/scenes/Terminais.jsx';
import MaestroChat, * as T2 from '../app/scenes/MaestroChat.jsx';
import Missoes, * as T3 from '../app/scenes/Missoes.jsx';
import Harness, * as T4 from '../app/scenes/Harness.jsx';
import Contas, * as T5 from '../app/scenes/Contas.jsx';

const SCENES = [
  { id: 'terminais', tab: 'Terminais', title: 'Vários terminais, um painel.', C: Terminais, M: T1, label: 'Seis terminais de agentes de IA diferentes, com estado, modelo, tokens e branch, e o painel Equipe ao lado.',
    pts: ['Cada agente num terminal de verdade, com o estado, o modelo, os tokens e a branch à vista.', 'Quando um agente pede permissão, o pedido aparece no terminal dele e você libera ali.', '4 terminais por workspace no Grátis; até 50 no Pro.'] },
  { id: 'maestro', tab: 'Maestro', title: 'Peça. O Maestro divide.', C: MaestroChat, M: T2, label: 'Conversa com o Maestro: o pedido, a aprovação das quatro tarefas e os relatórios chegando.',
    pts: ['Escreva o pedido como falaria com uma pessoa. O Maestro lê o projeto e divide o trabalho.', 'Nada sai sem o seu sinal: tipo da tarefa, IA, modelo e esforço aparecem antes de você permitir.', 'Cada agente avisa quando termina (report_done) e o Maestro resume a entrega. O chat completo é do Claude Code hoje.'] },
  { id: 'missoes', tab: 'Missões', title: 'Trabalhos grandes, em etapas.', C: Missoes, M: T3, label: 'Uma missão em etapas, com dependências, ramos em paralelo, verificação e a decisão humana antes da integração.',
    pts: ['Etapas com dependências e ramos em paralelo. No Pro: até 12 etapas, 4 em paralelo.', 'Um comando de verificação (como npm test) roda antes da integração final.', 'Se um agente para sem confirmar, a decisão é sua: Aceitar como concluída, Pedir para continuar ou Recusar. Dá para agendar.'] },
  { id: 'harness', tab: 'Quem faz o quê', title: 'Cada tarefa, a IA certa.', C: Harness, M: T4, label: 'A tabela de 16 tipos de tarefa, cada um com IA, modelo, esforço e skills, e uma rota sendo editada.',
    pts: ['16 tipos de tarefa em 5 grupos, cada um com IA, modelo, esforço e skills.', 'O Maestro lê a tabela e manda o tipo em cada tarefa. A aprovação continua sua.', 'No Pro você edita as rotas; no Grátis vale o padrão de fábrica.'] },
  { id: 'contas', tab: 'Contas e limites', title: 'Limites à vista, sessão de volta.', C: Contas, M: T5, label: 'Contas de cada IA com janela de 5 horas e semana, consumo por agente e a retomada da sessão.',
    pts: ['A janela de 5 h e a semana de cada assinatura, na barra de status.', 'Várias contas por IA, com a conta dos próximos terminais, e consumo por agente (Pro).', 'Reabra o app e retome a equipe de onde parou.'] },
];

const useWide = () => {
  const [w, setW] = useState(() => (typeof window === 'undefined' ? true : window.matchMedia('(min-width: 1024px)').matches));
  useEffect(() => { const m = window.matchMedia('(min-width: 1024px)'), f = () => setW(m.matches); m.addEventListener('change', f); return () => m.removeEventListener('change', f); }, []);
  return w;
};

/** O tour do produto: texto à esquerda, a janela do FORGE à direita trocando de cena. Cada cena roda sozinha em loop (um único requestAnimationFrame) só enquanto está na tela. */
export default function Tour() {
  const [i, setI] = useState(0), wide = useWide(), S = SCENES[i];
  const { ref, t } = useClock(S.M.DURATION, S.M.END, S.id);
  const onKey = (e) => { const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (d) { e.preventDefault(); const n = (i + d + SCENES.length) % SCENES.length; setI(n); document.getElementById(`tour-tab-${n}`)?.focus(); } };
  return (
    <section id="produto" aria-labelledby="tour-t" className="section pt-8 md:pt-16">
      <div className="wrap">
        <Reveal><h2 id="tour-t" className="giant max-w-[14ch]">Veja o FORGE trabalhando.</h2></Reveal>
        <Reveal delay={0.05}><p className="lede mt-6 max-w-[50ch]">Cinco cenas da janela do app, do pedido à entrega. Escolha uma e acompanhe.</p></Reveal>
        <div role="tablist" aria-label="Cenas do FORGE" onKeyDown={onKey} className="mt-10 flex gap-1.5 overflow-x-auto pb-1">
          {SCENES.map((s, k) => (
            <button key={s.id} id={`tour-tab-${k}`} type="button" role="tab" aria-selected={k === i} aria-controls="tour-panel" tabIndex={k === i ? 0 : -1} onClick={() => setI(k)}
              className={`shrink-0 rounded-xl border px-4 py-2.5 text-[15px] font-[560] transition-colors ${k === i ? 'border-ink bg-ink text-bg' : 'border-line-2 text-ink-2 hover:border-ink hover:text-ink'}`}><span className="mr-2 font-mono text-[12px] opacity-70">0{k + 1}</span>{s.tab}</button>
          ))}
        </div>
        <div id="tour-panel" role="tabpanel" aria-labelledby={`tour-tab-${i}`} className="mt-6 grid gap-8 lg:grid-cols-[minmax(0,320px)_minmax(0,1fr)] lg:gap-10">
          <div>
            <h3 className="text-[clamp(1.8rem,3vw,2.6rem)] leading-[1]">{S.title}</h3>
            <ul className="mt-5 grid gap-3.5">{S.pts.map((p) => <li key={p} className="flex gap-3 text-[16.5px] leading-snug text-ink-2"><span aria-hidden="true" className="mt-[9px] size-1.5 shrink-0 rounded-full bg-ink" />{p}</li>)}</ul>
          </div>
          <div ref={ref} className="min-w-0">
            <div role="img" aria-label={`Demonstração ilustrativa: ${S.label}`} className="[container-type:inline-size]" key={S.id + wide}>
              <div aria-hidden="true"><S.C t={t} compact={!wide} /></div>
            </div>
            <p className="mt-3 text-[13.5px] text-ink-3">Demonstração ilustrativa. Nomes de projeto, contas e números são fictícios.</p>
          </div>
        </div>
      </div>
    </section>
  );
}
