// ============================================================
// localStorage Persistence Layer
// ============================================================
// Built-in learning data is local to its owner. Personal decks use the API.
// ============================================================

import type {
  SRSCard,
  Bookmark,
  AppSettings,
  StudyDay,
  ThemeMode,
} from '../types';
import { formatDate } from './srs.ts';
import { UNLIMITED_NEW_CARDS } from './deckSchedule.ts';
import { site } from '../config/site.ts';
import { FULL_PAGES_KEY, fullPages, SHORT_DAY_KEY } from './notebook.ts';
import { EXAM_GOAL_KEY } from './examGoal.ts';

const KEYS = {
  SRS_CARDS_VOCAB_V1: 'srs_cards_vocab_v1',
  SRS_CARDS_KANJI_V1: 'srs_cards_kanji_v1',
  SRS_CARDS_GRAMMAR_V1: 'srs_cards_grammar_v1',
  MIGRATED_SRS_V1: 'migrated_srs_v1',
  BOOKMARKS: 'n3_bookmarks',
  SETTINGS: 'n3_settings',
  STUDY_DAYS: 'n3_study_days',
  LAST_PAGE: 'n3_last_page',
  LAST_VOCAB_INDEX: 'n3_last_vocab_index',
  LAST_KANJI_INDEX: 'n3_last_kanji_index',
  LAST_KANJI_N2_INDEX: 'n3_last_kanji_n2_index',
  LAST_GRAMMAR_INDEX: 'n3_last_grammar_index',
  LAST_GRAMMAR_N2_INDEX: 'n3_last_grammar_n2_index',
  LAST_GRAMMAR_N4_INDEX: 'n3_last_grammar_n4_index',
  LAST_ACTIVE_DECK: 'n3_last_active_deck',
  LAST_ACTIVE_ANKI_DECK: 'n3_last_active_anki_deck',
  SIDEBAR_COLLAPSED: 'sidebar_collapsed',
} as const;

export type ActiveDeck = 'vocabN3' | 'vocabN4' | 'kanjiN3' | 'kanjiN4' | 'kanjiN2' | 'grammarN2' | 'grammarN3' | 'grammarN4' | 'saved' | null;

export type StorageScope = 'guest' | `user:${string}`;

