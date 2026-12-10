// Automações (bots), fase 1: lógica pura da interface (client/src/bots-view.js). Só dados fabricados; sem servidor, rede nem banco.
import test from 'node:test';
import assert from 'node:assert/strict';
import { CAST } from '../../client/src/cast.mjs';
import {
  BOT_COLORS, HEX, SUGGESTIONS, LIMITS, newDraft, draftFromBot, applySuggestion, validateDraft, createBody, patchBody, isDirty,
  sortBots, filterBots, shortDate, botRows, menuItems, deleteWarning, withBrainPick, withProvider, filterModels, growHeight,
} from '../../client/src/bots-view.js';

const bot = (o = {}) => ({
  id: 'bot_0a1b2c3d', name: 'Pesquisador', title: '', description: 'Pesquisa na web.', instructions: '', avatar: { cast: 'claude', color: '#f59e0b' },
  brain: { provider: 'claude', model: null, effort: null, accountId: null, fallbacks: [] }, permission: 'ask', canTalkTo: [], routines: [],
  pinned: false, hidden: false, muted: false, unread: false, lastMessage: null, createdAt: '2026-11-23T10:00:00.000Z', updatedAt: '2026-11-23T10:00:00.000Z', ...o,
});

test('cores e sugestões: #rrggbb, bonecos do elenco, sem repetição', () => {
  assert.ok(BOT_COLORS.length >= 18 && new Set(BOT_COLORS).size === BOT_COLORS.length);
  for (const c of BOT_COLORS) assert.match(c, HEX);
  assert.ok(SUGGESTIONS.length >= 6);
  for (const s of SUGGESTIONS) { assert.ok(CAST.some((c) => c.ai === s.cast), s.id); assert.match(s.color, HEX); assert.ok(s.name && s.description.length <= LIMITS.description); }
  assert.equal(new Set(SUGGESTIONS.map((s) => s.id)).size, SUGGESTIONS.length);
});

test('newDraft sorteia boneco e cor do elenco (aleatório injetável) e usa o provider pedido', () => {
  const lo = newDraft({ rand: () => 0 }), hi = newDraft({ rand: () => 0.9999, provider: 'codex' });
  assert.equal(lo.cast, CAST[0].ai); assert.equal(lo.color, BOT_COLORS[0]); assert.equal(lo.provider, 'claude');
  assert.equal(hi.cast, CAST.at(-1).ai); assert.equal(hi.color, BOT_COLORS.at(-1)); assert.equal(hi.provider, 'codex');
  assert.deepEqual([lo.model, lo.effort, lo.name], ['', '', '']);
  assert.equal(newDraft({ provider: '' }).provider, 'claude');
});

test('validateDraft: nome 1–60, descrição obrigatória só ao criar e limitada, boneco e cor válidos', () => {
  const ok = { ...newDraft({ rand: () => 0 }), name: 'Ana', description: 'Ajuda com e-mails.' };
  assert.deepEqual(validateDraft(ok, { create: true }), { ok: true, errors: {} });
  assert.match(validateDraft({ ...ok, name: '   ' }).errors.name, /nome/i);
  assert.ok(validateDraft({ ...ok, name: 'x'.repeat(61) }).errors.name);
  assert.ok(validateDraft({ ...ok, name: 'x'.repeat(60) }).ok);
  assert.ok(validateDraft({ ...ok, description: '  ' }, { create: true }).errors.description);
  assert.equal(validateDraft({ ...ok, description: '' }).ok, true); // edição: descrição pode ficar vazia
  assert.ok(validateDraft({ ...ok, description: 'x'.repeat(2001) }).errors.description);
  assert.ok(validateDraft({ ...ok, title: 'x'.repeat(121) }).errors.title);
  assert.ok(validateDraft({ ...ok, cast: 'nenhum' }).errors.cast);
  assert.ok(validateDraft({ ...ok, color: 'red' }).errors.color);
  assert.ok(validateDraft(null).errors.name);
});

test('createBody: apara textos, omite modelo/esforço padrão e título/instruções vazios', () => {
  const d = { ...newDraft({ rand: () => 0 }), name: '  Ana ', description: ' Ajuda ', color: '#F59E0B', provider: 'claude' };
  assert.deepEqual(createBody(d), { name: 'Ana', description: 'Ajuda', avatar: { cast: d.cast, color: '#f59e0b' }, brain: { provider: 'claude' } });
  const full = createBody({ ...d, title: ' T ', instructions: ' i ', model: 'opus', effort: 'high' });
  assert.equal(full.title, 'T'); assert.equal(full.instructions, 'i'); assert.deepEqual(full.brain, { provider: 'claude', model: 'opus', effort: 'high' });
});

