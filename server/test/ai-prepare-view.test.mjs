// Estado de cada IA na tela de preparação (client/src/ai-prepare-view.js): função pura.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { providerStates, installLabel } from '../../client/src/ai-prepare-view.js';

const recipes = [
  { id: 'claude', automatic: true, needsNode: false, login: 'command', loginHint: 'Entre no navegador.', manual: null },
  { id: 'codex', automatic: true, needsNode: true, login: 'terminal', loginHint: 'Escolha Sign in with ChatGPT.', manual: 'npm i -g @openai/codex' },
  { id: 'cursor', automatic: false, needsNode: false, login: 'terminal', loginHint: '', manual: 'curl https://cursor.com/install -fsS | bash' },
];
const providers = [{ id: 'claude', label: 'Claude Code', available: true }, { id: 'codex', label: 'Codex CLI', available: true }, { id: 'cursor', label: 'Cursor CLI', available: false }];

test('três estados: pronta (instalada e logada), instalada (falta entrar) e não instalada; as prontas vêm primeiro', () => {
  const accounts = [{ id: 'a', provider: 'claude', status: { loggedIn: true, plan: 'max', email: 'a@b.co' } }];
  const rows = providerStates({ accounts, providers, recipes });
  assert.deepEqual(rows.map((r) => [r.id, r.state]), [['claude', 'ready'], ['codex', 'installed'], ['cursor', 'missing']]);
  assert.match(rows[0].detail, /a@b\.co · Max/); assert.match(rows[1].detail, /login é feito na tela da própria IA/); assert.match(rows[2].detail, /curl https:\/\/cursor\.com/, 'sem receita automática: mostra o passo manual');
  assert.equal(installLabel(rows[0]), null); assert.equal(installLabel(rows[1]), 'Abrir e entrar'); assert.equal(installLabel(rows[2]), null, 'sem instalação automática não há botão');
});

test('IA do Claude instalada mas sem login: o botão é "Entrar"; não instalada com receita: "Instalar e entrar"', () => {
  const r = providerStates({ accounts: [{ id: 'a', provider: 'claude', status: { loggedIn: false } }], providers: [{ id: 'claude', label: 'Claude Code', available: true }, { id: 'codex', label: 'Codex CLI', available: false }], recipes });
  assert.equal(installLabel(r.find((x) => x.id === 'claude')), 'Entrar'); assert.equal(installLabel(r.find((x) => x.id === 'codex')), 'Instalar e entrar');
});

test('instalação em andamento ou falha é da linha da IA certa; entradas estranhas não quebram', () => {
  const r = providerStates({ providers, recipes, install: { state: 'running', provider: 'codex', lines: [] } });
  assert.equal(r.find((x) => x.id === 'codex').installing, true); assert.equal(r.find((x) => x.id === 'claude').installing, false);
  assert.match(providerStates({ providers, recipes, install: { state: 'failed', provider: 'cursor', error: 'deu ruim' } }).find((x) => x.id === 'cursor').failed, /deu ruim/);
  assert.deepEqual(providerStates({}), []); assert.deepEqual(providerStates({ recipes: [null, 5, { id: 7 }] }), []);
});

test('falha antiga só aparece na linha não instalada; instalação concluída sem a IA no PATH explica o que fazer', () => {
  const rows = providerStates({ providers, recipes, accounts: [{ id: 'a', provider: 'claude', status: { loggedIn: true } }], install: { state: 'failed', provider: 'claude', error: 'x' } });
  assert.equal(rows.find((r) => r.id === 'claude').failed, null, 'o Claude está pronto: a falha antiga não aparece');
  const done = providerStates({ providers, recipes, install: { state: 'done', provider: 'cursor', lines: [] } }).find((r) => r.id === 'cursor');
  assert.match(done.detail, /Reabra o FORGE/);
});

test('login em terminal: a dica da IA segue num aviso quando o terminal abre (a tela de preparação fecha)', () => {
  const src = fs.readFileSync(new URL('../../client/src/components/AiPrepare.jsx', import.meta.url), 'utf8'), store = fs.readFileSync(new URL('../../client/src/store.jsx', import.meta.url), 'utf8');
  assert.ok(src.includes("store.notify?.(row.loginHint, 'info', 20000)"), 'abre o terminal e mostra a dica');
  assert.ok(store.includes("notify = useCallback((text, kind = 'info', ms = 4500) =>") && store.includes('? null : t)), ms);'),'o aviso aceita duração e mantém 4,5 s como padrão');
});
