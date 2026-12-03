import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { AiLogo, Icon } from '../../components/ui/Icon.jsx';
import Button from '../../components/ui/Button.jsx';
import { CountUp, useAnimPaused } from '../../components/ui/motion.jsx';
import Smith from '../../components/smith/Smith.jsx';
import { StateChip, TermCard, Spinner } from '../hero/shared.jsx';

/**
 * Mini demonstrações de cada passo de "Como funciona". Cada uma é montada de novo quando o passo aparece, então as animações
 * recomeçam do zero. Com movimento reduzido ou animações pausadas, mostram direto o estado final.
 */
const EASE = [0.2, 0.8, 0.2, 1];
const rise = (i, base = 0) => ({ initial: { opacity: 0, y: 8 }, animate: { opacity: 1, y: 0 }, transition: { duration: 0.45, delay: base + i * 0.3, ease: EASE } });

/** true = nada de se mexer sozinho: movimento reduzido ou pausa global. */
function useStill() {
  const reduced = useReducedMotion(), paused = useAnimPaused();
  return !!reduced || paused;
}

/** Texto digitado; devolve [parte visível, terminou]. */
function useTyped(text, { start = 250, speed = 30 } = {}) {
  const still = useStill();
  const [n, setN] = useState(still ? text.length : 0);
  useEffect(() => {
    if (still) { setN(text.length); return undefined; }
    let i = 0, t;
    const tick = () => { i += 1; setN(i); if (i < text.length) t = setTimeout(tick, speed); };
    t = setTimeout(tick, start);
    return () => clearTimeout(t);
  }, [text, still, start, speed]);
  return [text.slice(0, n), n >= text.length];
}

/** Liga depois de `ms` (ou já ligado com movimento reduzido). */
function useAfter(ms) {
  const still = useStill();
  const [on, setOn] = useState(!!still);
  useEffect(() => {
    if (still) { setOn(true); return undefined; }
    const t = setTimeout(() => setOn(true), ms);
    return () => clearTimeout(t);
  }, [ms, still]);
  return on;
}

// ------------------------------------------------------------------ 1. Pedido
const PLAN = [
  ['task_a1', 'Batedor', 'map-risks', 'claude', 'Sonnet'],
  ['task_b2', 'Construtor', 'new-feature', 'claude', 'Sonnet'],
  ['task_c3', 'Construtor', 'write-tests', 'codex', 'modelo da conta'],
  ['task_d4', 'Revisor', 'review-code', 'claude', 'Sonnet'],
];
const MCP = ['list_panes', 'list_routes', 'send_task', 'list_tasks', 'report_done'];

