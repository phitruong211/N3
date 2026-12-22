// The genkō yōshi sheet: today's words written top to bottom, right to left.
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { layoutPage, type PageCell, type PageItem } from '../../lib/dailySession.ts';
import './manuscript.css';

// Sliced by unicode-range, so only the glyphs on screen are fetched; the serif stands in until then.
const useBrushFont = () => useEffect(() => { import('@fontsource/klee-one/400.css').catch(() => {}); }, []);

function Cell({ cell, items, currentKey, inked }: { cell?: PageCell; items: PageItem[]; currentKey?: string; inked?: ReadonlySet<string> }) {
  const item = cell && items[cell.item];
  if (!cell || !item) return <div className="ms-cell">{cell?.char}</div>;
  // ASCII stays horizontal; vertical-rl turns ー, 〜 and brackets the Japanese way.
  const glyph = cell.char.charCodeAt(0) < 128 ? 'ms-char' : 'ms-char ms-vertical';
  const ink = inked?.has(item.key) && item.state === 'done';
  return (
    <div className={`ms-cell ms-${item.state}${item.key === currentKey ? ' ms-current' : ''}`} data-key={item.key}>
      {ink && <span className={`${glyph} ms-trace`}>{cell.char}</span>}
      <span key={`${item.key}:${cell.row}`} className={ink ? `${glyph} ms-ink` : glyph}>{cell.char}</span>
    </div>
  );
}

/** Keys that turned done while mounted; only those play the ink animation. */
function useInked(items: PageItem[]) {
  const [seen, setSeen] = useState({ items, inked: new Set<string>() });
  if (seen.items !== items) {
    const before = new Map(seen.items.map(item => [item.key, item.state]));
    const inked = new Set(seen.inked);
    for (const item of items) if (item.state === 'done' && before.has(item.key) && before.get(item.key) !== 'done') inked.add(item.key);
    setSeen({ items, inked });
  }
  return seen.inked;
}

function measure(width: number, minCols: number, textCols: number, fit?: boolean) {
  const pad = width < 500 ? 8 : 20;
  const inner = width - 2 * pad - 12; // both frames
  const need = Math.max(minCols, textCols, 1);
  let cols = fit ? need : Math.max(need, Math.floor(inner / ((inner < 460 ? 30 : 40) * 1.22)));
  const gutterFor = (n: number, size: number) => n >= 12 ? Math.round(size * .9) : 0;
  const size = Math.max(20, Math.min(fit ? 56 : 44, Math.floor((inner - cols) / (cols * 1.22 + (cols >= 12 ? .9 : 0)))));
  const ruby = Math.round(size * .22);
  while (cols > 1 && cols * (size + ruby + 1) + gutterFor(cols, size) > inner) cols--;
  return { pad, cols, size, ruby, gutter: gutterFor(cols, size) };
}

export function Manuscript({ items, rows = 10, minCols = 1, sealed, currentKey, label, className = '', steady, fit }: {
  items: PageItem[]; rows?: number; minCols?: number; sealed?: boolean; currentKey?: string; label: string; className?: string;
  /** Keep the cell size whatever is written (overflow ends in …), so the sheet never changes height. */
  steady?: boolean;
  /** As few columns as the words need (at least minCols), with larger cells. */
  fit?: boolean;
}) {
  useBrushFont();
  const inked = useInked(items);
  const host = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const node = host.current!;
    setWidth(node.clientWidth);
    // A hidden or collapsed host must not drop the sheet and replay its animations.
    const observer = new ResizeObserver(() => { if (node.clientWidth > 100) setWidth(node.clientWidth); });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const layout = layoutPage(items, rows);
  const { pad, cols, size, ruby, gutter } = measure(width, minCols, steady ? 0 : layout.cols, fit);
  const grid: (PageCell | undefined)[][] = Array.from({ length: cols }, () => Array.from({ length: rows }));
  for (const cell of layout.cells) if (cell.col < cols) grid[cell.col][cell.row] = cell;
  if (layout.cols > cols) grid[cols - 1][rows - 1] = { char: '…', item: -1, row: rows - 1, col: cols - 1 };

  const columns = grid.map((column, col) => (
    <div key={col} className="ms-col" style={{ '--i': col / cols } as CSSProperties}>
      <div className="ms-cells">{column.map((cell, row) => <Cell key={row} cell={cell} items={items} currentKey={currentKey} inked={inked} />)}</div>
      <div className="ms-ruby" />
    </div>
  ));
  if (gutter) columns.splice(Math.ceil(cols / 2), 0, (
    <div key="gutter" className="ms-gutter">
      <svg viewBox="0 0 20 22" preserveAspectRatio="xMidYMin meet"><path d="M0 0H20V2H0ZM0 4H20V20L10 12L0 20Z" /></svg>
    </div>
  ));

  return (
    <div ref={host} className={`ms-host ${className}`}>
      {width > 0 && (
        <div className="ms-sheet" role="img" aria-label={label} style={{ '--cell': `${size}px`, '--ruby': `${ruby}px`, '--gutter': `${gutter}px`, padding: pad } as CSSProperties}>
          <div className="ms-frame" aria-hidden="true"><div className="ms-page">{columns}</div></div>
          {sealed && <span className="ms-seal" aria-hidden="true">済</span>}
        </div>
      )}
    </div>
  );
}

export function ManuscriptStrip({ items, currentKey, className = '' }: { items: PageItem[]; currentKey?: string; className?: string }) {
  useBrushFont();
  const inked = useInked(items);
  const scroller = useRef<HTMLDivElement>(null);
  const { cells } = layoutPage(items, Number.MAX_SAFE_INTEGER);
  useEffect(() => {
    const node = scroller.current!;
    const current = node.querySelector<HTMLElement>('.ms-current');
    if (current) node.scrollTop = current.offsetTop - node.clientHeight / 3;
  }, [currentKey, items]);
  return (
    <div ref={scroller} className={`ms-strip ${className}`} aria-hidden="true">
      <div className="ms-col">
        <div className="ms-cells">{Array.from({ length: Math.max(10, cells.length) }, (_, row) => <Cell key={row} cell={cells[row]} items={items} currentKey={currentKey} inked={inked} />)}</div>
        <div className="ms-ruby" />
      </div>
    </div>
  );
}
