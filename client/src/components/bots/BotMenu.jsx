import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { menuItems } from '../../bots-view.js';
import { nextIndex } from '../../workspace-menu.js';
import { BIcon } from './parts.jsx';

/**
 * Menu do bot (botão "…" ou botão direito): fixar, não lido, silenciar, editar, duplicar, ocultar, excluir.
 * `at` = { x, y } na tela; o menu se ajusta para caber. Esc, clique fora ou escolher um item fecham; setas navegam; o foco volta a `opener`.
 */
export default function BotMenu({ bot, at, opener = null, onPick, onClose }) {
  const box = useRef(null), [pos, setPos] = useState({ left: at.x, top: at.y });
  const items = menuItems(bot);
  useLayoutEffect(() => {
    const r = box.current?.getBoundingClientRect(); if (!r) return;
    setPos({ left: Math.max(8, Math.min(at.x, window.innerWidth - r.width - 8)), top: Math.max(8, Math.min(at.y, window.innerHeight - r.height - 8)) });
  }, [at.x, at.y]);
  const closeRef = useRef(onClose); closeRef.current = onClose;
  useEffect(() => {
    box.current?.querySelector('button')?.focus();
    const down = (e) => { if (!box.current?.contains(e.target)) closeRef.current(false); };
    document.addEventListener('mousedown', down, true);
    return () => { document.removeEventListener('mousedown', down, true); if (opener && document.contains(opener)) opener.focus?.(); };
  }, [opener]);
  const key = (e) => {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); onClose(true); return; }
    if (e.key === 'Tab') { onClose(true); return; }
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) return;
    const els = [...box.current.querySelectorAll('button')], n = nextIndex(els.indexOf(document.activeElement), els.length, e.key);
    e.preventDefault(); if (n >= 0) els[n].focus();
  };
  return (
    <div ref={box} className="bt-menu" role="menu" aria-label={`Ações de ${bot.name}`} style={pos} onKeyDown={key}>
      {items.map((it) => (
        <React.Fragment key={it.id}>
          {it.kind === 'danger' && <hr />}
          <button type="button" role="menuitem" className={it.kind === 'danger' ? 'danger' : ''} onClick={() => onPick(it)}><BIcon name={it.icon} size={14} />{it.label}</button>
        </React.Fragment>
      ))}
    </div>
  );
}
