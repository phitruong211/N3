import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planSession, sessionLevel, sessionSize, estimateMinutes, layoutPage } from '../src/lib/dailySession.ts';

const deck = (level, kind, n) => ({ level, kind, cards: Array.from({ length: n }, (_, i) => ({ id: `${level}${kind[0]}${i}`, front: `${kind[0]}${i}` })) });
const decks = [deck('N5', 'vocabulary', 20), deck('N5', 'kanji', 5), deck('N5', 'grammar', 3), deck('N4', 'vocabulary', 4)];
const now = new Date(2026, 5, 15, 12);
const at = (day, hour, minute = 0) => new Date(2026, 5, day, hour, minute).toISOString();
const card = (cardId, more) => ({ cardId, deckType: 'vocabulary', state: 'review', dueDate: at(30, 0), lastReviewedAt: at(1, 9), firstReviewedAt: at(1, 9), ...more });
const plan = (more) => planSession({ decks, srsCards: [], level: 'N5', size: 10, dailyNewLimit: 20, now, ...more });
const ids = items => items.map(item => item.id);

test('new cards follow the 7/2/1 pattern in deck order', () => {
  const result = plan({});
  assert.equal(result.items.map(item => item.kind[0]).join(''), 'vvvkvvkvvg');
  assert.deepEqual(ids(result.items).slice(0, 4), ['N5v0', 'N5v1', 'N5v2', 'N5k0']);
  assert.deepEqual([result.due, result.fresh, result.done, result.backlog], [0, 10, 0, 0]);
  assert.equal(result.items[0].key, 'vocabulary:N5v0');
});

test('done first without using size, then oldest due, with the rest as backlog', () => {
  const srsCards = [
    card('N5v0', { lastReviewedAt: at(15, 10) }),
    card('N5v1', { lastReviewedAt: at(15, 8) }),
    card('N5v2', { dueDate: at(14, 0) }),
    card('N5v3', { dueDate: at(10, 0) }),
    card('N5v4', { dueDate: at(12, 0) }),
    card('N5v5', { dueDate: at(15, 11), lastReviewedAt: at(15, 11) }),
    card('my-own-card', { dueDate: at(1, 0) }),
  ];
  const result = plan({ srsCards, size: 3 });
  assert.deepEqual(ids(result.items), ['N5v1', 'N5v0', 'N5v3', 'N5v4', 'N5v2']);
  assert.deepEqual(result.items.map(item => item.state), ['done', 'done', 'due', 'due', 'due']);
  assert.deepEqual([result.due, result.fresh, result.done, result.backlog], [3, 0, 2, 1]);
});

test('the daily new limit counts cards first seen today; limit 0 gives none', () => {
  const srsCards = [card('N5v0', { firstReviewedAt: at(15, 9), lastReviewedAt: at(15, 9) }), card('N5v1', { firstReviewedAt: null, lastReviewedAt: at(15, 9) })];
  assert.equal(plan({ srsCards, dailyNewLimit: 5 }).fresh, 3);
  assert.equal(plan({ dailyNewLimit: 0 }).items.length, 0);
  assert.equal(plan({ decks: [] }).items.length, 0);
});

test('a state "new" record is still fresh', () => {
  assert.equal(plan({ srsCards: [card('N5v0', { state: 'new', lastReviewedAt: null })] }).items[0].id, 'N5v0');
});

test('midnight splits done days', () => {
  const srsCards = [card('N5v0', { lastReviewedAt: at(14, 23, 59) }), card('N5v1', { lastReviewedAt: at(15, 0) })];
  assert.deepEqual(ids(plan({ srsCards, dailyNewLimit: 0 }).items), ['N5v1']);
});

test('kinds fill in for each other, then the next level', () => {
  const small = [deck('N5', 'kanji', 2), deck('N4', 'vocabulary', 4), deck('N3', 'grammar', 4)];
  assert.deepEqual(ids(plan({ decks: small, size: 8 }).items), ['N5k0', 'N5k1', 'N4v0', 'N4v1', 'N4v2', 'N4v3', 'N3g0', 'N3g1']);
  assert.equal(plan({ decks: small, level: 'N3', size: 8 }).fresh, 4);
});

test('session level: stored target, else latest review, else N5', () => {
  const srsCards = [card('N5v0', {}), card('N4v0', { lastReviewedAt: at(2, 9) }), card('unknown', { lastReviewedAt: at(3, 9) })];
  assert.equal(sessionLevel('N2', srsCards, decks), 'N2');
  assert.equal(sessionLevel('x', srsCards, decks), 'N4');
  assert.equal(sessionLevel(null, [], decks), 'N5');
});

test('session size and minutes', () => {
  assert.deepEqual([sessionSize(20, 0), sessionSize(20, 19), sessionSize(200, 0)], [20, 5, 60]);
  assert.equal(estimateMinutes(20, []), 8);
  assert.equal(estimateMinutes(20, [{ cardsReviewed: 10, timeSpent: 10 }, { cardsReviewed: 4, timeSpent: 100 }, { cardsReviewed: 9, timeSpent: 0 }]), 20);
  assert.equal(estimateMinutes(0, []), 1);
});

const text = ({ cells }) => cells.map(cell => cell.char || '□').join('');

test('layout: one code point per cell, a blank between words, none at a column top', () => {
  const page = layoutPage([{ front: '～は (chủ đề)' }, { front: 'これ／それ' }, { front: '𠮟る' }, { front: '何（なに／なん）' }], 4);
  assert.equal(text(page), 'は□これ𠮟る□何'); // no blank before 𠮟: it starts a column
  assert.equal(page.cols, 2);
  assert.deepEqual(page.cells.at(-1), { char: '何', item: 3, row: 3, col: 1 });
  assert.equal(text(layoutPage([{ front: 'ab' }, { front: 'cd' }], 2)), 'abcd');
  assert.equal(text(layoutPage([{ front: 'abc' }, { front: 'def' }], 5)), 'abc□def');
});

test('layout: long words are capped, empty ones skipped, empty input is empty', () => {
  assert.equal(layoutPage([{ front: 'あいうえおかきくけこ' }], 10).cells.length, 8);
  assert.equal(text(layoutPage([{ front: 'a' }, { front: '（x）' }, { front: 'b' }], 10)), 'a□b');
  assert.deepEqual(layoutPage([], 10), { cells: [], cols: 0 });
});

test('layout: grammar slots and notes become one 〜, never at either end', () => {
  const written = (front, kind = 'grammar') => layoutPage([{ front, kind }], 20).cells.map(cell => cell.char).join('');
  assert.equal(written('N1 は N2 です'), 'は〜です');
  assert.equal(written('V て、V て (nối hành động)'), 'て、〜て');
  assert.equal(written('な形容詞／N + で'), 'な形容詞');
  assert.equal(written('Aい + です'), 'です');
  assert.equal(written('ぜんぜん + phủ định'), 'ぜんぜん');
  assert.equal(written('Nhóm động từ (I・II・III)'), '文型');
  assert.equal(written('Tシャツ', 'vocabulary'), 'Tシャツ');
});
