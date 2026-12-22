import { useMemo } from 'react';
import { ChevronRight, Trash2 } from '@/components/ui/icons';
import { useApp } from '@/hooks/useApp';
import { EmptyState, PageHeading } from '@/components/ui/StudyUI';
import type { Bookmark } from '@/types';
import '@/components/library/library.css';

const labels: Record<Bookmark['itemType'], string> = { vocabulary: 'Từ vựng', grammar: 'Ngữ pháp', kanji: 'Kanji' };
export function BookmarksPage() {
  const { bookmarks, vocabulary, grammar, kanji, toggleBookmark, selectSearchResult, setCurrentPage } = useApp();
  const items = useMemo(() => bookmarks.map(bookmark => {
    const item = bookmark.itemType === 'vocabulary' ? vocabulary.find(value => value.id === bookmark.itemId)
      : bookmark.itemType === 'grammar' ? grammar.find(value => value.id === bookmark.itemId)
      : kanji.find(value => value.id === bookmark.itemId);
    return { ...bookmark, title: item ? ('tu' in item ? item.tu : 'pattern' in item ? item.pattern : item.kanji) : bookmark.itemId,
      detail: item ? ('meaning' in item ? item.meaning : item.hanViet) : '' };
  }), [bookmarks, vocabulary, grammar, kanji]);
  return <div className="study-page lib-page">
    <PageHeading title="Đã lưu" subtitle={bookmarks.length.toLocaleString('vi-VN') + ' mục để học lại'} />
    {!items.length ? <EmptyState art="crane" title="Chưa lưu mục nào" detail="Chạm biểu tượng dấu trang khi học từ vựng, ngữ pháp hoặc kanji." action={<button className="study-button study-button-primary" onClick={() => setCurrentPage('vocabulary')}>Khám phá từ vựng</button>} /> :
      <ul className="lib-list">
        {items.map(item => <li key={item.itemType + item.itemId} className="flex min-w-0 items-center gap-2 border-b border-[var(--color-border)] py-3">
          <button className="min-w-0 flex-1 px-3 text-left focus-ring" onClick={() => selectSearchResult({ id: item.itemId, type: item.itemType })}>
            <span className="lib-word block break-words" lang="ja">{item.title}</span>
            <span className="line-clamp-2 break-words text-sm text-[var(--color-text-secondary)]">{item.detail}</span>
            <span className="lib-label block">{labels[item.itemType]}</span>
          </button>
          <button className="study-button shrink-0 !border-transparent !px-3" aria-label={'Mở ' + item.title} onClick={() => selectSearchResult({ id: item.itemId, type: item.itemType })}><ChevronRight size={18}/></button>
          <button className="study-button shrink-0 !border-transparent !px-3" aria-label={'Bỏ lưu ' + item.title} onClick={() => toggleBookmark(item.itemId, item.itemType)}><Trash2 size={18}/></button>
        </li>)}
      </ul>}
  </div>;
}
