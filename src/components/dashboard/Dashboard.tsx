import { useEffect, useMemo, useState, useSyncExternalStore, type CSSProperties } from 'react';
import { useApp, useLearningStorage } from '@/hooks/useApp';
import { useAuth } from '@/hooks/useAuth';
import { formatDate } from '@/lib/srs';
import { hasLegacyLearningData } from '@/lib/storage';
import { estimateMinutes, pageComplete, planSession, sessionLevel, sessionSize, type PageItem } from '@/lib/dailySession';
import { TARGET_LEVEL_KEY } from '@/lib/targetLevel';
import { Manuscript } from '@/components/manuscript/Manuscript';
import InkRidges from '@/components/ui/ink-ridges';
import { KANA_ROWS } from '@/components/kana/kanaData';
import { doneSentence, greeting, loadTodaySummary, planSentence, recentPages, slimDecks, todayWord, wordOfDay, type RecentPage, type TodaySummary } from './todayData';
import './dashboard.css';

const LEVEL_CHOICES = [
  { id: 'kana', label: 'Chưa biết chữ nào', short: 'Kana', hint: 'Bắt đầu từ kana', note: 'Chưa biết chữ nào, bắt đầu từ hiragana.' },
  { id: 'N5', label: 'N5', short: 'N5', hint: 'Đã thuộc bảng chữ', note: 'Đã thuộc bảng chữ cái, bắt đầu từ N5.' },
  { id: 'N4', label: 'N4', short: 'N4', hint: 'Xong sơ cấp đầu', note: 'Đã xong sơ cấp đầu (N5).' },
  { id: 'N3', label: 'N3', short: 'N3', hint: 'Trung cấp', note: 'Trung cấp, đã xong N4.' },
  { id: 'N2', label: 'N2', short: 'N2', hint: 'Trên trung cấp', note: 'Trên trung cấp, đã xong N3.' },
] as const;
type Choice = typeof LEVEL_CHOICES[number]['id'];
const DAILY = [10, 20, 30];

const KANA_PAGE: PageItem[] = KANA_ROWS.flatMap(row => row.hira).filter(Boolean)
  .map(char => ({ key: `kana:${char}`, id: char, kind: 'vocabulary', front: char, state: 'new' }));

const PHONE = '(max-width: 639px)';
const usePhone = () => useSyncExternalStore(
  notify => { const query = matchMedia(PHONE); query.addEventListener('change', notify); return () => query.removeEventListener('change', notify); },
  () => matchMedia(PHONE).matches);

