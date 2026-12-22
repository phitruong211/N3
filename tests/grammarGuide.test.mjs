import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseGuide, lessonCards, patternKeys } from '../src/lib/grammarGuide.ts';
import { normalizeGrammarCard } from '../src/lib/grammarData.ts';

test('patternKeys drops 〜, notes in brackets and splits alternatives', () => {
  assert.deepEqual(patternKeys('〜たとたん(に) / 〜最中だ'), ['たとたん', '最中だ']);
  assert.deepEqual(patternKeys('〜うちに (thay đổi)'), ['うちに']);
});

test('the guide becomes lessons whose pattern rows become unique cards', () => {
  const guide = parseGuide(readFileSync(new URL('../src/data/guide/N2.md', import.meta.url), 'utf8'));
  const grammar = JSON.parse(readFileSync(new URL('../public/data/grammarN2.json', import.meta.url), 'utf8')).map((item, i) => normalizeGrammarCard(item, 'N2', i));
  assert.ok(guide.lessons.length >= 10);
  const cards = lessonCards(guide.lessons, 'N2', grammar);
  assert.ok(cards.length > 120, `${cards.length}`);
  assert.equal(new Set(cards.map(card => card.id)).size, cards.length);
  assert.ok(cards.some(card => !card.id.startsWith('guide-')), 'reuses built-in cards');
});

test('a blank line between two tables keeps them apart', () => {
  const guide = parseGuide('## 1. A\n| Mẫu | Nghĩa |\n| --- | --- |\n| 〜と | a |\n\n| Cặp | Khác |\n| --- | --- |\n| x vs y | b |');
  assert.deepEqual(guide.lessons[0].blocks.map(block => [block.head[0], block.rows.length]), [['Mẫu', 1], ['Cặp', 1]]);
});
