import React, { useState } from 'react';
import { fmtTokens } from '@forge/smith.js';
import Smith, { STAGES } from '../components/smith/Smith.jsx';
import { Chapter, Reveal } from '../components/ui/motion.jsx';
import { RadioGroup } from './smith/controls.jsx';

const chip = (on) => `min-h-9 min-w-9 rounded-lg border px-3 font-mono text-[13px] transition-colors ${on ? 'border-ember-300/60 bg-ember-300/10 text-ember-200' : 'border-white/10 text-fg-3 hover:border-white/25 hover:text-fg'}`;

/** O ferreiro numa faixa curta: o visitante só troca o nível. */
export default function SmithSection() {
  const [stage, setStage] = useState(4);
  const st = STAGES[stage];
  return (
    <Chapter id="ferreiro" labelledBy="ferreiro-title" className="!py-10">
      <div className="wrap">
        <Reveal className="panel mx-auto flex max-w-[880px] flex-col items-center gap-5 p-5 sm:flex-row sm:p-6">
          <Smith stage={stage} mood="working" scale={2} title={`Ferreiro de exemplo: ${st.label}`} />
          <div className="min-w-0 flex-1 text-center sm:text-left">
            <h2 id="ferreiro-title" className="text-[22px]">Um ferreiro que <span className="text-molten">acompanha o trabalho.</span></h2>
            <p className="mt-1.5 text-[14.5px] text-fg-3">Ele martela enquanto os agentes trabalham e sobe de nível com os tokens que as suas IAs gastam.</p>
            <RadioGroup label="Nível do ferreiro" value={stage} onChange={setStage} className="mt-3 flex flex-wrap justify-center gap-1.5 sm:justify-start"
              options={STAGES.map((s, i) => ({ value: i, label: i + 1, ariaLabel: `${i + 1}: ${s.label}, a partir de ${fmtTokens(s.min)} tokens` }))} itemClass={chip} />
            <p aria-live="polite" className="mt-2 font-mono text-[12px] text-ember-300">{st.label} · {fmtTokens(st.min)} tokens</p>
          </div>
        </Reveal>
      </div>
    </Chapter>
  );
}
