// ============================================================
// Quiz Mode
// ============================================================
// Principles:
// - Testing Effect: Frequent quizzing strengthens memory
// - Hick's Law: 4 options per question (optimal choice count)
// - Immediate Feedback: Correct/incorrect shown instantly
// - Dopamine without addiction: Satisfying correct feedback
//   without streaks, points, or leaderboards
// ============================================================

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useApp } from '@/hooks/useApp';
import { generateQuiz, isTypedCorrect, isTypedQuiz, quizPoolSize } from '@/lib/quiz';
import type { JlptLevel, QuizQuestion, QuizType } from '@/types';
import { CheckCircle, XCircle, RotateCcw } from '@/components/ui/icons';
import { Seal } from '@/components/ui/Seal';
import { PageHeading } from '@/components/ui/StudyUI';
import { Segmented } from '@/components/library/LibraryParts';
import { ChevronRight } from '@/components/ui/icons';
import { JLPT_LEVELS, startLevel, TARGET_LEVEL_KEY } from '@/lib/targetLevel';

// `sample` and `ask` sketch the question each type puts to the learner.
const GROUPS: { title: string; types: { type: QuizType; title: string; description: string; sample: string; ask: string }[] }[] = [
  { title: 'Từ vựng', types: [
    { type: 'vocab-meaning', title: 'Từ → Nghĩa', description: 'Nhìn từ Nhật, chọn nghĩa tiếng Việt', sample: '水', ask: 'nghĩa?' },
    { type: 'vocab-reading', title: 'Từ → Cách đọc', description: 'Nhìn từ Nhật, chọn cách đọc', sample: '水', ask: 'đọc?' },
    { type: 'vocab-reverse', title: 'Nghĩa → Từ', description: 'Nhìn nghĩa tiếng Việt, chọn từ Nhật', sample: 'nước', ask: 'từ?' },
    { type: 'typing', title: 'Gõ cách đọc', description: 'Tự gõ cách đọc bằng kana hoặc romaji', sample: '水', ask: 'gõ…' },
  ] },
  { title: 'Kanji', types: [
    { type: 'kanji-meaning', title: 'Kanji → Hán Việt', description: 'Nhìn chữ, chọn âm Hán Việt', sample: '山', ask: 'âm?' },
  ] },
  { title: 'Ngữ pháp', types: [
    { type: 'grammar-meaning', title: 'Mẫu → Nghĩa', description: 'Nhìn mẫu ngữ pháp, chọn nghĩa', sample: '〜たい', ask: 'nghĩa?' },
    { type: 'grammar-sentence', title: 'Câu → Mẫu', description: 'Đọc câu ví dụ, chọn mẫu ngữ pháp được dùng', sample: '行けば', ask: 'mẫu?' },
  ] },
];

export function QuizPage() {
  const { vocabulary, kanji, grammar, storage } = useApp();
  const [sessionActive, setSessionActive] = useState(false);
  const [quizType, setQuizType] = useState<QuizType>('vocab-meaning');
  const [questions, setQuestions] = useState<QuizQuestion[]>([]);
  const [level, setLevel] = useState<'all' | JlptLevel>(() => startLevel(storage.getJSON(TARGET_LEVEL_KEY, 'all'), JLPT_LEVELS));
  const [round, setRound] = useState(0);
  const pools = useMemo(() => {
    const at = <T extends { level: string }>(items: T[]) => level === 'all' ? items : items.filter(item => item.level === level);
    return { vocabulary: at(vocabulary), kanji: at(kanji), grammar: at(grammar) };
  }, [vocabulary, kanji, grammar, level]);
  // Only offer levels the library has content for.
  const levels = useMemo(() => JLPT_LEVELS.filter(value => [...vocabulary, ...kanji, ...grammar].some(item => item.level === value)), [vocabulary, kanji, grammar]);

  const startQuiz = useCallback(
    (type: QuizType) => {
      setQuizType(type);
      setQuestions(generateQuiz(type, pools, 10));
      setRound(value => value + 1);
      setSessionActive(true);
    },
    [pools]
  );

  if (sessionActive && questions.length > 0) {
    return (
      <QuizSession
        key={round} // a new round starts from question 1
        questions={questions}
        onFinish={() => setSessionActive(false)}
        onRetry={() => startQuiz(quizType)}
      />
    );
  }

  // Four options need at least four distinct items; a level without that content hides the type.
  const groups = GROUPS.map(group => ({ ...group, types: group.types.map(item => ({ ...item, count: quizPoolSize(item.type, pools) })).filter(item => item.count >= 4) })).filter(group => group.types.length);

  return (
    <div className="study-page lib-page">
      <PageHeading title="Trắc nghiệm" subtitle="Mỗi lượt 10 câu." />

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="h-scroll flex"><Segmented label="Cấp độ" options={(['all', ...levels] as const).map(value => ({ value, label: value === 'all' ? 'Tất cả' : value }))} value={level} onChange={setLevel} /></div>
        <button className="study-button study-button-primary" disabled={!groups.some(group => group.types.some(item => item.type === 'vocab-meaning'))} onClick={() => startQuiz('vocab-meaning')}>Làm nhanh 10 câu</button>
      </div>

      {groups.map(group => <section key={group.title} aria-label={group.title}>
        <h2 className="mb-1 text-base font-semibold text-[var(--color-text)]">{group.title}</h2>
        <ul className="lib-quiz">
          {group.types.map(item => <li key={item.type}>
            <button type="button" className="lib-quiz-row focus-ring" onClick={() => startQuiz(item.type)}>
              <span className="lib-quiz-sample" aria-hidden="true"><span lang="ja">{item.sample}</span><small>{item.ask}</small></span>
              <span className="min-w-0 flex-1">
                <span className="block text-base font-semibold text-[var(--color-text)]">{item.title}</span>
                <span className="block text-sm text-[var(--color-text-secondary)]">{item.description}</span>
                <span className="block text-xs tabular-nums text-[var(--color-text-tertiary)]">{item.count.toLocaleString('vi-VN')} mục</span>
              </span>
              <ChevronRight size={18} className="shrink-0 text-[var(--color-text-tertiary)]" />
            </button>
          </li>)}
        </ul>
      </section>)}
    </div>
  );
}

