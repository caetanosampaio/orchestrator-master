import React, { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { effortName, modelName } from '../../chat-view.js';
import { aiShortName } from '../../provider-catalog.js';
import { slotOptions } from '../../squads.js';
import { filterModels, popoverPlacement } from '../../bots-view.js';
import { nextIndex } from '../../workspace-menu.js';
import ProviderLogo from '../ProviderLogo.jsx';
import { BIcon } from './parts.jsx';

/**
 * Cérebro do bot num controle só (como o seletor de modelos do chat): o botão mostra o ícone da IA, o modelo e o esforço ("Claude Haiku 5.5 · Alto") e abre
 * um popover com a coluna de IAs à esquerda, a busca de modelos, a lista (marca no escolhido; "Padrão" deixa a CLI decidir) e o esforço no rodapé.
 * Teclado: setas e Home/End andam pela coluna, pelos modelos e pelo esforço; Enter escolhe; Esc fecha e devolve o foco; clicar fora fecha.
 * `options` = `options` cru de /api/team-templates (por IA); `onProvider(id)` e `onPick({ model } | { effort })` mudam o formulário.
 */
export default function BrainSelect({ draft, providers, options, onProvider, onPick }) {
  const list = useMemo(() => (providers?.length ? providers : [{ id: draft.provider, label: draft.provider }]), [providers, draft.provider]);
  const cur = list.find((p) => p.id === draft.provider) ?? { id: draft.provider, label: draft.provider };
  const opts = slotOptions(options, cur.id), ai = aiShortName(cur.id, cur.label);
  const [open, setOpen] = useState(false), [q, setQ] = useState(''), [pos, setPos] = useState(null);
  const box = useRef(null), btn = useRef(null), pop = useRef(null), search = useRef(null), uid = useId();
  const model = draft.model ? modelName(draft.model, opts) : '', effort = draft.effort ? effortName(draft.effort, opts) : '';
  const shown = filterModels(opts?.models ?? [], q, (m) => modelName(m.id, opts));
  const isOn = (m) => m.id === draft.model;
  const close = (focus = true) => { setOpen(false); setQ(''); if (focus) btn.current?.focus(); };

  const host = () => btn.current?.closest('.fx-app') ?? document.body; // o popover vai para o topo do app: um ancestral com transform/animação não o desloca
  useLayoutEffect(() => { // fixo na tela, dentro da janela (puro: popoverPlacement); estreito vira folha inferior
    if (!open) return;
    const p = popoverPlacement({ rect: btn.current.getBoundingClientRect(), vw: document.documentElement.clientWidth, vh: window.innerHeight });
    setPos({ left: p.left, width: p.width, ...(p.bottom !== undefined ? { bottom: p.bottom } : { top: p.top }), maxHeight: p.maxHeight, transformOrigin: p.sheet ? 'bottom center' : p.up ? 'bottom right' : 'top right' });
  }, [open]);
  useEffect(() => {
    if (!open) return undefined;
    const down = (e) => { if (!box.current?.contains(e.target) && !pop.current?.contains(e.target)) close(false); };
    document.addEventListener('mousedown', down, true);
    return () => document.removeEventListener('mousedown', down, true);
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const placed = pos !== null;
  useEffect(() => { if (open && placed) (search.current ?? pop.current?.querySelector('button'))?.focus(); }, [open, placed]); // só com o popover já posicionado (escondido não recebe foco)
  useEffect(() => { if (!open) setPos(null); }, [open]);

  const group = (sel) => [...(pop.current?.querySelectorAll(sel) ?? [])];
  const move = (sel, e) => { // setas dentro de um grupo; devolve true se tratou a tecla
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) return false;
    const els = group(sel), n = nextIndex(els.indexOf(document.activeElement), els.length, e.key);
    e.preventDefault(); if (n >= 0) els[n].focus(); return true;
  };
  const onKey = (e) => {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); return; }
    const t = e.target;
    if (t === search.current) { if (e.key === 'ArrowDown') { e.preventDefault(); group('[data-m]')[0]?.focus(); } return; }
    if (t.closest('[data-col]')) { move('[data-col] button', e); return; }
    if (t.closest('[data-models]')) { if (e.key === 'ArrowUp' && t === group('[data-m]')[0]) { e.preventDefault(); search.current?.focus(); } else move('[data-m]', e); return; }
    if (t.closest('[data-eff]') && ['ArrowRight', 'ArrowLeft'].includes(e.key)) move('[data-eff] button', { ...e, key: e.key === 'ArrowRight' ? 'ArrowDown' : 'ArrowUp', preventDefault: () => e.preventDefault() });
  };
  const label = model || ai;
  return (
    <div className="bt-brain" ref={box}>
      <button type="button" ref={btn} className="bt-lrow bt-brain-btn" aria-haspopup="dialog" aria-expanded={open} aria-controls={open ? uid : undefined} onClick={() => (open ? close(false) : setOpen(true))}>
        <BIcon name="cpu" size={18} /><span className="bt-lrow-n">Modelo</span>
        <span className="bt-brain-val"><ProviderLogo id={cur.id} size={16} /><b>{label}</b>{effort && <i>· {effort}</i>}</span><BIcon name="chevronDown" size={14} />
      </button>
      {open && createPortal(
        <div className="bt-pop" id={uid} ref={pop} role="dialog" aria-label="IA, modelo e esforço" style={pos ?? { visibility: 'hidden' }} onKeyDown={onKey}>
          <div className="bt-pop-col" data-col role="radiogroup" aria-label="IA">
            {list.map((p) => <button key={p.id} type="button" role="radio" aria-checked={p.id === cur.id} className={p.id === cur.id ? 'on' : ''} title={aiShortName(p.id, p.label)} aria-label={aiShortName(p.id, p.label)} onClick={() => onProvider(p.id)}><ProviderLogo id={p.id} size={18} /></button>)}
          </div>
          <div className="bt-pop-main">
            <h4>{ai}</h4>
            {opts?.models?.length > 0 && <input ref={search} type="search" className="bt-pop-q" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar modelos" aria-label="Buscar modelos" autoComplete="off" spellCheck="false" />}
            <div className="bt-pop-list" data-models role="listbox" aria-label="Modelos">
              {!opts && <p className="bt-pop-n">Esta IA usa o modelo padrão dela; o servidor não informou outros.</p>}
              {opts?.models?.length > 0 && !q && <button type="button" role="option" aria-selected={!draft.model} data-m className={!draft.model ? 'on' : ''} onClick={() => { onPick({ model: '' }); close(); }}><span className="bt-radio" aria-hidden="true">{!draft.model && <BIcon name="check" size={13} />}</span>Padrão<small>a IA decide</small></button>}
              {shown.map((m) => <button key={m.id} type="button" role="option" aria-selected={isOn(m)} data-m className={isOn(m) ? 'on' : ''} onClick={() => { onPick({ model: m.id }); close(); }}><span className="bt-radio" aria-hidden="true">{isOn(m) && <BIcon name="check" size={13} />}</span>{modelName(m.id, opts)}</button>)}
              {opts?.models?.length > 0 && shown.length === 0 && <p className="bt-pop-n">Nenhum modelo para “{q}”.</p>}
            </div>
            {opts?.efforts?.length > 0 && (
              <div className="bt-pop-eff" data-eff role="radiogroup" aria-label="Esforço">
                <span>Esforço</span>
                <div>{[{ id: '', label: 'Padrão' }, ...opts.efforts].map((x) => <button key={x.id} type="button" role="radio" aria-checked={(draft.effort || '') === x.id} className={(draft.effort || '') === x.id ? 'on' : ''} onClick={() => onPick({ effort: x.id })}>{x.id ? effortName(x.id, opts) : 'Padrão'}</button>)}</div>
              </div>
            )}
          </div>
        </div>, host())}
    </div>
  );
}
