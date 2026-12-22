import type { ReactNode } from 'react';
import { INK, type InkName } from './ink';

export function PageHeading({ title, subtitle, action }: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
}) {
  return (
    <header className="flex flex-col items-start gap-3 sm:flex-row sm:items-baseline sm:justify-between sm:gap-6">
      <div className="flex min-w-0 flex-wrap items-baseline gap-x-4 gap-y-1">
        <h1 className="study-title">{title}</h1>
        {subtitle && <p className="study-subtitle">{subtitle}</p>}
      </div>
      {action && <div className="max-w-full shrink-0">{action}</div>}
    </header>
  );
}

export function EmptyState({ title, detail, action, art = 'inkstone' }: {
  title: string;
  detail?: string;
  action?: ReactNode;
  art?: InkName | null;
}) {
  const Art = art ? INK[art] : null;
  return (
    <div className="study-empty" role="status">
      {Art && <div className="mx-auto mb-4 w-fit"><Art size={132}/></div>}
      <p className="font-semibold text-[var(--color-text)]">{title}</p>
      {detail && <p className="mt-1 text-sm">{detail}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ContentBadge({ children, tone = 'neutral' }: {
  children: ReactNode;
  tone?: 'neutral' | 'vocabulary' | 'grammar' | 'kanji';
}) {
  const color = tone === 'neutral' ? 'var(--color-text-secondary)' : `var(--color-${tone === 'vocabulary' ? 'accent' : tone})`;
  return <span className="study-pill" style={{ color }}>{children}</span>;
}
