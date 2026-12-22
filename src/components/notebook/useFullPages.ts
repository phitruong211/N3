import { useEffect } from 'react';
import { useLearningStorage } from '@/hooks/useApp';
import { FULL_PAGES_KEY, fullPages } from '@/lib/notebook';

/** The full pages for the daily goal; `record` keeps them, so a later goal change cannot take a stamp back. */
export function useFullPages(today: string, goal: number, todayComplete: boolean | null, record = false): string[] {
  const { getStudyDays, getJSON, setJSON } = useLearningStorage();
  const stored = getJSON<string[]>(FULL_PAGES_KEY, []);
  const pages = fullPages(stored, getStudyDays(), goal, today, todayComplete);
  const next = JSON.stringify(pages);
  const changed = record && next !== JSON.stringify(stored);
  useEffect(() => { if (changed) setJSON(FULL_PAGES_KEY, JSON.parse(next)); }, [changed, next, setJSON]);
  return pages;
}
