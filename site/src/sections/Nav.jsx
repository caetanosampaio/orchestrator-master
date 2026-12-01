import React, { useEffect, useState } from 'react';
import { Brand, Icon } from '../components/ui/Icon.jsx';
import Button from '../components/ui/Button.jsx';
import { NAV, PLANOS } from '../data.js';
import { announceDownloadPending } from '../components/ui/DownloadButtons.jsx';

const LINKS = NAV.filter((l) => !l.plans || PLANOS.length);
/** As seções observadas para marcar a atual no menu (as que não têm link também contam, para o destaque sair). */
const WATCH = ['topo', 'como-funciona', 'cockpit', 'tarefas', 'recursos', 'harness', 'agentes', 'ferreiro', 'missoes', 'comparar', 'seguranca', 'planos', 'perguntas', 'baixar'];

/** Placa fixa no alto: transparente sobre o céu do topo, vira uma tábua ao rolar; marca o capítulo visível; no celular abre uma folha. */
export default function Nav() {
  const [scrolled, setScrolled] = useState(false), [active, setActive] = useState('topo'), [open, setOpen] = useState(false);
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
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);
  return (
    <header className="fixed inset-x-0 top-0 z-50 px-2 pt-2 sm:px-4 sm:pt-3">
      <div className={`mx-auto flex h-16 max-w-[1360px] items-center gap-4 px-3 md:px-4 ${scrolled || open ? 'panel' : ''}`}>
        <Brand />
        <nav aria-label="Seções" className="hidden flex-1 justify-center lg:flex">
          <ul className="flex items-center">
            {LINKS.map((l) => <li key={l.id}><a href={`#${l.id}`} aria-current={active === l.id ? 'true' : undefined} className={`block px-2.5 py-2 font-pixel xl:px-3 text-[24px] no-underline ${active === l.id ? 'text-ember-300 underline decoration-[3px] underline-offset-[7px]' : 'text-fg hover:text-ember-300'} ${scrolled ? '' : 't-soft'}`}>{l.label}</a></li>)}
          </ul>
        </nav>
        <div className="ml-auto flex items-center gap-2 lg:ml-0">
          <Button href="#baixar" size="sm" className="max-sm:hidden" onClick={announceDownloadPending}><Icon name="download" className="size-4" />Baixar</Button>
          <button type="button" className="grid size-11 place-items-center text-fg lg:hidden" aria-expanded={open} aria-controls="menu-movel" aria-label={open ? 'Fechar o menu' : 'Abrir o menu'} onClick={() => setOpen((v) => !v)}>
            <span className="grid gap-[5px]" aria-hidden="true">{[0, 1, 2].map((i) => <i key={i} className={`block h-1 bg-current ${open && i === 1 ? 'w-4' : 'w-7'}`} />)}</span>
          </button>
        </div>
      </div>
      {open && (
        <nav id="menu-movel" aria-label="Seções" className="panel mt-3 p-3 lg:hidden">
          <ul className="grid">
            {LINKS.map((l) => <li key={l.id}><a href={`#${l.id}`} onClick={() => setOpen(false)} className="block px-4 py-3 font-pixel text-[27px] text-fg no-underline hover:bg-[#2c2258]">{l.label}</a></li>)}
            <li className="p-2"><Button href="#baixar" className="w-[calc(100%-6px)]" onClick={() => { setOpen(false); announceDownloadPending(); }}><Icon name="download" className="size-4" />Baixar o FORGE</Button></li>
          </ul>
        </nav>
      )}
    </header>
  );
}
