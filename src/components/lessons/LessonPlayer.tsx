import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode, type Ref } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Check, Volume2, X } from '@/components/ui/icons';
import { AppDialog } from '@/components/ui/AppDialog';
import { Seal } from '@/components/ui/Seal';
import { StudySession } from '@/components/flashcard/LazyStudySession';
import { speak } from '@/components/kana/kanaSpeech';
import { useApp, useLearningStorage } from '@/hooks/useApp';
import { defaultDeckTemplate } from '@/lib/ankiImport';
import type { CardView } from '@/lib/cards';
import { lessonCards } from '@/lib/grammarGuide';
import { formula, LAST_KEY, lessonKey, lessonSteps, lessonTops, locate, OLD_SCORE_KEY, pairSides, passed, PLACE_KEY, plain, savedScore, SCORE_KEY,
  type LastLesson, type LessonChecks, type LessonGroup, type LessonLevel, type LessonPair, type LessonPattern, type LessonStep, type Question, type Scores } from '@/lib/lessons';

/** Back to the list: history back when the list opened this screen, so Back never reopens it. */
function useCloseLesson() {
  const navigate = useNavigate();
  const { state } = useLocation();
  return () => state?.inApp ? navigate(-1) : navigate('/lessons', { replace: true });
}

/** The full screen a lesson is read on: a header, one scrolling column, an optional footer. */
function LessonShell({ title, closeLabel, onClose, action, progress, footer, bodyRef, step, children }: {
  title: string; closeLabel: string; onClose: () => void; action?: ReactNode; progress?: ReactNode; footer?: ReactNode;
  bodyRef?: Ref<HTMLElement>; step?: string; children: ReactNode;
}) {
  return <div className="lp">
    <header className="lp-head">
      <button type="button" className="lp-close" aria-label={closeLabel} onClick={onClose}><X size={20}/></button>
      <p className="lp-title">{title}</p>
      <div className="lp-head-side">{action}</div>
    </header>
    {progress}
    <main className="lp-body" ref={bodyRef}>
      <div className="lp-col lp-content" key={step}>{children}</div>
    </main>
    {footer && <footer className="lp-foot"><div className="lp-col">{footer}</div></footer>}
  </div>;
}

