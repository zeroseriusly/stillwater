import React, { useRef, useState } from 'react';
import {
  Bell,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Cloud,
  Copy,
  Download,
  ExternalLink,
  KeyRound,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useApp } from '../state/AppContext';
import { testGeminiKey } from '../services/gemini';
import { isNativeAndroid } from '../services/nativeBackup';
import {
  buildReminderPlan,
  requestNotificationPermission,
  sendTestReminder,
} from '../services/notifications';
import {
  DEFAULT_NOTIFICATION_SETTINGS,
  type BackupPayload,
  type CurrencyCode,
  type NotificationSettings,
  type ThemePreference,
} from '../types/models';
import { CURRENCY_OPTIONS } from '../utils/currency';
import { formatShortDate, safeCopyText } from '../utils/idAndDate';

export function SettingsModal() {
  const {
    settingsOpen,
    setSettingsOpen,
    data,
    secrets,
    updateSettings,
    updateSecrets,
    updateFinance,
    simulateBreak,
    reopenOnboarding,
    downloadBackup,
    shareBackup,
    restoreBackup,
    runGoogleDriveSync,
    syncing,
    removeSampleData,
    resetAllData,
    showToast,
  } = useApp();

  const [geminiKey, setGeminiKey] = useState(secrets.geminiApiKey);
  const [driveClientId, setDriveClientId] = useState(secrets.googleDriveClientId);
  const [testingKey, setTestingKey] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [restoreMode, setRestoreMode] = useState<'merge' | 'replace'>('merge');
  const [confirmReset, setConfirmReset] = useState(false);
  const [showAdvancedDrive, setShowAdvancedDrive] = useState(false);
  const [backupFeedback, setBackupFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [notifFeedback, setNotifFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const isAndroid = isNativeAndroid();
  const notifCfg: NotificationSettings = {
    ...DEFAULT_NOTIFICATION_SETTINGS,
    ...(data.settings.notifications ?? {}),
  };
  const scheduledCount = buildReminderPlan(data).length;
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const currentOrigin = typeof window !== 'undefined' ? window.location.origin : '';

  if (!settingsOpen) return null;

  const handleSaveSecrets = () => {
    updateSecrets({ geminiApiKey: geminiKey, googleDriveClientId: driveClientId });
    setTestResult(null);
  };

  const handleTestKey = async () => {
    setTestingKey(true);
    setTestResult(null);
    updateSecrets({ geminiApiKey: geminiKey, googleDriveClientId: driveClientId });
    try {
      const result = await testGeminiKey(geminiKey, data.settings.geminiModel);
      setTestResult(result);
    } finally {
      setTestingKey(false);
    }
  };

  const handleSyncNow = async () => {
    setSyncError(null);
    updateSecrets({ geminiApiKey: geminiKey, googleDriveClientId: driveClientId });
    try {
      await runGoogleDriveSync();
    } catch (err) {
      setSyncError(err instanceof Error ? err.message : 'Sync did not finish.');
    }
  };

  const updateNotif = async (patch: Partial<NotificationSettings>) => {
    const next: NotificationSettings = { ...notifCfg, ...patch };
    await updateSettings({ notifications: next });
  };

  const handleToggleNotifications = async (checked: boolean) => {
    setNotifFeedback(null);
    if (checked) {
      const granted = await requestNotificationPermission();
      if (!granted) {
        setNotifFeedback({
          ok: false,
          text: 'Notification permission is off. Please allow notifications in your device settings.',
        });
        await updateNotif({ enabled: false });
        return;
      }
      await updateNotif({ enabled: true });
      setNotifFeedback({
        ok: true,
        text: 'Calm reminders enabled. No streaks or guilt pings.',
      });
    } else {
      await updateNotif({ enabled: false });
      setNotifFeedback({ ok: true, text: 'Reminders turned off.' });
    }
  };

  const handleSendTestNotif = async () => {
    const res = await sendTestReminder();
    setNotifFeedback({ ok: res.ok, text: res.message });
    showToast(res.message);
  };

  const handleSaveBackup = async () => {
    const result = await downloadBackup();
    if (!result.cancelled && result.message) {
      setBackupFeedback({ ok: result.ok, text: result.message });
    }
  };

  const handleShareBackup = async () => {
    const result = await shareBackup();
    if (!result.cancelled && result.message) {
      setBackupFeedback({ ok: result.ok, text: result.message });
    }
  };

  const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as BackupPayload;
      await restoreBackup(parsed, restoreMode);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not read that backup file.');
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Settings"
      onClick={(e) => {
        if (e.target === e.currentTarget) setSettingsOpen(false);
      }}
    >
      <div className="modal-panel">
        <div className="modal-header">
          <h2>Settings</h2>
          <button
            type="button"
            className="icon-btn"
            onClick={() => setSettingsOpen(false)}
            aria-label="Close settings"
          >
            <X size={20} />
          </button>
        </div>

        <div className="modal-body">
          {/* Appearance */}
          <section className="stack-sm">
            <span className="section-label">Appearance</span>
            <div className="segmented" style={{ alignSelf: 'flex-start' }}>
              {(['light', 'dark', 'system'] as ThemePreference[]).map((opt) => (
                <button
                  key={opt}
                  type="button"
                  className={`segmented-btn ${data.settings.theme === opt ? 'active' : ''}`}
                  onClick={() => updateSettings({ theme: opt })}
                >
                  {opt === 'light' ? 'Warm Paper' : opt === 'dark' ? 'Evening Ink' : 'System'}
                </button>
              ))}
            </div>
            <div className="field" style={{ maxWidth: 280, marginTop: 6 }}>
              <label className="field-label" htmlFor="settings-currency">
                Finance Currency
              </label>
              <select
                id="settings-currency"
                className="select"
                value={data.finance.currency}
                onChange={(e) =>
                  updateFinance((prev) => ({
                    ...prev,
                    currency: e.target.value as CurrencyCode,
                  }))
                }
              >
                {CURRENCY_OPTIONS.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>
          </section>

          <hr className="divider" />

          {/* Quiet Check-ins */}
          <section className="stack-md">
            <span className="section-label">Quiet Check-ins & Welcome Back</span>
            <div className="row-between" style={{ flexWrap: 'wrap' }}>
              <div className="field" style={{ flex: 1, minWidth: 160 }}>
                <label className="field-label" htmlFor="absence-days">
                  Show Welcome Back after (days away)
                </label>
                <input
                  id="absence-days"
                  type="number"
                  min={1}
                  max={60}
                  className="input"
                  value={data.settings.absenceThresholdDays}
                  onChange={(e) =>
                    updateSettings({
                      absenceThresholdDays: Math.max(1, Number(e.target.value) || 3),
                    })
                  }
                />
              </div>
              <div className="field" style={{ flex: 1, minWidth: 160 }}>
                <label className="field-label" htmlFor="stale-days">
                  Gently notice neglected goals after (days)
                </label>
                <input
                  id="stale-days"
                  type="number"
                  min={3}
                  max={90}
                  className="input"
                  value={data.settings.staleGoalDays}
                  onChange={(e) =>
                    updateSettings({
                      staleGoalDays: Math.max(3, Number(e.target.value) || 14),
                    })
                  }
                />
              </div>
            </div>
            <div className="row-wrap">
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => simulateBreak(5)}
              >
                <Sparkles size={15} />
                Preview Welcome-Back Experience (5-day break)
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={reopenOnboarding}
              >
                Run Let&apos;s Start Setup
              </button>
            </div>
            <p className="field-hint">
              Re-running Let&apos;s Start adds to your current data and never deletes anything.
            </p>
          </section>

          <hr className="divider" />

          {/* Calm Reminders & Notifications */}
          <section className="stack-md">
            <span className="section-label">
              <Bell size={13} /> Calm Reminders & Notifications
            </span>
            <p className="field-hint">
              Gentle offline reminders for upcoming prepaid recharges, loan due dates, and one tiny
              next step. Zero spam or streak pressure.
            </p>
            <label className="row text-sm" style={{ cursor: 'pointer', fontWeight: 500 }}>
              <input
                type="checkbox"
                checked={notifCfg.enabled}
                onChange={(e) => handleToggleNotifications(e.target.checked)}
              />
              Enable calm notifications
            </label>
            {notifCfg.enabled && (
              <div className="card-quiet stack-sm">
                <label className="row text-sm text-secondary" style={{ cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={notifCfg.paymentReminders}
                    onChange={(e) => updateNotif({ paymentReminders: e.target.checked })}
                  />
                  Upcoming payments (1 day before & morning of due date)
                </label>
                <label className="row text-sm text-secondary" style={{ cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={notifCfg.dailyTaskNudge}
                    onChange={(e) => updateNotif({ dailyTaskNudge: e.target.checked })}
                  />
                  Daily gentle task nudge (1 tiny next step)
                </label>
                <div className="row-wrap" style={{ gap: 10, alignItems: 'center' }}>
                  <label className="row text-sm text-secondary" style={{ gap: 6 }}>
                    Reminder time
                    <input
                      type="time"
                      className="input"
                      style={{ width: 'auto', padding: '5px 9px', fontSize: '0.86rem' }}
                      value={notifCfg.reminderTime}
                      onChange={(e) => updateNotif({ reminderTime: e.target.value || '09:00' })}
                    />
                  </label>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={handleSendTestNotif}
                  >
                    <Bell size={13} /> Send Test Notification
                  </button>
                </div>
                <p className="text-xs text-muted" style={{ margin: 0 }}>
                  {scheduledCount} upcoming{' '}
                  {scheduledCount === 1 ? 'reminder' : 'reminders'} ready to schedule
                  {isAndroid ? ' on this phone.' : ' (full background alarms work in the Android app).'}
                </p>
              </div>
            )}
            {notifFeedback && (
              <p
                className="text-xs"
                style={{
                  color: notifFeedback.ok ? 'var(--accent)' : 'var(--danger)',
                  margin: 0,
                }}
              >
                {notifFeedback.text}
              </p>
            )}
          </section>

          <hr className="divider" />

          {/* Free Google Gemini AI */}
          <section className="stack-md">
            <span className="section-label">
              <KeyRound size={13} /> Free Built-in AI (Google Gemini)
            </span>
            <p className="field-hint">
              Paste your own free key from Google AI Studio (no credit card needed). Your key is
              saved only on this device—it is never uploaded to Google Drive or included in backups.
            </p>
            <div className="field">
              <label className="field-label" htmlFor="gemini-key-input">
                Gemini API Key
              </label>
              <input
                id="gemini-key-input"
                type="password"
                className="input"
                placeholder="AIza..."
                value={geminiKey}
                onChange={(e) => setGeminiKey(e.target.value)}
                autoComplete="off"
              />
            </div>
            <div className="field">
              <label className="field-label" htmlFor="gemini-model-select">
                Model
              </label>
              <select
                id="gemini-model-select"
                className="select"
                value={data.settings.geminiModel}
                onChange={(e) => updateSettings({ geminiModel: e.target.value })}
              >
                <option value="gemini-2.5-flash">Gemini 2.5 Flash (Recommended — fast & free)</option>
                <option value="gemini-2.5-flash-lite">Gemini 2.5 Flash Lite (Lighter & faster)</option>
                <option value="gemini-2.0-flash">Gemini 2.0 Flash</option>
              </select>
            </div>
            <div className="row-wrap">
              <button type="button" className="btn btn-secondary btn-sm" onClick={handleSaveSecrets}>
                Save Key Locally
              </button>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                disabled={testingKey || !geminiKey.trim()}
                onClick={handleTestKey}
              >
                {testingKey ? 'Testing...' : 'Test Connection'}
              </button>
            </div>
            {testResult && (
              <p
                className="text-sm"
                style={{
                  color: testResult.ok ? 'var(--accent)' : 'var(--danger)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                }}
              >
                {testResult.ok && <CheckCircle2 size={15} />}
                {testResult.message}
              </p>
            )}
          </section>

          <hr className="divider" />

          {/* Backup & Google Drive (Simple 2-tap first, Advanced collapsed) */}
          <section className="stack-md">
            <span className="section-label">
              <Cloud size={13} /> Backup & Google Drive (Free)
            </span>

            <div className="card-quiet stack-sm">
              <p className="text-sm text-secondary" style={{ lineHeight: 1.5 }}>
                <strong>Zero setup needed.</strong> Save a backup straight to{' '}
                <strong>{isAndroid ? 'Downloads/Stillwater/' : 'your computer'}</strong>, or tap{' '}
                <strong>Share to Google Drive</strong> → pick <strong>Drive</strong> →{' '}
                <strong>Save</strong>.
              </p>
              <div className="row-wrap" style={{ marginTop: 2 }}>
                <button type="button" className="btn btn-primary btn-sm" onClick={handleSaveBackup}>
                  <Download size={14} />
                  {isAndroid ? 'Save Backup to Phone' : 'Download Backup File'}
                </button>
                <button type="button" className="btn btn-secondary btn-sm" onClick={handleShareBackup}>
                  <Cloud size={14} />
                  Share to Google Drive
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => fileInputRef.current?.click()}
                >
                  <Upload size={14} />
                  Restore Backup
                </button>
                <select
                  aria-label="Restore mode"
                  className="select"
                  style={{ width: 'auto', padding: '6px 10px', fontSize: '0.82rem' }}
                  value={restoreMode}
                  onChange={(e) => setRestoreMode(e.target.value as 'merge' | 'replace')}
                >
                  <option value="merge">Merge safely</option>
                  <option value="replace">Replace local</option>
                </select>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".json,application/json,text/plain,*/*"
                  style={{ display: 'none' }}
                  onChange={handleFileSelected}
                />
              </div>
              {backupFeedback && (
                <p
                  className="text-xs"
                  style={{
                    color: backupFeedback.ok ? 'var(--accent)' : 'var(--danger)',
                    wordBreak: 'break-word',
                    marginTop: 2,
                  }}
                >
                  {backupFeedback.text}
                </p>
              )}
              <div className="row-wrap text-xs text-muted" style={{ justifyContent: 'space-between' }}>
                <span>
                  {data.settings.lastBackupAt
                    ? `Last backed up: ${formatShortDate(data.settings.lastBackupAt)}`
                    : 'Your private Gemini key is never included in backups.'}
                </span>
                <a
                  href="https://drive.google.com/drive/my-drive"
                  target="_blank"
                  rel="noreferrer"
                  className="row"
                  style={{ gap: 4 }}
                >
                  Open Google Drive <ExternalLink size={11} />
                </a>
              </div>
            </div>

            <div>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setShowAdvancedDrive(!showAdvancedDrive)}
              >
                {showAdvancedDrive ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                Advanced: Automatic Web Auto-Sync
              </button>
            </div>

            {showAdvancedDrive && (
              <div className="card-quiet stack-sm">
                <p className="field-hint">
                  Optional one-time setup for automatic background sync in Chrome/Edge on the web.
                  (On the Android APK, just use the 2-tap <strong>Backup to Google Drive</strong>{' '}
                  button above.)
                </p>
                {currentOrigin && (
                  <div className="row-between" style={{ gap: 8, flexWrap: 'wrap' }}>
                    <span className="text-xs text-muted">
                      Authorized origin: <code>{currentOrigin}</code>
                    </span>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={async () => {
                        await safeCopyText(currentOrigin);
                        showToast('Origin link copied.');
                      }}
                    >
                      <Copy size={12} /> Copy
                    </button>
                  </div>
                )}
                <a
                  href="https://console.cloud.google.com/apis/credentials"
                  target="_blank"
                  rel="noreferrer"
                  className="text-xs row"
                  style={{ gap: 4, alignSelf: 'flex-start' }}
                >
                  Open Google Cloud Console Credentials <ExternalLink size={11} />
                </a>
                <div className="field">
                  <label className="field-label" htmlFor="drive-client-id">
                    Google OAuth Client ID
                  </label>
                  <input
                    id="drive-client-id"
                    type="text"
                    className="input"
                    placeholder="123456-abc...apps.googleusercontent.com"
                    value={driveClientId}
                    onChange={(e) => setDriveClientId(e.target.value)}
                    autoComplete="off"
                  />
                </div>
                <div className="row-wrap">
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={handleSaveSecrets}
                  >
                    Save Client ID
                  </button>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    disabled={syncing || !driveClientId.trim()}
                    onClick={handleSyncNow}
                  >
                    <RefreshCw size={14} className={syncing ? 'spin' : ''} />
                    {syncing ? 'Syncing...' : 'Connect & Sync Now'}
                  </button>
                </div>
                {data.settings.lastSyncedAt && (
                  <p className="field-hint">
                    Last synced: {formatShortDate(data.settings.lastSyncedAt)}
                    {data.settings.syncStatusMessage
                      ? ` — ${data.settings.syncStatusMessage}`
                      : ''}
                  </p>
                )}
                {syncError && (
                  <p className="text-sm" style={{ color: 'var(--danger)' }}>
                    {syncError}
                  </p>
                )}
              </div>
            )}
          </section>

          <hr className="divider" />

          {/* Data Controls */}
          <section className="stack-sm">
            <span className="section-label">Data Controls</span>
            <div className="row-wrap">
              {data.settings.hasSampleData && (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={removeSampleData}
                >
                  <Trash2 size={14} />
                  Clear sample data
                </button>
              )}
              {!confirmReset ? (
                <button
                  type="button"
                  className="btn btn-danger btn-sm"
                  onClick={() => setConfirmReset(true)}
                >
                  <RotateCcw size={14} />
                  Reset all data
                </button>
              ) : (
                <div className="row-wrap">
                  <span className="text-sm" style={{ color: 'var(--danger)' }}>
                    Are you sure?
                  </span>
                  <button type="button" className="btn btn-danger btn-sm" onClick={resetAllData}>
                    Yes, clear everything
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => setConfirmReset(false)}
                  >
                    Cancel
                  </button>
                </div>
              )}
            </div>
          </section>
        </div>

        <div className="modal-footer">
          <button type="button" className="btn btn-primary" onClick={() => setSettingsOpen(false)}>
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
