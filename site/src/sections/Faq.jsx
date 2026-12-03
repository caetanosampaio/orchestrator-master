import React, { useId, useState } from 'react';
import { AnimatePresence } from 'motion/react';
import { Icon } from '../components/ui/Icon.jsx';
import { Chapter, Reveal, SectionHeading, motion, useReducedMotion } from '../components/ui/motion.jsx';
import { Accent, EASE } from './demos/ui.jsx';
import { FAQ } from '../data.js';

/** Um item do acordeão (padrão WAI-ARIA: título com botão, aria-expanded/aria-controls, painel com role="region"). */
function Item({ item, open, onToggle, idx }) {
  const base = useId().replace(/:/g, ''), btn = `${base}-q${idx}`, panel = `${base}-a${idx}`, reduced = useReducedMotion();
  return (
    <div className={`rounded-xl border transition-colors ${open ? 'border-ember-300/40 bg-ink-900' : 'border-white/10 bg-ink-900/60'}`}>
      <h3 className="text-[16px] font-semibold">
        <button id={btn} type="button" aria-expanded={open} aria-controls={panel} onClick={onToggle} className="flex w-full items-center gap-4 rounded-xl px-5 py-4 text-left text-fg outline-offset-[-3px]">
          <span className="flex-1">{item.q}</span>
          <Icon name="chev" className={`size-4 text-ember-300 transition-transform duration-300 ${open ? 'rotate-180' : ''}`} />
        </button>
      </h3>
      <div id={panel} role="region" aria-labelledby={btn}>
        <AnimatePresence initial={false}>
          {open && (
            <motion.div initial={reduced ? false : { height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={reduced ? undefined : { height: 0, opacity: 0 }} transition={{ duration: 0.3, ease: EASE }} className="overflow-hidden">
              <div className="px-5 pb-5 text-[15px] leading-relaxed text-fg-2">
                <p className="max-w-[68ch]">{item.a}</p>
                {item.link && <a href={item.link.href} className="mt-3 inline-flex items-center gap-1.5 font-semibold text-ember-300 underline underline-offset-4">{item.link.label}<Icon name="chev" className="size-3.5 -rotate-90" /></a>}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}

/** Perguntas frequentes. Vários itens podem ficar abertos. */
export default function Faq() {
  const [open, setOpen] = useState(() => new Set([0]));
  const toggle = (i) => setOpen((s) => { const n = new Set(s); if (n.has(i)) n.delete(i); else n.add(i); return n; });
  return (
    <Chapter id="perguntas" labelledBy="perguntas-title">
      <div className="wrap grid gap-10 lg:grid-cols-[minmax(0,.8fr)_minmax(0,1.4fr)] lg:gap-16">
        <div className="lg:sticky lg:top-28 lg:self-start">
          <SectionHeading kicker="Perguntas" id="perguntas-title" title={<>Perguntas <Accent>frequentes.</Accent></>} sub="O que costuma ser perguntado sobre o FORGE, as suas IAs e o seu código." />
        </div>
        <Reveal delay={0.05} className="flex min-w-0 flex-col gap-3">{FAQ.map((item, i) => <Item key={item.q} item={item} idx={i} open={open.has(i)} onToggle={() => toggle(i)} />)}</Reveal>
      </div>
    </Chapter>
  );
}
