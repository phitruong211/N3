import { useEffect, useMemo, useState, useSyncExternalStore, type CSSProperties } from 'react';
import { useApp, useLearningStorage } from '@/hooks/useApp';
import { useAuth } from '@/hooks/useAuth';
import { formatDate } from '@/lib/srs';
import { hasLegacyLearningData } from '@/lib/storage';
import { estimateMinutes, pageComplete, planSession, sessionLevel, sessionSize, type PageItem } from '@/lib/dailySession';
import { TARGET_LEVEL_KEY } from '@/lib/targetLevel';
import { EXAM_GOAL_KEY, readExamGoal } from '@/lib/examGoal';
import { goalFor, isReturning, pagePlace, SHORT_DAY_KEY, SHORT_GOAL } from '@/lib/notebook';
import { useFullPages } from '@/components/notebook/useFullPages';
import { ExamGoal } from './ExamGoal';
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

  // Away for a few days: offer a short page, and say nothing about what piled up.
  const returning = !firstRun && isReturning(studyDays, todayKey);
  const shortGoal = Math.min(SHORT_GOAL, settings.dailyGoal);
  const goal = returning ? shortGoal : goalFor(todayKey, getJSON<string | null>(SHORT_DAY_KEY, null), settings.dailyGoal);
  const [, setGoalSaved] = useState(0);

  const [choice, setChoice] = useState<Choice>('N5');
  const [daily, setDaily] = useState(20);

  const studyLevel = decks ? sessionLevel(storedLevel, srsCards, decks) : null;
  const plan = decks && planSession({
    decks, now,
    srsCards: firstRun ? [] : srsCards,
    level: firstRun ? (choice === 'kana' ? 'N5' : choice) : studyLevel!,
    size: firstRun ? daily : sessionSize(goal, reviewed),
    dailyNewLimit: firstRun ? daily : settings.srsDailyNewLimit,
  });
  const nothingLeft = Boolean(plan && !plan.due && !plan.fresh);
  const complete = !firstRun && pageComplete(goal, reviewed, nothingLeft);
  const empty = !firstRun && !complete && nothingLeft && !plan!.done;
  const items = firstRun && choice === 'kana' ? KANA_PAGE
    : !plan ? [] : complete ? plan.items.filter(item => item.state === 'done') : plan.items;
  const done = items.filter(item => item.state === 'done').length;
  // Until the plan is in, "nothing left" is unknown, so today's stamp is left as recorded.
  const full = useFullPages(todayKey, settings.dailyGoal, firstRun ? false : complete || (plan ? false : null), !firstRun && Boolean(plan));
  const total = full.length;
  const gentle = returning && !empty;
  const short = plan ? Math.min(shortGoal, plan.due + plan.fresh) || shortGoal : shortGoal;

  const start = () => {
    if (!firstRun) setJSON(SHORT_DAY_KEY, gentle ? todayKey : getJSON<string | null>(SHORT_DAY_KEY, null));
    if (firstRun) {
      setJSON(TARGET_LEVEL_KEY, choice === 'kana' ? 'N5' : choice);
      updateSettings({ dailyGoal: daily, srsDailyNewLimit: daily });
    }
    setCurrentPage(firstRun && choice === 'kana' ? 'kana' : 'session');
  };

  const startFull = () => { setJSON(SHORT_DAY_KEY, null); setCurrentPage('session'); };

  const sentence = firstRun ? ''
    : gentle ? `Hôm nay viết ${short} thẻ là kín trang.${total ? ` ${total} trang bạn đã viết vẫn ở đây.` : ''}`
    : complete ? doneSentence(reviewed, today?.timeSpent ?? 0)
    : empty ? 'Hôm nay không còn thẻ đến hạn hay thẻ mới.'
    : plan ? planSentence(plan, estimateMinutes(plan.due + plan.fresh, studyDays)) : '';
  const toLibrary = empty || (complete && nothingLeft);

  const name = user?.displayName?.trim().split(/\s+/).at(-1);
  const streak = calculateStreak().current;
  const pages = recentPages(studyDays, goal, day, 14, new Set(full));
  const place = total ? pagePlace(total) : null;
  const headNote = firstRun || gentle ? '' : streak >= 2 ? `Chuỗi ${streak} ngày` : total ? `${total} trang đã viết kín` : '';
  const examGoal = readExamGoal(getJSON<unknown>(EXAM_GOAL_KEY, null), now);
  const showExam = !firstRun && !gentle && decks && studyLevel && (examGoal || total > 0 || studyDays.filter(entry => entry.cardsReviewed > 0).length >= 3);

  return <div className={`today${firstRun ? ' is-first' : ''}`}>
    <header className="today-head">
      <div>
        <h1 className="study-title">{firstRun ? 'Bạn bắt đầu từ đâu?' : `${gentle ? 'Mừng bạn quay lại' : greeting(now.getHours())}${name ? `, ${name}` : ''}.`}</h1>
        {!firstRun && <p className="today-date">{new Intl.DateTimeFormat('vi-VN', { weekday: 'long', day: 'numeric', month: 'long' }).format(now)}</p>}
      </div>
      {headNote && <p className="today-streak">{headNote}</p>}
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
        {firstRun ? 'Viết trang đầu tiên' : gentle ? `Học ${short} thẻ` : toLibrary ? 'Mở thư viện' : complete ? 'Học thêm' : reviewed ? 'Học tiếp' : 'Bắt đầu buổi học'}
      </button>
      {!firstRun && <p>{sentence}</p>}
      {gentle && settings.dailyGoal > SHORT_GOAL && <button className="today-link hit today-full" onClick={startFull}>Học đủ {settings.dailyGoal} thẻ</button>}
    </div>

    {draft && <p className="today-notice">Bộ thẻ đang tạo vẫn được lưu. <button className="today-link hit" onClick={() => setCurrentPage('flashcards')}>Tiếp tục</button></p>}
    {legacy && <p className="today-notice" role="note">Dữ liệu cũ vẫn an toàn. <button className="today-link hit" onClick={() => setCurrentPage('settings')}>Kiểm tra</button></p>}

    {showExam && <ExamGoal goal={examGoal} decks={decks} srsCards={srsCards} from={studyLevel} studyDays={studyDays}
      planned={Math.min(settings.dailyGoal, settings.srsDailyNewLimit)} now={now}
      onChange={next => { setJSON(EXAM_GOAL_KEY, next); setGoalSaved(count => count + 1); }}/>}

    {pages.some(page => page.fill > 0) && <RecentPages pages={pages} book={place && `Quyển ${place.book}, trang ${place.page}/20`} onProgress={() => setCurrentPage('progress')}/>}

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
function RecentPages({ pages, book, onProgress }: { pages: RecentPage[]; book: string | null; onProgress: () => void }) {
  // Today sits at the right end, so a narrow screen opens scrolled there.
  const toEnd = (node: HTMLOListElement | null) => { if (node) node.scrollLeft = node.scrollWidth; };
  return <section className="today-recent" aria-labelledby="today-recent-title">
    <header>
      <div>
        <h2 id="today-recent-title">Những trang trước</h2>
        {book && <p>{book}</p>}
      </div>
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
