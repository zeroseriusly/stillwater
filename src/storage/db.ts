import { openDB, type IDBPDatabase } from 'idb';
import {
  DEFAULT_FINANCE_DATA,
  DEFAULT_PROTECTION_SHIELD,
  DEFAULT_SETTINGS,
  type AppSettings,
  type BackupPayload,
  type FinanceData,
  type FinanceLevel,
  type Goal,
  type JournalEntry,
  type LifeArea,
  type LocalSecrets,
  type Principle,
  type PrincipleRevision,
  type PrincipleStatus,
  type ReflectionSession,
  type StillwaterData,
} from '../types/models';
import { createId, nowIso } from '../utils/idAndDate';
import { buildStarterLifeAreas } from './seed';

const DB_NAME = 'stillwater_db';
const DB_VERSION = 1;
const SECRETS_KEY = 'stillwater_local_secrets';
export const BACKUP_SCHEMA_VERSION = 1;

interface StillwaterDBSchema {
  lifeAreas: { key: string; value: LifeArea };
  principles: { key: string; value: Principle };
  goals: { key: string; value: Goal };
  entries: { key: string; value: JournalEntry };
  reflections: { key: string; value: ReflectionSession };
  meta: { key: string; value: { key: string; value: unknown } };
}

let dbPromise: Promise<IDBPDatabase<StillwaterDBSchema>> | null = null;

