import type { ReactNode } from 'react';

export function PageHead({
  kicker,
  title,
  sub,
  actions
}: {
  kicker: string;
  title: ReactNode;
  sub?: string;
  actions?: ReactNode;
}) {
  return (
    <header className="page-head">
      <div className="page-head-copy">
        <div className="kicker">
          <span className="kicker-line" aria-hidden="true" />
          {kicker}
        </div>
        <h1>{title}</h1>
        {sub && <p className="page-sub">{sub}</p>}
      </div>
      {actions && <div className="page-actions">{actions}</div>}
    </header>
  );
}
