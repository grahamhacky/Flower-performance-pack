import type { ReactNode } from 'react';

export function EmptyState({
  glyph = '✿',
  title,
  body,
  children
}: {
  glyph?: string;
  title: string;
  body?: string;
  children?: ReactNode;
}) {
  return (
    <div className="empty-state">
      <div className="empty-glyph" aria-hidden="true">
        {glyph}
      </div>
      <h3>{title}</h3>
      {body && <p>{body}</p>}
      {children && <div className="empty-actions">{children}</div>}
    </div>
  );
}
