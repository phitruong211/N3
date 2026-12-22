import test from 'node:test';
import assert from 'node:assert/strict';
import { doneSentence, greeting, planSentence, recentPages, wordOfDay } from '../src/components/dashboard/todayData.ts';

test('greeting keeps its cut-offs', () => {
  const cases = [[0, 'Chào buổi sáng'], [10, 'Chào buổi sáng'], [11, 'Chào buổi trưa'], [13, 'Chào buổi trưa'],
    [14, 'Chào buổi chiều'], [17, 'Chào buổi chiều'], [18, 'Chào buổi tối'], [23, 'Chào buổi tối']];
  for (const [hour, expected] of cases) assert.equal(greeting(hour), expected, `hour ${hour}`);
});

test('recent pages: 14 local days ending today, filled by the goal, across a year border', () => {
  const pages = recentPages([
    { date: '2025-12-29', cardsReviewed: 24, timeSpent: 9.2 }, { date: '2025-12-31', cardsReviewed: 5, timeSpent: 0 },
    { date: '2025-12-01', cardsReviewed: 99, timeSpent: 1 },
  ], 20, new Date(2026, 0, 1));
  assert.equal(pages.length, 14);
  assert.equal(pages[0].date, '2025-12-19');
  assert.equal(pages[13].label, 'Hôm nay');
  assert.deepEqual(pages[10], { date: '2025-12-29', label: 'T2 29/12', text: 'Thứ hai 29/12: 24 thẻ, 9 phút', fill: 1, complete: true });
  assert.deepEqual([pages[12].fill, pages[12].complete, pages[12].text], [.25, false, 'Thứ tư 31/12: 5 thẻ']);
  assert.equal(pages[13].text, 'Thứ năm 1/1: chưa học');
  assert.equal(pages.filter(page => page.fill > 0).length, 2);
});

test('sentences leave out what is zero', () => {
  assert.equal(planSentence({ due: 12, fresh: 8, backlog: 34 }, 8), '12 thẻ ôn lại, 8 thẻ mới, khoảng 8 phút. Còn 34 thẻ đến hạn cho buổi sau.');
  assert.equal(planSentence({ due: 0, fresh: 8, backlog: 0 }, 3), '8 thẻ mới, khoảng 3 phút.');
  assert.equal(planSentence({ due: 4, fresh: 0, backlog: 0 }, 2), '4 thẻ ôn lại, khoảng 2 phút.');
  assert.equal(planSentence({ due: 0, fresh: 0, backlog: 0 }, 1), '');
  assert.equal(doneSentence(24, 11.4), 'Trang hôm nay đã kín. 24 thẻ, 11 phút.');
  assert.equal(doneSentence(24, 0), 'Trang hôm nay đã kín. 24 thẻ.');
  assert.equal(doneSentence(0, 0), 'Trang hôm nay đã kín.');
});

test('word of the day is stable within a day and empty-safe', () => {
  const words = Array.from({ length: 500 }, (_, i) => i);
  assert.equal(wordOfDay([], new Date(2026, 9, 20)), null);
  assert.equal(wordOfDay(words, new Date(2026, 9, 20, 1)), wordOfDay(words, new Date(2026, 9, 20, 23)));
  const picks = new Set(Array.from({ length: 14 }, (_, i) => wordOfDay(words, new Date(2026, 9, 1 + i))));
  assert.ok(picks.size >= 10, 'neighbouring days should rarely repeat');
});
