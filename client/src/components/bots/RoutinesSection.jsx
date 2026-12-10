import React, { useMemo, useState } from 'react';
import { api } from '../../api.js';
import { describeSchedule, nextRunLabel, sortRoutines, MAX_ROUTINES } from '../../bots-view.js';
import Dialog from '../Dialog.jsx';
import { Icon } from '../ui.jsx';
import Section from './Section.jsx';
import RoutineDialog from './RoutineDialog.jsx';

/** Rotinas do bot: liga/desliga, título, horário em linguagem comum e próxima execução. Criar e editar no diálogo; excluir com confirmação. As mudanças vão direto à API e a lista é relida. */
export default function RoutinesSection({ bot, onReload }) {
  const routines = useMemo(() => sortRoutines(bot.routines), [bot.routines]), base = `/api/bots/${bot.id}/routines`;
  const [dlg, setDlg] = useState(null), [del, setDel] = useState(null), [busy, setBusy] = useState(false), [err, setErr] = useState('');
  const run = async (fn) => { setBusy(true); setErr(''); try { await fn(); await onReload(); return true; } catch (e) { setErr(e?.message || 'Não foi possível concluir.'); return false; } finally { setBusy(false); } };
  const full = routines.length >= MAX_ROUTINES;
  return (
    <Section id="bt-rout"
      action={<button type="button" className="fx-ibtn" onClick={() => setDlg({})} disabled={busy || full} aria-label="Nova rotina" title={full ? `No máximo ${MAX_ROUTINES} rotinas` : 'Nova rotina'}><Icon name="plus" size={18} /></button>}>
      {routines.length === 0 && <div className="bt-empty-s"><p>Nenhuma rotina ainda. Uma rotina pede ao agente uma tarefa em um horário fixo.</p><button type="button" className="btn" onClick={() => setDlg({})} disabled={busy}>Criar rotina</button></div>}
      {routines.length > 0 && (
        <ul className="bt-cards bt-routs">
          {routines.map((r) => (
            <li key={r.id} className={r.enabled ? '' : 'is-off'}>
              <button type="button" role="switch" aria-checked={r.enabled === true} className="bt-switch" disabled={busy} aria-label={`${r.title}: ${r.enabled ? 'ligada' : 'desligada'}`} onClick={() => run(() => api.patch(`${base}/${r.id}`, { enabled: !r.enabled }))}><i /></button>
              <button type="button" className="bt-line-btn" onClick={() => setDlg({ routine: r })} aria-label={`Editar ${r.title}`}>
                <span className="bt-line-main"><b>{r.title}</b><small>{describeSchedule(r.schedule)}</small><small className="bt-next">{nextRunLabel(r)}</small></span>
              </button>
              <button type="button" className="fx-ibtn" disabled={busy} onClick={() => setDel(r)} aria-label={`Excluir ${r.title}`} title="Excluir"><Icon name="trash" size={16} /></button>
            </li>
          ))}
        </ul>
      )}
      <p className="bt-note-s">As rotinas passam a rodar quando o chat do agente estiver ativo.</p>
      {err && <p className="bt-err" role="alert">{err}</p>}
      {dlg && <RoutineDialog routine={dlg.routine ?? null} onClose={() => setDlg(null)} onSave={async (body) => { if (dlg.routine) await api.patch(`${base}/${dlg.routine.id}`, body); else await api.post(base, body); await onReload(); setDlg(null); }} />}
      {del && (
        <Dialog title="Excluir rotina?" size="sm" id="bt-rdel" onClose={() => { if (!busy) setDel(null); }}>
          <p className="bt-warn">A rotina “{del.title}” será apagada. Isto não pode ser desfeito.</p>
          <div className="bt-actions">
            <button type="button" className="btn ghost" onClick={() => setDel(null)} disabled={busy} data-autofocus>Cancelar</button>
            <button type="button" className="btn danger" disabled={busy} onClick={async () => { if (await run(() => api.del(`${base}/${del.id}`))) setDel(null); }}>{busy ? 'Excluindo…' : 'Excluir'}</button>
          </div>
        </Dialog>
      )}
    </Section>
  );
}
