// Grammar lessons: N4–N3 from src/data/lessons/n4n3.json, N2 from src/data/guide/N2.md. One group per topic.
import { parseGuide } from './grammarGuide.ts';

export interface LessonPattern { id: number; lv: string; n: string; note: string; f: string; m: string; jp: string; vn: string; sub: string; hl?: string }
export interface LessonPair { t: string; d: string; e: string }
export interface LessonGroup {
  id: number; name: string; short: string; intro: string; pic: string[]; note: [string, string][];
  pats: LessonPattern[]; keigo: string[][]; pairs: LessonPair[]; remember: string; tip: string;
}
export type LessonLevel = 'N4' | 'N3' | 'N2';
export interface LessonQuiz { g: number; lv: string; q: string; o: string[]; w: string; t: string }
/** 文の組み立て: four pieces in the right order; the one at `s` goes in the ★ slot. */
export interface LessonStar { g: number; lv: string; pre: string; post: string; c: string[]; s: number; t: string }
/** The pairs the exam asks most, with the one question that settles each. */
export interface LessonTop { g: number; t: string; q: string }
export interface LessonChecks { quiz: LessonQuiz[]; star: LessonStar[]; top: LessonTop[] }

export const plain = (text: string) => text.replace(/<\/?b>/g, '');

/** "〜たとたん(に) / 〜最中に" -> ["たとたん", "最中に"], longest first: the pieces worth finding in an example. */
function keys(name: string): string[] {
  return name.replace(/\(.*?\)/g, '').split(/\s*\/\s*|〜|\s+\+\s+/).map(s => s.replace(/[〜\s]|N$/g, ''))
    .filter(s => (s.length > 1 && /[ぁ-んァ-ン一-龯]/.test(s)) || /^[一-龯]$/.test(s)).sort((a, b) => b.length - a.length);
}

/** Where the pattern sits in its example, as [start, length]. Conjugated forms match on a shared head or tail. */
export function locate(p: Pick<LessonPattern, 'n' | 'jp' | 'hl'>): [number, number] | null {
  // The red underline never runs under punctuation.
  const span = (i: number, s: string): [number, number] => [i, s.replace(/[、。]+$/, '').length];
  if (p.hl) { const i = p.jp.indexOf(p.hl); if (i >= 0) return span(i, p.hl); }
  for (const k of keys(p.n)) {
    const min = Math.min(k.length, Math.max(2, Math.ceil(k.length * .5)));
    for (let n = k.length; n >= min; n--) for (const s of [k.slice(0, n), k.slice(k.length - n)]) {
      const i = p.jp.indexOf(s);
      if (i >= 0) return span(i, s);
    }
  }
  return null;
}

// ---------- How a pattern connects ----------

export interface FormCell { text: string; caption?: string; pattern?: boolean }
/** Rows are whole alternatives, segments are joined by "+", the cells inside a segment are alternatives. */
export type Formula = FormCell[][][];

const FORM_NAMES: Record<string, string> = {
  V辞書: 'thể từ điển', Vます: 'thể ます, bỏ ます', Vて: 'thể て', Vた: 'thể た', Vない: 'thể ない', V可能: 'thể khả năng', Vば: 'thể ば',
  V意向: 'thể ý chí', V受身: 'thể bị động', V使役: 'thể sai khiến', V使役受身: 'bị động sai khiến', V使役て: 'thể sai khiến, dạng て', V普通: 'thể thường', Vている: 'thể ている',
  Vたら: 'thể たら', Vたり: 'thể たり', Vても: 'thể ても', Vないで: 'thể ないで', 普通形: 'thể thường', 丁寧形: 'thể lịch sự', 名詞修飾形: 'dạng bổ nghĩa danh từ',
  N: 'danh từ', Nの: 'danh từ + の', Nに: 'danh từ + に', Nで: 'danh từ + で', Nである: 'danh từ + である', Nだった: 'danh từ, quá khứ',
  A: 'tính từ', 'A bỏ い': 'tính từ い', Aい: 'tính từ い', Aな: 'tính từ な', Aく: 'tính từ い, đuôi く', Aくて: 'tính từ い, thể て', Aければ: 'tính từ い, thể ば',
  Aくない: 'tính từ い, phủ định', Aかった: 'tính từ い, quá khứ', Aなに: 'tính từ な + に', Aなで: 'tính từ な + で',
};
const SLOT = /^([VNA]|普通形|丁寧形|名詞|文$|疑問詞|số |thời gian|tha |phủ )/;
const JAPANESE = /[぀-ヿ一-鿿]/;

