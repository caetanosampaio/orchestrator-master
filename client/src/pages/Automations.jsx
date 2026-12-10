import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import '../bots.css';
import { api } from '../api.js';
import { useStore } from '../store.jsx';
import { usePrefs } from '../hooks.js';
import { useSquads } from '../use-squads.js';
import { sortBots, deleteWarning, navigationGuard } from '../bots-view.js';
import Dialog from '../components/Dialog.jsx';
import { Icon } from '../components/ui.jsx';
import BotList from '../components/bots/BotList.jsx';
import BotMenu from '../components/bots/BotMenu.jsx';
import BotCreate from '../components/bots/BotCreate.jsx';
import BotPanel from '../components/bots/BotPanel.jsx';
import { BotBoneco } from '../components/bots/parts.jsx';

/**
 * Automações (bots), fase 1: lista de bots à esquerda, estado vazio no centro (o chat e as rotinas vêm nas próximas fases) e o painel de edição à direita.
 * Sem bot selecionado (ou sem nenhum bot) o centro é a tela de criar. Tudo vem de /api/bots; depois de cada mudança a lista é lida de novo (sem SSE na fase 1).
 * Não toca em terminais, workspaces nem Missões.
 */
export default function Automations({ narrow = false }) {
  const { terminals, workspaces } = useStore(), [prefs] = usePrefs(), sq = useSquads();
  const providers = useMemo(() => (terminals?.providers ?? []).map((p) => ({ id: p.id, label: p.label || p.id })), [terminals?.providers]);
  const [bots, setBots] = useState([]), [loading, setLoading] = useState(true), [error, setError] = useState('');
  const [selectedId, setSelectedId] = useState(null), [creating, setCreating] = useState(false), [showHidden, setShowHidden] = useState(false);
  const [menu, setMenu] = useState(null), [confirm, setConfirm] = useState(null), [busy, setBusy] = useState(false);
  const [leavingId, setLeavingId] = useState(null), [hopId, setHopId] = useState(null), [loadFailed, setLoadFailed] = useState(false), [pending, setPending] = useState(null), [pbusy, setPbusy] = useState(false);
  const dirtyRef = useRef(false), apiRef = useRef(null), onDirty = useCallback((v) => { dirtyRef.current = v; }, []);
  const seq = useRef(0), alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);

  const load = useCallback(async () => {
    const n = ++seq.current; // só a resposta da consulta mais recente vale
    try {
      const d = await api.get(`/api/bots${showHidden ? '?hidden=1' : ''}`);
      if (n !== seq.current || !alive.current) return [];
      const list = sortBots(Array.isArray(d?.bots) ? d.bots : []);
      setBots(list); setError(''); setLoadFailed(false); return list;
    } catch (e) {
      if (n === seq.current && alive.current) setLoadFailed(true);
      if (n === seq.current && alive.current) setError(e?.status === 404 ? 'Este servidor ainda não tem as Automações. Atualize o FORGE.' : e?.message || 'Não foi possível carregar os agentes.');
      return [];
    } finally { if (n === seq.current && alive.current) setLoading(false); }
  }, [showHidden]);
  useEffect(() => { load(); }, [load]);

  const selected = bots.find((b) => b.id === selectedId) ?? null;
  const showCreate = creating || (!loading && !error && bots.length === 0);
  useEffect(() => { if (selectedId && !loading && !bots.some((b) => b.id === selectedId)) setSelectedId(null); }, [bots, loading, selectedId]); // excluído ou oculto

  const act = async (fn) => { setError(''); try { return await fn(); } catch (e) { setError(e?.message || 'Não foi possível concluir.'); return null; } };
  const reduced = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches || document.documentElement.dataset.motion === 'reduced';
  const create = async (body) => { const d = await api.post('/api/bots', body); dirtyRef.current = false; await load(); setCreating(false); setSelectedId(d.bot.id); setHopId(d.bot.id); setTimeout(() => alive.current && setHopId(null), 900); };
  /** O item sai da lista com fade antes de a lista ser lida de novo. */
  const leaving = async (id, fn) => { setLeavingId(id); if (!reduced()) await new Promise((r) => setTimeout(r, 200)); try { await fn(); } finally { if (alive.current) setLeavingId(null); } };
  /** Sair do agente aberto (outro agente, criar, voltar) com alteração não salva pergunta antes. */
  const guarded = (nextId, run) => { if (navigationGuard(dirtyRef.current && panelOn, selectedId, nextId) === 'ask') setPending({ run }); else run(); };
  const save = async (patch) => { await api.patch(`/api/bots/${selected.id}`, patch); await load(); };
  const pick = async (bot, item) => {
    setMenu(null);
    if (item.id === 'edit') { guarded(bot.id, () => { setCreating(false); setSelectedId(bot.id); }); return; }
    if (item.id === 'delete') { setConfirm(bot); return; }
    if (item.id === 'duplicate') { await act(async () => { const d = await api.post(`/api/bots/${bot.id}/duplicate`); await load(); setCreating(false); setSelectedId(d.bot.id); setHopId(d.bot.id); setTimeout(() => alive.current && setHopId(null), 900); }); return; }
    if (item.patch) {
      const hides = item.id === 'hide' && !bot.hidden && !showHidden;
      const go = () => act(async () => { if (hides) await leaving(bot.id, async () => { await api.patch(`/api/bots/${bot.id}`, item.patch); await load(); }); else { await api.patch(`/api/bots/${bot.id}`, item.patch); await load(); } });
      // ocultar o agente aberto o tira da lista: alteração não salva pergunta antes
      if (hides && bot.id === selectedId) guarded(null, go); else await go();
    }
  };
  const remove = async () => {
    const bot = confirm; if (!bot || busy) return;
    setBusy(true);
    await act(async () => { setConfirm(null); await leaving(bot.id, async () => { await api.del(`/api/bots/${bot.id}`); if (selectedId === bot.id) setSelectedId(null); await load(); }); });
    setBusy(false);
  };
  const openMenu = (id, at) => setMenu({ id, ...at });
  const menuBot = menu ? bots.find((b) => b.id === menu.id) : null;
  const select = (id) => guarded(id, () => { setCreating(false); setSelectedId(id); if (menu) setMenu(null); });
  const startCreate = () => guarded('+novo', () => { setCreating(true); setSelectedId(null); });
  const panelOn = !!selected && !showCreate;
  // desligar "Mostrar ocultos" com um agente oculto aberto o tira da lista: alteração não salva pergunta antes
  const toggleHidden = () => { if (showHidden && selected?.hidden) guarded(null, () => { setSelectedId(null); setShowHidden(false); }); else setShowHidden((v) => !v); };

  return (
    <div className={`bt${panelOn ? ' has-panel' : ''}${showCreate ? ' is-create' : ''}${narrow ? ' narrow' : ''}`}>
      <BotList bots={bots} selectedId={selectedId} creating={showCreate} loading={loading} leavingId={leavingId} showHidden={showHidden} onToggleHidden={toggleHidden}
        onSelect={select} onCreate={startCreate} onMenu={openMenu} />
      <section className="bt-center" aria-label={showCreate ? 'Novo agente' : selected ? selected.name : 'Automações'}>
        {error && <div className="banner err bt-banner" role="alert"><span>{error}</span>{loadFailed && <button type="button" className="btn" onClick={() => { setLoading(true); load(); }}>Tentar de novo</button>}</div>}
        {showCreate
          ? <BotCreate key="create" providers={providers} options={sq.options} defaultProvider={prefs.provider} onCreate={create} onCancel={() => setCreating(false)} canCancel={bots.length > 0} />
          : selected
            ? (
              <div className="bt-empty bt-fade" key={selected.id}>
                <BotBoneco cast={selected.avatar?.cast} color={selected.avatar?.color} size={96} live hop={hopId === selected.id} />
                <h2>{selected.name}</h2>
                {selected.title && <p className="bt-empty-t">{selected.title}</p>}
                <p>Ainda não há conversa com este agente. O chat e as rotinas chegam nas próximas fases; por enquanto você pode editar o agente no painel ao lado.</p>
              </div>
            )
            : !loading && !error && (
              <div className="bt-empty bt-fade" key="none">
                <Icon name="chat" size={30} />
                <h2>Escolha um agente</h2>
                <p>Selecione um agente na lista ou crie um novo.</p>
                <button type="button" className="btn primary" onClick={startCreate}>Criar agente</button>
              </div>
            )}
      </section>
      {panelOn && <BotPanel key={selected.id} bot={selected} providers={providers} options={sq.options} workspaces={workspaces ?? []} onSave={save} onReload={load} onMenu={(at) => openMenu(selected.id, at)} onClose={() => guarded(null, () => setSelectedId(null))} onDirty={onDirty} apiRef={apiRef} hop={hopId === selected.id} />}
      {menu && menuBot && <BotMenu bot={menuBot} at={menu} opener={menu.opener} onPick={(it) => pick(menuBot, it)} onClose={() => setMenu(null)} />}
      {pending && (
        <Dialog title="Alterações não salvas" size="sm" id="bt-unsaved" onClose={() => { if (!pbusy) setPending(null); }}>
          <p className="bt-warn">Você mudou este agente e ainda não salvou. O que fazer?</p>
          <div className="bt-actions">
            <button type="button" className="btn ghost" onClick={() => setPending(null)} disabled={pbusy} data-autofocus>Voltar</button>
            <button type="button" className="btn danger" disabled={pbusy} onClick={() => { const r = pending.run; apiRef.current?.discard(); dirtyRef.current = false; setPending(null); r(); }}>Descartar</button>
            <button type="button" className="btn primary" disabled={pbusy} onClick={async () => { setPbusy(true); const ok = await apiRef.current?.save(); setPbusy(false); if (ok) { const r = pending.run; dirtyRef.current = false; setPending(null); r(); } else setPending(null); }}>{pbusy ? 'Salvando…' : 'Salvar'}</button>
          </div>
        </Dialog>
      )}
      {confirm && (
        <Dialog title="Excluir agente?" onClose={() => { if (!busy) setConfirm(null); }} size="sm" id="bt-del">
          <p className="bt-warn">{deleteWarning(confirm)}</p>
          <div className="bt-actions">
            <button type="button" className="btn ghost" onClick={() => setConfirm(null)} disabled={busy} data-autofocus>Cancelar</button>
            <button type="button" className="btn danger" onClick={remove} disabled={busy}>{busy ? 'Excluindo…' : 'Excluir'}</button>
          </div>
        </Dialog>
      )}
    </div>
  );
}
