import React, { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { botRows, flipDeltas, enteredIds } from '../../bots-view.js';
import { Icon } from '../ui.jsx';
import { BIcon, BotBoneco } from './parts.jsx';

/** Lista de bots à esquerda: busca, "novo", e uma linha por bot (boneco, nome, última mensagem, data). Botão direito ou "…" abre o menu. */
export default function BotList({ bots, selectedId, creating, loading, leavingId = null, showHidden, onToggleHidden, onSelect, onCreate, onMenu }) {
  const [query, setQuery] = useState('');
  const rows = useMemo(() => botRows(bots, { query }), [bots, query]);
  const ulRef = useRef(null), tops = useRef({}), ids = useRef(null);
  const entered = enteredIds(ids.current, rows.map((r) => r.id));
  const key = rows.map((r) => r.id).join('|');
  useLayoutEffect(() => { // FLIP: o que mudou de lugar (fixar/desafixar, nova ordem) desliza da posição antiga para a nova
    const ul = ulRef.current, next = {};
    ul?.querySelectorAll('[data-bid]').forEach((el) => { next[el.dataset.bid] = el.offsetTop; });
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches || document.documentElement.dataset.motion === 'reduced';
    if (!reduced) for (const { id, dy } of flipDeltas(tops.current, next)) {
      const el = ul.querySelector(`[data-bid="${id}"]`); if (!el) continue;
      el.style.transition = 'none'; el.style.transform = `translateY(${dy}px)`; el.getBoundingClientRect();
      requestAnimationFrame(() => { el.style.transition = ''; el.style.transform = ''; });
    }
    tops.current = next; ids.current = rows.map((r) => r.id);
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  const open = (e, id) => { e.preventDefault(); const r = e.currentTarget.getBoundingClientRect(); onMenu(id, { x: e.clientX || r.right - 8, y: e.clientY || r.bottom, opener: e.currentTarget }); };
  return (
    <aside className="bt-list" aria-label="Agentes">
      <div className="bt-list-top">
        <label className="bt-search"><Icon name="search" size={16} /><span className="sr">Buscar agentes</span>
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => { if (e.key === 'Escape' && query) { e.preventDefault(); setQuery(''); } }} placeholder="Buscar" autoComplete="off" spellCheck="false" />
        </label>
        <button type="button" className={`fx-ibtn${showHidden ? ' on' : ''}`} onClick={onToggleHidden} aria-pressed={showHidden} aria-label="Mostrar agentes ocultos" title={showHidden ? 'Ocultos aparecem na lista' : 'Mostrar agentes ocultos'}><BIcon name="eye" size={18} /></button>
        <button type="button" className="fx-ibtn" onClick={onCreate} aria-label="Novo agente" title="Novo agente"><Icon name="plus" size={18} /></button>
      </div>
      {loading ? <ul className="bt-rows" role="status" aria-label="Carregando agentes">{[0, 1, 2].map((i) => <li key={i} className="bt-skel" style={{ '--i': i }}><i /><span><b /><b /></span></li>)}</ul>
        : bots.length === 0 ? <div className="bt-note"><p>Nenhum agente ainda.</p><button type="button" className="fx-link" onClick={onCreate}>Criar o primeiro</button></div>
        : rows.length === 0 ? <p className="bt-note">Nada encontrado para “{query}”.</p>
        : (
          <ul className="bt-rows" ref={ulRef}>
            {rows.map((r) => (
              <li key={r.id} data-bid={r.id} className={`bt-row-li${r.id === selectedId && !creating ? ' on' : ''}${r.hidden ? ' is-hidden' : ''}${entered.includes(r.id) ? ' is-new' : ''}${r.id === leavingId ? ' is-leaving' : ''}`} onContextMenu={(e) => open(e, r.id)}>
                <button type="button" className="bt-item" onClick={() => onSelect(r.id)} aria-current={r.id === selectedId && !creating ? 'true' : undefined}
                  aria-label={`${r.name}${r.unread ? ', não lido' : ''}${r.pinned ? ', fixado' : ''}${r.muted ? ', silenciado' : ''}${r.hidden ? ', oculto' : ''}`}>
                  <BotBoneco cast={r.cast} color={r.color} size={38} />
                  <span className="bt-item-main">
                    <span className="bt-item-head"><b>{r.name}</b>{r.pinned && <BIcon name="pin" size={14} />}{r.muted && <BIcon name="bell" size={14} />}<time>{r.date}</time></span>
                    <span className="bt-item-sub">{r.preview}</span>
                  </span>
                  {r.unread && <i className="bt-unread" aria-hidden="true" />}
                </button>
                <button type="button" className="fx-ibtn sm bt-more" onClick={(e) => open(e, r.id)} aria-haspopup="menu" aria-label={`Ações de ${r.name}`} title="Ações (ou botão direito)"><Icon name="more" size={18} /></button>
              </li>
            ))}
          </ul>
        )}
    </aside>
  );
}
