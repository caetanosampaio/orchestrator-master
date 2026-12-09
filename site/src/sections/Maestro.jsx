import React, { useEffect, useRef, useState } from 'react';
import { useInView } from 'motion/react';
import AiLogo from '../components/ui/AiLogo.jsx';
import { Icon } from '../components/ui/Icon.jsx';
import { Reveal, useStill } from '../components/ui/motion.jsx';

const AGENTS = [['codex', 'Construtor', 4], ['claude', 'Construtor', 5], ['cursor', 'Telas', 5], ['copilot', 'Docs', 6]]; // [IA, papel, passo em que conclui]
const PERIOD = 13;
const STATE_TXT = { idle: 'aguardando', work: 'trabalhando', ok: 'concluído' };

/** Passo t do ciclo -> estado de cada nó (pedido, maestro, agentes, revisão, branch). */
function phase(t, still) {
  if (still) return { pedido: 'ok', maestro: 'ok', agents: AGENTS.map(() => 'ok'), review: 'ok', branch: 'ok' };
  const s = t % PERIOD;
  return {
    pedido: s >= 0 ? 'ok' : 'idle',
    maestro: s >= 9 ? 'ok' : s >= 1 ? 'work' : 'idle',
    agents: AGENTS.map(([, , d]) => (s >= d ? 'ok' : s >= 2 ? 'work' : 'idle')),
    review: s >= 8 ? 'ok' : s >= 7 ? 'work' : 'idle',
    branch: s >= 9 ? 'ok' : 'idle',
  };
}

function Node({ children, title, sub, state, dark = true, className = '', style }) {
  const body = (
    <>
      <span className="flex items-center gap-2.5">{children}<span className="min-w-0"><span className="block truncate text-[15px] font-[600] leading-tight">{title}</span>{sub && <span className="block truncate text-[12.5px] opacity-70">{sub}</span>}</span></span>
      <span className="mt-2 flex items-center gap-1.5 text-[12px] opacity-80"><span className={`dot dot-${state === 'idle' ? 'idle' : state}`} />{STATE_TXT[state]}</span>
    </>
  );
  return <div className={`rounded-xl border px-3 py-2.5 ${dark ? 'border-black bg-win text-[#eceae4]' : 'border-line-2 bg-card text-ink'} ${className}`} style={style}>{body}</div>;
}

const logo = (id, dark = true) => <AiLogo id={id} size={26} className={dark ? 'text-[#f0eee8]' : 'text-ink'} />;
const ico = (name) => <Icon name={name} className="size-[22px]" />;

/** Linhas do diagrama (viewBox 1000x440): cinza por baixo e um pulso que viaja por cima. */
const ROWS = [62, 167, 273, 378];
const PATHS = [
  'M150 220 L200 220', 'M340 220 L360 220',
  ...ROWS.map((y) => `M340 220 C390 220 380 ${y} 430 ${y}`),
  ...ROWS.map((y) => `M570 ${y} C620 ${y} 615 220 665 220`),
  'M815 220 L850 220',
];

