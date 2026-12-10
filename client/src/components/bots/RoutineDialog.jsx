import React, { useState } from 'react';
import { SCHEDULE_KINDS, WEEKDAYS, CRON_EXAMPLES, emptyRoutineDraft, draftFromRoutine, toggleDay, validateRoutineDraft, routineBody, describeSchedule, scheduleOf } from '../../bots-view.js';
import Dialog from '../Dialog.jsx';
import { GrowText } from './parts.jsx';

/** Criar ou editar uma rotina: título, o que fazer, tipo de horário e os campos de cada tipo. O erro do servidor aparece no campo (ou, sem campo, embaixo). */
export default function RoutineDialog({ routine = null, onSave, onClose }) {
  const [d, setD] = useState(() => (routine ? draftFromRoutine(routine) : emptyRoutineDraft())), [busy, setBusy] = useState(false), [shown, setShown] = useState(false), [srv, setSrv] = useState({ field: '', text: '' });
  const v = validateRoutineDraft(d), set = (p) => { setD((x) => ({ ...x, ...p })); setSrv({ field: '', text: '' }); };
  const err = (k) => (shown && v.errors[k]) || (srv.field === k ? srv.text : '');
  const submit = async (e) => {
    e.preventDefault(); setShown(true);
    if (!v.ok || busy) return;
    setBusy(true);
    try { await onSave(routineBody(d)); }
    catch (x) {
      const m = x?.message || 'Não foi possível salvar a rotina.', low = m.toLowerCase();
      const field = low.includes('título') || low.includes('title') ? 'title' : low.includes('prompt') ? 'prompt' : low.includes('cron') || low.includes('expr') ? 'expr' : low.includes('horário') || low.includes('time') ? 'time' : low.includes('everyhours') || low.includes('horas') ? 'everyHours' : low.includes('dayofmonth') || low.includes('dia do mês') ? 'dayOfMonth' : low.includes('days') || low.includes('dias') ? 'days' : '';
      setSrv({ field: field && field !== '' ? field : 'form', text: m });
    } finally { setBusy(false); }
  };
  const k = d.kind;
  const E = ({ f }) => (err(f) ? <small className="bt-err" id={`bt-r-${f}`} role="alert">{err(f)}</small> : null);
  return (
    <Dialog title={routine ? 'Editar rotina' : 'Nova rotina'} onClose={() => { if (!busy) onClose(); }} id="bt-rt">
      <form className="bt-rform" onSubmit={submit} noValidate>
        <label className="bt-field"><span>Título</span><input type="text" value={d.title} onChange={(e) => set({ title: e.target.value })} data-autofocus aria-invalid={!!err('title')} aria-describedby={err('title') ? 'bt-r-title' : undefined} placeholder="Resumo diário do mercado" /><E f="title" /></label>
        <label className="bt-field"><span>O que o agente deve fazer</span><GrowText min={72} max={200} value={d.prompt} onChange={(e) => set({ prompt: e.target.value })} aria-invalid={!!err('prompt')} aria-describedby={err('prompt') ? 'bt-r-prompt' : undefined} placeholder="Pesquise as novidades do dia e me mande um resumo curto." /><E f="prompt" /></label>
        <div className="bt-field" role="group" aria-label="Quando rodar">
          <span>Quando rodar</span>
          <div className="bt-seg" role="radiogroup" aria-label="Tipo de horário">
            {SCHEDULE_KINDS.map((x) => <button key={x.id} type="button" role="radio" aria-checked={k === x.id} className={k === x.id ? 'on' : ''} onClick={() => set({ kind: x.id })}>{x.label}</button>)}
          </div>
          {k === 'interval' && <label className="bt-inline">A cada <input type="number" min="1" max="168" step="1" value={d.everyHours} onChange={(e) => set({ everyHours: e.target.value })} aria-label="Horas" aria-invalid={!!err('everyHours')} /> horas</label>}
          {k === 'interval' && <E f="everyHours" />}
          {k === 'weekly' && (
            <div className="bt-days" role="group" aria-label="Dias da semana">
              {WEEKDAYS.map((w) => <button key={w.n} type="button" aria-pressed={d.days.includes(w.n)} className={d.days.includes(w.n) ? 'on' : ''} title={w.long} onClick={() => set({ days: toggleDay(d.days, w.n) })}>{w.short}</button>)}
            </div>
          )}
          {k === 'weekly' && <E f="days" />}
          {k === 'monthly' && (
            <label className="bt-inline">Todo dia
              <input type="text" inputMode="numeric" value={d.dayOfMonth === 'last' ? '' : d.dayOfMonth} disabled={d.dayOfMonth === 'last'} onChange={(e) => set({ dayOfMonth: e.target.value })} aria-label="Dia do mês (1 a 28)" aria-invalid={!!err('dayOfMonth')} />
              <span className="bt-check"><input type="checkbox" checked={d.dayOfMonth === 'last'} onChange={(e) => set({ dayOfMonth: e.target.checked ? 'last' : '1' })} /> último dia do mês</span>
            </label>
          )}
          {k === 'monthly' && <E f="dayOfMonth" />}
          {['daily', 'weekly', 'monthly'].includes(k) && <label className="bt-inline">às <input type="time" value={d.time} onChange={(e) => set({ time: e.target.value })} aria-label="Horário" aria-invalid={!!err('time')} /></label>}
          {['daily', 'weekly', 'monthly'].includes(k) && <E f="time" />}
          {k === 'cron' && (
            <>
              <input type="text" className="mono" value={d.expr} onChange={(e) => set({ expr: e.target.value })} aria-label="Expressão cron" aria-invalid={!!err('expr')} spellCheck="false" autoComplete="off" />
              <small className="bt-hint">Cinco campos: minuto, hora, dia do mês, mês e dia da semana.</small>
              <ul className="bt-ex">{CRON_EXAMPLES.map((x) => <li key={x.expr}><button type="button" onClick={() => set({ expr: x.expr })}><code>{x.expr}</code> {x.text}</button></li>)}</ul>
              <E f="expr" />
            </>
          )}
          {!['everyHours', 'time', 'days', 'dayOfMonth', 'expr'].some((e) => v.errors[e]) && <small className="bt-hint">{describeSchedule(scheduleOf(d))}</small>}
        </div>
        <label className="bt-check bt-onoff"><input type="checkbox" checked={d.enabled} onChange={(e) => set({ enabled: e.target.checked })} /> Rotina ligada</label>
        {srv.field === 'form' && <p className="bt-err" role="alert">{srv.text}</p>}
        <div className="bt-actions">
          <button type="button" className="btn ghost" onClick={onClose} disabled={busy}>Cancelar</button>
          <button type="submit" className="btn primary" disabled={busy}>{busy ? 'Salvando…' : routine ? 'Salvar' : 'Criar rotina'}</button>
        </div>
      </form>
    </Dialog>
  );
}
