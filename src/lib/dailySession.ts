// Pure core of "one page a day": what today's session holds and how it sits on the manuscript sheet.
import type { SRSCard } from '../types/index.ts';
import type { DeckKind, DeckLevel } from './deckCatalog.ts';

export type SlimDeck = { level: DeckLevel; kind: DeckKind; cards: { id: string; front: string }[] };
export type PageItem = { key: string; id: string; kind: DeckKind; front: string; state: 'done' | 'due' | 'new' };
export type PageCell = { char: string; item: number; row: number; col: number };

const LEVELS: DeckLevel[] = ['N5', 'N4', 'N3', 'N2', 'N1']; // easiest first
const V = 'vocabulary', K = 'kanji', G = 'grammar';
const NEW_MIX: DeckKind[] = [V, V, V, K, V, V, K, V, V, G];

const sameDay = (value: string | null | undefined, now: Date) => Boolean(value) && new Date(value!).toDateString() === now.toDateString();

type Indexed = Omit<PageItem, 'state'> & { level: DeckLevel };

function index(decks: SlimDeck[]) {
  return new Map<string, Indexed>(decks.flatMap(deck => deck.cards.map((card): [string, Indexed] =>
    [`${deck.kind}:${card.id}`, { key: `${deck.kind}:${card.id}`, id: card.id, kind: deck.kind, front: card.front, level: deck.level }])));
}

export function planSession({ decks, srsCards, level, size, dailyNewLimit, now }: {
  decks: SlimDeck[]; srsCards: SRSCard[]; level: DeckLevel; size: number; dailyNewLimit: number; now: Date;
}) {
  const cards = index(decks);
  const started = new Set<string>();
  const done: [number, PageItem][] = [], due: [number, PageItem][] = [];
  let introduced = 0;
  for (const progress of srsCards) {
    if (progress.state === 'new') continue;
    if (sameDay(progress.firstReviewedAt ?? progress.lastReviewedAt, now)) introduced++;
    const key = `${progress.deckType}:${progress.cardId}`;
    started.add(key);
    const card = cards.get(key);
    if (!card) continue;
    const item = { key, id: card.id, kind: card.kind, front: card.front };
    if (Date.parse(progress.dueDate) <= now.getTime()) due.push([Date.parse(progress.dueDate), { ...item, state: 'due' }]);
    else if (sameDay(progress.lastReviewedAt, now)) done.push([Date.parse(progress.lastReviewedAt!), { ...item, state: 'done' }]);
  }
  const oldestFirst = (list: [number, PageItem][]) => list.sort((a, b) => a[0] - b[0]).map(entry => entry[1]);
  const reviews = oldestFirst(due).slice(0, size);

  const want = Math.max(0, Math.min(size - reviews.length, dailyNewLimit - introduced));
  const fresh: PageItem[] = [];
  let slot = 0;
  for (const current of LEVELS.slice(LEVELS.indexOf(level))) {
    if (fresh.length >= want) break;
    const queues: Record<DeckKind, PageItem[]> = { vocabulary: [], kanji: [], grammar: [] };
    for (const card of cards.values()) {
      if (card.level === current && !started.has(card.key)) queues[card.kind].push({ key: card.key, id: card.id, kind: card.kind, front: card.front, state: 'new' });
    }
    // An empty kind just passes its slot on, so the others fill in.
    let left = queues.vocabulary.length + queues.kanji.length + queues.grammar.length;
    while (left && fresh.length < want) {
      const next = queues[NEW_MIX[slot++ % NEW_MIX.length]].shift();
      if (next) { fresh.push(next); left--; }
    }
  }
  const written = oldestFirst(done);
  return { items: [...written, ...reviews, ...fresh], due: reviews.length, fresh: fresh.length, done: written.length, backlog: due.length - reviews.length };
}

export function sessionLevel(storedTarget: unknown, srsCards: SRSCard[], decks: SlimDeck[]): DeckLevel {
  if (LEVELS.includes(storedTarget as DeckLevel)) return storedTarget as DeckLevel;
  const cards = index(decks);
  let latest = 0, level: DeckLevel = 'N5';
  for (const progress of srsCards) {
    const at = Date.parse(progress.lastReviewedAt ?? '');
    const card = cards.get(`${progress.deckType}:${progress.cardId}`);
    if (card && at > latest) { latest = at; level = card.level; }
  }
  return level;
}

export const sessionSize = (dailyGoal: number, reviewedToday: number) => Math.min(60, Math.max(5, dailyGoal - reviewedToday));

/** The day's page is full: goal reached, or something was reviewed and nothing is left. */
export const pageComplete = (dailyGoal: number, reviewed: number, nothingLeft: boolean) =>
  (dailyGoal > 0 && reviewed >= dailyGoal) || (nothingLeft && reviewed > 0);

export function estimateMinutes(count: number, studyDays: { cardsReviewed: number; timeSpent: number }[]): number {
  const rates = studyDays.filter(day => day.cardsReviewed >= 5 && day.timeSpent > 0).map(day => day.timeSpent / day.cardsReviewed);
  const rate = rates.length ? rates.reduce((sum, value) => sum + value, 0) / rates.length : 0.4;
  return Math.max(1, Math.round(count * rate));
}

/** A grammar front mixes in slots (N1, V, Aい) and Vietnamese notes; on the sheet they are one 〜, and none at either end. */
function pattern(text: string) {
  const slotted = text.replace(/(な)?A[いな]|な[A-Z]/g, '〜').replace(/[\p{Script=Latin}\p{M}\d+＋]+/gu, '〜').replace(/[\s〜～]*[〜～][\s〜～]*/g, '〜');
  return slotted.split(/[/／]/).map(part => part.replace(/^[〜\s・、.]+|[〜\s・、.]+$/g, '')).find(Boolean) ?? '文型';
}

function word(front: string, kind?: DeckKind) {
  const bare = front.replace(/[（(][^（()）]*[）)]/g, '');
  const text = kind === 'grammar' ? pattern(bare) : bare.split(/[/／]/)[0].replace(/[〜～]/g, '');
  return Array.from(text.replace(/\s/g, '')).slice(0, 8);
}

/** Genkō yōshi: top to bottom, columns counted from the right, one blank cell between words. */
export function layoutPage(items: { front: string; kind?: DeckKind }[], rows: number): { cells: PageCell[]; cols: number } {
  const cells: PageCell[] = [];
  const put = (char: string, item: number) => cells.push({ char, item, row: cells.length % rows, col: Math.floor(cells.length / rows) });
  items.forEach((entry, item) => {
    const chars = word(entry.front, entry.kind);
    if (chars.length && cells.length % rows) put('', -1);
    chars.forEach(char => put(char, item));
  });
  return { cells, cols: Math.ceil(cells.length / rows) };
}
