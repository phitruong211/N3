import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { chunks, formula, lessonSteps, levelLessons, locate, pairSection, pairSide, pairSides, passed, plain, savedScore, tooClose } from '../src/lib/lessons.ts';

const read = path => readFileSync(new URL(`../src/data/${path}`, import.meta.url), 'utf8');
const groups = JSON.parse(read('lessons/n4n3.json'));
const checks = JSON.parse(read('lessons/n4n3-check.json'));
const n2 = read('guide/N2.md');
const LEVELS = ['N4', 'N3', 'N2'];
const lessons = Object.fromEntries(LEVELS.map(level => [level, levelLessons(level, groups, n2)]));
const stepsOf = (level, i, random) => lessonSteps(level, lessons[level], i, checks, groups, random);
/** A repeatable Math.random. */
const seeded = seed => () => (seed = (seed * 48271) % 2147483647) / 2147483647;

test('locate marks the pattern, conjugated or given outright', () => {
  assert.deepEqual(locate({ n: '〜たとたん(に)', jp: '窓を開けたとたん、風が入った。' }), [4, 4]);
  assert.deepEqual(locate({ n: '〜てくる', jp: 'だんだん暑くなってきた。', hl: 'てきた' }), [8, 3]);
  assert.deepEqual(locate({ n: '〜際(に)', jp: 'お帰りの際は、ご注意ください。' }), [4, 1]);
  assert.equal(locate({ n: '〜とき', jp: 'ありがとう。' }), null);
});

test('every lesson pattern has a name, a meaning and an example', () => {
  assert.equal(groups.length, 12);
  for (const level of LEVELS) for (const g of lessons[level]) for (const p of g.pats) assert.ok(p.n && p.m && p.jp, `${level} ${g.short} #${p.id}`);
});

test('a level keeps only its own patterns and no pair is lost', () => {
  assert.equal(lessons.N4.length, 11);
  assert.equal(lessons.N3.length, 12);
  for (const level of ['N4', 'N3']) for (const g of lessons[level]) assert.ok(g.pats.every(p => p.lv.includes(level)));
  for (const g of groups) for (const pair of g.pairs) {
    assert.ok(['N4', 'N3'].some(level => lessons[level].some(l => l.id === g.id && l.pairs.includes(pair))), pair.t);
  }
  for (const level of ['N4', 'N3']) assert.ok(lessons[level].find(g => g.id === 10).keigo.length);
});

test('the N2 guide becomes ten lessons', () => {
  assert.equal(lessons.N2.length, 10);
  const [first] = lessons.N2;
  assert.equal(first.name, 'Thời gian, quá trình, kết quả');
  assert.match(first.intro, /<b>|Nhóm này/);
  const up = first.pats.find(p => p.n === '〜上で');
  assert.deepEqual([up.note, up.vn], ['sau khi', '']);
  assert.ok(lessons.N2.some(g => g.pats.some(p => p.sub === 'Trạng thái, khuynh hướng')));
  assert.equal(lessons.N2[9].pats.length, 0);
  assert.equal(lessons.N2[9].pairs.length, 11);
  assert.equal(lessons.N2[9].remember.split('\n').length, 3);
  assert.ok(!lessons.N2[9].remember.includes(']('));
});

test('every exam question names the level of its answer', () => {
  for (const q of [...checks.quiz, ...checks.star]) {
    assert.ok(['N4', 'N3'].includes(q.lv), q.t);
    assert.ok(groups.find(g => g.id === q.g).pats.some(p => p.lv.includes(q.lv)), q.t);
  }
});

test('chunks splits evenly into runs of at most five', () => {
  assert.deepEqual(chunks([...Array(11).keys()]).map(c => c.length), [4, 4, 3]);
  assert.deepEqual(chunks([...Array(6).keys()]).map(c => c.length), [3, 3]);
  assert.deepEqual(chunks([1]).map(c => c.length), [1]);
});

test('every lesson walks opener, patterns, pairs, check and result with unique keys', () => {
  for (const level of LEVELS) lessons[level].forEach((group, i) => {
    const where = `${level} ${i + 1}`;
    const { steps, parts } = stepsOf(level, i, seeded(i + 1));
    assert.equal(steps[0].kind, 'intro');
    assert.equal(steps.at(-1).kind, 'done');
    assert.equal(new Set(steps.map(s => s.key)).size, steps.length, where);
    assert.deepEqual(stepsOf(level, i, seeded(99)).steps.map(s => s.key), steps.map(s => s.key), `${where}: keys survive a reshuffle`);
    assert.ok(steps.every((s, k) => s.part < parts.length && (!k || s.part >= steps[k - 1].part)), where);
    assert.deepEqual(steps.flatMap(s => s.kind === 'pat' ? [s.p.id] : []).sort(), group.pats.map(p => p.id).sort(), where);
    assert.equal(steps.filter(s => s.kind === 'pair').length, group.pairs.length, where);
    const check = steps.filter(s => s.kind === 'check').length;
    if (!group.pats.length) assert.equal(check, 0);
    else if (level === 'N2') assert.ok(check >= 6 && check <= 8, `${where}: ${check}`);
    else assert.ok(check >= Math.min(6, group.pats.length), `${where}: ${check}`);
  });
});

