const ORDER = ['N5', 'N4', 'N3', 'N2', 'N1'];

/** Easiest level first, original order inside a level, so a newcomer meets N5 before anything else. */
export const byLevel = <T extends { level: string }>(items: readonly T[]): T[] =>
  [...items].sort((a, b) => ORDER.indexOf(a.level) - ORDER.indexOf(b.level));