export function LessonPlayer({ level, lessons, index, checks, groups, lessonLink }: {
  level: LessonLevel; lessons: LessonGroup[]; index: number; checks: LessonChecks; groups: LessonGroup[];
  lessonLink: (level: LessonLevel, number: number) => string;
}) {
  const storage = useLearningStorage();
  const { grammar } = useApp();
  const navigate = useNavigate();
  const { state } = useLocation();
  const close = useCloseLesson();
  const group = lessons[index];
  const next = lessons[index + 1];
  const id = lessonKey(level, group.id);
  const places = () => storage.getJSON<Record<string, string>>(PLACE_KEY, {}) ?? {};

  const build = () => lessonSteps(level, lessons, index, checks, groups);
  const [{ steps, parts }, setWalk] = useState(build);
  const [at, setAt] = useState(() => Math.max(0, steps.findIndex(step => step.key === places()[id])));
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [table, setTable] = useState(false);
  const [cards, setCards] = useState<CardView[] | null>(null);
  const body = useRef<HTMLElement>(null);
  const step = steps[Math.min(at, steps.length - 1)];
  const question = step.kind === 'recall' || step.kind === 'check' ? step.q : null;
  const exam = steps.flatMap(s => s.kind === 'check' ? [s] : []);
  const unanswered = exam.filter(s => !answers[s.key]);
  const lessonDeck = useMemo(() => deck(level, group, grammar), [level, group, grammar]);

  function saveScore(right: number, total: number) {
    const scores = storage.getJSON<Scores>(SCORE_KEY, {}) ?? {};
    const best = savedScore(scores, storage.getJSON<Scores>(OLD_SCORE_KEY, {}) ?? {}, level, group.id);
    if (best && best.total && best.right / best.total > (total ? right / total : 1)) return;
    storage.setJSON(SCORE_KEY, { ...scores, [id]: { right, total } });
  }
  function go(to: number) {
    const target = Math.max(0, Math.min(steps.length - 1, to));
    const { key, kind } = steps[target];
    const saved = places();
    if (kind === 'intro' || kind === 'done') delete saved[id];
    // Answers are not kept, so the check is taken up again from its first question.
    else saved[id] = kind === 'check' ? steps.find(s => s.kind === 'check')!.key : key;
    storage.setJSON(PLACE_KEY, saved);
    if (kind === 'done' && !exam.length) saveScore(0, 0);
    setAt(target);
  }
  function answer(option: string) {
    if (!question || answers[step.key]) return;
    const all = { ...answers, [step.key]: option };
    setAnswers(all);
    if (step.kind === 'check' && exam.every(s => all[s.key])) saveScore(exam.filter(s => all[s.key] === s.q.answer).length, exam.length);
  }
  function retry() {
    setWalk(build());
    setAnswers(all => Object.fromEntries(Object.entries(all).filter(([key]) => !key.startsWith('c'))));
    go(steps.findIndex(s => s.kind === 'check'));
  }

  useEffect(() => {
    storage.setJSON(LAST_KEY, { ...storage.getJSON<LastLesson>(LAST_KEY, {}), level, [level]: index + 1 });
  }, [storage, level, index]);
  useEffect(() => {
    if (cards || !body.current) return;
    body.current.scrollTop = 0;
    body.current.querySelector<HTMLElement>('h1')?.focus({ preventScroll: true });
  }, [at, cards]);
  useEffect(() => {
    if (cards) return;
    function key(event: KeyboardEvent) {
      if (event.altKey || event.ctrlKey || event.metaKey || document.querySelector('dialog[open],[role="dialog"]')) return;
      if (event.key === 'Escape') close();
      else if (event.key === 'ArrowRight') { event.preventDefault(); go(at + 1); }
      else if (event.key === 'ArrowLeft') { event.preventDefault(); go(at - 1); }
      else if (question?.options[Number(event.key) - 1]) answer(question.options[Number(event.key) - 1]);
    }
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  });

  if (cards) return <StudySession cards={cards} deckName={`${level}, bài ${index + 1}. ${group.name}`} template={defaultDeckTemplate()} mode="flashcards" initialIndex={0} onExit={() => setCards(null)}/>;

  const patterns = group.pats.length;
  const progress = <div className="lp-progress lp-col" role="progressbar" aria-label="Tiến độ bài" aria-valuemin={1} aria-valuemax={steps.length} aria-valuenow={at + 1}
    aria-valuetext={step.kind === 'pat' ? `Mẫu ${group.pats.indexOf(step.p) + 1} trên ${patterns}, phần ${parts[step.part]}` : `Phần ${parts[step.part]}`}>
    {parts.map((name, part) => {
      const size = steps.filter(s => s.part === part).length;
      const seen = steps.filter((s, i) => s.part === part && i <= at).length;
      return <span key={name} style={{ flexGrow: size }}><i style={{ width: `${seen / size * 100}%` }}/></span>;
    })}
  </div>;

  const right = exam.filter(s => answers[s.key] === s.q.answer).length;
  const failed = exam.length > 0 && !unanswered.length && !passed({ right, total: exam.length });
  const onward = () => next ? navigate(lessonLink(level, index + 2), { replace: true, state }) : close();
  const onwardLabel = next ? `Học bài ${index + 2}` : 'Về mục lục';
  const forward = step.kind === 'done'
    ? <button type="button" className="study-button study-button-primary lp-next" onClick={failed ? retry : onward}>{failed ? 'Làm lại phần kiểm tra' : onwardLabel}</button>
    : question && !answers[step.key]
      ? <button type="button" className="study-button lp-next" onClick={() => go(at + 1)}>Bỏ qua</button>
      : <button type="button" className="study-button study-button-primary lp-next" onClick={() => go(at + 1)}>{step.kind === 'intro' ? 'Bắt đầu' : 'Tiếp'}</button>;

  return <>
    <LessonShell title={`Bài ${index + 1}. ${group.name}`} closeLabel="Thoát bài học" onClose={close} progress={progress} bodyRef={body} step={step.key}
      action={patterns > 0 && <button type="button" className="lp-text-button" onClick={() => setTable(true)}>Bảng mẫu</button>}
      footer={<>
        <button type="button" className="study-button lp-back" disabled={at === 0} onClick={() => go(at - 1)}>Quay lại</button>
        {forward}
      </>}>
      {step.kind === 'intro' && <Intro group={group}/>}
      {step.kind === 'pat' && <Pattern p={step.p}/>}
      {question && <Ask q={question} picked={answers[step.key]} onPick={answer}/>}
      {step.kind === 'pair' && <Pair pair={step.pair}/>}
      {step.kind === 'keigo' && <Keigo rows={group.keigo}/>}
      {step.kind === 'sum' && <WrapUp group={group} tops={lessonTops(level, group, groups, checks.top)}/>}
      {step.kind === 'done' && <Result exam={exam} answers={answers} right={right} unanswered={unanswered.length}
        onFirstUnanswered={() => go(steps.indexOf(unanswered[0]))}>
        {failed ? <button type="button" className="study-button" onClick={onward}>{onwardLabel}</button>
          : exam.length > 0 && <button type="button" className="study-button" onClick={retry}>Làm lại phần kiểm tra</button>}
        {lessonDeck.length > 0 && <button type="button" className="study-button" onClick={() => setCards(lessonDeck)}>Ôn {lessonDeck.length} mẫu bằng thẻ</button>}
      </Result>}
    </LessonShell>
    <PatternTable open={table} steps={steps} at={at} onClose={() => setTable(false)} onGo={to => { setTable(false); go(to); }}/>
  </>;
}

