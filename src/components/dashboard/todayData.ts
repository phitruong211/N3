import type { SlimDeck } from '../../lib/dailySession.ts';

export interface RecentPage { date: string; label: string; text: string; fill: number; complete: boolean }

const pad = (n: number) => String(n).padStart(2, '0');
const key = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export const greeting = (hour: number) => hour < 11 ? 'Chào buổi sáng' : hour < 14 ? 'Chào buổi trưa' : hour < 18 ? 'Chào buổi chiều' : 'Chào buổi tối';

const WEEKDAYS = ['Chủ nhật', 'Thứ hai', 'Thứ ba', 'Thứ tư', 'Thứ năm', 'Thứ sáu', 'Thứ bảy'];

/** The last `count` local days, oldest first, today last. */
export function recentPages(studyDays: { date: string; cardsReviewed: number; timeSpent: number }[], goal: number, today: Date, count = 14, full?: ReadonlySet<string>): RecentPage[] {
  const byDate = new Map(studyDays.map(day => [day.date, day]));
  return Array.from({ length: count }, (_, index) => {
    const day = new Date(today.getFullYear(), today.getMonth(), today.getDate() - (count - 1 - index));
    const date = key(day), record = byDate.get(date);
    const reviewed = record?.cardsReviewed ?? 0, minutes = Math.round(record?.timeSpent ?? 0);
    const short = `${day.getDate()}/${day.getMonth() + 1}`;
    return {
      date,
      label: index === count - 1 ? 'Hôm nay' : `${day.getDay() ? `T${day.getDay() + 1}` : 'CN'} ${short}`,
      text: `${WEEKDAYS[day.getDay()]} ${short}: ${reviewed ? `${reviewed} thẻ${minutes ? `, ${minutes} phút` : ''}` : 'chưa học'}`,
      // A recorded page stays full whatever the goal is now.
      fill: full?.has(date) ? 1 : Math.min(1, reviewed / Math.max(goal, 1)),
      complete: full ? full.has(date) : goal > 0 && reviewed >= goal,
    };
  });
}

/** "12 thẻ ôn lại, 8 thẻ mới, khoảng 8 phút." — empty when the session holds nothing. */
export function planSentence({ due, fresh, backlog }: { due: number; fresh: number; backlog: number }, minutes: number): string {
  if (!due && !fresh) return '';
  const parts = [due && `${due} thẻ ôn lại`, fresh && `${fresh} thẻ mới`, `khoảng ${minutes} phút`].filter(Boolean);
  return `${parts.join(', ')}.${backlog > 0 ? ` Còn ${backlog} thẻ đến hạn cho buổi sau.` : ''}`;
}

export function doneSentence(reviewed: number, timeSpent: number): string {
  const minutes = Math.round(timeSpent);
  return `Trang hôm nay đã kín.${reviewed ? ` ${reviewed} thẻ${minutes ? `, ${minutes} phút` : ''}.` : ''}`;
}

/** Same word for the whole local day; null while the list is empty or still loading. */
export function wordOfDay<T>(items: readonly T[], date: Date): T | null {
  if (!items.length) return null;
  const seed = date.getFullYear() * 372 + (date.getMonth() + 1) * 31 + date.getDate();
  return items[(Math.imul(seed, 2654435761) >>> 0) % items.length];
}

/** What the Today page needs from the library, prebuilt by scripts/build-today-summary.mjs so it skips the 2.6 MB download. */
export interface TodaySummary { counts: { vocabulary: number; kanji: number; grammar: number }; words: [string, string, string, string, string][]; decks: { level: SlimDeck['level']; kind: SlimDeck['kind']; cards: [id: string, front: string][] }[] }
export interface TodayWord { id: string; tu: string; phien_am: string; han_viet: string | null; nghia: string[] }
let summaryRequest: Promise<TodaySummary> | null = null;
export function loadTodaySummary(): Promise<TodaySummary> {
  summaryRequest ??= fetch('/data/today.json').then(response => { if (!response.ok) throw new Error('today.json'); return response.json(); }).catch(error => { summaryRequest = null; throw error; });
  return summaryRequest;
}
export const todayWord = ([tu, phien_am, han_viet, meaning, id]: TodaySummary['words'][number]): TodayWord => ({ id, tu, phien_am, han_viet: han_viet || null, nghia: meaning ? [meaning] : [] });

export const slimDecks = (summary: TodaySummary): SlimDeck[] => summary.decks.map(deck => ({ ...deck, cards: deck.cards.map(([id, front]) => ({ id, front })) }));
