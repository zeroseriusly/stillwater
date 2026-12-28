import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  clearAllStores,
  deleteEntry,
  deleteGoal,
  deletePrinciple,
  deleteReflection,
  exportBackupPayload,
  importBackupPayload,
  loadAllData,
  loadLocalSecrets,
  revisePrinciple as revisePrinciplePure,
  saveEntry,
  saveFinanceData,
  saveGoal,
  saveLifeArea,
  saveLocalSecrets,
  savePrinciple,
  saveReflection,
  saveSettings,
} from '../storage/db';
import { buildSampleData, buildSampleFinanceData, buildStarterLifeAreas } from '../storage/seed';
import {
  DEFAULT_FINANCE_DATA,
  DEFAULT_SETTINGS,
  type AIMode,
  type AIProposal,
  type AppSettings,
  type AssetCategory,
  type BackupPayload,
  type ChatMessage,
  type CurrencyCode,
  type EntryKind,
  type FinanceData,
  type ThemePreference,
  type Goal,
  type GoalStatus,
  type JournalEntry,
  type LifeArea,
  type LocalSecrets,
  type Principle,
  type PrincipleStatus,
  type ReflectionSession,
  type StillwaterData,
  type TabId,
} from '../types/models';
import { computeDaysAway, findNeglectedPriorities } from '../services/contextBuilder';
import { syncWithGoogleDrive } from '../services/googleDrive';
import {
  saveBackupFile,
  shareBackupFile,
  type BackupActionResult,
} from '../services/nativeBackup';
import { syncScheduledReminders } from '../services/notifications';
import { parseProposals } from '../services/proposalParser';
import { createId, nowIso } from '../utils/idAndDate';
import {
  addSubtaskInTree,
  buildStepTreeFromAI,
  deleteStepInTree,
  editStepInTree,
  findStepByIdOrText,
  toggleStepInTree,
} from '../utils/stepTree';

interface PendingReflectIntent {
  kind: ReflectionSession['kind'];
  title: string;
  mode: AIMode;
  starterPrompt: string;
  autoSend?: boolean;
  openPasteModal?: boolean;
}

interface AppContextValue {
  data: StillwaterData;
  secrets: LocalSecrets;
  loading: boolean;
  activeTab: TabId;
  setActiveTab: (tab: TabId) => void;
  settingsOpen: boolean;
  setSettingsOpen: (open: boolean) => void;
  daysAway: number;
  resumeDismissed: boolean;
  dismissResumeCard: () => void;
  simulateBreak: (days: number) => void;
  neglectedGoals: Goal[];
  syncing: boolean;
  toastMessage: string | null;
  showToast: (msg: string) => void;
  pendingReflectIntent: PendingReflectIntent | null;
  clearPendingReflectIntent: () => void;
  openReflectWithPrompt: (intent: PendingReflectIntent) => void;

  // Onboarding & Data management
  onboardingModalOpen: boolean;
  reopenOnboarding: () => void;
  closeReopenedOnboarding: () => void;
  completeOnboarding: (withSample: boolean) => Promise<void>;
  finishGuidedOnboarding: (input: {
    userName?: string;
    theme?: ThemePreference;
    currency?: CurrencyCode;
    firstGoal?: { title: string; why: string; lifeAreaId?: string };
    firstPrinciple?: { statement: string; context: string; lifeAreaId?: string };
    financeStarter?: {
      monthlyIncome?: number;
      monthlyNeeds?: number;
      emergencyFundCurrent?: number;
    };
    geminiApiKey?: string;
  }) => Promise<void>;
  removeSampleData: () => Promise<void>;
  resetAllData: () => Promise<void>;
  updateSettings: (partial: Partial<AppSettings>) => Promise<void>;
  updateSecrets: (secrets: LocalSecrets) => void;
  downloadBackup: () => Promise<BackupActionResult>;
  shareBackup: () => Promise<BackupActionResult>;
  restoreBackup: (payload: BackupPayload, mode: 'merge' | 'replace') => Promise<void>;
  runGoogleDriveSync: () => Promise<void>;

  // Life Areas
  upsertLifeArea: (area: {
    id?: string;
    name: string;
    description: string;
    color: string;
    archived?: boolean;
  }) => Promise<LifeArea>;

  // Principles
  addPrinciple: (input: {
    statement: string;
    context: string;
    lifeAreaId?: string;
    status: PrincipleStatus;
  }) => Promise<Principle>;
  revisePrincipleItem: (
    id: string,
    newStatement: string,
    reason: string,
    newStatus?: PrincipleStatus
  ) => Promise<void>;
  updatePrincipleMeta: (
    id: string,
    partial: Partial<Pick<Principle, 'context' | 'lifeAreaId' | 'status'>>
  ) => Promise<void>;
  removePrinciple: (id: string) => Promise<void>;

  // Goals
  addGoal: (input: {
    title: string;
    why: string;
    lifeAreaId?: string;
    linkedPrincipleIds?: string[];
    focused?: boolean;
    firstStep?: string;
    steps?: unknown[];
  }) => Promise<Goal>;
  updateGoal: (goal: Goal) => Promise<void>;
  changeGoalStatus: (id: string, status: GoalStatus, note: string) => Promise<void>;
  toggleGoalFocus: (id: string) => Promise<void>;
  touchGoalReviewed: (id: string) => Promise<void>;
  addGoalStep: (
    goalId: string,
    text: string,
    parentStepId?: string | null,
    nestedRawSubtasks?: unknown
  ) => Promise<boolean>;
  editGoalStep: (goalId: string, stepId: string, newText: string) => Promise<void>;
  toggleGoalStep: (goalId: string, stepId: string) => Promise<void>;
  deleteGoalStep: (goalId: string, stepId: string) => Promise<void>;
  removeGoal: (id: string) => Promise<void>;

  // Journal Entries
  addEntry: (input: {
    text: string;
    kind?: EntryKind;
    lifeAreaId?: string;
    goalId?: string;
    tags?: string[];
    isMilestone?: boolean;
  }) => Promise<JournalEntry>;
  updateEntry: (entry: JournalEntry) => Promise<void>;
  toggleEntryMilestone: (id: string) => Promise<void>;
  removeEntry: (id: string) => Promise<void>;

  // Reflections & AI proposals
  saveReflectionSession: (session: ReflectionSession) => Promise<void>;
  removeReflectionSession: (id: string) => Promise<void>;
  applyProposal: (sessionId: string, messageId: string, proposal: AIProposal) => Promise<void>;
  applyAllPendingProposals: (sessionId: string, messageId: string) => Promise<number>;
  dismissProposal: (sessionId: string, messageId: string, proposalId: string) => Promise<void>;
  importExternalAIReply: (
    rawText: string,
    mode: AIMode,
    activeSessionId: string | null
  ) => Promise<{ sessionId: string; proposalCount: number; cleanText: string }>;

