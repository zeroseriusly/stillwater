import { BookOpen, Compass, MessageCircle, Settings, Sun, Wallet } from 'lucide-react';
import { useApp } from '../state/AppContext';
import type { TabId } from '../types/models';
import { BrandMark } from './BrandMark';

const NAV_ITEMS: Array<{ id: TabId; label: string; icon: typeof Sun }> = [
  { id: 'today', label: 'Today', icon: Sun },
  { id: 'journal', label: 'Journal', icon: BookOpen },
  { id: 'direction', label: 'Direction', icon: Compass },
  { id: 'finances', label: 'Finances', icon: Wallet },
  { id: 'reflect', label: 'Reflect', icon: MessageCircle },
];

export function Layout({ children }: { children: React.ReactNode }) {
  const { activeTab, setActiveTab, setSettingsOpen, data, syncing, toastMessage } = useApp();

  const syncClass = syncing ? 'syncing' : data.settings.lastSyncedAt ? 'synced' : 'local';
  const syncLabel = syncing
    ? 'Syncing...'
    : data.settings.lastSyncedAt
      ? 'Drive synced'
      : 'Saved on device';

  return (
    <div className="app-shell">
      {/* Desktop Left Rail */}
      <aside className="app-sidebar" aria-label="Primary navigation">
        <div className="sidebar-brand">
          <div className="brand-mark">
            <BrandMark size={26} />
            <span>Stillwater</span>
          </div>
        </div>

        <nav className="sidebar-nav">
          {NAV_ITEMS.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              className={`sidebar-nav-item ${activeTab === id ? 'active' : ''}`}
              onClick={() => setActiveTab(id)}
              aria-current={activeTab === id ? 'page' : undefined}
            >
              <Icon size={18} strokeWidth={1.85} />
              <span>{label}</span>
            </button>
          ))}
        </nav>

        <div className="sidebar-footer">
          <button
            type="button"
            className="sidebar-nav-item"
            onClick={() => setSettingsOpen(true)}
          >
            <Settings size={18} strokeWidth={1.85} />
            <span>Settings</span>
          </button>
          <div
            className="row text-xs text-muted"
            style={{ padding: '4px 12px' }}
            title={data.settings.syncStatusMessage || syncLabel}
          >
            <span className={`sync-dot ${syncClass}`} />
            <span>{syncLabel}</span>
          </div>
        </div>
      </aside>

      {/* Mobile Top Bar */}
      <header className="app-topbar">
        <div className="brand-mark">
          <BrandMark size={24} />
          <span>Stillwater</span>
        </div>
        <div className="topbar-actions">
          <button
            type="button"
            className="icon-btn"
            onClick={() => setSettingsOpen(true)}
            aria-label="Open Settings"
            title={syncLabel}
          >
            <span className={`sync-dot ${syncClass}`} style={{ marginRight: 2 }} />
          </button>
          <button
            type="button"
            className="icon-btn"
            onClick={() => setSettingsOpen(true)}
            aria-label="Settings"
          >
            <Settings size={19} strokeWidth={1.85} />
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="app-main">{children}</main>

      {/* Mobile Bottom Nav */}
      <nav className="mobile-nav" aria-label="Primary navigation">
        {NAV_ITEMS.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            className={`mobile-nav-item ${activeTab === id ? 'active' : ''}`}
            onClick={() => setActiveTab(id)}
            aria-current={activeTab === id ? 'page' : undefined}
          >
            <Icon size={20} strokeWidth={1.8} />
            <span>{label}</span>
          </button>
        ))}
      </nav>

      {/* Subtle Toast */}
      {toastMessage && (
        <div className="toast-container" role="status" aria-live="polite">
          <div className="toast">{toastMessage}</div>
        </div>
      )}
    </div>
  );
}
