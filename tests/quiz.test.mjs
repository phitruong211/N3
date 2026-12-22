import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateCheck, generateQuiz, isTypedCorrect, quizPoolSize } from '../src/lib/quiz.ts';

const vocab = (i, kanji, hiragana, meaning) => ({ id: `v${i}`, kanji, hiragana, meaning, level: 'N5' });
const pools = {
  vocabulary: [vocab(1, '学校', 'がっこう', 'trường học'), vocab(2, '先生', 'せんせい', 'giáo viên'), vocab(3, '水', 'みず', 'nước'),
    vocab(4, '本', 'ほん', 'sách'), vocab(5, '山', 'やま', 'núi'), vocab(6, 'テレビ', 'テレビ', 'tivi'), vocab(7, '川', 'かわ', 'nước')],
  kanji: [],
  grammar: [1, 2, 3, 4].map(i => ({ id: `g${i}`, pattern: `mẫu ${i}`, meaning: `nghĩa ${i}`, examples: i === 4 ? [] : [{ japanese: `câu ${i}`, reading: '', meaning: `dịch ${i}` }] })),
};

test('every multiple-choice question has the answer once among distinct options', () => {
  for (const type of ['vocab-meaning', 'vocab-reading', 'vocab-reverse', 'grammar-meaning', 'grammar-sentence']) {
    for (const q of generateQuiz(type, pools, 10)) {
      assert.equal(new Set(q.options).size, q.options.length, `${type}: duplicate option`);
      assert.equal(q.options.filter(option => option === q.correctAnswer).length, 1, `${type}: answer must appear once`);
    }
  }
});

test('reading quizzes skip kana-only words and sentence quizzes skip patterns without an example', () => {
  assert.equal(quizPoolSize('vocab-reading', pools), 6);
  assert.equal(quizPoolSize('typing', pools), 6);
  assert.equal(quizPoolSize('grammar-sentence', pools), 3);
  assert.equal(quizPoolSize('kanji-meaning', pools), 0);
});

test('typed questions have no options and grammar questions bookmark as grammar', () => {
  assert.deepEqual(generateQuiz('typing', pools, 3).map(q => q.options), [[], [], []]);
  assert.ok(generateQuiz('grammar-meaning', pools, 2).every(q => q.itemType === 'grammar'));
});

test('a typed reading is accepted in hiragana, katakana or romaji, and nothing else', () => {
  assert.ok(isTypedCorrect(' がっこう ', 'がっこう'));
  assert.ok(isTypedCorrect('gakkou', 'がっこう'));
  assert.ok(isTypedCorrect('Sensei', 'せんせい'));
  assert.ok(isTypedCorrect('terebi', 'テレビ'));
  assert.ok(isTypedCorrect('ガッコウ', 'がっこう'));
  assert.ok(!isTypedCorrect('gako', 'がっこう'));
  assert.ok(!isTypedCorrect('', 'がっこう'));
});

test('onlyIds limits the questions while wrong answers still come from the whole pool', () => {
  const [q, ...rest] = generateQuiz('vocab-meaning', pools, 10, new Set(['v1']));
  assert.equal(rest.length, 0);
  assert.equal(q.itemId, 'v1');
  assert.equal(q.options.length, 4);
});

test('a check asks about exactly the given items, with unique ids and unknown ids skipped', () => {
  const items = [{ kind: 'vocabulary', id: 'v1' }, { kind: 'grammar', id: 'g2' }, { kind: 'vocabulary', id: 'g1' }, { kind: 'kanji', id: 'nope' }];
  const questions = generateCheck(items, pools, 10);
  assert.deepEqual(questions.map(q => q.itemId).sort(), ['g2', 'v1']);
  assert.equal(new Set(questions.map(q => q.id)).size, 2);
});

test('check distractors stay in the word level when it has enough of them', () => {
  const n1 = [1, 2, 3, 4, 5].map(i => ({ ...vocab(`n1-${i}`, `語${i}`, `ご${i}`, `khó ${i}`), level: 'N1' }));
  for (let run = 0; run < 20; run++) {
    const [q] = generateCheck([{ kind: 'vocabulary', id: 'vn1-1' }], { ...pools, vocabulary: [...pools.vocabulary, ...n1] });
    assert.ok(q.options.every(option => option.startsWith('khó')), q.options.join());
  }
});
