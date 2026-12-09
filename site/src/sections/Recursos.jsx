import React from 'react';
import AiLogo from '../components/ui/AiLogo.jsx';
import { Icon } from '../components/ui/Icon.jsx';
import { Reveal } from '../components/ui/motion.jsx';

const W = ({ children, label, className = '' }) => <div className={`win h-[176px] overflow-hidden p-3.5 text-[12.5px] ${className}`} role="img" aria-label={label}><div aria-hidden="true" className="h-full">{children}</div></div>;
const L = ({ id, size = 18 }) => <AiLogo id={id} size={size} className="text-[#f0eee8]" />;
const note = 'Exemplo ilustrativo';

/* ---------- mini-visuais ---------- */
const VTerminais = () => (
  <W label={`${note}: oito terminais, cada um com uma IA e o seu estado.`}>
    <div className="grid h-full grid-cols-4 gap-2">
      {['claude', 'codex', 'gemini', 'cursor', 'copilot', 'grok', 'kimi', 'opencode'].map((ai, i) => (
        <div key={ai} className="relative grid place-items-center rounded-lg border border-win-line bg-win-2"><L id={ai} size={22} /><span className="cyc absolute right-1.5 top-1.5 size-2 rounded-full" style={{ '--d': `${i * -0.6}s` }} /></div>
      ))}
    </div>
  </W>
);
const VMaestro = () => (
  <W label={`${note}: o Maestro envia tarefas aos construtores.`}>
    <p className="flex items-center gap-2 text-[#eceae4]"><L id="claude" />Maestro</p>
    {['send_task → construtor-a1', 'send_task → construtor-a2', 'send_task → batedor'].map((t, i) => <p key={t} className="seq mt-2 font-mono text-[#9fb6ff]" style={{ '--d': `${0.3 + i * 0.7}s` }}>{t}</p>)}
    <p className="seq mt-3 inline-block rounded-md bg-[#f0eee8] px-2.5 py-1 font-semibold text-ink" style={{ '--d': '2.6s' }}>Aprovar envio</p>
  </W>
);
const VHarness = () => (
  <W label={`${note}: tipos de tarefa, cada um com a sua IA e o seu modelo.`}>
    <div className="grid grid-cols-[1fr_1.3fr_1fr] gap-2 border-b border-win-line pb-1.5 text-[11px] uppercase tracking-[.1em] text-[#80848d]"><span>Tarefa</span><span>IA</span><span>Modelo</span></div>
    {[['Construir', 'claude', 'Claude', 'Sonnet'], ['Revisar', 'gemini', 'Gemini', 'Pro'], ['Explorar', 'claude', 'Claude', 'Haiku'], ['Testar', 'codex', 'Codex', 'GPT-5']].map(([t, ai, n, m]) => (
      <div key={t} className="grid grid-cols-[1fr_1.3fr_1fr] items-center gap-2 border-b border-win-line py-1.5 text-[#e8e6e1] last:border-0"><span>{t}</span><span className="flex items-center gap-2"><L id={ai} size={16} />{n}</span><span className="font-mono text-[#9a9ea8]">{m}</span></div>
    ))}
  </W>
);
const VWorktrees = () => (
  <W label={`${note}: cada agente na sua branch.`}>
    {[['claude', 'forge/cupom-a1'], ['codex', 'forge/cupom-a2'], ['cursor', 'forge/cupom-a3']].map(([ai, b], i) => (
      <p key={b} className="seq mb-2 flex items-center gap-2.5 rounded-lg border border-dashed border-[#3a3b40] px-2.5 py-2 text-[#e8e6e1]" style={{ '--d': `${i * 0.5}s` }}><L id={ai} /><Icon name="branch" className="size-3.5 text-[#9a9ea8]" /><span className="font-mono">{b}</span></p>
    ))}
  </W>
);
const VRevisao = () => (
  <W label={`${note}: uma IA escreve e outra revisa.`}>
    <p className="flex items-center gap-2 text-[#e8e6e1]"><L id="codex" />Codex escreveu o cupom</p>
    <p className="my-2 pl-2 text-[#9a9ea8]">↓ revisão por outra IA</p>
    <p className="flex items-center gap-2 text-[#e8e6e1]"><L id="gemini" />Gemini revisou</p>
    <p className="seq mt-2 text-[#79d6a0]" style={{ '--d': '1.2s' }}>✓ 0 bloqueadores · 1 sugestão</p>
  </W>
);
const VMissoes = () => (
  <W label={`${note}: etapas encadeadas, duas delas em paralelo.`}>
    <svg viewBox="0 0 260 120" className="h-full w-full" fill="none">
      {[['M70 60 L110 28', 0], ['M70 60 L110 92', 0], ['M150 28 L190 60', 0], ['M150 92 L190 60', 0]].map(([d]) => <path key={d} d={d} stroke="#3a3b40" strokeWidth="2" />)}
      {[[44, 60, 'Mapear', 0], [130, 28, 'Criar', 1.2], [130, 92, 'Testar', 1.2], [216, 60, 'Revisar', 2.4]].map(([x, y, t, d]) => (
        <g key={t} className="chain" style={{ '--d': `${d}s` }}><rect x={x - 28} y={y - 14} width="56" height="28" rx="8" fill="#17181b" stroke="#79d6a0" strokeWidth="1.5" /><text x={x} y={y + 4.5} textAnchor="middle" fill="#e8e6e1" fontSize="11.5" fontFamily="Geist Mono, monospace">{t}</text></g>
      ))}
    </svg>
  </W>
);
const VChat = () => (
  <W label={`${note}: a mesma sessão em modo chat ou em terminal.`}>
    <div className="flex w-fit rounded-lg border border-win-line p-0.5 text-[12px]"><span className="alt-on rounded-md px-3 py-1">Chat</span><span className="alt-off rounded-md px-3 py-1">Terminal</span></div>
    <p className="mt-3 w-fit max-w-full rounded-xl bg-white/[.08] px-3 py-1.5 text-[13px] text-[#f0eee8]">Coloque um cupom no carrinho</p>
    <p className="mt-2 flex items-center gap-1.5 text-[#79d6a0]"><Icon name="check" className="size-3.5" />Criou src/carrinho/cupom.ts</p>
  </W>
);
const VLimites = () => (
  <W label={`${note}: a janela de 5 horas e a semana de cada assinatura.`}>
    {[['claude', 'janela de 5 h', '0s'], ['codex', 'semana', '-1.4s']].map(([ai, l, d]) => (
      <div key={ai} className="mb-3 flex items-center gap-3"><L id={ai} size={22} /><div className="flex-1"><p className="mb-1.5 text-[#c4c7ce]">{l}</p><div className="h-2 overflow-hidden rounded-full bg-[#26272b]"><div className="meter-fill h-full w-full rounded-full bg-[#79d6a0]" style={{ animationDelay: d }} /></div></div></div>
    ))}
    <p className="text-[#80848d]">consumo por agente · várias contas</p>
  </W>
);
const VTimes = () => (
  <W label={`${note}: vagas de um time, cada uma com uma IA, e skills por papel.`}>
    {[['Construtor', 'claude'], ['Revisor', 'gemini'], ['Batedor', 'codex']].map(([r, ai]) => <p key={r} className="mb-2 flex items-center gap-2.5 rounded-lg border border-win-line bg-win-2 px-2.5 py-1.5 text-[#e8e6e1]"><L id={ai} />{r}<span className="ml-auto rounded bg-white/10 px-1.5 text-[11px] text-[#c4c7ce]">skills</span></p>)}
  </W>
);
const VRetomar = () => (
  <W label={`${note}: sessões anteriores, com o botão de retomar.`}>
    {[['Cupom no carrinho', true], ['Revisão do checkout', false]].map(([n, on]) => <p key={n} className={`mb-2 flex items-center gap-2 rounded-lg border px-2.5 py-2 text-[#e8e6e1] ${on ? 'border-[#79d6a0]/60' : 'border-win-line'}`}><Icon name="history" className="size-4 text-[#9a9ea8]" />{n}{on && <span className="pulse-btn ml-auto rounded-md bg-[#f0eee8] px-2.5 py-0.5 text-[12px] font-semibold text-ink">Retomar</span>}</p>)}
  </W>
);

