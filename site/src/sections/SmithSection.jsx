import React, { useEffect, useState } from 'react';
import { fmtTokens } from '@forge/smith.js';
import Smith, { STAGES, MOOD_LABEL } from '../components/smith/Smith.jsx';
import Button from '../components/ui/Button.jsx';
import { Chapter, Reveal, SectionHeading } from '../components/ui/motion.jsx';
import { RadioGroup } from './smith/controls.jsx';

/** Humores que o visitante pode escolher (o app passa por todos sozinho, conforme os agentes trabalham ou param). */
const MOODS = ['working', 'cheer', 'idle', 'sleep'];
/** Rajada: tokens subiram há menos de 3 s (BURST_MS do app). */
const BURST_MS = 3000;
const chip = (on) => `min-h-9 rounded-lg border px-3 text-[13px] transition-colors ${on ? 'border-ember-300/60 bg-ember-300/10 text-ember-200' : 'border-white/10 text-fg-3 hover:border-white/25 hover:text-fg'}`;

/** O ferreiro: um detalhe do app, num cartão compacto. O visitante troca o nível, o humor e manda trabalho. */
export default function SmithSection() {
  const [stage, setStage] = useState(4), [mood, setMood] = useState('working'), [burstAt, setBurstAt] = useState(0), [tokens, setTokens] = useState(0);
  const burst = burstAt > 0;
  useEffect(() => { if (!burstAt) return undefined; const t = setTimeout(() => setBurstAt(0), BURST_MS); return () => clearTimeout(t); }, [burstAt]);
  const work = () => { setMood('working'); setTokens((n) => n + Math.round(15000 + Math.random() * 45000)); setBurstAt(Date.now()); };
  const st = STAGES[stage];
  return (
    <Chapter id="ferreiro" labelledBy="ferreiro-title">
      <div className="wrap">
        <SectionHeading center icon="anvil" kicker="O ferreiro" id="ferreiro-title"
          title={<>Um detalhe que <span className="text-molten">acompanha o trabalho.</span></>}
          sub="Na barra lateral do app, um ferreirinho martela enquanto os agentes trabalham e sobe de nível com os tokens que as suas IAs gastam. Experimente." />
        <p className="sr-only" aria-live="polite">{`${st.label}, nível ${stage + 1} de ${STAGES.length}.`}</p>
        <Reveal delay={0.08} className="panel mx-auto mt-10 grid max-w-[880px] gap-6 p-5 sm:grid-cols-[280px_minmax(0,1fr)] sm:p-7">
          <div className="flex min-h-[220px] flex-col items-center justify-between gap-3 overflow-hidden rounded-xl border border-white/[.07] bg-ink-950 p-4">
            <span className="self-end font-mono text-[11px] text-fg-3">{MOOD_LABEL[mood]}{burst && mood === 'working' ? ' · rajada' : ''}</span>
            <Smith stage={stage} mood={mood} burst={burst} scale={3} title={`Ferreiro de exemplo: ${st.label}, ${MOOD_LABEL[mood]}`} />
          </div>
          <div className="flex min-w-0 flex-col">
            <p className="font-mono text-[12px] text-ember-300">Nível {stage + 1} de {STAGES.length} · {fmtTokens(st.min)} tokens</p>
            <h3 className="mt-1 text-[24px]">{st.label}</h3>
            <p className="mt-1.5 min-h-[48px] text-[15px] text-fg-3">{st.hint}</p>
            <h4 id="ferreiro-stages" className="mt-4 text-[13px] font-[550] text-fg-2">Nível</h4>
            <RadioGroup labelledBy="ferreiro-stages" value={stage} onChange={setStage} className="mt-2 flex flex-wrap gap-1.5"
              options={STAGES.map((s, i) => ({ value: i, label: i + 1, ariaLabel: `${i + 1}: ${s.label}, a partir de ${fmtTokens(s.min)} tokens` }))}
              itemClass={(on) => `${chip(on)} min-w-9 font-mono`} />
            <h4 id="ferreiro-mood" className="mt-4 text-[13px] font-[550] text-fg-2">Humor</h4>
            <RadioGroup labelledBy="ferreiro-mood" value={mood} onChange={setMood} className="mt-2 flex flex-wrap gap-1.5" options={MOODS.map((m) => ({ value: m, label: MOOD_LABEL[m] }))} itemClass={chip} />
            <div className="mt-auto flex flex-wrap items-center justify-between gap-3 pt-5">
              <Button variant="ghost" size="sm" onClick={work}>Mandar uma tarefa</Button>
              <p className="font-mono text-[13px] text-fg-3"><b className="tabular-nums text-fg">{tokens.toLocaleString('pt-BR')}</b> tokens</p>
            </div>
          </div>
        </Reveal>
        <p className="mx-auto mt-6 max-w-[68ch] text-center text-[14px] text-fg-4">Conta os tokens de entrada e saída, sem cache. Nada de cuidar: ele nunca adoece nem some.</p>
      </div>
    </Chapter>
  );
}
