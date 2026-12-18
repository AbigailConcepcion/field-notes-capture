import type { ReactNode } from 'react';
import { Check, ClipboardList, CloudOff, Moon, RefreshCw, Sun, TriangleAlert } from 'lucide-react';
import type { SyncPhase } from '../hooks/useNoteSync';
import type { Theme } from '../hooks/useTheme';
import { formatRelative, pluralize } from '../lib/format';

interface TopBarProps {
  isOnline: boolean;
  phase: SyncPhase;
  pendingCount: number;
  lastSyncedAt: string | null;
  now: number;
  theme: Theme;
  onSync: () => void;
  onToggleTheme: () => void;
}

interface SyncDescription {
  tone: 'ok' | 'warn' | 'busy';
  icon: ReactNode;
  label: string;
  /** Shown beside the label on wider screens. */
  short?: string;
  /** Full explanation for the tooltip and screen readers. */
  detail: string;
}

function describeSync({
  isOnline,
  phase,
  pendingCount,
  lastSyncedAt,
  now,
}: Pick<TopBarProps, 'isOnline' | 'phase' | 'pendingCount' | 'lastSyncedAt' | 'now'>): SyncDescription {
  if (!isOnline) {
    return {
      tone: 'warn',
      icon: <CloudOff size={14} aria-hidden />,
      label: 'Offline',
      short: pendingCount ? `${pendingCount} on device` : undefined,
      detail: pendingCount
        ? `${pluralize(pendingCount, 'note')} kept on this device`
        : 'New notes save to this device',
    };
  }

  if (phase === 'syncing') {
    return {
      tone: 'busy',
      icon: <RefreshCw size={14} className="spin" aria-hidden />,
      label: 'Syncing…',
      detail: pendingCount ? `Uploading ${pluralize(pendingCount, 'note')}` : 'Checking for new notes',
    };
  }

  if (phase === 'error') {
    return {
      tone: 'warn',
      icon: <TriangleAlert size={14} aria-hidden />,
      label: 'Sync paused',
      short: 'retrying',
      detail: 'Server unreachable. Notes are safe on this device and will retry automatically.',
    };
  }

  if (pendingCount > 0) {
    return {
      tone: 'warn',
      icon: <CloudOff size={14} aria-hidden />,
      label: `${pendingCount} waiting`,
      detail: `${pluralize(pendingCount, 'note')} waiting to sync`,
    };
  }

  return {
    tone: 'ok',
    icon: <Check size={14} aria-hidden />,
    label: 'Synced',
    short: lastSyncedAt ? formatRelative(lastSyncedAt, now) : undefined,
    detail: lastSyncedAt ? `Last synced ${formatRelative(lastSyncedAt, now)}` : 'All notes synced',
  };
}

export function TopBar(props: TopBarProps) {
  const { isOnline, phase, theme, onSync, onToggleTheme } = props;
  const status = describeSync(props);
  const canSync = isOnline && phase !== 'syncing';

  return (
    <header className="topbar">
      <div className="container topbar-inner">
        <a className="brand" href="#top" aria-label="Fieldnotes, back to top">
          <span className="brand-mark" aria-hidden>
            <ClipboardList size={18} />
          </span>
          <span className="brand-word">
            fieldnotes<span className="brand-period">.</span>
          </span>
        </a>

        <div className="topbar-actions">
          <div className={`status-pill tone-${status.tone}`} title={status.detail}>
            {status.icon}
            <span className="status-label">{status.label}</span>
            {status.short && (
              <span className="status-short" aria-hidden>
                · {status.short}
              </span>
            )}
            <span className="sr-only">. {status.detail}</span>
          </div>

          <button
            type="button"
            className="icon-button"
            onClick={onSync}
            disabled={!canSync}
            aria-label="Sync now"
            title={isOnline ? 'Sync now' : 'Sync is unavailable while offline'}
          >
            <RefreshCw size={17} className={phase === 'syncing' ? 'spin' : undefined} aria-hidden />
          </button>

          <button
            type="button"
            className="icon-button"
            onClick={onToggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            title={theme === 'dark' ? 'Light theme' : 'Dark theme'}
          >
            {theme === 'dark' ? <Sun size={17} aria-hidden /> : <Moon size={17} aria-hidden />}
          </button>
        </div>
      </div>
    </header>
  );
}
