import React, { useEffect, useRef, useState } from 'react';
import { useInView } from 'motion/react';
import AiLogo from '../components/ui/AiLogo.jsx';
import { AIS } from '../data.js';
import { WORKSPACES, paneAt } from './demos/panes.js';
import { Reveal, useStill } from '../components/ui/motion.jsx';

const PANES = ['m', 'a1', 'a2', 'r', 'b3', 'd'].map((id) => WORKSPACES[0].panes.find((p) => p.id === id));
const TONE = { cmd: 'text-[#f0eee8]', tool: 'text-[#9fb6ff]', out: 'text-[#c4c7ce]', add: 'text-[#79d6a0]', del: 'text-[#f28b8b]', ok: 'text-[#79d6a0]', dim: 'text-[#80848d]', wait: 'text-[#f2b660]', done: 'text-[#79d6a0]' };
const LABEL = { work: 'trabalhando', wait: 'aguardando', ok: 'concluído', idle: 'parado' };
const STILL_T = 26; // quadro parado (movimento reduzido ou pausado)
const aiName = (id) => AIS.find((a) => a.id === id)?.name ?? id;

function Pane({ pane, t, hideOnSmall }) {
  const { lines, state } = paneAt(pane, t, true);
  return (
    <div className={`flex min-w-0 flex-col border-b border-r border-win-line ${hideOnSmall ? 'max-sm:hidden' : ''}`}>
      <div className="flex items-center gap-2.5 border-b border-win-line bg-win-2 px-3 py-2.5">
        <AiLogo id={pane.ai} size={20} className="text-[#f0eee8]" />
        <span className="min-w-0 truncate text-[13px] text-[#e8e6e1]"><b className="font-semibold">{aiName(pane.ai)}</b><span className="font-mono text-[#9a9ea8]"> · {pane.name}</span></span>
        <span className="ml-auto flex shrink-0 items-center gap-1.5 text-[11.5px] text-[#9a9ea8]"><span className={`dot dot-${state}`} />{LABEL[state]}</span>
      </div>
      <div className="h-[158px] overflow-hidden px-3 py-2.5 font-mono text-[12px] leading-[1.6] sm:h-[172px]">
        {lines.slice(-7).map(([k, text], i) => <div key={`${t}-${i}`} className={`truncate ${TONE[k] ?? ''}`}>{text}</div>)}
      </div>
    </div>
  );
}

/** Vários terminais ao mesmo tempo: a janela escura do app, com o logo e o nome real de cada IA no cabeçalho do terminal. */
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
    <section id="terminais" aria-labelledby="panes-t" className="section pt-8 md:pt-16">
      <div className="wrap">
        <Reveal><h2 id="panes-t" className="giant max-w-[14ch]">Vários terminais. Ao mesmo tempo.</h2></Reveal>
        <Reveal delay={0.05}><p className="lede mt-6 max-w-[48ch]">Cada agente roda num terminal de verdade, lado a lado, com o estado à vista: trabalhando, aguardando você ou concluído.</p></Reveal>
        <Reveal delay={0.1} className="mt-12">
          <div ref={ref} className="win" role="img" aria-label="Demonstração ilustrativa do FORGE: seis terminais lado a lado, com IAs diferentes trabalhando e concluindo tarefas.">
            <div className="flex items-center gap-2 border-b border-win-line px-4 py-2.5" aria-hidden="true">
              <span className="size-2.5 rounded-full bg-[#3a3b40]" /><span className="size-2.5 rounded-full bg-[#3a3b40]" /><span className="size-2.5 rounded-full bg-[#3a3b40]" />
              <span className="ml-3 font-mono text-[12px] text-[#9a9ea8]">FORGE · {WORKSPACES[0].path}</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 [&>*:nth-child(2n)]:sm:border-r-0 [&>*:nth-child(3n)]:lg:border-r-0 [&>*:nth-child(2n)]:lg:border-r" aria-hidden="true">
              {PANES.map((p, i) => <Pane key={p.id} pane={p} t={tt} hideOnSmall={i >= 4} />)}
            </div>
          </div>
          <p className="mt-3 text-[13.5px] text-ink-3">Demonstração ilustrativa.</p>
        </Reveal>
      </div>
    </section>
  );
}