// ============================================================
// Quiz Session
// ============================================================

export function QuizSession({
  questions,
  onFinish,
  onRetry,
  onDone,
  exitLabel = 'Thoát',
  renderHeader,
}: {
  questions: QuizQuestion[];
  onFinish: () => void;
  onRetry?: () => void;
  /** Takes over after the last question, in place of the summary screen. */
  onDone?: (result: { correct: number; total: number; missed: QuizQuestion[] }) => void;
  exitLabel?: string;
  /** A host flow's own header, given "3 / 5"; the screen then drops its bar, score and shortcut band. */
  renderHeader?: (position: string) => React.ReactNode;
}) {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [selectedAnswer, setSelectedAnswer] = useState<string | null>(null);
  const [answered, setAnswered] = useState(false);
  const [correctCount, setCorrectCount] = useState(0);
  const [done, setDone] = useState(false);
  const [missed, setMissed] = useState<QuizQuestion[]>([]);
  const { toggleBookmark, isBookmarked, setCurrentPage } = useApp();
  // Saved items form the "Thẻ đã lưu" deck on the review pages, so a wrong answer comes back on its own schedule.
  const unsaved = missed.filter(q => !isBookmarked(q.itemId));
  const saveMissed = () => unsaved.forEach(q => toggleBookmark(q.itemId, q.itemType));

  const current = questions[currentIndex];
  const isCorrect = selectedAnswer === current?.correctAnswer;

  const typed = current ? isTypedQuiz(current.type) : false;
  const [draft, setDraft] = useState('');
  const handleAnswer = useCallback(
    (given: string) => {
      if (answered) return;
      // A typed reading counts in kana or romaji; store it as the exact answer so the rest reads one value.
      const answer = isTypedQuiz(current.type) && isTypedCorrect(given, current.correctAnswer) ? current.correctAnswer : given;
      setSelectedAnswer(answer);
      setAnswered(true);
      if (answer === current.correctAnswer) {
        setCorrectCount((c) => c + 1);
      } else {
        setMissed(list => [...list, current]);
      }
    },
    [answered, current]
  );

  const handleNext = useCallback(() => {
    if (currentIndex < questions.length - 1) {
      setCurrentIndex((i) => i + 1);
      setSelectedAnswer(null);
      setAnswered(false);
      setDraft('');
    } else if (onDone) {
      onDone({ correct: correctCount, total: questions.length, missed });
    } else {
      setDone(true);
    }
  }, [currentIndex, questions.length, onDone, correctCount, missed]);

  // Keyboard: 1-4 for options, Enter/Space for next
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { onFinish(); return; }
      if (done) return;
      if (!answered && current) {
        if (typed) return; // the form owns the keyboard while typing
        const num = parseInt(e.key);
        if (num >= 1 && num <= current.options.length) handleAnswer(current.options[num - 1]);
      } else if (answered && (e.key === ' ' || e.key === 'Enter')) {
        e.preventDefault();
        handleNext();
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [answered, done, current, typed, handleAnswer, handleNext, onFinish]);

  // Session summary (Peak-End Rule)
  if (done) {
    const accuracy = Math.round((correctCount / questions.length) * 100);
    return (
      <div className="fixed inset-0 z-50 bg-[var(--color-bg)] flex flex-col items-center justify-center-safe overflow-y-auto p-6 text-center space-y-8 select-none">
        <Seal glyph={accuracy >= 70 ? '合' : '再'} tone={accuracy >= 70 ? 'var(--color-success)' : 'var(--color-warning)'} className="!w-20 !h-20 [--seal:80px]" />
        <div className="space-y-1">
          <h2 className="study-title">
            Đã hoàn thành
          </h2>
          <p className="text-sm text-[var(--color-text-secondary)]">
            {accuracy >= 80
              ? 'Bạn đã nhớ rất tốt.'
              : accuracy >= 60
              ? 'Tiếp tục ôn để nhớ chắc hơn.'
              : 'Thử học lại các mục chưa nhớ.'}
          </p>
        </div>
        <div className="space-y-1">
          <div className="text-6xl font-semibold text-[var(--color-text)] tracking-tight">
            {accuracy}%
          </div>
          <div className="text-sm font-medium text-[var(--color-text-secondary)]">
            {correctCount} / {questions.length} câu đúng
          </div>
        </div>
        {missed.length > 0 && <div className="w-full max-w-md space-y-3 text-left">
          <p className="text-sm font-semibold text-[var(--color-text)]">Câu chưa đúng</p>
          <ul className="divide-y divide-[var(--color-border)] rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)]">
            {missed.map(q => <li key={q.id} className="flex items-baseline justify-between gap-3 px-4 py-2.5">
              <span className="font-jp text-lg text-[var(--color-text)]">{q.prompt}</span>
              <span className="text-right text-sm text-[var(--color-text-secondary)]">{q.correctAnswer}</span>
            </li>)}
          </ul>
          {unsaved.length > 0
            ? <button className="study-button w-full" onClick={saveMissed}>Lưu {unsaved.length} mục sai vào Thẻ đã lưu để ôn</button>
            : <button className="study-button w-full" onClick={() => setCurrentPage('srs')}>Đã lưu · Mở Ôn tập</button>}
        </div>}
        <div className="flex gap-4 pt-4">
          {onRetry && <button
            onClick={onRetry}
            className="study-button study-button-primary"
          >
            <RotateCcw size={16} />
            <span>Làm lại</span>
          </button>}
          <button
            onClick={onFinish}
            className="study-button"
          >
            Về chọn bài
          </button>
        </div>
      </div>
    );
  }

  if (!current) return null;

  return (
    <div className="fixed inset-0 z-50 bg-[var(--color-bg)] flex flex-col justify-between select-none overflow-y-auto">
      {/* Top bar */}
      {renderHeader ? renderHeader(`${currentIndex + 1} / ${questions.length}`) : <div className="flex items-center justify-between gap-3 px-4 py-4 sm:px-8 sm:py-6">
        <button
          onClick={onFinish}
          className="study-button !border-transparent hover:!border-[var(--color-border)]"
        >
          <span>{exitLabel}</span>
        </button>

        {/* Progress bar */}
        <div className="flex items-center gap-4">
          <span className="text-xs tabular-nums font-medium text-[var(--color-text-secondary)]">
            Câu {currentIndex + 1} / {questions.length}
          </span>
          <div className="hidden w-32 h-1.5 rounded-full bg-[var(--color-surface-alt)] overflow-hidden sm:block">
            <div
              className="h-full rounded-full bg-[var(--color-accent)] transition-all duration-300"
              style={{
                width: `${((currentIndex + 1) / questions.length) * 100}%`,
              }}
            />
          </div>
          <span className="text-xs tabular-nums font-medium text-[var(--color-success)]">
            {correctCount} đúng
          </span>
        </div>

        <div className="w-24 text-right text-xs text-[var(--color-text-tertiary)] hidden sm:block">
          Tự kiểm tra
        </div>
      </div>}

      {/* Question canvas */}
      <div className="flex-1 flex flex-col items-center justify-center px-4 py-6 max-w-2xl mx-auto w-full space-y-8 sm:px-6">
        {/* Under a host header, phones put the question in the upper half and the answers by the thumb. */}
        <div className={`text-center space-y-3 ${renderHeader ? 'flex flex-1 flex-col justify-center sm:block sm:flex-none' : ''}`}>
          <div className={`font-jp-serif break-words font-semibold text-[var(--color-text)] ${current.prompt.length > 12 ? 'text-2xl md:text-3xl' : 'text-4xl md:text-6xl'}`}>
            {current.prompt}
          </div>
          {current.promptSub && (
            <div className="text-sm tabular-nums text-[var(--color-text-tertiary)]">
              {current.promptSub}
            </div>
          )}
        </div>

        {typed && <form className="w-full space-y-3" onSubmit={event => { event.preventDefault(); if (!answered && draft.trim()) handleAnswer(draft); }}>
          <label className="block text-sm font-semibold text-[var(--color-text)]">Cách đọc
            <input className="study-input mt-2 select-text font-jp text-lg" value={draft} onChange={event => setDraft(event.target.value)} readOnly={answered}
              autoFocus autoComplete="off" autoCapitalize="none" spellCheck={false} lang="ja" placeholder="がっこう hoặc gakkou"/>
          </label>
          {!answered && <button type="submit" className="study-button study-button-primary w-full" disabled={!draft.trim()}>Kiểm tra</button>}
        </form>}

        {/* Options grid (Hick's Law: exactly 4 choices) */}
        <div className="w-full space-y-3">
          {current.options.map((option, i) => {
            let optionStyle =
              'bg-[var(--color-surface)] border-[var(--color-border)] hover:border-[var(--color-border-strong)]';

            if (answered) {
              if (option === current.correctAnswer) {
                optionStyle =
                  'bg-[var(--color-success-subtle)] border-[var(--color-success)] text-[var(--color-text)]';
              } else if (option === selectedAnswer && !isCorrect) {
                optionStyle =
                  'bg-[var(--color-error-subtle)] border-[var(--color-error)] text-[var(--color-text)]';
              } else {
                optionStyle =
                  'bg-[var(--color-surface)] border-[var(--color-border)] opacity-40';
              }
            }

            return (
              <button
                key={i}
                onClick={() => handleAnswer(option)}
                disabled={answered}
                className={`
                  w-full flex items-center gap-4 px-4 py-3 rounded-xl border sm:px-5 sm:py-4
                  text-left transition-all duration-150 shadow-xs
                  ${
                    answered
                      ? 'cursor-default'
                      : 'cursor-pointer hover:bg-[var(--color-surface-hover)]'
                  }
                  focus-ring ${optionStyle}
                `}
              >
                <kbd className="kbd-shortcut shrink-0">{i + 1}</kbd>
                <span className="text-base font-medium text-[var(--color-text)] flex-1">
                  {option}
                </span>
                {answered && option === current.correctAnswer && (
                  <CheckCircle
                    size={20}
                    className="text-[var(--color-success)] shrink-0"
                  />
                )}
                {answered &&
                  option === selectedAnswer &&
                  !isCorrect && (
                    <XCircle
                      size={20}
                      className="text-[var(--color-error)] shrink-0"
                    />
                  )}
              </button>
            );
          })}
        </div>

        {/* Feedback pill */}
        {answered && (
          <div className="w-full space-y-4 pt-2">
            <div
              className={`px-5 py-4 rounded-2xl text-sm font-medium flex items-center justify-between border ${
                isCorrect
                  ? 'bg-[var(--color-success-subtle)] border-[var(--color-success)]/20 text-[var(--color-success)]'
                  : 'bg-[var(--color-error-subtle)] border-[var(--color-error)]/20 text-[var(--color-error)]'
              }`}
            >
              <div>
                <strong>{isCorrect ? '✓ Đúng' : '✗ Chưa đúng'}</strong> —{' '}
                <span className="text-[var(--color-text)] font-normal">
                  {current.explanation}
                </span>
              </div>
            </div>

            <button
              onClick={handleNext}
              className="study-button study-button-primary w-full"
            >
              <span>
                {currentIndex < questions.length - 1
                  ? 'Câu tiếp theo'
                  : 'Xem kết quả'}
              </span>
              <kbd className="hidden rounded bg-white/20 px-2 py-0.5 font-sans text-[11px] sm:inline">
                Space / Enter
              </kbd>
            </button>
          </div>
        )}
      </div>

      {/* Bottom shortcut bar */}
      <div className={`hidden px-4 py-3 text-center text-xs text-[var(--color-text-tertiary)] ${renderHeader ? '[@media(hover:hover)]:sm:block' : 'border-t border-[var(--color-border)] bg-[var(--color-surface)] sm:block'}`}>
        <span>{typed ? <>Gõ rồi nhấn <kbd className="kbd-shortcut">Enter</kbd></> : <>Nhấn <kbd className="kbd-shortcut">1–4</kbd> để chọn</>}</span>
        <span className="mx-2">·</span>
        <span><kbd className="kbd-shortcut">Space</kbd> / <kbd className="kbd-shortcut">Enter</kbd> để tiếp tục</span>
        <span className="mx-2">·</span>
        <span><kbd className="kbd-shortcut">Esc</kbd> để thoát</span>
      </div>
    </div>
  );
}
