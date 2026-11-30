import React from 'react';
import { AiLogo } from '../components/ui/Icon.jsx';
import { Reveal, SectionHeading } from '../components/ui/motion.jsx';
import { EFFORTS, MODELS, TASKS } from './router/routes.js';
import FlowDemo from './flows/FlowDemo.jsx';

/** Algumas linhas da tabela de rotas de fábrica (routes.js), para mostrar a ideia sem a tabela inteira. */
const SAMPLE = ['fix-bug', 'find-cause', 'write-tests', 'security', 'make-page', 'review-text'].map((id) => TASKS.find((t) => t.id === id));
const MODEL = Object.fromEntries(MODELS.map((m) => [m.id, m]));
const FACTS = [['16', 'tipos de tarefa com rota pronta'], ['12', 'etapas por fluxo, com dependências'], ['4', 'etapas em paralelo, no máximo']];

function Effort({ level }) {
  return (
    <span aria-hidden="true" className="flex gap-0.5">
      {[1, 2, 3, 4, 5].map((i) => <i key={i} className={`h-2 w-1 rounded-sm ${i <= level ? 'bg-fg-3' : 'bg-white/10'}`} />)}
    </span>
  );
}

/**
 * Rotas e fluxos numa seção só (antes eram "Quem faz cada tarefa" e "Fluxos"): uma amostra da tabela de rotas que o Maestro
 * consulta e, embaixo, um fluxo em etapas rodando (FlowDemo), com o ferreiro na entrega.
 */
export default function Routing() {
  return (
    <section id="fluxos" aria-labelledby="fluxos-title" className="section">
      <div className="wrap">
        <div className="grid items-end gap-10 lg:grid-cols-[1fr_1.1fr] lg:gap-16">
          <SectionHeading kicker="Rotas e fluxos" id="fluxos-title"
            title={<>Cada tarefa com <span className="text-molten">a IA certa.</span></>}
            sub="Antes de delegar, o Maestro consulta a tabela de rotas: cada tipo de tarefa já tem IA, modelo e esforço. Para trabalhos maiores, monte um fluxo em etapas e rode quando quiser." />

          <Reveal delay={0.08}>
            <div className="overflow-hidden rounded-2xl border border-white/[.08] bg-ink-850/70">
              <ul aria-label="Exemplos da tabela de rotas de fábrica">
                {SAMPLE.map((t) => {
                  const m = MODEL[t.to];
                  const [effLabel, effLevel] = EFFORTS[t.effort];
                  return (
                    <li key={t.id} className="flex items-center gap-3 border-b border-white/[.05] px-4 py-2.5 text-[14px] last:border-b-0">
                      <span className="min-w-0 flex-1 truncate text-fg-2">{t.label}</span>
                      <span className="inline-flex w-[150px] shrink-0 items-center gap-1.5 text-[13px] text-fg">
                        <AiLogo id={m.ai} className="size-3.5" />{m.ai === 'codex' ? 'Codex' : m.name}
                      </span>
                      <span className="hidden w-[92px] shrink-0 items-center gap-2 font-mono text-[11px] text-fg-4 sm:flex">
                        <Effort level={effLevel} />{effLabel}
                      </span>
                    </li>
                  );
                })}
              </ul>
              <p className="border-t border-white/[.06] bg-white/[.02] px-4 py-2.5 font-mono text-[11.5px] text-fg-4">padrão de fábrica · você muda qualquer linha</p>
            </div>
          </Reveal>
        </div>

        <Reveal delay={0.1} className="mt-12 md:mt-16">
          <FlowDemo />
        </Reveal>

        <dl className="mt-8 grid gap-6 sm:grid-cols-3">
          {FACTS.map(([n, label]) => (
            <div key={label} className="border-l border-white/[.08] pl-4">
              <dt className="sr-only">{label}</dt>
              <dd className="text-[32px] font-[640] leading-none tracking-[-.04em] text-fg">{n}</dd>
              <dd className="mt-1.5 text-[13.5px] text-fg-3">{label}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}