test('draftFromBot e patchBody: só o que mudou; avatar e brain vão inteiros; sem mudança = null', () => {
  const b = bot(), d = draftFromBot(b);
  assert.equal(d.name, 'Pesquisador'); assert.equal(d.model, ''); assert.equal(patchBody(b, d), null); assert.equal(isDirty(b, d), false);
  assert.deepEqual(patchBody(b, { ...d, name: ' Novo ' }), { name: 'Novo' });
  assert.deepEqual(patchBody(b, { ...d, color: '#22C55E' }), { avatar: { cast: 'claude', color: '#22c55e' } });
  assert.deepEqual(patchBody(b, { ...d, model: 'sonnet', effort: 'high' }), { brain: { provider: 'claude', model: 'sonnet', effort: 'high' } });
  const back = bot({ brain: { provider: 'claude', model: 'opus', effort: 'low', accountId: null, fallbacks: [] } });
  assert.deepEqual(patchBody(back, { ...draftFromBot(back), model: '', effort: '' }), { brain: { provider: 'claude', model: null, effort: null } });
  assert.equal(isDirty(b, { ...d, description: 'outra' }), true);
  // bot estranho (servidor antigo ou dado ruim) não quebra
  assert.equal(draftFromBot({}).cast, CAST[0].ai); assert.equal(draftFromBot(null).provider, 'claude');
});

test('applySuggestion preenche nome, descrição, boneco e cor e mantém o cérebro', () => {
  const d = { ...newDraft({ rand: () => 0, provider: 'codex' }), model: 'm1' }, s = SUGGESTIONS[0], r = applySuggestion(d, s);
  assert.deepEqual([r.name, r.description, r.cast, r.color], [s.name, s.description, s.cast, s.color]);
  assert.deepEqual([r.provider, r.model], ['codex', 'm1']); assert.equal(applySuggestion(d, null), d);
  assert.ok(validateDraft(r, { create: true }).ok);
});

test('seletor de cérebro: modelo/esforço do seletor do chat; trocar de IA zera os dois', () => {
  const d = { provider: 'claude', model: 'a', effort: 'high' };
  assert.deepEqual(withBrainPick(d, { model: 'b' }), { provider: 'claude', model: 'b', effort: 'high' });
  assert.deepEqual(withBrainPick(d, { effort: '' }), { provider: 'claude', model: 'a', effort: '' });
  assert.equal(withBrainPick(d, {}).model, 'a');
  assert.deepEqual(withProvider(d, 'codex'), { provider: 'codex', model: '', effort: '' }); assert.equal(withProvider(d, 'claude'), d);
});

test('sortBots: fixados primeiro, depois o mais recente; não altera a entrada', () => {
  const list = [bot({ id: 'a', updatedAt: '2026-11-01T00:00:00Z' }), bot({ id: 'b', updatedAt: '2026-11-03T00:00:00Z' }), bot({ id: 'c', pinned: true, updatedAt: '2026-10-01T00:00:00Z' })];
  assert.deepEqual(sortBots(list).map((b) => b.id), ['c', 'b', 'a']); assert.deepEqual(list.map((b) => b.id), ['a', 'b', 'c']);
  assert.deepEqual(sortBots(null), []);
});

test('filterBots: sem acento nem maiúsculas, em nome, título, descrição e última mensagem', () => {
  const list = [bot({ id: 'a', name: 'Prospecção WhatsApp' }), bot({ id: 'b', name: 'Outro', title: 'Cuida da agenda' }), bot({ id: 'c', name: 'Z', description: '', lastMessage: { text: 'Achei 10 clínicas', at: '2026-11-23T10:00:00Z' } })];
  assert.deepEqual(filterBots(list, 'PROSPECCAO').map((b) => b.id), ['a']);
  assert.deepEqual(filterBots(list, 'agenda').map((b) => b.id), ['b']);
  assert.deepEqual(filterBots(list, 'clinicas').map((b) => b.id), ['c']);
  assert.equal(filterBots(list, '  '), list); assert.deepEqual(filterBots(list, 'nada'), []);
});

test('shortDate: hoje = hora; mesmo ano = dia e mês; outro ano = com ano; inválida = vazio', () => {
  const now = Date.parse('2026-11-23T15:00:00');
  assert.match(shortDate('2026-11-23T09:05:00', now), /^09:05$/);
  assert.match(shortDate('2026-11-18T09:05:00', now), /^18 de nov\.?$/);
  assert.match(shortDate('2025-03-02T09:05:00', now), /2025/);
  assert.equal(shortDate('xx', now), ''); assert.equal(shortDate(undefined, now), '');
});

