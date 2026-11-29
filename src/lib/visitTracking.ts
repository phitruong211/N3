import { sendVisit } from './api.ts';

const VISITOR_KEY = 'analytics:visitor_id';

/**
 * The part of a path the admin dashboard may see: the route name only, never share tokens or codes.
 * Returns null for pages that are not counted (the admin's own screens).
 */
export function sectionForPath(pathname: string): string | null {
  const parts = pathname.toLowerCase().split('/').filter(Boolean);
  const first = parts[0] ?? 'root';
  if (first === 'admin') return null;
  if (!/^[a-z0-9-]{1,30}$/.test(first)) return 'other';
  return first === 'library' && parts[1] && /^[a-z-]{1,30}$/.test(parts[1]) ? `library/${parts[1]}` : first;
}

let lastSection: string | null = null;

/** Counts one view per change of section in this tab, so re-renders and in-page query changes do not inflate numbers. */
export function trackVisit(pathname: string): void {
  const section = sectionForPath(pathname);
  if (!section || section === lastSection) return;
  lastSection = section;
  try {
    let id = localStorage.getItem(VISITOR_KEY);
    if (!id) { id = crypto.randomUUID(); localStorage.setItem(VISITOR_KEY, id); }
    sendVisit(id, section);
  } catch { /* storage blocked (private mode): skip counting */ }
}
