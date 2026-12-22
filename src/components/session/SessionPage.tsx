// "One page a day": study the planned words, check them, stamp the sheet.
import { useEffect, useMemo, useState } from 'react';
import { Volume2, X } from '@/components/ui/icons';
import { useApp } from '@/hooks/useApp';
import { StudySession } from '@/components/flashcard/LazyStudySession';
import { Manuscript, ManuscriptStrip } from '@/components/manuscript/Manuscript';
import { QuizSession } from '@/components/quiz/QuizPage';
import type { CardView } from '@/lib/cards';
import { layoutPage, pageComplete, planSession, sessionLevel, sessionSize, type PageItem } from '@/lib/dailySession';
import { buildBuiltInDecks } from '@/lib/deckCatalog';
import { generateCheck } from '@/lib/quiz';
import { formatDate } from '@/lib/srs';
import { TARGET_LEVEL_KEY } from '@/lib/targetLevel';
import { bookState, FULL_PAGES_KEY, goalFor, pagePlace, shortDate, BOOK_PAGES, SHORT_DAY_KEY } from '@/lib/notebook';
import { readSentence, type Sentence } from '@/lib/readSentence';
import { speak } from '@/components/kana/kanaSpeech';
import { Notebook } from '@/components/notebook/Notebook';
import { useFullPages } from '@/components/notebook/useFullPages';
import type { QuizQuestion } from '@/types';
import './session.css';

const STEPS = ['Học', 'Kiểm tra', 'Đóng dấu'];

function Steps({ step }: { step: number }) {
  return <ol className="session-steps" aria-label="Các bước của buổi học">
    {STEPS.map((name, i) => <li key={name} aria-current={i === step ? 'step' : undefined}>{name}</li>)}
  </ol>;
}