export function PedidoDemo() {
  const [typed, done] = useTyped('Adicionar cupom de desconto no checkout, com testes');
  // ferramentas MCP que já foram chamadas, conforme as linhas aparecem
  const used = done ? ['list_panes', 'list_routes', 'send_task'] : [];
  return (
    <div className="flex flex-col gap-3">
      <TermCard title={<><AiLogo id="claude" className="size-3.5" />maestro · Opus · esforço Alto</>} right="loja-api">
        <div className="min-h-[288px] space-y-1.5 p-4 font-mono text-[12px] leading-relaxed">
          <p className="text-fg"><span className="text-ember-300">&gt;</span> {typed}{!done && <span aria-hidden="true" className="ml-px inline-block h-[1.05em] w-[.55em] translate-y-[2px] animate-blink bg-ember-300/90" />}</p>
          {done && (
            <>
              <motion.p {...rise(0)} className="flex gap-3"><b className="w-24 shrink-0 font-[600] text-fg">list_panes</b><span className="text-fg-3">Construtor ×2 · Batedor · Revisor</span></motion.p>
              <motion.p {...rise(1)} className="flex gap-3"><b className="w-24 shrink-0 font-[600] text-fg">list_routes</b><span className="text-fg-3">16 tipos de tarefa</span></motion.p>
              <motion.p {...rise(2)} className="pt-1 text-fg-2">Plano em 4 tarefas, arquivos separados:</motion.p>
              {PLAN.map(([id, who, tt, ai, model], i) => (
                <motion.p key={id} {...rise(3 + i * 0.6)} className="grid grid-cols-[4.5rem_5.5rem_1fr] items-center gap-2 text-[11.5px] sm:grid-cols-[4.5rem_6rem_6.5rem_1fr]">
                  <span className="text-ember-300">{id}</span><span className="text-fg-2">{who}</span>
                  <span className="hidden text-fg-4 sm:inline">{tt}</span>
                  <span className="flex items-center gap-1.5 truncate text-fg-3"><AiLogo id={ai} className="size-3" />{model}</span>
                </motion.p>
              ))}
              <motion.p {...rise(6)} className="flex gap-3 pt-1"><b className="w-24 shrink-0 font-[600] text-st-wait">send_task ×4</b><span className="text-st-wait">pendentes até você aprovar</span></motion.p>
            </>
          )}
        </div>
      </TermCard>
      <div className="flex flex-wrap items-center gap-1.5" aria-label="Ferramentas do servidor MCP local do FORGE">
        <span className="mr-1 font-mono text-[11px] text-fg-4">MCP local</span>
        {MCP.map((t) => {
          const on = used.includes(t);
          return (
            <span key={t} className={`rounded-md border px-2 py-0.5 font-mono text-[11px] transition-colors duration-500 ${on ? 'border-ember-400/50 bg-ember-500/10 text-ember-200' : 'border-white/[.08] text-fg-3'}`}>{t}</span>
          );
        })}
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ 2. Plano e aprovação
const TASKS = [
  ['task_a1 · map-risks', 'Mapear regras de preço e casos de borda', 'claude', 'Batedor · Sonnet · somente leitura'],
  ['task_b2 · new-feature', 'Implementar o cupom no checkout', 'claude', 'Construtor · Sonnet · forge/construtor-a1'],
  ['task_c3 · write-tests', 'Escrever os testes do cupom', 'codex', 'Construtor · Codex · forge/construtor-a2'],
];

export function AprovacaoDemo() {
  const still = useStill();
  const [ok, setOk] = useState([false, false, false]);
  const [touched, setTouched] = useState(false);
  const all = ok.every(Boolean);
  const approve = (k) => setOk((v) => v.map((x, i) => x || i === k));
  // Sem clique, a demonstração aprova sozinha, uma a uma (o produto real nunca faz isso).
  useEffect(() => {
    if (still || touched) return undefined;
    const ts = TASKS.map((_, k) => setTimeout(() => approve(k), 3400 + k * 650));
    return () => ts.forEach(clearTimeout);
  }, [still, touched]);
  const click = (k) => { setTouched(true); if (k === 'all') setOk([true, true, true]); else approve(k); };
  const left = ok.filter((x) => !x).length;
  return (
    <div className="flex flex-col gap-2.5">
      {TASKS.map(([id, title, ai, who], k) => (
        <motion.div key={id} {...rise(k, 0.05)}
          className={`flex flex-col gap-2 rounded-xl border p-3.5 transition-colors duration-500 sm:flex-row sm:items-center ${ok[k] ? 'border-st-ok/30 bg-st-ok/[.04]' : 'border-white/[.08] bg-ink-950/60'}`}>
          <div className="min-w-0 flex-1">
            <p className="font-mono text-[11px] text-fg-4">{id}</p>
            <p className="mt-0.5 text-[14.5px] font-[600] text-fg">{title}</p>
            <p className="mt-1 flex items-center gap-1.5 truncate text-[12.5px] text-fg-3"><AiLogo id={ai} className="size-3.5" />{who}</p>
          </div>
          <div className="flex items-center gap-2 sm:flex-col sm:items-end">
            <AnimatePresence mode="wait" initial={false}>
              <motion.span key={ok[k] ? 'ok' : 'wait'} initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.8 }} transition={{ duration: 0.25 }}>
                <StateChip state={ok[k] ? 'ok' : 'wait'} label={ok[k] ? 'aprovada' : 'pendente'} />
              </motion.span>
            </AnimatePresence>
            {!ok[k] && <Button size="xs" variant="ghost" onClick={() => click(k)} aria-label={`Aprovar ${title}`}>Aprovar</Button>}
          </div>
        </motion.div>
      ))}
      <div className="mt-1 flex flex-wrap items-center gap-3 rounded-xl border border-white/[.06] bg-white/[.02] px-3.5 py-2.5">
        <p role="status" className="min-w-0 flex-1 font-mono text-[12px]">
          {all
            ? <span className="text-st-ok">✓ token desta sessão conferido · tarefas enviadas</span>
            : <span className="text-fg-3">{left} tarefa{left > 1 ? 's' : ''} aguardando você</span>}
        </p>
        <Button size="sm" variant="molten" onClick={() => click('all')} disabled={all}>{all ? 'Aprovadas' : 'Aprovar todas'}</Button>
      </div>
      {!still && !touched && !all && <p className="font-mono text-[11px] text-fg-4">Na demonstração, se você não clicar, elas se aprovam sozinhas.</p>}
    </div>
  );
}

