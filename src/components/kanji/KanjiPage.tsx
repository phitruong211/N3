import { startLevel, TARGET_LEVEL_KEY } from '@/lib/targetLevel';
import { useEffect, useMemo, useState } from 'react';
import { Bookmark, BookmarkCheck } from '@/components/ui/icons';
import { useApp } from '@/hooks/useApp';
import type { JlptLevel, KanjiItem } from '@/types';
import { EmptyState, PageHeading } from '@/components/ui/StudyUI';
import { DetailPane, LearnDot, LevelHeading, LibraryFilters } from '@/components/library/LibraryParts';
import { countStates, learnStates, stateOf, type LearnState } from '@/lib/learnState';
import { useWide } from '@/hooks/useWide';
import { byLevel } from '@/components/library/byLevel';

export function KanjiPage() {
  const { kanji, isBookmarked, toggleBookmark, setCurrentPage, navigationTarget, clearNavigationTarget, srsCards, storage } = useApp();
  const wide = useWide();
  const [sheetOpen, setSheetOpen] = useState(false);
  const [learn, setLearn] = useState<LearnState | 'all'>('all');
  const states = useMemo(() => learnStates(srsCards, 'kanji'), [srsCards]);
  // Links can carry ?q= so the page opens already filtered.
  const [query, setQuery] = useState(() => new URLSearchParams(location.search).get('q') ?? '');
  const [level, setLevel] = useState<'all' | JlptLevel>(() => startLevel(storage.getJSON(TARGET_LEVEL_KEY, 'all'), ['N5', 'N4', 'N3', 'N2', 'N1'] as const));
  const [savedOnly, setSavedOnly] = useState(false);
  const [selected, setSelected] = useState<KanjiItem | null>(null);

  useEffect(() => {
    if (navigationTarget?.type !== 'kanji') return;
    const target = kanji.find(item => item.id === navigationTarget.id);
    setQuery(target?.kanji ?? '');
    setLevel(target?.level ?? 'all');
    setSavedOnly(false);
    setSelected(target ?? null);
    clearNavigationTarget();
    setSheetOpen(true);
  }, [navigationTarget, kanji, clearNavigationTarget]);

  const ordered = useMemo(() => byLevel(kanji), [kanji]);
  const matching = useMemo(() => ordered.filter((item) =>
    (level === 'all' || item.level === level) &&
    (!savedOnly || isBookmarked(item.id)) &&
    (!query.trim() || [item.kanji, item.hanViet, ...item.vocabulary.flatMap(word => [word.word, word.reading, word.hanViet || '', word.meaning])].join(' ').toLowerCase().includes(query.trim().toLowerCase()))
  ), [ordered, level, savedOnly, query, isBookmarked]);
  const counts = useMemo(() => countStates(matching.map(item => item.id), states), [matching, states]);
  const filtered = useMemo(() => learn === 'all' ? matching : matching.filter(item => stateOf(states, item.id) === learn), [matching, learn, states]);
  const current = filtered.find((item) => item.id === selected?.id) ?? filtered[0];

  const levelValues = ['all', 'N5', 'N4', 'N3', 'N2', 'N1'] as const;
  // Grouped under running heads only when every level is on screen.
  const groups = level === 'all' ? levelValues.slice(1).map(value => ({ value, items: filtered.filter(item => item.level === value) })).filter(group => group.items.length) : [{ value: level, items: filtered }];

  return <div className="study-page lib-page">
    <PageHeading title="Kanji" subtitle={filtered.length === kanji.length ? `${kanji.length.toLocaleString('vi-VN')} chữ` : `${filtered.length.toLocaleString('vi-VN')} / ${kanji.length.toLocaleString('vi-VN')} chữ`} />
    <LibraryFilters searchLabel="Tìm kanji hoặc âm Hán Việt" placeholder="Tìm chữ, âm" query={query} onQuery={setQuery}
      levels={levelValues.map(value => ({ value, label: value === 'all' ? 'Tất cả' : value, count: value === 'all' ? undefined : kanji.filter(item => item.level === value).length }))} level={level} onLevel={next => { setLevel(next); setSelected(null); }}
      savedOnly={savedOnly} onSaved={setSavedOnly} learn={learn} counts={counts} onLearn={setLearn}
      action={<button className="study-button shrink-0" onClick={() => setCurrentPage('flashcards')}>Học bằng thẻ</button>} />
    {filtered.length === 0 ? <EmptyState title="Chưa có kanji phù hợp" detail="Thử từ khóa khác hoặc bỏ bộ lọc." action={<button className="study-button" onClick={() => { setQuery(''); setLevel('all'); setSavedOnly(false); setLearn('all'); }}>Xem tất cả</button>} /> :
      <div className="lib-split lib-split-kanji">
        <div className="min-w-0">
          {groups.map(group => <section key={group.value}>
            {level === 'all' && <LevelHeading level={group.value} count={group.items.length} unit="chữ"/>}
            <div className="kanji-grid">
              {group.items.map(item => <button key={item.id} onClick={() => { setSelected(item); setSheetOpen(true); }} aria-pressed={wide && current.id === item.id} className="list-tile-lazy kanji-cell focus-ring">
                <span className="kanji-cell-dot"><LearnDot state={stateOf(states, item.id)}/></span>
                <span className="kanji-cell-char" lang="ja">{item.kanji}</span>
                <span className="kanji-cell-name">{item.hanViet}</span>
                {isBookmarked(item.id) && <BookmarkCheck size={12} className="absolute right-1 top-1 text-[var(--color-kanji)]" aria-label="Đã lưu" />}
              </button>)}
            </div>
          </section>)}
        </div>
        <DetailPane wide={wide} open={sheetOpen} title={`${current.kanji} · ${current.hanViet}`} onClose={() => setSheetOpen(false)}>
        <section className="study-panel lib-detail min-w-0 lg:sticky lg:top-6 lg:max-h-[calc(100dvh-3rem)] lg:overflow-y-auto" aria-label={'Chi tiết chữ ' + current.kanji}>
          <div className="flex items-start justify-between gap-4">
            <p className="lib-label">Kanji · {current.level}</p>
            <button className="study-button shrink-0 !px-3" aria-label={isBookmarked(current.id) ? 'Bỏ lưu kanji' : 'Lưu kanji'} onClick={() => toggleBookmark(current.id, 'kanji')}>
              {isBookmarked(current.id) ? <BookmarkCheck size={19} className="stamp-pop"/> : <Bookmark size={19}/>}
            </button>
          </div>
          <div className="guide-square" lang="ja">
            <svg viewBox="0 0 100 100" aria-hidden="true"><path d="M50 0V100M0 50H100M0 0L100 100M100 0L0 100"/></svg>
            <span>{current.kanji}</span>
          </div>
          <div className="mt-5 text-center">
            <h2 className="text-3xl font-semibold text-[var(--color-text)]">{current.hanViet}</h2>
            {current.meaning && <p className="mt-1 text-base text-[var(--color-text-secondary)]">{current.meaning}</p>}
            {(current.onyomi?.length || current.kunyomi?.length) ? <div className="mt-3 space-y-1 text-sm text-[var(--color-text-secondary)]">
              {!!current.onyomi?.length && <p>Âm On: <span className="font-jp text-base text-[var(--color-text)]">{current.onyomi.join(' · ')}</span></p>}
              {!!current.kunyomi?.length && <p>Âm Kun: <span className="font-jp text-base text-[var(--color-text)]">{current.kunyomi.join(' · ')}</span></p>}
            </div> : null}
          </div>
          <div className="mt-7 border-t border-[var(--color-border)] pt-5">
            <h3 className="lib-label mb-1">Từ ghép và cách đọc trong ngữ cảnh</h3>
            {current.vocabulary.length ? <>
              <div className="divide-y divide-[var(--color-border)]">
                {current.vocabulary.slice(0, 3).map((word, i) => <WordRow key={i} word={word}/>)}
              </div>
              {current.vocabulary.length > 3 && <details className="mt-3 border-t border-[var(--color-border)] pt-3">
                <summary className="hit cursor-pointer text-sm font-semibold text-[var(--color-kanji)]">Xem thêm {current.vocabulary.length - 3} từ</summary>
                <div className="divide-y divide-[var(--color-border)]">{current.vocabulary.slice(3).map((word, i) => <WordRow key={i} word={word}/>)}</div>
              </details>}
            </> : <p className="text-sm text-[var(--color-text-secondary)]">Chưa có từ ghép trong dữ liệu.</p>}
          </div>
        </section>
        </DetailPane>
      </div>}
  </div>;
}

function WordRow({ word }: { word: KanjiItem['vocabulary'][number] }) {
  return <div className="grid gap-1 py-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] sm:gap-4">
    <div className="min-w-0"><p className="font-jp-serif break-words text-lg text-[var(--color-text)]">{word.word}</p><p className="font-jp text-sm text-[var(--color-text-secondary)]">{word.reading}</p>{word.hanViet && <p className="break-words text-xs font-medium text-[var(--color-kanji)]">Hán Việt: {word.hanViet}</p>}</div>
    <p className="self-center break-words text-sm text-[var(--color-text-secondary)]">{word.meaning}</p>
  </div>;
}
