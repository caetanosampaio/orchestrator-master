// Menu do workspace, escolha Chat/Terminal no meio da tela e permissões na interface (client/src/workspace-menu.js e componentes): lógica pura e guardas de fonte.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as M from '../../client/src/workspace-menu.js';
import { PERMISSIONS, modesOf } from '../permissions.js';
import { getProvider, providerIds } from '../providers/index.js';

const src = (f) => fs.readFileSync(new URL(`../../client/src/${f}`, import.meta.url), 'utf8');
const prov = (id, available = true) => ({ id, label: id, available, permissionModes: modesOf(getProvider(id)) });

test('os modos da tela são exatamente os do servidor, na mesma ordem, e só o acesso total é marcado como perigoso', () => {
  assert.deepEqual(M.PERMISSIONS.map((p) => p.id), [...PERMISSIONS]); assert.deepEqual(M.PERMISSIONS.filter((p) => p.danger).map((p) => p.id), ['bypass']);
  for (const id of providerIds()) assert.deepEqual(M.permsOf(prov(id)).map((p) => p.id), modesOf(getProvider(id)), id);
  for (const v of [null, undefined, {}, { permissionModes: 'x' }, { permissionModes: ['lixo'] }]) assert.deepEqual(M.permsOf(v).map((p) => p.id), ['default']);
  assert.equal(M.permById('lixo').id, 'default'); assert.equal(M.permById('__proto__').id, 'default');
});

test('modos do workspace: os de alguma IA instalada; e quem não oferece aparece na tela', () => {
  const list = [prov('claude'), prov('codex'), prov('gemini', false)];
  assert.deepEqual(M.permsOfWorkspace(list).map((p) => p.id), ['default', 'ask', 'edits', 'auto', 'plan', 'bypass']); assert.deepEqual(M.permsOfWorkspace([prov('opencode')]).map((p) => p.id), ['default']); assert.deepEqual(M.permsOfWorkspace(null).map((p) => p.id), ['default']);
  assert.deepEqual(M.withoutPerm(list, 'edits').map((p) => p.id), ['codex'], 'só as instaladas'); assert.deepEqual(M.withoutPerm(list, 'default'), []); assert.deepEqual(M.withoutPerm(list, 'bypass'), []);
});

test('selo do terminal: só quando o modo foi escolhido; acesso total tem o selo próprio', () => {
  assert.equal(M.permChip({ permission: 'auto' }), 'automático'); for (const s of [null, {}, { permission: 'default' }, { permission: 'bypass', fullAccess: true }, { permission: 'ask', fullAccess: true }]) assert.equal(M.permChip(s), '');
});

test('a pergunta Chat ou Terminal: só em workspace sem modo e sem nada aberto', () => {
  assert.equal(M.needsMode({ id: 'a' }, 0), true); assert.equal(M.needsMode({ id: 'a' }, 1), false, 'quem já trabalha segue sem interrupção'); assert.equal(M.needsMode({ view: 'chat' }, 0), false); assert.equal(M.needsMode({ view: 'terminal' }, 0), false); assert.equal(M.needsMode({ view: 'lixo' }, 0), true); assert.equal(M.needsMode(null, 0), false);
});

test('modo padrão do usuário: vale onde o workspace não escolheu; a tela inicial aparece uma vez, depois do setup', () => {
  assert.equal(M.modeOf({}, 'chat'), 'chat'); assert.equal(M.modeOf({ view: 'terminal' }, 'chat'), 'terminal', 'a escolha do workspace vence'); for (const v of [null, 'ask', 'lixo']) assert.equal(M.modeOf({}, v), null, String(v));
  assert.equal(M.needsMode({}, 0, 'chat'), false); assert.equal(M.needsMode({}, 0, 'ask'), true); assert.equal(M.needsMode({}, 2, 'ask'), false);
  assert.equal(M.needsStart({ setupDone: true, view: null }), true); for (const p of [{ setupDone: false, view: null }, { setupDone: true, view: 'chat' }, { setupDone: true, view: 'ask' }, null]) assert.equal(M.needsStart(p), false);
  assert.deepEqual(M.agentChoices([prov('kimi'), prov('gemini', false), prov('claude'), prov('grok', false), prov('codex')]).map((p) => p.id), ['claude', 'codex', 'gemini', 'kimi']); assert.deepEqual(M.agentChoices(null), []);
  assert.deepEqual(M.dialogRoles([{ id: 'builder' }, { id: 'planner' }, { id: 'assistant' }]).map((r) => r.id), ['assistant', 'builder'], 'Livre primeiro');
  assert.deepEqual(M.dialogRoles([{ id: 'builder' }, { id: 'assistant' }], { capabilities: { mcp: false } }).map((r) => r.id), ['builder'], 'IA sem o Maestro não tem o papel Livre');
  // terminal avulso: Livre (sem função fixa); IA sem o Maestro continua no Construtor
  const provs = [{ id: 'claude', capabilities: {} }, { id: 'opencode', capabilities: { mcp: false } }];
  assert.equal(M.freeRole(provs, 'claude'), 'assistant'); assert.equal(M.freeRole(provs, 'opencode'), 'builder'); assert.equal(M.freeRole([], 'x'), 'assistant');
  const grid = src('components/TerminalGrid.jsx'); assert.ok(grid.includes('const solo = (id = provider) => open([freeRole(providers, id)]')); assert.ok(grid.includes('request.role ?? freeRole(providers, request.provider ?? provider)'));
});

