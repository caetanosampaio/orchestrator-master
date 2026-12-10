import React, { useState } from 'react';
import { SUGGESTIONS, LIMITS, newDraft, applySuggestion, validateDraft, createBody, withBrainPick, withProvider } from '../../bots-view.js';
import { slotOptions } from '../../squads.js';
import { AvatarPicker, BotBoneco, BrainPicker } from './parts.jsx';

/**
 * Criar bot: boneco grande, grade de cores, fila do elenco, nome, "em que ajudar", modelo e esforço (o seletor do chat) e, embaixo, sugestões prontas.
 * `onCreate(body)` devolve uma promessa; o erro do servidor aparece sob o botão e o formulário fica como está.
 */
export default function BotCreate({ providers, options, defaultProvider, onCreate, onCancel, canCancel }) {
  const [d, setD] = useState(() => newDraft({ provider: defaultProvider })), [busy, setBusy] = useState(false), [err, setErr] = useState(''), [shown, setShown] = useState(false);
  const v = validateDraft(d, { create: true }), set = (p) => setD((x) => ({ ...x, ...p }));
  const submit = async (e) => {
    e.preventDefault(); setShown(true); setErr('');
    if (!v.ok || busy) return;
    setBusy(true);
    try { await onCreate(createBody(d)); } catch (x) { setErr(x?.message || 'Não foi possível criar o agente.'); } finally { setBusy(false); }
  };
  const bad = (k) => (shown && v.errors[k] ? v.errors[k] : '');
  return (
    <div className="bt-create">
      <form className="bt-create-form" onSubmit={submit} noValidate aria-label="Novo agente">
        <BotBoneco cast={d.cast} color={d.color} size={84} />
        <AvatarPicker cast={d.cast} color={d.color} onCast={(cast) => set({ cast })} onColor={(color) => set({ color })} />
        <label className="bt-field"><span>Nome <em aria-hidden="true">*</em></span>
          <input type="text" value={d.name} maxLength={LIMITS.name + 20} onChange={(e) => set({ name: e.target.value })} placeholder="Novo agente" aria-invalid={!!bad('name')} aria-describedby={bad('name') ? 'bt-e-name' : undefined} data-autofocus autoFocus />
          {bad('name') && <small id="bt-e-name" className="bt-err" role="alert">{bad('name')}</small>}
        </label>
        <label className="bt-field"><span>Em que este agente deve ajudar? <em aria-hidden="true">*</em></span>
          <textarea rows={3} value={d.description} onChange={(e) => set({ description: e.target.value })} placeholder="Planejar viagens, comparar opções ou ajudar no trabalho diário." aria-invalid={!!bad('description')} aria-describedby={bad('description') ? 'bt-e-desc' : undefined} />
          {bad('description') && <small id="bt-e-desc" className="bt-err" role="alert">{bad('description')}</small>}
        </label>
        <BrainPicker draft={d} providers={providers} options={slotOptions(options, d.provider)} onProvider={(p) => setD((x) => withProvider(x, p))} onPick={(p) => setD((x) => withBrainPick(x, p))} />
        {err && <p className="bt-err" role="alert">{err}</p>}
        <div className="bt-actions">
          {canCancel && <button type="button" className="btn ghost" onClick={onCancel}>Cancelar</button>}
          <button type="submit" className="btn primary" disabled={busy}>{busy ? 'Criando…' : 'Criar agente'}</button>
        </div>
      </form>
      <section className="bt-sugs" aria-label="Sugestões">
        <h3>Sugestões</h3>
        <ul>
          {SUGGESTIONS.map((s) => (
            <li key={s.id}><button type="button" className="bt-sug" onClick={() => setD((x) => applySuggestion(x, s))}>
              <BotBoneco cast={s.cast} color={s.color} size={34} />
              <span><b>{s.name}</b><small>{s.description}</small></span>
            </button></li>
          ))}
        </ul>
      </section>
    </div>
  );
}