// ------------------------------------------------------------------ 3. Cópias isoladas
const LANES = [
  { id: 'scout', role: 'Batedor', ai: 'claude', where: 'somente leitura', ticks: ['Buscando "price" em src/', 'Lendo test/checkout.test.mjs', '✓ 3 casos de borda · entregue'] },
  { id: 'builder', role: 'Construtor', ai: 'claude', where: 'forge/construtor-a1', ticks: ['Lendo src/checkout/total.js', 'Criando src/checkout/coupon.js  +48', 'Editando src/checkout/total.js  +6 −2', '$ npm test', '✓ 9 passando · commit na a1'] },
  { id: 'codex', role: 'Construtor', ai: 'codex', where: 'forge/construtor-a2', ticks: ['Lendo src/checkout/coupon.js', 'Criando test/coupon.test.mjs  +61', '$ npm test -- coupon', '✓ 5 passando · commit na a2'] },
];

function useTicker(max, ms = 950) {
  const still = useStill();
  const [i, setI] = useState(still ? max : 0);
  useEffect(() => {
    if (still) { setI(max); return undefined; }
    if (i >= max) return undefined;
    const t = setTimeout(() => setI((x) => x + 1), ms);
    return () => clearTimeout(t);
  }, [i, max, ms, still]);
  return i;
}

export function CopiasDemo() {
  const step = useTicker(4, 1150);
  const draw = (delay) => ({ initial: { pathLength: 0 }, animate: { pathLength: 1 }, transition: { duration: 1, delay, ease: EASE } });
  const pop = (delay) => ({ initial: { scale: 0, opacity: 0 }, animate: { scale: 1, opacity: 1 }, transition: { duration: 0.35, delay, ease: EASE } });
  return (
    <div className="flex flex-col gap-2.5">
      <div className="rounded-xl border border-white/[.08] bg-ink-950/60 p-3">
        <svg viewBox="0 0 520 96" className="h-auto w-full" role="img" aria-label="Duas branches saem da main, uma por construtor, e recebem commits em paralelo">
          <path d="M10 80 H510" className="fill-none stroke-white/20" strokeWidth="2" />
          <motion.path d="M60 80 C90 80 90 22 120 22 H470" className="fill-none stroke-ember-400" strokeWidth="2" {...draw(0.1)} />
          <motion.path d="M90 80 C120 80 120 50 150 50 H430" className="fill-none stroke-ember-200/80" strokeWidth="2" {...draw(0.3)} />
          {[200, 300, 400].map((x, i) => <motion.circle key={x} cx={x} cy="22" r="4.5" className="fill-ink-950 stroke-ember-400" strokeWidth="2" {...pop(0.9 + i * 0.7)} />)}
          {[240, 350].map((x, i) => <motion.circle key={x} cx={x} cy="50" r="4.5" className="fill-ink-950 stroke-ember-200" strokeWidth="2" {...pop(1.2 + i * 0.9)} />)}
          <text x="10" y="94" className="fill-fg-4 font-mono text-[10px]">main</text>
          <text x="476" y="26" className="fill-fg-3 font-mono text-[10px]">a1</text>
          <text x="436" y="54" className="fill-fg-3 font-mono text-[10px]">a2</text>
        </svg>
      </div>
      {LANES.map((l, k) => {
        const idx = Math.min(step, l.ticks.length - 1);
        const finished = idx === l.ticks.length - 1; // cada faixa conclui no próprio ritmo (o Batedor primeiro)
        const progress = finished ? 1 : ((idx + 1) / l.ticks.length) * 0.9;
        return (
          <motion.div key={l.id} {...rise(k, 0.1)} className="rounded-xl border border-white/[.08] bg-ink-950/60 p-3">
            <div className="flex items-center gap-2">
              <AiLogo id={l.ai} className="size-4" />
              <b className="text-[13.5px] font-[600] text-fg">{l.role}</b>
              <span className="truncate font-mono text-[11px] text-fg-4">{l.where}</span>
              <StateChip state={finished ? 'ok' : 'work'} className="ml-auto" />
            </div>
            <div className="relative mt-2.5 h-1.5 overflow-hidden rounded-full bg-white/[.07]">
              <motion.div className={`h-full rounded-full ${finished ? 'bg-st-ok' : 'bg-gradient-to-r from-ember-600 to-ember-300'}`}
                initial={{ width: '4%' }} animate={{ width: `${Math.round(progress * 100)}%` }} transition={{ duration: 0.9, ease: EASE }} />
              {!finished && <span aria-hidden="true" className="fx-scan absolute inset-y-0 left-0 w-1/4 bg-gradient-to-r from-transparent via-white/25 to-transparent" />}
            </div>
            <AnimatePresence mode="wait" initial={false}>
              <motion.p key={idx} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} transition={{ duration: 0.2 }}
                className={`mt-2 truncate whitespace-pre font-mono text-[11.5px] ${l.ticks[idx].startsWith('✓') ? 'text-st-ok' : 'text-fg-3'}`}>
                {!l.ticks[idx].startsWith('✓') && <><Spinner active /> </>}{l.ticks[idx]}
              </motion.p>
            </AnimatePresence>
          </motion.div>
        );
      })}
    </div>
  );
}