test('every question has at least three distinct options, one of them the answer', () => {
  for (const level of LEVELS) lessons[level].forEach((group, i) => {
    for (const seed of [1, 7, 12345]) for (const step of stepsOf(level, i, seeded(seed)).steps) {
      if (step.kind !== 'recall' && step.kind !== 'check') continue;
      const { options, answer } = step.q;
      const where = `${level} ${i + 1} ${step.key}: ${options.join(' | ')}`;
      assert.ok(options.length >= 3, where);
      assert.equal(new Set(options.map(o => plain(o).toLowerCase())).size, options.length, where);
      assert.ok(options.includes(answer), where);
      if (step.q.pattern) for (const other of options) assert.ok(other === answer || !tooClose(answer, other), where);
    }
  });
});

test('tooClose rejects meanings a learner could call the same', () => {
  assert.ok(tooClose('Sau khi (nhấn thứ tự)', 'Sau khi'));
  assert.ok(tooClose('…không chịu nổi', '…không chịu được'));
  assert.ok(!tooClose('Trước khi', 'Mỗi lần… là'));
});

test('formula reads alternatives, slots and the pattern', () => {
  const show = p => formula(p)?.map(row => row.map(segment => segment.map(c => (c.pattern ? '*' : '') + c.text).join('|')).join('+'));
  assert.deepEqual(show({ n: '〜た後で', f: 'Vた / Nの' }), ['Vた|Nの+*後で']);
  assert.deepEqual(show({ n: '〜くなる / 〜になる', f: 'Aく / Aなに / Nに' }), ['Aく|Aなに|Nに+*なる']);
  assert.deepEqual(show({ n: '〜ながら(も)', f: 'Vます / Aな' }), ['Vます|Aな+*ながら(も)']);
  assert.deepEqual(show({ n: 'x', f: 'Nさえ + Vば / Vます + さえすれば' }), ['Nさえ+Vば', 'Vます+*さえすれば']);
  assert.deepEqual(show({ n: 'x', f: 'Nも + Vば / Aければ + Nも' }), ['Nも+Vば|Aければ+Nも']);
  assert.deepEqual(show({ n: '〜際(に)', f: 'V辞書 / Nの + 際(に)' }), ['V辞書|Nの+*際(に)']);
  assert.equal(formula({ n: '〜かもしれない', f: '普通形 (N / Aな bỏ だ)' })[0][0][0].caption, 'thể thường, N / Aな bỏ だ');
  for (const f of ['', '(người)', 'Nが / は V受身; 〜によって', 'N; 普通形 + なんて']) assert.equal(formula({ n: '〜x', f }), null, f);
});

test('pairSides puts explanations and examples under their side only when it is clear', () => {
  const find = t => pairSides(groups.flatMap(g => g.pairs).find(p => p.t === t));
  const apart = find('うちに vs 間に');
  assert.match(apart.sides[0].text, /tranh thủ/);
  assert.equal(apart.sides[1].examples.length, 1);
  assert.equal(apart.examples.length + apart.general.length, 0);
  const shared = find('おきに vs ごとに');
  assert.ok(!shared.sides[0].text && !shared.sides[1].text && shared.general.length);
  const reversed = find('のに vs くせに');
  assert.match(reversed.sides[0].text, /sự việc/);
  assert.match(reversed.sides[1].text, /người/);
  const three = find('うちに vs 最中に vs とたん');
  assert.ok(three.sides.every(side => side.text && side.examples.length === 1));
  assert.equal(find('と vs たら').sides.filter(side => side.text).length, 0);
  assert.equal(find('いらっしゃる vs 参る').sides.filter(side => side.text).length, 0);
  assert.equal(pairSides(lessons.N2[9].pairs[0]).sides.filter(side => side.text).length, 0);
});

test('nothing in a pair goes missing', () => {
  for (const pair of LEVELS.flatMap(level => lessons[level].flatMap(g => g.pairs))) {
    const { sides, examples } = pairSides(pair);
    assert.equal(sides.flatMap(s => s.examples).length + examples.length, pair.e.split(/\s+\/\s+/).length, pair.t);
  }
});

test('scores are kept per level, and N4 and N3 inherit the old one', () => {
  const old = { 2: { right: 5, total: 6 } };
  assert.deepEqual(savedScore({}, old, 'N4', 2), old[2]);
  assert.deepEqual(savedScore({ 'N3-2': { right: 1, total: 6 } }, old, 'N3', 2), { right: 1, total: 6 });
  assert.equal(savedScore({}, old, 'N2', 2), undefined);
  assert.ok(passed(old[2]) && passed({ right: 0, total: 0 }) && !passed({ right: 4, total: 6 }) && !passed(undefined));
});

test('pairSection puts a pair after both of its patterns are taught', () => {
  const pats = [{ n: '〜と', sub: 'Bốn mẫu' }, { n: '〜たら', sub: 'Bốn mẫu' }, { n: '〜としたら', sub: 'Mở rộng' }];
  assert.equal(pairSection({ t: 'と vs たら' }, pats), 'Bốn mẫu');
  assert.equal(pairSection({ t: 'としたら vs たら' }, pats), 'Mở rộng');
  assert.equal(pairSection({ t: 'から vs ので' }, pats), null);
});

test('most pairs in the lessons find their section', () => {
  const pairs = groups.flatMap(g => g.pairs.map(p => pairSection(p, g.pats)));
  assert.ok(pairs.filter(Boolean).length >= pairs.length * .8, `${pairs.filter(Boolean).length}/${pairs.length}`);
});

test('a side of a pair finds its pattern', () => {
  const pats = [{ n: '〜うちに' }, { n: '〜たとたん(に)' }];
  assert.equal(pairSide('〜とたん(に)', pats), 1);
  assert.equal(pairSide('うちに', pats), 0);
  assert.equal(pairSide('〜最中に', pats), -1);
});
