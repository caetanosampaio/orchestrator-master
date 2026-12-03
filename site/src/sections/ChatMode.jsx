import React, { useEffect, useRef, useState } from 'react';
import { AiLogo, Icon } from '../components/ui/Icon.jsx';
import { Chapter, Reveal, SectionHeading, motion, useAnimPaused, useInView, useReducedMotion } from '../components/ui/motion.jsx';

/**
 * O modo chat em uso (client/src/components/chat; docs/chat-spec.md): outra visão da mesma sessão do terminal.
 * O roteiro anda por passos; no pedido de permissão ele espera um clique (ou segue sozinho). Pausado ou com movimento reduzido, mostra o fim.
 */
const ASK = 'Coloque um cupom de desconto no carrinho';
const ASKED = 5, END = 8; // passo em que o pedido de permissão aparece / último passo
const WAIT = [700, 900, 900, 900, 900, 4200, 900, 1100];
const POINTS = [['Para quem não usa terminal', 'Escreva como numa conversa e veja, em palavras simples, o que o agente está fazendo.'], ['Você continua no comando', 'Quando ele precisa rodar um comando, pergunta antes e mostra exatamente qual é.'], ['A mesma sessão', 'Troque entre chat e terminal quando quiser, sem recomeçar.']];

const rise = { initial: { opacity: 0, y: 8 }, animate: { opacity: 1, y: 0 }, transition: { duration: 0.35 } };
const Tool = ({ label, target, children }) => (
  <motion.p {...rise} className="flex items-center gap-2 text-[13px] text-fg-3"><Icon name="check" className="size-3.5 text-st-ok" />{label} <span className="truncate font-mono text-[12.5px] text-fg-2">{target}</span>{children}</motion.p>
);

