import React, { useId, useState } from 'react';
import { Icon } from '../components/ui/Icon.jsx';
import Smith from '../components/smith/Smith.jsx';
import { Chapter, Reveal, SectionHeading } from '../components/ui/motion.jsx';
import { peaksScene } from '../pixel/scenes/night.js';
import { FAQ } from '../data.js';

/** Um item do acordeão (padrão WAI-ARIA: título com botão, aria-expanded/aria-controls, painel com role="region"). */
function Item({ item, open, onToggle, idx }) {
  const base = useId().replace(/:/g, ''), btn = `${base}-q${idx}`, panel = `${base}-a${idx}`;
  return (
    <div className={open ? 'parch light' : 'panel'}>
      <h3 className="text-[27px] font-[600]">
        <button id={btn} type="button" aria-expanded={open} aria-controls={panel} onClick={onToggle} className="flex w-full items-center gap-4 px-5 py-4 text-left text-fg outline-offset-[-6px] sm:px-6">
          <span aria-hidden="true" className={`font-pixel text-[30px] leading-none ${open ? 'rotate-90 text-ember-300' : 'text-ember-300'}`}>▸</span>
          <span className="flex-1">{item.q}</span>
        </button>
      </h3>
      <div id={panel} role="region" aria-labelledby={btn} hidden={!open} className="px-5 pb-7 pl-[58px] text-[16px] leading-relaxed text-fg-2 sm:px-6 sm:pl-[62px]">
        <p className="max-w-[68ch]">{item.a}</p>
        {item.link && <a href={item.link.href} className="mt-3 inline-flex items-center gap-1.5 font-pixel text-[24px] text-ember-300 underline underline-offset-4">{item.link.label}<Icon name="chev" className="size-3.5 -rotate-90" /></a>}
      </div>
    </div>
  );
}

/** Perguntas frequentes: o ferreiro responde ao lado do acordeão. Vários itens podem ficar abertos. */
export default function Faq() {
  const [open, setOpen] = useState(() => new Set([0]));
  const toggle = (i) => setOpen((s) => { const n = new Set(s); if (n.has(i)) n.delete(i); else n.add(i); return n; });
  return (
    <Chapter id="perguntas" labelledBy="perguntas-title" scene={peaksScene} className="!pb-48">
      <div className="wrap grid gap-10 lg:grid-cols-[minmax(0,.8fr)_minmax(0,1.4fr)] lg:gap-16">
        <div className="lg:sticky lg:top-28 lg:self-start">
          <SectionHeading icon="star" kicker="Perguntas" id="perguntas-title" title={<span className="t-hard">Pergunte ao <span className="text-molten">ferreiro.</span></span>} />
          <Reveal delay={0.1} className="mt-7">
            <div className="parch light px-5 pb-6 pt-5"><p className="font-pixel text-[27px] leading-[1.1] text-fg">Senta aí que a forja ainda está quente. O que você quer saber sobre o FORGE, as suas IAs e o seu código?</p></div>
            <div className="mt-6 max-lg:hidden"><Smith stage={3} mood="idle" scale={4} title="O ferreiro, em pé ao lado da bigorna" className="ml-5" /><div aria-hidden="true" className="pix -mt-1 h-5 bg-[#3a2450]" style={{ boxShadow: '0 -4px 0 #140d26, 0 4px 0 #140d26, -4px 0 0 #140d26, 4px 0 0 #140d26, inset 0 4px 0 #6a4a78, inset 0 -4px 0 #261638' }} /></div>
          </Reveal>
        </div>
        <Reveal delay={0.05} className="flex flex-col gap-3.5">{FAQ.map((item, i) => <Item key={item.q} item={item} idx={i} open={open.has(i)} onToggle={() => toggle(i)} />)}</Reveal>
      </div>
    </Chapter>
  );
}
