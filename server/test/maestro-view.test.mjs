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
});
