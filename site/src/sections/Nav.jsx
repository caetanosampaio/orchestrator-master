import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Brand, Icon } from '../components/ui/Icon.jsx';
import Button from '../components/ui/Button.jsx';
import { useAnimPaused } from '../components/ui/motion.jsx';
import { setAnimPaused } from '../components/ui/anim.js';
import { NAV, PLANOS } from '../data.js';
import { announceDownloadPending } from '../components/ui/DownloadButtons.jsx';

const LINKS = NAV.filter((l) => !l.plans || PLANOS.length);
/** As seções observadas para marcar a atual no menu (as que não têm link também contam, para o destaque sair). */
const WATCH = ['topo', 'como-funciona', 'cockpit', 'tarefas', 'recursos', 'harness', 'agentes', 'ferreiro', 'missoes', 'comparar', 'seguranca', 'planos', 'perguntas', 'baixar'];

/** Menu fixo: transparente no topo, vira uma barra de vidro ao rolar; marca a seção visível; em telas menores abre uma folha. */
export default function Nav() {
  const [scrolled, setScrolled] = useState(false), [active, setActive] = useState('topo'), [open, setOpen] = useState(false);
  const toggle = useRef(null);
  const paused = useAnimPaused(), animLabel = paused ? 'Retomar animações' : 'Pausar animações';
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    const io = new IntersectionObserver((entries) => { for (const e of entries) if (e.isIntersecting) setActive(e.target.id); }, { rootMargin: '-45% 0px -50% 0px' });
    for (const id of WATCH) { const el = document.getElementById(id); if (el) io.observe(el); }
    return () => { window.removeEventListener('scroll', onScroll); io.disconnect(); };
  }, []);
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') { setOpen(false); toggle.current?.focus(); } };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);
  return (
    <header className="fixed inset-x-0 top-0 z-50 px-3 pt-3">
      <div className={`mx-auto flex h-14 max-w-[1200px] items-center gap-4 rounded-2xl border px-3 transition-colors duration-300 md:px-4 ${scrolled || open ? 'border-white/10 bg-ink-900/85 backdrop-blur-xl' : 'border-transparent'}`}>
        <Brand />
        <nav aria-label="Seções" className="hidden flex-1 justify-center xl:flex">
          <ul className="flex items-center gap-0.5">
            {LINKS.map((l) => (
              <li key={l.id}>
                <a href={`#${l.id}`} aria-current={active === l.id ? 'true' : undefined}
                  className={`block rounded-lg px-2.5 py-1.5 text-[14px] no-underline transition-colors ${active === l.id ? 'bg-white/[.07] text-fg' : 'text-fg-3 hover:text-fg'}`}>{l.label}</a>
              </li>
            ))}
          </ul>
        </nav>
        <div className="ml-auto flex items-center gap-2 xl:ml-0">
          <button type="button" aria-label={animLabel} title={animLabel} onClick={() => setAnimPaused(!paused)}
            className="grid size-11 place-items-center rounded-xl text-fg-3 hover:bg-white/[.05] hover:text-fg">
            <svg viewBox="0 0 24 24" className="size-[18px]" fill="currentColor" aria-hidden="true" focusable="false"><path d={paused ? 'M8 5v14l11-7z' : 'M7 5h3.5v14H7zM13.5 5H17v14h-3.5z'} /></svg>
          </button>
          <Button href="#baixar" size="sm" className="max-sm:hidden" onClick={announceDownloadPending}><Icon name="download" className="size-4" />Baixar</Button>
          <button ref={toggle} type="button" className="grid size-11 place-items-center rounded-xl text-fg-2 hover:bg-white/[.05] xl:hidden" aria-expanded={open} aria-controls={open ? 'menu-movel' : undefined} aria-label={open ? 'Fechar o menu' : 'Abrir o menu'} onClick={() => setOpen((v) => !v)}>
            <span className="relative block h-3 w-5" aria-hidden="true">
              <span className={`absolute left-0 h-0.5 w-5 rounded bg-current transition-all ${open ? 'top-1.5 rotate-45' : 'top-0'}`} />
              <span className={`absolute left-0 h-0.5 w-5 rounded bg-current transition-all ${open ? 'top-1.5 -rotate-45' : 'top-2.5'}`} />
            </span>
          </button>
        </div>
      </div>
      <AnimatePresence>
        {open && (
          <motion.nav id="menu-movel" aria-label="Seções" initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.18 }}
            className="panel mx-auto mt-2 max-h-[calc(100svh-90px)] max-w-[1200px] overflow-y-auto p-2 xl:hidden">
            <ul className="grid sm:grid-cols-2">
              {LINKS.map((l) => <li key={l.id}><a href={`#${l.id}`} onClick={() => setOpen(false)} className="block rounded-xl px-4 py-3 text-[15px] text-fg-2 no-underline hover:bg-white/[.05]">{l.label}</a></li>)}
              <li className="p-2 sm:col-span-2"><Button href="#baixar" className="w-full" onClick={() => { setOpen(false); announceDownloadPending(); }}><Icon name="download" className="size-4" />Baixar o FORGE</Button></li>
            </ul>
          </motion.nav>
        )}
      </AnimatePresence>
    </header>
  );
}