// ------------------------------------------------------------------ 4. Revisão
const FINDINGS = [
  ['ok', '14 testes passando · 0 falhando'],
  ['ok', 'Revisor: 0 bloqueadores nas duas branches'],
  ['sug', 'Sugestão: centralizar o arredondamento em money.js'],
  ['ok', 'Sem conflitos com a main'],
];

export function RevisaoDemo() {
  const [note, setNote] = useState('');
  const draw = (delay, dur = 1.3) => ({ initial: { pathLength: 0 }, animate: { pathLength: 1 }, transition: { duration: dur, delay, ease: EASE } });
  const pop = (delay) => ({ initial: { scale: 0, opacity: 0 }, animate: { scale: 1, opacity: 1 }, transition: { duration: 0.35, delay } });
  return (
    <TermCard title={<><AiLogo id="claude" className="size-3.5" />revisor · Sonnet · lendo as branches do Claude e do Codex</>}>
      <div className="p-4">
        <svg viewBox="0 0 420 130" className="h-auto w-full" role="img" aria-label="As duas branches dos construtores voltam para a main depois da revisão">
          <path d="M20 100 H400" className="fill-none stroke-white/20" strokeWidth="2" />
          <motion.path d="M70 100 C100 100 100 30 130 30 H300 C330 30 330 100 360 100" className="fill-none stroke-ember-400" strokeWidth="2" {...draw(0.1)} />
          <motion.path d="M90 100 C115 100 115 64 140 64 H280 C310 64 310 100 340 100" className="fill-none stroke-ember-200/80" strokeWidth="2" {...draw(0.35)} />
          <circle cx="70" cy="100" r="6" className="fill-ink-950 stroke-fg-3" strokeWidth="2" />
          {[170, 230, 270].map((x, i) => <motion.circle key={x} cx={x} cy="30" r="5" className="fill-ink-950 stroke-ember-400" strokeWidth="2" {...pop(0.6 + i * 0.15)} />)}
          {[190, 245].map((x, i) => <motion.circle key={x} cx={x} cy="64" r="5" className="fill-ink-950 stroke-ember-200" strokeWidth="2" {...pop(0.8 + i * 0.15)} />)}
          <motion.circle cx="360" cy="100" r="7" className="fill-st-ok" {...pop(1.8)} />
          <text x="20" y="122" className="fill-fg-4 font-mono text-[10px]">main</text>
          <text x="134" y="18" className="fill-fg-3 font-mono text-[10px]">forge/construtor-a1</text>
          <text x="146" y="84" className="fill-fg-3 font-mono text-[10px]">forge/construtor-a2</text>
        </svg>
        <ul className="mt-3 space-y-2 font-mono text-[12px]">
          {FINDINGS.map(([k, t], i) => (
            <motion.li key={t} {...rise(i, 0.9)} className="flex items-start gap-2.5">
              <span aria-hidden="true" className={k === 'ok' ? 'text-st-ok' : 'text-ember-300'}>{k === 'ok' ? '✓' : '○'}</span>
              <span className={k === 'ok' ? 'text-fg-2' : 'text-fg-3'}>{t}</span>
            </motion.li>
          ))}
        </ul>
        <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-white/[.06] pt-3">
          <span className="text-[13px] text-fg-3">A integração é sua decisão.</span>
          <Button size="xs" variant="primary" className="ml-auto" onClick={() => setNote('No app, este botão integra a branch na main. Aqui é só uma demonstração.')}>
            <Icon name="merge" className="size-3.5" />Integrar na main
          </Button>
          <p role="status" className="w-full font-mono text-[11px] text-fg-3 empty:hidden">{note}</p>
        </div>
      </div>
    </TermCard>
  );
}

