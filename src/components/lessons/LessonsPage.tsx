import { Fragment, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { ChevronRight, Maximize2, Minimize2, Volume2 } from '@/components/ui/icons';
import { PageHeading } from '@/components/ui/StudyUI';
import { onDemand } from '@/components/ui/onDemand';
import { AppLoading } from '@/components/ui/AppLoading';
import { StudySession } from '@/components/flashcard/LazyStudySession';
import { useApp, useLearningStorage } from '@/hooks/useApp';
import { defaultDeckTemplate } from '@/lib/ankiImport';
import type { CardView } from '@/lib/cards';
import { formParts, locate, pairSection, pairSide, type LessonGroup, type LessonPair, type LessonPattern, type LessonQuiz, type LessonStar, type LessonTop } from '@/lib/lessons';
import data from '@/data/lessons/n4n3.json';
import checks from '@/data/lessons/n4n3-check.json';
import './lessons.css';

// N2 has no N4–N3-style lessons yet, so it keeps the older markdown guide.
const GrammarGuide = onDemand(() => import('@/components/flashcard/GrammarGuide').then(module => module.GrammarGuide), <AppLoading message="Đang mở bài học…"/>);

const GROUPS = data as LessonGroup[];
const CHECKS = checks as { quiz: LessonQuiz[]; star: LessonStar[]; top: LessonTop[] };
const TOTAL = GROUPS.reduce((n, g) => n + g.pats.length, 0);
const GROUP_KEY = 'lessons-group-v1';
const SCORE_KEY = 'lessons-score-v1';
/** The step each lesson was left on, so a lesson reopens where it stopped. */
const STEP_KEY = 'lessons-step-v1';
/** Wide reading: app menu folded, lesson list and page title hidden. */
const FOCUS_KEY = 'lessons-focus-v1';
/** The "15 cặp hay ra thi" page; lesson ids start at 2. */
const TOP_VIEW = 0;
type Level = 'all' | 'N4' | 'N3';
type Scores = Record<number, { right: number; total: number }>;

/** Grammar lessons: topic groups on the left; each lesson teaches, compares, then tests. */
export function LessonsPage() {
  const { getJSON, setJSON } = useLearningStorage();
  const top = useRef<HTMLDivElement>(null);
  const [current, setCurrent] = useState(() => {
    const saved = getJSON<number | null>(GROUP_KEY, null);
    return saved === TOP_VIEW || GROUPS.some(g => g.id === saved) ? saved : GROUPS[0].id;
  });
  const [scores, setScores] = useState<Scores>(() => getJSON<Scores>(SCORE_KEY, {}) ?? {});
  const [n2, setN2] = useState<{ lesson: number } | null>(null);
  const [session, setSession] = useState<{ name: string; cards: CardView[] } | null>(null);
  const { sidebarCollapsed, setSidebarCollapsed } = useApp();
  const [focus, setFocus] = useState(() => getJSON<boolean>(FOCUS_KEY, false) === true);
  // Unfolds the app menu on the way out only if focus mode was what folded it.
  const menuWasOpen = useRef(false);
  useEffect(() => {
    if (focus && !sidebarCollapsed) { menuWasOpen.current = true; setSidebarCollapsed(true); }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  if (session) return <StudySession cards={session.cards} deckName={session.name} template={defaultDeckTemplate()} mode="flashcards" initialIndex={0} onExit={() => setSession(null)}/>;
  if (n2) return <GrammarGuide level="N2" lesson={n2.lesson} onLesson={lesson => setN2({ lesson })} onExit={() => setN2(null)} onStudy={(_id, name, cards) => setSession({ name, cards })}/>;

  const group = GROUPS.find(g => g.id === current);

  function choose(id: number) {
    setCurrent(id);
    setJSON(GROUP_KEY, id);
    top.current?.scrollIntoView({ block: 'start' });
  }
  function toggleFocus() {
    const on = !focus;
    setFocus(on);
    setJSON(FOCUS_KEY, on);
    if (on) { menuWasOpen.current = !sidebarCollapsed; setSidebarCollapsed(true); }
    else if (menuWasOpen.current) setSidebarCollapsed(false);
  }
  const focusButton = <button type="button" className="lesson-pill lesson-focus" onClick={toggleFocus} title={focus ? 'Hiện lại menu và danh sách bài' : 'Ẩn menu và danh sách bài để bài giảng rộng ra'}>
    {focus ? <Minimize2 size={16} aria-hidden="true"/> : <Maximize2 size={16} aria-hidden="true"/>}{focus ? 'Thu lại' : 'Mở rộng'}
  </button>;
  function score(id: number, right: number, total: number) {
    // Keep the best try: the list shows how far each lesson has been mastered.
    if ((scores[id]?.right ?? -1) > right) return;
    const next = { ...scores, [id]: { right, total } };
    setScores(next);
    setJSON(SCORE_KEY, next);
  }

  return <div className={'study-page' + (focus ? ' is-lesson-focus' : '')}>
    <PageHeading title="Bài giảng ngữ pháp N4–N3" subtitle={`${GROUPS.length} bài · ${TOTAL} mẫu · mỗi bài đi từng bước: mở đầu → từng mẫu → phân biệt → kiểm tra`}
      action={<button type="button" className="study-button" onClick={() => setN2({ lesson: 0 })}>Ngữ pháp N2 <ChevronRight size={16} aria-hidden="true"/></button>}/>
    <div className="lesson-layout">
      <nav className="lesson-groups" aria-label="Bài học">
        {GROUPS.map(g => {
          const s = scores[g.id];
          return <button key={g.id} type="button" aria-pressed={g.id === current} onClick={() => choose(g.id)}>
            <span>{g.id - 1}. {g.short}</span>
            {s ? <small className={s.right / s.total >= .8 ? 'is-done' : undefined}>✓ {s.right}/{s.total}<span className="sr-only"> câu đúng</span></small> : <small>{g.pats.length}<span className="sr-only"> mẫu</span></small>}
          </button>;
        })}
        <button type="button" className="lesson-groups-top" aria-pressed={current === TOP_VIEW} onClick={() => choose(TOP_VIEW)}><span>★ 15 cặp hay ra thi</span></button>
      </nav>
      <article className="lesson-body" ref={top} style={{ scrollMarginTop: 80 }}>
        {group ? <Lesson key={group.id} group={group} best={scores[group.id]} tools={focusButton} onGo={choose} onScore={(right, total) => score(group.id, right, total)}/> : <><div className="lesson-bar-row lesson-top-tools">{focusButton}</div><TopPairs onGo={choose}/></>}
      </article>
    </div>
  </div>;
}

type Step =
  | { kind: 'intro' | 'keigo' | 'sum' | 'quiz' | 'done' }
  | { kind: 'pat'; p: LessonPattern; n: number }
  | { kind: 'cmp'; sub: string; pairs: LessonPair[] };
const STEP_NAMES = { intro: 'Mở đầu', cmp: 'Phân biệt', keigo: 'Kính ngữ', sum: 'Chọn mẫu nào', quiz: 'Kiểm tra', done: 'Hoàn thành' };
/** Six pattern colours, cycled inside a lesson (lessons.css). Red and green stay for wrong and right. */
const tone = (i: number) => ({ '--pc': `var(--lesson-c${i % 6})` }) as CSSProperties;
/** The verb forms a lesson leans on, taught on its first screen when one of its patterns needs them. */
const FORMS: [string, string, string, string][] = [
  ['V辞書', 'thể từ điển', '食べる・行く', 'dạng gốc, như trong từ điển'],
  ['Vます', 'thể ます (bỏ ます)', '食べ・行き', 'phần đứng trước ます'],
  ['Vて', 'thể て', '食べて・行って', 'dạng nối hai hành động'],
  ['Vた', 'thể た', '食べた・行った', 'quá khứ ngắn, cả khi việc chưa xảy ra'],
  ['Vない', 'thể ない', '食べない・行かない', 'phủ định ngắn'],
  ['V可能', 'thể khả năng', '食べられる・行ける', 'làm được'],
  ['Vば', 'thể ば', '食べれば・行けば', 'điều kiện "nếu"'],
  ['V意向', 'thể ý chí', '食べよう・行こう', '"nào, hãy…" / định làm'],
  ['V受身', 'thể bị động', '食べられる・言われる', 'bị, được người khác làm'],
  ['V使役', 'thể sai khiến', '食べさせる・行かせる', 'bắt, cho ai làm'],
  ['普通形', 'thể thường', '行く・行った・静かだ・学生だ', 'dạng không lịch sự của V, A, N'],
  ['名詞修飾形', 'dạng bổ nghĩa danh từ', '静かな・学生の', 'như thể thường nhưng Aな→な, N→の'],
];

/** Opener, each pattern by section (a section's confusable pairs right after it), the tables, a summary, the check, the result. */
function lessonSteps(group: LessonGroup, pats: LessonPattern[]): Step[] {
  const sections = [...new Set(group.pats.map(p => p.sub))];
  const bySection = new Map<string | null, LessonPair[]>();
  for (const pair of group.pairs) {
    const sub = pairSection(pair, group.pats);
    bySection.set(sub, [...(bySection.get(sub) ?? []), pair]);
  }
  const list: Step[] = [{ kind: 'intro' }];
  let n = 0;
  for (const sub of sections) {
    for (const p of pats.filter(p => p.sub === sub)) list.push({ kind: 'pat', p, n: ++n });
    const pairs = bySection.get(sub);
    // A pair waits until both its sides are taught, so it closes the section of its later side.
    if (pairs) list.push({ kind: 'cmp', sub, pairs });
  }
  if (group.keigo.length) list.push({ kind: 'keigo' });
  list.push({ kind: 'sum' }, { kind: 'quiz' }, { kind: 'done' });
  return list;
}

/** One lesson as a walk through screens, one job each: opener, each pattern, what to tell apart, a mixed check, the result. */
function Lesson({ group, best, tools, onGo, onScore }: { group: LessonGroup; best?: { right: number; total: number }; tools: ReactNode; onGo: (id: number) => void; onScore: (right: number, total: number) => void }) {
  const { getJSON, setJSON } = useLearningStorage();
  const [level, setLevel] = useState<Level>('all');
  const [table, setTable] = useState(false);
  const [at, setAt] = useState(() => getJSON<Record<number, number>>(STEP_KEY, {})?.[group.id] ?? 0);
  const [seen, setSeen] = useState(at);
  const box = useRef<HTMLDivElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const nav = useRef<HTMLElement>(null);
  const pats = group.pats.filter(p => level === 'all' || p.lv.includes(level));
  const sections = [...new Set(group.pats.map(p => p.sub))];
  const steps = lessonSteps(group, pats);
  const now = Math.min(at, steps.length - 1);
  const step = steps[now];
  const quiz = CHECKS.quiz.filter(q => q.g === group.id);
  const star = CHECKS.star.filter(q => q.g === group.id);
  const index = GROUPS.indexOf(group);
  const next = GROUPS[index + 1];
  const lastPairs = group.pairs.filter(pair => pairSection(pair, group.pats) === null);

  function go(to: number) {
    const target = Math.max(0, Math.min(steps.length - 1, to));
    setAt(target);
    setSeen(s => Math.max(s, target));
    setJSON(STEP_KEY, { ...getJSON<Record<number, number>>(STEP_KEY, {}), [group.id]: target });
    if (box.current && box.current.getBoundingClientRect().top < 0) box.current.scrollIntoView({ block: 'start' });
    card.current?.focus({ preventScroll: true });
  }
  const forward = () => now < steps.length - 1 ? go(now + 1) : onGo(next ? next.id : TOP_VIEW);

  useEffect(() => {
    // Keep the current step in view in the step strip without moving the page.
    const on = nav.current?.querySelector<HTMLElement>('[aria-current]');
    if (nav.current && on) nav.current.scrollLeft = on.offsetLeft - (nav.current.clientWidth - on.offsetWidth) / 2;
  }, [now, table]);
  useEffect(() => {
    if (table) return;
    function key(event: KeyboardEvent) {
      const target = event.target as HTMLElement;
      if (event.altKey || event.ctrlKey || event.metaKey || target.closest('input, textarea, select, [contenteditable="true"]')) return;
      if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
      event.preventDefault();
      if (event.key === 'ArrowRight') forward(); else go(now - 1);
    }
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  });

  return <div className="lesson-steps" ref={box}>
    <div className="lesson-bar">
      <div className="lesson-bar-row">
        <p className="lesson-bar-title">Bài {group.id - 1} · {group.short}{!table && <small> · bước {now + 1}/{steps.length}: <span lang={step.kind === 'pat' ? 'ja' : undefined}>{stepName(step)}</span></small>}</p>
        <div className="lesson-tools">
          <label className="lesson-level"><span className="sr-only">Trình độ</span>
            <select value={level} onChange={event => setLevel(event.target.value as Level)}>
              <option value="all">N4 + N3</option><option value="N4">Chỉ N4</option><option value="N3">Chỉ N3</option>
            </select>
          </label>
          <button type="button" className="lesson-pill" aria-pressed={table} onClick={() => setTable(!table)}>Dạng bảng</button>
          {tools}
        </div>
      </div>
      {!table && <>
        <div className="lesson-progress" role="progressbar" aria-label="Tiến độ bài" aria-valuemin={1} aria-valuemax={steps.length} aria-valuenow={now + 1}><i style={{ width: `${(now + 1) / steps.length * 100}%` }}/></div>
        <nav className="lesson-stepnav" ref={nav} aria-label="Các bước của bài">
          {steps.map((s, i) => <button key={i} type="button" aria-current={i === now ? 'step' : undefined} className={i < now || i <= seen && i !== now ? 'is-seen' : undefined}
            style={s.kind === 'pat' ? tone(group.pats.indexOf(s.p)) : undefined} onClick={() => go(i)} title={stepName(s)} aria-label={`Bước ${i + 1}: ${stepName(s)}`}>
            {i + 1}
          </button>)}
        </nav>
      </>}
    </div>

    {table ? <div className="lesson-card">
      <p className="lesson-kicker">Xem dạng bảng · để ôn nhanh</p>
      <h2>{group.name}</h2>
      {sections.map((sub, i) => {
        const shown = pats.filter(p => p.sub === sub);
        return shown.length > 0 && <section key={sub} className="lesson-section">
          <h3 className="lesson-h3"><span>Phần {i + 1}</span>{sub || 'Các mẫu trong bài'}</h3>
          <Patterns pats={shown} open={true}/>
        </section>;
      })}
    </div> : <>
      <div className="lesson-card" ref={card} tabIndex={-1} key={now} style={step.kind === 'pat' ? tone(group.pats.indexOf(step.p)) : undefined}>
        {step.kind === 'intro' && <Intro group={group} pats={pats} steps={steps} quiz={quiz.length + star.length} onStep={go}/>}
        {step.kind === 'pat' && <PatternStep p={step.p} n={step.n} total={pats.length} prev={pats[pats.indexOf(step.p) - 1]} group={group}/>}
        {step.kind === 'cmp' && <>
          <p className="lesson-kicker">Phân biệt · {step.sub || 'các mẫu dễ nhầm'}</p>
          <h2>Các mẫu dễ nhầm</h2>
          {step.pairs.map(pair => <PairCard key={pair.t} pair={pair} pats={group.pats}/>)}
        </>}
        {step.kind === 'keigo' && <>
          <p className="lesson-kicker">Bảng</p>
          <h2>Động từ kính ngữ đặc biệt</h2>
          <div className="lesson-table"><table>
            <thead><tr><th scope="col">Động từ</th><th scope="col">Tôn kính (nâng người trên)</th><th scope="col">Khiêm nhường (hạ mình)</th></tr></thead>
            <tbody lang="ja" className="font-jp">{group.keigo.map((row, i) => <tr key={i}>{row.map((cell, j) => <td key={j}>{cell}</td>)}</tr>)}</tbody>
          </table></div>
        </>}
        {step.kind === 'sum' && <Summary group={group} pairs={lastPairs}/>}
        {step.kind === 'done' && <>
          <p className="lesson-kicker">Hoàn thành bài {group.id - 1}</p>
          <h2>{best ? 'Kết quả tốt nhất của bạn' : 'Bạn đã đi hết bài'}</h2>
          {best ? <p className="lesson-big">{best.right}/{best.total}</p> : <p>Chưa làm phần Kiểm tra. <button type="button" className="lesson-link" onClick={() => go(steps.findIndex(s => s.kind === 'quiz'))}>Làm ngay</button></p>}
          {group.remember && <div className="lesson-box"><b>Ghi nhớ</b>{rich(group.remember)}</div>}
          <p>Ôn lại sau một khoảng nghỉ giúp nhớ lâu hơn học dồn một lần: mai quay lại làm phần Kiểm tra một lần nữa.</p>
          <div className="lesson-actions">
            <button type="button" className="study-button" onClick={() => go(0)}>Học lại từ đầu</button>
          </div>
        </>}
        {/* The check stays mounted so its answers survive a look back at a pattern. */}
        <div hidden={step.kind !== 'quiz'}>
          <p className="lesson-kicker">Trộn các mẫu trong bài, dạng đề JLPT</p>
          <h2>Tự kiểm tra</h2>
          {quiz.length + star.length ? <Check quiz={quiz} star={star} onScore={onScore}/> : <p className="lesson-small">Bài này chưa có câu kiểm tra.</p>}
        </div>
      </div>
      <div className="lesson-nav">
        <button type="button" className="study-button" disabled={now === 0} onClick={() => go(now - 1)}>← Quay lại</button>
        <button type="button" className="study-button study-button-primary lesson-next" onClick={forward}>{now < steps.length - 1 ? 'Tiếp →' : next ? `Bài ${next.id - 1}. ${next.short} →` : '15 cặp hay ra thi →'}</button>
      </div>
      <p className="lesson-keyhint" aria-hidden="true">Dùng phím ← → để chuyển bước</p>
    </>}
  </div>;
}

const stepName = (s: Step) => s.kind === 'pat' ? s.p.n : STEP_NAMES[s.kind];

/** The opener: what the lesson is for, the picture to remember, the verb forms it needs, then the route. */
function Intro({ group, pats, steps, quiz, onStep }: { group: LessonGroup; pats: LessonPattern[]; steps: Step[]; quiz: number; onStep: (i: number) => void }) {
  const used = new Set(pats.flatMap(p => formParts(p.f)).filter(part => part.kind).map(part => part.text));
  const forms = FORMS.filter(([tag]) => [...used].some(text => text.startsWith(tag)));
  const levels = { N4: group.pats.filter(p => p.lv === 'N4').length, N3: group.pats.filter(p => p.lv !== 'N4').length };
  return <>
    <p className="lesson-kicker">Mục tiêu của bài · {levels.N4} mẫu N4 · {levels.N3} mẫu N3</p>
    <h2>{group.name}</h2>
    <p className="lesson-lead">{rich(group.intro)}</p>
    {(group.pic.length > 0 || group.note.length > 0) && <div className="lesson-box">
      <b>Hình ảnh để nhớ</b>
      {group.pic.length > 0 && <p>{rich(group.pic[0])}</p>}
      {group.pic.length > 1 && <ul>{group.pic.slice(1).map((x, i) => <li key={i}>{rich(x)}</li>)}</ul>}
      {group.note.map(([head, text], i) => <p key={i}>{head && <b>{head}: </b>}{rich(text)}</p>)}
    </div>}
    {forms.length > 0 && <div className="lesson-box">
      <b>Trước khi học: các thể bạn sẽ gặp</b>
      <dl className="lesson-pre">{forms.map(([tag, name, sample, what]) => <Fragment key={tag}>
        <dt><Chip kind={tag[0] === 'V' ? 'v' : 'p'}>{tag}</Chip> {name}</dt>
        <dd><span lang="ja" className="font-jp">{sample}</span> · {what}</dd>
      </Fragment>)}</dl>
    </div>}
    <div className="lesson-box">
      <b>Lộ trình · {steps.length} bước</b>
      <ol className="lesson-route">
        {[...new Set(pats.map(p => p.sub))].map(sub => {
          const first = steps.findIndex(s => s.kind === 'pat' && s.p.sub === sub);
          return <li key={sub}><button type="button" onClick={() => onStep(first)}>{sub || 'Các mẫu trong bài'}</button> <small>{pats.filter(p => p.sub === sub).length} mẫu</small></li>;
        })}
        <li><button type="button" onClick={() => onStep(steps.findIndex(s => s.kind === 'quiz'))}>Tự kiểm tra</button> <small>{quiz} câu</small></li>
      </ol>
    </div>
  </>;
}

/** One pattern per screen: a one-question look back, the name in its colour, how it connects, the example with what to notice under it. */
function PatternStep({ p, n, total, prev, group }: { p: LessonPattern; n: number; total: number; prev?: LessonPattern; group: LessonGroup }) {
  const at = locate(p);
  const piece = at && p.jp.slice(at[0], at[0] + at[1]);
  return <>
    {prev && <Recall prev={prev} p={p} group={group}/>}
    <p className="lesson-kicker">Mẫu {n}/{total}{p.sub ? ` · ${p.sub}` : ''} · {p.lv}</p>
    <h2 lang="ja" className="lesson-pattern font-jp">{p.n}</h2>
    <p className="lesson-mean">{rich(p.m)}</p>
    {p.note && <p className="lesson-small">{p.note}</p>}
    <div className="lesson-example">
      <p className="lesson-ex font-jp" lang="ja">{at ? <>{p.jp.slice(0, at[0])}<mark>{piece}</mark>{p.jp.slice(at[0] + at[1])}</> : p.jp}</p>
      {'speechSynthesis' in window && <button type="button" className="lesson-say" aria-label="Nghe câu này" onClick={() => speak(p.jp)}><Volume2 size={20} aria-hidden="true"/></button>}
      <p className="lesson-vn">{rich(p.vn)}</p>
      {p.f && <p className="lesson-why-under"><span>Cách nối:</span> <Form f={p.f}/> + <span lang="ja" className="lesson-tag font-jp">{p.n.replace(/^〜/, '')}</span></p>}
    </div>
  </>;
}

/** Remember the pattern before: its example, coloured, and what the coloured part means, against the pattern on screen. */
function Recall({ prev, p, group }: { prev: LessonPattern; p: LessonPattern; group: LessonGroup }) {
  const [picked, setPicked] = useState<string | null>(null);
  const was = locate(prev);
  const answer = plain(prev.m), other = plain(p.m);
  if (!was || answer === other) return null;
  const options = [answer, other].sort();
  return <div className="lesson-recall" style={tone(group.pats.indexOf(prev))}>
    <p className="lesson-kicker">Nhớ lại mẫu trước, 1 câu: phần tô màu nghĩa là gì?</p>
    <p className="lesson-ex lesson-q-plain font-jp" lang="ja">{prev.jp.slice(0, was[0])}<mark>{prev.jp.slice(was[0], was[0] + was[1])}</mark>{prev.jp.slice(was[0] + was[1])}</p>
    <div className="lesson-opts">{options.map((option, k) => <button key={option} type="button" disabled={picked !== null} onClick={() => setPicked(option)}
      className={picked ? option === answer ? 'is-right' : option === picked ? 'is-wrong' : '' : ''}><span>{k + 1}</span>{option}</button>)}</div>
    {picked && <p className="lesson-why" role="status"><b className={picked === answer ? 'is-right' : 'is-wrong'}>{picked === answer ? 'Đúng.' : 'Chưa đúng.'}</b> <span lang="ja" className="font-jp">{prev.n}</span>: {rich(prev.vn)}</p>}
  </div>;
}

/** Before the check: the question to ask yourself for each tested pair, and the rules worth keeping. */
function Summary({ group, pairs }: { group: LessonGroup; pairs: LessonPair[] }) {
  const keys = CHECKS.top.filter(t => t.g === group.id);
  return <>
    <p className="lesson-kicker">Tổng kết</p>
    <h2>Chọn mẫu nào khi làm bài?</h2>
    {keys.length > 0 && <div className="lesson-keys">{keys.map(key => <div key={key.t} className="lesson-key">
      <span className="lesson-badge">Hay ra thi</span>
      <b lang="ja" className="font-jp">{key.t}</b>
      <p><span>Tự hỏi:</span> {key.q}</p>
    </div>)}</div>}
    {(group.remember || group.tip) && <div className="lesson-rules">
      {group.remember && <div><strong>Nhớ nhanh</strong>{rich(group.remember)}</div>}
      {group.tip && <div><strong>Mẹo chọn đáp án</strong>{rich(group.tip)}</div>}
    </div>}
    {pairs.map(pair => <PairCard key={pair.t} pair={pair} pats={group.pats}/>)}
    {!keys.length && !group.remember && !group.tip && !pairs.length && <p className="lesson-small">Xem lại các bước "Phân biệt" phía trước.</p>}
  </>;
}

/** A part's patterns as rows: name, how it connects and meaning stay side by side to compare; a tap opens the example. */
function Patterns({ pats, open }: { pats: LessonPattern[]; open: boolean }) {
  return <div className="lesson-rows">
    <div className="lesson-rows-head" aria-hidden="true"><span>Mẫu</span><span>Nối với</span><span>Nghĩa</span></div>
    {/* The key remounts each row when "show all" flips, since <details> keeps its own open state. */}
    {pats.map(p => <PatternRow key={`${p.id}-${open}`} p={p} open={open}/>)}
  </div>;
}

function PatternRow({ p, open }: { p: LessonPattern; open: boolean }) {
  const at = locate(p);
  return <details className="lesson-row" open={open}>
    <summary>
      <span className="lesson-row-name">
        <span lang="ja" className="lesson-name font-jp">{p.n}</span>
        <span className={'lesson-lv' + (p.lv.includes('N3') ? ' is-n3' : '')}>{p.lv}</span>
        {p.note && <small className="lesson-note">{p.note}</small>}
      </span>
      <span className="lesson-row-form">{p.f && <Form f={p.f}/>}</span>
      <span className="lesson-meaning">{rich(p.m)}</span>
    </summary>
    <div className="lesson-row-ex">
      <p className="lesson-ex font-jp" lang="ja">{at ? <>{p.jp.slice(0, at[0])}<mark>{p.jp.slice(at[0], at[0] + at[1])}</mark>{p.jp.slice(at[0] + at[1])}</> : p.jp}</p>
      <p className="lesson-vn">{rich(p.vn)}</p>
    </div>
  </details>;
}

/** A confusable pair: what tells the sides apart, then examples side by side (✓ right, ✗ wrong). */
function PairCard({ pair, pats }: { pair: LessonPair; pats: LessonPattern[] }) {
  return <div className="lesson-pair">
    <h4 lang="ja" className="font-jp">{pair.t.split(/\s+vs\s+/).map((side, i) => {
      const at = pairSide(side, pats);
      return <Fragment key={i}>{i > 0 && <span className="lesson-vs">vs</span>}<span className={at >= 0 ? 'lesson-side' : undefined} style={at >= 0 ? tone(at) : undefined}>{side}</span></Fragment>;
    })}</h4>
    <ul className="lesson-diff">{pair.d.split(/(?<=\.)\s+/).map((point, i) => {
      const label = point.match(/^([^:]{1,30}):\s+(.*)$/);
      return <li key={i}>{label && /[぀-ヿ一-鿿]/.test(label[1]) ? <><b className="font-jp">{label[1]}</b>{rich(label[2])}</> : rich(point)}</li>;
    })}</ul>
    <ul className="lesson-pair-ex font-jp">{pair.e.split(/\s+\/\s+/).map((example, i) => <li key={i} className={example.includes('✗') ? 'is-wrong' : example.includes('✓') ? 'is-right' : undefined}>{example}</li>)}</ul>
  </div>;
}

type Item = { key: string; star: boolean; prompt: ReactNode; options: string[]; answer: string; why: string; vi: string };
const shuffle = <T,>(items: T[]) => items.map(item => [Math.random(), item] as const).sort((a, b) => a[0] - b[0]).map(([, item]) => item);
function items(quiz: LessonQuiz[], star: LessonStar[]): Item[] {
  const blank = (text: string) => text.split('（　）').flatMap((part, i) => i ? [<span key={i} className="lesson-blank">（　　）</span>, part] : [part]);
  return [
    ...quiz.map((q, i) => ({ key: `q${i}`, star: false, prompt: blank(q.q), options: shuffle(q.o), answer: q.o[0], why: q.w, vi: q.t })),
    ...star.map((q, i) => ({
      key: `s${i}`, star: true, options: shuffle(q.c), answer: q.c[q.s], vi: q.t,
      prompt: <>{q.pre}{q.c.map((_, j) => <span key={j} className={'lesson-slot' + (j === q.s ? ' is-star' : '')}>{j === q.s ? '★' : ''}</span>)}{q.post}</>,
      why: `Thứ tự đúng: ${q.pre}${q.c.join('')}${q.post}`,
    })),
  ];
}

/** Exam-style questions with an explanation after each, then a verdict on the whole lesson. */
function Check({ quiz, star, onScore }: { quiz: LessonQuiz[]; star: LessonStar[]; onScore: (right: number, total: number) => void }) {
  const [list, setList] = useState(() => items(quiz, star));
  const [picked, setPicked] = useState<Record<string, string>>({});
  const right = list.filter(item => picked[item.key] === item.answer).length;
  const done = Object.keys(picked).length;

  function pick(item: Item, option: string) {
    if (picked[item.key]) return;
    const next = { ...picked, [item.key]: option };
    setPicked(next);
    if (Object.keys(next).length === list.length) onScore(list.filter(entry => next[entry.key] === entry.answer).length, list.length);
  }
  function again() { setList(items(quiz, star)); setPicked({}); }

  return <>
    <p className="lesson-small">Chọn đáp án; mỗi câu có giải thích ngay sau khi chọn. <b>Đã làm {done}/{list.length} · đúng {right}</b></p>
    <ol className="lesson-quiz">{list.map(item => {
      const chosen = picked[item.key];
      return <li key={item.key}>
        {item.star && <p className="lesson-kicker">Sắp xếp câu: phần nào vào ô ★?</p>}
        <p className="lesson-q font-jp" lang="ja">{item.prompt}</p>
        <div className="lesson-opts">{item.options.map((option, k) => <button key={option} type="button" lang="ja" disabled={Boolean(chosen)} onClick={() => pick(item, option)}
          className={'font-jp' + (chosen ? option === item.answer ? ' is-right' : option === chosen ? ' is-wrong' : '' : '')}><span>{k + 1}</span>{option}</button>)}</div>
        {chosen && <div className="lesson-why" role="status">
          <b className={chosen === item.answer ? 'is-right' : 'is-wrong'}>{chosen === item.answer ? 'Đúng' : <>Chưa đúng · đáp án: <span lang="ja" className="font-jp">{item.answer}</span></>}</b>
          <p>{item.why}</p>
          <p className="lesson-vn">{item.vi}</p>
        </div>}
      </li>;
    })}</ol>
    {done === list.length && <div className="lesson-result" role="status">
      <p className="lesson-score">{right}/{list.length}</p>
      <p>{right / list.length >= .8 ? 'Vững. Sang bài tiếp theo được rồi.' : right / list.length >= .5 ? 'Khá. Đọc lại các ô "Phân biệt" ở những câu sai, rồi làm lại.' : 'Chưa vững. Nên đọc lại bài từ phần 1 rồi làm lại.'}</p>
      <button type="button" className="study-button" onClick={again}>Làm lại (đổi thứ tự đáp án)</button>
    </div>}
  </>;
}

/** Every lesson's most-tested pairs on one page, each with the question that settles it. */
function TopPairs({ onGo }: { onGo: (id: number) => void }) {
  return <>
    <header className="lesson-head">
      <p className="study-eyebrow">Ôn tổng hợp</p>
      <h2>15 cặp hay ra thi nhất</h2>
      <p className="lesson-lead">Đề N3 hay bắt chọn giữa các mẫu gần nghĩa. Mỗi cặp chỉ cần nhớ <b>một câu hỏi tự kiểm tra</b>: trả lời được câu đó là chọn đúng.</p>
    </header>
    <ol className="lesson-top">{CHECKS.top.map(key => {
      const group = GROUPS.find(g => g.id === key.g);
      return <li key={key.t}>
        <b lang="ja" className="font-jp">{key.t}</b>
        <p>{key.q}</p>
        <button type="button" className="lesson-go" onClick={() => onGo(key.g)}>Học bài {key.g - 1}. {group?.short} →</button>
      </li>;
    })}</ol>
  </>;
}

const Form = ({ f }: { f: string }) => <span className="lesson-form">{formParts(f).map((part, i) => part.kind ? <Chip key={i} kind={part.kind}>{part.text}</Chip> : <span key={i}>{part.text}</span>)}</span>;
const Chip = ({ kind, children }: { kind: string; children: ReactNode }) => <span className={`lesson-chip is-${kind} font-jp`} lang="ja">{children}</span>;

/** The lesson text marks emphasis with <b> and nothing else. */
const plain = (text: string) => text.replace(/<\/?b>/g, '');
const rich = (text: string): ReactNode[] => text.split(/<b>(.*?)<\/b>/).map((part, i) => i % 2 ? <b key={i}>{part}</b> : part);
function speak(text: string) {
  const speech = new SpeechSynthesisUtterance(text);
  speech.lang = 'ja-JP';
  speech.rate = .9;
  window.speechSynthesis.cancel();
  window.speechSynthesis.speak(speech);
}
