/** Ink colours a learner can pick for the light and dark themes. The CSS overrides in index.css repeat these hex values. */
export const INKS = [
  { id: 'matsu', label: 'Lá thông', ja: '松', light: '#17573F', dark: '#F0D27A' },
  { id: 'ai', label: 'Chàm', ja: '藍', light: '#1F4E86', dark: '#9CC3F0' },
  { id: 'shu', label: 'Son', ja: '朱', light: '#A02F1D', dark: '#F5A594' },
  { id: 'fuji', label: 'Tử đằng', ja: '藤', light: '#5B3F8C', dark: '#C9B6F0' },
  { id: 'sumi', label: 'Mực tàu', ja: '墨', light: '#22302A', dark: '#E8ECE6' },
] as const;

export type InkId = typeof INKS[number]['id'];
export const INK_KEY = 'ink_color';

export function normalizeInk(value: unknown, fallback: InkId = 'matsu'): InkId {
  return INKS.some(ink => ink.id === value) ? value as InkId : fallback;
}
