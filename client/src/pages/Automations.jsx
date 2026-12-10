import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import '../bots.css';
import { api } from '../api.js';
import { useStore } from '../store.jsx';
import { usePrefs } from '../hooks.js';
import { useSquads } from '../use-squads.js';
import { sortBots, deleteWarning } from '../bots-view.js';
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
  const seq = useRef(0), alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);

  const load = useCallback(async () => {
    const n = ++seq.current; // só a resposta da consulta mais recente vale
    try {
      const d = await api.get(`/api/bots${showHidden ? '?hidden=1' : ''}`);
      if (n !== seq.current || !alive.current) return [];
      const list = sortBots(Array.isArray(d?.bots) ? d.bots : []);
      setBots(list); setError(''); return list;
    } catch (e) {
      if (n === seq.current && alive.current) setError(e?.status === 404 ? 'Este servidor ainda não tem as Automações. Atualize o FORGE.' : e?.message || 'Não foi possível carregar os agentes.');
      return [];
    } finally { if (n === seq.current && alive.current) setLoading(false); }
  }, [showHidden]);
  useEffect(() => { load(); }, [load]);

  const selected = bots.find((b) => b.id === selectedId) ?? null;
  const showCreate = creating || (!loading && !error && bots.length === 0);
  useEffect(() => { if (selectedId && !loading && !bots.some((b) => b.id === selectedId)) setSelectedId(null); }, [bots, loading, selectedId]); // excluído ou oculto

  const act = async (fn) => { setError(''); try { return await fn(); } catch (e) { setError(e?.message || 'Não foi possível concluir.'); return null; } };
  const create = async (body) => { const d = await api.post('/api/bots', body); await load(); setCreating(false); setSelectedId(d.bot.id); };
  const save = async (patch) => { await api.patch(`/api/bots/${selected.id}`, patch); await load(); };
  const pick = async (bot, item) => {
    setMenu(null);
    if (item.id === 'edit') { setCreating(false); setSelectedId(bot.id); return; }
    if (item.id === 'delete') { setConfirm(bot); return; }
    if (item.id === 'duplicate') { await act(async () => { const d = await api.post(`/api/bots/${bot.id}/duplicate`); await load(); setCreating(false); setSelectedId(d.bot.id); }); return; }
    if (item.patch) await act(async () => { await api.patch(`/api/bots/${bot.id}`, item.patch); await load(); });
  };
  const remove = async () => {
    const bot = confirm; if (!bot || busy) return;
    setBusy(true);
    await act(async () => { await api.del(`/api/bots/${bot.id}`); if (selectedId === bot.id) setSelectedId(null); setConfirm(null); await load(); });
    setBusy(false);
  };
  const openMenu = (id, at) => setMenu({ id, ...at });
  const menuBot = menu ? bots.find((b) => b.id === menu.id) : null;
  const select = (id) => { setCreating(false); setSelectedId(id); if (menu) setMenu(null); };
  const panelOn = !!selected && !showCreate;

  return (
    <div className={`bt${panelOn ? ' has-panel' : ''}${showCreate ? ' is-create' : ''}${narrow ? ' narrow' : ''}`}>
      <BotList bots={bots} selectedId={selectedId} creating={showCreate} loading={loading} showHidden={showHidden} onToggleHidden={() => setShowHidden((v) => !v)}
        onSelect={select} onCreate={() => { setCreating(true); setSelectedId(null); }} onMenu={openMenu} />
      <section className="bt-center" aria-label={showCreate ? 'Novo agente' : selected ? selected.name : 'Automações'}>
        {error && <div className="banner err" role="alert">{error}</div>}
        {showCreate
          ? <BotCreate providers={providers} options={sq.options} defaultProvider={prefs.provider} onCreate={create} onCancel={() => setCreating(false)} canCancel={bots.length > 0} />
          : selected
            ? (
              <div className="bt-empty">
                <BotBoneco cast={selected.avatar?.cast} color={selected.avatar?.color} size={96} />
                <h2>{selected.name}</h2>
                {selected.title && <p className="bt-empty-t">{selected.title}</p>}
                <p>Ainda não há conversa com este agente. O chat e as rotinas chegam nas próximas fases; por enquanto você pode editar o agente no painel ao lado.</p>
              </div>
            )
            : !loading && !error && (
              <div className="bt-empty">
                <Icon name="chat" size={30} />
                <h2>Escolha um agente</h2>
                <p>Selecione um agente na lista ou crie um novo com o “+”.</p>
              </div>
            )}
      </section>
      {panelOn && <BotPanel key={selected.id} bot={selected} providers={providers} options={sq.options} workspaces={workspaces ?? []} onSave={save} onReload={load} onMenu={(at) => openMenu(selected.id, at)} onClose={() => setSelectedId(null)} />}
      {menu && menuBot && <BotMenu bot={menuBot} at={menu} opener={menu.opener} onPick={(it) => pick(menuBot, it)} onClose={() => setMenu(null)} />}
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
