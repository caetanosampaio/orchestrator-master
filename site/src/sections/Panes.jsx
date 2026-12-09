import React, { useEffect, useRef, useState } from 'react';
import { useInView } from 'motion/react';
import Boneco from '../cast/Boneco.jsx';
import { WORKSPACES, paneAt } from './demos/panes.js';
import { Reveal, useStill } from '../components/ui/motion.jsx';

const PANES = ['m', 'a1', 'a2', 'r', 'b3', 'd'].map((id) => WORKSPACES[0].panes.find((p) => p.id === id));
const TONE = { cmd: 'text-[#f0eee8]', tool: 'text-[#9fb6ff]', out: 'text-[#c4c7ce]', add: 'text-[#79d6a0]', del: 'text-[#f28b8b]', ok: 'text-[#79d6a0]', dim: 'text-[#80848d]', wait: 'text-[#f2b660]', done: 'text-[#79d6a0]' };
const MOOD = { work: 'work', wait: 'wait', ok: 'done', idle: 'idle' };
const STILL_T = 26; // quadro parado (movimento reduzido ou pausado): a maioria já terminou, uma ainda trabalha

function Pane({ pane, t, hideOnSmall }) {
  const { lines, state } = paneAt(pane, t, true);
  const shown = lines.slice(-7);
  return (
    <div className={`flex min-w-0 flex-col border-win-line ${hideOnSmall ? 'max-sm:hidden' : ''} border-b border-r`}>
      <div className="flex items-center gap-2 border-b border-win-line bg-win-2 px-3 py-2">
        <Boneco id={pane.ai} size={26} state={MOOD[state]} delay={0} />
        <span className="truncate font-mono text-[12.5px] text-[#e8e6e1]">{pane.name}</span>
        <span className="ml-auto flex items-center gap-1.5 text-[11.5px] text-[#9a9ea8]"><span className={`dot dot-${state === 'ok' ? 'ok' : state}`} />{state === 'work' ? 'trabalhando' : state === 'wait' ? 'aguardando' : state === 'ok' ? 'concluído' : 'parado'}</span>
      </div>
      <div className="h-[158px] overflow-hidden px-3 py-2.5 font-mono text-[12px] leading-[1.6] sm:h-[172px]">
        {shown.map(([k, text], i) => <div key={`${t}-${i}`} className={`truncate ${TONE[k] ?? ''}`}>{text}</div>)}
      </div>
    </div>
  );
}

/** Panes em paralelo: a janela escura do app, com o boneco de cada IA no cabeçalho do terminal indo de trabalhando a concluído. */
export default function Panes() {
  const ref = useRef(null), inView = useInView(ref, { margin: '0px 0px -10% 0px' }), still = useStill();
  const [t, setT] = useState(STILL_T);
  useEffect(() => {
    if (still || !inView) return undefined;
    const id = setInterval(() => setT((x) => x + 1), 950);
    return () => clearInterval(id);
  }, [still, inView]);
  const tt = still ? STILL_T : t;
  return (
    <section id="produto" aria-labelledby="panes-t" className="section pt-8 md:pt-16">
      <div className="wrap">
        <Reveal><h2 id="panes-t" className="giant max-w-[14ch]">Vários terminais. Ao mesmo tempo.</h2></Reveal>
        <Reveal delay={0.05}><p className="lede mt-6 max-w-[48ch]">Cada agente roda num terminal de verdade, lado a lado, com o estado à vista: trabalhando, aguardando você ou concluído.</p></Reveal>
        <Reveal delay={0.1} className="mt-12">
          <div ref={ref} className="win" role="img" aria-label="Demonstração do FORGE: seis terminais lado a lado, com agentes de IA diferentes trabalhando e concluindo tarefas.">
            <div className="flex items-center gap-2 border-b border-win-line px-4 py-2.5" aria-hidden="true">
              <span className="size-2.5 rounded-full bg-[#3a3b40]" /><span className="size-2.5 rounded-full bg-[#3a3b40]" /><span className="size-2.5 rounded-full bg-[#3a3b40]" />
              <span className="ml-3 font-mono text-[12px] text-[#9a9ea8]">FORGE · {WORKSPACES[0].path}</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 [&>*:nth-child(2n)]:sm:border-r-0 [&>*:nth-child(3n)]:lg:border-r-0 [&>*:nth-child(2n)]:lg:border-r" aria-hidden="true">
              {PANES.map((p, i) => <Pane key={p.id} pane={p} t={tt} hideOnSmall={i >= 4} />)}
            </div>
          </div>
          <p className="mt-3 text-[13px] text-ink-3">Demonstração ilustrativa: o projeto, os comandos e os resultados são de exemplo.</p>
        </Reveal>
      </div>
    </section>
  );
}
