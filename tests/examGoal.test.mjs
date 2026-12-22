import { test } from 'node:test';
import assert from 'node:assert/strict';
import { examDate, forecast, forecastSentence, missingNote, nextSittings, readExamGoal } from '../src/lib/examGoal.ts';

const now = new Date(2026, 11, 22, 12);
const deck = (level, n) => ({ level, kind: 'vocabulary', cards: Array.from({ length: n }, (_, i) => ({ id: `${level}-${i}`, front: 'x' })) });
const decks = [deck('N5', 100), deck('N4', 200), deck('N3', 9000)];
const base = { decks, srsCards: [], from: 'N4', level: 'N4', studyDays: [], planned: 20, sitting: '2027-07', now };
const say = input => forecastSentence(forecast(input), input);
const studied = (date, newCardsLearned) => ({ date, cardsReviewed: 5, newCardsLearned });

test('sittings are July and December, after their first Sunday has not come', () => {
  assert.equal(examDate('2027-07'), '2027-07-04');
  assert.equal(examDate('2026-12'), '2026-12-06');
  assert.deepEqual(nextSittings(now), ['2027-07', '2027-12', '2028-07', '2028-12']);
  assert.equal(nextSittings(new Date(2027, 6, 3))[0], '2027-07');
  assert.equal(nextSittings(new Date(2027, 6, 4))[0], '2027-12', 'the day itself is no longer a goal');
});

test('stored goals are checked and a past one is marked', () => {
  assert.equal(readExamGoal(null, now), null);
  assert.equal(readExamGoal({ level: 'N1', sitting: '2027-07' }, now), null);
  assert.equal(readExamGoal({ level: 'N4', sitting: '2027-08' }, now), null);
  assert.deepEqual(readExamGoal({ level: 'N4', sitting: '2027-07' }, now), { level: 'N4', sitting: '2027-07', past: false });
  assert.equal(readExamGoal({ level: 'N4', sitting: '2026-07' }, now).past, true);
});

test('an assumed pace says so, a measured one says current pace', () => {
  assert.match(say(base), /^Nếu học 20 thẻ mới mỗi ngày, bạn học hết thẻ N4 trước kỳ thi khoảng 26 tuần\.$/);
  const studyDays = Array.from({ length: 10 }, (_, i) => studied(`2026-12-${12 + i}`, 10));
  const result = forecast({ ...base, studyDays });
  assert.deepEqual([result.kind, result.assumed, result.runOut], ['early', false, 20 / result.days]);
  assert.match(say({ ...base, studyDays }), /^Với nhịp hiện tại/);
  assert.equal(forecast({ ...base, studyDays: [studied('2026-12-18', 40)] }).assumed, true, 'under a week of history');
});

test('lower levels up to the exam level are counted, and named', () => {
  assert.match(say({ ...base, from: 'N5' }), /thẻ N5 đến N4/);
  assert.equal(forecast({ ...base, from: 'N3', level: 'N4' }).kind, 'early', 'an easier exam counts its own level');
  const srsCards = decks[1].cards.map(card => ({ cardId: card.id, deckType: 'vocabulary', state: 'review' }));
  assert.equal(forecast({ ...base, srsCards }).kind, 'done');
  assert.equal(say({ ...base, srsCards }), 'Bạn đã học qua mọi thẻ N4. Từ giờ chỉ cần ôn đều.');
});

test('just in time, late, and too far', () => {
  const soon = { ...base, sitting: '2027-07' };
  const days = forecast(soon).days;
  assert.equal(forecast({ ...soon, decks: [deck('N4', days * 2)], planned: 2 }).kind, 'justInTime');
  const late = forecast({ ...soon, decks: [deck('N4', days * 8)], planned: 2 });
  assert.deepEqual([late.kind, late.extra], ['late', 6]);
  assert.match(say({ ...soon, decks: [deck('N4', days * 8)], planned: 2 }), /^Thêm khoảng 6 thẻ mới mỗi ngày là kịp học hết thẻ N4\.$/);
  const near = new Date(2027, 5, 20);
  const far = { ...base, now: near, decks: [deck('N4', 3000)], planned: 20 };
  assert.equal(say(far), 'Nhịp này hợp với kỳ tháng 12/2027 hơn.');
  assert.equal(forecast({ ...far, decks: [deck('N4', 90000)] }).sitting, null);
  assert.equal(forecast({ ...base, planned: 0 }).kind, 'late');
});

test('a level without some kind of card says so', async () => {
  const { slimDecks } = await import('../src/components/dashboard/todayData.ts');
  const { readFileSync } = await import('node:fs');
  const real = slimDecks(JSON.parse(readFileSync(new URL('../public/data/today.json', import.meta.url))));
  assert.equal(missingNote(real, 'N4'), '');
  assert.equal(missingNote(real, 'N2'), 'SỔ NHẬT chưa có thẻ từ vựng N2, bạn cần học thêm nguồn khác.');
  assert.equal(missingNote(real, 'N1'), 'SỔ NHẬT chưa có thẻ từ vựng và ngữ pháp N1, bạn cần học thêm nguồn khác.');
});