function getDb(): Promise<IDBPDatabase<StillwaterDBSchema>> {
  if (!dbPromise) {
    dbPromise = openDB<StillwaterDBSchema>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('lifeAreas')) {
          db.createObjectStore('lifeAreas', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('principles')) {
          db.createObjectStore('principles', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('goals')) {
          db.createObjectStore('goals', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('entries')) {
          db.createObjectStore('entries', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('reflections')) {
          db.createObjectStore('reflections', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('meta')) {
          db.createObjectStore('meta', { keyPath: 'key' });
        }
      },
    });
  }
  return dbPromise;
}

export function resetDbHandleForTests(): void {
  dbPromise = null;
}

// Local secrets live ONLY in localStorage and are NEVER exported or synced to Drive.
export function loadLocalSecrets(): LocalSecrets {
  try {
    const raw = localStorage.getItem(SECRETS_KEY);
    if (!raw) return { geminiApiKey: '', googleDriveClientId: '' };
    const parsed = JSON.parse(raw) as Partial<LocalSecrets>;
    return {
      geminiApiKey: typeof parsed.geminiApiKey === 'string' ? parsed.geminiApiKey : '',
      googleDriveClientId:
        typeof parsed.googleDriveClientId === 'string' ? parsed.googleDriveClientId : '',
    };
  } catch {
    return { geminiApiKey: '', googleDriveClientId: '' };
  }
}

export function saveLocalSecrets(secrets: LocalSecrets): void {
  localStorage.setItem(
    SECRETS_KEY,
    JSON.stringify({
      geminiApiKey: secrets.geminiApiKey.trim(),
      googleDriveClientId: secrets.googleDriveClientId.trim(),
    })
  );
}

/**
 * Normalizes and migrates older FinanceData shapes (basic/intermediate/advanced -> stage1/stage2/stage3)
 * with zero data loss.
 */
export function sanitizeFinanceData(
  raw?: Partial<Omit<FinanceData, 'level'>> & { level?: string }
): FinanceData {
  const input = raw ?? {};
  const rawLevel = input.level;
  const level: FinanceLevel =
    rawLevel === 'stage1' || rawLevel === 'stage2' || rawLevel === 'stage3'
      ? rawLevel
      : rawLevel === 'intermediate'
        ? 'stage2'
        : rawLevel === 'advanced'
          ? 'stage3'
          : 'stage1';

  const toxicRaw = Number(input.toxicAprThreshold);
  const fiRaw = Number(input.fiMultiplier);

  return {
    ...DEFAULT_FINANCE_DATA,
    ...input,
    level,
    toxicAprThreshold: Number.isFinite(toxicRaw) && toxicRaw > 0 ? toxicRaw : 17,
    debtPayoffMethod: input.debtPayoffMethod === 'snowball' ? 'snowball' : 'avalanche',
    fiMultiplier: Number.isFinite(fiRaw) && fiRaw >= 20 ? fiRaw : 25,
    protection: {
      ...DEFAULT_PROTECTION_SHIELD,
      ...(input.protection ?? {}),
    },
    targetAllocation: { ...(input.targetAllocation ?? {}) },
    accounts: Array.isArray(input.accounts) ? input.accounts : [],
    debts: Array.isArray(input.debts) ? input.debts : [],
    bills: Array.isArray(input.bills) ? input.bills : [],
    creditCards: Array.isArray(input.creditCards) ? input.creditCards : [],
    snapshots: Array.isArray(input.snapshots) ? input.snapshots : [],
    decisions: Array.isArray(input.decisions) ? input.decisions : [],
  };
}

export async function loadAllData(): Promise<StillwaterData> {
  const db = await getDb();
  const [lifeAreas, principles, goals, entries, reflections, settingsRow, financeRow] =
    await Promise.all([
      db.getAll('lifeAreas'),
      db.getAll('principles'),
      db.getAll('goals'),
      db.getAll('entries'),
      db.getAll('reflections'),
      db.get('meta', 'settings'),
      db.get('meta', 'finance'),
    ]);

  let finalAreas = lifeAreas;
  if (finalAreas.length === 0) {
    finalAreas = buildStarterLifeAreas();
    const tx = db.transaction('lifeAreas', 'readwrite');
    for (const area of finalAreas) {
      await tx.store.put(area);
    }
    await tx.done;
  }

  const storedSettings = (settingsRow?.value ?? {}) as Partial<AppSettings>;
  const settings: AppSettings = { ...DEFAULT_SETTINGS, ...storedSettings };
  const storedFinance = (financeRow?.value ?? {}) as Partial<Omit<FinanceData, 'level'>> & {
    level?: string;
  };
  const finance: FinanceData = sanitizeFinanceData(storedFinance);

  return {
    lifeAreas: [...finalAreas].sort((a, b) => a.sortOrder - b.sortOrder),
    principles: [...principles].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
    goals: [...goals].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
    entries: [...entries].sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    reflections: [...reflections].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
    finance,
    settings,
  };
}

export async function saveSettings(settings: AppSettings): Promise<void> {
  const db = await getDb();
  await db.put('meta', { key: 'settings', value: settings });
}

export async function saveFinanceData(finance: FinanceData): Promise<void> {
  const db = await getDb();
  await db.put('meta', { key: 'finance', value: finance });
}

export async function saveLifeArea(item: LifeArea): Promise<void> {
  const db = await getDb();
  await db.put('lifeAreas', item);
}

export async function savePrinciple(item: Principle): Promise<void> {
  const db = await getDb();
  await db.put('principles', item);
}

export async function deletePrinciple(id: string): Promise<void> {
  const db = await getDb();
  await db.delete('principles', id);
}

export async function saveGoal(item: Goal): Promise<void> {
  const db = await getDb();
  await db.put('goals', item);
}

export async function deleteGoal(id: string): Promise<void> {
  const db = await getDb();
  await db.delete('goals', id);
}

export async function saveEntry(item: JournalEntry): Promise<void> {
  const db = await getDb();
  await db.put('entries', item);
}

export async function deleteEntry(id: string): Promise<void> {
  const db = await getDb();
  await db.delete('entries', id);
}

export async function saveReflection(item: ReflectionSession): Promise<void> {
  const db = await getDb();
  await db.put('reflections', item);
}

export async function deleteReflection(id: string): Promise<void> {
  const db = await getDb();
  await db.delete('reflections', id);
}

export async function clearAllStores(): Promise<void> {
  const db = await getDb();
  const tx = db.transaction(
    ['lifeAreas', 'principles', 'goals', 'entries', 'reflections', 'meta'],
    'readwrite'
  );
  await Promise.all([
    tx.objectStore('lifeAreas').clear(),
    tx.objectStore('principles').clear(),
    tx.objectStore('goals').clear(),
    tx.objectStore('entries').clear(),
    tx.objectStore('reflections').clear(),
    tx.objectStore('meta').clear(),
  ]);
  await tx.done;
}

/**
 * Pure helper that appends an immutable revision to a principle's history.
 */
export function revisePrinciple(
  principle: Principle,
  newStatement: string,
  reason: string,
  newStatus?: PrincipleStatus,
  timestamp: string = nowIso()
): Principle {
  const trimmedStatement = newStatement.trim();
  const trimmedReason = reason.trim() || 'Refined after reflection.';
  const status: PrincipleStatus = newStatus ?? principle.status;

  const existingRevisions: PrincipleRevision[] =
    principle.revisions.length > 0
      ? principle.revisions
      : [
          {
            id: createId('rev'),
            statement: principle.statement,
            reason: 'Initial principle',
            status: principle.status,
            createdAt: principle.createdAt,
          },
        ];

  const revision: PrincipleRevision = {
    id: createId('rev'),
    statement: trimmedStatement,
    reason: trimmedReason,
    status,
    createdAt: timestamp,
  };

  return {
    ...principle,
    statement: trimmedStatement,
    status,
    revisions: [...existingRevisions, revision],
    updatedAt: timestamp,
  };
}

/**
 * Produces a portable backup JSON payload. Deliberately excludes LocalSecrets.
 */
export function createBackupPayload(data: StillwaterData): BackupPayload {
  return {
    schemaVersion: BACKUP_SCHEMA_VERSION,
    appName: 'Stillwater',
    exportedAt: nowIso(),
    lifeAreas: data.lifeAreas,
    principles: data.principles,
    goals: data.goals,
    entries: data.entries,
    reflections: data.reflections,
    finance: data.finance,
    settings: {
      ...data.settings,
      syncStatusMessage: undefined,
    },
  };
}

export async function exportBackupPayload(): Promise<BackupPayload> {
  const data = await loadAllData();
  return createBackupPayload(data);
}

function mergeByUpdatedAt<T extends { id: string; updatedAt: string }>(
  local: T[],
  remote: T[]
): T[] {
  const map = new Map<string, T>();
  for (const item of local) {
    map.set(item.id, item);
  }
  for (const item of remote) {
    const existing = map.get(item.id);
    if (!existing) {
      map.set(item.id, item);
    } else if (item.updatedAt.localeCompare(existing.updatedAt) >= 0) {
      map.set(item.id, item);
    }
  }
  return Array.from(map.values());
}

/**
 * Merges two Stillwater datasets without losing history:
 * - Records merged by id using latest updatedAt.
 * - Principle revisions are always unioned by revision id so history is never dropped.
 * - Goal statusHistory is unioned by entry id as well.
 */
export function mergePayloads(
  local: StillwaterData,
  remote: StillwaterData | BackupPayload
): StillwaterData {
  const lifeAreas = mergeByUpdatedAt(local.lifeAreas, remote.lifeAreas).sort(
    (a, b) => a.sortOrder - b.sortOrder
  );

  // Merge principles while unioning all revisions
  const principleMap = new Map<string, Principle>();
  for (const p of local.principles) {
    principleMap.set(p.id, p);
  }
  for (const rp of remote.principles) {
    const lp = principleMap.get(rp.id);
    if (!lp) {
      principleMap.set(rp.id, rp);
      continue;
    }
    const revMap = new Map<string, PrincipleRevision>();
    for (const r of lp.revisions) revMap.set(r.id, r);
    for (const r of rp.revisions) revMap.set(r.id, r);
    const mergedRevisions = Array.from(revMap.values()).sort((a, b) =>
      a.createdAt.localeCompare(b.createdAt)
    );
    const winner = rp.updatedAt.localeCompare(lp.updatedAt) >= 0 ? rp : lp;
    principleMap.set(rp.id, {
      ...winner,
      revisions: mergedRevisions,
    });
  }

  // Merge goals while unioning statusHistory
  const goalMap = new Map<string, Goal>();
  for (const g of local.goals) goalMap.set(g.id, g);
  for (const rg of remote.goals) {
    const lg = goalMap.get(rg.id);
    if (!lg) {
      goalMap.set(rg.id, rg);
      continue;
    }
    const histMap = new Map<string, Goal['statusHistory'][number]>();
    for (const h of lg.statusHistory) histMap.set(h.id, h);
    for (const h of rg.statusHistory) histMap.set(h.id, h);
    const winner = rg.updatedAt.localeCompare(lg.updatedAt) >= 0 ? rg : lg;
    goalMap.set(rg.id, {
      ...winner,
      statusHistory: Array.from(histMap.values()).sort((a, b) =>
        a.createdAt.localeCompare(b.createdAt)
      ),
    });
  }

  const entries = mergeByUpdatedAt(local.entries, remote.entries).sort((a, b) =>
    b.createdAt.localeCompare(a.createdAt)
  );
  const reflections = mergeByUpdatedAt(local.reflections, remote.reflections).sort((a, b) =>
    b.updatedAt.localeCompare(a.updatedAt)
  );

  // Merge settings thoughtfully: keep local theme/onboarding if already done
  const settings: AppSettings = {
    ...DEFAULT_SETTINGS,
    ...remote.settings,
    ...local.settings,
    onboardingCompleted:
      local.settings.onboardingCompleted || remote.settings.onboardingCompleted,
  };

  // Merge finance scalars by latest updatedAt and union arrays by id
  const localFin = sanitizeFinanceData(local.finance);
  const remoteFin = sanitizeFinanceData(remote.finance);
  const scalarWinner =
    (remoteFin.updatedAt || '').localeCompare(localFin.updatedAt || '') > 0 ? remoteFin : localFin;
  const finance: FinanceData = sanitizeFinanceData({
    ...scalarWinner,
    accounts: mergeByUpdatedAt(localFin.accounts, remoteFin.accounts),
    debts: mergeByUpdatedAt(localFin.debts, remoteFin.debts),
    bills: mergeByUpdatedAt(localFin.bills, remoteFin.bills),
    creditCards: mergeByUpdatedAt(localFin.creditCards, remoteFin.creditCards),
    snapshots: mergeByUpdatedAt(localFin.snapshots, remoteFin.snapshots).sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt)
    ),
    decisions: mergeByUpdatedAt(localFin.decisions, remoteFin.decisions).sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt)
    ),
  });

  return {
    lifeAreas,
    principles: Array.from(principleMap.values()).sort((a, b) =>
      b.updatedAt.localeCompare(a.updatedAt)
    ),
    goals: Array.from(goalMap.values()).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
    entries,
    reflections,
    finance,
    settings,
  };
}