/** The most tested pairs on one plain page, each with the question that settles it. */
export function TopPairs({ tops, lessons, lessonLink }: {
  tops: LessonChecks['top']; lessons: LessonGroup[]; lessonLink: (level: LessonLevel, number: number) => string;
}) {
  const close = useCloseLesson();
  const { state } = useLocation();
  const navigate = useNavigate();
  useEffect(() => {
    const key = (event: KeyboardEvent) => { if (event.key === 'Escape' && !document.querySelector('dialog[open],[role="dialog"]')) close(); };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  });
  return <LessonShell title="15 cặp hay ra thi" closeLabel="Về mục lục" onClose={close}>
    <h1 className="lp-h1">Mỗi cặp, một câu tự hỏi</h1>
    <ol className="lp-tops">{tops.map(top => {
      const number = lessons.findIndex(group => group.id === top.g) + 1;
      return <li key={top.t}>
        <b className="font-jp-serif">{top.t}</b>
        <p>{top.q}</p>
        {number > 0 && <button type="button" className="lp-link" onClick={() => navigate(lessonLink('N3', number), { replace: true, state })}>Học lại: Bài {number}</button>}
      </li>;
    })}</ol>
  </LessonShell>;
}

/** The lesson's patterns as flashcards, reusing a built-in card where it names the same pattern. */
function deck(level: LessonLevel, group: LessonGroup, grammar: Parameters<typeof lessonCards>[2]): CardView[] {
  const rows = group.pats.map(p => [p.note ? `${p.n} (${p.note})` : p.n, p.f, plain(p.m), p.jp]);
  return lessonCards([{ title: group.name, blocks: [{ kind: 'table', head: ['Mẫu', 'Cấu trúc', 'Nghĩa', 'Ví dụ'], rows }] }], level, grammar);
}

/** The lesson text marks emphasis with <b> and nothing else. */
const rich = (text: string): ReactNode[] => text.split(/<b>(.*?)<\/b>/).map((part, i) => i % 2 ? <b key={i}>{part}</b> : part);

