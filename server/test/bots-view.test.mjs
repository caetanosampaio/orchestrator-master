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

// ---- Fase 1b, parte B ----
import * as V from '../../client/src/bots-view.js';

test('permissionPatch: acesso completo leva o aceite; voltar não pede nada', () => {
  assert.deepEqual(V.permissionPatch('full'), { permission: 'full', acknowledgeFull: true });
  assert.deepEqual(V.permissionPatch('ask'), { permission: 'ask' });
  assert.deepEqual([V.permissionLabel('full'), V.permissionLabel('ask'), V.permissionLabel(undefined)], ['Acesso completo', 'Pergunta antes', 'Pergunta antes']);
});

test('describeSchedule: linguagem comum para cada tipo', () => {
  const d = V.describeSchedule;
  assert.equal(d({ kind: 'interval', everyHours: 6 }), 'A cada 6 horas'); assert.equal(d({ kind: 'interval', everyHours: 1 }), 'A cada hora');
  assert.equal(d({ kind: 'daily', time: '18:05' }), 'Diariamente às 18:05');
  assert.equal(d({ kind: 'weekly', days: [5, 1, 2, 3, 4], time: '09:00' }), 'Dias úteis às 09:00');
  assert.equal(d({ kind: 'weekly', days: [6, 0], time: '10:00' }), 'Fins de semana às 10:00');
  assert.equal(d({ kind: 'weekly', days: [0, 1, 2, 3, 4, 5, 6], time: '07:30' }), 'Diariamente às 07:30');
  assert.equal(d({ kind: 'weekly', days: [1, 3, 5], time: '08:00' }), 'Seg, Qua e Sex às 08:00'); assert.equal(d({ kind: 'weekly', days: [2], time: '08:00' }), 'Ter às 08:00');
  assert.equal(d({ kind: 'monthly', dayOfMonth: 5, time: '08:00' }), 'Todo dia 5 às 08:00'); assert.equal(d({ kind: 'monthly', dayOfMonth: 'last', time: '20:00' }), 'Último dia do mês às 20:00');
  assert.equal(d({ kind: 'cron', expr: '*/5 * * * *' }), 'Cron: */5 * * * *'); assert.equal(d(null), ''); assert.equal(d({ kind: 'x' }), '');
});

test('nextRunLabel: desligada, hoje, amanhã e data', () => {
  const now = Date.parse('2026-12-10T15:00:00'), r = (iso, enabled = true) => ({ enabled, nextRunAt: iso });
  assert.equal(V.nextRunLabel(r('2026-12-10T18:05:00', false), now), 'Desligada');
  assert.equal(V.nextRunLabel(r('2026-12-10T18:05:00'), now), 'Hoje às 18:05'); assert.equal(V.nextRunLabel(r('2026-12-11T09:00:00'), now), 'Amanhã às 09:00');
  assert.match(V.nextRunLabel(r('2026-12-20T08:00:00'), now), /^20 de dez\.? às 08:00$/); assert.match(V.nextRunLabel(r('2027-01-02T08:00:00'), now), /2027/);
  assert.equal(V.nextRunLabel(r(null), now), 'Sem próxima execução'); assert.equal(V.nextRunLabel(null, now), 'Desligada');
});

test('sortRoutines: ligadas por próxima execução, depois desligadas por título', () => {
  const l = [{ id: 'a', title: 'B', enabled: false, nextRunAt: null }, { id: 'b', title: 'Z', enabled: true, nextRunAt: '2026-12-12T00:00:00Z' }, { id: 'c', title: 'Y', enabled: true, nextRunAt: '2026-12-11T00:00:00Z' }, { id: 'd', title: 'A', enabled: false, nextRunAt: null }];
  assert.deepEqual(V.sortRoutines(l).map((r) => r.id), ['c', 'b', 'd', 'a']); assert.deepEqual(V.sortRoutines(undefined), []);
});

