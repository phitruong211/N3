import { useState } from 'react';
import { AppDialog } from '@/components/ui/AppDialog';
import type { SlimDeck } from '@/lib/dailySession';
import type { DeckLevel } from '@/lib/deckCatalog';
import { EXAM_LEVELS, forecast, forecastSentence, missingNote, nextSittings, sittingLabel, type ExamGoal as Goal, type ExamLevel } from '@/lib/examGoal';
import type { SRSCard, StudyDay } from '@/types';

export function ExamGoal({ goal, decks, srsCards, from, studyDays, planned, now, onChange }: {
  goal: (Goal & { past: boolean }) | null;
  decks: SlimDeck[]; srsCards: SRSCard[]; from: DeckLevel; studyDays: StudyDay[]; planned: number; now: Date;
  onChange: (goal: Goal | null) => void;
}) {
  const [open, setOpen] = useState(false);
  const save = (next: Goal | null) => { setOpen(false); onChange(next); };
  const result = goal && !goal.past ? forecast({ decks, srsCards, from, level: goal.level, studyDays, planned, sitting: goal.sitting, now }) : null;

  return <section className="today-exam" aria-label="Mục tiêu thi JLPT">
    {!goal && <button className="today-link hit" onClick={() => setOpen(true)}>Đặt mục tiêu thi JLPT</button>}
    {goal?.past && <p className="today-exam-past">Kỳ thi {sittingLabel(goal.sitting)} đã qua. <button className="today-link hit" onClick={() => setOpen(true)}>Chọn kỳ mới</button></p>}
    {goal && result && <>
      <header>
        <h2>JLPT {goal.level}, {sittingLabel(goal.sitting)}</h2>
        <button className="today-link hit" aria-label="Đổi mục tiêu thi" onClick={() => setOpen(true)}>Đổi</button>
        <p>còn {result.days < 14 ? `${result.days} ngày` : `${Math.floor(result.days / 7)} tuần`}</p>
      </header>
      <p>{forecastSentence(result, { from, level: goal.level, planned })}</p>
      {missingNote(decks, goal.level) && <p>{missingNote(decks, goal.level)}</p>}
      {/* Today to the sitting; the mark is where the cards run out. */}
      <div className="today-exam-line" aria-hidden="true">
        {'runOut' in result && result.runOut < 1 && <i style={{ left: `${result.runOut * 100}%` }}/>}
      </div>
    </>}
    {open && <ExamDialog goal={goal} level={from} now={now} onSave={save} onClose={() => setOpen(false)}/>}
  </section>;
}

function ExamDialog({ goal, level, now, onSave, onClose }: {
  goal: (Goal & { past: boolean }) | null; level: DeckLevel; now: Date; onSave: (goal: Goal | null) => void; onClose: () => void;
}) {
  const sittings = nextSittings(now);
  const [chosen, setChosen] = useState<ExamLevel>(goal?.level ?? (level === 'N1' ? 'N2' : level));
  const [sitting, setSitting] = useState(goal && sittings.includes(goal.sitting) ? goal.sitting : sittings[0]);
  return <AppDialog open title="Mục tiêu thi JLPT" onClose={onClose} footer={<div className="exam-actions">
    {goal && <button className="study-button" onClick={() => onSave(null)}>Bỏ mục tiêu</button>}
    <button className="study-button study-button-primary" onClick={() => onSave({ level: chosen, sitting })}>Lưu mục tiêu</button>
  </div>}>
    <div className="today-choices exam-choices">
      <fieldset>
        <legend>Cấp độ</legend>
        <div>{EXAM_LEVELS.map(value => <label key={value}>
          <input type="radio" name="exam-level" checked={chosen === value} onChange={() => setChosen(value)}/><strong>{value}</strong>
        </label>)}</div>
      </fieldset>
      <fieldset className="exam-sittings">
        <legend>Kỳ thi</legend>
        <div>{sittings.map(value => <label key={value}>
          <input type="radio" name="exam-sitting" checked={sitting === value} onChange={() => setSitting(value)}/><strong>{sittingLabel(value).replace('t', 'T')}</strong>
        </label>)}</div>
      </fieldset>
      <p className="today-note">Ngày thi chính thức do ban tổ chức công bố.</p>
    </div>
  </AppDialog>;
}
