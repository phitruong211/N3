import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { useLearningStorage } from '@/hooks/useApp';
import { Check, ExternalLink, RotateCcw } from '@/components/ui/icons';
import { EmptyState, PageHeading } from '@/components/ui/StudyUI';
import { PdfPages } from './PdfPages';
import '@/components/library/library.css';

type Question = { prompt: string; options: string[] };
/** `questions` (optional) lets an exam without a PDF show its questions as text; it must line up with `answers`. */
type Group = { label: string; instructions?: string; passage?: string; answers: number[]; questions?: Question[] };
type Section = { id: string; title: string; minutes: number; audio?: boolean; groups: Group[] };
type Exam = { id: string; level: string; title: string; pdf?: string; audio?: string; answerPdf?: string; scriptPdf?: string; sections: Section[] };
/** answers: one array per section id, 0 = chưa chọn. */
type Answers = Record<string, number[]>;
type Draft = { step: number; startedAt: number | null; answers: Answers; secs: number[] };
type Attempt = { at: number; sections: { id: string; correct: number; total: number; secs: number }[]; answers: Answers };
type Store = { drafts: Record<string, Draft>; history: Record<string, Attempt[]> };

const STORAGE_KEY = 'nhat-jlpt-exam-v1';
/** A picked answer is marked, not a call to action: "Nộp bài" stays the one solid button. */
const CHOSEN = '!border-[var(--color-accent)] !bg-[var(--color-accent-subtle)] !text-[var(--color-accent-text)] font-semibold';
const BASE = import.meta.env.BASE_URL;
const flat = (section: Section) => section.groups.flatMap(group => group.answers);
const total = (exam: Exam) => exam.sections.reduce((sum, section) => sum + flat(section).length, 0);
const minutesOf = (exam: Exam) => exam.sections.reduce((sum, section) => sum + section.minutes, 0);
const clock = (seconds: number) => `${String(Math.floor(Math.max(0, seconds) / 60)).padStart(2, '0')}:${String(Math.max(0, seconds) % 60).padStart(2, '0')}`;
const asset = (path: string) => `${BASE}exams/${path}`;
/** Desktop shows the browser's own PDF viewer; below this width (phones, tablets) the pages are drawn in-app instead. */
const DESKTOP = '(min-width: 1024px)';
const useDesktop = () => useSyncExternalStore(
  notify => { const query = matchMedia(DESKTOP); query.addEventListener('change', notify); return () => query.removeEventListener('change', notify); },
  () => matchMedia(DESKTOP).matches,
);
const newDraft = (exam: Exam): Draft => ({ step: 0, startedAt: null, secs: [], answers: Object.fromEntries(exam.sections.map(section => [section.id, flat(section).map(() => 0)])) });

/** Two-step button: the first click arms it, the second one confirms. */
function ConfirmButton({ label, confirmLabel, onConfirm, primary }: { label: string; confirmLabel: string; onConfirm: () => void; primary?: boolean }) {
  const [armed, setArmed] = useState(false);
  useEffect(() => { if (!armed) return; const id = setTimeout(() => setArmed(false), 4000); return () => clearTimeout(id); }, [armed]);
  return <button className={`study-button ${primary && !armed ? 'study-button-primary whitespace-nowrap' : ''}`} style={armed ? { borderColor: 'var(--color-error)', color: 'var(--color-error)' } : undefined} onClick={() => armed ? (setArmed(false), onConfirm()) : setArmed(true)}>{armed ? confirmLabel : label}</button>;
}