/** Splits on any of `marks`, leaving bracketed asides whole. */
function splitOutside(text: string, marks: string): string[] {
  const parts = [''];
  let depth = 0;
  for (const c of text) {
    if (c === '(') depth++;
    else if (c === ')') depth--;
    if (!depth && marks.includes(c)) parts.push('');
    else parts[parts.length - 1] += c;
  }
  return parts.map(part => part.trim());
}

function cell(text: string): FormCell {
  const aside = text.match(/^(.*\S)\s+\((.*)\)$/);
  const main = aside ? aside[1] : text;
  const tag = main.match(/^(\S+)( bỏ .*)?$/)?.[1].replace(/^N\d$/, 'N');
  const caption = [FORM_NAMES[main] ?? (tag && FORM_NAMES[tag]), aside?.[2]].filter(Boolean).join(', ');
  return { text: main, ...(caption && { caption }) };
}

/** The kana a slot already ends in, which the pattern name must not repeat. */
const carried = (form: string) => form === 'V使役て' ? 'させて' : form === 'V辞書' ? 'る' : /^A[いな]$/.test(form) ? undefined : form.match(/^[VNA]([ぁ-ん]+)/)?.[1];

/** The pattern name as the last cell: Vた + 後で, not Vた + た後で. */
function ending(name: string, forms: FormCell[]): string | null {
  if (!name.startsWith('〜')) return null;
  let variants = name.split(' / ').map(v => v.replace(/^〜/, ''));
  if (variants.some(v => v.includes('〜'))) return null;
  const tails = forms.map(form => carried(form.text)).filter((tail): tail is string => !!tail);
  // "〜る / ないことがある": the lone "る" is the slot itself.
  if (variants.length > 1) variants = variants.filter(v => !tails.includes(v));
  const tail = (v: string) => tails.find(t => v.startsWith(t) && v.length > t.length);
  // "ないと / なきゃ": one variant repeats ない and another only half does, so no single cell is right.
  if (variants.some(tail) && variants.some(v => !tail(v) && tails.some(t => t[0] === v[0]))) return null;
  return [...new Set(variants.map(v => v.slice(tail(v)?.length ?? 0)))].join(' / ');
}

/** null when the connection rule is prose that cells would mangle; the caller shows it as a line. */
export function formula(p: Pick<LessonPattern, 'n' | 'f'>): Formula | null {
  const rows = splitOutside(p.f, ';');
  const hasPlus = (text: string) => splitOutside(text, '+').length > 1;
  if (!p.f || p.f.startsWith('(') || splitOutside(p.f, '→').length > 1 || (rows.length > 1 && !rows.every(hasPlus))) return null;
  const whole = (row: string) => {
    const parts = splitOutside(row, '/');
    // "Vば + のに / N + に" is two whole rules; "Nも + Vば / Aければ + Nも" only swaps the middle.
    const last = splitOutside(parts[parts.length - 1], '+').at(-1)!;
    return parts.length > 1 && parts.every(hasPlus) && !SLOT.test(last) ? parts : [row];
  };
  const out: Formula = rows.flatMap(whole).map(row => splitOutside(row, '+').map(segment => splitOutside(segment, '/,').map(cell)));
  if (out.some(row => row.some(segment => segment.some(c => /^(は|から|へ|を|が)\s/.test(c.text))))) return null;
  if (hasPlus(p.f)) {
    for (const row of out) for (const segment of row) for (const c of segment) if (!SLOT.test(c.text) && JAPANESE.test(c.text)) c.pattern = true;
  } else {
    const name = ending(p.n, out[0][0]);
    if (name) out[0].push([{ text: name, pattern: true }]);
  }
  return out;
}

// ---------- Confusable pairs ----------

