import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight } from '@/components/ui/icons';
import { PageHeading } from '@/components/ui/StudyUI';
import { useApp, useLearningStorage } from '@/hooks/useApp';
import { KANA_PROGRESS_KEY, KANA_TOTAL, kanaLearned, type KanaProgress } from '@/components/kana/kanaProgress';
import type { DeckType } from '@/types';
import { isPathEnabled } from '@/modules/registry';
import './library.css';

type Stage = { to: string; glyph: string; name: string; about: string; unit?: string; done?: number; total?: number; tracked?: boolean };
type Status = 'loading' | 'new' | 'started' | 'complete' | 'practice';

const statusOf = (s: Stage): Status => {
  if (!s.tracked) return 'practice';
  if (!s.total) return 'loading'; // totals arrive with the library; until then there is nothing to show
  return s.done! >= s.total ? 'complete' : s.done! > 0 ? 'started' : 'new';
};

/** Top to bottom is the order to learn in: characters, then words, then how they join, then the writing. */
export function LibraryHome() {
  const { vocabulary, kanji, grammar, srsCards, loading, ensureLibrary } = useApp();
  const storage = useLearningStorage();
  const [kana, setKana] = useState<KanaProgress>({});

  useEffect(ensureLibrary, [ensureLibrary]);
  useEffect(() => setKana(storage.getJSON<KanaProgress>(KANA_PROGRESS_KEY, {})), [storage]);

  const studied = (type: DeckType) => srsCards.filter(card => card.deckType === type && card.state !== 'new').length;
  const stages: Stage[] = [
    { to: '/library/kana', glyph: '仮', name: 'Bảng chữ cái', about: 'Hiragana và Katakana: cách đọc, mẹo nhớ mặt chữ, thứ tự nét viết.', unit: 'chữ', done: kanaLearned(kana), total: KANA_TOTAL, tracked: true },
    { to: '/library/vocabulary', glyph: '語', name: 'Từ vựng', about: 'Từ mới theo cấp độ, kèm cách đọc, Hán Việt và ví dụ.', unit: 'từ', done: studied('vocabulary'), total: vocabulary.length, tracked: true },
    { to: '/library/grammar', glyph: '文', name: 'Ngữ pháp', about: 'Mẫu câu có ví dụ, so sánh và những chỗ dễ nhầm.', unit: 'mẫu câu', done: studied('grammar'), total: grammar.length, tracked: true },
    { to: '/library/kanji', glyph: '漢', name: 'Kanji', about: 'Chữ Hán theo cấp độ: âm on, âm kun và từ ghép thường gặp.', unit: 'chữ', done: studied('kanji'), total: kanji.length, tracked: true },
    { to: '/library/listening', glyph: '聴', name: 'Luyện nghe', about: 'Nghe podcast và bài nghe JLPT, có câu hỏi và giải thích đáp án.' },
    { to: '/library/exam', glyph: '試', name: 'Đề thi JLPT', about: 'Đề thật có đồng hồ đếm ngược, chấm điểm tự động.' },
    { to: '/quiz', glyph: '問', name: 'Trắc nghiệm', about: 'Kiểm tra nhanh từ vựng, kanji và ngữ pháp.' },
    { to: '/lessons', glyph: '講', name: 'Bài giảng ngữ pháp', about: 'Học ngữ pháp theo từng bài, có giải thích.' },
  ];

  const open = stages.filter(s => isPathEnabled(s.to));
  const path = open.filter(s => s.tracked);
  const practice = open.filter(s => !s.tracked);
  const current = path.find(s => statusOf(s) !== 'complete') ?? path[path.length - 1];
  const cta = { new: 'Bắt đầu học', started: 'Học tiếp', loading: 'Mở chặng này', practice: 'Vào luyện tập', complete: 'Ôn lại' }[current ? statusOf(current) : 'loading'];

  return <div className="study-page lib-page">
    <PageHeading title="Thư viện" subtitle="Đi từ chữ cái đến chữ Hán. Học lần lượt từ trên xuống." />

    <ol className="lib-route" aria-label="Lộ trình">
      {path.map(stage => {
        const isCurrent = stage === current;
        const body = <>
          <span className="lib-glyph" lang="ja" aria-hidden="true">{stage.glyph}</span>
          <span className="lib-route-text">
            <span className="lib-route-name">{stage.name}{statusOf(stage) === 'complete' && <small>Đã xong</small>}</span>
            <span className="lib-route-about">{stage.about}</span>
          </span>
          <span className="lib-route-side">
            {stage.total ? <span className="lib-route-progress">
              <Meter value={Math.min(100, (stage.done! / stage.total) * 100)} />
              <span>{stage.done!.toLocaleString('vi-VN')} / {stage.total.toLocaleString('vi-VN')} {stage.unit}</span>
            </span> : <span className="lib-route-progress">{loading ? 'Đang tải…' : ''}</span>}
            {isCurrent && <Link to={stage.to} className="study-button study-button-primary w-full">{cta}</Link>}
          </span>
        </>;
        return <li key={stage.to} aria-current={isCurrent ? 'step' : undefined}>
          {isCurrent ? <div className="lib-route-row lib-route-current">{body}</div>
            : <Link to={stage.to} className="lib-route-row focus-ring">{body}<ChevronRight size={18} className="lib-route-go" /></Link>}
        </li>;
      })}
    </ol>

    <section aria-labelledby="lib-practice">
      <h2 id="lib-practice" className="mb-2 text-lg font-semibold text-[var(--color-text)]">Luyện tập</h2>
      <ul className="lib-route lib-route-practice">
        {practice.map(stage => <li key={stage.to}>
          <Link to={stage.to} className="lib-route-row focus-ring">
            <span className="lib-glyph" lang="ja" aria-hidden="true">{stage.glyph}</span>
            <span className="lib-route-text">
              <span className="lib-route-name">{stage.name}</span>
              <span className="lib-route-about">{stage.about}</span>
            </span>
            <ChevronRight size={18} className="lib-route-go" />
          </Link>
        </li>)}
      </ul>
    </section>
  </div>;
}

function Meter({ value }: { value: number }) {
  return <span aria-hidden="true" className="lib-meter"><span style={{ width: `${value}%` }} /></span>;
}
