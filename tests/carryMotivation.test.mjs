import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { createLearningStorage } from '../src/lib/storage.ts';
import { carryMotivation } from '../src/lib/carryMotivation.ts';
import { formatDate } from '../src/lib/srs.ts';

const data = new Map();
beforeEach(() => {
  data.clear();
  globalThis.localStorage = { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value), removeItem: key => data.delete(key) };
});
const day = (date, cardsReviewed) => ({ date, cardsReviewed, newCardsLearned: 0, accuracy: 1, timeSpent: 1 });

test('raising the goal first stamps what the old goal had earned', () => {
  const storage = createLearningStorage('guest');
  storage.saveSettings({ ...storage.getSettings(), dailyGoal: 10 });
  storage.setJSON('n3_study_days', [day('2026-01-01', 12), day('2026-01-02', 4), day(formatDate(new Date()), 15)]);
  storage.saveSettings({ ...storage.getSettings(), dailyGoal: 30 });
  assert.deepEqual(storage.getJSON('full_pages_v1', []), ['2026-01-01'], 'today stays live');
  storage.saveSettings({ ...storage.getSettings(), theme: 'dark' });
  assert.deepEqual(storage.getJSON('full_pages_v1', []), ['2026-01-01']);
});

test('a guest takes full pages, exam goal and level into the account', () => {
  const guest = createLearningStorage('guest'), user = createLearningStorage('user:A');
  guest.setJSON('n3_study_days', [day('2026-01-03', 25), day('2026-01-04', 2)]);
  guest.setJSON('full_pages_v1', ['2026-01-02']);
  guest.setJSON('exam_goal', { level: 'N4', sitting: '2027-07' });
  guest.setJSON('target_level', 'N4');
  user.setJSON('full_pages_v1', ['2026-01-01', '2026-01-02']);
  carryMotivation(guest, user, '2026-02-01');
  assert.deepEqual(user.getJSON('full_pages_v1', []), ['2026-01-01', '2026-01-02', '2026-01-03']);
  assert.deepEqual(user.getJSON('exam_goal', null), { level: 'N4', sitting: '2027-07' });
  assert.equal(user.getJSON('target_level', null), 'N4');
  assert.deepEqual([guest.getJSON('full_pages_v1', []), guest.getJSON('exam_goal', null), guest.getJSON('target_level', null)], [[], null, 'N4']);

  guest.setJSON('exam_goal', { level: 'N2', sitting: '2027-12' });
  carryMotivation(guest, user, '2026-02-01');
  assert.equal(user.getJSON('exam_goal', null).level, 'N4', 'the account keeps its own');
});