test('rascunho de rotina: validação por campo e corpo para a API, por tipo', () => {
  const ok = { ...V.emptyRoutineDraft(), title: ' Resumo ', prompt: ' Faça ' };
  assert.deepEqual(V.validateRoutineDraft(ok), { ok: true, errors: {} });
  assert.ok(V.validateRoutineDraft({ ...ok, title: ' ' }).errors.title); assert.ok(V.validateRoutineDraft({ ...ok, title: 'x'.repeat(81) }).errors.title);
  assert.ok(V.validateRoutineDraft({ ...ok, prompt: '' }).errors.prompt); assert.ok(V.validateRoutineDraft({ ...ok, prompt: 'x'.repeat(4001) }).errors.prompt);
  for (const bad of ['0', '169', '1.5', '', 'a']) assert.ok(V.validateRoutineDraft({ ...ok, kind: 'interval', everyHours: bad }).errors.everyHours, bad);
  assert.ok(V.validateRoutineDraft({ ...ok, kind: 'daily', time: '25:00' }).errors.time); assert.ok(V.validateRoutineDraft({ ...ok, kind: 'daily', time: '' }).errors.time);
  assert.ok(V.validateRoutineDraft({ ...ok, kind: 'weekly', days: [] }).errors.days);
  for (const bad of ['0', '29', 'x']) assert.ok(V.validateRoutineDraft({ ...ok, kind: 'monthly', dayOfMonth: bad }).errors.dayOfMonth, bad);
  assert.ok(V.validateRoutineDraft({ ...ok, kind: 'monthly', dayOfMonth: 'last' }).ok);
  assert.ok(V.validateRoutineDraft({ ...ok, kind: 'cron', expr: '* * *' }).errors.expr); assert.ok(V.validateRoutineDraft({ ...ok, kind: 'cron', expr: ' 0  9 * * 1-5 ' }).ok);
  assert.ok(V.validateRoutineDraft({ ...ok, kind: 'zzz' }).errors.kind);
  assert.deepEqual(V.routineBody({ ...ok, kind: 'interval', everyHours: '6', enabled: false }), { title: 'Resumo', prompt: 'Faça', enabled: false, schedule: { kind: 'interval', everyHours: 6 } });
  assert.deepEqual(V.routineBody({ ...ok, kind: 'weekly', days: [5, 1], time: '09:00' }).schedule, { kind: 'weekly', days: [1, 5], time: '09:00' });
  assert.deepEqual(V.routineBody({ ...ok, kind: 'monthly', dayOfMonth: '5', time: '08:00' }).schedule, { kind: 'monthly', dayOfMonth: 5, time: '08:00' });
  assert.deepEqual(V.routineBody({ ...ok, kind: 'monthly', dayOfMonth: 'last', time: '08:00' }).schedule, { kind: 'monthly', dayOfMonth: 'last', time: '08:00' });
  assert.deepEqual(V.routineBody({ ...ok, kind: 'cron', expr: ' 0  9 * * 1-5 ' }).schedule, { kind: 'cron', expr: '0 9 * * 1-5' });
  assert.deepEqual(V.routineBody({ ...ok, kind: 'daily', time: '18:05' }).schedule, { kind: 'daily', time: '18:05' });
});

test('draftFromRoutine devolve o formulário e toggleDay marca/desmarca em ordem', () => {
  const r = { title: 'T', prompt: 'P', enabled: false, schedule: { kind: 'monthly', dayOfMonth: 'last', time: '20:00' } }, d = V.draftFromRoutine(r);
  assert.deepEqual([d.kind, d.dayOfMonth, d.time, d.enabled], ['monthly', 'last', '20:00', false]);
  assert.deepEqual(V.routineBody(d).schedule, r.schedule);
  const c = V.draftFromRoutine({ title: 'T', prompt: 'P', enabled: true, schedule: { kind: 'cron', expr: '0 9 * * *' } }); assert.equal(c.expr, '0 9 * * *');
  assert.equal(V.draftFromRoutine(null).kind, 'daily');
  assert.deepEqual(V.toggleDay([1, 3], 2), [1, 2, 3]); assert.deepEqual(V.toggleDay([1, 2, 3], 2), [1, 3]);
});

test('pastas: nomes, disponíveis, limite de 5 e corpo do PATCH', () => {
  const ws = [{ id: 'w1', name: 'Site', path: 'C:\\p\\site' }, { id: 'w2', name: 'API', path: '/p/api' }, { id: 'w3', name: 'X', path: '/x' }];
  const f = [{ workspaceId: 'w2' }, { workspaceId: 'gone' }];
  assert.deepEqual(V.folderRows(f, ws).map((r) => [r.name, r.missing]), [['API', false], ['Workspace removido', true]]);
  assert.deepEqual(V.availableWorkspaces(f, ws).map((w) => w.id), ['w1', 'w3']); assert.deepEqual(V.availableWorkspaces(null, null), []);
  assert.equal(V.canAddFolder(Array(4).fill({})), true); assert.equal(V.canAddFolder(Array(V.MAX_FOLDERS).fill({})), false); assert.equal(V.canAddFolder(undefined), true);
  assert.deepEqual(V.foldersBody([{ workspaceId: 'w1', extra: 1 }]), { folders: [{ workspaceId: 'w1' }] });
});

