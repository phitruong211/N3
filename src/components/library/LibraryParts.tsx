import type { ReactNode, Ref } from 'react';
import { AppDialog } from '@/components/ui/AppDialog';
import { Search, X } from '@/components/ui/icons';
import { LEARN_LABEL, LEARN_STATES, type LearnState } from '@/lib/learnState';
import './library.css';

/** A small mark of where the learner is with an item: hollow when new, gold while learning, green once known. */
export function LearnDot({ state, decorative = false }: { state: LearnState; decorative?: boolean }) {
  if (decorative) return <span className="learn-dot" data-state={state} aria-hidden="true"/>;
  return <span className="learn-dot" data-state={state} title={LEARN_LABEL[state]}><span className="sr-only">{LEARN_LABEL[state]}</span></span>;
}

/** One connected control for a small set of choices (levels); scrolls with its row on phones. */
export function Segmented<T extends string | number>({ label, options, value, onChange }: {
  label: string; options: readonly { value: NoInfer<T>; label: string; count?: number }[]; value: T; onChange: (next: NoInfer<T>) => void;
}) {
  return <div className="lib-seg" role="group" aria-label={label}>
    {options.map(option => <button key={option.value} type="button" aria-pressed={value === option.value} onClick={() => onChange(option.value)}>
      {option.label}{option.count !== undefined && <small>{option.count.toLocaleString('vi-VN')}</small>}
    </button>)}
  </div>;
}

/** The one toolbar of the word, grammar and kanji lists: search and card study, then level, saved and learning state in a single row. */
export function LibraryFilters<L extends string>({ query, onQuery, searchLabel, placeholder, searchRef, levels, level, onLevel, savedOnly, onSaved, learn, counts, onLearn, action }: {
  query: string; onQuery: (next: string) => void; searchLabel: string; placeholder: string; searchRef?: Ref<HTMLInputElement>;
  levels: readonly { value: NoInfer<L>; label: string; count?: number }[]; level: L; onLevel: (next: NoInfer<L>) => void;
  savedOnly: boolean; onSaved: (next: boolean) => void;
  learn: LearnState | 'all'; counts: Record<LearnState, number>; onLearn: (next: LearnState | 'all') => void;
  action: ReactNode;
}) {
  const total = counts.new + counts.learning + counts.known;
  return <div className="lib-toolbar">
    <div className="lib-toolbar-search">
      <label className="study-input flex min-w-0 flex-1 items-center gap-2 !py-0">
        <Search size={18} aria-hidden="true" className="shrink-0 text-[var(--color-text-tertiary)]" />
        <span className="sr-only">{searchLabel}</span>
        <input ref={searchRef} className="min-h-11 min-w-0 flex-1 bg-transparent outline-none" value={query} onChange={event => onQuery(event.target.value)} placeholder={placeholder} />
        {query && <button type="button" className="hit" aria-label="Xóa tìm kiếm" onClick={() => onQuery('')}><X size={18}/></button>}
      </label>
      {action}
    </div>
    <div className="lib-toolbar-filters h-scroll">
      <Segmented label="Cấp độ" options={levels} value={level} onChange={onLevel}/>
      <button type="button" className="lib-toggle" aria-pressed={savedOnly} onClick={() => onSaved(!savedOnly)}>Đã lưu</button>
      <select className="lib-select" aria-label="Lọc theo tiến độ" value={learn} onChange={event => onLearn(event.target.value as LearnState | 'all')}>
        <option value="all">Mọi tiến độ ({total.toLocaleString('vi-VN')})</option>
        {LEARN_STATES.map(state => <option key={state} value={state}>{LEARN_LABEL[state]} ({counts[state].toLocaleString('vi-VN')})</option>)}
      </select>
    </div>
  </div>;
}

/** Quiet running head, shown where the level changes in a list sorted by level. */
export function LevelHeading({ level, count, unit }: { level: string; count: number; unit: string }) {
  return <h2 className="lib-head">{level}<span>{count.toLocaleString('vi-VN')} {unit}</span></h2>;
}

/**
 * The item detail: beside the list on wide screens, a sheet over it on phones, so picking an item never scrolls the
 * list away and closing the sheet lands back where you were.
 */
export function DetailPane({ wide, open, title, onClose, children }: { wide: boolean; open: boolean; title: string; onClose: () => void; children: ReactNode }) {
  if (wide) return <>{children}</>;
  return <AppDialog open={open} title={title} onClose={onClose} className="library-sheet">{children}</AppDialog>;
}