/** "〜たとたん(に) / 〜最中に" -> ["たとたん", "最中に"]; one-kana patterns like 〜と stay, so と can match. */
const names = (text: string) => text.replace(/\(.*?\)|[a-zà-ỹ]+/gi, '').split(/\s*\/\s*|〜|\s+\+\s+/).map(s => s.replace(/[〜\s]/g, '')).filter(Boolean);
const sidesOf = (t: string) => t.split(/\s+vs\s+/);

/** Where a confusable pair is taught: the section of its last side in lesson order, so both sides come first. Null when no side is in the group. */
export function pairSection(pair: Pick<LessonPair, 't'>, pats: Pick<LessonPattern, 'n' | 'sub'>[]): string | null {
  const last = Math.max(-1, ...sidesOf(pair.t).flatMap(names).map(side => nameIndex(side, pats)));
  return last < 0 ? null : pats[last].sub;
}

/** The pattern one side of a pair ("〜とたん(に)") names, as its index in `pats`, or -1. */
export function pairSide(side: string, pats: Pick<LessonPattern, 'n'>[]): number {
  for (const name of names(side)) { const at = nameIndex(name, pats); if (at >= 0) return at; }
  return -1;
}

function nameIndex(name: string, pats: Pick<LessonPattern, 'n'>[]): number {
  const at = pats.findIndex(p => names(p.n).includes(name));
  return at < 0 && name.length > 1 ? pats.findIndex(p => p.n.includes(name)) : at;
}

export interface PairLayout { sides: { name: string; text?: string; examples: string[] }[]; general: string[]; examples: string[] }

