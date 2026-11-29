import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sectionForPath } from '../src/lib/visitTracking.ts';

test('sections keep route names and drop tokens and codes', () => {
  assert.equal(sectionForPath('/'), 'root');
  assert.equal(sectionForPath('/today'), 'today');
  assert.equal(sectionForPath('/library/vocabulary'), 'library/vocabulary');
  assert.equal(sectionForPath('/shared/0f8c2a7e-1111-2222-3333-444455556666'), 'shared');
  assert.equal(sectionForPath('/shared/groups/abc'), 'shared');
  assert.equal(sectionForPath('/s/AB12CD34'), 's');
  assert.equal(sectionForPath('/Decks'), 'decks');
  assert.equal(sectionForPath('/%E6%97%A5'), 'other');
});

test('admin screens are not counted', () => {
  assert.equal(sectionForPath('/admin'), null);
  assert.equal(sectionForPath('/admin/reports'), null);
});
