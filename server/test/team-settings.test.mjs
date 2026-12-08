// Configurações > Equipes e estado vazio do Cockpit: lógica pura (squads.js) e ligação das telas. Sem rede e sem banco.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { launchPlan, slotOf, cleanSlots, slotOptions, draftFromSquad, draftFromCopy, draftFromPreset, withProvider, applyMix, withSlot } from '../../client/src/squads.js';

const src = (f) => fs.readFileSync(new URL(`../../client/src/${f}`, import.meta.url), 'utf8');

test('launchPlan: model/effort por vaga só entram quando alguma vaga os define (compatível com squads antigos)', () => {
  const old = launchPlan({ slots: [{ role: 'builder', provider: 'claude' }, { role: 'reviewer', provider: 'claude' }] });
  assert.deepEqual(old, { roles: ['builder', 'reviewer'], providers: ['claude', 'claude'], teamId: 'duo', templateId: null, slotIndexes: [0, 1] }, 'sem id de time: templateId nulo (o terminal abre só com o papel)');
  const plan = launchPlan({ slots: [{ role: 'builder', provider: 'codex', model: 'm1' }, { role: 'reviewer', provider: 'claude', effort: 'high' }] });
  assert.deepEqual(plan.models, ['m1', null]); assert.deepEqual(plan.efforts, [null, 'high']);
});

test('vagas limpas: model/effort vazios ("Padrão") somem; os definidos ficam', () => {
  assert.deepEqual(slotOf({ role: 'builder', provider: 'claude', model: '', effort: undefined, lixo: 1 }), { role: 'builder', provider: 'claude' });
  assert.deepEqual(cleanSlots([{ role: 'scout', provider: 'codex', model: 'x', effort: 'low' }]), [{ role: 'scout', provider: 'codex', model: 'x', effort: 'low' }]);
  assert.deepEqual(cleanSlots(null), []);
});

test('slotOptions: lê as opções do servidor por agente; ausente ou vazio = null (servidor antigo, sem seletores)', () => {
  const o = { claude: { models: [{ id: 'opus', label: 'Opus' }, { nope: 1 }], efforts: [{ id: 'high', label: 'Alto' }] }, codex: { models: [], efforts: [] } };
  assert.deepEqual(slotOptions(o, 'claude'), { models: [{ id: 'opus', label: 'Opus' }], efforts: [{ id: 'high', label: 'Alto' }] });
  assert.equal(slotOptions(o, 'codex'), null); assert.equal(slotOptions(o, 'outro'), null); assert.equal(slotOptions(null, 'claude'), null); assert.equal(slotOptions(undefined, 'claude'), null);
});

test('rascunho: editar mantém model/effort; duplicar zera o id e põe "(cópia)"; trocar o agente da vaga zera modelo e esforço', () => {
  const saved = { id: 't1', name: 'Minha', slots: [{ role: 'builder', provider: 'claude', model: 'opus', effort: 'high' }] };
  const d = draftFromSquad(saved);
  assert.equal(d.id, 't1'); assert.deepEqual(d.slots, saved.slots);
  const c = draftFromCopy(saved);
  assert.equal(c.id, null); assert.equal(c.name, 'Minha (cópia)'); assert.deepEqual(c.slots, saved.slots);
  assert.ok(draftFromCopy({ name: 'x'.repeat(60), slots: [] }).name.length <= 40);
  const w = withProvider(d, 0, 'codex'); assert.deepEqual(w.slots[0], { role: 'builder', provider: 'codex' });
  assert.deepEqual(withProvider({ ...d, slots: [{ ...saved.slots[0], skills: ['a'] }] }, 0, 'codex').slots[0], { role: 'builder', provider: 'codex' }, 'para o Codex as skills também saem');
  assert.equal(withProvider(d, 0, 'claude').slots[0].model, 'opus', 'mesmo agente: nada muda');
  assert.equal(withSlot(d, 0, { model: undefined }).slots[0].model, undefined);
  const mixed = applyMix({ ...d, slots: [{ role: 'builder', provider: 'claude', model: 'opus' }, { role: 'reviewer', provider: 'claude', effort: 'high' }] }, 'claude-leads', ['claude', 'codex']);
  assert.deepEqual(mixed.slots[0], { role: 'builder', provider: 'codex' }); assert.equal(mixed.slots[1].effort, 'high', 'quem continua no mesmo agente mantém a escolha');
  assert.deepEqual(draftFromPreset('squad', 'all-codex', ['claude', 'codex']).slots.map((s) => s.provider), ['codex', 'codex', 'codex', 'codex']);
});