/** O Maestro: pedido -> Maestro -> agentes -> revisão -> branch pronta. Cada nó vai de aguardando a trabalhando e concluído, em ciclo. */
export default function Maestro() {
  const ref = useRef(null), inView = useInView(ref, { margin: '0px 0px -10% 0px' }), still = useStill();
  const [t, setT] = useState(0);
  useEffect(() => {
    if (still || !inView) return undefined;
    const id = setInterval(() => setT((x) => x + 1), 1100);
    return () => clearInterval(id);
  }, [still, inView]);
  const p = phase(t, still);
  return (
    <section id="maestro" aria-labelledby="maestro-t" className="section">
      <div className="wrap">
        <Reveal><h2 id="maestro-t" className="giant max-w-[15ch]">Um Maestro divide. O resto faz.</h2></Reveal>
        <Reveal delay={0.05}><p className="lede mt-6 max-w-[50ch]">O Maestro lê o pedido, divide o trabalho entre os agentes e envia cada tarefa com a sua aprovação. Outra IA revisa, e a entrega chega numa branch pronta para integrar.</p></Reveal>
        <Reveal delay={0.1} className="mt-12">
          <div ref={ref} className="card p-4 sm:p-8" role="img" aria-label="Diagrama ilustrativo: o pedido chega ao Maestro, que envia tarefas a quatro agentes de IA; uma outra IA revisa e a entrega fica numa branch pronta para integrar.">
            {/* desktop: diagrama com linhas e pulsos */}
            <div className="relative hidden aspect-[1000/440] lg:block" aria-hidden="true">
              <svg className="absolute inset-0 size-full" viewBox="0 0 1000 440" preserveAspectRatio="none" fill="none">
                {PATHS.map((d) => <path key={d} d={d} stroke="var(--color-line-2)" strokeWidth="2" vectorEffect="non-scaling-stroke" />)}
                {PATHS.map((d, i) => <path key={`f${d}`} d={d} pathLength="100" className="flow" stroke="var(--color-ink)" strokeWidth="3" strokeLinecap="round" vectorEffect="non-scaling-stroke" style={{ animationDelay: `${(i % 5) * -0.45}s` }} />)}
              </svg>
              <Node dark={false} title="Pedido" sub="seu texto" state={p.pedido} className="absolute left-[8%] top-1/2 w-[14%] -translate-x-1/2 -translate-y-1/2">{ico('chat')}</Node>
              <Node title="Maestro" sub="Claude" state={p.maestro} className="absolute left-[27%] top-1/2 w-[16%] -translate-x-1/2 -translate-y-1/2">{logo('claude')}</Node>
              {AGENTS.map(([ai, role], i) => <Node key={ai} title={role} sub={ai === 'claude' ? 'Claude' : ai === 'codex' ? 'Codex' : ai === 'cursor' ? 'Cursor' : 'Copilot'} state={p.agents[i]} className="absolute left-1/2 w-[14%] -translate-x-1/2 -translate-y-1/2" style={{ top: `${(ROWS[i] / 440) * 100}%` }}>{logo(ai)}</Node>)}
              <Node title="Revisão" sub="outra IA: Gemini" state={p.review} className="absolute left-[74%] top-1/2 w-[15%] -translate-x-1/2 -translate-y-1/2">{logo('gemini')}</Node>
              <Node dark={false} title="Branch pronta" sub="para integrar" state={p.branch} className="absolute left-[92%] top-1/2 w-[14%] -translate-x-1/2 -translate-y-1/2">{ico('branch')}</Node>
            </div>
            {/* celular: a mesma sequência na vertical */}
            <div className="mx-auto max-w-[520px] lg:hidden" aria-hidden="true">
              <Node dark={false} title="Pedido" sub="seu texto" state={p.pedido}>{ico('chat')}</Node>
              <span className="flow-v" />
              <Node title="Maestro" sub="Claude" state={p.maestro}>{logo('claude')}</Node>
              <span className="flow-v" />
              <div className="grid grid-cols-2 gap-2">{AGENTS.map(([ai, role], i) => <Node key={ai} title={role} sub={{ claude: 'Claude', codex: 'Codex', cursor: 'Cursor', copilot: 'Copilot' }[ai]} state={p.agents[i]}>{logo(ai)}</Node>)}</div>
              <span className="flow-v" />
              <Node title="Revisão" sub="outra IA: Gemini" state={p.review}>{logo('gemini')}</Node>
              <span className="flow-v" />
              <Node dark={false} title="Branch pronta" sub="para integrar" state={p.branch}>{ico('branch')}</Node>
            </div>
          </div>
          <p className="mt-3 text-[13.5px] text-ink-3">Diagrama ilustrativo: as IAs de cada papel são exemplos; você escolhe as rotas.</p>
        </Reveal>
      </div>
    </section>
  );
}