const H1 = ({ children, className = '' }: { children: ReactNode; className?: string }) => <h1 className={`lp-h1 ${className}`} tabIndex={-1}>{children}</h1>;

const Marked = ({ jp, at }: { jp: string; at: [number, number] | null }) => at
  ? <>{jp.slice(0, at[0])}<span className="lp-mark">{jp.slice(at[0], at[0] + at[1])}</span>{jp.slice(at[0] + at[1])}</>
  : <>{jp}</>;

function Intro({ group }: { group: LessonGroup }) {
  return <>
    <H1>{group.name}</H1>
    <p className="lp-lead">{rich(group.intro)}</p>
    {(group.pic.length > 0 || group.note.length > 0) && <section className="lp-section">
      <h2>Hình ảnh để nhớ</h2>
      {group.pic.map((text, i) => <p key={i}>{rich(text)}</p>)}
      {group.note.map(([head, text], i) => <p key={i}>{head && <b>{head}: </b>}{rich(text)}</p>)}
    </section>}
  </>;
}

function Pattern({ p }: { p: LessonPattern }) {
  return <>
    <H1 className={'lp-name font-jp-serif' + (p.n.length > 10 ? ' is-long' : '')}><span lang="ja">{p.n.split(' / ').map((name, i) => <Fragment key={i}>{i > 0 && ' / '}<span className="lp-variant">{name}</span></Fragment>)}</span></H1>
    <p className="lp-meaning">{rich(p.m)}</p>
    {p.note && <p className="lp-muted">{p.note}</p>}
    <FormulaLine p={p}/>
    <div className="lp-example">
      <p className="lp-sentence font-jp-serif" lang="ja"><Marked jp={p.jp} at={locate(p)}/></p>
      {'speechSynthesis' in window && <button type="button" className="lp-say" aria-label="Nghe câu này" onClick={() => speak(p.jp, .9)}><Volume2 size={20}/></button>}
    </div>
    {p.vn && <p className="lp-muted">{rich(p.vn)}</p>}
  </>;
}

/** As textbooks draw it: the alternatives of a slot stacked in one box, slots joined by "+". */
function FormulaLine({ p }: { p: LessonPattern }) {
  const rows = formula(p);
  if (!rows) return p.f ? <p className="lp-formula-plain">{p.f}</p> : null;
  return <div className="lp-formula" aria-label="Cách nối" role="group">
    {rows.map((row, r) => <Fragment key={r}>
      {r > 0 && <span className="lp-op">hoặc</span>}
      <div className={'lp-formula-row' + (row.length > 2 ? ' is-long' : '')}>
        {row.map((segment, s) => <span key={s} className="lp-segment">
          {s > 0 && <span className="lp-op">+</span>}
          <span className={'lp-box' + (segment.some(cell => cell.caption) ? ' has-captions' : '')}>
            {segment.map((cell, i) => <Fragment key={i}>
              <span className={'lp-form' + (cell.pattern ? ' is-pattern' : '')}>{i > 0 && <span className="sr-only">hoặc </span>}<span lang="ja">{cell.text}</span></span>
              {segment.some(c => c.caption) && <small>{cell.caption}</small>}
            </Fragment>)}
          </span>
        </span>)}
      </div>
    </Fragment>)}
  </div>;
}

/** The question's sentence; `filled` puts the right answer in the gap. */
function Sentence({ q, filled }: { q: Question; filled?: boolean }) {
  const s = q.sentence;
  return <p className="lp-sentence font-jp-serif" lang="ja">
    {'jp' in s ? <Marked jp={s.jp} at={s.at}/>
      : 'blank' in s ? s.blank.split('（　）').map((part, i) => <Fragment key={i}>{i > 0 && (filled ? <span className="lp-mark">{q.answer}</span> : '（　　）')}{part}</Fragment>)
        : <>{s.pre}{Array.from({ length: s.slots }, (_, i) => <span key={i} className="lp-blank">{i === s.star ? filled ? q.answer : '★' : '\u00a0'}</span>)}{s.post}</>}
  </p>;
}

