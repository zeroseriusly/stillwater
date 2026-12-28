export type EntryKind =
  | 'thought'
  | 'decision'
  | 'lesson'
  | 'struggle'
  | 'experience'
  | 'recalibration';

export type PrincipleStatus = 'active' | 'questioning' | 'retired';

export type GoalStatus = 'active' | 'paused' | 'completed' | 'let_go';

export type AIMode =
  | 'adaptive'
  | 'mentor'
  | 'analyst'
  | 'thinking_partner'
  | 'planner';

export type ThemePreference = 'light' | 'dark' | 'system';

export type TabId = 'today' | 'journal' | 'direction' | 'finances' | 'reflect';

export type FinanceLevel = 'stage1' | 'stage2' | 'stage3';

export type CurrencyCode = 'INR' | 'USD' | 'EUR' | 'GBP' | 'AUD' | 'CAD' | 'SGD' | 'AED' | 'JPY';

export interface ProtectionShield {
  healthInsurance: boolean;
  termLifeStatus: 'covered' | 'no_dependents' | 'needed';
  nomineesUpdated: boolean;
  emergencyDocsReady: boolean;
}

export type AssetCategory =
  | 'cash'
  | 'fixed_deposit'
  | 'index_funds'
  | 'stocks'
  | 'real_estate'
  | 'business'
  | 'other';

export interface FinanceAccount {
  id: string;
  name: string;
  category: AssetCategory;
  balance: number;
  isEmergencyFund: boolean;
  updatedAt: string;
}

export type DebtRepaymentType = 'fixed_emi' | 'flexible_principal';

export type DebtScheduleType = 'monthly' | 'every_n_days';

export type InterestRateBasis = 'annual' | 'monthly' | 'daily';

export interface FinanceDebt {
  id: string;
  name: string;
  balance: number;
  monthlyPayment: number;
  interestRate?: number;
  interestRateBasis?: InterestRateBasis;
  repaymentType?: DebtRepaymentType;
  scheduleType?: DebtScheduleType;
  cycleDays?: number;
  nextDueDate?: string;
  paidViaCardId?: string;
  cardChargeDate?: string; // YYYY-MM-DD, optional deduction/first-charge date for card cycle
  updatedAt: string;
}

export type BillFrequency = 'monthly' | 'yearly' | 'prepaid';

export type CreditCardCashFlowMode = 'already_counted' | 'include_in_cashflow';

export interface CreditCardItem {
  id: string;
  name: string;
  statementDay: number; // 1..31
  dueDay: number; // 1..31
  currentBillAmount: number;
  billPaid: boolean;
  cashFlowMode: CreditCardCashFlowMode;
  lastBillRecordedAt?: string;
  lastPaidAt?: string;
  updatedAt: string;
}

export interface RecurringBill {
  id: string;
  name: string;
  amount: number;
  frequency: BillFrequency;
  validityDays?: number;
  nextDueDate?: string;
  paidViaCardId?: string;
  cardChargeDate?: string; // YYYY-MM-DD, optional deduction/charge date for card cycle
  essential: boolean;
  active: boolean;
  updatedAt: string;
}

export interface NetWorthSnapshot {
  id: string;
  assets: number;
  debts: number;
  netWorth: number;
  note: string;
  createdAt: string;
  updatedAt: string;
}

export interface FinanceDecision {
  id: string;
  title: string;
  amount?: number;
  reasoning: string;
  outcome?: string;
  createdAt: string;
  updatedAt: string;
}

export interface FinanceData {
  level: FinanceLevel;
  manualUnlock?: boolean;
  currency: CurrencyCode;
  monthlyIncome: number;
  monthlyNeeds: number;
  monthlyWants: number;
  includeBillsAndDebtsInCashFlow?: boolean;
  emergencyFundCurrent: number;
  emergencyFundTargetMonths: number;
  noDebtsConfirmed?: boolean;
  toxicAprThreshold: number;
  debtPayoffMethod: 'avalanche' | 'snowball';
  protection: ProtectionShield;
  targetAllocation?: Partial<Record<AssetCategory, number>>;
  fiMultiplier: number;
  moneyPulseNote: string;
  accounts: FinanceAccount[];
  debts: FinanceDebt[];
  bills: RecurringBill[];
  creditCards: CreditCardItem[];
  snapshots: NetWorthSnapshot[];
  decisions: FinanceDecision[];
  updatedAt: string;
}

export type ProposalType =
  | 'create_life_area'
  | 'create_journal_entry'
  | 'add_goal_step'
  | 'update_goal_status'
  | 'revise_principle'
  | 'create_principle'
  | 'create_goal'
  | 'update_finance_cashflow'
  | 'update_protection_shield'
  | 'add_finance_account'
  | 'add_finance_debt'
  | 'add_recurring_bill'
  | 'log_finance_decision';

