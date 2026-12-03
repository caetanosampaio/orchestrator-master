import React, { useRef } from 'react';
import { motion } from 'motion/react';

const BILLS = [{ value: 'mensal', label: 'Mensal' }, { value: 'anual', label: 'Anual' }];

/** Forma de cobrança: radiogroup com o padrão de teclado do WAI-ARIA (setas, Home e End movem e marcam). */
export default function Billing({ value, onChange }) {
  const refs = useRef({});
  const onKeyDown = (e) => {
    const to = { ArrowRight: value === 'mensal' ? 'anual' : 'mensal', ArrowDown: value === 'mensal' ? 'anual' : 'mensal', ArrowLeft: value === 'mensal' ? 'anual' : 'mensal', ArrowUp: value === 'mensal' ? 'anual' : 'mensal', Home: 'mensal', End: 'anual' }[e.key];
    if (!to) return;
    e.preventDefault(); onChange(to); refs.current[to]?.focus();
  };
  return (
    <div role="radiogroup" aria-label="Forma de cobrança" onKeyDown={onKeyDown} className="inline-flex gap-1 rounded-xl border border-white/10 bg-ink-950 p-1">
      {BILLS.map((o) => {
        const on = o.value === value;
        return (
          <button key={o.value} ref={(el) => { refs.current[o.value] = el; }} type="button" role="radio" aria-checked={on} tabIndex={on ? 0 : -1} onClick={() => onChange(o.value)}
            className={`relative min-h-10 rounded-lg px-4 text-[14px] font-semibold ${on ? 'text-fg' : 'text-fg-3 hover:text-fg'}`}>
            {on && <motion.span layoutId="billing-pill" aria-hidden="true" className="absolute inset-0 rounded-lg border border-ember-300/50 bg-ember-300/10" transition={{ type: 'spring', bounce: 0.15, duration: 0.4 }} />}
            <span className="relative flex items-center gap-2">{o.label}{o.value === 'anual' && <span className="rounded-md bg-ember-300/20 px-1.5 text-[11.5px] text-ember-200">economize 20%</span>}</span>
          </button>
        );
      })}
    </div>
  );
}