test('pedidos da conversa: só os dela e só os que esperam a pessoa (a tarefa já autorizada não pergunta de novo)', () => {
  const m = { openings: [{ id: 'o1', from: 'a', status: 'pending' }, { id: 'o2', from: 'b', status: 'pending' }, { id: 'o3', from: 'a', status: 'opened' }], tasks: [{ id: 't1', from: 'a', status: 'pending' }, { id: 't2', from: 'a', status: 'pending', authorized: true }, { id: 't3', from: 'b', status: 'pending' }] };
  const r = M.waitingFor(m, 'a'); assert.deepEqual([r.openings.map((x) => x.id), r.tasks.map((x) => x.id)], [['o1'], ['t1']]); assert.deepEqual(M.waitingFor(null, 'a'), { openings: [], tasks: [] });
});

test('fonte: tela inicial, agente no setup e nas Configurações; o cartão de abrir terminais só age por clique e mostra o texto literal', () => {
  const s = src('components/StartMode.jsx'), st = src('pages/Setup.jsx'), a = src('components/chat/AgentRequests.jsx'), app = src('App.jsx');
  assert.match(app, /const start = !showSetup && !showPrepare && ui\.status\.state !== 'loading' && needsStart\(prefs\);/); assert.match(app, /\{start && <StartMode \/>\}/); assert.match(app, /className="fx-body" inert=\{start \? '' : undefined\}/, 'o resto fica inerte por trás'); assert.match(s, /pick\('ask'\)/); assert.match(s, /aria-modal="true"/); assert.doesNotMatch(s, /checked|recomendad/i);
  assert.match(st, /id: 'agent'/); assert.match(st, /prefs\.providerChosen \? prefs\.provider : null/, 'só vem marcado se o instalador já perguntou'); assert.match(src('components/settings/AppSections.jsx'), /Agente padrão/);
  assert.match(a, /<Literal text=\{a\.task\} \/>/); assert.match(a, /<Literal text=\{t\.text\} \/>/); assert.doesNotMatch(a, /onKeyDown|autoFocus|useEffect/, 'nada é aprovado sozinho nem por tecla'); assert.match(a, /Com acesso total/);
  const g = src('components/TerminalGrid.jsx'); assert.match(g, /request\.view \?\? null/); assert.match(g, /const chatAi = providers\.find\(\(p\) => p\.id === provider\)/, 'a conversa abre com o agente padrão'); assert.match(g, /view: 'terminal' \}\);\r?\n  const talk/);
});

test('IA padrão: a do workspace, a de sempre, o Claude ou a primeira instalada; nunca uma que não está instalada', () => {
  const l = [prov('codex'), prov('claude'), prov('gemini', false)];
  assert.equal(M.defaultAi({ provider: 'codex' }, l, 'claude'), 'codex'); assert.equal(M.defaultAi({ provider: 'gemini' }, l, 'codex'), 'codex'); assert.equal(M.defaultAi({}, l, 'gemini'), 'claude'); assert.equal(M.defaultAi({}, [prov('codex')], 'claude'), 'codex'); assert.equal(M.defaultAi(null, null), 'claude');
});

test('trocar o modo troca só os terminais vivos daquele workspace que sabem conversar', () => {
  const s = (id, o = {}) => ({ id, workspaceId: 'w', status: 'running', view: 'terminal', chat: 'full', ...o });
  const l = [s('a'), s('b', { chat: 'none' }), s('c', { status: 'exited' }), s('d', { workspaceId: 'x' }), s('e', { view: 'chat' })];
  assert.deepEqual(M.toSwitch(l, 'w', 'chat').map((x) => x.id), ['a']); assert.deepEqual(M.toSwitch(l, 'w', 'terminal').map((x) => x.id), ['e']); assert.deepEqual(M.toSwitch(null, 'w', 'chat'), []);
});

