import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ChevronRight } from '@/components/ui/icons';
import { Segmented } from '@/components/library/LibraryParts';
import { Seal } from '@/components/ui/Seal';
import { PageHeading } from '@/components/ui/StudyUI';
import { useLearningStorage } from '@/hooks/useApp';
import { LAST_KEY, lessonKey, lessonSteps, levelLessons, OLD_SCORE_KEY, passed, PLACE_KEY, savedScore, SCORE_KEY, type LastLesson, type LessonChecks, type LessonGroup, type LessonLevel, type Scores } from '@/lib/lessons';
import { TARGET_LEVEL_KEY } from '@/lib/targetLevel';
import data from '@/data/lessons/n4n3.json';
import checks from '@/data/lessons/n4n3-check.json';
import n2 from '@/data/guide/N2.md?raw';
import '../library/library.css';
import './lessons.css';
import { LessonPlayer, TopPairs } from './LessonPlayer';

const GROUPS = data as LessonGroup[];
const CHECKS = checks as LessonChecks;
const LEVELS: LessonLevel[] = ['N4', 'N3', 'N2'];
const LESSONS = Object.fromEntries(LEVELS.map(level => [level, levelLessons(level, GROUPS, n2)])) as Record<LessonLevel, LessonGroup[]>;
const lessonLink = (level: LessonLevel, number: number) => `?bai=${level.toLowerCase()}-${number}`;

/** Grammar lessons: the list of lessons, or the one named in the address, so Back closes it and links can be shared. */
export function LessonsPage() {
  const [params] = useSearchParams();
  const bai = params.get('bai') ?? '';
  const match = bai.match(/^n([234])-(\d+)$/);
  const level = match ? `N${match[1]}` as LessonLevel : null;
  const index = match ? Number(match[2]) - 1 : -1;
  const open = level && LESSONS[level][index];
  const [left, setLeft] = useState(false);
  if (!left && (open || bai === 'cap')) setLeft(true);

  if (level && open) return <LessonPlayer key={bai} level={level} lessons={LESSONS[level]} index={index} checks={CHECKS} groups={GROUPS} lessonLink={lessonLink}/>;
  if (bai === 'cap') return <TopPairs tops={CHECKS.top} lessons={LESSONS.N3} lessonLink={lessonLink}/>;
  return <Index returned={left}/>;
}

function Index({ returned }: { returned: boolean }) {
  const storage = useLearningStorage();
  const [last] = useState(() => storage.getJSON<LastLesson>(LAST_KEY, {}) ?? {});
  const [level, setLevel] = useState<LessonLevel>(() => {
    const target = last.level ?? storage.getJSON<string | null>(TARGET_LEVEL_KEY, null);
    return target === 'N5' ? 'N4' : target === 'N1' ? 'N2' : LEVELS.find(l => l === target) ?? 'N4';
  });
  const list = useRef<HTMLOListElement>(null);
  useEffect(() => { if (returned) list.current?.querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest' }); }, [returned]);

  const scores = storage.getJSON<Scores>(SCORE_KEY, {}) ?? {};
  const old = storage.getJSON<Scores>(OLD_SCORE_KEY, {}) ?? {};
  const places = storage.getJSON<Record<string, string>>(PLACE_KEY, {}) ?? {};
  const rows = LESSONS[level].map((group, i) => {
    const score = savedScore(scores, old, level, group.id);
    const count = group.pats.length;
    let started = '';
    const place = places[lessonKey(level, group.id)];
    if (place) {
      const { steps } = lessonSteps(level, LESSONS[level], i, CHECKS, GROUPS);
      const at = steps.findIndex(step => step.key === place);
      if (at >= 0) started = steps[at].kind === 'check' ? 'Đang làm phần kiểm tra' : count ? `Đang học: mẫu ${Math.max(1, steps.slice(0, at + 1).filter(s => s.kind === 'pat').length)}/${count}` : 'Đang học';
    }
    const size = count ? `${count} mẫu` : `${group.pairs.length} cặp`;
    return { group, number: i + 1, score, started, done: passed(score), about: started || (score?.total ? `${size}, kiểm tra ${score.right}/${score.total}` : size) };
  });
  const opened = rows[(last[level] ?? 0) - 1];
  const next = rows.find(row => !row.done);
  const current = (opened && !opened.done ? opened : next) ?? opened ?? rows[0];

  function choose(next: LessonLevel) {
    setLevel(next);
    storage.setJSON(LAST_KEY, { ...storage.getJSON<LastLesson>(LAST_KEY, {}), level: next });
  }

  return <div className="study-page lib-page">
    <PageHeading title="Bài giảng ngữ pháp" subtitle="Học lần lượt từ trên xuống."/>
    <div><Segmented label="Cấp độ" options={LEVELS.map(value => ({ value, label: value }))} value={level} onChange={choose}/></div>
    <ol ref={list} className="lib-route lib-route-practice lp-index" aria-label={`Bài học ${level}`}>
      {rows.map(row => {
        const isCurrent = row === current;
        const body = <>
          <span className="lib-glyph" aria-hidden="true">{row.number}</span>
          <span className="lib-route-text">
            <span className="lib-route-name !items-center">
              <span><span className="sr-only">Bài {row.number}. </span>{row.group.name}</span>
              {row.done && <><Seal glyph="済" size="sm" tone="var(--color-seal)" tilt={-6}/><span className="sr-only">Đã xong</span></>}
            </span>
            <span className="lib-route-about">{row.about}</span>
          </span>
        </>;
        return <li key={row.group.id} aria-current={isCurrent ? 'step' : undefined}>
          {isCurrent
            ? <div className="lib-route-row lib-route-current">{body}
              <span className="lib-route-side"><Link to={lessonLink(level, row.number)} state={{ inApp: true }} className="study-button study-button-primary">{!next ? 'Ôn lại' : row.started ? 'Học tiếp' : row.score?.total ? 'Học lại' : 'Bắt đầu học'}</Link></span>
            </div>
            : <Link to={lessonLink(level, row.number)} state={{ inApp: true }} className="lib-route-row focus-ring">{body}<ChevronRight size={18} className="lib-route-go"/></Link>}
        </li>;
      })}
      {level === 'N3' && <li>
        <Link to="?bai=cap" state={{ inApp: true }} className="lib-route-row focus-ring">
          <span className="lib-glyph" lang="ja" aria-hidden="true">対</span>
          <span className="lib-route-text">
            <span className="lib-route-name">15 cặp hay ra thi</span>
            <span className="lib-route-about">Mỗi cặp một câu tự hỏi để chọn đúng</span>
          </span>
          <ChevronRight size={18} className="lib-route-go"/>
        </Link>
      </li>}
    </ol>
  </div>;
}
