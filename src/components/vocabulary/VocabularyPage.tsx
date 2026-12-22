import { startLevel, TARGET_LEVEL_KEY } from '@/lib/targetLevel';
import { Fragment, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Bookmark, BookmarkCheck, Volume2 } from '@/components/ui/icons';
import { useApp } from '@/hooks/useApp';
import type { VocabItem } from '@/types';
import { speak } from '@/components/kana/kanaSpeech';
import { StudySession } from '@/components/flashcard/LazyStudySession';
import { vocabularyCard } from '@/lib/cards';
import { EmptyState, PageHeading } from '@/components/ui/StudyUI';
import { DetailPane, LearnDot, LevelHeading, LibraryFilters } from '@/components/library/LibraryParts';
import { countStates, learnStates, stateOf, type LearnState } from '@/lib/learnState';
import { useWide } from '@/hooks/useWide';
import { byLevel } from '@/components/library/byLevel';

export function VocabularyPage() {
  const { vocabulary, isBookmarked, toggleBookmark, navigationTarget, clearNavigationTarget, srsCards, storage } = useApp();
  const wide = useWide();
  const [sheetOpen, setSheetOpen] = useState(false);
  const [learn, setLearn] = useState<LearnState | 'all'>('all');
  const states = useMemo(() => learnStates(srsCards, 'vocabulary'), [srsCards]);
  // Links can carry ?q= so the page opens already filtered.
  const [query, setQuery] = useState(() => new URLSearchParams(location.search).get('q') ?? '');
  const [level, setLevel] = useState<'all' | 'N5' | 'N4' | 'N3'>(() => startLevel(storage.getJSON(TARGET_LEVEL_KEY, 'all'), ['N5', 'N4', 'N3'] as const));
  const [savedOnly, setSavedOnly] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [visibleCount, setVisibleCount] = useState(80);
  const [focusMode, setFocusMode] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (navigationTarget?.type !== 'vocabulary') return;
    const target = vocabulary.find(item => item.id === navigationTarget.id);
    setQuery(target?.tu ?? '');
    setLevel('all');
    setSavedOnly(false);
    setSelectedId(navigationTarget.id);
    setVisibleCount(80);
    clearNavigationTarget();
    setSheetOpen(true);
  }, [navigationTarget, vocabulary, clearNavigationTarget]);

  const ordered = useMemo(() => byLevel(vocabulary), [vocabulary]);
  const matching = useMemo(() => ordered.filter(item => {
    const text = [item.tu, item.phien_am, item.meaning, item.han_viet ?? ''].join(' ').toLowerCase();
    return (level === 'all' || item.level === level) && (!savedOnly || isBookmarked(item.id)) && (!query.trim() || text.includes(query.trim().toLowerCase()));
  }), [ordered, level, savedOnly, query, isBookmarked]);
  const counts = useMemo(() => countStates(matching.map(item => item.id), states), [matching, states]);
  const filtered = useMemo(() => learn === 'all' ? matching : matching.filter(item => stateOf(states, item.id) === learn), [matching, learn, states]);
  const current = filtered.find(item => item.id === selectedId) ?? filtered[0];
  const focusIndex = current ? filtered.findIndex(item => item.id === current.id) : 0;
  const select = useCallback((id: string) => {
    setSelectedId(id);
    const index = filtered.findIndex(item => item.id === id);
    if (index >= visibleCount) setVisibleCount(index + 1);
  }, [filtered, visibleCount]);
  const changeFilter = (change: () => void) => { change(); setSelectedId(null); setVisibleCount(80); };

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if (focusMode || sheetOpen || event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement || event.target instanceof HTMLButtonElement) return;
      if (event.key === '/' || (event.key.toLowerCase() === 'k' && (event.ctrlKey || event.metaKey))) { event.preventDefault(); searchRef.current?.focus(); }
      if (!current) return;
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        const next = Math.max(0, Math.min(filtered.length - 1, focusIndex + (event.key === 'ArrowDown' ? 1 : -1)));
        select(filtered[next].id);
      }
      if (event.key.toLowerCase() === 'b') toggleBookmark(current.id, 'vocabulary');
      if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); setFocusMode(true); }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [focusMode, sheetOpen, current, filtered, focusIndex, toggleBookmark, select]);

  if (focusMode && current) return <StudySession cards={filtered.map((item, index) => vocabularyCard(item, `library-vocab-${level}`, index))} deckName={`Từ vựng · ${level === 'all' ? 'Tất cả' : level}`} initialIndex={focusIndex} mode="flashcards" onExit={() => setFocusMode(false)} />;

  const perLevel = level === 'all' ? filtered.reduce<Record<string, number>>((out, item) => ({ ...out, [item.level]: (out[item.level] ?? 0) + 1 }), {}) : null;
  const shown = filtered.slice(0, visibleCount);

  return <div className="study-page lib-page">
    <PageHeading title="Từ vựng" subtitle={filtered.length === vocabulary.length ? `${vocabulary.length.toLocaleString('vi-VN')} từ` : `${filtered.length.toLocaleString('vi-VN')} / ${vocabulary.length.toLocaleString('vi-VN')} từ`} />
    <LibraryFilters searchRef={searchRef} searchLabel="Tìm từ vựng" placeholder="Tìm từ, nghĩa"
      query={query} onQuery={next => changeFilter(() => setQuery(next))}
      levels={[{ value: 'all', label: 'Tất cả' }, { value: 'N5', label: 'N5' }, { value: 'N4', label: 'N4' }, { value: 'N3', label: 'N3' }]} level={level} onLevel={next => changeFilter(() => setLevel(next))}
      savedOnly={savedOnly} onSaved={next => changeFilter(() => setSavedOnly(next))}
      learn={learn} counts={counts} onLearn={next => changeFilter(() => setLearn(next))}
      action={<button className="study-button shrink-0" disabled={!current} onClick={() => setFocusMode(true)}>Học bằng thẻ</button>} />
    {!filtered.length ? <EmptyState title="Chưa có từ phù hợp" detail="Thử từ khóa khác hoặc bỏ bộ lọc." action={<button className="study-button" onClick={() => { setQuery(''); setLevel('all'); setSavedOnly(false); setLearn('all'); }}>Xem tất cả</button>} /> :
      <div className="lib-split">
        <div className="lib-list">
          {shown.map((item, index) => <Fragment key={item.id}>
            {perLevel && item.level !== shown[index - 1]?.level && <LevelHeading level={item.level} count={perLevel[item.level]} unit="từ"/>}
            <button onClick={() => { select(item.id); setSheetOpen(true); }} aria-pressed={wide && current.id === item.id} className="lib-row lib-row-word focus-ring">
              <span className="min-w-0">
                <span className="lib-word" lang="ja">{item.tu}</span>
                {item.phien_am !== item.tu && <span className="lib-reading" lang="ja">{item.phien_am}</span>}
              </span>
              <span className="min-w-0">
                <span className="lib-meaning">{item.meaning}</span>
                {item.han_viet && <span className="lib-hanviet">{item.han_viet}</span>}
              </span>
              <LearnDot state={stateOf(states, item.id)}/>
            </button>
          </Fragment>)}
          {visibleCount < filtered.length && <button className="study-button m-3" onClick={() => setVisibleCount(Math.min(filtered.length, visibleCount + 80))}>Xem thêm {Math.min(80, filtered.length - visibleCount)} từ</button>}
        </div>
        <DetailPane wide={wide} open={sheetOpen} title={current.tu} onClose={() => setSheetOpen(false)}>
          <div className="min-w-0 lg:sticky lg:top-6"><VocabDetail item={current} bookmarked={isBookmarked(current.id)} onBookmark={() => toggleBookmark(current.id, 'vocabulary')} onStudy={() => { setSheetOpen(false); setFocusMode(true); }} /></div>
        </DetailPane>
      </div>}
  </div>;
}

