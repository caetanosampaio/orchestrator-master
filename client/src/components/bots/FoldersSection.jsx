import React, { useState } from 'react';
import { folderRows, availableWorkspaces, canAddFolder, foldersBody, filterWorkspaces, MAX_FOLDERS } from '../../bots-view.js';
import { shortPath } from '../../forge-shell.js';
import { Icon } from '../ui.jsx';
import { BIcon } from './parts.jsx';
import Section from './Section.jsx';

/** Pastas liberadas: workspaces já cadastrados (até 5) em que o bot pode trabalhar. Sem nenhuma, ele usa só a pasta dele. Cada mudança é gravada na hora (PATCH folders). */
export default function FoldersSection({ bot, workspaces, onPatch }) {
  const folders = Array.isArray(bot.folders) ? bot.folders : [], rows = folderRows(folders, workspaces), free = availableWorkspaces(folders, workspaces);
  const [adding, setAdding] = useState(false), [q, setQ] = useState(''), [busy, setBusy] = useState(false), [err, setErr] = useState('');
  const save = async (next) => { setBusy(true); setErr(''); try { await onPatch(foldersBody(next)); setAdding(false); } catch (e) { setErr(e?.message || 'Não foi possível salvar as pastas.'); } finally { setBusy(false); } };
  const can = canAddFolder(folders), found = filterWorkspaces(free, q);
  return (
    <Section id="bt-fold"
      action={<button type="button" className="fx-ibtn" onClick={() => setAdding((a) => !a)} disabled={busy || !can || free.length === 0} aria-expanded={adding} aria-label="Adicionar pasta" title={!can ? `No máximo ${MAX_FOLDERS} pastas` : free.length === 0 ? 'Todos os workspaces já estão vinculados' : 'Adicionar pasta'}><Icon name="plus" size={18} /></button>}>
      {rows.length === 0 && <p className="bt-note-s">Sem pastas liberadas, o agente usa só a própria pasta, que o FORGE cria para ele. Adicione um workspace para ele ler e alterar arquivos de um projeto.</p>}
      {rows.length > 0 && (
        <ul className="bt-lines">
          {rows.map((r) => (
            <li key={r.workspaceId} className={r.missing ? 'is-missing' : ''}>
              <span className="bt-ico"><BIcon name="folder" size={18} /></span>
              <span className="bt-line-main"><b>{r.name}</b>{r.path && <small title={r.path}>{shortPath(r.path)}</small>}</span>
              <button type="button" className="fx-ibtn" disabled={busy} onClick={() => save(folders.filter((f) => f.workspaceId !== r.workspaceId))} aria-label={`Remover ${r.name}`} title="Remover"><Icon name="close" size={16} /></button>
            </li>
          ))}
        </ul>
      )}
      {adding && (
        <div className="bt-add">
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar workspace" aria-label="Buscar workspace" autoComplete="off" spellCheck="false" data-autofocus />
          <ul className="bt-lines bt-pick-ws" aria-label="Workspaces cadastrados">
            {found.map((w) => (
              <li key={w.id}><button type="button" className="bt-line-btn" disabled={busy} onClick={() => { save([...folders, { workspaceId: w.id }]); setQ(''); }}><span className="bt-ico"><BIcon name="folder" size={18} /></span><span className="bt-line-main"><b>{w.name || w.path}</b><small title={w.path}>{shortPath(w.path)}</small></span><Icon name="plus" size={16} /></button></li>
            ))}
            {found.length === 0 && <li className="bt-note-s">Nenhum workspace encontrado.</li>}
          </ul>
        </div>
      )}
      {err && <p className="bt-err" role="alert">{err}</p>}
    </Section>
  );
}