test('formatTokens: curto, em português', () => {
  assert.deepEqual([0, 842, 999].map(V.formatTokens), ['0', '842', '999']);
  assert.equal(V.formatTokens(12400), '12,4 mil'); assert.equal(V.formatTokens(12000), '12 mil'); assert.equal(V.formatTokens(1000), '1 mil');
  assert.equal(V.formatTokens(1_250_000), '1,3 mi'); assert.equal(V.formatTokens(999_999), '1 mi');
  assert.deepEqual([undefined, -5, 'x', null].map(V.formatTokens), ['0', '0', '0', '0']);
});

test('usageRows ordena por gasto; usageEmpty reconhece o zerado', () => {
  const u = { inputTokens: 10, outputTokens: 5, runs: 2, byModel: [{ provider: 'claude', model: 'm', effort: 'high', inputTokens: 1, outputTokens: 1, runs: 1 }, { provider: 'codex', model: '', effort: '', inputTokens: 9, outputTokens: 4, runs: 1 }] };
  assert.deepEqual(V.usageRows(u).map((r) => [r.provider, r.total]), [['codex', 13], ['claude', 2]]); assert.deepEqual(V.usageRows(null), []);
  assert.equal(V.usageEmpty({ inputTokens: 0, outputTokens: 0, runs: 0 }), true); assert.equal(V.usageEmpty(null), true); assert.equal(V.usageEmpty(u), false); assert.equal(V.usageEmpty({ inputTokens: 0, outputTokens: 0, runs: 1 }), false);
});

// ---- Fase 1b, parte C ----
test('flipDeltas: só quem existe nas duas medidas e andou mais de meio pixel', () => {
  assert.deepEqual(V.flipDeltas({ a: 100, b: 150, c: 200 }, { a: 150, b: 100, c: 200, d: 10 }), [{ id: 'a', dy: -50 }, { id: 'b', dy: 50 }]);
  assert.deepEqual(V.flipDeltas({ a: 10 }, { a: 10.3 }), []); assert.deepEqual(V.flipDeltas(null, { a: 1 }), []); assert.deepEqual(V.flipDeltas({ a: 1 }, null), []);
});
test('enteredIds: novos ids; a primeira carga não anima', () => {
  assert.deepEqual(V.enteredIds(['a'], ['a', 'b']), ['b']); assert.deepEqual(V.enteredIds([], ['a']), []); assert.deepEqual(V.enteredIds(null, ['a']), []); assert.deepEqual(V.enteredIds(['a', 'b'], ['a']), []);
});
test('navigationGuard: pergunta só com alteração não salva e destino diferente', () => {
  assert.equal(V.navigationGuard(true, 'a', 'b'), 'ask'); assert.equal(V.navigationGuard(true, 'a', 'a'), 'go'); assert.equal(V.navigationGuard(false, 'a', 'b'), 'go'); assert.equal(V.navigationGuard(true, 'a', null), 'ask');
});
test('ringCell: coluna e linha na grade', () => {
  assert.deepEqual(V.ringCell(0, 9), { col: 0, row: 0 }); assert.deepEqual(V.ringCell(10, 9), { col: 1, row: 1 }); assert.deepEqual(V.ringCell(17, 6), { col: 5, row: 2 }); assert.deepEqual(V.ringCell(-3, 0), { col: 0, row: 0 });
});
test('resumos das seções e rótulos do botão Salvar', () => {
  const now = Date.parse('2026-12-10T15:00:00');
  assert.equal(V.foldersSummary([]), 'Só a do agente'); assert.equal(V.foldersSummary([{}]), '1 pasta'); assert.equal(V.foldersSummary([{}, {}]), '2 pastas');
  assert.equal(V.routinesSummary([], now), null);
  assert.equal(V.routinesSummary([{ enabled: true, nextRunAt: '2026-12-10T18:05:00', title: 'a' }, { enabled: true, nextRunAt: '2026-12-11T09:00:00', title: 'b' }, { enabled: false, nextRunAt: null, title: 'c' }], now), '3 rotinas, a próxima hoje às 18:05');
  assert.equal(V.routinesSummary([{ enabled: false, nextRunAt: null, title: 'c' }], now), '1 rotina, desligada');
  assert.equal(V.routinesSummary([{ enabled: false, title: 'a' }, { enabled: false, title: 'b' }], now), '2 rotinas, todas desligadas');
  assert.deepEqual([V.saveLabel({ busy: true }), V.saveLabel({ justSaved: true }), V.saveLabel()], ['Salvando…', 'Salvo ✓', 'Salvar']);
  assert.deepEqual([V.showSaveBar({}), V.showSaveBar({ dirty: true }), V.showSaveBar({ justSaved: true }), V.showSaveBar({ busy: true })], [false, true, true, true]);
});