export function Dashboard() {
  const { getStudyDays, calculateStreak, getJSON, setJSON } = useLearningStorage();
  const { srsCards, setCurrentPage, selectSearchResult, settings, updateSettings, learningSync } = useApp();
  const { draft, user, requestAuth } = useAuth();
  const phone = usePhone();
  const now = new Date();
  const todayKey = formatDate(now);
  const day = useMemo(() => new Date(`${todayKey}T00:00:00`), [todayKey]);
  const studyDays = useMemo(() => getStudyDays(), [getStudyDays, srsCards]);
  const today = studyDays.find(entry => entry.date === todayKey);
  const reviewed = today?.cardsReviewed ?? 0;
  const legacy = useMemo(() => hasLegacyLearningData(), []);
  const storedLevel = getJSON<string | null>(TARGET_LEVEL_KEY, null);
  // A signed-in account may hold progress this device has not received, so only a finished sync proves it is new.
  const firstRun = !storedLevel && !studyDays.length && !srsCards.some(card => card.state !== 'new') && (!user || learningSync.status === 'saved');
  // The choices need the room on a phone, so the first-run sheet is shorter there.
  const rows = phone && firstRun ? 8 : 10;

  const [summary, setSummary] = useState<TodaySummary | null>(null);
  useEffect(() => { let live = true; loadTodaySummary().then(s => { if (live) setSummary(s); }).catch(() => {}); return () => { live = false; }; }, []);
  const decks = useMemo(() => summary ? slimDecks(summary) : null, [summary]);
  const word = useMemo(() => { const pick = summary ? wordOfDay(summary.words, day) : null; return pick ? todayWord(pick) : null; }, [summary, day]);

  const [choice, setChoice] = useState<Choice>('N5');
  const [daily, setDaily] = useState(20);

  const plan = decks && planSession({
    decks, now,
    srsCards: firstRun ? [] : srsCards,
    level: firstRun ? (choice === 'kana' ? 'N5' : choice) : sessionLevel(storedLevel, srsCards, decks),
    size: firstRun ? daily : sessionSize(settings.dailyGoal, reviewed),
    dailyNewLimit: firstRun ? daily : settings.srsDailyNewLimit,
  });
  const nothingLeft = Boolean(plan && !plan.due && !plan.fresh);
  const complete = !firstRun && pageComplete(settings.dailyGoal, reviewed, nothingLeft);
  const empty = !firstRun && !complete && nothingLeft && !plan!.done;
  const items = firstRun && choice === 'kana' ? KANA_PAGE
    : !plan ? [] : complete ? plan.items.filter(item => item.state === 'done') : plan.items;
  const done = items.filter(item => item.state === 'done').length;

  const start = () => {
    if (firstRun) {
      setJSON(TARGET_LEVEL_KEY, choice === 'kana' ? 'N5' : choice);
      updateSettings({ dailyGoal: daily, srsDailyNewLimit: daily });
    }
    setCurrentPage(firstRun && choice === 'kana' ? 'kana' : 'session');
  };

  const sentence = firstRun ? ''
    : complete ? doneSentence(reviewed, today?.timeSpent ?? 0)
    : empty ? 'Hôm nay không còn thẻ đến hạn hay thẻ mới.'
    : plan ? planSentence(plan, estimateMinutes(plan.due + plan.fresh, studyDays)) : '';
  const toLibrary = empty || (complete && nothingLeft);

  const name = user?.displayName?.trim().split(/\s+/).at(-1);
  const streak = calculateStreak().current;
  const pages = recentPages(studyDays, settings.dailyGoal, day);

  return <div className={`today${firstRun ? ' is-first' : ''}`}>
    <header className="today-head">
      <div>
        <h1 className="study-title">{firstRun ? 'Bạn bắt đầu từ đâu?' : `${greeting(now.getHours())}${name ? `, ${name}` : ''}.`}</h1>
        {!firstRun && <p className="today-date">{new Intl.DateTimeFormat('vi-VN', { weekday: 'long', day: 'numeric', month: 'long' }).format(now)}</p>}
      </div>
      {!firstRun && streak > 0 && <p className="today-streak">Chuỗi {streak} ngày</p>}
      {firstRun && !user && <p className="today-account">Đã có tài khoản? <button className="today-link hit" onClick={() => requestAuth()}>Đăng nhập</button></p>}
    </header>

    {firstRun && <div className="today-choices">
      <fieldset className="today-levels">
        <legend>Trình độ</legend>
        <div>{LEVEL_CHOICES.map(level => <label key={level.id}>
          <input type="radio" name="level" aria-label={`${level.label}. ${level.note}`} checked={choice === level.id} onChange={() => setChoice(level.id)}/>
          <strong>{phone ? level.short : level.label}</strong>{!phone && <span>{level.hint}</span>}
        </label>)}</div>
        {phone && <p className="today-note">{LEVEL_CHOICES.find(level => level.id === choice)!.note}</p>}
      </fieldset>
      <fieldset className="today-daily">
        <legend>Mỗi ngày</legend>
        <div>{DAILY.map(count => <label key={count}>
          <input type="radio" name="daily" checked={daily === count} onChange={() => setDaily(count)}/>
          <strong>{count} thẻ</strong><span>khoảng {estimateMinutes(count, [])} phút</span>
        </label>)}</div>
      </fieldset>
    </div>}

    <Manuscript key={firstRun ? choice : 'today'} className="today-sheet" rows={rows} steady items={items} sealed={complete}
      label={firstRun ? `Xem trước trang đầu tiên: ${choice === 'kana' ? 'bảng chữ hiragana' : `từ cấp ${choice}`}`
        : `Trang hôm nay: ${done} trong ${items.length} thẻ đã học`}/>

    <div className="today-actions">
      <button className={`study-button today-cta${complete || toLibrary ? '' : ' study-button-primary'}`}
        onClick={toLibrary ? () => setCurrentPage('library') : start}>
        {firstRun ? 'Viết trang đầu tiên' : toLibrary ? 'Mở thư viện' : complete ? 'Học thêm' : reviewed ? 'Học tiếp' : 'Bắt đầu buổi học'}
      </button>
      {!firstRun && <p>{sentence}</p>}
    </div>

    {draft && <p className="today-notice">Bộ thẻ đang tạo vẫn được lưu. <button className="today-link hit" onClick={() => setCurrentPage('flashcards')}>Tiếp tục</button></p>}
    {legacy && <p className="today-notice" role="note">Dữ liệu cũ vẫn an toàn. <button className="today-link hit" onClick={() => setCurrentPage('settings')}>Kiểm tra</button></p>}

    {pages.some(page => page.fill > 0) && <RecentPages pages={pages} onProgress={() => setCurrentPage('progress')}/>}

    {!firstRun && <InkRidges className="today-band" horizon={0.24} sunPosition={[0.82, 0.7]} birdsEvery={20}>
      <section className="today-word" aria-labelledby="today-word-title">
        <h2 id="today-word-title">Từ của hôm nay</h2>
        {word && <div className="today-word-body">
          <p className="today-word-ja" lang="ja">{word.tu}</p>
          <div>
            <p className="today-word-reading" lang="ja">{word.phien_am}</p>
            <p className="today-word-meaning">{word.han_viet && <span>{word.han_viet}</span>}{word.nghia[0]}</p>
            <button className="today-link hit" onClick={() => selectSearchResult({ type: 'vocabulary', id: word.id })}>Mở trong thư viện</button>
          </div>
        </div>}
      </section>
    </InkRidges>}
  </div>;
}

/** The last two weeks as small sheets, inked from the right in proportion to the daily goal. */
function RecentPages({ pages, onProgress }: { pages: RecentPage[]; onProgress: () => void }) {
  // Today sits at the right end, so a narrow screen opens scrolled there.
  const toEnd = (node: HTMLOListElement | null) => { if (node) node.scrollLeft = node.scrollWidth; };
  return <section className="today-recent" aria-labelledby="today-recent-title">
    <header>
      <h2 id="today-recent-title">Những trang trước</h2>
      <button className="today-link hit" onClick={onProgress}>Xem tiến độ</button>
    </header>
    <ol ref={toEnd} tabIndex={0} aria-labelledby="today-recent-title">
      {pages.map(page => <li key={page.date}>
        <div className="today-mini" aria-hidden="true">
          {[0, 1, 2, 3, 4].map(column => <i key={column} style={{ '--h': Math.min(1, Math.max(0, page.fill * 5 - column)) } as CSSProperties}/>)}
          {page.complete && <b lang="ja">済</b>}
        </div>
        <span aria-hidden="true">{page.label}</span>
        <span className="sr-only">{page.text}</span>
      </li>)}
    </ol>
  </section>;
}
