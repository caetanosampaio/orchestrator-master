import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Brand, Icon } from '../components/ui/Icon.jsx';
import Button from '../components/ui/Button.jsx';
import { NAV, PLANOS } from '../data.js';
import { announceDownloadPending } from '../components/ui/DownloadButtons.jsx';

const LINKS = NAV.filter((l) => !l.plans || PLANOS.length);

/** Menu fixo em "pílula" de vidro, que encolhe ao rolar; marca a seção visível; no celular abre uma folha. */
export default function Nav() {
  const [scrolled, setScrolled] = useState(false);
  const [active, setActive] = useState('');
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) if (e.isIntersecting) setActive(e.target.id);
    }, { rootMargin: '-45% 0px -50% 0px' });
    for (const l of LINKS) { const el = document.getElementById(l.id); if (el) io.observe(el); }
    return () => { window.removeEventListener('scroll', onScroll); io.disconnect(); };
  }, []);
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  return (
    <header className="fixed inset-x-0 top-0 z-50 flex justify-center px-3 pt-3">
      <div className={[
        'flex w-full items-center gap-4 rounded-2xl border px-3 transition-all duration-500 ease-forge md:px-4',
        scrolled
          ? 'h-14 max-w-[1080px] border-white/10 bg-ink-900/75 shadow-[0_20px_60px_-20px_rgb(0_0_0/.8)] backdrop-blur-xl'
          : 'h-16 max-w-[1200px] border-transparent bg-transparent',
      ].join(' ')}>
        <Brand />
        <nav aria-label="Seções" className="hidden flex-1 justify-center lg:flex">
          <ul className="flex items-center gap-1">
            {LINKS.map((l) => (
              <li key={l.id}>
                <a href={`#${l.id}`} aria-current={active === l.id ? 'true' : undefined}
                  className={`relative rounded-lg px-3 py-2 text-[14px] no-underline transition-colors ${active === l.id ? 'text-fg' : 'text-fg-3 hover:text-fg'}`}>
                  {active === l.id && (
                    <motion.span layoutId="nav-pill" className="absolute inset-0 -z-10 rounded-lg bg-white/[.07] ring-1 ring-white/10" transition={{ type: 'spring', bounce: 0.2, duration: 0.5 }} />
                  )}
                  {l.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <div className="ml-auto flex items-center gap-2 lg:ml-0">
          <Button href="#baixar" size="sm" variant="molten" className="max-sm:hidden" onClick={announceDownloadPending}><Icon name="download" className="size-4" />Baixar</Button>
          <button type="button" className="grid size-10 place-items-center rounded-xl text-fg-2 hover:bg-white/5 lg:hidden"
            aria-expanded={open} aria-controls="menu-movel" aria-label={open ? 'Fechar o menu' : 'Abrir o menu'} onClick={() => setOpen((v) => !v)}>
            <span className="relative block h-3 w-5" aria-hidden="true">
              <span className={`absolute left-0 h-0.5 w-5 rounded bg-current transition-all ${open ? 'top-1.5 rotate-45' : 'top-0'}`} />
              <span className={`absolute left-0 h-0.5 w-5 rounded bg-current transition-all ${open ? 'top-1.5 -rotate-45' : 'top-2.5'}`} />
            </span>
          </button>
        </div>
      </div>
      <AnimatePresence>
        {open && (
          <motion.nav id="menu-movel" aria-label="Seções" className="absolute inset-x-3 top-[76px] rounded-2xl border border-white/10 bg-ink-850/95 p-2 backdrop-blur-xl lg:hidden"
            initial={{ opacity: 0, y: -8, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -8, scale: 0.98 }} transition={{ duration: 0.2 }}>
            <ul className="grid">
              {LINKS.map((l) => (
                <li key={l.id}><a href={`#${l.id}`} onClick={() => setOpen(false)} className="block rounded-xl px-4 py-3 text-[15px] text-fg-2 no-underline hover:bg-white/5">{l.label}</a></li>
              ))}
              <li className="p-2"><Button href="#baixar" variant="molten" className="w-full" onClick={() => { setOpen(false); announceDownloadPending(); }}><Icon name="download" className="size-4" />Baixar o FORGE</Button></li>
            </ul>
          </motion.nav>
        )}
      </AnimatePresence>
    </header>
  );
}