test('botRows: ordem, busca, texto de apoio e marcas', () => {
  const now = Date.parse('2026-11-23T15:00:00');
  const rows = botRows([
    bot({ id: 'a', name: 'A', description: '  Faz\n coisas  ', updatedAt: '2026-11-20T10:00:00' }),
    bot({ id: 'b', name: 'B', title: 'Título B', pinned: true, unread: true, updatedAt: '2026-11-01T10:00:00' }),
    bot({ id: 'c', name: 'C', description: '', lastMessage: { text: 'x'.repeat(200), at: '2026-11-23T10:00:00' }, muted: true, hidden: true }),
    bot({ id: 'd', name: 'D', description: '', updatedAt: '2026-11-02T10:00:00' }),
  ], { now });
  assert.deepEqual(rows.map((r) => r.id), ['b', 'c', 'a', 'd']);
  assert.equal(rows[0].preview, 'Título B'); assert.equal(rows[0].unread, true); assert.equal(rows[0].pinned, true);
  assert.equal(rows[2].preview, 'Faz coisas'); assert.equal(rows[3].preview, 'Sem mensagens ainda');
  assert.ok(rows[1].preview.length <= 90 && rows[1].preview.endsWith('…')); assert.equal(rows[1].muted, true); assert.equal(rows[1].hidden, true);
  assert.equal(rows[1].date, '10:00'); assert.equal(rows[0].cast, 'claude'); assert.deepEqual(botRows([bot()], { query: 'zzz' }), []);
});

test('menuItems: ordem da spec, rótulos conforme o estado e exclusão como perigo', () => {
  assert.deepEqual(menuItems(bot()).map((i) => i.id), ['pin', 'unread', 'mute', 'edit', 'duplicate', 'hide', 'delete']);
  assert.deepEqual(menuItems(bot()).map((i) => i.label), ['Fixar', 'Marcar como não lido', 'Silenciar', 'Editar', 'Duplicar', 'Ocultar', 'Excluir']);
  const on = menuItems(bot({ pinned: true, unread: true, muted: true, hidden: true }));
  assert.deepEqual(on.map((i) => i.label), ['Desafixar', 'Marcar como lido', 'Reativar notificações', 'Editar', 'Duplicar', 'Exibir na lista', 'Excluir']);
  assert.deepEqual(on.filter((i) => i.patch).map((i) => i.patch), [{ pinned: false }, { unread: false }, { muted: false }, { hidden: false }]);
  assert.deepEqual(menuItems(bot()).filter((i) => i.patch).map((i) => i.patch), [{ pinned: true }, { unread: true }, { muted: true }, { hidden: true }]);
  assert.equal(menuItems(bot()).at(-1).kind, 'danger'); assert.equal(menuItems(bot()).filter((i) => i.kind).length, 1);
  assert.equal(menuItems(null).length, 7);
});

test('deleteWarning cita o agente e avisa que não desfaz', () => {
  assert.match(deleteWarning(bot({ name: 'Ana' })), /“Ana”.*não pode ser desfeito/);
});

test('filterModels: busca pelo nome legível ou pelo id, sem acento nem maiúsculas', () => {
  const models = [{ id: 'claude-opus-5-5', label: 'Opus 5.5' }, { id: 'claude-haiku-5-5', label: 'Haiku 5.5' }, { id: 'gpt-x' }];
  assert.deepEqual(filterModels(models, 'HAIKU').map((m) => m.id), ['claude-haiku-5-5']);
  assert.deepEqual(filterModels(models, '5.5').map((m) => m.id), ['claude-opus-5-5', 'claude-haiku-5-5']);
  assert.deepEqual(filterModels(models, 'gpt').map((m) => m.id), ['gpt-x']);
  assert.equal(filterModels(models, ' ').length, 3); assert.deepEqual(filterModels(models, 'zzz'), []); assert.deepEqual(filterModels(null, 'a'), []);
  assert.deepEqual(filterModels(models, 'opus', (m) => `Claude ${m.id}`).map((m) => m.id), ['claude-opus-5-5']);
});

test('growHeight: o campo cresce com o conteúdo entre o mínimo e o máximo', () => {
  assert.equal(growHeight(10, 72, 240), 72); assert.equal(growHeight(100, 72, 240), 100); assert.equal(growHeight(999, 72, 240), 240);
  assert.equal(growHeight(undefined, 56, 240), 56); assert.equal(growHeight('abc'), 72);
});
