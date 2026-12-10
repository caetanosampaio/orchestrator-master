import React, { useEffect, useRef, useState } from 'react';
import { LIMITS, draftFromBot, validateDraft, patchBody, withBrainPick, withProvider, saveLabel, showSaveBar, PANEL_GROUPS, SCREENS, instructionsSummary, usageSummary, foldersSummary, routinesRowValue, permissionLabel } from '../../bots-view.js';
import { Icon } from '../ui.jsx';
import { AvatarPicker, BIcon, BotBoneco, GrowText } from './parts.jsx';
import BrainSelect from './BrainSelect.jsx';
import PermissionsSection from './PermissionsSection.jsx';
import FoldersSection from './FoldersSection.jsx';
import RoutinesSection from './RoutinesSection.jsx';
import UsageSection from './UsageSection.jsx';

/**
 * Painel de edição do bot (direita): boneco e cor, Nome, Título, Descrição e Cérebro (IA, modelo e esforço). Só salva o que mudou (PATCH);
 * "Descartar" volta ao salvo. A chave do componente é o id do bot: trocar de bot reinicia o formulário.
 */
export default function BotPanel({ bot, providers, options, workspaces = [], onSave, onReload, onClose, onDirty = null, apiRef = null, hop = false }) {
  const [d, setD] = useState(() => draftFromBot(bot)), [open, setOpen] = useState(false), [busy, setBusy] = useState(false), [err, setErr] = useState(''), [shown, setShown] = useState(false);
  const [justSaved, setJustSaved] = useState(false), timer = useRef(0), [screen, setScreen] = useState(null);
  const body = patchBody(bot, d), v = validateDraft(d), set = (p) => setD((x) => ({ ...x, ...p })), dirty = body !== null;
  useEffect(() => () => clearTimeout(timer.current), []);
  /** Grava o que mudou; devolve true se deu certo (ou se não havia nada a gravar). */
  const doSave = async () => {
    setShown(true); setErr('');
    if (!body) return true;
    if (!v.ok || busy) return false;
    setBusy(true);
    try { await onSave(body); setShown(false); setJustSaved(true); clearTimeout(timer.current); timer.current = setTimeout(() => setJustSaved(false), 1200); return true; }
    catch (x) { setErr(x?.message || 'Não foi possível salvar.'); return false; } finally { setBusy(false); }
  };
  const discard = () => { setD(draftFromBot(bot)); setShown(false); setErr(''); setOpen(false); };
  const save = (e) => { e.preventDefault(); doSave(); };
  const live = useRef({}); live.current = { doSave, discard };
  useEffect(() => { onDirty?.(dirty); }, [dirty]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (apiRef) apiRef.current = { save: () => live.current.doSave(), discard: () => live.current.discard() }; return () => { if (apiRef) apiRef.current = null; onDirty?.(false); }; }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const onKey = (e) => {
    if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 's') { e.preventDefault(); doSave(); return; }
    if (e.key === 'Escape' && !e.defaultPrevented) { if (open) { e.stopPropagation(); setOpen(false); } else if (screen) { e.stopPropagation(); setScreen(null); } else if (dirty && !busy) { e.stopPropagation(); discard(); } }
  };
  const bad = (k) => (shown && v.errors[k] ? v.errors[k] : '');
  const value = (id) => ({ instructions: instructionsSummary(d.instructions), routines: routinesRowValue(bot.routines), usage: usageSummary(bot.usage), permissions: permissionLabel(bot.permission), folders: foldersSummary(bot.folders) })[id];
  const ICON = { instructions: 'doc', routines: 'clock', usage: 'gauge', permissions: 'shield', folders: 'folder' };
  const cur = screen ? SCREENS[screen] : null;
  return (
    <aside className="bt-panel" aria-label={`Editar ${bot.name}`} onKeyDown={onKey}>
      {screen && (
        <div className="bt-panel-top">
          <button type="button" className="bt-backrow" onClick={() => setScreen(null)} aria-label="Voltar ao agente"><Icon name="chevronLeft" size={18} />Voltar</button>
        </div>
      )}
      {!screen && <div className="bt-panel-top"><button type="button" className="fx-ibtn bt-back" onClick={onClose} aria-label="Voltar à lista" title="Voltar à lista"><Icon name="chevronLeft" size={18} /></button></div>}
      {!screen && (
        <div className="bt-screen" key="main">
          <form id="bt-pf" onSubmit={save} noValidate>
            <div className="bt-panel-av">
              <button type="button" className="bt-av-btn" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-label="Trocar boneco e cor" title="Trocar boneco e cor"><BotBoneco cast={d.cast} color={d.color} size={64} live hop={hop} /><span className="bt-av-edit"><Icon name="pencil" size={13} /></span></button>
              {open && <AvatarPicker cast={d.cast} color={d.color} size={26} cols={6} onCast={(cast) => set({ cast })} onColor={(color) => set({ color })} />}
            </div>
            <label className="bt-field"><span>Nome</span>
              <input type="text" value={d.name} onChange={(e) => set({ name: e.target.value })} aria-invalid={!!bad('name')} />
              {bad('name') && <small className="bt-err" role="alert">{bad('name')}</small>}
            </label>
            <label className="bt-field"><span>Título</span>
              <input type="text" value={d.title} onChange={(e) => set({ title: e.target.value })} placeholder="Descreva o que seu agente faz" aria-invalid={!!bad('title')} />
              {bad('title') && <small className="bt-err" role="alert">{bad('title')}</small>}
            </label>
            <label className="bt-field"><span>Descrição</span>
              <GrowText min={96} value={d.description} onChange={(e) => set({ description: e.target.value })} placeholder="Quem é este agente e qual é o papel dele." aria-invalid={!!bad('description')} />
              <small className="bt-count">{d.description.length}/{LIMITS.description}</small>
              {bad('description') && <small className="bt-err" role="alert">{bad('description')}</small>}
            </label>
            {bad('instructions') && <small className="bt-err" role="alert">{bad('instructions')}</small>}
            <h3 className="bt-h">Cérebro</h3>
            <div className="bt-group"><BrainSelect draft={d} providers={providers} options={options} onProvider={(p) => setD((x) => withProvider(x, p))} onPick={(p) => setD((x) => withBrainPick(x, p))} /></div>
          </form>
          {PANEL_GROUPS.filter((g) => g.rows.length).map((g) => (
            <div key={g.id}>
              <h3 className="bt-h">{g.title}</h3>
              <div className="bt-group">
                {g.rows.map((id) => (
                  <button key={id} type="button" className="bt-lrow" onClick={() => setScreen(id)} aria-label={`${SCREENS[id].title}: ${value(id)}`}>
                    <BIcon name={ICON[id]} size={18} /><span className="bt-lrow-n">{SCREENS[id].title}</span><span className="bt-brain-val"><b>{value(id)}</b></span><BIcon name="chevR" size={14} />
                  </button>
                ))}
              </div>
            </div>
          ))}
          {err && <p className="bt-err" role="alert">{err}</p>}
        </div>
      )}
      {screen && (
        <div className="bt-screen" key={screen}>
          <h2 className="bt-sub-t">{cur.title}</h2>
          <p className="bt-sub-d">{cur.text}</p>
          {screen === 'instructions' && (
            <label className="bt-field"><span className="sr">Instruções</span>
              <GrowText min={220} max={420} value={d.instructions} onChange={(e) => set({ instructions: e.target.value })} placeholder="Ex.: responda sempre em português, seja breve e nunca envie nada sem eu aprovar." aria-invalid={!!bad('instructions')} data-autofocus />
              <small className="bt-count">{d.instructions.length}/{LIMITS.instructions}</small>
              {bad('instructions') && <small className="bt-err" role="alert">{bad('instructions')}</small>}
              {err && <p className="bt-err" role="alert">{err}</p>}
            </label>
          )}
          {screen === 'permissions' && <PermissionsSection bot={bot} onPatch={onSave} />}
          {screen === 'folders' && <FoldersSection bot={bot} workspaces={workspaces} onPatch={onSave} />}
          {screen === 'routines' && <RoutinesSection bot={bot} onReload={onReload} />}
          {screen === 'usage' && <UsageSection bot={bot} />}
        </div>
      )}
      <div className="bt-bar-wrap">
        {showSaveBar({ dirty, busy, justSaved }) && (
          <div className={`bt-bar${justSaved && !dirty ? ' done' : ''}`} role="group" aria-label="Salvar alterações">
            <button type="button" className="btn ghost" disabled={!dirty || busy} onClick={discard}>Descartar</button>
            <button type="button" onClick={doSave} className="btn primary" disabled={(!dirty && !justSaved) || busy} aria-live="polite">{saveLabel({ busy, justSaved: justSaved && !dirty })}</button>
          </div>
        )}
      </div>
    </aside>
  );
}
