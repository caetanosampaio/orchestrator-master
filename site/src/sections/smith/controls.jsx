import React, { useEffect, useRef } from 'react';
import { animate, motion, useMotionValue, useReducedMotion, useTransform } from 'motion/react';

/**
 * Grupo de opções exclusivas (role="radiogroup") com o padrão de teclado do WAI-ARIA: só a opção marcada entra no Tab,
 * setas/Home/End movem o foco E marcam. `renderItem(opt, checked)` desenha o conteúdo; `itemClass(checked)` a classe de cada botão.
 */
export function RadioGroup({ label, labelledBy, options, value, onChange, className = '', itemClass, renderItem, orientation = 'horizontal' }) {
  const refs = useRef([]);
  const idx = Math.max(0, options.findIndex((o) => o.value === value));
  const move = (to) => {
    const n = options.length, i = ((to % n) + n) % n;
    onChange(options[i].value);
    refs.current[i]?.focus();
  };
  const onKeyDown = (e) => {
    const k = e.key;
    if (k === 'ArrowRight' || k === 'ArrowDown') { e.preventDefault(); move(idx + 1); }
    else if (k === 'ArrowLeft' || k === 'ArrowUp') { e.preventDefault(); move(idx - 1); }
    else if (k === 'Home') { e.preventDefault(); move(0); }
    else if (k === 'End') { e.preventDefault(); move(options.length - 1); }
  };
  return (
    <div role="radiogroup" aria-label={labelledBy ? undefined : label} aria-labelledby={labelledBy} aria-orientation={orientation} className={className} onKeyDown={onKeyDown}>
      {options.map((o, i) => {
        const checked = i === idx;
        return (
          <button key={o.value} ref={(el) => { refs.current[i] = el; }} type="button" role="radio" aria-checked={checked} tabIndex={checked ? 0 : -1}
            aria-label={o.ariaLabel} onClick={() => onChange(o.value)} className={itemClass ? itemClass(checked, o) : ''}>
            {renderItem ? renderItem(o, checked) : o.label}
          </button>
        );
      })}
    </div>
  );
}

/** Número que desliza até o novo valor sem re-renderizar o React a cada quadro (motion value). `format(v)` gera o texto. */
export function AnimatedNumber({ value, format = (v) => Math.round(v).toLocaleString('pt-BR'), duration = 0.9, className = '' }) {
  const reduced = useReducedMotion();
  const mv = useMotionValue(value);
  const text = useTransform(mv, (v) => format(v));
  useEffect(() => {
    if (reduced) { mv.set(value); return undefined; }
    const c = animate(mv, value, { duration, ease: [0.2, 0.8, 0.2, 1] });
    return () => c.stop();
  }, [value, reduced, duration, mv]);
  return <motion.span className={`tabular-nums ${className}`}>{text}</motion.span>;
}
