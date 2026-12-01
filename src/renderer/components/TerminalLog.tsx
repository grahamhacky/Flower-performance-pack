import type { LogEntry } from '../../shared/types';
import { formatClock } from '../lib/format';

export function TerminalLog({
  entries,
  title = 'flower ~ session'
}: {
  entries: LogEntry[];
  title?: string;
}) {
  return (
    <div className="terminal">
      <div className="terminal-bar">
        <span className="terminal-dots" aria-hidden="true">
          <i />
          <i />
          <i />
        </span>
        <span className="terminal-title">{title}</span>
        <span className="terminal-live">
          <span className="status-dot" />
          LIVE
        </span>
      </div>
      <div className="terminal-body">
        {entries.length === 0 && (
          <div className="terminal-line is-info">
            <span className="terminal-time">--:--:--</span>
            <span className="terminal-scope">system</span>
            <span>No actions yet. Apply a tweak or open a tunnel.</span>
          </div>
        )}
        {entries.slice(-8).map((entry) => (
          <div className={`terminal-line is-${entry.level}`} key={entry.id}>
            <span className="terminal-time">{formatClock(entry.ts)}</span>
            <span className="terminal-scope">{entry.scope}</span>
            <span className="terminal-message">{entry.message}</span>
          </div>
        ))}
        <div className="terminal-prompt">
          <span className="terminal-user">flower@rig</span>
          <span className="terminal-colon">:</span>
          <span className="terminal-path">~</span>
          <span className="terminal-dollar">$</span>
          <span className="terminal-caret" aria-hidden="true" />
        </div>
      </div>
    </div>
  );
}