// ---- Painel v2 ----
test('painel v2: grupos, subtelas e resumos das linhas', () => {
  assert.deepEqual(V.PANEL_GROUPS.map((g) => g.title), ['Cérebro', 'Sabe', 'Faz', 'Regras']);
  for (const g of V.PANEL_GROUPS) for (const r of g.rows) assert.ok(V.SCREENS[r].title && V.SCREENS[r].text, r);
  assert.deepEqual(V.PANEL_GROUPS.flatMap((g) => g.rows), ['instructions', 'routines', 'usage', 'permissions', 'folders']);
  assert.equal(V.instructionsSummary(''), 'Nenhuma'); assert.equal(V.instructionsSummary('  Seja\n  breve '), 'Seja breve');
  assert.ok(V.instructionsSummary('x'.repeat(100)).length <= 26 && V.instructionsSummary('x'.repeat(100)).endsWith('…'));
  assert.equal(V.usageSummary({ inputTokens: 0, outputTokens: 0, runs: 0 }), 'Ainda sem uso'); assert.equal(V.usageSummary({ inputTokens: 12000, outputTokens: 400, runs: 1 }), '12,4 mil tokens');
});
test('filterWorkspaces e usageBars', () => {
  const ws = [{ id: 1, name: 'Site Zé', path: 'C:\\dev\\site' }, { id: 2, name: 'API', path: '/p/servico' }];
  assert.deepEqual(V.filterWorkspaces(ws, 'ze').map((w) => w.id), [1]); assert.deepEqual(V.filterWorkspaces(ws, 'SERVICO').map((w) => w.id), [2]); assert.equal(V.filterWorkspaces(ws, ' ').length, 2); assert.deepEqual(V.filterWorkspaces(null, 'a'), []);
  assert.deepEqual(V.usageBars([{ total: 10 }, { total: 5 }, { total: 0 }]).map((r) => r.share), [1, 0.5, 0]); assert.deepEqual(V.usageBars([{ total: 0 }]).map((r) => r.share), [0]); assert.deepEqual(V.usageBars([]), []);
});
test('popoverPlacement: sempre dentro da janela; estreito vira folha inferior', () => {
  const inside = (p, vw, vh) => p.left >= 0 && p.left + p.width <= vw && (p.top === undefined || p.top >= 0) && p.maxHeight <= vh;
  const r = (left, top, w = 330, h = 44) => ({ left, top, right: left + w, bottom: top + h });
  for (const [vw, vh, rect] of [[1440, 900, r(1100, 700)], [1440, 900, r(1100, 100)], [1100, 700, r(760, 600)], [800, 600, r(450, 500)], [1440, 900, r(8, 8, 200)]]) { const p = V.popoverPlacement({ rect, vw, vh }); assert.ok(inside(p, vw, vh), JSON.stringify(p)); assert.equal(p.sheet, false); }
  assert.equal(V.popoverPlacement({ rect: r(1100, 700), vw: 1440, vh: 900 }).up, true); assert.equal(V.popoverPlacement({ rect: r(1100, 100), vw: 1440, vh: 900 }).up, false);
  const s = V.popoverPlacement({ rect: r(20, 600, 350), vw: 390, vh: 844 }); assert.equal(s.sheet, true); assert.deepEqual([s.left, s.width, s.bottom], [8, 374, 8]); assert.ok(s.maxHeight <= 844);
});

test('routinesRowValue: contagem curta para a linha do painel', () => {
  assert.equal(V.routinesRowValue([]), 'Nenhuma'); assert.equal(V.routinesRowValue(undefined), 'Nenhuma'); assert.equal(V.routinesRowValue([{}]), '1 configurada'); assert.equal(V.routinesRowValue([{}, {}]), '2 configuradas');
});