const Why = ({ q }: { q: Question }) => <>
  <p>{q.pattern && <><span className="font-jp-serif" lang="ja">{q.pattern}</span>: </>}{rich(q.why)}</p>
  {q.vi && <p className="lp-muted">{rich(q.vi)}</p>}
</>;

function Ask({ q, picked, onPick }: { q: Question; picked?: string; onPick: (option: string) => void }) {
  const japanese = !q.pattern;
  return <>
    <H1 className="lp-ask">{q.ask}</H1>
    <Sentence q={q}/>
    <div className="lp-options">{q.options.map((option, i) => {
      const state = !picked ? '' : option === q.answer ? ' is-right' : option === picked ? ' is-wrong' : '';
      return <button key={option} type="button" aria-disabled={!!picked} className={'lp-option' + state} onClick={() => onPick(option)}>
        <kbd aria-hidden="true">{i + 1}</kbd>
        <span className={japanese ? 'font-jp-serif lp-option-ja' : undefined} lang={japanese ? 'ja' : undefined}>{option}</span>
        {state === ' is-right' && <Check size={20} aria-label="Đáp án đúng"/>}
        {state === ' is-wrong' && <X size={20} aria-label="Bạn chọn, chưa đúng"/>}
      </button>;
    })}</div>
    <div role="status">{picked && <div className="lp-why"><b className={picked === q.answer ? 'is-right' : 'is-wrong'}>{picked === q.answer ? 'Đúng.' : 'Chưa đúng.'}</b><Why q={q}/></div>}</div>
  </>;
}

/** ✓ and ✗ keep their marks and take the colour of right and wrong. */
const marks = (text: string) => text.split(/([✓✗])/).map((part, i) => i % 2 ? <b key={i} className={part === '✓' ? 'is-right' : 'is-wrong'}>{part}</b> : part);
const Examples = ({ list }: { list: string[] }) => <>{list.map(example => <p key={example} className="lp-pair-example font-jp-serif">{marks(example)}</p>)}</>;

function Pair({ pair }: { pair: LessonPair }) {
  const { sides, general, examples } = pairSides(pair);
  return <>
    <H1 className="lp-pair-title">{sides.map((side, i) => <Fragment key={i}>{i > 0 && <small className="lp-hay"> hay </small>}<span className="font-jp-serif">{side.name}</span></Fragment>)}<small>?</small></H1>
    {general.map((line, i) => <p key={i}>{rich(line)}</p>)}
    {sides.some(side => side.text || side.examples.length) && <div className="lp-sides">{sides.map((side, i) => <section key={i}>
      <h2 className="font-jp-serif">{side.name}</h2>
      {side.text && <p>{rich(side.text)}</p>}
      <Examples list={side.examples}/>
    </section>)}</div>}
    {examples.length > 0 && <div className="lp-section"><h2>Ví dụ</h2><Examples list={examples}/></div>}
  </>;
}

/** Phones restack the cells into one block per verb, so the table roles are spelled out to survive that. */
function Keigo({ rows }: { rows: string[][] }) {
  const heads = ['Động từ', 'Tôn kính', 'Khiêm nhường'];
  return <>
    <H1>Động từ kính ngữ đặc biệt</H1>
    <table className="lp-keigo" role="table">
      <thead role="rowgroup"><tr role="row">{heads.map(head => <th key={head} scope="col" role="columnheader">{head}</th>)}</tr></thead>
      <tbody role="rowgroup" lang="ja" className="font-jp-serif">{rows.map(([verb, ...forms], i) => <tr key={i} role="row">
        <th scope="row" role="rowheader">{verb}</th>
        {forms.map((form, j) => <td key={j} role="cell" data-label={heads[j + 1]}>{form}</td>)}
      </tr>)}</tbody>
    </table>
  </>;
}