function Conversation() {
  const ref = useRef(null), log = useRef(null), inView = useInView(ref, { amount: 0.35 }), reduced = useReducedMotion(), paused = useAnimPaused();
  const still = reduced || paused;
  const [n, setN] = useState(0), [typed, setTyped] = useState(0), [denied, setDenied] = useState(false);
  useEffect(() => { if (still) { setN(END); setTyped(ASK.length); } }, [still]);
  useEffect(() => {
    if (still || !inView || n >= END) return undefined;
    if (n === 0 && typed < ASK.length) { const t = setTimeout(() => setTyped((x) => x + 1), 45); return () => clearTimeout(t); }
    const t = setTimeout(() => setN((x) => x + 1), WAIT[n]);
    return () => clearTimeout(t);
  }, [still, inView, n, typed]);
  useEffect(() => { const el = log.current; if (el) el.scrollTop = el.scrollHeight; }, [n]);
  const answer = (ok) => { setDenied(!ok); setN(ASKED + 1); log.current?.focus({ preventScroll: true }); };
  const replay = () => { setDenied(false); setTyped(0); setN(0); };
  const working = n > 0 && n < END && n !== ASKED;

  return (
    <div ref={ref} role="group" aria-label="Demonstração do modo chat" className="mx-auto flex h-[620px] max-w-[760px] flex-col overflow-hidden rounded-2xl border border-white/10 bg-ink-900 sm:h-[580px]">
      <div className="flex items-center gap-3 border-b border-white/[.07] px-4 py-2.5 text-[13px] text-fg-3">
        <span aria-hidden="true" className="flex gap-1.5">{[0, 1, 2].map((i) => <i key={i} className="size-2.5 rounded-full bg-white/[.13]" />)}</span>
        <span className="truncate font-medium text-fg-2">{n ? 'Cupom no carrinho' : 'loja-api'}</span>
        <span className="ml-auto flex rounded-lg border border-white/10 p-0.5 text-[12px]" aria-hidden="true"><span className="rounded-md bg-white/10 px-2.5 py-0.5 text-fg">Chat</span><span className="px-2.5 py-0.5">Terminal</span></span>
      </div>

      <div ref={log} tabIndex={-1} className="flex min-h-0 flex-1 flex-col gap-3.5 overflow-y-auto px-4 py-5 outline-none sm:px-8">
        {n === 0 && <p className="m-auto text-center text-[26px] font-semibold tracking-[-.02em] text-fg">O que você quer fazer?</p>}
        {n >= 1 && <motion.p {...rise} className="max-w-[85%] shrink-0 self-end rounded-2xl bg-white/[.08] px-4 py-2.5 text-[15px] text-fg">{ASK}</motion.p>}
        {n >= 2 && <motion.p {...rise} className="text-[15px] leading-relaxed text-fg">Vou olhar como o carrinho calcula o total e criar o cupom ali.</motion.p>}
        {n >= 3 && <Tool label="Leu" target="src/carrinho/total.ts" />}
        {n >= 4 && <Tool label="Criou" target="src/carrinho/cupom.ts"><span className="font-mono text-[12px] text-st-ok">+48</span></Tool>}
        {n === ASKED && (
          <motion.div {...rise} className="shrink-0 rounded-xl border border-st-wait/45 bg-ink-950 p-3.5">
            <p className="text-[13px] font-medium text-st-wait">Rodar um comando</p>
            <code className="mt-2 block rounded-lg bg-white/[.05] px-3 py-2 text-[13px] text-fg">npm test -- carrinho</code>
            <div className="mt-3 flex flex-wrap gap-2">
              <button type="button" onClick={() => answer(true)} className="min-h-9 rounded-lg bg-paper px-4 text-[13px] font-medium text-ink-950 hover:bg-white/85">Permitir</button>
              <button type="button" onClick={() => answer(false)} className="min-h-9 rounded-lg border border-white/10 px-4 text-[13px] text-fg hover:bg-white/[.05]">Negar</button>
            </div>
          </motion.div>
        )}
        {n > ASKED && (denied ? <motion.p {...rise} className="text-[13px] text-fg-3">Você negou: o comando não rodou.</motion.p> : <Tool label="Rodou" target="npm test -- carrinho"><span className="font-mono text-[12px] text-st-ok">9 passando</span></Tool>)}
        {n >= 7 && <motion.p {...rise} className="text-[15px] leading-relaxed text-fg">{denied ? 'Pronto, o cupom foi criado, mas ainda não foi testado. Quando quiser, eu rodo os testes.' : 'Pronto. O carrinho agora aceita cupom de desconto, e os 9 testes passaram.'}</motion.p>}
        {n >= END && <motion.p {...rise} className="text-[12px] text-fg-4">Trabalhou 1m 3s · ↓ 4.3k tokens</motion.p>}
      </div>

      <div className="px-3 pb-3 sm:px-6 sm:pb-5">
        <p role="status" className="mb-2 min-h-5 text-[12.5px] text-fg-3">{working ? 'O agente está trabalhando…' : n === ASKED ? 'O agente fez um pedido e espera a sua resposta.' : ''}</p>
        <div aria-hidden="true" className="rounded-2xl border border-white/[.12] bg-ink-950 p-3">
          <p className="min-h-6 truncate text-[15px]">{n === 0 && typed ? <span className="text-fg">{ASK.slice(0, typed)}</span> : <span className="text-fg-4">{n ? 'Escreva para o agente' : 'Peça qualquer coisa: criar, corrigir, explicar…'}</span>}</p>
          <div className="mt-2.5 flex items-center gap-4 text-[12.5px] text-fg-3">
            <span className="flex items-center gap-1.5"><AiLogo id="claude" className="size-3.5" />Claude Opus · alto</span>
            <span className="flex items-center gap-1.5"><Icon name="shield" className="size-3.5" />Perguntar sempre</span>
            <span className="ml-auto grid size-8 place-items-center rounded-full bg-paper text-[15px] font-semibold text-ink-950">↑</span>
          </div>
        </div>
        <div className="mt-2 flex min-h-8 justify-end">{!still && n >= END && <button type="button" onClick={replay} className="min-h-8 rounded-md px-2 text-[12.5px] text-fg-3 hover:text-fg">Ver de novo</button>}</div>
      </div>
    </div>
  );
}

export default function ChatMode() {
  return (
    <Chapter id="chat" labelledBy="chat-title">
      <div className="wrap">
        <SectionHeading center id="chat-title" kicker="Modo chat" title="Prefere conversar? É só pedir." sub="O mesmo agente e as mesmas permissões do terminal, numa conversa simples." />
        <Reveal className="mt-14"><Conversation /></Reveal>
        <ul className="mx-auto mt-10 grid max-w-[980px] gap-8 md:grid-cols-3">
          {POINTS.map(([title, text]) => <li key={title} className="border-t border-white/[.12] pt-5"><h3 className="text-[17px]">{title}</h3><p className="mt-2 text-[15px] leading-relaxed text-fg-3">{text}</p></li>)}
        </ul>
        <p className="mt-8 text-center text-[13px] text-fg-4">Demonstração simulada. Hoje o modo chat completo é do Claude Code; as outras IAs abrem no terminal.</p>
      </div>
    </Chapter>
  );
}