/** Each instance captures its owner; delayed callbacks cannot write into another account. */
export function createLearningStorage(scope: StorageScope) {
  const keyFor = (key: string) => `${scope}:${key}`;
  const reportFailure = () => {
    if (typeof window !== 'undefined') queueMicrotask(() => window.dispatchEvent(new Event('learning-storage-error')));
  };
  const localStorage = {
    getItem: (key: string) => { try { return globalThis.localStorage.getItem(keyFor(key)); } catch { return null; } },
    setItem: (key: string, value: string) => {
      try { globalThis.localStorage.setItem(keyFor(key), value); }
      catch { reportFailure(); }
    },
    removeItem: (key: string) => {
      try { globalThis.localStorage.removeItem(keyFor(key)); return true; }
      catch { reportFailure(); return false; }
    },
  };
  const listeners = new Set<() => void>();
  let silent = false;
  function subscribeLearning(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; }
  function withoutLearningEvents(action: () => void) { silent = true; try { action(); } finally { silent = false; } }
  // --- Generic helpers ---

  function getJSON<T>(key: string, defaultValue: T): T {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return defaultValue;
      const parsed = JSON.parse(raw);
      if (parsed === null || (defaultValue !== null && (typeof parsed !== typeof defaultValue || Array.isArray(parsed) !== Array.isArray(defaultValue)))) return defaultValue;
      return parsed as T;
    } catch {
      return defaultValue;
    }
  }

  function setJSON<T>(key: string, value: T): void {
    localStorage.setItem(key, JSON.stringify(value));
    if (!silent && (key === KEYS.BOOKMARKS || key === KEYS.STUDY_DAYS || key.startsWith("srs_cards_"))) queueMicrotask(() => listeners.forEach(listener => listener()));
  }

  // Reviews must never advance the UI after a swallowed quota/storage failure.
  function setJSONStrict<T>(key: string, value: T): void {
    globalThis.localStorage.setItem(keyFor(key), JSON.stringify(value));
  }

  // --- SRS Cards ---

  function getSRSKey(deckType: 'vocabulary' | 'kanji' | 'grammar'): string {
    switch (deckType) {
      case 'vocabulary': return KEYS.SRS_CARDS_VOCAB_V1;
      case 'kanji': return KEYS.SRS_CARDS_KANJI_V1;
      case 'grammar': return KEYS.SRS_CARDS_GRAMMAR_V1;
    }
  }

  function getSRSCards(deckType: 'vocabulary' | 'kanji' | 'grammar'): SRSCard[] {
    return getJSON<SRSCard[]>(getSRSKey(deckType), []);
  }

  function saveSRSCards(deckType: 'vocabulary' | 'kanji' | 'grammar', cards: SRSCard[]): void {
    setJSON(getSRSKey(deckType), cards);
  }

  function getSRSCard(cardId: string, deckType: 'vocabulary' | 'kanji' | 'grammar'): SRSCard | undefined {
    return getSRSCards(deckType).find((c) => c.cardId === cardId);
  }

  function upsertSRSCard(card: SRSCard): void {
    const cards = getSRSCards(card.deckType);
    const index = cards.findIndex((c) => c.cardId === card.cardId);
    if (index >= 0) {
      cards[index] = card;
    } else {
      cards.push(card);
    }
    saveSRSCards(card.deckType, cards);
  }

  function getOrCreateSRSCard(cardId: string, deckType: 'vocabulary' | 'kanji' | 'grammar'): SRSCard {
    const existing = getSRSCard(cardId, deckType);
    if (existing) return existing;

    const newCard: SRSCard = {
      cardId,
      deckType,
      state: 'new',
      easeFactor: 2.5,
      dueDate: new Date().toISOString(),
      reps: 0,
      lapses: 0,
      lastReviewedAt: null,
    };
    return newCard;
  }

  function migrateV1(): void {
    const isMigrated = getJSON<boolean>(KEYS.MIGRATED_SRS_V1, false);
    if (isMigrated) return;

    const oldCards = getJSON<any[]>('n3_srs_cards', []);
    if (!oldCards || oldCards.length === 0) {
      setJSON(KEYS.MIGRATED_SRS_V1, true);
      return;
    }

    const vocabCards: SRSCard[] = [];
    const kanjiCards: SRSCard[] = [];
    const grammarCards: SRSCard[] = [];

    oldCards.forEach(old => {
      // Map old fields to new schema
      let newState: SRSCard['state'] = 'new';
      if (old.state === 'mastered' || old.state === 'review') newState = 'review';
      else if (old.state === 'learning' || old.state === 'forgotten') newState = 'learning';

      const card: SRSCard = {
        cardId: old.itemId,
        deckType: old.itemType,
        state: newState,
        easeFactor: old.easeFactor ?? 2.5,
        intervalDays: old.interval, // Old interval was in days
        dueDate: old.dueDate || new Date().toISOString(),
        reps: old.repetitions ?? 0,
        lapses: old.state === 'forgotten' ? 1 : 0, // Approximate lapses
        lastReviewedAt: old.lastReview || null,
      };

      if (card.deckType === 'vocabulary') vocabCards.push(card);
      else if (card.deckType === 'kanji') kanjiCards.push(card);
      else if (card.deckType === 'grammar') grammarCards.push(card);
    });

    saveSRSCards('vocabulary', vocabCards);
    saveSRSCards('kanji', kanjiCards);
    saveSRSCards('grammar', grammarCards);
    setJSON(KEYS.MIGRATED_SRS_V1, true);
  }

  // --- Bookmarks ---

  function getBookmarks(): Bookmark[] {
    return getJSON<Bookmark[]>(KEYS.BOOKMARKS, []);
  }

  function saveBookmarks(bookmarks: Bookmark[]): void {
    setJSON(KEYS.BOOKMARKS, bookmarks);
  }

  function toggleBookmark(
    itemId: string,
    itemType: 'vocabulary' | 'kanji' | 'grammar'
  ): boolean {
    const bookmarks = getBookmarks();
    const index = bookmarks.findIndex((b) => b.itemId === itemId && b.itemType === itemType);
    if (index >= 0) {
      bookmarks.splice(index, 1);
      saveBookmarks(bookmarks);
      return false; // removed
    } else {
      bookmarks.push({
        itemId,
        itemType,
        createdAt: new Date().toISOString(),
      });
      saveBookmarks(bookmarks);
      return true; // added
    }
  }

  function isBookmarked(itemId: string): boolean {
    return getBookmarks().some((b) => b.itemId === itemId);
  }

  // --- Settings ---

  const DEFAULT_SETTINGS: AppSettings = {
    theme: site.defaults.theme,
    fontSize: 'medium',
    showFurigana: true,
    showFuriganaFront: false,
    showFuriganaBack: true,
    autoPlayAudio: false,
    dailyGoal: site.defaults.dailyGoal,
    ankiSessionMinutes: 0,
    srsDailyNewLimit: 20,
    srsAgainMinutes: 1,
    srsGoodMinutes: 10,
    srsDesiredRetention: 0.9,
    reducedMotion: false,
    discordUserId: '',
  };

  function getSettings(): AppSettings {
    const stored = getJSON<Partial<AppSettings>>(KEYS.SETTINGS, {});
    const requestedMinutes = Number(stored.ankiSessionMinutes);
    const dailyNewLimit = Number(stored.srsDailyNewLimit);
    const againMinutes = Number(stored.srsAgainMinutes);
    const goodMinutes = Number(stored.srsGoodMinutes);
    const retention = Number(stored.srsDesiredRetention);
    const normalizedAgain = Number.isFinite(againMinutes) ? Math.min(30, Math.max(1, Math.round(againMinutes))) : 1;
    const normalizedGood = Number.isFinite(goodMinutes) ? Math.min(720, Math.max(2, Math.round(goodMinutes))) : 10;
    return {
      ...DEFAULT_SETTINGS,
      ...stored,
      showFuriganaFront: typeof stored.showFuriganaFront === 'boolean' ? stored.showFuriganaFront : (stored.showFurigana ?? DEFAULT_SETTINGS.showFuriganaFront),
      showFuriganaBack: typeof stored.showFuriganaBack === 'boolean' ? stored.showFuriganaBack : (stored.showFurigana ?? true),
      ankiSessionMinutes: Number.isFinite(requestedMinutes)
        ? Math.min(180, Math.max(0, Math.round(requestedMinutes)))
        : DEFAULT_SETTINGS.ankiSessionMinutes,
      srsDailyNewLimit: Number.isFinite(dailyNewLimit)
        ? Math.min(UNLIMITED_NEW_CARDS, Math.max(0, Math.round(dailyNewLimit)))
        : DEFAULT_SETTINGS.srsDailyNewLimit,
      srsAgainMinutes: normalizedAgain,
      srsGoodMinutes: normalizedGood > normalizedAgain ? normalizedGood : Math.min(720, normalizedAgain + 1),
      srsDesiredRetention: ([0.9, 0.93, 0.95].includes(retention) ? retention : 0.9) as AppSettings['srsDesiredRetention'],
    };
  }

  function saveSettings(settings: AppSettings): void {
    // Stamp the days already earned under the old goal, before a new one can judge them.
    const before = getSettings().dailyGoal;
    if (settings.dailyGoal !== before) {
      setJSON(FULL_PAGES_KEY, fullPages(getJSON<string[]>(FULL_PAGES_KEY, []), getStudyDays(), before, formatDate(new Date()), null));
    }
    setJSON(KEYS.SETTINGS, settings);
  }

  function updateSetting<K extends keyof AppSettings>(
    key: K,
    value: AppSettings[K]
  ): AppSettings {
    const settings = getSettings();
    settings[key] = value;
    saveSettings(settings);
    return settings;
  }

  // --- Study Days (Progress tracking) ---

  function getStudyDays(): StudyDay[] {
    return getJSON<StudyDay[]>(KEYS.STUDY_DAYS, []);
  }

  function recordStudyActivity(
    cardsReviewed: number,
    newCardsLearned: number,
    accuracy: number,
    timeSpent: number,
    mode: 'flashcard' | 'srs'
  ): void {
    const days = getStudyDays();
    const today = formatDate(new Date());
    const existing = days.find((d) => d.date === today);

    if (existing) {
      const previousReviews = existing.cardsReviewed;
      existing.cardsReviewed += cardsReviewed;
      if (mode === 'flashcard') {
        existing.flashcardReviewed = (existing.flashcardReviewed || 0) + cardsReviewed;
      } else {
        existing.srsReviewed = (existing.srsReviewed || 0) + cardsReviewed;
      }
      existing.newCardsLearned += newCardsLearned;
      existing.accuracy = existing.cardsReviewed > 0
        ? (existing.accuracy * previousReviews + accuracy * cardsReviewed) / existing.cardsReviewed
        : 0;
      existing.timeSpent += timeSpent;
    } else {
      days.push({
        date: today,
        cardsReviewed,
        flashcardReviewed: mode === 'flashcard' ? cardsReviewed : 0,
        srsReviewed: mode === 'srs' ? cardsReviewed : 0,
        newCardsLearned,
        accuracy,
        timeSpent,
      });
    }

    setJSON(KEYS.STUDY_DAYS, days);
  }

  function undoReviewActivity(id: string, activity: { date: string; isNew: boolean; correct: boolean }): void {
    const days = getStudyDays() as (StudyDay & { undoneReviews?: string[] })[];
    const day = days.find(value => value.date === activity.date);
    if (!day || day.undoneReviews?.includes(id)) return;
    const previous = day.cardsReviewed;
    day.cardsReviewed = Math.max(0, previous - 1);
    day.srsReviewed = Math.max(0, (day.srsReviewed ?? 0) - 1);
    day.newCardsLearned = Math.max(0, day.newCardsLearned - Number(activity.isNew));
    day.accuracy = day.cardsReviewed ? Math.max(0, Math.min(1, (day.accuracy * previous - Number(activity.correct)) / day.cardsReviewed)) : 0;
    day.undoneReviews = [...(day.undoneReviews ?? []), id];
    setJSONStrict(KEYS.STUDY_DAYS, days);
    if (!silent) queueMicrotask(() => listeners.forEach(listener => listener()));
  }

  function recordFreeStudyActivity(viewed: number, timeSpent: number): void {
    const days = getStudyDays();
    const today = formatDate(new Date());
    const existing = days.find(day => day.date === today);
    if (existing) {
      existing.flashcardViewed = (existing.flashcardViewed || 0) + viewed;
      existing.timeSpent += timeSpent;
    } else {
      days.push({ date: today, cardsReviewed: 0, flashcardReviewed: 0, flashcardViewed: viewed, srsReviewed: 0, newCardsLearned: 0, accuracy: 0, timeSpent });
    }
    setJSON(KEYS.STUDY_DAYS, days);
  }

  // --- Session continuity (Zeigarnik Effect) ---

  function getLastPage(): string {
    return localStorage.getItem(KEYS.LAST_PAGE) || 'dashboard';
  }

  function setLastPage(page: string): void {
    localStorage.setItem(KEYS.LAST_PAGE, page);
  }

  function getSidebarCollapsed(): boolean {
    return localStorage.getItem(KEYS.SIDEBAR_COLLAPSED) === '1';
  }

  function setSidebarCollapsed(collapsed: boolean): void {
    localStorage.setItem(KEYS.SIDEBAR_COLLAPSED, collapsed ? '1' : '0');
  }

  function getLastVocabIndex(): number {
    return parseInt(localStorage.getItem(KEYS.LAST_VOCAB_INDEX) || '0', 10);
  }

  function setLastVocabIndex(index: number): void {
    localStorage.setItem(KEYS.LAST_VOCAB_INDEX, index.toString());
  }

  function getLastKanjiIndex(level: 'N2' | 'N3' = 'N3'): number {
    return parseInt(localStorage.getItem(level === 'N2' ? KEYS.LAST_KANJI_N2_INDEX : KEYS.LAST_KANJI_INDEX) || '0', 10);
  }

  function setLastKanjiIndex(index: number, level: 'N2' | 'N3' = 'N3'): void {
    localStorage.setItem(level === 'N2' ? KEYS.LAST_KANJI_N2_INDEX : KEYS.LAST_KANJI_INDEX, index.toString());
  }

  function grammarIndexKey(level: 'N2' | 'N3' | 'N4'): string {
    return level === 'N2' ? KEYS.LAST_GRAMMAR_N2_INDEX : level === 'N4' ? KEYS.LAST_GRAMMAR_N4_INDEX : KEYS.LAST_GRAMMAR_INDEX;
  }

  function getLastGrammarIndex(level: 'N2' | 'N3' | 'N4' = 'N3'): number {
    return parseInt(localStorage.getItem(grammarIndexKey(level)) || '0', 10);
  }

  function setLastGrammarIndex(index: number, level: 'N2' | 'N3' | 'N4' = 'N3'): void {
    localStorage.setItem(grammarIndexKey(level), index.toString());
  }



  function getLastActiveDeck(mode: 'flashcards' | 'anki' = 'flashcards'): ActiveDeck {
    const val = localStorage.getItem(mode === 'anki' ? KEYS.LAST_ACTIVE_ANKI_DECK : KEYS.LAST_ACTIVE_DECK);
    const valid = ['vocabN3', 'vocabN4', 'kanjiN3', 'kanjiN4', 'kanjiN2', 'grammarN2', 'grammarN3', 'grammarN4', 'saved'];
    return valid.includes(val || '') ? (val as ActiveDeck) : null;
  }

  function setLastActiveDeck(deck: ActiveDeck, mode: 'flashcards' | 'anki' = 'flashcards'): void {
    const key = mode === 'anki' ? KEYS.LAST_ACTIVE_ANKI_DECK : KEYS.LAST_ACTIVE_DECK;
    if (deck === null) {
      localStorage.removeItem(key);
    } else {
      localStorage.setItem(key, deck);
    }
  }

  // --- Streak calculation ---

  function calculateStreak(): { current: number; longest: number } {
    const days = getStudyDays().sort(
      (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
    );

    if (days.length === 0) return { current: 0, longest: 0 };

    let current = 0;
    let longest = 0;
    let streak = 0;
    const today = formatDate(new Date());
    const yesterday = formatDate(
      new Date(Date.now() - 86400000)
    );

    // Check if studied today or yesterday (streak still active)
    if (days[0].date !== today && days[0].date !== yesterday) {
      current = 0;
    } else {
      const start = new Date();
      if (days[0].date === yesterday) start.setDate(start.getDate() - 1);
      for (let i = 0; i < days.length; i++) {
        const expectedDate = new Date(start);
        expectedDate.setDate(start.getDate() - i);
        if (days[i]?.date === formatDate(expectedDate)) {
          streak++;
        } else {
          break;
        }
      }
      current = streak;
    }

    // Calculate longest streak
    streak = 1;
    for (let i = 1; i < days.length; i++) {
      const prev = new Date(days[i - 1].date);
      const curr = new Date(days[i].date);
      const diff = (prev.getTime() - curr.getTime()) / 86400000;
      if (Math.abs(diff - 1) < 0.1) {
        streak++;
      } else {
        longest = Math.max(longest, streak);
        streak = 1;
      }
    }
    longest = Math.max(longest, streak, current);

    return { current, longest };
  }

  // --- Theme management ---

  function applyTheme(theme: ThemeMode): void {
    const root = document.documentElement;
    root.classList.remove('light', 'dark', 'reading', 'high-contrast');
    root.classList.add(theme);

    // Also set color-scheme for native elements
    if (theme === 'dark') {
      root.style.colorScheme = 'dark';
    } else {
      root.style.colorScheme = 'light';
    }
  }

  // --- Reset ---

  function resetAllData(): boolean {
    return [...Object.values(KEYS), 'n3_srs_cards', 'nhat-listening-v1', 'nhat-jlpt-listening-scores-v1', 'nhat-jlpt-exam-v1', 'learning_revision', 'learning_base', 'learning_dirty', 'learning_local_backup', 'learning_conflict_backup', 'settings_pending', 'review_outbox_v1', 'target_level', FULL_PAGES_KEY, SHORT_DAY_KEY, EXAM_GOAL_KEY].map(key => localStorage.removeItem(key)).every(Boolean);
  }

  return { setJSONStrict, scope, subscribeLearning, withoutLearningEvents, getSRSKey, getSRSCards, saveSRSCards, getSRSCard, upsertSRSCard, getOrCreateSRSCard, migrateV1, getBookmarks, saveBookmarks, toggleBookmark, isBookmarked, getSettings, saveSettings, updateSetting, getStudyDays, undoReviewActivity, recordStudyActivity, recordFreeStudyActivity, getLastPage, setLastPage, getSidebarCollapsed, setSidebarCollapsed, getLastVocabIndex, setLastVocabIndex, getLastKanjiIndex, setLastKanjiIndex, getLastGrammarIndex, setLastGrammarIndex, getLastActiveDeck, setLastActiveDeck, calculateStreak, applyTheme, resetAllData, getJSON, setJSON };
}

export type LearningStorage = ReturnType<typeof createLearningStorage>;

export function hasLegacyLearningData(): boolean {
  try { return [...Object.values(KEYS), "n3_srs_cards", "nhat-listening-v1", "nhat-jlpt-listening-scores-v1", "nhat-jlpt-exam-v1"].some(key => globalThis.localStorage.getItem(key) !== null); }
  catch { return false; }
}
