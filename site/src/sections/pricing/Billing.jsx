import React, { useRef } from 'react';

const BILLS = [{ value: 'mensal', label: 'Mensal' }, { value: 'anual', label: 'Anual' }];

/** Forma de cobrança: radiogroup com o padrão de teclado do WAI-ARIA (setas, Home e End movem e marcam). */
export default function Billing({ value, onChange }) {
  const refs = useRef({});
  const onKeyDown = (e) => {
    const other = value === 'mensal' ? 'anual' : 'mensal';
    const to = { ArrowRight: other, ArrowDown: other, ArrowLeft: other, ArrowUp: other, Home: 'mensal', End: 'anual' }[e.key];
    if (!to) return;
    e.preventDefault(); onChange(to); refs.current[to]?.focus();
  };
  return (
    <div role="radiogroup" aria-label="Forma de cobrança" onKeyDown={onKeyDown} className="inline-flex gap-1 rounded-xl border border-line-2 bg-card p-1">
      {BILLS.map((o) => {
        const on = o.value === value;
        return (
          <button key={o.value} ref={(el) => { refs.current[o.value] = el; }} type="button" role="radio" aria-checked={on} tabIndex={on ? 0 : -1} onClick={() => onChange(o.value)}
            className={`min-h-10 rounded-lg px-4 text-[15px] font-[580] transition-colors ${on ? 'bg-ink text-bg' : 'text-ink-2 hover:text-ink'}`}>
            <span className="flex items-center gap-2">{o.label}{o.value === 'anual' && <span className={`rounded-md px-1.5 text-[12px] ${on ? 'bg-bg/20' : 'bg-line'}`}>economize 20%</span>}</span>
          </button>
        );
      })}
    </div>
  );
}