/** Recursos verdadeiros (de data.js, do FAQ e das seções antigas). `plano`: Grátis | Pro | null. */
const ITEMS = [
  ['Terminais em paralelo', 'Cada agente num terminal de verdade, lado a lado. 4 por workspace no Grátis, até 50 no Pro.', 'Grátis · Pro', VTerminais],
  ['Maestro que divide o trabalho', 'Lê o pedido, divide e envia as tarefas aos agentes, com a sua aprovação (a menos que você ligue o modo autônomo, no Pro).', 'Grátis', VMaestro],
  ['Quem faz cada tarefa', 'O harness roteia 16 tipos de tarefa por IA, modelo e esforço. No Pro, você edita as rotas.', 'Pro', VHarness],
  ['Cópias isoladas do código', 'Cada construtor trabalha numa cópia (worktree do git) e faz commits na própria branch.', 'Grátis', VWorktrees],
  ['Revisão por outra IA', 'Outro agente, até de outra IA, revisa antes de a entrega entrar no código.', 'Grátis', VRevisao],
  ['Missões em etapas', 'Trabalhos maiores em etapas: até 12, 4 em paralelo, com verificação e agenda.', 'Pro', VMissoes],
  ['Chat ou terminal, na mesma sessão', 'Converse ou use o terminal, com as mesmas permissões. O chat completo é do Claude Code hoje.', null, VChat],
  ['Contas e limites à vista', 'Janela de 5 h e semana de cada assinatura. Consumo por agente e várias contas no Pro.', 'Grátis · Pro', VLimites],
  ['Skills, agentes e times', 'No Pro: 17 skills prontas, até 20 agentes com instrução própria e times montados vaga por vaga.', 'Pro', VTimes],
  ['Volta de onde parou', 'Reabra o app e retome a sessão da equipe. No Pro, também dá para bifurcar.', 'Grátis · Pro', VRetomar],
];

