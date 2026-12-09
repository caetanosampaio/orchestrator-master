import test from 'node:test';
import assert from 'node:assert/strict';

test('falha só acende o botão do Maestro até ser vista; segue na linha do tempo', async () => {
  const { unseenFailed, timelineRows } = await import('../../client/src/maestro-view.js');
  const tasks = [{ id: 'a', status: 'failed', toTitle: 'x' }, { id: 'b', status: 'failed' }, { id: 'c', status: 'done' }, { id: 'd', status: 'pending' }, null];
  assert.deepEqual(unseenFailed(tasks).map((t) => t.id), ['a', 'b']);
  assert.deepEqual(unseenFailed(tasks, new Set(['a'])).map((t) => t.id), ['b']);
  assert.equal(unseenFailed(tasks, new Set(['a', 'b'])).length, 0, 'vistas: o contador zera');
  assert.ok(timelineRows(tasks).some((r) => r.id === 'a'), 'a falha vista continua na linha do tempo');
  assert.deepEqual(unseenFailed(undefined), []);
  // falha de antes desta abertura do app é histórico: não acende o botão (só a desta sessão)
  const old = { id: 'o', status: 'failed', createdAt: '2026-12-01T10:00:00.000Z' }, fresh = { id: 'n', status: 'failed', doneAt: '2026-12-09T22:00:00.000Z' };
  assert.deepEqual(unseenFailed([old, fresh], new Set(), Date.parse('2026-12-09T21:00:00.000Z')).map((t) => t.id), ['n']);
  assert.deepEqual(unseenFailed([old], new Set()).map((t) => t.id), ['o'], 'sem since, tudo conta');
});
