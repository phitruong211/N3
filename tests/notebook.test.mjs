import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bookState, dayGap, fullPages, goalFor, isReturning, kanjiNumber, pagePlace } from '../src/lib/notebook.ts';
import { recentPages } from '../src/components/dashboard/todayData.ts';

const day = (date, cardsReviewed) => ({ date, cardsReviewed, newCardsLearned: 0, timeSpent: 0 });
const days = [day('2026-12-18', 12), day('2026-12-19', 3), day('2026-12-22', 12)];

test('past pages stay full when the goal is raised', () => {
  const stored = fullPages([], days, 10, '2026-12-22', true);
  assert.deepEqual(stored, ['2026-12-18', '2026-12-22']);
  assert.deepEqual(fullPages(stored, days, 20, '2026-12-23', false), stored);
  assert.deepEqual(fullPages(['2026-12-01', '2026-12-01', 'x', 7], [], 20, '2026-12-23', false), ['2026-12-01']);
  assert.deepEqual(fullPages('broken', days, 0, '2026-12-23', false), []);
});

test('today follows the live rule, not storage or the goal', () => {
  const stored = ['2026-12-22'];
  assert.deepEqual(fullPages(stored, days, 10, '2026-12-22', false), ['2026-12-18'], 'undone today is not stamped');
  assert.deepEqual(fullPages(stored, [], 10, '2026-12-22', null), stored, 'unknown keeps what was recorded');
  assert.deepEqual(fullPages([], days, 10, '2026-12-22', null), ['2026-12-18'], 'unknown never adds today');
  assert.deepEqual(fullPages([], [], 20, '2026-12-22', true), ['2026-12-22'], 'nothing left counts as full');
});

test('twenty pages make a book', () => {
  const pages = Array.from({ length: 41 }, (_, i) => `p${String(i).padStart(2, '0')}`);
  assert.deepEqual(bookState([]), { books: [], current: { n: 1, pages: 0 }, total: 0 });
  assert.deepEqual(bookState(pages.slice(0, 19)).books, []);
  assert.deepEqual(bookState(pages), { books: [{ n: 1, from: 'p00', to: 'p19' }, { n: 2, from: 'p20', to: 'p39' }], current: { n: 3, pages: 1 }, total: 41 });
  assert.deepEqual(pagePlace(20), { book: 1, page: 20 });
  assert.deepEqual(pagePlace(27), { book: 2, page: 7 });
});

test('a short day lowers the goal for that date only', () => {
  assert.equal(goalFor('2026-12-22', '2026-12-22', 20), 5);
  assert.equal(goalFor('2026-12-22', '2026-12-22', 3), 3);
  assert.equal(goalFor('2026-12-23', '2026-12-22', 20), 20);
  assert.equal(goalFor('2026-12-23', null, 20), 20);
});

test('returning means three days or more, counted on the calendar', () => {
  assert.equal(isReturning([], '2026-12-22'), false);
  assert.equal(isReturning([day('2026-12-20', 4)], '2026-12-22'), false);
  assert.equal(isReturning([day('2026-12-19', 4)], '2026-12-22'), true);
  assert.equal(isReturning([day('2026-12-19', 4), day('2026-12-22', 1)], '2026-12-22'), false, 'already started today');
  assert.equal(isReturning([day('2026-12-19', 4), day('2026-12-21', 0)], '2026-12-22'), true, 'viewing is not studying');
  assert.equal(dayGap('2026-03-07', '2026-03-10'), 3);
  assert.equal(dayGap('2026-10-31', '2026-11-03'), 3);
});

test('recent pages show the recorded stamps', () => {
  const pages = recentPages([day('2026-12-18', 5), day('2026-12-19', 30)], 20, new Date(2026, 11, 22), 14, new Set(['2026-12-18']));
  const at = date => pages.find(page => page.date === date);
  assert.deepEqual([at('2026-12-18').fill, at('2026-12-18').complete], [1, true]);
  assert.equal(at('2026-12-19').complete, false);
});

test('volume numbers in kanji', () => {
  assert.deepEqual([1, 2, 10, 11, 20, 42, 99, 100].map(kanjiNumber), ['一', '二', '十', '十一', '二十', '四十二', '九十九', '100']);
});