export async function importBackupPayload(
  incoming: BackupPayload | StillwaterData,
  mode: 'merge' | 'replace'
): Promise<StillwaterData> {
  if (!incoming || !Array.isArray(incoming.entries) || !Array.isArray(incoming.goals)) {
    throw new Error('This file does not look like a valid Stillwater backup.');
  }

  const sanitizedIncoming: StillwaterData = {
    lifeAreas: Array.isArray(incoming.lifeAreas) ? incoming.lifeAreas : buildStarterLifeAreas(),
    principles: Array.isArray(incoming.principles) ? incoming.principles : [],
    goals: Array.isArray(incoming.goals) ? incoming.goals : [],
    entries: Array.isArray(incoming.entries) ? incoming.entries : [],
    reflections: Array.isArray(incoming.reflections) ? incoming.reflections : [],
    finance: sanitizeFinanceData(
      incoming.finance as (Partial<Omit<FinanceData, 'level'>> & { level?: string }) | undefined
    ),
    settings: { ...DEFAULT_SETTINGS, ...(incoming.settings ?? {}) },
  };

  const finalData =
    mode === 'replace'
      ? sanitizedIncoming
      : mergePayloads(await loadAllData(), sanitizedIncoming);

  const db = await getDb();
  const tx = db.transaction(
    ['lifeAreas', 'principles', 'goals', 'entries', 'reflections', 'meta'],
    'readwrite'
  );

  if (mode === 'replace') {
    await Promise.all([
      tx.objectStore('lifeAreas').clear(),
      tx.objectStore('principles').clear(),
      tx.objectStore('goals').clear(),
      tx.objectStore('entries').clear(),
      tx.objectStore('reflections').clear(),
    ]);
  }

  for (const a of finalData.lifeAreas) await tx.objectStore('lifeAreas').put(a);
  for (const p of finalData.principles) await tx.objectStore('principles').put(p);
  for (const g of finalData.goals) await tx.objectStore('goals').put(g);
  for (const e of finalData.entries) await tx.objectStore('entries').put(e);
  for (const r of finalData.reflections) await tx.objectStore('reflections').put(r);
  await tx.objectStore('meta').put({ key: 'finance', value: finalData.finance });
  await tx.objectStore('meta').put({ key: 'settings', value: finalData.settings });

  await tx.done;
  return finalData;
}
