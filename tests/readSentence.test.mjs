import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readSentence } from '../src/lib/readSentence.ts';

const ex = (japanese, meaning = 'nghĩa') => ({ japanese, reading: 'よみ', meaning });
const pools = {
  vocabulary: [
    { id: 'a', tu: '学生', examples: [ex('学生。'), ex('私は学生ではありません。'), ex('あの学生は本を読む。')] },
    { id: 'b', tu: '本', examples: [ex('日本に行きたいです。'), ex('これは私の本です。')] },
    { id: 'c', tu: '飲む', examples: [ex('お茶を飲みます。')] },
    { id: 'd', tu: 'パン', examples: [ex('フライパンを買いました。')] },
    { id: 'e', tu: '私', examples: [ex('私はベトナム人です。', '')] },
    { id: 'f', tu: '読む' },
  ],
  kanji: [],
  grammar: [
    { id: 'g', pattern: '～うちに', examples: [ex('若いうちに、旅行します。')] },
    { id: 'h', pattern: 'N1 は N2 です', examples: [ex('私は学生です。')] },
  ],
};
const pick = (ids, studied = [], kind = 'vocabulary') => readSentence(ids.map(id => ({ id, kind })), pools,
  studied.map(cardId => ({ cardId, deckType: 'vocabulary', state: 'review' })));

test('the shortest fitting sentence, with the word marked', () => {
  assert.deepEqual(pick(['a']), { sentence: 'あの学生は本を読む。', reading: 'よみ', meaning: 'nghĩa', mark: [2, 2], word: '学生' });
});

test('sentences with other studied words come first', () => {
  assert.equal(pick(['a'], ['f']).sentence, 'あの学生は本を読む。');
  assert.equal(pick(['a'], ['e']).sentence, '私は学生ではありません。');
});

test('a word inside another word does not count', () => {
  assert.equal(pick(['b']).sentence, 'これは私の本です。');
  assert.equal(pick(['d']), null);
});

test('nothing rather than a guess', () => {
  assert.equal(pick([]), null);
  assert.equal(pick(['c']), null, 'conjugated, not as written');
  assert.equal(pick(['e']), null, 'no meaning');
  assert.equal(pick(['missing']), null);
  assert.equal(pick(['h'], [], 'grammar'), null, 'a pattern with slots cannot be marked');
  assert.deepEqual(pick(['g'], [], 'grammar').mark, [2, 3]);
});