export function SessionPage() {
  const { vocabulary, kanji, grammar, n5Decks, srsCards, settings, storage, setCurrentPage, toggleBookmark, isBookmarked } = useApp();
  const todayActivity = () => storage.getStudyDays().find(day => day.date === formatDate(new Date()));

  const goalToday = () => goalFor(formatDate(new Date()), storage.getJSON<string | null>(SHORT_DAY_KEY, null), settings.dailyGoal);

  // Frozen on mount: answering changes srsCards, and the page must not reshuffle under the learner.
  const [init] = useState(() => {
    const decks = buildBuiltInDecks(vocabulary, kanji, grammar, n5Decks);
    const now = new Date();
    const today = todayActivity();
    const level = sessionLevel(storage.getJSON(TARGET_LEVEL_KEY, null), srsCards, decks);
    const plan = planSession({ decks, srsCards, level, size: sessionSize(goalToday(), today?.cardsReviewed ?? 0), dailyNewLimit: settings.srsDailyNewLimit, now });
    const cardFor = new Map(decks.flatMap(deck => deck.cards.map((card): [string, CardView] => [`${deck.kind}:${card.id}`, card])));
    // A page stamped before this session is not celebrated twice.
    const stampedBefore = storage.getJSON<string[]>(FULL_PAGES_KEY, []).includes(formatDate(now));
    return { decks, level, cardFor, stampedBefore, items: plan.items, startedAt: now.getTime(), timeBefore: today?.timeSpent ?? 0 };
  });
  const cardsOf = (list: PageItem[]) => list.filter(item => item.state !== 'done').map(item => init.cardFor.get(item.key)!);

  const [items, setItems] = useState(init.items);
  const [batch, setBatch] = useState(() => cardsOf(init.items));
  const [phase, setPhase] = useState<'study' | 'check' | 'end'>(() => batch.length ? 'study' : 'end');
  const [currentId, setCurrentId] = useState<string | null>(null);
  const [check, setCheck] = useState({ questions: [] as QuizQuestion[], startedAt: 0 });
  const [checked, setChecked] = useState<ReadonlySet<string>>(() => new Set());
  const [score, setScore] = useState({ correct: 0, total: 0, minutes: 0, missed: [] as QuizQuestion[] });
  const [stamped, setStamped] = useState(false);

  const progress = useMemo(() => new Map(srsCards.map(card => [`${card.deckType}:${card.cardId}`, card])), [srsCards]);
  const reviewedAt = (key: string) => Date.parse(progress.get(key)?.lastReviewedAt ?? '');
  // Read from the stored progress, so undo takes the ink back by itself.
  const answered = items.filter(item => reviewedAt(item.key) >= init.startedAt);
  const answeredKeys = new Set(answered.map(item => item.key));
  const page = items.map((item): PageItem => answeredKeys.has(item.key) ? { ...item, state: 'done' } : item);

  const leave = () => setCurrentPage('dashboard');

  function queueEmpty() {
    const unchecked = answered.filter(item => !checked.has(item.key));
    const questions = unchecked.length >= 4 ? generateCheck(unchecked, { vocabulary, kanji, grammar }, 10) : [];
    if (!questions.length) { setPhase('end'); return; }
    setChecked(new Set(answeredKeys));
    // A kana word is its own reading; showing it twice adds nothing.
    setCheck({ questions: questions.map(q => q.promptSub === q.prompt ? { ...q, promptSub: undefined } : q), startedAt: Date.now() });
    setPhase('check');
  }

  const announce = <p className="sr-only" role="status">{`Bước ${['study', 'check', 'end'].indexOf(phase) + 1}/3: ${STEPS[['study', 'check', 'end'].indexOf(phase)]}`}</p>;

  if (phase === 'study') return <>
    {announce}
    <StudySession cards={batch} deckName="Buổi học hôm nay" mode="anki" newLimit={Infinity}
      headerNote={<Steps step={0}/>}
      aside={<ManuscriptStrip items={page} currentKey={items.find(item => item.id === currentId)?.key}/>}
      onCurrentChange={setCurrentId}
      onQueueEmpty={queueEmpty}
      onExit={() => answered.length ? setPhase('end') : leave()}/>
  </>;

  if (phase === 'check') return <>
    {announce}
    <QuizSession questions={check.questions} exitLabel="Bỏ qua kiểm tra" onFinish={() => setPhase('end')}
      renderHeader={position => <header className="session-check-head">
        <button type="button" className="study-button session-check-skip" aria-label="Bỏ qua kiểm tra" onClick={() => setPhase('end')}><X size={17}/><span>Bỏ qua kiểm tra</span></button>
        <Steps step={1}/>
        <p><span className="sr-only">Câu </span>{position}</p>
      </header>}
      onDone={result => {
        setScore(total => ({
          correct: total.correct + result.correct, total: total.total + result.total,
          // Capped: a check left open in a background tab is not study time.
          minutes: total.minutes + Math.min((Date.now() - check.startedAt) / 60000, result.total / 2),
          missed: [...total.missed, ...result.missed],
        }));
        setPhase('end');
      }}/>
  </>;

  return <>
    {announce}
    <EndScreen
      page={page} answered={answered} progress={progress} score={score}
      minutes={Math.max(1, Math.round((todayActivity()?.timeSpent ?? 0) - init.timeBefore + score.minutes))}
      goal={goalToday()} dailyGoal={settings.dailyGoal} stampedBefore={init.stampedBefore}
      sentence={() => readSentence(answered, { vocabulary, kanji, grammar }, srsCards)}
      reviewed={todayActivity()?.cardsReviewed ?? 0}
      stamped={stamped} onStamped={() => setStamped(true)}
      more={() => planSession({ decks: init.decks, srsCards, level: init.level, size: 10, dailyNewLimit: Infinity, now: new Date() })}
      nothingLeft={() => {
        const rest = planSession({ decks: init.decks, srsCards, level: init.level, size: sessionSize(goalToday(), todayActivity()?.cardsReviewed ?? 0), dailyNewLimit: settings.srsDailyNewLimit, now: new Date() });
        return !rest.due && !rest.fresh;
      }}
      onReview={keys => { setBatch(keys.map(key => init.cardFor.get(key)!)); setPhase('study'); }}
      onMore={extra => {
        const known = new Set(items.map(item => item.key));
        setItems([...items, ...extra.filter(item => !known.has(item.key))]);
        setBatch(cardsOf(extra));
        setPhase('study');
      }}
      unsaved={score.missed.filter((q, i) => score.missed.findIndex(other => other.itemId === q.itemId) === i && !isBookmarked(q.itemId))}
      onSave={list => list.forEach(q => toggleBookmark(q.itemId, q.itemType))}
      onLeave={leave} onShelf={() => setCurrentPage('progress')}/>
  </>;
}

