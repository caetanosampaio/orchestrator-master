import React, { useEffect, useState } from 'react';
import { Brand, Icon } from '../components/ui/Icon.jsx';
import Button from '../components/ui/Button.jsx';
import { useAnimPaused } from '../components/ui/motion.jsx';
import { setAnimPaused } from '../components/ui/anim.js';
import { NAV, PLANOS } from '../data.js';
import { announceDownloadPending } from '../components/ui/DownloadButtons.jsx';

const LINKS = NAV.filter((l) => !l.plans || PLANOS.length);

/** Menu fino e fixo: transparente no topo, papel com fio ao rolar. Poucos links, então cabem também no celular. */
export default function Nav() {
  const [scrolled, setScrolled] = useState(false);
  const paused = useAnimPaused(), animLabel = paused ? 'Retomar animações' : 'Pausar animações';
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 8);
    on();
    window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, []);
  return (
    <header className={`fixed inset-x-0 top-0 z-50 border-b transition-colors duration-300 ${scrolled ? 'border-line bg-bg/90 backdrop-blur-md' : 'border-transparent'}`}>
      <div className="mx-auto flex h-16 max-w-[1280px] items-center gap-2 px-4 md:px-8">
        <Brand />
        <nav aria-label="Seções" className="ml-auto hidden items-center gap-1 sm:flex">
          {LINKS.map((l) => <a key={l.id} href={`#${l.id}`} className="rounded-lg px-3.5 py-2 text-[15px] font-[500] text-ink-2 no-underline hover:text-ink">{l.label}</a>)}
        </nav>
        <button type="button" aria-label={animLabel} title={animLabel} aria-pressed={paused} onClick={() => setAnimPaused(!paused)}
          className="ml-auto grid size-10 place-items-center rounded-lg text-ink-2 hover:text-ink sm:ml-0">
          <svg viewBox="0 0 24 24" className="size-[18px]" fill="currentColor" aria-hidden="true" focusable="false"><path d={paused ? 'M8 5v14l11-7z' : 'M7 5h3.5v14H7zM13.5 5H17v14h-3.5z'} /></svg>
        </button>
        <Button href="#baixar" size="sm" onClick={announceDownloadPending}><Icon name="download" className="size-4" />Baixar</Button>
      </div>
      <nav aria-label="Seções" className="flex gap-1 overflow-x-auto px-3 pb-2 sm:hidden">
        {LINKS.map((l) => <a key={l.id} href={`#${l.id}`} className="shrink-0 rounded-lg px-3 py-1.5 text-[14.5px] font-[500] text-ink-2 no-underline">{l.label}</a>)}
      </nav>
    </header>
  );
}
