import { useEffect, useState } from 'react';
import type { AppInfo } from '../../shared/types';
import { api } from '../lib/bridge';
import { Icon } from './Icons';

export function TitleBar({ info, pageName }: { info: AppInfo | null; pageName: string }) {
  const [maximized, setMaximized] = useState(false);

  useEffect(() => api.onMaximizeChange(setMaximized), []);

  return (
    <header className="titlebar">
      <div className="tb-brand">
        <span className="tb-mark" aria-hidden="true">
          ✿
        </span>
        <span className="tb-word">
          flower<span>/performance</span>
        </span>
      </div>

      <div className="tb-divider" aria-hidden="true" />

      <div className="tb-crumb">
        <span>PERFORMANCE PACK</span>
        <span className="tb-slash">/</span>
        <strong>{pageName.toUpperCase()}</strong>
      </div>

      <div className="tb-status">
        {info?.demo && <span className="tb-chip tb-preview">PREVIEW</span>}
        <span className="tb-chip">
          <span className="status-dot" />
          LOCAL
        </span>
        <span className="tb-version">v{info?.version ?? '1.0.0'}</span>
      </div>

      <div className="window-controls">
        <button
          type="button"
          className="window-btn"
          aria-label="Minimize"
          onClick={() => api.minimize()}
        >
          <Icon name="minus" size={15} />
        </button>
        <button
          type="button"
          className="window-btn"
          aria-label={maximized ? 'Restore window' : 'Maximize window'}
          onClick={() => api.toggleMaximize()}
        >
          <Icon name={maximized ? 'restore' : 'square'} size={13} />
        </button>
        <button
          type="button"
          className="window-btn window-close"
          aria-label="Close"
          onClick={() => api.close()}
        >
          <Icon name="x" size={15} />
        </button>
      </div>
    </header>
  );
}
