import React from 'react';
import Boneco from '../cast/Boneco.jsx';
import { Reveal } from '../components/ui/motion.jsx';

const Card = ({ title, children, text, i, className = '' }) => (
  <Reveal as="li" delay={i * 0.06} className={`card flex flex-col p-6 sm:p-8 ${className}`}>
    <div className="flex-1">{children}</div>
    <h3 className="mt-8 text-[clamp(1.6rem,3vw,2.3rem)] leading-[1] tracking-[-.045em]">{title}</h3>
    <p className="mt-3 max-w-[44ch] min-h-[5.2em] text-[16px] text-ink-2">{text}</p>
  </Reveal>
);
const Tag = ({ children }) => <span className="rounded-md border border-line bg-bg px-2 py-0.5 font-mono text-[12px] text-ink-2">{children}</span>;

/** Quatro cartões, cada um com mini bonecos mexendo. As demonstrações são exemplos ilustrativos (os mesmos da janela de terminais). */
export default function Bento() {
  return (
    <section id="recursos" aria-labelledby="bento-t" className="section pt-12 md:pt-20">
      <div className="wrap">
        <Reveal><h2 id="bento-t" className="giant max-w-[13ch]">Cada agente na sua caixinha.</h2></Reveal>
        <ul className="mt-12 grid gap-4 md:grid-cols-2">
          <Card i={0} title="Cópias isoladas do código" text="Cada construtor trabalha numa cópia do projeto (worktree do git) e faz commits na própria branch. Nada chega à sua branch até você integrar.">
            <div className="grid gap-2.5" aria-hidden="true">
              {[['claude', 'forge/cupom-a1'], ['codex', 'forge/cupom-a2'], ['cursor', 'forge/cupom-a3']].map(([ai, br], k) => (
                <div key={ai} className="flex items-center gap-3 rounded-xl border border-dashed border-line-2 bg-bg px-3 py-2"><Boneco id={ai} size={42} state="work" delay={k * 0.2} /><Tag>{br}</Tag></div>
              ))}
            </div>
          </Card>
          <Card i={1} title="Quem faz cada tarefa" text="O harness decide a IA, o modelo e o esforço de cada tipo de tarefa. Você pode ajustar as rotas no plano Pro.">
            <div className="overflow-hidden rounded-xl border border-line bg-bg text-[14px]" aria-hidden="true">
              <div className="grid grid-cols-[1.1fr_1.4fr_1fr] gap-2 border-b border-line px-3 py-2 text-[12px] font-[560] uppercase tracking-[.1em] text-ink-3"><span>Tarefa</span><span>IA</span><span>Modelo</span></div>
              {[['Construir', 'claude', 'Claude', 'Sonnet'], ['Revisar', 'gemini', 'Gemini', 'Pro'], ['Explorar', 'claude', 'Claude', 'Haiku']].map(([t, ai, n, m], k) => (
                <div key={t} className="grid grid-cols-[1.1fr_1.4fr_1fr] items-center gap-2 border-b border-line px-3 py-1.5 last:border-0"><span className="font-[560]">{t}</span><span className="flex items-center gap-2"><Boneco id={ai} size={32} state="idle" delay={k * 0.3} />{n}</span><span className="font-mono text-ink-2">{m}</span></div>
              ))}
              <p className="px-3 pb-2 pt-1 text-[12px] text-ink-3">Exemplo ilustrativo</p>
            </div>
          </Card>
          <Card i={2} title="Aprova e revisa antes de integrar" text="Cada tarefa do Maestro espera o seu sinal. Outro agente, até de outra IA, revisa o que foi feito antes de entrar no código.">
            <div className="grid gap-3" aria-hidden="true">
              <div className="flex items-center gap-3 rounded-xl border border-line bg-bg px-3 py-2"><Boneco id="claude" size={46} state="wait" /><span className="flex-1 text-[14.5px]">Posso rodar <code className="font-mono text-[13px]">npm test</code>?</span><span className="rounded-lg bg-ink px-3 py-1.5 text-[13px] font-[580] text-bg">Permitir</span></div>
              <div className="flex items-center gap-3 rounded-xl border border-line bg-bg px-3 py-2"><Boneco id="gemini" size={46} state="done" /><span className="flex-1 text-[14.5px]">Revisão: 0 bloqueadores, 1 sugestão.</span><span className="text-st-ok" style={{ filter: 'brightness(.7)' }}>✓</span></div>
            </div>
          </Card>
          <Card i={3} title="Consumo e limites à vista" text="O FORGE mostra quanto cada agente usou e os limites de cada assinatura: janela de 5 h e semana.">
            <div className="grid gap-4 rounded-xl border border-line bg-bg p-4" aria-hidden="true">
              {[['claude', 'janela de 5 h', '0s'], ['codex', 'semana', '-1.2s']].map(([ai, l, d]) => (
                <div key={ai} className="flex items-center gap-3"><Boneco id={ai} size={42} state="idle" /><div className="flex-1"><p className="mb-1.5 text-[13px] text-ink-2">{l}</p><div className="h-2.5 overflow-hidden rounded-full bg-line"><div className="meter-fill h-full w-full rounded-full bg-ink" style={{ animationDelay: d }} /></div></div></div>
              ))}
              <p className="text-[12px] text-ink-3">Exemplo ilustrativo</p>
            </div>
          </Card>
        </ul>
      </div>
    </section>
  );
}
