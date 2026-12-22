import { startLevel, TARGET_LEVEL_KEY } from '@/lib/targetLevel';
import { Fragment, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Bookmark, BookmarkCheck } from '@/components/ui/icons';
import { useApp } from '@/hooks/useApp';
import type { GrammarItem } from '@/types';
import { StudySession } from '@/components/flashcard/LazyStudySession';
import { grammarCard } from '@/lib/cards';
import { EmptyState, PageHeading } from '@/components/ui/StudyUI';
import { DetailPane, LearnDot, LevelHeading, LibraryFilters } from '@/components/library/LibraryParts';
import { countStates, learnStates, stateOf, type LearnState } from '@/lib/learnState';
import { useWide } from '@/hooks/useWide';
import { byLevel } from '@/components/library/byLevel';

export function GrammarPage() {
  const { grammar, isBookmarked, toggleBookmark, navigationTarget, clearNavigationTarget, srsCards, storage } = useApp();
  const wide = useWide();
  const [sheetOpen, setSheetOpen] = useState(false);
  const [learn, setLearn] = useState<LearnState | 'all'>('all');
  const states = useMemo(() => learnStates(srsCards, 'grammar'), [srsCards]);
  // Links can carry ?q= so the page opens already filtered.
  const [query, setQuery] = useState(() => new URLSearchParams(location.search).get('q') ?? '');
  const [savedOnly, setSavedOnly] = useState(false);
  const [level, setLevel] = useState<'all' | 'N5' | 'N4' | 'N3' | 'N2'>(() => startLevel(storage.getJSON(TARGET_LEVEL_KEY, 'all'), ['N5', 'N4', 'N3', 'N2'] as const));
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [flashcardMode, setFlashcardMode] = useState(false);

  useEffect(() => {
    if (navigationTarget?.type !== 'grammar') return;
    setQuery(grammar.find(item => item.id === navigationTarget.id)?.pattern ?? '');
    setSavedOnly(false);
    setLevel('all');
    setSelectedId(navigationTarget.id);
    clearNavigationTarget();
    setSheetOpen(true);
  }, [navigationTarget, grammar, clearNavigationTarget]);

  const ordered = useMemo(() => byLevel(grammar), [grammar]);
  const matching = useMemo(() => ordered.filter(item => {
    const text = [item.pattern, item.meaning, item.usage, item.nhom_chuc_nang, item.cong_thuc].join(' ').toLowerCase();
    return (level === 'all' || item.level === level) && (!savedOnly || isBookmarked(item.id)) && (!query.trim() || text.includes(query.trim().toLowerCase()));
  }), [ordered, level, savedOnly, query, isBookmarked]);
  const counts = useMemo(() => countStates(matching.map(item => item.id), states), [matching, states]);
  const filtered = useMemo(() => learn === 'all' ? matching : matching.filter(item => stateOf(states, item.id) === learn), [matching, learn, states]);
  const current = filtered.find(item => item.id === selectedId) ?? filtered[0];

  if (flashcardMode && filtered.length) return <StudySession cards={filtered.map((item, index) => grammarCard(item, `library-grammar-${level}`, index))} deckName={`Ngữ pháp · ${level === 'all' ? 'Tất cả' : level}`} mode="flashcards" onExit={() => setFlashcardMode(false)} />;

  const perLevel = level === 'all' ? filtered.reduce<Record<string, number>>((out, item) => ({ ...out, [item.level]: (out[item.level] ?? 0) + 1 }), {}) : null;

  return <div className="study-page lib-page">
    <PageHeading title="Ngữ pháp" subtitle={filtered.length === grammar.length ? `${grammar.length.toLocaleString('vi-VN')} mẫu` : `${filtered.length.toLocaleString('vi-VN')} / ${grammar.length.toLocaleString('vi-VN')} mẫu`} />
    <LibraryFilters searchLabel="Tìm mẫu ngữ pháp" placeholder="Tìm mẫu, nghĩa" query={query} onQuery={setQuery}
      levels={[{ value: 'all', label: 'Tất cả' }, { value: 'N5', label: 'N5' }, { value: 'N4', label: 'N4' }, { value: 'N3', label: 'N3' }, { value: 'N2', label: 'N2' }]} level={level} onLevel={setLevel}
      savedOnly={savedOnly} onSaved={setSavedOnly} learn={learn} counts={counts} onLearn={setLearn}
      action={<button className="study-button shrink-0" disabled={!filtered.length} onClick={() => setFlashcardMode(true)}>Học bằng thẻ</button>} />
    {!filtered.length ? <EmptyState title="Chưa có mẫu ngữ pháp phù hợp" detail="Thử từ khóa khác hoặc bỏ bộ lọc." action={<button className="study-button" onClick={() => { setQuery(''); setLevel('all'); setSavedOnly(false); setLearn('all'); }}>Xem tất cả</button>} /> :
      <div className="lib-split">
        <div className="lib-list">
          {filtered.map((item, index) => <Fragment key={item.id}>
            {perLevel && item.level !== filtered[index - 1]?.level && <LevelHeading level={item.level} count={perLevel[item.level]} unit="mẫu"/>}
            <button onClick={() => { setSelectedId(item.id); setSheetOpen(true); }} aria-pressed={wide && current.id === item.id} className="list-row-lazy lib-row lib-row-pattern focus-ring">
              <span className="min-w-0">
                <span className="lib-word" lang="ja">{item.pattern}</span>
                <span className="lib-meaning">{item.meaning}</span>
              </span>
              <LearnDot state={stateOf(states, item.id)}/>
            </button>
          </Fragment>)}
        </div>
        <DetailPane wide={wide} open={sheetOpen} title={current.pattern} onClose={() => setSheetOpen(false)}>
          <div className="min-w-0 lg:sticky lg:top-6"><GrammarDetail item={current} bookmarked={isBookmarked(current.id)} onBookmark={() => toggleBookmark(current.id, 'grammar')} /></div>
        </DetailPane>
      </div>}
  </div>;
}