  // Finances
  updateFinance: (updater: (prev: FinanceData) => FinanceData) => Promise<void>;
}

const emptyData: StillwaterData = {
  lifeAreas: [],
  principles: [],
  goals: [],
  entries: [],
  reflections: [],
  finance: DEFAULT_FINANCE_DATA,
  settings: DEFAULT_SETTINGS,
};

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [data, setData] = useState<StillwaterData>(emptyData);
  const dataRef = useRef<StillwaterData>(emptyData);
  useEffect(() => {
    dataRef.current = data;
  }, [data]);
  const setDataSynced = useCallback(
    (updater: StillwaterData | ((prev: StillwaterData) => StillwaterData)) => {
      setData((prev) => {
        const next = typeof updater === 'function' ? updater(prev) : updater;
        dataRef.current = next;
        return next;
      });
    },
    []
  );
  const [secrets, setSecrets] = useState<LocalSecrets>(() => loadLocalSecrets());
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<TabId>('today');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [onboardingModalOpen, setOnboardingModalOpen] = useState(false);
  const [daysAway, setDaysAway] = useState(0);
  const [resumeDismissed, setResumeDismissed] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [pendingReflectIntent, setPendingReflectIntent] = useState<PendingReflectIntent | null>(
    null
  );

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
  }, []);

  useEffect(() => {
    if (!toastMessage) return;
    const t = window.setTimeout(() => setToastMessage(null), 2800);
    return () => window.clearTimeout(t);
  }, [toastMessage]);

  // Apply theme attribute to document root
  useEffect(() => {
    const themePref = data.settings.theme;
    const apply = () => {
      let resolved: 'light' | 'dark' = 'light';
      if (themePref === 'dark') {
        resolved = 'dark';
      } else if (themePref === 'system') {
        resolved = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
      }
      document.documentElement.setAttribute('data-theme', resolved);
      const meta = document.getElementById('meta-theme-color');
      if (meta) {
        meta.setAttribute('content', resolved === 'dark' ? '#181816' : '#F6F3EC');
      }
    };
    apply();
    if (themePref === 'system') {
      const mql = window.matchMedia('(prefers-color-scheme: dark)');
      mql.addEventListener('change', apply);
      return () => mql.removeEventListener('change', apply);
    }
  }, [data.settings.theme]);

  // Initial load from IndexedDB — compute daysAway BEFORE updating lastVisitedAt
  useEffect(() => {
    let active = true;
    loadAllData()
      .then(async (loaded) => {
        if (!active) return;
        const away = computeDaysAway(loaded.settings.lastVisitedAt);
        setDaysAway(away);

        const nextSettings: AppSettings = {
          ...loaded.settings,
          lastVisitedAt: nowIso(),
        };
        setData({ ...loaded, settings: nextSettings });
        setLoading(false);
        await saveSettings(nextSettings);
      })
      .catch(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  // Keep offline reminders synced automatically whenever settings, payments, or focused goals change
  useEffect(() => {
    if (loading) return;
    syncScheduledReminders(data).catch(() => undefined);
  }, [
    loading,
    data,
    data.settings.notifications,
    data.finance.bills,
    data.finance.creditCards,
    data.finance.debts,
    data.goals,
  ]);

  const neglectedGoals = useMemo(
    () => findNeglectedPriorities(data.goals, data.entries, Date.now(), data.settings.staleGoalDays),
    [data.goals, data.entries, data.settings.staleGoalDays]
  );

  const dismissResumeCard = useCallback(() => setResumeDismissed(true), []);

  const simulateBreak = useCallback(
    (days: number) => {
      setDaysAway(days);
      setResumeDismissed(false);
      setSettingsOpen(false);
      setActiveTab('today');
      showToast(`Previewing a ${days}-day return welcome card.`);
    },
    [showToast]
  );

  const clearPendingReflectIntent = useCallback(() => setPendingReflectIntent(null), []);

  const openReflectWithPrompt = useCallback((intent: PendingReflectIntent) => {
    setPendingReflectIntent(intent);
    setActiveTab('reflect');
  }, []);

  const updateSettings = useCallback(async (partial: Partial<AppSettings>) => {
    setData((prev) => {
      const next = { ...prev.settings, ...partial };
      saveSettings(next);
      return { ...prev, settings: next };
    });
  }, []);

  const updateSecrets = useCallback(
    (next: LocalSecrets) => {
      saveLocalSecrets(next);
      setSecrets({
        geminiApiKey: next.geminiApiKey.trim(),
        googleDriveClientId: next.googleDriveClientId.trim(),
      });
      showToast('Saved locally on this device.');
    },
    [showToast]
  );

  const reopenOnboarding = useCallback(() => {
    setSettingsOpen(false);
    setOnboardingModalOpen(true);
  }, []);

  const closeReopenedOnboarding = useCallback(() => {
    setOnboardingModalOpen(false);
  }, []);

  const finishGuidedOnboarding = useCallback(
    async (input: {
      userName?: string;
      theme?: ThemePreference;
      currency?: CurrencyCode;
      firstGoal?: { title: string; why: string; lifeAreaId?: string };
      firstPrinciple?: { statement: string; context: string; lifeAreaId?: string };
      financeStarter?: {
        monthlyIncome?: number;
        monthlyNeeds?: number;
        emergencyFundCurrent?: number;
      };
      geminiApiKey?: string;
    }) => {
      const ts = nowIso();
      const prevSettings = dataRef.current.settings;
      const nextSettings: AppSettings = {
        ...prevSettings,
        ...(input.userName !== undefined && input.userName.trim()
          ? { userName: input.userName.trim() }
          : {}),
        ...(input.theme ? { theme: input.theme } : {}),
        onboardingCompleted: true,
        lastVisitedAt: ts,
      };
      await saveSettings(nextSettings);

      const prevFin = dataRef.current.finance;
      const nextFin: FinanceData = {
        ...prevFin,
        ...(input.currency ? { currency: input.currency } : {}),
        ...(input.financeStarter?.monthlyIncome && input.financeStarter.monthlyIncome > 0
          ? { monthlyIncome: input.financeStarter.monthlyIncome }
          : {}),
        ...(input.financeStarter?.monthlyNeeds && input.financeStarter.monthlyNeeds > 0
          ? { monthlyNeeds: input.financeStarter.monthlyNeeds }
          : {}),
        ...(input.financeStarter?.emergencyFundCurrent &&
        input.financeStarter.emergencyFundCurrent > 0
          ? { emergencyFundCurrent: input.financeStarter.emergencyFundCurrent }
          : {}),
        updatedAt: ts,
      };
      await saveFinanceData(nextFin);

      let newGoal: Goal | null = null;
      if (input.firstGoal?.title.trim()) {
        newGoal = {
          id: createId('goal'),
          title: input.firstGoal.title.trim(),
          why: input.firstGoal.why.trim(),
          lifeAreaId: input.firstGoal.lifeAreaId || undefined,
          linkedPrincipleIds: [],
          status: 'active',
          focused: true,
          steps: [],
          statusHistory: [
            {
              id: createId('gh'),
              to: 'active',
              note: input.firstGoal.why.trim() || 'Set during Let’s Start.',
              createdAt: ts,
            },
          ],
          createdAt: ts,
          updatedAt: ts,
          lastReviewedAt: ts,
        };
        await saveGoal(newGoal);
      }

      let newPrinciple: Principle | null = null;
      if (input.firstPrinciple?.statement.trim()) {
        newPrinciple = {
          id: createId('prin'),
          statement: input.firstPrinciple.statement.trim(),
          context: input.firstPrinciple.context.trim(),
          lifeAreaId: input.firstPrinciple.lifeAreaId || undefined,
          status: 'active' as PrincipleStatus,
          revisions: [
            {
              id: createId('rev'),
              statement: input.firstPrinciple.statement.trim(),
              reason: input.firstPrinciple.context.trim() || 'Saved during Let’s Start.',
              status: 'active' as PrincipleStatus,
              createdAt: ts,
            },
          ],
          createdAt: ts,
          updatedAt: ts,
        };
        await savePrinciple(newPrinciple);
      }

      if (input.geminiApiKey && input.geminiApiKey.trim()) {
        const currentSecrets = loadLocalSecrets();
        const updatedSecrets = {
          ...currentSecrets,
          geminiApiKey: input.geminiApiKey.trim(),
        };
        saveLocalSecrets(updatedSecrets);
        setSecrets(updatedSecrets);
      }

      setDataSynced((prev) => ({
        ...prev,
        settings: nextSettings,
        finance: nextFin,
        goals: newGoal ? [newGoal, ...prev.goals] : prev.goals,
        principles: newPrinciple ? [newPrinciple, ...prev.principles] : prev.principles,
      }));
      setOnboardingModalOpen(false);
      setActiveTab('today');
      showToast(
        nextSettings.userName ? `Welcome home, ${nextSettings.userName}.` : 'Stillwater is ready.'
      );
    },
    [setDataSynced, showToast]
  );

  const completeOnboarding = useCallback(
    async (withSample: boolean) => {
      if (withSample) {
        const sample = buildSampleData();
        const sampleFinance = buildSampleFinanceData();
        await Promise.all([
          ...sample.principles.map((p) => savePrinciple(p)),
          ...sample.goals.map((g) => saveGoal(g)),
          ...sample.entries.map((e) => saveEntry(e)),
          saveFinanceData(sampleFinance),
        ]);
        const nextSettings: AppSettings = {
          ...data.settings,
          onboardingCompleted: true,
          hasSampleData: true,
          lastVisitedAt: nowIso(),
        };
        await saveSettings(nextSettings);
        setDataSynced((prev) => ({
          ...prev,
          principles: sample.principles,
          goals: sample.goals,
          entries: sample.entries,
          finance: sampleFinance,
          settings: nextSettings,
        }));
        showToast('Sample data added. You can clear it anytime in Settings.');
        setOnboardingModalOpen(false);
      } else {
        const nextSettings: AppSettings = {
          ...data.settings,
          onboardingCompleted: true,
          hasSampleData: false,
          lastVisitedAt: nowIso(),
        };
        await saveSettings(nextSettings);
        setDataSynced((prev) => ({ ...prev, settings: nextSettings }));
        setOnboardingModalOpen(false);
      }
    },
    [data.settings, setDataSynced, showToast]
  );

  const removeSampleData = useCallback(async () => {
    const samplePrincipleIds = data.principles
      .filter((p) => p.id.startsWith('sample_'))
      .map((p) => p.id);
    const sampleGoalIds = data.goals.filter((g) => g.id.startsWith('sample_')).map((g) => g.id);
    const sampleEntryIds = data.entries.filter((e) => e.id.startsWith('sample_')).map((e) => e.id);

    await Promise.all([
      ...samplePrincipleIds.map((id) => deletePrinciple(id)),
      ...sampleGoalIds.map((id) => deleteGoal(id)),
      ...sampleEntryIds.map((id) => deleteEntry(id)),
    ]);

    const cleanedFinance: FinanceData = {
      ...data.finance,
      accounts: data.finance.accounts.filter((a) => !a.id.startsWith('sample_')),
      debts: data.finance.debts.filter((d) => !d.id.startsWith('sample_')),
      bills: data.finance.bills.filter((b) => !b.id.startsWith('sample_')),
      creditCards: data.finance.creditCards.filter((c) => !c.id.startsWith('sample_')),
      snapshots: data.finance.snapshots.filter((s) => !s.id.startsWith('sample_')),
      decisions: data.finance.decisions.filter((d) => !d.id.startsWith('sample_')),
      updatedAt: nowIso(),
    };
    const nextSettings: AppSettings = { ...data.settings, hasSampleData: false };
    await Promise.all([saveSettings(nextSettings), saveFinanceData(cleanedFinance)]);
    setDataSynced((prev) => ({
      ...prev,
      principles: prev.principles.filter((p) => !p.id.startsWith('sample_')),
      goals: prev.goals.filter((g) => !g.id.startsWith('sample_')),
      entries: prev.entries.filter((e) => !e.id.startsWith('sample_')),
      finance: cleanedFinance,
      settings: nextSettings,
    }));
    showToast('Sample data removed.');
  }, [data, showToast]);

  const resetAllData = useCallback(async () => {
    await clearAllStores();
    const freshAreas = buildStarterLifeAreas();
    await Promise.all(freshAreas.map((a) => saveLifeArea(a)));
    const freshSettings: AppSettings = {
      ...DEFAULT_SETTINGS,
      theme: data.settings.theme,
      onboardingCompleted: false,
      lastVisitedAt: nowIso(),
    };
    await saveSettings(freshSettings);
    setDaysAway(0);
    setResumeDismissed(false);
    setDataSynced({
      lifeAreas: freshAreas,
      principles: [],
      goals: [],
      entries: [],
      reflections: [],
      finance: DEFAULT_FINANCE_DATA,
      settings: freshSettings,
    });
    setSettingsOpen(false);
    showToast('All local entries have been cleared.');
  }, [data.settings.theme, setDataSynced, showToast]);

  const downloadBackup = useCallback(async (): Promise<BackupActionResult> => {
    try {
      const payload = await exportBackupPayload();
      const json = JSON.stringify(payload, null, 2);
      const dateStamp = new Date().toISOString().slice(0, 10);
      const fileName = `stillwater-backup-${dateStamp}.json`;

      const result = await saveBackupFile(fileName, json);
      if (result.ok) {
        await updateSettings({ lastBackupAt: nowIso() });
      }
      if (result.message) {
        showToast(result.message);
      }
      return result;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not save backup file on this device.';
      showToast(msg);
      return { ok: false, message: msg };
    }
  }, [showToast, updateSettings]);

  const shareBackup = useCallback(async (): Promise<BackupActionResult> => {
    try {
      const payload = await exportBackupPayload();
      const json = JSON.stringify(payload, null, 2);
      const dateStamp = new Date().toISOString().slice(0, 10);
      const fileName = `stillwater-backup-${dateStamp}.json`;

      const result = await shareBackupFile(fileName, json);
      if (result.ok) {
        await updateSettings({ lastBackupAt: nowIso() });
      }
      if (!result.cancelled && result.message) {
        showToast(result.message);
      }
      return result;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not share backup from this device.';
      showToast(msg);
      return { ok: false, message: msg };
    }
  }, [showToast, updateSettings]);

  const restoreBackup = useCallback(
    async (payload: BackupPayload, mode: 'merge' | 'replace') => {
      const merged = await importBackupPayload(payload, mode);
      setData(merged);
      showToast(mode === 'merge' ? 'Backup merged safely.' : 'Backup restored.');
    },
    [showToast]
  );

  const runGoogleDriveSync = useCallback(async () => {
    setSyncing(true);
    try {
      const result = await syncWithGoogleDrive(secrets.googleDriveClientId, data);
      await importBackupPayload(result.mergedData, 'replace');
      setData(result.mergedData);
      showToast(result.message);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Google Drive sync failed.';
      await updateSettings({ syncStatusMessage: message });
      throw err;
    } finally {
      setSyncing(false);
    }
  }, [data, secrets.googleDriveClientId, showToast, updateSettings]);

  // Life Areas
  const upsertLifeArea = useCallback(
    async (input: {
      id?: string;
      name: string;
      description: string;
      color: string;
      archived?: boolean;
    }): Promise<LifeArea> => {
      const ts = nowIso();
      const currentAreas = dataRef.current.lifeAreas;
      const existing = input.id ? currentAreas.find((a) => a.id === input.id) : undefined;
      const area: LifeArea = existing
        ? {
            ...existing,
            name: input.name.trim(),
            description: input.description.trim(),
            color: input.color,
            archived: input.archived ?? existing.archived,
            updatedAt: ts,
          }
        : {
            id: createId('area'),
            name: input.name.trim(),
            description: input.description.trim(),
            color: input.color,
            archived: false,
            sortOrder: currentAreas.length,
            createdAt: ts,
            updatedAt: ts,
          };
      await saveLifeArea(area);
      setDataSynced((prev) => {
        const exists = prev.lifeAreas.some((a) => a.id === area.id);
        const list = exists
          ? prev.lifeAreas.map((a) => (a.id === area.id ? area : a))
          : [...prev.lifeAreas, area];
        return { ...prev, lifeAreas: list.sort((a, b) => a.sortOrder - b.sortOrder) };
      });
      return area;
    },
    [setDataSynced]
  );

  // Principles
  const addPrinciple = useCallback(
    async (input: {
      statement: string;
      context: string;
      lifeAreaId?: string;
      status: PrincipleStatus;
    }) => {
      const ts = nowIso();
      const principle: Principle = {
        id: createId('prin'),
        statement: input.statement.trim(),
        context: input.context.trim(),
        lifeAreaId: input.lifeAreaId || undefined,
        status: input.status,
        revisions: [
          {
            id: createId('rev'),
            statement: input.statement.trim(),
            reason: input.context.trim() || 'Initial principle recorded.',
            status: input.status,
            createdAt: ts,
          },
        ],
        createdAt: ts,
        updatedAt: ts,
      };
      await savePrinciple(principle);
      setDataSynced((prev) => ({ ...prev, principles: [principle, ...prev.principles] }));
      showToast('Principle saved.');
      return principle;
    },
    [setDataSynced, showToast]
  );

  const revisePrincipleItem = useCallback(
    async (id: string, newStatement: string, reason: string, newStatus?: PrincipleStatus) => {
      const existing = dataRef.current.principles.find((p) => p.id === id);
      if (!existing) return;
      const updated = revisePrinciplePure(existing, newStatement, reason, newStatus);
      await savePrinciple(updated);
      setDataSynced((prev) => ({
        ...prev,
        principles: prev.principles.map((p) => (p.id === id ? updated : p)),
      }));
      showToast('Principle revised — past version preserved.');
    },
    [setDataSynced, showToast]
  );

  const updatePrincipleMeta = useCallback(
    async (id: string, partial: Partial<Pick<Principle, 'context' | 'lifeAreaId' | 'status'>>) => {
      const existing = data.principles.find((p) => p.id === id);
      if (!existing) return;
      const updated: Principle = { ...existing, ...partial, updatedAt: nowIso() };
      await savePrinciple(updated);
      setData((prev) => ({
        ...prev,
        principles: prev.principles.map((p) => (p.id === id ? updated : p)),
      }));
    },
    [data.principles]
  );

  const removePrinciple = useCallback(
    async (id: string) => {
      await deletePrinciple(id);
      setData((prev) => ({
        ...prev,
        principles: prev.principles.filter((p) => p.id !== id),
      }));
      showToast('Principle removed.');
    },
    [showToast]
  );

  // Goals
  const addGoal = useCallback(
    async (input: {
      title: string;
      why: string;
      lifeAreaId?: string;
      linkedPrincipleIds?: string[];
      focused?: boolean;
      firstStep?: string;
      steps?: unknown[];
    }) => {
      const ts = nowIso();
      const rawCombined = [
        ...(Array.isArray(input.steps) ? input.steps : []),
        ...(input.firstStep?.trim() ? [input.firstStep.trim()] : []),
      ];

      const goal: Goal = {
        id: createId('goal'),
        title: input.title.trim(),
        why: input.why.trim(),
        lifeAreaId: input.lifeAreaId || undefined,
        linkedPrincipleIds: input.linkedPrincipleIds ?? [],
        status: 'active',
        focused: Boolean(input.focused),
        steps: buildStepTreeFromAI(rawCombined, 1, ts),
        statusHistory: [
          {
            id: createId('gh'),
            to: 'active',
            note: input.why.trim() || 'Started pursuing this direction.',
            createdAt: ts,
          },
        ],
        createdAt: ts,
        updatedAt: ts,
        lastReviewedAt: ts,
      };
      await saveGoal(goal);
      setDataSynced((prev) => ({ ...prev, goals: [goal, ...prev.goals] }));
      showToast('Goal added.');
      return goal;
    },
    [setDataSynced, showToast]
  );

  const updateGoal = useCallback(async (goal: Goal) => {
    const updated = { ...goal, updatedAt: nowIso(), lastReviewedAt: nowIso() };
    await saveGoal(updated);
    setData((prev) => ({ ...prev, goals: prev.goals.map((g) => (g.id === goal.id ? updated : g)) }));
  }, []);

  const changeGoalStatus = useCallback(
    async (id: string, status: GoalStatus, note: string) => {
      const existing = dataRef.current.goals.find((g) => g.id === id);
      if (!existing) return;
      const ts = nowIso();
      const updated: Goal = {
        ...existing,
        status,
        focused: status === 'active' ? existing.focused : false,
        statusHistory: [
          ...existing.statusHistory,
          {
            id: createId('gh'),
            from: existing.status,
            to: status,
            note: note.trim() || `Moved to ${status.replace('_', ' ')}.`,
            createdAt: ts,
          },
        ],
        updatedAt: ts,
        lastReviewedAt: ts,
      };
      await saveGoal(updated);
      setDataSynced((prev) => ({
        ...prev,
        goals: prev.goals.map((g) => (g.id === id ? updated : g)),
      }));
      showToast(
        status === 'paused'
          ? 'Paused gently.'
          : status === 'completed'
            ? 'Marked complete.'
            : status === 'let_go'
              ? 'Let go with clarity.'
              : 'Resumed goal.'
      );
    },
    [setDataSynced, showToast]
  );

  const toggleGoalFocus = useCallback(
    async (id: string) => {
      const existing = data.goals.find((g) => g.id === id);
      if (!existing) return;
      const nextFocused = !existing.focused;
      const currentFocusedCount = data.goals.filter((g) => g.focused && g.status === 'active').length;
      if (nextFocused && currentFocusedCount >= 3) {
        showToast('Keep Today calm: up to 3 focused goals at a time.');
        return;
      }
      const ts = nowIso();
      const updated: Goal = { ...existing, focused: nextFocused, updatedAt: ts, lastReviewedAt: ts };
      await saveGoal(updated);
      setData((prev) => ({ ...prev, goals: prev.goals.map((g) => (g.id === id ? updated : g)) }));
    },
    [data.goals, showToast]
  );

  const touchGoalReviewed = useCallback(
    async (id: string) => {
      const existing = data.goals.find((g) => g.id === id);
      if (!existing) return;
      const ts = nowIso();
      const updated: Goal = { ...existing, lastReviewedAt: ts, updatedAt: ts };
      await saveGoal(updated);
      setData((prev) => ({ ...prev, goals: prev.goals.map((g) => (g.id === id ? updated : g)) }));
      showToast('Kept active — no rush.');
    },
    [data.goals, showToast]
  );

  const addGoalStep = useCallback(
    async (
      goalId: string,
      text: string,
      parentStepId: string | null = null,
      nestedRawSubtasks?: unknown
    ): Promise<boolean> => {
      const existing = dataRef.current.goals.find((g) => g.id === goalId);
      if (!existing || !text.trim()) return false;
      const ts = nowIso();
      const res = addSubtaskInTree(
        existing.steps,
        parentStepId,
        text,
        nestedRawSubtasks,
        1,
        ts
      );
      if (!res.added) {
        showToast('Subtasks can go up to 3 levels deep.');
        return false;
      }
      const updated: Goal = {
        ...existing,
        steps: res.steps,
        updatedAt: ts,
        lastReviewedAt: ts,
      };
      await saveGoal(updated);
      setDataSynced((prev) => ({
        ...prev,
        goals: prev.goals.map((g) => (g.id === goalId ? updated : g)),
      }));
      return true;
    },
    [setDataSynced, showToast]
  );

  const editGoalStep = useCallback(
    async (goalId: string, stepId: string, newText: string) => {
      const existing = dataRef.current.goals.find((g) => g.id === goalId);
      if (!existing || !newText.trim()) return;
      const ts = nowIso();
      const updated: Goal = {
        ...existing,
        steps: editStepInTree(existing.steps, stepId, newText),
        updatedAt: ts,
      };
      await saveGoal(updated);
      setDataSynced((prev) => ({
        ...prev,
        goals: prev.goals.map((g) => (g.id === goalId ? updated : g)),
      }));
    },
    [setDataSynced]
  );

  const toggleGoalStep = useCallback(
    async (goalId: string, stepId: string) => {
      const existing = dataRef.current.goals.find((g) => g.id === goalId);
      if (!existing) return;
      const ts = nowIso();
      const updated: Goal = {
        ...existing,
        steps: toggleStepInTree(existing.steps, stepId, ts),
        updatedAt: ts,
        lastReviewedAt: ts,
      };
      await saveGoal(updated);
      setDataSynced((prev) => ({
        ...prev,
        goals: prev.goals.map((g) => (g.id === goalId ? updated : g)),
      }));
    },
    [setDataSynced]
  );

  const deleteGoalStep = useCallback(
    async (goalId: string, stepId: string) => {
      const existing = dataRef.current.goals.find((g) => g.id === goalId);
      if (!existing) return;
      const ts = nowIso();
      const updated: Goal = {
        ...existing,
        steps: deleteStepInTree(existing.steps, stepId),
        updatedAt: ts,
      };
      await saveGoal(updated);
      setDataSynced((prev) => ({
        ...prev,
        goals: prev.goals.map((g) => (g.id === goalId ? updated : g)),
      }));
    },
    [setDataSynced]
  );

  const removeGoal = useCallback(
    async (id: string) => {
      await deleteGoal(id);
      setData((prev) => ({ ...prev, goals: prev.goals.filter((g) => g.id !== id) }));
      showToast('Goal deleted.');
    },
    [showToast]
  );

  // Journal Entries
  const addEntry = useCallback(
    async (input: {
      text: string;
      kind?: EntryKind;
      lifeAreaId?: string;
      goalId?: string;
      tags?: string[];
      isMilestone?: boolean;
    }) => {
      const ts = nowIso();
      const entry: JournalEntry = {
        id: createId('entry'),
        text: input.text.trim(),
        kind: input.kind,
        lifeAreaId: input.lifeAreaId || undefined,
        goalId: input.goalId || undefined,
        tags: input.tags ?? [],
        isMilestone: Boolean(input.isMilestone),
        createdAt: ts,
        updatedAt: ts,
      };
      await saveEntry(entry);
      setDataSynced((prev) => ({ ...prev, entries: [entry, ...prev.entries] }));
      showToast('Saved to your journal.');
      return entry;
    },
    [setDataSynced, showToast]
  );

  const updateEntry = useCallback(async (entry: JournalEntry) => {
    const updated = { ...entry, updatedAt: nowIso() };
    await saveEntry(updated);
    setData((prev) => ({
      ...prev,
      entries: prev.entries.map((e) => (e.id === entry.id ? updated : e)),
    }));
  }, []);

  const toggleEntryMilestone = useCallback(
    async (id: string) => {
      const existing = data.entries.find((e) => e.id === id);
      if (!existing) return;
      const updated = { ...existing, isMilestone: !existing.isMilestone, updatedAt: nowIso() };
      await saveEntry(updated);
      setData((prev) => ({
        ...prev,
        entries: prev.entries.map((e) => (e.id === id ? updated : e)),
      }));
    },
    [data.entries]
  );

  const removeEntry = useCallback(
    async (id: string) => {
      await deleteEntry(id);
      setData((prev) => ({ ...prev, entries: prev.entries.filter((e) => e.id !== id) }));
      showToast('Entry deleted.');
    },
    [showToast]
  );

  // Reflections & Proposals
  const saveReflectionSession = useCallback(
    async (session: ReflectionSession) => {
      await saveReflection(session);
      setDataSynced((prev) => {
        const exists = prev.reflections.some((r) => r.id === session.id);
        const list = exists
          ? prev.reflections.map((r) => (r.id === session.id ? session : r))
          : [session, ...prev.reflections];
        return {
          ...prev,
          reflections: list.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
        };
      });
    },
    [setDataSynced]
  );

  const removeReflectionSession = useCallback(
    async (id: string) => {
      await deleteReflection(id);
      setDataSynced((prev) => ({
        ...prev,
        reflections: prev.reflections.filter((r) => r.id !== id),
      }));
    },
    [setDataSynced]
  );

  const markProposalStatus = useCallback(
    async (
      sessionId: string,
      messageId: string,
      proposalId: string,
      status: 'approved' | 'dismissed'
    ) => {
      const session = dataRef.current.reflections.find((r) => r.id === sessionId);
      if (!session) return;
      const updatedSession: ReflectionSession = {
        ...session,
        updatedAt: nowIso(),
        messages: session.messages.map((m) =>
          m.id === messageId
            ? {
                ...m,
                proposals: m.proposals?.map((p) => (p.id === proposalId ? { ...p, status } : p)),
              }
            : m
        ),
      };
      await saveReflection(updatedSession);
      setDataSynced((prev) => ({
        ...prev,
        reflections: prev.reflections.map((r) => (r.id === sessionId ? updatedSession : r)),
      }));
    },
    [setDataSynced]
  );

  const resolveLifeAreaId = useCallback((p: Record<string, unknown>): string | undefined => {
    const areas = dataRef.current.lifeAreas;
    if (typeof p.lifeAreaId === 'string' && areas.some((a) => a.id === p.lifeAreaId)) {
      return p.lifeAreaId;
    }
    if (typeof p.lifeAreaName === 'string' && p.lifeAreaName.trim()) {
      const target = p.lifeAreaName.trim().toLowerCase();
      const match = areas.find((a) => a.name.toLowerCase() === target);
      if (match) return match.id;
    }
    return undefined;
  }, []);

  const resolveGoalId = useCallback((p: Record<string, unknown>): string | undefined => {
    const goals = dataRef.current.goals;
    if (typeof p.goalId === 'string' && goals.some((g) => g.id === p.goalId)) {
      return p.goalId;
    }
    if (typeof p.goalTitle === 'string' && p.goalTitle.trim()) {
      const target = p.goalTitle.trim().toLowerCase();
      const exact = goals.find((g) => g.title.toLowerCase() === target);
      if (exact) return exact.id;
      const partial = goals.find(
        (g) => g.title.toLowerCase().includes(target) || target.includes(g.title.toLowerCase())
      );
      if (partial) return partial.id;
    }
    return undefined;
  }, []);

  const resolvePrincipleId = useCallback((p: Record<string, unknown>): string | undefined => {
    const principles = dataRef.current.principles;
    if (typeof p.principleId === 'string' && principles.some((pr) => pr.id === p.principleId)) {
      return p.principleId;
    }
    if (typeof p.currentStatement === 'string' && p.currentStatement.trim()) {
      const target = p.currentStatement.trim().toLowerCase();
      const match = principles.find(
        (pr) =>
          pr.statement.toLowerCase() === target ||
          pr.statement.toLowerCase().includes(target) ||
          target.includes(pr.statement.toLowerCase())
      );
      if (match) return match.id;
    }
    return undefined;
  }, []);

  const updateFinance = useCallback(
    async (updater: (prev: FinanceData) => FinanceData) => {
      const next: FinanceData = { ...updater(dataRef.current.finance), updatedAt: nowIso() };
      await saveFinanceData(next);
      setDataSynced((prev) => ({ ...prev, finance: next }));
    },
    [setDataSynced]
  );

  const executeProposalAction = useCallback(
    async (proposal: AIProposal) => {
      const p = proposal.payload;
      switch (proposal.type) {
        case 'create_life_area': {
          const name = typeof p.name === 'string' ? p.name.trim() : proposal.summary;
          if (!name) break;
          const existing = dataRef.current.lifeAreas.find(
            (a) => !a.archived && a.name.toLowerCase() === name.toLowerCase()
          );
          if (existing) {
            showToast(`Life area "${existing.name}" already exists.`);
            break;
          }
          const description = typeof p.description === 'string' ? p.description : '';
          const color =
            typeof p.color === 'string' && /^#[0-9a-f]{3,8}$/i.test(p.color.trim())
              ? p.color.trim()
              : '#4F6D5A';
          await upsertLifeArea({ name, description, color });
          showToast(`Life area "${name}" added.`);
          break;
        }
        case 'create_journal_entry': {
          const text = typeof p.text === 'string' ? p.text : proposal.summary;
          const kind = typeof p.kind === 'string' ? (p.kind as EntryKind) : 'lesson';
          await addEntry({
            text,
            kind,
            lifeAreaId: resolveLifeAreaId(p),
            isMilestone: Boolean(p.isMilestone),
          });
          break;
        }
        case 'add_goal_step': {
          const goalId = resolveGoalId(p);
          const text = typeof p.text === 'string' ? p.text : proposal.summary;
          if (goalId) {
            const goal = dataRef.current.goals.find((g) => g.id === goalId);
            const parentQuery = {
              id: typeof p.parentStepId === 'string' ? p.parentStepId : undefined,
              text: typeof p.parentStepText === 'string' ? p.parentStepText : undefined,
            };
            const foundParent =
              goal && (parentQuery.id || parentQuery.text)
                ? findStepByIdOrText(goal.steps, parentQuery)
                : null;
            const parentId = foundParent && foundParent.depth < 3 ? foundParent.step.id : null;
            await addGoalStep(goalId, text, parentId, p.subtasks);
            showToast(
              parentId
                ? 'Subtask added to your goal.'
                : foundParent && foundParent.depth >= 3
                  ? 'Max 3 levels reached — added as a top-level task.'
                  : 'Task added to your goal.'
            );
          } else {
            showToast('Goal not found — saved suggestion as a journal note.');
            await addEntry({ text, kind: 'thought' });
          }
          break;
        }
        case 'update_goal_status': {
          const goalId = resolveGoalId(p);
          const status = (typeof p.status === 'string' ? p.status : 'paused') as GoalStatus;
          const note = typeof p.note === 'string' ? p.note : 'Updated after reflection.';
          if (goalId) {
            await changeGoalStatus(goalId, status, note);
          } else {
            showToast('Could not match that goal.');
          }
          break;
        }
        case 'create_goal': {
          const title = typeof p.title === 'string' ? p.title : proposal.summary;
          const why = typeof p.why === 'string' ? p.why : '';
          const steps = Array.isArray(p.steps) ? p.steps : [];
          const firstStep = typeof p.firstStep === 'string' ? p.firstStep : undefined;
          await addGoal({
            title,
            why,
            lifeAreaId: resolveLifeAreaId(p),
            focused: Boolean(p.focused),
            firstStep,
            steps,
          });
          break;
        }
        case 'create_principle': {
          const statement = typeof p.statement === 'string' ? p.statement : proposal.summary;
          const context = typeof p.context === 'string' ? p.context : '';
          const status =
            p.status === 'questioning' || p.status === 'retired' ? p.status : 'active';
          await addPrinciple({
            statement,
            context,
            lifeAreaId: resolveLifeAreaId(p),
            status,
          });
          break;
        }
        case 'revise_principle': {
          const principleId = resolvePrincipleId(p);
          const statement = typeof p.statement === 'string' ? p.statement : '';
          const reason = typeof p.reason === 'string' ? p.reason : 'Refined after reflection.';
          const status =
            p.status === 'active' || p.status === 'questioning' || p.status === 'retired'
              ? p.status
              : undefined;
          if (principleId && statement) {
            await revisePrincipleItem(principleId, statement, reason, status);
          } else {
            showToast('Could not match that principle to revise.');
          }
          break;
        }
        case 'update_finance_cashflow': {
          const patch: Partial<FinanceData> = {};
          const numFields = [
            'monthlyIncome',
            'monthlyNeeds',
            'monthlyWants',
            'emergencyFundCurrent',
            'emergencyFundTargetMonths',
            'toxicAprThreshold',
          ] as const;
          for (const key of numFields) {
            const val = Number(p[key]);
            if (p[key] !== undefined && Number.isFinite(val) && val >= 0) {
              patch[key] =
                key === 'emergencyFundTargetMonths' || key === 'toxicAprThreshold'
                  ? Math.max(1, val)
                  : val;
            }
          }
          if (typeof p.noDebtsConfirmed === 'boolean') {
            patch.noDebtsConfirmed = p.noDebtsConfirmed;
          }
          if (typeof p.moneyPulseNote === 'string' && p.moneyPulseNote.trim()) {
            patch.moneyPulseNote = p.moneyPulseNote.trim();
          }
          await updateFinance((prev) => ({ ...prev, ...patch }));
          showToast('Cash flow updated in Finances.');
          break;
        }
        case 'update_protection_shield': {
          await updateFinance((prev) => ({
            ...prev,
            protection: {
              ...prev.protection,
              ...(typeof p.healthInsurance === 'boolean'
                ? { healthInsurance: p.healthInsurance }
                : {}),
              ...(p.termLifeStatus === 'covered' ||
              p.termLifeStatus === 'no_dependents' ||
              p.termLifeStatus === 'needed'
                ? { termLifeStatus: p.termLifeStatus }
                : {}),
              ...(typeof p.nomineesUpdated === 'boolean'
                ? { nomineesUpdated: p.nomineesUpdated }
                : {}),
              ...(typeof p.emergencyDocsReady === 'boolean'
                ? { emergencyDocsReady: p.emergencyDocsReady }
                : {}),
            },
          }));
          showToast('Protection Shield updated in Finances.');
          break;
        }
        case 'add_finance_account': {
          const name = typeof p.name === 'string' ? p.name.trim() : proposal.summary;
          const allowedCats: AssetCategory[] = [
            'cash',
            'fixed_deposit',
            'index_funds',
            'stocks',
            'real_estate',
            'business',
            'other',
          ];
          const category: AssetCategory = allowedCats.includes(p.category as AssetCategory)
            ? (p.category as AssetCategory)
            : 'cash';
          const balance = Number.isFinite(Number(p.balance)) ? Math.max(0, Number(p.balance)) : 0;
          await updateFinance((prev) => ({
            ...prev,
            accounts: [
              ...prev.accounts,
              {
                id: createId('acc'),
                name,
                category,
                balance,
                isEmergencyFund: Boolean(p.isEmergencyFund),
                updatedAt: nowIso(),
              },
            ],
          }));
          showToast(`Account "${name}" added.`);
          break;
        }
        case 'add_finance_debt': {
          const name = typeof p.name === 'string' ? p.name.trim() : proposal.summary;
          const balance = Number.isFinite(Number(p.balance)) ? Math.max(0, Number(p.balance)) : 0;
          const monthlyPayment = Number.isFinite(Number(p.monthlyPayment))
            ? Math.max(0, Number(p.monthlyPayment))
            : 0;
          const interestRate =
            p.interestRate !== undefined && Number.isFinite(Number(p.interestRate))
              ? Math.max(0, Number(p.interestRate))
              : undefined;
          const interestRateBasis =
            p.interestRateBasis === 'daily' ||
            p.interestRateBasis === 'monthly' ||
            p.interestRateBasis === 'annual'
              ? p.interestRateBasis
              : undefined;
          const repaymentType =
            p.repaymentType === 'flexible_principal' || p.repaymentType === 'fixed_emi'
              ? p.repaymentType
              : undefined;
          const scheduleType =
            p.scheduleType === 'every_n_days' || p.scheduleType === 'monthly'
              ? p.scheduleType
              : undefined;
          const cycleDays =
            scheduleType === 'every_n_days' && Number.isFinite(Number(p.cycleDays))
              ? Math.max(1, Math.round(Number(p.cycleDays)))
              : scheduleType === 'every_n_days'
                ? 30
                : undefined;
          const nextDueDate =
            typeof p.nextDueDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(p.nextDueDate.trim())
              ? p.nextDueDate.trim()
              : undefined;
          await updateFinance((prev) => ({
            ...prev,
            noDebtsConfirmed: false,
            debts: [
              ...prev.debts,
              {
                id: createId('debt'),
                name,
                balance,
                monthlyPayment,
                interestRate,
                interestRateBasis,
                repaymentType,
                scheduleType,
                cycleDays,
                nextDueDate,
                updatedAt: nowIso(),
              },
            ],
          }));
          showToast(`Debt "${name}" added.`);
          break;
        }
        case 'add_recurring_bill': {
          const name = typeof p.name === 'string' ? p.name.trim() : proposal.summary;
          const amount = Number.isFinite(Number(p.amount)) ? Math.max(0, Number(p.amount)) : 0;
          const frequency: 'monthly' | 'yearly' | 'prepaid' =
            p.frequency === 'yearly'
              ? 'yearly'
              : p.frequency === 'prepaid'
                ? 'prepaid'
                : 'monthly';
          const validityDays =
            frequency === 'prepaid' && Number.isFinite(Number(p.validityDays))
              ? Math.max(1, Math.round(Number(p.validityDays)))
              : frequency === 'prepaid'
                ? 28
                : undefined;
          const nextDueDate =
            typeof p.nextDueDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(p.nextDueDate.trim())
              ? p.nextDueDate.trim()
              : undefined;
          await updateFinance((prev) => ({
            ...prev,
            bills: [
              ...prev.bills,
              {
                id: createId('bill'),
                name,
                amount,
                frequency,
                validityDays,
                nextDueDate,
                essential: Boolean(p.essential),
                active: true,
                updatedAt: nowIso(),
              },
            ],
          }));
          showToast(`Bill "${name}" added.`);
          break;
        }
        case 'log_finance_decision': {
          const title = typeof p.title === 'string' ? p.title.trim() : proposal.summary;
          const amount =
            p.amount !== undefined && Number.isFinite(Number(p.amount))
              ? Math.max(0, Number(p.amount))
              : undefined;
          const reasoning = typeof p.reasoning === 'string' ? p.reasoning.trim() : '';
          const ts = nowIso();
          await updateFinance((prev) => ({
            ...prev,
            decisions: [
              {
                id: createId('fdec'),
                title,
                amount,
                reasoning,
                createdAt: ts,
                updatedAt: ts,
              },
              ...prev.decisions,
            ],
          }));
          showToast('Financial decision saved.');
          break;
        }
      }
    },
    [
      addEntry,
      addGoal,
      addGoalStep,
      addPrinciple,
      changeGoalStatus,
      resolveGoalId,
      resolveLifeAreaId,
      resolvePrincipleId,
      revisePrincipleItem,
      showToast,
      updateFinance,
      upsertLifeArea,
    ]
  );

  const applyProposal = useCallback(
    async (sessionId: string, messageId: string, proposal: AIProposal) => {
      await executeProposalAction(proposal);
      await markProposalStatus(sessionId, messageId, proposal.id, 'approved');
    },
    [executeProposalAction, markProposalStatus]
  );

  const applyAllPendingProposals = useCallback(
    async (sessionId: string, messageId: string): Promise<number> => {
      const session = dataRef.current.reflections.find((r) => r.id === sessionId);
      const message = session?.messages.find((m) => m.id === messageId);
      const pending = (message?.proposals ?? []).filter((p) => p.status === 'pending');
      if (pending.length === 0) return 0;

      // Apply dependencies first: Life Areas → Principles & Goals → everything else
      const priority: Record<AIProposal['type'], number> = {
        create_life_area: 0,
        create_principle: 1,
        revise_principle: 1,
        create_goal: 2,
        add_goal_step: 3,
        update_goal_status: 3,
        update_finance_cashflow: 3,
        update_protection_shield: 3,
        add_finance_account: 3,
        add_finance_debt: 3,
        add_recurring_bill: 3,
        log_finance_decision: 4,
        create_journal_entry: 4,
      };
      const ordered = [...pending].sort((a, b) => priority[a.type] - priority[b.type]);

      for (const proposal of ordered) {
        await executeProposalAction(proposal);
        await markProposalStatus(sessionId, messageId, proposal.id, 'approved');
      }
      showToast(`Saved ${ordered.length} updates to Stillwater.`);
      return ordered.length;
    },
    [executeProposalAction, markProposalStatus, showToast]
  );

  const dismissProposal = useCallback(
    async (sessionId: string, messageId: string, proposalId: string) => {
      await markProposalStatus(sessionId, messageId, proposalId, 'dismissed');
    },
    [markProposalStatus]
  );

  const importExternalAIReply = useCallback(
    async (
      rawText: string,
      mode: AIMode,
      activeSessionId: string | null
    ): Promise<{ sessionId: string; proposalCount: number; cleanText: string }> => {
      const { cleanText, proposals } = parseProposals(rawText);
      const displayText =
        cleanText ||
        (proposals.length > 0
          ? 'Imported suggested updates from your external AI conversation.'
          : rawText.trim());

      const ts = nowIso();
      const assistantMessage: ChatMessage = {
        id: createId('msg'),
        role: 'assistant',
        content: displayText,
        mode,
        proposals,
        createdAt: ts,
      };

      const existing = activeSessionId
        ? dataRef.current.reflections.find((r) => r.id === activeSessionId)
        : undefined;

      const session: ReflectionSession = existing
        ? {
            ...existing,
            mode,
            messages: [...existing.messages, assistantMessage],
            updatedAt: ts,
          }
        : {
            id: createId('refl'),
            title: 'Imported AI reflection',
            kind: 'general',
            mode,
            messages: [assistantMessage],
            createdAt: ts,
            updatedAt: ts,
          };

      await saveReflectionSession(session);
      return {
        sessionId: session.id,
        proposalCount: proposals.length,
        cleanText: displayText,
      };
    },
    [saveReflectionSession]
  );

  const value: AppContextValue = {
    data,
    secrets,
    loading,
    activeTab,
    setActiveTab,
    settingsOpen,
    setSettingsOpen,
    daysAway,
    resumeDismissed,
    dismissResumeCard,
    simulateBreak,
    neglectedGoals,
    syncing,
    toastMessage,
    showToast,
    pendingReflectIntent,
    clearPendingReflectIntent,
    openReflectWithPrompt,
    onboardingModalOpen,
    reopenOnboarding,
    closeReopenedOnboarding,
    completeOnboarding,
    finishGuidedOnboarding,
    removeSampleData,
    resetAllData,
    updateSettings,
    updateSecrets,
    downloadBackup,
    shareBackup,
    restoreBackup,
    runGoogleDriveSync,
    upsertLifeArea,
    addPrinciple,
    revisePrincipleItem,
    updatePrincipleMeta,
    removePrinciple,
    addGoal,
    updateGoal,
    changeGoalStatus,
    toggleGoalFocus,
    touchGoalReviewed,
    addGoalStep,
    editGoalStep,
    toggleGoalStep,
    deleteGoalStep,
    removeGoal,
    addEntry,
    updateEntry,
    toggleEntryMilestone,
    removeEntry,
    saveReflectionSession,
    removeReflectionSession,
    applyProposal,
    applyAllPendingProposals,
    dismissProposal,
    importExternalAIReply,
    updateFinance,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