function VocabDetail({ item, bookmarked, onBookmark, onStudy }: { item: VocabItem; bookmarked: boolean; onBookmark: () => void; onStudy: () => void }) {
  return <section className="study-panel lib-detail min-w-0" aria-label={'Chi tiết từ ' + item.tu}>
    <div className="flex items-start justify-between gap-4">
      <p className="lib-label">Từ vựng · {item.level}</p>
      <div className="flex shrink-0 gap-2">
        <button className="study-button !px-3" aria-label="Nghe phát âm" onClick={() => speak(item.tu, 0.9)}><Volume2 size={19}/></button>
        <button className="study-button !px-3" aria-label={bookmarked ? 'Bỏ lưu từ' : 'Lưu từ'} onClick={onBookmark}>{bookmarked ? <BookmarkCheck size={19} className="stamp-pop"/> : <Bookmark size={19}/>}</button>
      </div>
    </div>
    <h2 className="lib-detail-word" lang="ja">{item.tu}</h2>
    <p className="font-jp mt-1 break-words text-lg text-[var(--color-text-secondary)]">{item.phien_am}</p>
    <div className="mt-6 border-t border-[var(--color-border)] pt-5">
      {item.nghia.map((meaning, i) => <p key={i} className="break-words text-xl font-semibold leading-relaxed text-[var(--color-text)]">{item.nghia.length > 1 ? (i + 1) + '. ' : ''}{meaning}</p>)}
      <p className="mt-2 text-sm text-[var(--color-text-secondary)]">{[item.han_viet && `Hán Việt: ${item.han_viet}`, ...(item.loai_tu ?? [])].filter(Boolean).join(' · ')}</p>
    </div>
    {item.dong_tu && <DetailSection title="Thông tin động từ">
      {item.dong_tu.nhom && <p className="study-copy">Nhóm {item.dong_tu.nhom}</p>}
      {item.dong_tu.tu_tha && <p className="study-copy">{item.dong_tu.tu_tha}</p>}
      {item.dong_tu.tro_tu_goi_y.length > 0 && <p className="study-copy">Trợ từ: {item.dong_tu.tro_tu_goi_y.join(', ')}</p>}
      {item.dong_tu.cap_tuong_ung.map((pair, i) => <p key={i} className="study-copy"><span className="font-jp">{pair.tu} ({pair.phien_am})</span> · {pair.quan_he}</p>)}
    </DetailSection>}
    {item.cach_doc_khac.length > 0 && <DetailSection title="Cách đọc khác">{item.cach_doc_khac.map((reading, i) => <p key={i} className="study-copy mb-2"><span className="font-jp">{reading.phien_am}</span> · {reading.nghia.join(', ')}{reading.sac_thai && ' · ' + reading.sac_thai}</p>)}</DetailSection>}
    {item.bien_the.length > 0 && <DetailSection title="Biến thể">{item.bien_the.map((variant, i) => <p key={i} className="study-copy mb-2"><span className="font-jp">{variant.tu} ({variant.phien_am})</span>{variant.ghi_chu && ' · ' + variant.ghi_chu}</p>)}</DetailSection>}
    {item.tu_lien_quan.length > 0 && <DetailSection title={'Từ liên quan (' + item.tu_lien_quan.length + ')'}>{item.tu_lien_quan.map((related, i) => <p key={i} className="study-copy mb-2"><span className="font-jp">{related.tu} ({related.phien_am})</span> · {Array.isArray(related.nghia) ? related.nghia.join(', ') : related.nghia}</p>)}</DetailSection>}
    {item.ghi_chu && <DetailSection title="Ghi chú"><p className="study-copy whitespace-pre-wrap">{item.ghi_chu}</p></DetailSection>}
    <button className="study-button study-button-primary mt-6 w-full" onClick={onStudy}>Học từ này</button>
  </section>;
}

function DetailSection({ title, children }: { title: string; children: ReactNode }) {
  return <details className="mt-5 border-t border-[var(--color-border)] pt-4"><summary className="hit cursor-pointer text-sm font-semibold text-[var(--color-text)]">{title}</summary><div className="mt-3">{children}</div></details>;
}
