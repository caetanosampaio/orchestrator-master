import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { AiLogo } from '../../components/ui/Icon.jsx';
import { Btn, Dot, Frame, STATES } from '../demos/ui.jsx';

/** Tarefa do Maestro esperando o seu sinal: Aprovar e Recusar funcionam (na demonstração); "Ver de novo" volta ao pendente. */
export default function PendingTask() {
  const [d, setD] = useState(null); // null | 'ok' | 'no'
  const actionsRef = useRef(null);
  const moved = useRef(false);
  // o botão clicado some: o foco vai para o primeiro botão que aparece no lugar ("Ver de novo" ou "Aprovar")
  useEffect(() => {
    if (moved.current) actionsRef.current?.querySelector('button')?.focus();
  }, [d]);
  const decide = (v) => { moved.current = true; setD(v); };
  const state = d === 'ok' ? 'ok' : d === 'no' ? 'err' : 'wait', m = STATES[state];
  const label = d === 'ok' ? 'aprovada por você: enviada ao construtor' : d === 'no' ? 'recusada: o construtor não recebe nada' : 'pendente: aguardando a sua aprovação';
  return (
    <Frame label="Aprovação de tarefa de demonstração" title="FORGE · tarefas" right="loja-api">
      <div className="space-y-1.5 p-4 font-mono text-[12px] leading-relaxed">
        <p className="flex items-center gap-1.5 text-fg-4"><AiLogo id="claude" className="size-3.5" />maestro → construtor<AiLogo id="codex" className="size-3.5 text-fg-2" /></p>
        <p className="text-[13px] font-semibold text-fg">Tarefa task_b2 · Implementar o cupom no checkout</p>
        <p className="text-fg-3">cópia isolada: forge/construtor-a1</p>
        <p role="status" className={`!mt-3 flex items-start gap-2 rounded-lg border px-2.5 py-1.5 transition-colors duration-300 ${m.border} ${m.text}`}>
          <Dot state={state} className="mt-[6px]" />{label}
        </p>
        <AnimatePresence>
          {d === 'ok' && (
            <motion.p initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="text-st-ok">✓ token desta sessão conferido</motion.p>
          )}
        </AnimatePresence>
      </div>
      <div ref={actionsRef} className="flex flex-wrap items-center gap-2 border-t border-white/10 px-4 py-3">
        {d ? (
          <Btn variant="ghost" onClick={() => decide(null)}>Ver de novo</Btn>
        ) : (
          <>
            <Btn onClick={() => decide('ok')}>Aprovar</Btn>
            <Btn variant="ghost" onClick={() => decide('no')}>Recusar</Btn>
          </>
        )}
        <span className="ml-auto text-[12px] text-fg-4">exemplo interativo</span>
      </div>
    </Frame>
  );
}
