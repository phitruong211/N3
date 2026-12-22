import test from 'node:test';
import assert from 'node:assert/strict';
import { byLevel } from '../src/components/library/byLevel.ts';

test('library lists start at N5 and keep the data order inside a level', () => {
  const items = [['a', 'N3'], ['b', 'N5'], ['c', 'N1'], ['d', 'N5'], ['e', 'N4']].map(([id, level]) => ({ id, level }));
  assert.equal(byLevel(items).map(item => item.id).join(''), 'bdeac');
  assert.equal(items[0].id, 'a');
});
