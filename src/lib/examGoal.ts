// The JLPT goal: which sitting, and whether today's pace covers the level's cards in time. Says nothing about passing.
import type { SRSCard } from '../types/index.ts';
import type { DeckLevel } from './deckCatalog.ts';
import type { SlimDeck } from './dailySession.ts';
import { dayGap } from './notebook.ts';
import { formatDate } from './srs.ts';

export const EXAM_GOAL_KEY = 'exam_goal';
export const EXAM_LEVELS = ['N5', 'N4', 'N3', 'N2'] as const;
export type ExamLevel = typeof EXAM_LEVELS[number];
export type ExamGoal = { level: ExamLevel; sitting: string };

const LEVELS: DeckLevel[] = ['N5', 'N4', 'N3', 'N2', 'N1'];
/** More new cards a day than this is not a plan. */
const MAX_PACE = 60;

/** Official dates are announced by the organisers; for counting days, assume the month's first Sunday. */
export function examDate(sitting: string): string {
  const [year, month] = sitting.split('-').map(Number);
  return formatDate(new Date(year, month - 1, 1 + (7 - new Date(year, month - 1, 1).getDay()) % 7));
}

export const sittingLabel = (sitting: string) => `tháng ${Number(sitting.slice(5))}/${sitting.slice(0, 4)}`;

export function nextSittings(now: Date, count = 4): string[] {
  const today = formatDate(now), list: string[] = [];
  for (let year = now.getFullYear(); list.length < count; year++) {
    for (const month of ['07', '12']) {
      const sitting = `${year}-${month}`;
      if (list.length < count && examDate(sitting) > today) list.push(sitting);
    }
  }
  return list;
}

/** A stored goal, checked. `past` means the sitting has come, so it no longer counts as a goal. */
export function readExamGoal(value: unknown, now: Date): (ExamGoal & { past: boolean }) | null {
  const { level, sitting } = (value ?? {}) as Partial<ExamGoal>;
  if (!EXAM_LEVELS.includes(level as ExamLevel) || typeof sitting !== 'string' || !/^\d{4}-(07|12)$/.test(sitting)) return null;
  return { level: level as ExamLevel, sitting, past: examDate(sitting) <= formatDate(now) };
}

export type Forecast = { days: number; assumed: boolean } & (
  | { kind: 'done' }
  | { kind: 'early'; weeks: number; runOut: number }
  | { kind: 'justInTime'; runOut: number }
  | { kind: 'late'; extra: number }
  | { kind: 'far'; sitting: string | null }
);

const KINDS = [['vocabulary', 'từ vựng'], ['kanji', 'kanji'], ['grammar', 'ngữ pháp']] as const;

/** Says which kinds of card the level does not have here, so "all the cards" is not read as "all of the level". */
export function missingNote(decks: SlimDeck[], level: DeckLevel): string {
  const missing = KINDS.filter(([kind]) => !decks.some(deck => deck.level === level && deck.kind === kind && deck.cards.length)).map(([, name]) => name);
  return missing.length ? `SỔ NHẬT chưa có thẻ ${missing.join(' và ')} ${level}, bạn cần học thêm nguồn khác.` : '';
}

export function forecast({ decks, srsCards, from, level, studyDays, planned, sitting, now }: {
  decks: SlimDeck[]; srsCards: SRSCard[]; from: DeckLevel; level: DeckLevel;
  studyDays: { date: string; cardsReviewed: number; newCardsLearned: number }[];
  /** New cards a day the settings allow: the assumption used until there is a week of history. */
  planned: number; sitting: string; now: Date;
}): Forecast {
  const to = LEVELS.indexOf(level), start = Math.min(LEVELS.indexOf(from), to);
  const wanted = new Set(decks.filter(deck => LEVELS.indexOf(deck.level) >= start && LEVELS.indexOf(deck.level) <= to)
    .flatMap(deck => deck.cards.map(card => `${deck.kind}:${card.id}`)));
  for (const card of srsCards) if (card.state !== 'new') wanted.delete(`${card.deckType}:${card.cardId}`);
  const remaining = wanted.size;

  const today = formatDate(now);
  const first = studyDays.filter(day => day.cardsReviewed > 0).map(day => day.date).sort()[0];
  const history = first ? dayGap(first, today) : 0;
  // Whole days only: today is not over, so it would drag the average down.
  const window = Math.min(14, history);
  const learned = studyDays.filter(day => { const ago = dayGap(day.date, today); return ago >= 1 && ago <= window; })
    .reduce((sum, day) => sum + day.newCardsLearned, 0);
  const assumed = !(history >= 7 && learned > 0);
  const pace = assumed ? Math.max(0, planned) : learned / window;

  const daysTo = (value: string) => dayGap(today, examDate(value));
  const days = daysTo(sitting);
  const base = { days, assumed };
  if (!remaining) return { ...base, kind: 'done' };
  const needed = pace > 0 ? Math.ceil(remaining / pace) : Infinity;
  if (needed <= days) {
    const weeks = Math.floor((days - needed) / 7), runOut = needed / days;
    return weeks ? { ...base, kind: 'early', weeks, runOut } : { ...base, kind: 'justInTime', runOut };
  }
  if (remaining / days > MAX_PACE) {
    return { ...base, kind: 'far', sitting: nextSittings(now).find(next => next > sitting && daysTo(next) >= needed) ?? null };
  }
  return { ...base, kind: 'late', extra: Math.max(1, Math.ceil(remaining / days - pace)) };
}

export function forecastSentence(result: Forecast, { from, level, planned }: { from: DeckLevel; level: DeckLevel; planned: number }): string {
  const cards = LEVELS.indexOf(from) < LEVELS.indexOf(level) ? `thẻ ${from} đến ${level}` : `thẻ ${level}`;
  const lead = result.assumed ? `Nếu học ${planned} thẻ mới mỗi ngày` : 'Với nhịp hiện tại';
  switch (result.kind) {
    case 'done': return `Bạn đã học qua mọi ${cards}. Từ giờ chỉ cần ôn đều.`;
    case 'early': return `${lead}, bạn học hết ${cards} trước kỳ thi khoảng ${result.weeks} tuần.`;
    case 'justInTime': return `${lead}, bạn học hết ${cards} vừa kịp kỳ thi.`;
    case 'late': return `Thêm khoảng ${result.extra} thẻ mới mỗi ngày là kịp học hết ${cards}.`;
    case 'far': return result.sitting ? `Nhịp này hợp với kỳ ${sittingLabel(result.sitting)} hơn.` : `Nhịp này cần nhiều thời gian hơn để học hết ${cards}.`;
  }
}
