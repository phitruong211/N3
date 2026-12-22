// Full pages, the books they bind into, and the gentle return after a break.

export const FULL_PAGES_KEY = 'full_pages_v1';
export const SHORT_DAY_KEY = 'short_day';
export const BOOK_PAGES = 20;
export const SHORT_GOAL = 5;

type Day = { date: string; cardsReviewed: number };
const isDate = (value: unknown): value is string => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);

/** A short day lowers the goal for that one date only. */
export const goalFor = (date: string, shortDay: unknown, dailyGoal: number) =>
  shortDay === date ? Math.min(SHORT_GOAL, dailyGoal) : dailyGoal;

/**
 * Every full page, oldest first. A past day stays full once recorded, whatever the goal is now.
 * Today follows the live rule only (an undo can empty it again); null means "not known yet", which keeps what was recorded.
 */
export function fullPages(stored: unknown, studyDays: Day[], goal: number, today: string, todayComplete: boolean | null): string[] {
  const kept: unknown[] = Array.isArray(stored) ? stored : [];
  const pages = new Set(kept.filter(isDate).filter(date => date < today));
  if (goal > 0) for (const day of studyDays) if (day.date < today && day.cardsReviewed >= goal) pages.add(day.date);
  if (todayComplete ?? kept.includes(today)) pages.add(today);
  return [...pages].sort();
}

export const shortDate = (date: string) => `${Number(date.slice(8))}/${Number(date.slice(5, 7))}`;

export type Book = { n: number; from: string; to: string };

export function bookState(pages: string[]) {
  const books: Book[] = Array.from({ length: Math.floor(pages.length / BOOK_PAGES) }, (_, i) =>
    ({ n: i + 1, from: pages[i * BOOK_PAGES], to: pages[(i + 1) * BOOK_PAGES - 1] }));
  return { books, current: { n: books.length + 1, pages: pages.length % BOOK_PAGES }, total: pages.length };
}

/** Where page number `total` sits: the 20th page is page 20 of book 1, not page 0 of book 2. */
export const pagePlace = (total: number) => ({ book: Math.ceil(total / BOOK_PAGES), page: (total - 1) % BOOK_PAGES + 1 });

/** Calendar days between two local date keys; UTC arithmetic, so a DST change cannot make a day 23 hours. */
export const dayGap = (from: string, to: string) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);

/** Studied before, nothing yet today, and the last study day was three or more days ago. */
export function isReturning(studyDays: Day[], today: string): boolean {
  const studied = studyDays.filter(day => day.cardsReviewed > 0).map(day => day.date).sort();
  const last = studied.at(-1);
  return Boolean(last) && dayGap(last!, today) >= 3;
}

const DIGITS = ['', '一', '二', '三', '四', '五', '六', '七', '八', '九'];
/** 1–99 in kanji, for the title slip; beyond that the figure itself. */
export function kanjiNumber(n: number): string {
  if (n < 1 || n > 99) return String(n);
  const tens = Math.floor(n / 10);
  return `${tens > 1 ? DIGITS[tens] : ''}${tens ? '十' : ''}${DIGITS[n % 10]}`;
}