function WrapUp({ group, tops }: { group: LessonGroup; tops: LessonChecks['top'] }) {
  return <>
    <H1>Chốt bài</H1>
    {group.remember && group.remember.split('\n').map((line, i) => <p key={i} className="lp-lead">{rich(line)}</p>)}
    {group.tip && <section className="lp-section"><h2>Mẹo chọn đáp án</h2><p>{rich(group.tip)}</p></section>}
    {tops.length > 0 && <ul className="lp-tops">{tops.map(top => <li key={top.t}><b className="font-jp-serif">{top.t}</b><p>{top.q}</p></li>)}</ul>}
  </>;
}

function Result({ exam, answers, right, unanswered, onFirstUnanswered, children }: {
  exam: Extract<LessonStep, { kind: 'recall' | 'check' }>[]; answers: Record<string, string>; right: number; unanswered: number; onFirstUnanswered: () => void; children: ReactNode;
}) {
  const missed = exam.filter(s => answers[s.key] && answers[s.key] !== s.q.answer);
  return <>
    <div className="lp-score">
      <H1>{unanswered ? `Còn ${unanswered} câu chưa làm` : exam.length ? `Đúng ${right}/${exam.length} câu` : 'Xong bài'}</H1>
      {!unanswered && exam.length > 0 && passed({ right, total: exam.length }) && <><Seal glyph="済" tone="var(--color-seal)" tilt={-6} className="stamp-pop"/><span className="sr-only">Đã xong</span></>}
    </div>
    {unanswered > 0 && <button type="button" className="study-button lp-start" onClick={onFirstUnanswered}>Làm câu chưa làm</button>}
    {missed.length > 0 && <section className="lp-section">
      <h2>Câu sai</h2>
      <ul className="lp-tops">{missed.map(s => <li key={s.key}><Sentence q={s.q} filled/><Why q={s.q}/></li>)}</ul>
    </section>}
    <div className="lp-actions">{children}</div>
  </>;
}

/** Every pattern of the lesson, to jump to or to quiz yourself on with the meanings covered. */
function PatternTable({ open, steps, at, onClose, onGo }: { open: boolean; steps: LessonStep[]; at: number; onClose: () => void; onGo: (to: number) => void }) {
  const [covered, setCovered] = useState(false);
  const [shown, setShown] = useState<ReadonlySet<number>>(new Set());
  const check = steps.findIndex(s => s.kind === 'check');
  const rows = steps.flatMap((step, to) => step.kind === 'pat' ? [{ p: step.p, to }] : []);
  return <AppDialog open={open} title="Bảng mẫu" onClose={onClose} className="lp-sheet">
    <button type="button" className="study-button" aria-pressed={covered} onClick={() => { setCovered(!covered); setShown(new Set()); }}>{covered ? 'Hiện nghĩa' : 'Che nghĩa'}</button>
    {[...new Set(rows.map(row => row.p.sub))].map(sub => <section key={sub}>
      {sub && <h3>{sub}</h3>}
      <ul>{rows.filter(row => row.p.sub === sub).map(({ p, to }) => {
        const hidden = covered && !shown.has(p.id);
        return <li key={p.id}>
          <button type="button" className="lp-row" aria-current={to === at ? 'step' : undefined} onClick={() => onGo(to)}>
            <span className="lp-row-name"><span className="font-jp-serif" lang="ja">{p.n}</span><small>{p.f}</small></span>
            {!hidden && <span className="lp-row-meaning">{rich(p.m)}</span>}
          </button>
          {hidden && <button type="button" className="lp-reveal" aria-label={`Xem nghĩa của ${p.n}`} onClick={() => setShown(new Set(shown).add(p.id))}>Xem nghĩa</button>}
        </li>;
      })}</ul>
    </section>)}
    {check >= 0 && <button type="button" className="lp-row lp-row-check" aria-current={steps[at].kind === 'check' ? 'step' : undefined} onClick={() => onGo(check)}>Phần kiểm tra</button>}
  </AppDialog>;
}