export function ExamPage() {
  const storage = useLearningStorage();
  const [exams, setExams] = useState<Exam[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [store, setStore] = useState<Store>(() => { try { return { drafts: {}, history: {}, ...storage.getJSON<Partial<Store>>(STORAGE_KEY, {}) }; } catch { return { drafts: {}, history: {} }; } });
  const [activeId, setActiveId] = useState<string | null>(null);
  const [viewing, setViewing] = useState<{ examId: string; attempt: Attempt } | null>(null);

  useEffect(() => {
    fetch(`${BASE}exams/index.json`).then(response => response.ok ? response.json() : Promise.reject()).then(data => setExams(data.exams)).catch(() => setFailed(true));
  }, []);
  const save = useCallback((update: (previous: Store) => Store) => setStore(previous => {
    const next = update(previous);
    try { storage.setJSON(STORAGE_KEY, next); } catch { /* the exam still works without browser storage */ }
    return next;
  }), [storage]);

  if (failed) return <EmptyState title="Không tải được danh sách đề" detail="Hãy tải lại trang và thử lần nữa." />;
  if (!exams) return <p className="study-copy" role="status">Đang tải danh sách đề…</p>;

  const active = exams.find(exam => exam.id === activeId);
  const draft = active && store.drafts[active.id];
  if (viewing) {
    const exam = exams.find(entry => entry.id === viewing.examId)!;
    return <Result exam={exam} attempt={viewing.attempt} onBack={() => setViewing(null)} onRetry={() => { save(s => ({ ...s, drafts: { ...s.drafts, [exam.id]: newDraft(exam) } })); setActiveId(exam.id); setViewing(null); }} />;
  }
  if (active && draft) {
    const setDraft = (next: Draft) => save(s => ({ ...s, drafts: { ...s.drafts, [active.id]: next } }));
    const finish = (final: Draft) => {
      const attempt: Attempt = { at: Date.now(), answers: final.answers, sections: active.sections.map((section, index) => ({ id: section.id, total: flat(section).length, secs: final.secs[index] ?? 0, correct: flat(section).filter((key, i) => final.answers[section.id]?.[i] === key).length })) };
      save(s => { const { [active.id]: _gone, ...drafts } = s.drafts; return { drafts, history: { ...s.history, [active.id]: [attempt, ...(s.history[active.id] ?? [])].slice(0, 20) } }; });
      setActiveId(null);
      setViewing({ examId: active.id, attempt });
    };
    return <Runner exam={active} draft={draft} setDraft={setDraft} finish={finish} onReset={() => { save(s => { const { [active.id]: _gone, ...drafts } = s.drafts; return { ...s, drafts }; }); setActiveId(null); }} onLeave={() => setActiveId(null)} />;
  }

  // Titles read "JLPT N3 · 7/2024"; anything else lands in an unnamed group under its full title.
  const sitting = (exam: Exam) => exam.title.match(/(\d{1,2})\/(\d{4})/);
  const years = [...new Set(exams.map(exam => sitting(exam)?.[2] ?? ''))];
  const primary = (exams.find(exam => store.drafts[exam.id]) ?? exams[0])?.id;
  const score = (attempt: Attempt) => attempt.sections.reduce((sum, section) => sum + section.correct, 0);

  return <div className="study-page lib-page">
    <PageHeading title="Đề thi JLPT" subtitle="Thi thử có đồng hồ, chấm điểm tự động." />
    {exams.length === 0 && <EmptyState title="Chưa có đề nào" detail="Thêm đề vào public/exams/index.json (xem docs/exams.md)." />}
    {years.map(year => <section key={year}>
      {year && <h2 className="mb-1 text-lg font-semibold tabular-nums text-[var(--color-text)]">{year}</h2>}
      <ul className="lib-exams">{exams.filter(exam => (sitting(exam)?.[2] ?? '') === year).map(exam => {
        const history = store.history[exam.id] ?? [];
        const pending = store.drafts[exam.id];
        const best = history.reduce((max, attempt) => Math.max(max, score(attempt)), -1);
        const when = sitting(exam);
        return <li key={exam.id} aria-label={exam.title}>
          <div className="lib-exam-row">
            <div className="min-w-0 flex-1">
              <h3 className="text-base font-semibold tabular-nums text-[var(--color-text)]">{when ? `${when[1]}/${when[2]}` : exam.title}</h3>
              <p className="text-sm tabular-nums text-[var(--color-text-secondary)]">{exam.level} · {total(exam)} câu · {minutesOf(exam)} phút{best >= 0 && ` · Tốt nhất ${best}/${total(exam)}`}</p>
            </div>
            <button className={`study-button shrink-0 ${exam.id === primary ? 'study-button-primary' : ''}`} onClick={() => { if (!pending) save(s => ({ ...s, drafts: { ...s.drafts, [exam.id]: newDraft(exam) } })); setActiveId(exam.id); }}>{pending ? 'Tiếp tục' : 'Làm bài'}</button>
          </div>
          {pending && <div className="pb-3"><ConfirmButton label="Làm lại từ đầu" confirmLabel="Bấm lần nữa để xóa bài đang làm" onConfirm={() => save(s => { const { [exam.id]: _gone, ...drafts } = s.drafts; return { ...s, drafts }; })} /></div>}
          {history.length > 0 && <details className="pb-2">
            <summary className="hit cursor-pointer text-sm text-[var(--color-text-secondary)]">Lịch sử làm bài ({history.length})</summary>
            <ul className="mt-2 max-w-md space-y-1">{history.map(attempt => <li key={attempt.at}><button className="flex min-h-11 w-full items-center justify-between gap-3 rounded-lg px-2 text-left text-sm hover:bg-[var(--color-surface-hover)]" onClick={() => setViewing({ examId: exam.id, attempt })}><span>{new Date(attempt.at).toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' })}</span><span className="tabular-nums text-[var(--color-text-secondary)]">{score(attempt)}/{total(exam)} · {Math.round(attempt.sections.reduce((sum, section) => sum + section.secs, 0) / 60)} phút</span></button></li>)}</ul>
            <ConfirmButton label="Xóa lịch sử" confirmLabel="Bấm lần nữa để xóa hết lịch sử" onConfirm={() => save(s => { const { [exam.id]: _gone, ...history } = s.history; return { ...s, history }; })} />
          </details>}
        </li>;
      })}</ul>
    </section>)}
  </div>;
}

function Runner({ exam, draft, setDraft, finish, onReset, onLeave }: { exam: Exam; draft: Draft; setDraft: (draft: Draft) => void; finish: (draft: Draft) => void; onReset: () => void; onLeave: () => void }) {
  const section = exam.sections[draft.step];
  const [now, setNow] = useState(Date.now);
  useEffect(() => { const id = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(id); }, []);
  const limit = section.minutes * 60;
  const used = draft.startedAt ? Math.max(0, Math.floor((now - draft.startedAt) / 1000)) : 0;
  const remaining = limit - used;
  const sheet = draft.answers[section.id];
  const [wide, setWide] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const running = draft.startedAt !== null;
  const desktop = useDesktop();
  const textual = !exam.pdf;
  useEffect(() => {
    const sync = () => setFullscreen(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', sync);
    return () => { document.removeEventListener('fullscreenchange', sync); if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); };
  }, []);
  useEffect(() => {
    if (!running) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [running]);
  const toggleFullscreen = () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => {});

  // secs is indexed by section, so sections can be taken in any order; a null/missing slot means not done yet.
  const submit = useCallback((timeUp = false) => {
    const secs = [...draft.secs];
    secs[draft.step] = timeUp ? limit : Math.min(limit, draft.startedAt ? Math.floor((Date.now() - draft.startedAt) / 1000) : 0);
    const next: Draft = { ...draft, secs, startedAt: null, step: exam.sections.findIndex((_, i) => typeof secs[i] !== 'number') };
    if (next.step < 0) finish(next); else setDraft(next);
  }, [draft, exam.sections, finish, limit, setDraft]);
  useEffect(() => { if (draft.startedAt && remaining <= 0) submit(true); }, [draft.startedAt, remaining, submit]);

  if (!draft.startedAt) return <div className="study-panel mx-auto max-w-xl space-y-4 text-center">
    <h2 className="text-2xl font-semibold">{exam.title}</h2>
    <div className="grid gap-2">{exam.sections.map((entry, i) => { const done = typeof draft.secs[i] === 'number'; return <button key={entry.id} disabled={done} className={`study-button !h-auto !flex-col !items-start !justify-start gap-0.5 !py-2.5 text-left ${i === exam.sections.findIndex((_, at) => typeof draft.secs[at] !== 'number') ? 'study-button-primary' : ''}`} onClick={() => setDraft({ ...draft, step: i, startedAt: Date.now() })}><span className="inline-flex items-center gap-2">{done && <Check size={16} />}{entry.title}</span><span className="text-xs font-normal tabular-nums opacity-80">{flat(entry).length} câu · {entry.minutes} phút</span></button>; })}</div>
    <div className="flex flex-wrap justify-center gap-2"><button className="study-button" onClick={onLeave}>Thoát</button><ConfirmButton label="Hủy bài thi" confirmLabel="Bấm lần nữa để xóa bài" onConfirm={onReset} /></div>
  </div>;

  const blank = sheet.filter(value => !value).length;
  let counter = 0;
  const choose = (at: number, choice: number) => setDraft({ ...draft, answers: { ...draft.answers, [section.id]: sheet.map((value, i) => i === at ? (value === choice ? 0 : choice) : value) } });
  return createPortal(<div className="fixed inset-0 z-[100] flex flex-col gap-2 bg-[var(--color-bg)] p-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] sm:p-3" role="region" aria-label={`Đang thi ${exam.title}`}>
    <div className="study-panel flex flex-wrap items-center justify-between gap-x-4 gap-y-2 !px-4 !py-2">
      <div className="min-w-0 flex-1"><p className="lib-label">{exam.title}</p><p className="truncate font-semibold">{section.title}</p></div>
      <p role="timer" aria-label="Thời gian còn lại" className={`font-mono text-2xl tabular-nums sm:text-3xl ${remaining <= 300 ? 'text-[var(--color-error)]' : ''}`}>{clock(remaining)}</p>
      <div className="flex w-full items-center gap-2 sm:w-auto">
        <span className="mr-auto whitespace-nowrap text-sm tabular-nums text-[var(--color-text-secondary)]">{sheet.length - blank}/{sheet.length}<span className="max-sm:hidden"> câu</span></span>
        {!textual && <button className="study-button hit !min-h-9 whitespace-nowrap" aria-pressed={wide} onClick={() => setWide(!wide)} title="Ẩn phiếu để đề rộng hết cỡ">{wide ? 'Hiện phiếu' : 'Đề rộng'}</button>}
        {document.documentElement.requestFullscreen && <span className="hidden sm:inline-flex"><button className="study-button hit !min-h-9" aria-pressed={fullscreen} onClick={toggleFullscreen}>{fullscreen ? 'Thoát toàn màn hình' : 'Toàn màn hình'}</button></span>}
        <ConfirmButton primary label="Nộp bài" confirmLabel={blank ? `Còn ${blank} câu trống, nộp luôn?` : 'Bấm lần nữa để nộp'} onConfirm={() => submit()} />
        <button className="study-button hit !min-h-9 whitespace-nowrap" onClick={onLeave} title="Đồng hồ vẫn chạy khi bạn thoát">Thoát</button>
      </div>
    </div>
    {section.audio && exam.audio && <audio src={asset(exam.audio)} controls preload="metadata" className="h-10 w-full" aria-label="Audio phần nghe" />}
    <div className={`grid min-h-0 flex-1 gap-2 ${wide || textual ? '' : 'grid-rows-[minmax(0,1fr)_minmax(0,1fr)] lg:grid-cols-[minmax(0,1fr)_21rem] lg:grid-rows-none'}`}>
      {textual ? <div className="study-panel min-h-0 overflow-y-auto !p-4 sm:!p-6 lg:col-span-full"><div className="mx-auto max-w-3xl space-y-8">
        {section.groups.every(group => !group.questions) && <p className="study-copy" role="alert">Phần này chưa có nội dung câu hỏi. Thêm `pdf` hoặc `questions` vào đề (xem docs/exams.md).</p>}
        {section.groups.map(group => <fieldset key={group.label} className="space-y-4"><legend lang="ja" className="lib-label">{group.label}</legend>
          {group.instructions && <p lang="ja" className="font-jp font-semibold">{group.instructions}</p>}
          {group.passage && <p lang="ja" className="font-jp whitespace-pre-wrap rounded-xl bg-[var(--color-surface-alt)] p-4 leading-relaxed">{group.passage}</p>}
          {group.answers.map((_, index) => { const at = counter++; const question = group.questions?.[index]; return question && <div key={at} className="space-y-2"><p lang="ja" className="font-jp text-lg leading-relaxed"><span className="mr-2 tabular-nums text-[var(--color-text-secondary)]">{index + 1}.</span>{question.prompt}</p>
            <div className="grid gap-2 sm:grid-cols-2" role="group" aria-label={`${group.label} câu ${index + 1}`}>{question.options.map((option, i) => <button key={i} lang="ja" aria-pressed={sheet[at] === i + 1} onClick={() => choose(at, i + 1)} className={`study-button !h-auto !min-h-11 !justify-start !whitespace-normal !py-2 text-left font-jp ${sheet[at] === i + 1 ? CHOSEN : ''}`}><span className="mr-2 tabular-nums">{i + 1}</span>{option}</button>)}</div></div>; })}
        </fieldset>)}
      </div></div> : <><div className="flex min-h-0 flex-col gap-1">
        {desktop ? <iframe title={`Đề thi ${exam.title}`} src={`${asset(exam.pdf)}#toolbar=1&navpanes=0&view=FitH`} className="min-h-0 w-full flex-1 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)]" /> : <PdfPages src={asset(exam.pdf)} />}
        <a className="self-end text-xs text-[var(--color-text-secondary)] underline" href={asset(exam.pdf)} target="_blank" rel="noreferrer">Không xem được đề? Mở PDF ở tab mới</a>
      </div>
      <div className={`study-panel min-h-0 space-y-4 overflow-y-auto !p-4 ${wide ? 'hidden' : ''}`} aria-label="Phiếu trả lời" hidden={textual}>
        {section.groups.map(group => <fieldset key={group.label} className="space-y-1.5"><legend lang="ja" className="lib-label mb-1">{group.label}</legend>
          {group.answers.map((_, index) => { const at = counter++; return <div key={at} className="flex items-center gap-2 lg:justify-between"><span className="w-7 text-sm tabular-nums text-[var(--color-text-secondary)]">{index + 1}</span><div className="grid flex-1 grid-cols-4 gap-2 lg:flex lg:flex-none lg:gap-1.5" role="group" aria-label={`${group.label} câu ${index + 1}`}>{[1, 2, 3, 4].map(choice => <button key={choice} aria-pressed={sheet[at] === choice} className={`study-button !min-h-10 !p-0 lg:hit !min-h-9 lg:!w-11 ${sheet[at] === choice ? CHOSEN : ''}`} onClick={() => choose(at, choice)}>{choice}</button>)}</div></div>; })}
        </fieldset>)}
      </div></>}
    </div>
  </div>, document.body);
}

const CHIP = 'inline-flex h-9 w-11 items-center justify-center rounded-lg border text-sm tabular-nums';
/** Review chip: the right answer is green (solid when picked, tinted when missed), a wrong pick is red. */
const chipTone = (choice: number, key: number, got: number | undefined) => choice === key
  ? got === key ? 'border-[var(--color-success)] bg-[var(--color-success)] text-white' : 'border-[var(--color-success)] bg-[color-mix(in_srgb,var(--color-success)_14%,transparent)] font-semibold text-[var(--color-success)]'
  : choice === got ? 'border-[var(--color-error)] bg-[var(--color-error)] text-white' : 'border-[var(--color-border)] text-[var(--color-text-tertiary)]';

function Result({ exam, attempt, onBack, onRetry }: { exam: Exam; attempt: Attempt; onBack: () => void; onRetry: () => void }) {
  const correct = attempt.sections.reduce((sum, section) => sum + section.correct, 0);
  const secs = attempt.sections.reduce((sum, section) => sum + section.secs, 0);
  const desktop = useDesktop();
  const [paper, setPaper] = useState(false);
  return <div className="space-y-6">
    <PageHeading title={`Kết quả · ${exam.title}`} subtitle={`${new Date(attempt.at).toLocaleString('vi-VN', { dateStyle: 'medium', timeStyle: 'short' })} · đúng ${correct}/${total(exam)} câu · ${Math.round(secs / 60)} phút`} action={<div className="flex gap-2"><button className="study-button" onClick={onBack}>Danh sách đề</button><button className="study-button study-button-primary" onClick={onRetry}><RotateCcw size={16} /> Làm lại</button></div>} />
    <div className="grid gap-2 sm:grid-cols-3 sm:gap-3">{exam.sections.map((section, index) => { const result = attempt.sections[index]; return <div key={section.id} className="study-panel max-sm:flex max-sm:items-center max-sm:gap-3 max-sm:!py-3"><p className="lib-label max-sm:flex-1">{section.title}</p><p className="text-2xl font-semibold tabular-nums sm:text-3xl">{result.correct}<span className="text-lg text-[var(--color-text-secondary)]">/{result.total}</span></p><p className="text-xs text-[var(--color-text-secondary)] sm:text-sm">{clock(result.secs)}<span className="max-sm:hidden"> / {section.minutes}:00 phút</span></p></div>; })}</div>
    <p className="flex flex-wrap gap-x-5 gap-y-1 text-sm text-[var(--color-text-secondary)]"><span className="inline-flex items-center gap-1.5"><i className="size-3 rounded bg-[var(--color-success)]" />Bạn chọn đúng</span><span className="inline-flex items-center gap-1.5"><i className="size-3 rounded bg-[var(--color-error)]" />Bạn chọn sai</span><span className="inline-flex items-center gap-1.5"><i className="size-3 rounded border border-[var(--color-success)] bg-[color-mix(in_srgb,var(--color-success)_14%,transparent)]" />Đáp án đúng</span></p>
    <div className={exam.pdf ? 'grid gap-4 lg:grid-cols-[minmax(0,1fr)_24rem] lg:items-start' : ''}>
      {exam.pdf && desktop && <iframe title={`Đề thi ${exam.title}`} src={`${asset(exam.pdf)}#toolbar=1&navpanes=0&view=FitH`} className="sticky top-2 h-[calc(100vh-1rem)] w-full rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)]" />}
      <div className="space-y-4">
        {exam.pdf && !desktop && <div className="sticky top-0 z-10 space-y-2 bg-[var(--color-bg)] pb-2"><button className="study-button w-full" aria-pressed={paper} onClick={() => setPaper(!paper)}>{paper ? 'Ẩn đề' : 'Xem đề'}</button>{paper && <div className="flex h-[45dvh] flex-col"><PdfPages src={asset(exam.pdf)} /></div>}</div>}
    {exam.sections.map(section => { const mine = attempt.answers[section.id] ?? []; let at = 0; const wrong = flat(section).filter((key, i) => mine[i] !== key).length;
      return <section key={section.id} className="study-panel space-y-4"><h3 className="text-lg font-semibold">{section.title} · {wrong ? <span className="text-[var(--color-error)]">sai/trống {wrong} câu</span> : <span className="inline-flex items-center gap-1 text-[var(--color-success)]"><Check size={16} /> đúng hết</span>}</h3>
        <div className={`grid gap-x-10 gap-y-6 sm:grid-cols-2 ${exam.pdf ? 'lg:grid-cols-1' : 'xl:grid-cols-3'}`}>{section.groups.map(group => <fieldset key={group.label} className="space-y-1.5"><legend lang="ja" className="lib-label mb-1">{group.label}</legend>
          {group.answers.map((key, index) => { const got = mine[at++]; return <div key={index} className="flex items-center gap-2"><span className="w-6 text-sm tabular-nums text-[var(--color-text-secondary)]">{index + 1}</span>
            <div className="flex gap-1.5">{[1, 2, 3, 4].map(choice => <span key={choice} role="img" aria-label={`${choice}${choice === key ? ', đáp án đúng' : ''}${choice === got && choice !== key ? ', bạn chọn' : ''}`} className={`${CHIP} ${chipTone(choice, key, got)}`}>{choice}</span>)}</div>
            {!got && <span className="text-xs text-[var(--color-text-tertiary)]">trống</span>}</div>; })}
        </fieldset>)}</div></section>; })}
      </div>
    </div>
    {(exam.answerPdf || exam.scriptPdf) && <div className="flex flex-wrap gap-2">{exam.answerPdf && <a className="study-button" href={asset(exam.answerPdf)} target="_blank" rel="noreferrer"><ExternalLink size={16} /> Đáp án chi tiết</a>}{exam.scriptPdf && <a className="study-button" href={asset(exam.scriptPdf)} target="_blank" rel="noreferrer"><ExternalLink size={16} /> Script phần nghe</a>}</div>}
  </div>;
}