test('times do menu: os seus e os prontos, com o motivo quando não dá para abrir', () => {
  const slot = (provider) => ({ role: 'builder', provider }), t = (id, ...ps) => ({ id, name: id, slots: ps.map(slot) });
  const r = M.menuTeams({ squads: [t('tpl_aaaaaaaa', 'claude'), t('tpl_bbbbbbbb', 'gemini'), t('tpl_cccccccc', 'claude', 'claude', 'claude')], presets: [t('preset:web', 'claude', 'codex')], providers: [prov('claude'), prov('codex'), prov('gemini', false)], room: 2 });
  assert.deepEqual(r.mine.map((x) => x.problem), ['', 'Falta instalar: gemini', 'Precisa de 3 vagas; há 2']); assert.equal(r.ready.length, 1); assert.equal(r.ready[0].problem, ''); assert.match(r.ready[0].summary, /2 terminais/);
  assert.equal(M.menuTeams({ squads: [t('tpl_aaaaaaaa', 'claude')], providers: [prov('claude')], room: 0 }).mine[0].problem, 'Sem vagas para terminais'); assert.deepEqual(M.menuTeams(), { mine: [], ready: [] });
});

test('posição: perto do clique e sempre inteiro na janela; setas dão a volta', () => {
  const v = { w: 296, h: 400, vw: 1000, vh: 800 };
  assert.deepEqual(M.placeMenu({ ...v, x: 100, y: 100 }), { left: 100, top: 100 }); assert.deepEqual(M.placeMenu({ ...v, x: 990, y: 790 }), { left: 694, top: 392 }); assert.deepEqual(M.placeMenu({ ...v, x: 5, y: 2, h: 2000 }), { left: 8, top: 8 });
  for (const [x, y] of [[0, 0], [999, 0], [0, 799], [500, 400], [-50, -50]]) { const p = M.placeMenu({ ...v, x, y }); assert.ok(p.left >= 8 && p.left + 296 <= 1000 && p.top >= 8 && p.top + 400 <= 800, `${x},${y}`); }
  assert.equal(M.nextIndex(-1, 3, 'ArrowDown'), 0); assert.equal(M.nextIndex(2, 3, 'ArrowDown'), 0); assert.equal(M.nextIndex(0, 3, 'ArrowUp'), 2); assert.equal(M.nextIndex(-1, 3, 'ArrowUp'), 2); assert.equal(M.nextIndex(1, 3, 'End'), 2); assert.equal(M.nextIndex(0, 0, 'ArrowDown'), -1);
});

