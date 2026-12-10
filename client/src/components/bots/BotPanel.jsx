import React, { useState } from 'react';
import { LIMITS, draftFromBot, validateDraft, patchBody, withBrainPick, withProvider } from '../../bots-view.js';
import { Icon } from '../ui.jsx';
import { AvatarPicker, BotBoneco, GrowText } from './parts.jsx';
import BrainSelect from './BrainSelect.jsx';
import PermissionsSection from './PermissionsSection.jsx';
import FoldersSection from './FoldersSection.jsx';
import RoutinesSection from './RoutinesSection.jsx';
import UsageSection from './UsageSection.jsx';

/**
 * Painel de edição do bot (direita): boneco e cor, Nome, Título, Descrição e Cérebro (IA, modelo e esforço). Só salva o que mudou (PATCH);
 * "Descartar" volta ao salvo. A chave do componente é o id do bot: trocar de bot reinicia o formulário.
 */
export default function BotPanel({ bot, providers, options, workspaces = [], onSave, onReload, onMenu, onClose }) {
  const [d, setD] = useState(() => draftFromBot(bot)), [open, setOpen] = useState(false), [busy, setBusy] = useState(false), [err, setErr] = useState(''), [shown, setShown] = useState(false);
  const body = patchBody(bot, d), v = validateDraft(d), set = (p) => setD((x) => ({ ...x, ...p }));
  const save = async (e) => {
    e.preventDefault(); setShown(true); setErr('');
    if (!body || !v.ok || busy) return;
    setBusy(true);
    try { await onSave(body); setShown(false); } catch (x) { setErr(x?.message || 'Não foi possível salvar.'); } finally { setBusy(false); }
  };
  const bad = (k) => (shown && v.errors[k] ? v.errors[k] : '');
  return (
    <aside className="bt-panel" aria-label={`Editar ${bot.name}`}>
      <div className="bt-panel-top">
        <button type="button" className="fx-ibtn bt-back" onClick={onClose} aria-label="Voltar à lista" title="Voltar à lista"><Icon name="chevronLeft" size={18} /></button>
        <span className="grow" />
        <button type="button" className="fx-ibtn" onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); onMenu({ x: r.right - 8, y: r.bottom + 4, opener: e.currentTarget }); }} aria-haspopup="menu" aria-label="Ações do agente" title="Ações"><Icon name="more" size={18} /></button>
      </div>
      <form onSubmit={save} noValidate>
        <div className="bt-panel-av">
          <button type="button" className="bt-av-btn" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-label="Trocar boneco e cor" title="Trocar boneco e cor"><BotBoneco cast={d.cast} color={d.color} size={64} /><span className="bt-av-edit"><Icon name="pencil" size={13} /></span></button>
          {open && <AvatarPicker cast={d.cast} color={d.color} size={26} onCast={(cast) => set({ cast })} onColor={(color) => set({ color })} />}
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
        <label className="bt-field"><span>Instruções</span>
          <GrowText min={88} value={d.instructions} onChange={(e) => set({ instructions: e.target.value })} placeholder="Regras, tom de voz e o que o agente nunca deve fazer." aria-invalid={!!bad('instructions')} />
          <small className="bt-count">{d.instructions.length}/{LIMITS.instructions}</small>
          {bad('instructions') && <small className="bt-err" role="alert">{bad('instructions')}</small>}
        </label>
        <h3 className="bt-h">Cérebro</h3>
        <BrainSelect draft={d} providers={providers} options={options} onProvider={(p) => setD((x) => withProvider(x, p))} onPick={(p) => setD((x) => withBrainPick(x, p))} />
        {err && <p className="bt-err" role="alert">{err}</p>}
        <div className="bt-actions">
          <button type="button" className="btn ghost" disabled={!body || busy} onClick={() => { setD(draftFromBot(bot)); setShown(false); setErr(''); }}>Descartar</button>
          <button type="submit" className="btn primary" disabled={!body || busy}>{busy ? 'Salvando…' : 'Salvar'}</button>
        </div>
      </form>
      <PermissionsSection bot={bot} onPatch={onSave} />
      <FoldersSection bot={bot} workspaces={workspaces} onPatch={onSave} />
      <RoutinesSection bot={bot} onReload={onReload} />
      <UsageSection bot={bot} />
    </aside>
  );
}