test('interface: Configurações > Times prontos e Arquivos, e o chip do Cockpit virou "Arquivos" na sidebar', () => {
  const st = ['pages/Settings.jsx', 'settings-nav.js', 'components/settings/SettingsUi.jsx', 'components/settings/AppSections.jsx', 'components/settings/TeamSections.jsx', 'components/settings/AisSection.jsx', 'components/settings/SmithSection.jsx'].map(src).join('\n');
  assert.match(st, /item\('equipes', 'Times prontos'/); assert.match(st, /item\('arquivos', 'Arquivos'/); assert.match(st, /<TeamsSettings \/>/); assert.match(st, /onOpenWorkspaces/);
  const t = src('components/TeamsSettings.jsx');
  assert.match(t, /useSquads\(\)/); assert.match(t, /options: sq\.options/, 'modelo e esforço vêm do `options` do servidor'); assert.match(t, /draftFromCopy\(s\)/);
  assert.match(t, /templateBody\(draft, \{ previous: /, 'o corpo salvo sai do rascunho limpo (vagas com skills e a instrução)'); assert.match(src('squads.js'), /cleanSlots\(draft\?\.slots\)/, 'templateBody usa as vagas limpas');
  assert.match(t, /useSkillCatalog\(\)/); assert.match(t, /catalog=\{cat\.skills\}/, 'o editor recebe o catálogo de skills do servidor');
  const cmp = src('components/TeamComposer.jsx');
  assert.match(cmp, /label="Instrução do time"/); assert.match(cmp, /maxLength=\{MAX_INSTRUCTION\}/); assert.match(cmp, /\{instrLen\}\/\{MAX_INSTRUCTION\}/, 'contador até 1500'); assert.match(cmp, /todos os terminais do time/);
  assert.match(cmp, /groupSkills\(catalog\)/, 'skills agrupadas por grupo'); assert.match(cmp, /O Codex CLI ainda não recebe skills/); assert.match(cmp, /disabled=\{busy \|\| !can\}/, 'vaga Codex mostra as skills desabilitadas');
  assert.match(cmp, /aria-expanded=\{isOpen\}/); assert.match(cmp, /max=\{MAX_SLOT_SKILLS\}/);
  const grid = src('components/TerminalGrid.jsx');
  assert.match(grid, /templateId && Number\.isInteger\(slotIndexes\?\.\[i\]\) \? \{ templateId, slotIndex: slotIndexes\[i\] \} : \{\}/, 'cada POST /api/terminals leva templateId e slotIndex juntos (ou nenhum)');
  assert.match(grid, /templateId: plan\.templateId, slotIndexes: plan\.slotIndexes/);
  const sb = src('components/Sidebar.jsx');
  assert.match(sb, /onClick=\{onOpenWorkspaces\} aria-label="Arquivos: abrir, trocar ou adicionar workspace"[^>]*><Icon name="folderOpen"/, 'Arquivos no rodapé da barra lateral');
  assert.ok(sb.indexOf('aria-label="Arquivos:') < sb.indexOf('aria-label="Sessões:'), 'Arquivos vem antes de Sessões');
  assert.match(src('App.jsx'), /<Settings key=\{settingsKey\} initial=\{settingsTab\} onClose=\{closeSettings\} onOpenWorkspaces=\{openWorkspaces\} \/>/);
  assert.match(src('tokens.css'), /--w-side: 256px;/); // largura da barra lateral do redesign (antes 188px no tokens.css, sobrescrita por 272px no forge.css)
  assert.match(src('use-squads.js'), /options/); assert.match(src('use-squads.js'), /forge:team-templates-changed/, 'o Cockpit recarrega a lista quando as Configurações a mudam');
});
