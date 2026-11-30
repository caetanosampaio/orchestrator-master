import React, { useId, useState } from 'react';
import { AnimatePresence } from 'motion/react';
import { Icon } from '../components/ui/Icon.jsx';
import { Reveal, SectionHeading, motion, useReducedMotion } from '../components/ui/motion.jsx';
import { FAQ } from '../data.js';

const ease = [0.2, 0.8, 0.2, 1];

/** Um item do acordeão (padrão WAI-ARIA: título com botão, aria-expanded/aria-controls, painel com role="region"). */
function Item({ item, open, onToggle, idx }) {
  const reduced = useReducedMotion();
  const base = useId().replace(/:/g, '');
  const btn = `${base}-q${idx}`, panel = `${base}-a${idx}`;
  return (
    <div className={`rounded-2xl border transition-colors duration-300 ${open ? 'border-white/[.12] bg-ink-850/90' : 'border-white/[.06] bg-ink-850/40 hover:border-white/[.1]'}`}>
      <h3 className="text-[16px] font-[560] tracking-[-.015em] sm:text-[17px]">
        <button id={btn} type="button" aria-expanded={open} aria-controls={panel} onClick={onToggle}
          className="flex w-full items-center gap-4 rounded-2xl px-5 py-4 text-left text-fg sm:px-6 sm:py-5">
          <span className="flex-1">{item.q}</span>
          <motion.span aria-hidden="true" animate={{ rotate: open ? 45 : 0 }} transition={{ duration: 0.3, ease }}
            className={`grid size-8 shrink-0 place-items-center rounded-full border transition-colors ${open ? 'border-ember-300/50 bg-ember-500/10 text-ember-200' : 'border-white/10 text-fg-3'}`}>
            <Icon name="plus" className="size-4" />
          </motion.span>
        </button>
      </h3>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div key="a" id={panel} role="region" aria-labelledby={btn} className="overflow-hidden"
            initial={reduced ? false : { height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={reduced ? undefined : { height: 0, opacity: 0 }}
            transition={{ duration: 0.35, ease }}>
            <div className="px-5 pb-5 text-[15px] leading-relaxed text-fg-3 sm:px-6 sm:pb-6">
              <p className="max-w-[68ch]">{item.a}</p>
              {item.link && (
                <a href={item.link.href} className="mt-3 inline-flex items-center gap-1.5 font-mono text-[13px] text-ember-300 underline decoration-ember-300/30 underline-offset-4 hover:text-ember-200">
                  {item.link.label}<Icon name="chev" className="size-3.5 -rotate-90" />
                </a>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/** Perguntas frequentes: título fixo à esquerda (no desktop) e acordeão animado à direita. Vários itens podem ficar abertos. */
export default function Faq() {
  const [open, setOpen] = useState(() => new Set([0]));
  const toggle = (i) => setOpen((s) => { const n = new Set(s); if (n.has(i)) n.delete(i); else n.add(i); return n; });
  return (
    <section id="perguntas" aria-labelledby="perguntas-title" className="section">
      <div className="wrap grid gap-10 lg:grid-cols-[minmax(0,.8fr)_minmax(0,1.4fr)] lg:gap-16">
        <div className="lg:sticky lg:top-28 lg:self-start">
          <SectionHeading kicker="Perguntas" id="perguntas-title" title={<>Perguntas <span className="text-molten">frequentes.</span></>}
            sub="Respostas curtas sobre o FORGE, as assinaturas de IA, o seu código e os planos." />
        </div>
        <Reveal delay={0.05} className="flex flex-col gap-2.5">
          {FAQ.map((item, i) => <Item key={item.q} item={item} idx={i} open={open.has(i)} onToggle={() => toggle(i)} />)}
        </Reveal>
      </div>
    </section>
  );
}
