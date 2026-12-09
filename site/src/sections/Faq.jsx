import React, { useId, useState } from 'react';
import { Icon } from '../components/ui/Icon.jsx';
import { Reveal } from '../components/ui/motion.jsx';
import { FAQ } from '../data.js';

/** Um item do acordeão (padrão WAI-ARIA: botão no título, aria-expanded/aria-controls, painel com role="region"). */
function Item({ item, open, onToggle, idx }) {
  const base = useId().replace(/:/g, ''), btn = `${base}-q${idx}`, panel = `${base}-a${idx}`;
  return (
    <div className="border-b border-line-2">
      <h3 className="text-[19px] font-[600] tracking-[-.02em]">
        <button id={btn} type="button" aria-expanded={open} aria-controls={panel} onClick={onToggle} className="flex w-full items-center gap-4 py-5 text-left text-ink">
          <span className="flex-1">{item.q}</span>
          <Icon name="chev" className={`size-4 transition-transform duration-300 ${open ? 'rotate-180' : ''}`} />
        </button>
      </h3>
      <div id={panel} role="region" aria-labelledby={btn} hidden={!open}>
        <div className="pb-6 text-[16.5px] leading-relaxed text-ink-2">
          <p className="max-w-[68ch]">{item.a}</p>
          {item.link && <a href={item.link.href} className="mt-3 inline-block font-semibold text-ink underline underline-offset-4">{item.link.label}</a>}
        </div>
      </div>
    </div>
  );
}

/** Perguntas frequentes. Vários itens podem ficar abertos. */
export default function Faq() {
  const [open, setOpen] = useState(() => new Set([0]));
  const toggle = (i) => setOpen((s) => { const n = new Set(s); if (n.has(i)) n.delete(i); else n.add(i); return n; });
  return (
    <section id="perguntas" aria-labelledby="faq-t" className="section">
      <div className="wrap grid gap-10 lg:grid-cols-[minmax(0,.8fr)_minmax(0,1.3fr)] lg:gap-16">
        <div className="lg:sticky lg:top-28 lg:self-start"><Reveal><h2 id="faq-t" className="giant" style={{ fontSize: 'clamp(2.75rem, 5.6vw, 5.25rem)' }}>Perguntas.</h2></Reveal></div>
        <Reveal delay={0.05} className="min-w-0 border-t border-line-2">{FAQ.map((item, i) => <Item key={item.q} item={item} idx={i} open={open.has(i)} onToggle={() => toggle(i)} />)}</Reveal>
      </div>
    </section>
  );
}