test('fonte: a escolha mora no meio da tela (não na barra nem no cadastro), sem pré-marcação, e vale para o workspace', () => {
  const g = src('components/TerminalGrid.jsx'), c = src('components/chat/ViewChoice.jsx');
  for (const f of ['components/WorkspaceDialog.jsx', 'pages/Setup.jsx', 'components/Sidebar.jsx']) assert.doesNotMatch(src(f), /ViewChoice|ViewToggle/, f); assert.doesNotMatch(g, /ViewToggle|ch-seg/);
  assert.equal((g.match(/<ViewChoice /g) ?? []).length, 1); assert.match(g, /needsMode\(wsRec, mine\.length, prefs\.view\) \? \(terminals && restorable !== null && /, 'só depois de saber o que está aberto'); assert.match(g, /onPick=\{pickMode\}/);
  assert.match(c, /<h2 id="vc-t">/); assert.equal((c.match(/className="vc-card"/g) ?? []).length, 2); assert.match(c, /<ModeCards busy=\{busy\} onPick=\{pick\} \/>/); assert.doesNotMatch(c, /checked|aria-pressed|recomendad/i);
  const a = src('components/WorkspaceActions.jsx'); assert.match(a, /\/api\/workspaces\/\$\{wsId\}\/settings`, \{ view \}/); assert.match(a, /toSwitch\(sessions, wsId, view\)/);
});

test('fonte: menu pelo botão direito, pelo "+" e pelo "⋯", com teclado e papéis de menu', () => {
  const s = src('components/Sidebar.jsx'), m = src('components/WorkspaceMenu.jsx');
  assert.match(s, /onContextMenu=/); assert.match(s, /panel: 'add'/); assert.match(s, /aria-haspopup="menu" aria-label=\{`Opções de/);
  assert.match(m, /role="menu"/); assert.match(m, /menuitemradio/); for (const k of ['Escape', 'ArrowLeft', 'ArrowRight', 'ArrowDown', 'Home', 'End', 'Tab']) assert.ok(m.includes(`'${k}'`), k);
  for (const t of ['Adicionar terminal', 'Abrir um time', 'Permissões da IA', 'IA padrão', 'Sessões anteriores', 'Copiar o caminho da pasta', 'Editar workspace', 'Excluir workspace', 'Com opções']) assert.ok(m.includes(t), t);
  assert.doesNotMatch(m + s, /api\.(post|del|put)\(/, 'o menu não grava nem abre nada sozinho');
});

test('fonte: acesso total nunca liga sem a confirmação marcada, em nenhum caminho da tela', () => {
  const m = src('components/WorkspaceMenu.jsx'), d = src('components/WorkspaceDialogs.jsx');
  assert.match(m, /if \(p\.id === 'bypass' && ws\.permission !== 'bypass'\) onDialog\(\{ type: 'bypass'/); assert.doesNotMatch(m, /acknowledgeBypass/);
  assert.equal((d.match(/acknowledgeBypass: true/g) ?? []).length, 2); assert.match(d, /if \(!ack \|\| busy\) return;/); assert.match(d, /if \(busy \|\| \(turningOn && !ack\)\) return;/); assert.match(d, /room <= 0 \|\| \(needsAck && !ack\)\) return;/); assert.equal((d.match(/\[ack, setAck\] = useState\(false\)/g) ?? []).length + (d.match(/useState\(1\), \[ack/g) ?? []).length >= 2, true); assert.doesNotMatch(d, /useState\(true\)/);
  assert.match(d, /Os arquivos do projeto não são apagados/); assert.match(d, /trees > 0 \? <Btn kind="primary"/, 'com worktrees, avisa antes de encerrar qualquer terminal');
});

test('encerrar UM terminal: botão direito no terminal (barra lateral, aba, cabeçalho) abre o menu dele; no menu do workspace escolhe qual ou todos', () => {
  const menu = src('components/WorkspaceMenu.jsx'), side = src('components/Sidebar.jsx'), grid = src('components/TerminalGrid.jsx'), dlg = src('components/WorkspaceDialogs.jsx'), acts = src('components/WorkspaceActions.jsx');
  // menu do workspace: com um, encerra ele; com vários, submenu com cada um e "Encerrar todos" no fim
  assert.match(menu, /mine\.length === 1 && <Item[^\n]*onDialog\(\{ type: 'close', wsId: ws\.id, sessionId: mine\[0\]\.id \}\)/);
  assert.match(menu, /mine\.length > 1 && <Item data="close"[^\n]*sub onClick=\{\(\) => go\('close'\)\}/);
  assert.match(menu, /panel === 'close'[\s\S]*mine\.map\(\(s\) => <Item[^\n]*sessionId: s\.id/);
  assert.match(menu, /Encerrar todos \(\$\{mine\.length\}\)[^\n]*onDialog\(\{ type: 'close', wsId: ws\.id \}\)/);
  // o menu de um terminal só tem as ações dele; se ele sumir, o menu fecha
  assert.match(menu, /panel === 'term' && one && <>[\s\S]*sessionId: one\.id/);
  assert.match(menu, /panel === 'term' && !one\)\) closeRef\.current\(\)/);
  // os três lugares do botão direito pedem o painel do terminal, com o id dele
  assert.match(side, /onContextMenu=\{onMenu \? \(e\) => \{ e\.preventDefault\(\); e\.stopPropagation\(\);[^\n]*panel: 'term', sessionId: s\.id/, 'a linha do terminal não abre o menu do workspace');
  assert.match(grid, /const termMenu = \(s\) =>[^\n]*panel: 'term', sessionId: s\.id/);
  assert.match(grid, /onClose=\{\(\) => closeTab\(s\)\} onMenu=\{termMenu\(s\)\}/); assert.match(grid, /onClose=\{\(\) => close\(s\)\} onMenu=\{termMenu\(s\)\}/);
  assert.match(grid, /<header className="oc-ph fx-ph" onContextMenu=\{onMenu \?/);
  // a confirmação encerra SÓ aquele (aberto ou parado); os outros do workspace ficam
  assert.match(dlg, /const live = one \? \[one\] :/); assert.match(acts, /sessionId=\{dialog\.sessionId \?\? null\}/);
});

test('menu: time com Maestro precisa de 1 vaga livre e diz que abre só ele', () => {
  const team = { id: 'tpl_dddddddd', name: 'T', slots: [{ role: 'maestro', provider: 'claude' }, { role: 'builder', provider: 'claude' }, { role: 'reviewer', provider: 'claude' }] };
  const row = M.menuTeams({ squads: [team], providers: [prov('claude')], room: 1 }).mine[0]; assert.equal(row.problem, ''); assert.match(row.summary, /^Abre o Maestro · 3 terminais/);
});