function GrammarDetail({ item, bookmarked, onBookmark }: { item: GrammarItem; bookmarked: boolean; onBookmark: () => void }) {
  return <section className="study-panel lib-detail min-w-0" aria-label={'Chi tiết ' + item.pattern}>
    <div className="flex items-start justify-between gap-4">
      <p className="lib-label">Ngữ pháp · {item.level}</p>
      <button className="study-button shrink-0 !px-3" aria-label={bookmarked ? 'Bỏ lưu ngữ pháp' : 'Lưu ngữ pháp'} onClick={onBookmark}>{bookmarked ? <BookmarkCheck size={19} className="stamp-pop"/> : <Bookmark size={19}/>}</button>
    </div>
    <h2 className="lib-detail-word lib-detail-pattern" lang="ja">{item.pattern}</h2>
    {item.reading && <p className="font-jp mt-2 break-words text-sm text-[var(--color-text-secondary)]">{item.reading}</p>}
    <p className="mt-5 break-words text-xl font-semibold text-[var(--color-text)]">{item.meaning}</p>
    {item.cong_thuc && <div className="mt-5 border-t border-[var(--color-border)] pt-4">
      <h3 className="lib-label mb-2">Công thức</h3><p className="font-jp whitespace-pre-wrap break-words text-base leading-relaxed text-[var(--color-text)]">{item.cong_thuc}</p>
    </div>}
    {item.giai_thich_toi_uu && <DetailSection title="Cách dùng" open><p className="study-copy whitespace-pre-wrap">{item.giai_thich_toi_uu}</p></DetailSection>}
    {item.vi_du.length > 0 && <DetailSection title={'Ví dụ (' + item.vi_du.length + ')'} open>
      <div className="divide-y divide-[var(--color-border)]">{item.vi_du.map((example, i) => <div key={i} className="py-3 first:pt-0 last:pb-0"><p className="font-jp break-words text-base text-[var(--color-text)]">{example.japanese}</p>{example.reading && <p className="font-jp mt-1 break-words text-xs text-[var(--color-text-tertiary)]">{example.reading}</p>}<p className="mt-1 break-words text-sm text-[var(--color-text-secondary)]">{example.meaning}</p></div>)}</div>
    </DetailSection>}
    {item.cac_cach_dung.length > 0 && <DetailSection title="Các cách dùng">{item.cac_cach_dung.map((usage, i) => <div key={i} className="mb-3 last:mb-0"><p className="font-jp font-semibold text-[var(--color-text)]">{usage.mau || usage.nghia}</p><p className="study-copy">{usage.nghia}{usage.giai_thich ? ' · ' + usage.giai_thich : ''}</p></div>)}</DetailSection>}
    {item.so_sanh_n4_n5.length > 0 && <DetailSection title="So sánh mẫu ngữ pháp">{item.so_sanh_n4_n5.map((comparison, i) => <div key={i} className="mb-3 last:mb-0"><p className="font-jp font-semibold text-[var(--color-text)]">{comparison.mau}</p><p className="study-copy">{comparison.khac_biet_chinh}</p></div>)}</DetailSection>}
    {item.canh_bao.length > 0 && <DetailSection title="Lưu ý">{item.canh_bao.map((warning, i) => <p className="study-copy mb-2 last:mb-0" key={i}>{warning}</p>)}</DetailSection>}
  </section>;
}

function DetailSection({ title, children, open = false }: { title: string; children: ReactNode; open?: boolean }) {
  const [expanded, setExpanded] = useState(open);
  return <details className="mt-5 border-t border-[var(--color-border)] pt-4" open={expanded} onToggle={event => setExpanded(event.currentTarget.open)}>
    <summary className="hit cursor-pointer text-sm font-semibold text-[var(--color-text)]">{title}</summary>
    <div className="mt-3">{children}</div>
  </details>;
}
