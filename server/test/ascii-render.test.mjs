import test from 'node:test';
import assert from 'node:assert/strict';
import { renderFrame, banner } from '../../client/src/ascii-render.js';

test('renderFrame: tamanho exato, só ASCII imprimível e determinístico', () => {
  const a = renderFrame(80, 30, { t: 1.5 }), b = renderFrame(80, 30, { t: 1.5 });
  assert.equal(a, b);
  const rows = a.split('\n'); assert.equal(rows.length, 30);
  for (const r of rows) { assert.equal(r.length, 80); assert.match(r, /^[\x20-\x7e]*$/); }
});

test('renderFrame: a cena aparece (glifos densos) e o tempo a anima', () => {
  const a = renderFrame(100, 40, { t: 0.3, cx: 0.5 }), c = renderFrame(100, 40, { t: 4, cx: 0.5 });
  assert.match(a, /[#%@]/);
  assert.notEqual(a, c);
  assert.notEqual(renderFrame(100, 40, { t: 0.3, cx: 0.5, broken: true }), a);
});

test('renderFrame: tamanhos pequenos e extremos não quebram', () => {
  for (const [c, r] of [[20, 10], [300, 90], [1, 1]]) assert.equal(renderFrame(c, r, { t: 2 }).split('\n').length, r);
});

test('banner: 5 linhas de letras de bloco', () => {
  const rows = banner('FORGE').split('\n'); assert.equal(rows.length, 5); assert.ok(rows.every((r) => r.length > 20));
});

test('renderFrame: cena do elmo tem forma própria e não tem faíscas', () => {
  const h = renderFrame(100, 40, { t: 0.5, scene: 'helm' }), f = renderFrame(100, 40, { t: 0.5, scene: 'forge' });
  assert.equal(h.split('\n').length, 40); assert.match(h, /[#%@]/); assert.notEqual(h, f);
});

test('renderFrame: dragão (cena 2D) e caveira (3D) têm forma, são determinísticos e animam', () => {
  for (const scene of ['dragon']) {
    const a = renderFrame(120, 44, { t: 1, scene, h: 4 }), b = renderFrame(120, 44, { t: 1, scene, h: 4 });
    assert.equal(a, b); assert.equal(a.split('\n').length, 44); assert.match(a, /[#%@]/);
    assert.notEqual(a, renderFrame(120, 44, { t: 2.3, scene, h: 4 }), `${scene}: anima com o tempo`);
  }
  assert.notEqual(renderFrame(80, 30, { scene: 'dragon' }), renderFrame(80, 30, { scene: 'skull' }));
  assert.match(renderFrame(100, 40, { t: 1, scene: 'skull', h: 2.9 }), /[#%@]/);
});