/** Puts each explanation and example under its side; anything that could belong to either stays shared. */
export function pairSides(pair: LessonPair): PairLayout {
  const sides: PairLayout['sides'] = sidesOf(pair.t).map(name => ({ name, examples: [] }));
  const lower = sides.map(side => side.name.replace(/〜/g, '').toLowerCase());
  const japanese = sides.map(side => side.name.replace(/\(.*?\)|[a-zà-ỹ\s〜+]+/gi, ''));
  let general: string[] = [];
  let inOrder = false;

  const sentences = plainSplit(pair.d, /(?<=\.)\s+/);
  const owners = sentences.map(sentence => {
    const head = sentence.match(/^[^\s:+,;(]+/)?.[0].replace(/〜/g, '').toLowerCase() ?? '';
    const hits = head.length > 1 ? lower.flatMap((name, i) => name.includes(head) ? [i] : []) : [];
    // A sentence that also talks about the other side is a comparison, not that side's own.
    const others = hits.length === 1 && japanese.some((other, i) => i !== hits[0] && other && !japanese[hits[0]].includes(other) && sentence.includes(other));
    return hits.length === 1 && !others ? hits[0] : -1;
  });
  if (sentences.length > 1 && owners.every(i => i >= 0) && new Set(owners).size === owners.length) {
    owners.forEach((side, i) => { sides[side].text = sentences[i].replace(/^[^:]{1,30}:\s+/, ''); });
  } else {
    const parts = plainSplit(pair.d, / \/ /);
    const named = parts.map(part => japanese.findIndex(name => name && part.startsWith(name)));
    // "Cùng là…; A thế này / B thế kia" is one shared remark, not a list in side order.
    if (!/^Cùng |;/.test(pair.d) && parts.length === sides.length && named.every((side, i) => side < 0 ? named.every(other => other < 0) : side === i)) {
      const label = parts[0].match(/^([^:]{1,30}):\s+(.*)$/);
      if (label) {
        if (!japanese.some(name => name && label[1].includes(name))) general.push(label[1]);
        parts[0] = label[2];
      }
      parts.forEach((part, i) => { sides[i].text = part; });
      inOrder = true;
    } else general = sentences;
  }

  const examples = pair.e.split(/\s+\/\s+/);
  const found = examples.map(example => japanese.flatMap((name, i) => shares(example, name) ? [i] : []));
  if (found.every(hits => hits.length === 1)) found.forEach(([side], i) => sides[side].examples.push(examples[i]));
  else if (inOrder && examples.length === sides.length) examples.forEach((example, i) => sides[i].examples.push(example));
  else return { sides, general, examples };
  return { sides, general, examples: [] };
}

/** Splits without breaking a <b>…</b> in two. */
function plainSplit(text: string, at: RegExp): string[] {
  return text.split(at).reduce<string[]>((out, part) => {
    const last = out.at(-1);
    if (last && (last.match(/<b>/g)?.length ?? 0) > (last.match(/<\/b>/g)?.length ?? 0)) out[out.length - 1] = `${last} ${part}`;
    else out.push(part);
    return out;
  }, []);
}

/** Two characters in a row in common. */
const shares = (text: string, name: string) => Array.from({ length: name.length - 1 }, (_, i) => name.slice(i, i + 2)).some(bit => text.includes(bit));

// ---------- One level's lessons ----------

const bold = (text: string) => text.replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');

function n2Lessons(markdown: string): LessonGroup[] {
  return parseGuide(markdown).lessons.filter(lesson => /^\d+\./.test(lesson.title)).map(lesson => {
    const id = parseInt(lesson.title);
    const name = lesson.title.replace(/^\d+\.\s*/, '');
    const group: LessonGroup = { id, name, short: name, intro: '', pic: [], note: [], pats: [], keigo: [], pairs: [], remember: '', tip: '' };
    let sub = '';
    for (const block of lesson.blocks) {
      if (block.kind === 'p') group.intro ||= bold(block.text);
      else if (block.kind === 'h3') sub = block.text;
      else if (block.kind === 'list') group.remember = block.items.map(item => bold(item.replace(/\[([^\]]+)\]\([^)]*\)/g, '$1'))).join('\n');
      else if (block.head[0] === 'Cặp') group.pairs.push(...block.rows.map(([t, d, e]) => ({ t, d: bold(d), e })));
      else if (block.head[0] === 'Mẫu') for (const row of block.rows) {
        const at = (title: string) => row[block.head.indexOf(title)] ?? '';
        const asides: string[] = [];
        const n = row[0].replace(/\s+\(([^()]*[a-zà-ỹ][^()]*)\)/gi, (_, aside: string) => { asides.push(aside); return ''; });
        const [jp, vn = ''] = at('Ví dụ').split(' / ')[0].split(/\s*\((?=[^()]*[a-zà-ỹ][^()]*\)$)/i);
        group.pats.push({ id: id * 100 + group.pats.length, lv: 'N2', n, note: asides.join(', '), f: at('Cấu trúc'), m: bold(at('Nghĩa')), jp, vn: vn.replace(/\)$/, ''), sub });
      }
    }
    return group;
  });
}

/** True when a pair belongs on this level: an N4 pair is all N4, an N3 pair has an N3 side or none that resolves. */
function pairAt(level: 'N4' | 'N3', t: string, pats: LessonPattern[]): boolean {
  const found = sidesOf(t).map(side => pairSide(side, pats)).filter(i => i >= 0).map(i => pats[i].lv);
  return level === 'N4' ? found.every(lv => lv.includes('N4')) : !found.length || found.some(lv => lv.includes('N3'));
}

/** The lessons of one level, in order: lesson n is at index n - 1. */
export function levelLessons(level: LessonLevel, groups: LessonGroup[], n2Guide: string): LessonGroup[] {
  if (level === 'N2') return n2Lessons(n2Guide);
  return groups.map(group => ({ ...group, pats: group.pats.filter(p => p.lv.includes(level)), pairs: group.pairs.filter(pair => pairAt(level, pair.t, group.pats)) }))
    .filter(group => group.pats.length);
}

/** The exam's favourite pairs of one lesson, on its level. */
export function lessonTops(level: LessonLevel, group: LessonGroup, groups: LessonGroup[], top: LessonTop[]): LessonTop[] {
  if (level === 'N2') return [];
  const pats = groups.find(g => g.id === group.id)!.pats;
  return top.filter(t => t.g === group.id && pairAt(level, t.t.replace(/ \/ /g, ' vs '), pats));
}

// ---------- A lesson as a walk of screens ----------