export interface LifeArea {
  id: string;
  name: string;
  description: string;
  color: string;
  archived: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface PrincipleRevision {
  id: string;
  statement: string;
  reason: string;
  status: PrincipleStatus;
  createdAt: string;
}

export interface Principle {
  id: string;
  statement: string;
  context: string;
  lifeAreaId?: string;
  status: PrincipleStatus;
  revisions: PrincipleRevision[];
  createdAt: string;
  updatedAt: string;
}

export interface ActionStep {
  id: string;
  text: string;
  done: boolean;
  createdAt: string;
  doneAt?: string;
  subtasks?: ActionStep[];
}

export interface GoalStatusHistory {
  id: string;
  from?: GoalStatus;
  to: GoalStatus;
  note: string;
  createdAt: string;
}

export interface Goal {
  id: string;
  title: string;
  why: string;
  lifeAreaId?: string;
  linkedPrincipleIds: string[];
  status: GoalStatus;
  focused: boolean;
  steps: ActionStep[];
  statusHistory: GoalStatusHistory[];
  createdAt: string;
  updatedAt: string;
  lastReviewedAt: string;
}

export interface JournalEntry {
  id: string;
  text: string;
  kind?: EntryKind;
  lifeAreaId?: string;
  goalId?: string;
  tags: string[];
  isMilestone: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AIProposal {
  id: string;
  type: ProposalType;
  summary: string;
  status: 'pending' | 'approved' | 'dismissed';
  payload: Record<string, unknown>;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  mode?: AIMode;
  proposals?: AIProposal[];
  createdAt: string;
}

export interface ReflectionSession {
  id: string;
  title: string;
  kind: 'general' | 'resume' | 'periodic' | 'principle' | 'decision' | 'timeline' | 'finance';
  mode: AIMode;
  messages: ChatMessage[];
  createdAt: string;
  updatedAt: string;
}

export interface NotificationSettings {
  enabled: boolean;
  paymentReminders: boolean;
  dailyTaskNudge: boolean;
  reminderTime: string; // HH:MM (24h), default "09:00"
}

export interface AppSettings {
  userName?: string;
  theme: ThemePreference;
  absenceThresholdDays: number;
  staleGoalDays: number;
  geminiModel: string;
  onboardingCompleted: boolean;
  hasSampleData: boolean;
  lastVisitedAt?: string;
  lastSyncedAt?: string;
  lastBackupAt?: string;
  syncStatusMessage?: string;
  notifications?: NotificationSettings;
}

export interface LocalSecrets {
  geminiApiKey: string;
  googleDriveClientId: string;
}

export interface StillwaterData {
  lifeAreas: LifeArea[];
  principles: Principle[];
  goals: Goal[];
  entries: JournalEntry[];
  reflections: ReflectionSession[];
  finance: FinanceData;
  settings: AppSettings;
}

export interface BackupPayload extends Omit<StillwaterData, 'finance'> {
  finance?: FinanceData;
  schemaVersion: number;
  appName: string;
  exportedAt: string;
}

export interface SyncMeta {
  deviceId: string;
}

export const DEFAULT_NOTIFICATION_SETTINGS: NotificationSettings = {
  enabled: false,
  paymentReminders: true,
  dailyTaskNudge: true,
  reminderTime: '09:00',
};

export const DEFAULT_SETTINGS: AppSettings = {
  theme: 'light',
  absenceThresholdDays: 3,
  staleGoalDays: 14,
  geminiModel: 'gemini-2.5-flash',
  onboardingCompleted: false,
  hasSampleData: false,
  notifications: { ...DEFAULT_NOTIFICATION_SETTINGS },
};

export const DEFAULT_PROTECTION_SHIELD: ProtectionShield = {
  healthInsurance: false,
  termLifeStatus: 'needed',
  nomineesUpdated: false,
  emergencyDocsReady: false,
};

export const DEFAULT_FINANCE_DATA: FinanceData = {
  level: 'stage1',
  manualUnlock: false,
  currency: 'INR',
  monthlyIncome: 0,
  monthlyNeeds: 0,
  monthlyWants: 0,
  includeBillsAndDebtsInCashFlow: true,
  emergencyFundCurrent: 0,
  emergencyFundTargetMonths: 6,
  noDebtsConfirmed: false,
  toxicAprThreshold: 17,
  debtPayoffMethod: 'avalanche',
  protection: { ...DEFAULT_PROTECTION_SHIELD },
  targetAllocation: {},
  fiMultiplier: 25,
  moneyPulseNote: '',
  accounts: [],
  debts: [],
  bills: [],
  creditCards: [],
  snapshots: [],
  decisions: [],
  updatedAt: '',
};

export const FOUNDING_STATEMENT =
  "Never lose sight of the life you're trying to build. Remember what you've learned. Question what you believe. Recognize when you're drifting. Learn from your mistakes. And whenever you lose your way, find your way back.";