// ------------------------------------------------------------------ 5. Entrega
export function EntregaDemo() {
  const [round, setRound] = useState(0);
  return <Report key={round} onReplay={() => setRound((r) => r + 1)} />;
}

function Report({ onReplay }) {
  const ready = useAfter(2400);
  const rows = [
    ['Branches', <>construtor-a1 e a2 · <span className="text-st-ok">+<CountUp to={115} /></span> <span className="text-st-err">−2</span></>],
    ['Arquivos', '3 alterados, 2 deles novos'],
    ['Testes', <><CountUp to={14} /> passando · 0 falhando</>],
    ['Casos de borda', <><CountUp to={3} duration={0.8} /> mapeados pelo Batedor</>],
    ['Revisão', <><CountUp to={0} duration={0.2} /> bloqueadores · 1 sugestão</>],
    ['Consumo', <><CountUp to={41.8} decimals={1} />k tokens, somados por agente</>],
  ];
  return (
    <div className="overflow-hidden rounded-2xl border border-white/[.08] bg-ink-950/70 shadow-[0_30px_80px_-30px_rgb(0_0_0/.8)]">
      <div className="flex items-start gap-4 border-b border-white/[.06] p-4">
        <div className="min-w-0 flex-1">
          <p className="font-mono text-[11px] text-fg-4">Entrega · loja-api</p>
          <p className="mt-1 text-[17px] font-[620] leading-snug tracking-[-.02em] text-fg">Adicionar cupom de desconto no checkout</p>
          <div className="mt-2.5 flex flex-wrap items-center gap-2.5">
            <svg viewBox="0 0 44 44" className="size-7 -rotate-90" aria-hidden="true">
              <circle cx="22" cy="22" r="18" className="fill-none stroke-white/10" strokeWidth="4" />
              <motion.circle cx="22" cy="22" r="18" className={`fill-none ${ready ? 'stroke-st-ok' : 'stroke-ember-400'}`} strokeWidth="4" strokeLinecap="round"
                initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 2.3, ease: 'easeInOut' }} />
            </svg>
            <span role="status"><StateChip state={ready ? 'ok' : 'work'} label={ready ? 'pronto para integrar' : 'forjando…'} /></span>
            <span className="flex items-center gap-1" aria-label="IAs usadas: Claude e Codex"><AiLogo id="claude" className="size-4" /><AiLogo id="codex" className="size-4 text-fg-2" /></span>
          </div>
        </div>
        <div className="hidden h-[104px] items-end sm:flex">
          <Smith stage={4} mood={ready ? 'cheer' : 'working'} scale={2} />
        </div>
      </div>
      <ul className="divide-y divide-white/[.05] font-mono text-[12.5px]">
        {rows.map(([k, v], i) => (
          <motion.li key={k} {...rise(i * 0.55, 0.2)} className="grid grid-cols-[1.25rem_7.5rem_1fr] items-baseline gap-2 px-4 py-2.5 sm:grid-cols-[1.25rem_9rem_1fr]">
            <span aria-hidden="true" className="text-st-ok">✓</span>
            <span className="text-fg-3">{k}</span>
            <span className="text-fg-2">{v}</span>
          </motion.li>
        ))}
      </ul>
      <div className="flex items-center gap-3 border-t border-white/[.06] p-3.5">
        <span className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-[13px] font-[600] transition-colors duration-500 ${ready ? 'bg-paper text-paper-ink' : 'bg-white/[.06] text-fg-3'}`}>
          <Icon name="branch" className="size-3.5" />{ready ? 'Pronto para integrar' : 'Aguardando as etapas'}
        </span>
        <Button variant="link" className="ml-auto" onClick={onReplay}>Ver de novo</Button>
      </div>
    </div>
  );
}