export default function Recursos() {
  return (
    <section id="recursos" aria-labelledby="rec-t" className="section">
      <div className="wrap">
        <Reveal><h2 id="rec-t" className="giant max-w-[14ch]">Tudo para a equipe trabalhar.</h2></Reveal>
        <Reveal delay={0.05}><p className="lede mt-6 max-w-[46ch]">Você pede, acompanha e decide. O FORGE cuida do resto.</p></Reveal>
        <ul className="mt-12 grid gap-4 md:grid-cols-2">
          {ITEMS.map(([title, text, plano, Visual], i) => (
            <Reveal as="li" key={title} delay={(i % 2) * 0.06} className="card flex flex-col p-4 sm:p-5">
              <Visual />
              <div className="flex items-start justify-between gap-3 px-1 pt-5">
                <h3 className="text-[26px] leading-[1.05]">{title}</h3>
                {plano && <span className="mt-1 shrink-0 rounded-full border border-line-2 px-2.5 py-0.5 text-[12px] font-[600] text-ink-2">{plano}</span>}
              </div>
              <p className="mt-2 px-1 pb-2 text-[16px] text-ink-2">{text}</p>
            </Reveal>
          ))}
        </ul>
        <p className="mt-5 text-[13.5px] text-ink-3">Os visuais são exemplos ilustrativos. Os recursos do Pro estão detalhados em Preços.</p>
      </div>
    </section>
  );
}
