import type { AppInfo } from '../../shared/types';
import { NAV_ITEMS, type PageId } from '../lib/navigation';
import { Icon } from './Icons';

export function Sidebar({
  info,
  page,
  onNavigate
}: {
  info: AppInfo | null;
  page: PageId;
  onNavigate: (page: PageId) => void;
}) {
  const osChip = info?.isWindows
    ? (/Windows\s+\d+/.exec(info.os)?.[0]?.toUpperCase() ?? 'WINDOWS')
    : 'PREVIEW';

  return (
    <aside className="sidebar">
      <div className="side-head">
        <div className="side-kicker">
          <span className="side-glyph" aria-hidden="true">
            ✿
          </span>
          <span>WORKSPACE</span>
        </div>
        <p className="side-caption">Low-latency toolkit</p>
      </div>

      <nav className="side-nav" aria-label="Main">
        {NAV_ITEMS.map((item) => {
          const active = page === item.id;
          return (
            <button
              key={item.id}
              type="button"
              className={`nav-item${active ? ' is-active' : ''}`}
              onClick={() => onNavigate(item.id)}
              aria-current={active ? 'page' : undefined}
            >
              <span className="nav-icon">
                <Icon name={item.icon} size={17} />
              </span>
              <span className="nav-label">{item.label}</span>
              <span className="nav-index">{item.index}</span>
            </button>
          );
        })}
      </nav>

      <div className="side-spacer" />

      <pre className="side-bloom" aria-hidden="true">{
        `  .-~~~-.
.'  ✿ ✿  '.
(  ✿ ✿ ✿  )
 '.  ✿  .'
   '-.-'`
      }</pre>

      <div className="side-machine">
        <div className="side-label">THIS MACHINE</div>
        <div className="machine-name">{info?.hostname ?? 'Detecting…'}</div>
        <div className="machine-chips">
          <span className={`mini-chip${info?.isAdmin ? ' is-mint' : ''}`}>
            <span className="status-dot" />
            {info?.isAdmin ? 'ELEVATED' : 'STANDARD'}
          </span>
          <span className="mini-chip">{osChip}</span>
        </div>
      </div>

      <div className="side-foot">
        <span>v{info?.version ?? '1.0.0'}</span>
        <span className="side-foot-dot" aria-hidden="true" />
        <span>LOCAL ONLY</span>
      </div>
    </aside>
  );
}