export interface Question {
  ask: string; options: string[]; answer: string; why: string; vi: string;
  sentence: { jp: string; at: [number, number] } | { blank: string } | { pre: string; post: string; slots: number; star: number };
  /** Set on meaning questions: the explanation leads with this pattern. */
  pattern?: string;
}
export type LessonStep = { key: string; part: number } & (
  | { kind: 'intro' | 'keigo' | 'sum' | 'done' }
  | { kind: 'pat'; p: LessonPattern }
  | { kind: 'pair'; pair: LessonPair }
  | { kind: 'recall' | 'check'; q: Question }
);

export function shuffle<T>(items: T[], random: () => number): T[] {
  return items.map(item => [random(), item] as const).sort((a, b) => a[0] - b[0]).map(([, item]) => item);
}

const gist = (text: string) => plain(text).replace(/\([^)]*\)/g, ' ').toLowerCase().replace(/\s+/g, ' ').trim();
/** Two meanings a learner could fairly call the same. */
export function tooClose(a: string, b: string): boolean {
  const x = gist(a), y = gist(b);
  if (!x || !y || x.includes(y) || y.includes(x)) return true;
  const words = (s: string) => new Set(s.split(/[^\p{L}\p{N}]+/u).filter(Boolean));
  const [small, big] = [words(x), words(y)].sort((m, n) => m.size - n.size);
  return [...small].filter(word => big.has(word)).length * 2 >= small.size;
}

/** Pattern ids that a pair of the lessons calls near enough the same. */
function twins(lessons: LessonGroup[]): Set<string> {
  const pats = lessons.flatMap(g => g.pats);
  const out = new Set<string>();
  for (const group of lessons) for (const pair of group.pairs) {
    if (!/gần như (nhau|giống)|giống nhau|như nhau/i.test(pair.d)) continue;
    const ids = sidesOf(pair.t).map(side => group.pats[pairSide(side, group.pats)]?.id ?? pats[pairSide(side, pats)]?.id);
    for (const a of ids) for (const b of ids) if (a !== b) out.add(`${a}:${b}`);
  }
  return out;
}

/** "What does the underlined part mean?", or null when the example cannot carry it. */
function meaningQuestion(p: LessonPattern, group: LessonGroup, lessons: LessonGroup[], near: Set<string>, random: () => number): Question | null {
  const at = locate(p);
  if (!at) return null;
  const answer = plain(p.m);
  const others: string[] = [];
  for (const pool of [group.pats, lessons.flatMap(g => g.pats)]) {
    for (const other of shuffle(pool, random)) {
      if (others.length === 3) break;
      const meaning = plain(other.m);
      if (other.id === p.id || near.has(`${p.id}:${other.id}`) || tooClose(answer, meaning) || others.some(m => gist(m) === gist(meaning))) continue;
      others.push(meaning);
    }
  }
  if (others.length < 2) return null;
  return { ask: 'Phần gạch chân nghĩa là gì?', options: shuffle([answer, ...others], random), answer, why: answer, vi: p.vn, pattern: p.n, sentence: { jp: p.jp, at } };
}

/** Splits into the fewest even runs of at most `size`: 11 -> 4, 4, 3. */
export function chunks<T>(items: T[], size = 5): T[][] {
  const count = Math.ceil(items.length / size);
  let from = 0;
  return Array.from({ length: count }, (_, i) => items.slice(from, from += Math.ceil((items.length - from) / (count - i))));
}

