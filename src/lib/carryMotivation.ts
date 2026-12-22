// What the learner earned as a guest follows them into the account: full pages, the exam goal, the study level.
import { EXAM_GOAL_KEY } from './examGoal.ts';
import { FULL_PAGES_KEY, fullPages, SHORT_DAY_KEY } from './notebook.ts';
import type { LearningStorage } from './storage.ts';
import { TARGET_LEVEL_KEY } from './targetLevel.ts';

/** Call while the source still holds its study days. What the account already chose wins. */
export function carryMotivation(from: LearningStorage, to: LearningStorage, today: string): void {
  const earned = fullPages(from.getJSON<string[]>(FULL_PAGES_KEY, []), from.getStudyDays(), from.getSettings().dailyGoal, today, null);
  const own = to.getJSON<string[]>(FULL_PAGES_KEY, []);
  to.setJSON(FULL_PAGES_KEY, [...new Set([...own, ...earned])].sort());
  for (const key of [EXAM_GOAL_KEY, TARGET_LEVEL_KEY, SHORT_DAY_KEY]) {
    const value = from.getJSON<unknown>(key, null);
    if (value !== null && to.getJSON<unknown>(key, null) === null) to.setJSON(key, value);
  }
  // Moved, not copied, so a second account on this device does not inherit them.
  from.setJSON(FULL_PAGES_KEY, []);
  from.setJSON(EXAM_GOAL_KEY, null);
}
