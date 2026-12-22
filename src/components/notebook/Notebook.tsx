// A finished volume of twenty pages, bound the Japanese way (和綴じ): it opens right to left, so it is stitched on the right.
import { useEffect, useId, type CSSProperties } from 'react';
import { INKS } from '@/config/ink';
import { BOOK_PAGES, kanjiNumber, shortDate, type Book } from '@/lib/notebook';
import './notebook.css';

const HOLES = [22, 62, 106, 146];
/** The stitching: one run along the holes, out to both ends, and a turn round the spine at every hole. */
const THREAD = `M103 3V165 ${HOLES.map(y => `M103 ${y}H118`).join(' ')}`;

/** Without `book`, the outline of the volume still being written. */
export function Notebook({ n, book, pages = BOOK_PAGES, className = '' }: { n: number; book?: Book; pages?: number; className?: string }) {
  useEffect(() => { import('@fontsource/klee-one/400.css').catch(() => {}); }, []);
  const waves = `nb${useId().replace(/\W/g, '')}`;
  const title = Array.from(`第${kanjiNumber(n)}巻`);
  const size = Math.min(19, 92 / title.length);
  const label = book ? `Quyển ${n}, ${BOOK_PAGES} trang, từ ${shortDate(book.from)} đến ${shortDate(book.to)}` : `Quyển ${n}, ${pages} trên ${BOOK_PAGES} trang`;

  return <svg className={`notebook${book ? '' : ' notebook-open'} ${className}`} viewBox="0 0 120 170" role="img" aria-label={label}
    style={{ '--cover': INKS[(n - 1) % INKS.length].light } as CSSProperties}>
    {book ? <>
      <defs>
        <pattern id={waves} width="20" height="10" patternUnits="userSpaceOnUse">
          {[[10, 0], [0, 5], [20, 5], [10, 10], [0, 15], [20, 15]].map(([x, y]) => <g key={`${x} ${y}`}>
            <circle className="nb-wave" cx={x} cy={y} r="10"/><circle className="nb-wave" cx={x} cy={y} r="6.5"/><circle className="nb-wave" cx={x} cy={y} r="3"/>
          </g>)}
        </pattern>
      </defs>
      {/* The pages show at the fore-edge and the foot. */}
      <rect className="nb-pages" x="3" y="6" width="112" height="162" rx="2"/>
      <path className="nb-leaf" d="M5 9V166H112"/>
      <rect className="nb-cover" x="7" y="3" width="112" height="162" rx="2"/>
      <rect x="7" y="3" width="112" height="162" rx="2" fill={`url(#${waves})`}/>
      <path className="nb-corner" d="M103 3H119V14H103ZM103 154H119V165H103Z"/>
      <path className="nb-thread" d={THREAD}/>
      {HOLES.map(y => <circle key={y} className="nb-hole" cx="103" cy={y} r="2"/>)}
      <rect className="nb-slip" x="16" y="12" width="30" height="104" rx="1"/>
      <rect className="nb-slip-rule" x="18.5" y="14.5" width="25" height="99"/>
      <g className="nb-title" lang="ja" fontSize={size}>
        {title.map((char, i) => <text key={i} x="31" y={64 + (i - (title.length - 1) / 2) * size * 1.08}>{char}</text>)}
      </g>
      <g transform="rotate(-6 27 143)">
        <rect className="nb-seal" x="17" y="133" width="20" height="20" rx="2"/>
        <text className="nb-seal-char" lang="ja" x="27" y="143.5">済</text>
      </g>
    </> : <>
      <rect className="nb-outline" x="7" y="3" width="112" height="162" rx="2"/>
      <rect className="nb-outline" x="16" y="12" width="30" height="104" rx="1"/>
      <path className="nb-outline" d={THREAD}/>
      {HOLES.map(y => <circle key={y} className="nb-outline-hole" cx="103" cy={y} r="2"/>)}
    </>}
  </svg>;
}