/** Opener, patterns in small runs with a recall after each, the section's pairs, the wrap-up, the check, the result. */
export function lessonSteps(level: LessonLevel, lessons: LessonGroup[], index: number, checks: LessonChecks, groups: LessonGroup[], random: () => number = Math.random) {
  const group = lessons[index];
  const near = twins(lessons);
  const ask = (p: LessonPattern) => meaningQuestion(p, group, lessons, near, random);
  const sections = [...new Set(group.pats.map(p => p.sub))];
  const parts = sections.map(sub => sub || 'Các mẫu trong bài');
  if (!parts.length) parts.push('Các cặp dễ nhầm');
  const steps: LessonStep[] = [{ key: 'intro', part: 0, kind: 'intro' }];
  const recalled = new Set<number>();
  const pairStep = (pair: LessonPair, part: number): LessonStep => ({ key: `pair:${pair.t}`, part, kind: 'pair', pair });

  sections.forEach((sub, part) => {
    for (const chunk of chunks(group.pats.filter(p => p.sub === sub))) {
      steps.push(...chunk.map(p => ({ key: `p${p.id}`, part, kind: 'pat' as const, p })));
      if (chunk.length < 2) continue;
      const asked = chunk.flatMap(p => { const q = ask(p); return q ? [{ p, q }] : []; });
      for (const { p, q } of asked.length > 2 ? [asked[0], asked[Math.ceil(asked.length / 2)]] : asked) {
        recalled.add(p.id);
        steps.push({ key: `r:${p.id}`, part, kind: 'recall', q });
      }
    }
    steps.push(...group.pairs.filter(pair => pairSection(pair, group.pats) === sub).map(pair => pairStep(pair, part)));
  });
  const last = parts.length - 1;
  steps.push(...group.pairs.filter(pair => pairSection(pair, group.pats) === null).map(pair => pairStep(pair, last)));
  if (group.keigo.length) steps.push({ key: 'keigo', part: last, kind: 'keigo' });
  if (group.remember || group.tip || lessonTops(level, group, groups, checks.top).length) steps.push({ key: 'sum', part: last, kind: 'sum' });

  const exam: Question[] = level === 'N2' ? [] : [
    ...checks.quiz.filter(q => q.g === group.id && q.lv === level).map(q => ({
      ask: 'Chọn đáp án điền vào chỗ trống', sentence: { blank: q.q }, options: shuffle(q.o, random), answer: q.o[0], why: q.w, vi: q.t,
    })),
    ...checks.star.filter(q => q.g === group.id && q.lv === level).map(q => ({
      ask: 'Phần nào vào ô ★?', sentence: { pre: q.pre, post: q.post, slots: q.c.length, star: q.s }, options: shuffle(q.c, random), answer: q.c[q.s],
      why: `Thứ tự đúng: ${q.pre}${q.c.join('')}${q.post}`, vi: q.t,
    })),
  ];
  const wanted = (level === 'N2' ? 8 : 6) - exam.length;
  if (wanted > 0) {
    const usable = group.pats.flatMap(p => { const q = ask(p); return q ? [{ q, again: recalled.has(p.id) }] : []; });
    // Patterns not yet recalled come first, each set spread over the whole lesson.
    const spread = <T,>(list: T[], n: number) => n >= list.length ? list : Array.from({ length: n }, (_, i) => list[Math.floor(i * list.length / n)]);
    const fresh = spread(usable.filter(u => !u.again), wanted);
    exam.push(...[...fresh, ...spread(usable.filter(u => u.again), wanted - fresh.length)].map(u => u.q));
  }
  if (exam.length) parts.push('Kiểm tra');
  steps.push(...exam.map((q, i): LessonStep => ({ key: `c${i}`, part: parts.length - 1, kind: 'check', q })));
  steps.push({ key: 'done', part: parts.length - 1, kind: 'done' });
  return { steps, parts };
}

// ---------- What the learner left behind ----------

/** Level + lesson number of the lesson opened last, and the last level picked. */
export type LastLesson = { level?: LessonLevel } & Partial<Record<LessonLevel, number>>;
export type Score = { right: number; total: number };
export type Scores = Record<string, Score>;
export const LAST_KEY = 'lessons-last-v2';
export const PLACE_KEY = 'lessons-place-v2';
export const SCORE_KEY = 'lessons-score-v2';
export const OLD_SCORE_KEY = 'lessons-score-v1';
export const lessonKey = (level: LessonLevel, groupId: number) => `${level}-${groupId}`;

/** This level's best score; N4 and N3 inherit the score of the lesson they were split from. */
export function savedScore(scores: Scores, old: Scores, level: LessonLevel, groupId: number): Score | undefined {
  return scores[lessonKey(level, groupId)] ?? (level === 'N2' ? undefined : old[groupId]);
}
/** A lesson without a check is done once it has been walked through. */
export const passed = (score?: Score) => !!score && (!score.total || score.right / score.total >= .8);