function EndScreen({ page, answered, progress, score, minutes, goal, dailyGoal, stampedBefore, sentence, reviewed, nothingLeft, stamped, onStamped, more, onReview, onMore, unsaved, onSave, onLeave, onShelf }: {
  page: PageItem[];
  answered: PageItem[];
  progress: ReadonlyMap<string, { state: string; dueDate: string; lastReviewedAt?: string | null }>;
  score: { correct: number; total: number; missed: QuizQuestion[] };
  minutes: number;
  goal: number;
  dailyGoal: number;
  stampedBefore: boolean;
  sentence: () => Sentence | null;
  reviewed: number;
  nothingLeft: () => boolean;
  stamped: boolean;
  onStamped: () => void;
  more: () => { items: PageItem[]; fresh: number };
  onReview: (keys: string[]) => void;
  onMore: (items: PageItem[]) => void;
  unsaved: QuizQuestion[];
  onSave: (list: QuizQuestion[]) => void;
  onLeave: () => void;
  onShelf: () => void;
}) {
  const left = page.filter(item => item.state !== 'done').length;
  // Same rule as Today: no stamp until the day's page is really full.
  const complete = useMemo(() => pageComplete(goal, reviewed, nothingLeft()), [goal, reviewed, progress]);
  const sealable = answered.length > 0 && left === 0 && complete;
  const todayKey = formatDate(new Date());
  const full = useFullPages(todayKey, dailyGoal, complete, true);
  const { total, books } = bookState(full);
  const place = sealable && total ? pagePlace(total) : null;
  const bound = place?.page === BOOK_PAGES && !stampedBefore ? books.at(-1) : undefined;
  // Chosen once, so it does not change under the learner's eyes.
  const [read] = useState(() => answered.length ? sentence() : null);
  // Few words get a short sheet, so they fill most of it.
  const rows = layoutPage(page, 6).cols <= 4 ? 6 : 10;

  // The last word takes its ink, and the stamp lands, a beat after the sheet appears.
  const [settled, setSettled] = useState(stamped);
  useEffect(() => {
    const timer = window.setTimeout(() => { setSettled(true); if (sealable) onStamped(); }, 500);
    return () => window.clearTimeout(timer);
  }, []);
  // The stamp lands first, then the finished cover takes the sheet's place.
  const isBound = Boolean(bound);
  const [closed, setClosed] = useState(() => stamped && isBound);
  useEffect(() => {
    if (!settled || !isBound || closed) return;
    const timer = window.setTimeout(() => setClosed(true), 1200);
    return () => window.clearTimeout(timer);
  }, [settled, isBound, closed]);
  const at = (item: PageItem) => Date.parse(progress.get(item.key)?.lastReviewedAt ?? '');
  const last = answered.reduce<PageItem | null>((latest, item) => !latest || at(item) > at(latest) ? item : latest, null);
  const shown = settled ? page : page.map((item): PageItem => item.key === last?.key ? { ...item, state: 'due' } : item);

  const [now, setNow] = useState(() => Date.now());
  const midnight = new Date(now).setHours(24, 0, 0, 0);
  const waiting = answered.map(item => ({ key: item.key, card: progress.get(item.key)! }))
    .filter(({ card }) => (card.state === 'learning' || card.state === 'relearning') && Date.parse(card.dueDate) < midnight)
    .map(({ key, card }) => ({ key, due: Date.parse(card.dueDate) }));
  const ready = waiting.filter(card => card.due <= now).length;
  useEffect(() => {
    if (ready === waiting.length) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [ready, waiting.length]);

  const extra = useMemo(more, [progress]);
  const moreCount = extra.items.filter(item => item.state !== 'done').length;

  const facts = <>
    {answered.length > 0
      ? <p>Bạn vừa viết {answered.length} từ trong {minutes} phút{score.total > 0 && `, đúng ${score.correct}/${score.total} câu kiểm tra`}.</p>
      : <p>Không còn thẻ nào đến hạn hay đang chờ.</p>}
    {answered.length > 0 && left > 0 && <p>Trang còn {left} từ. Buổi sau viết tiếp.</p>}
    {answered.length > 0 && left === 0 && !complete && <p>Còn {goal - reviewed} thẻ nữa là kín trang.</p>}
    {place && !bound && <p className="session-book">{place.page === BOOK_PAGES ? `Trang ${place.page} của quyển ${place.book}, quyển đã đủ.` : `Trang ${place.page} của quyển ${place.book}, còn ${BOOK_PAGES - place.page} trang nữa là đóng quyển.`}</p>}
  </>;

  return <section className="session-end" aria-label="Kết thúc buổi học">
    <Steps step={2}/>
    <div className="session-end-body">
      <div className="session-visual">
        {page.length > 0 && <Manuscript key={rows} items={shown} rows={rows} minCols={4} fit sealed={settled && sealable} className={`session-sheet${closed ? ' is-hidden' : ''}`}
          label={`Trang hôm nay: ${page.length - left} trên ${page.length} từ đã viết${sealable ? ', đã đóng dấu' : ''}`}/>}
        {bound && closed && <Notebook n={bound.n} book={bound} className="session-cover"/>}
      </div>
      <div className="session-summary">
        {/* Both headings share one cell, so the buttons below do not move when the book closes. */}
        <div className="session-headings">
          <div className={closed ? 'is-hidden' : ''}>
            <h1 className="study-title">{sealable ? 'Kín trang hôm nay' : !answered.length ? 'Hôm nay đã xong' : left ? 'Trang đang viết dở' : 'Xong buổi này'}</h1>
            {facts}
          </div>
          {bound && <div className={closed ? '' : 'is-hidden'}>
            <h1 className="study-title">Bạn vừa đóng quyển {bound.n}</h1>
            <p>Kín trang hôm nay. {BOOK_PAGES} trang, từ {shortDate(bound.from)} đến {shortDate(bound.to)}.</p>
            {facts}
            <button type="button" className="session-link hit" onClick={onShelf}>Xem kệ sổ</button>
          </div>}
        </div>
        <p className="sr-only" role="status">{bound && closed ? `Bạn vừa đóng quyển ${bound.n}` : ''}</p>
        {waiting.length > 0 && <p className="session-wait">{ready === waiting.length
          ? `${ready} thẻ đã tới lượt ôn lại.`
          : `${waiting.length - ready} thẻ cần gặp lại lúc ${new Date(Math.min(...waiting.filter(card => card.due > now).map(card => card.due))).toLocaleTimeString('vi-VN', { hour: 'numeric', minute: '2-digit' })}.`}</p>}

        <div className="session-actions">
          {ready > 0 && <button className="study-button study-button-primary" onClick={() => onReview(waiting.map(card => card.key))}>Ôn lại {ready} thẻ</button>}
          <button className={`study-button ${ready ? '' : 'study-button-primary'}`} onClick={onLeave}>Về trang hôm nay</button>
          {extra.fresh > 0 && <button className="study-button" onClick={() => onMore(extra.items)}>Học thêm {moreCount} thẻ</button>}
        </div>

        {read && <ReadSentence {...read}/>}

        {score.missed.length > 0 && <div className="session-missed">
          <h2>Câu chưa đúng</h2>
          <ul>{score.missed.filter((q, i) => score.missed.findIndex(other => other.itemId === q.itemId) === i).map(q =>
            <li key={q.itemId}><span lang="ja">{q.prompt}</span><span>{q.correctAnswer}</span></li>)}</ul>
          <button className="study-button" disabled={!unsaved.length} onClick={() => onSave(unsaved)}>{unsaved.length ? 'Lưu các từ này' : 'Đã lưu'}</button>
        </div>}
      </div>
    </div>
  </section>;
}

function ReadSentence({ sentence, reading, meaning, mark: [start, length] }: Sentence) {
  const [shown, setShown] = useState(false);
  return <section className="session-read" aria-labelledby="session-read-title">
    <h2 id="session-read-title">Đọc thử một câu</h2>
    <div className="session-read-line">
      <p lang="ja">{sentence.slice(0, start)}<u>{sentence.slice(start, start + length)}</u>{sentence.slice(start + length)}</p>
      {'speechSynthesis' in window && <button type="button" className="study-button" aria-label="Nghe câu này" onClick={() => speak(sentence, 0.85)}><Volume2 size={20} aria-hidden="true"/></button>}
    </div>
    <div aria-live="polite">
      {shown && <>{reading && reading !== sentence && <p lang="ja" className="session-read-kana">{reading}</p>}<p>{meaning}</p></>}
    </div>
    {!shown && <button type="button" className="study-button" onClick={() => setShown(true)}>Xem nghĩa</button>}
  </section>;
}
