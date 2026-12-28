import { useMemo, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Circle,
  ClipboardPaste,
  Copy,
  Edit3,
  Lock,
  Plus,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useApp } from '../state/AppContext';
import { buildCopyablePrompt } from '../services/contextBuilder';
import {
  advanceDueDate,
  ASSET_CATEGORY_META,
  computeAssetAllocation,
  computeBillMonthlyAmount,
  computeCashFlow,
  computeCoreVsSatellite,
  computeDebtCycleInfo,
  computeEmergencyFund,
  computeFinanceStage,
  computeFreedomRunway,
  computeMonthlyBills,
  computeNetWorth,
  daysUntilDate,
  orderDebtsForPayoff,
  STAGE_META,
  type FinancePillar,
} from '../services/financeStats';
import type {
  AIMode,
  AssetCategory,
  BillFrequency,
  CurrencyCode,
  DebtRepaymentType,
  DebtScheduleType,
  FinanceDebt,
  FinanceLevel,
  InterestRateBasis,
  RecurringBill,
} from '../types/models';
import { CURRENCY_OPTIONS, formatMoney, getCurrencySymbol } from '../utils/currency';
import { createId, formatShortDate, nowIso, safeCopyText } from '../utils/idAndDate';

const ASSET_CATEGORIES: AssetCategory[] = [
  'cash',
  'fixed_deposit',
  'index_funds',
  'stocks',
  'real_estate',
  'business',
  'other',
];

function parseAmount(raw: string): number {
  const num = Number(raw.replace(/,/g, '').trim());
  return Number.isFinite(num) && num >= 0 ? num : 0;
}

function PillarBadge({ pillar }: { pillar: FinancePillar }) {
  const style =
    pillar === 'Safe'
      ? { className: 'pill active' }
      : pillar === 'Successful'
        ? { className: 'pill pill-warm' }
        : { className: 'pill' };
  return (
    <span className={style.className} style={{ fontSize: '0.7rem', padding: '2px 8px' }}>
      {pillar}
    </span>
  );
}

export function FinancesPage() {
  const { data, updateFinance, addGoal, openReflectWithPrompt, setActiveTab, showToast } = useApp();
  const fin = data.finance;
  const currency = fin.currency;
  const sym = getCurrencySymbol(currency);
  const fmt = (n: number) => formatMoney(n, currency);

  const financeAreaId = useMemo(
    () =>
      data.lifeAreas.find((a) => a.id === 'area_finances' || a.name.toLowerCase() === 'finances')
        ?.id,
    [data.lifeAreas]
  );

  const financialGoals = useMemo(
    () =>
      data.goals.filter(
        (g) =>
          g.status === 'active' &&
          (g.lifeAreaId === financeAreaId || g.lifeAreaId === 'area_finances')
      ),
    [data.goals, financeAreaId]
  );

  const financialPrinciples = useMemo(
    () =>
      data.principles.filter(
        (p) =>
          p.status !== 'retired' &&
          (p.lifeAreaId === financeAreaId || p.lifeAreaId === 'area_finances')
      ),
    [data.principles, financeAreaId]
  );

  // Derived calm stats & 3-Stage × 3-Pillar readiness engine
  const cf = useMemo(() => computeCashFlow(fin), [fin]);
  const ef = useMemo(() => computeEmergencyFund(fin), [fin]);
  const nw = useMemo(() => computeNetWorth(fin), [fin]);
  const bills = useMemo(() => computeMonthlyBills(fin), [fin]);
  const allocation = useMemo(() => computeAssetAllocation(fin.accounts), [fin.accounts]);
  const coreSat = useMemo(() => computeCoreVsSatellite(fin.accounts), [fin.accounts]);
  const runway = useMemo(() => computeFreedomRunway(fin), [fin]);
  const orderedDebts = useMemo(
    () => orderDebtsForPayoff(fin.debts, fin.debtPayoffMethod),
    [fin.debts, fin.debtPayoffMethod]
  );
  const stage = useMemo(
    () => computeFinanceStage(fin, financialGoals.length),
    [fin, financialGoals.length]
  );

  const stage2Unlocked = stage.qualifiedStage2 || Boolean(fin.manualUnlock);
  const stage3Unlocked = stage.qualifiedStage3 || Boolean(fin.manualUnlock);
  const viewingLockedStage2 = fin.level === 'stage2' && !stage2Unlocked;
  const viewingLockedStage3 = fin.level === 'stage3' && !stage3Unlocked;
  const viewingLockedStage = viewingLockedStage2 || viewingLockedStage3;

  const showStage2 =
    !viewingLockedStage && stage2Unlocked && (fin.level === 'stage2' || fin.level === 'stage3');
  const showStage3 = !viewingLockedStage && stage3Unlocked && fin.level === 'stage3';

  // Local form states
  const [showAiPartner, setShowAiPartner] = useState(false);
  const [aiQuestion, setAiQuestion] = useState('');
  const [snapNote, setSnapNote] = useState('');

  const [showDebtForm, setShowDebtForm] = useState(false);
  const [showDebtMore, setShowDebtMore] = useState(false);
  const [debtName, setDebtName] = useState('');
  const [debtBalance, setDebtBalance] = useState('');
  const [debtPayment, setDebtPayment] = useState('');
  const [debtRate, setDebtRate] = useState('');
  const [debtRateBasis, setDebtRateBasis] = useState<InterestRateBasis>('annual');
  const [debtRepaymentType, setDebtRepaymentType] = useState<DebtRepaymentType>('fixed_emi');
  const [debtScheduleType, setDebtScheduleType] = useState<DebtScheduleType>('monthly');
  const [debtCycleDays, setDebtCycleDays] = useState('30');
  const [debtDueDate, setDebtDueDate] = useState('');

  const [payingPrincipalId, setPayingPrincipalId] = useState<string | null>(null);
  const [principalPaidAmount, setPrincipalPaidAmount] = useState('');

  const [showBillForm, setShowBillForm] = useState(false);
  const [billName, setBillName] = useState('');
  const [billAmount, setBillAmount] = useState('');
  const [billFreq, setBillFreq] = useState<BillFrequency>('monthly');
  const [billValidityDays, setBillValidityDays] = useState('28');
  const [billDueDate, setBillDueDate] = useState('');
  const [billEssential, setBillEssential] = useState(false);

  const [showGoalForm, setShowGoalForm] = useState(false);
  const [goalTitle, setGoalTitle] = useState('');
  const [goalWhy, setGoalWhy] = useState('');

  const [showAccForm, setShowAccForm] = useState(false);
  const [accName, setAccName] = useState('');
  const [accCategory, setAccCategory] = useState<AssetCategory>('cash');
  const [accBalance, setAccBalance] = useState('');
  const [accIsEf, setAccIsEf] = useState(false);

  const [showDecForm, setShowDecForm] = useState(false);
  const [decTitle, setDecTitle] = useState('');
  const [decAmount, setDecAmount] = useState('');
  const [decReason, setDecReason] = useState('');
  const [editingOutcomeId, setEditingOutcomeId] = useState<string | null>(null);
  const [outcomeDraft, setOutcomeDraft] = useState('');

  // Inline Edit states for every list
  const [editingDebtId, setEditingDebtId] = useState<string | null>(null);
  const [edShowDebtMore, setEdShowDebtMore] = useState(false);
  const [edDebtName, setEdDebtName] = useState('');
  const [edDebtBal, setEdDebtBal] = useState('');
  const [edDebtPay, setEdDebtPay] = useState('');
  const [edDebtRate, setEdDebtRate] = useState('');
  const [edDebtRateBasis, setEdDebtRateBasis] = useState<InterestRateBasis>('annual');
  const [edDebtRepaymentType, setEdDebtRepaymentType] = useState<DebtRepaymentType>('fixed_emi');
  const [edDebtScheduleType, setEdDebtScheduleType] = useState<DebtScheduleType>('monthly');
  const [edDebtCycleDays, setEdDebtCycleDays] = useState('30');
  const [edDebtDueDate, setEdDebtDueDate] = useState('');

  const [editingBillId, setEditingBillId] = useState<string | null>(null);
  const [edBillName, setEdBillName] = useState('');
  const [edBillAmt, setEdBillAmt] = useState('');
  const [edBillFreq, setEdBillFreq] = useState<BillFrequency>('monthly');
  const [edBillValidityDays, setEdBillValidityDays] = useState('28');
  const [edBillDueDate, setEdBillDueDate] = useState('');
  const [edBillEss, setEdBillEss] = useState(false);

  const [editingAccId, setEditingAccId] = useState<string | null>(null);
  const [edAccName, setEdAccName] = useState('');
  const [edAccCat, setEdAccCat] = useState<AssetCategory>('cash');
  const [edAccBal, setEdAccBal] = useState('');
  const [edAccEf, setEdAccEf] = useState(false);

  const [editingSnapId, setEditingSnapId] = useState<string | null>(null);
  const [edSnapAssets, setEdSnapAssets] = useState('');
  const [edSnapDebts, setEdSnapDebts] = useState('');
  const [edSnapNote, setEdSnapNote] = useState('');

  const [editingDecId, setEditingDecId] = useState<string | null>(null);
  const [edDecTitle, setEdDecTitle] = useState('');
  const [edDecAmount, setEdDecAmount] = useState('');
  const [edDecReason, setEdDecReason] = useState('');
  const [edDecOutcome, setEdDecOutcome] = useState('');

  const askMoneyAI = (prompt: string, mode: AIMode = 'analyst', title = 'Financial check-in') => {
    const trimmed = prompt.trim();
    if (!trimmed) return;
    openReflectWithPrompt({
      kind: 'finance',
      title,
      mode,
      starterPrompt: trimmed,
      autoSend: true,
    });
    setAiQuestion('');
  };

  const handleCopyFinanceContext = async () => {
    const prompt = buildCopyablePrompt(
      data,
      'analyst',
      aiQuestion.trim() ||
        'Review my 3 financial pillars (Abled, Safe, Successful) at my current stage in Stillwater and suggest any helpful finance updates in the stillwater-proposals format.'
    );
    const ok = await safeCopyText(prompt);
    showToast(
      ok
        ? 'Finance context copied — paste into ChatGPT or Gemini anytime.'
        : 'Could not copy automatically.'
    );
  };

  const handleSaveSnapshot = async () => {
    const ts = nowIso();
    await updateFinance((prev) => ({
      ...prev,
      snapshots: [
        {
          id: createId('snap'),
          assets: nw.totalAssets,
          debts: nw.totalDebts,
          netWorth: nw.netWorth,
          note: snapNote.trim() || 'Monthly financial check-in.',
          createdAt: ts,
          updatedAt: ts,
        },
        ...prev.snapshots,
      ],
    }));
    setSnapNote('');
    showToast('Net worth snapshot saved to your timeline.');
  };

  const handleAddDebt = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!debtName.trim()) return;
    const ts = nowIso();
    const parsedRate = debtRate.trim() ? Math.max(0, Number(debtRate)) : undefined;
    const cleanCycleDays =
      debtScheduleType === 'every_n_days'
        ? Math.max(1, Math.round(Number(debtCycleDays) || 30))
        : undefined;
    const cleanDueDate = /^\d{4}-\d{2}-\d{2}$/.test(debtDueDate.trim())
      ? debtDueDate.trim()
      : undefined;

    await updateFinance((prev) => ({
      ...prev,
      noDebtsConfirmed: false,
      debts: [
        ...prev.debts,
        {
          id: createId('debt'),
          name: debtName.trim(),
          balance: parseAmount(debtBalance),
          monthlyPayment:
            debtRepaymentType === 'flexible_principal' && parsedRate && parsedRate > 0
              ? 0
              : parseAmount(debtPayment),
          interestRate: parsedRate !== undefined && Number.isFinite(parsedRate) ? parsedRate : undefined,
          interestRateBasis: debtRateBasis,
          repaymentType: debtRepaymentType,
          scheduleType: debtScheduleType,
          cycleDays: cleanCycleDays,
          nextDueDate: cleanDueDate,
          updatedAt: ts,
        },
      ],
    }));
    setDebtName('');
    setDebtBalance('');
    setDebtPayment('');
    setDebtRate('');
    setDebtRateBasis('annual');
    setDebtRepaymentType('fixed_emi');
    setDebtScheduleType('monthly');
    setDebtCycleDays('30');
    setDebtDueDate('');
    setShowDebtMore(false);
    setShowDebtForm(false);
    showToast('Debt added.');
  };

  const handleMarkDebtPaid = async (debt: FinanceDebt) => {
    const info = computeDebtCycleInfo(debt);
    const nextDueDate = advanceDueDate(debt.nextDueDate, info.scheduleType, info.cycleDays);
    const ts = nowIso();
    await updateFinance((prev) => ({
      ...prev,
      debts: prev.debts.map((item) =>
        item.id === debt.id ? { ...item, nextDueDate, updatedAt: ts } : item
      ),
    }));
    showToast(
      info.repaymentType === 'flexible_principal'
        ? `Interest marked paid — next due ${nextDueDate}.`
        : `Payment marked — next due ${nextDueDate}.`
    );
  };

  const handlePayPrincipal = async (debt: FinanceDebt) => {
    const amountPaid = parseAmount(principalPaidAmount);
    if (amountPaid <= 0) {
      showToast('Enter a principal amount greater than 0.');
      return;
    }
    const oldInfo = computeDebtCycleInfo(debt);
    const newBalance = Math.max(0, Number(debt.balance) - amountPaid);
    const updatedDebt: FinanceDebt = {
      ...debt,
      balance: newBalance,
      updatedAt: nowIso(),
    };
    const newInfo = computeDebtCycleInfo(updatedDebt);
    await updateFinance((prev) => ({
      ...prev,
      debts: prev.debts.map((item) => (item.id === debt.id ? updatedDebt : item)),
    }));
    setPayingPrincipalId(null);
    setPrincipalPaidAmount('');
    if (oldInfo.repaymentType === 'flexible_principal' && newInfo.cyclePayment < oldInfo.cyclePayment) {
      showToast(
        `Principal reduced to ${fmt(newBalance)}. Next interest ${newInfo.cycleLabel} drops to ${fmt(Math.round(newInfo.cyclePayment))}.`
      );
    } else {
      showToast(`Principal reduced to ${fmt(newBalance)}.`);
    }
  };

  const handleAddBill = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!billName.trim()) return;
    const ts = nowIso();
    const validityDays =
      billFreq === 'prepaid'
        ? Math.max(1, Math.round(Number(billValidityDays) || 28))
        : undefined;
    const nextDueDate =
      billFreq === 'prepaid' && /^\d{4}-\d{2}-\d{2}$/.test(billDueDate.trim())
        ? billDueDate.trim()
        : undefined;

    await updateFinance((prev) => ({
      ...prev,
      bills: [
        ...prev.bills,
        {
          id: createId('bill'),
          name: billName.trim(),
          amount: parseAmount(billAmount),
          frequency: billFreq,
          validityDays,
          nextDueDate,
          essential: billEssential,
          active: true,
          updatedAt: ts,
        },
      ],
    }));
    setBillName('');
    setBillAmount('');
    setBillFreq('monthly');
    setBillValidityDays('28');
    setBillDueDate('');
    setBillEssential(false);
    setShowBillForm(false);
    showToast(billFreq === 'prepaid' ? 'Prepaid recharge added.' : 'Recurring bill added.');
  };

  const handleMarkRecharged = async (bill: RecurringBill) => {
    const days = Math.max(1, Math.round(Number(bill.validityDays) || 28));
    const nextDueDate = advanceDueDate(bill.nextDueDate, 'every_n_days', days);
    const ts = nowIso();
    await updateFinance((prev) => ({
      ...prev,
      bills: prev.bills.map((item) =>
        item.id === bill.id ? { ...item, nextDueDate, updatedAt: ts } : item
      ),
    }));
    showToast(`Marked recharged — next due ${nextDueDate}.`);
  };

  const handleAddFinancialGoal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!goalTitle.trim()) return;
    await addGoal({
      title: goalTitle,
      why: goalWhy,
      lifeAreaId: financeAreaId ?? 'area_finances',
      focused: false,
    });
    setGoalTitle('');
    setGoalWhy('');
    setShowGoalForm(false);
  };

  const handleAddAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accName.trim()) return;
    const ts = nowIso();
    await updateFinance((prev) => ({
      ...prev,
      accounts: [
        ...prev.accounts,
        {
          id: createId('acc'),
          name: accName.trim(),
          category: accCategory,
          balance: parseAmount(accBalance),
          isEmergencyFund: accIsEf,
          updatedAt: ts,
        },
      ],
    }));
    setAccName('');
    setAccBalance('');
    setAccCategory('cash');
    setAccIsEf(false);
    setShowAccForm(false);
    showToast('Account added.');
  };

  const handleAddDecision = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!decTitle.trim()) return;
    const ts = nowIso();
    await updateFinance((prev) => ({
      ...prev,
      decisions: [
        {
          id: createId('fdec'),
          title: decTitle.trim(),
          amount: decAmount.trim() ? parseAmount(decAmount) : undefined,
          reasoning: decReason.trim(),
          createdAt: ts,
          updatedAt: ts,
        },
        ...prev.decisions,
      ],
    }));
    setDecTitle('');
    setDecAmount('');
    setDecReason('');
    setShowDecForm(false);
    showToast('Financial decision saved to your timeline.');
  };

  const handleSaveOutcome = async (id: string) => {
    const ts = nowIso();
    await updateFinance((prev) => ({
      ...prev,
      decisions: prev.decisions.map((d) =>
        d.id === id ? { ...d, outcome: outcomeDraft.trim(), updatedAt: ts } : d
      ),
    }));
    setEditingOutcomeId(null);
    setOutcomeDraft('');
    showToast('Outcome note saved.');
  };

  const handleUpdateDebt = async (id: string) => {
    if (!edDebtName.trim()) return;
    const ts = nowIso();
    const parsedRate = edDebtRate.trim() ? Math.max(0, Number(edDebtRate)) : undefined;
    const cleanCycleDays =
      edDebtScheduleType === 'every_n_days'
        ? Math.max(1, Math.round(Number(edDebtCycleDays) || 30))
        : undefined;
    const cleanDueDate = /^\d{4}-\d{2}-\d{2}$/.test(edDebtDueDate.trim())
      ? edDebtDueDate.trim()
      : undefined;

    await updateFinance((prev) => ({
      ...prev,
      debts: prev.debts.map((d) =>
        d.id === id
          ? {
              ...d,
              name: edDebtName.trim(),
              balance: parseAmount(edDebtBal),
              monthlyPayment:
                edDebtRepaymentType === 'flexible_principal' && parsedRate && parsedRate > 0
                  ? 0
                  : parseAmount(edDebtPay),
              interestRate:
                parsedRate !== undefined && Number.isFinite(parsedRate) ? parsedRate : undefined,
              interestRateBasis: edDebtRateBasis,
              repaymentType: edDebtRepaymentType,
              scheduleType: edDebtScheduleType,
              cycleDays: cleanCycleDays,
              nextDueDate: cleanDueDate,
              updatedAt: ts,
            }
          : d
      ),
    }));
    setEditingDebtId(null);
    showToast('Debt updated.');
  };

  const handleUpdateBill = async (id: string) => {
    if (!edBillName.trim()) return;
    const ts = nowIso();
    const validityDays =
      edBillFreq === 'prepaid'
        ? Math.max(1, Math.round(Number(edBillValidityDays) || 28))
        : undefined;
    const nextDueDate =
      edBillFreq === 'prepaid' && /^\d{4}-\d{2}-\d{2}$/.test(edBillDueDate.trim())
        ? edBillDueDate.trim()
        : undefined;

    await updateFinance((prev) => ({
      ...prev,
      bills: prev.bills.map((b) =>
        b.id === id
          ? {
              ...b,
              name: edBillName.trim(),
              amount: parseAmount(edBillAmt),
              frequency: edBillFreq,
              validityDays,
              nextDueDate,
              essential: edBillEss,
              updatedAt: ts,
            }
          : b
      ),
    }));
    setEditingBillId(null);
    showToast('Bill updated.');
  };

  const handleUpdateAccount = async (id: string) => {
    if (!edAccName.trim()) return;
    const ts = nowIso();
    await updateFinance((prev) => ({
      ...prev,
      accounts: prev.accounts.map((a) =>
        a.id === id
          ? {
              ...a,
              name: edAccName.trim(),
              category: edAccCat,
              balance: parseAmount(edAccBal),
              isEmergencyFund: edAccEf,
              updatedAt: ts,
            }
          : a
      ),
    }));
    setEditingAccId(null);
    showToast('Account updated.');
  };

  const handleUpdateSnapshot = async (id: string) => {
    const assets = parseAmount(edSnapAssets);
    const debts = parseAmount(edSnapDebts);
    const ts = nowIso();
    await updateFinance((prev) => ({
      ...prev,
      snapshots: prev.snapshots.map((s) =>
        s.id === id
          ? {
              ...s,
              assets,
              debts,
              netWorth: assets - debts,
              note: edSnapNote.trim(),
              updatedAt: ts,
            }
          : s
      ),
    }));
    setEditingSnapId(null);
    showToast('Snapshot updated.');
  };

  const handleUpdateDecision = async (id: string) => {
    if (!edDecTitle.trim()) return;
    const ts = nowIso();
    await updateFinance((prev) => ({
      ...prev,
      decisions: prev.decisions.map((d) =>
        d.id === id
          ? {
              ...d,
              title: edDecTitle.trim(),
              amount: edDecAmount.trim() ? parseAmount(edDecAmount) : undefined,
              reasoning: edDecReason.trim(),
              outcome: edDecOutcome.trim() || undefined,
              updatedAt: ts,
            }
          : d
      ),
    }));
    setEditingDecId(null);
    showToast('Decision updated.');
  };

  const targetAllocSum = Object.values(fin.targetAllocation ?? {}).reduce(
    (s, v) => s + (Number(v) || 0),
    0
  );

  return (
    <div className="page-stack">
      <header className="page-header">
        <div>
          <h1>Finances</h1>
          <p className="page-subtitle">
            Every stage builds all three pillars together: <strong>Abled</strong>,{' '}
            <strong>Safe</strong>, and <strong>Successful</strong>.
          </p>
        </div>

        <div className="row-wrap">
          <select
            aria-label="Currency"
            className="select"
            style={{ width: 'auto', padding: '7px 10px', fontSize: '0.84rem' }}
            value={currency}
            onChange={(e) =>
              updateFinance((prev) => ({
                ...prev,
                currency: e.target.value as CurrencyCode,
              }))
            }
          >
            {CURRENCY_OPTIONS.map((c) => (
              <option key={c.code} value={c.code}>
                {c.code} ({c.symbol})
              </option>
            ))}
          </select>
          <button
            type="button"
            className={`btn ${showAiPartner ? 'btn-primary' : 'btn-secondary'} btn-sm`}
            onClick={() => setShowAiPartner(!showAiPartner)}
            aria-expanded={showAiPartner}
          >
            <Sparkles size={14} /> AI Money Partner
          </button>
        </div>
      </header>

      {/* Your Financial Readiness Card (3 Stages × 3 Pillars) */}
      <section className="card stack-md" aria-label="Financial Readiness Stages">
        <div className="row-between" style={{ flexWrap: 'wrap', gap: 8 }}>
          <div className="stack-sm" style={{ gap: 2 }}>
            <span className="section-label">Your Financial Readiness</span>
            <h2 style={{ fontSize: '1.2rem' }}>{STAGE_META[stage.earnedStage].title}</h2>
            <p className="text-xs text-muted">{STAGE_META[stage.earnedStage].promise}</p>
          </div>

          {fin.manualUnlock && !stage.qualifiedStage3 ? (
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => {
                updateFinance((prev) => ({
                  ...prev,
                  manualUnlock: false,
                  level: stage.earnedStage,
                }));
                showToast('Returned to guided readiness stages.');
              }}
            >
              Return to guided stages
            </button>
          ) : (
            stage.earnedStage !== fin.level &&
            ((fin.level === 'stage1' && stage.qualifiedStage2) ||
              (fin.level === 'stage2' && stage.qualifiedStage3)) && (
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => updateFinance((prev) => ({ ...prev, level: stage.earnedStage }))}
              >
                Move up to {STAGE_META[stage.earnedStage].short}
                <ArrowRight size={14} />
              </button>
            )
          )}
        </div>

        {/* 3 Stage Tabs */}
        <div className="segmented" style={{ alignSelf: 'flex-start', flexWrap: 'wrap' }} role="tablist">
          {(['stage1', 'stage2', 'stage3'] as FinanceLevel[]).map((lvl) => {
            const isEarned =
              lvl === 'stage1'
                ? stage.qualifiedStage2
                : stage.qualifiedStage3;
            const isUnlocked =
              lvl === 'stage1' ? true : lvl === 'stage2' ? stage2Unlocked : stage3Unlocked;
            const label =
              lvl === 'stage1'
                ? 'Stage 1 · Foundation'
                : lvl === 'stage2'
                  ? 'Stage 2 · Stability'
                  : 'Stage 3 · Mastery';
            return (
              <button
                key={lvl}
                type="button"
                role="tab"
                aria-selected={fin.level === lvl}
                className={`segmented-btn ${fin.level === lvl ? 'active' : ''}`}
                style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}
                onClick={() => updateFinance((prev) => ({ ...prev, level: lvl }))}
              >
                {isEarned ? (
                  <CheckCircle2 size={13} color="var(--accent)" />
                ) : !isUnlocked ? (
                  <Lock size={12} />
                ) : null}
                <span>{label}</span>
              </button>
            );
          })}
        </div>

        {/* Live Pillar-Badged Qualification Checklist */}
        {!viewingLockedStage && (
          <div className="stack-sm" style={{ gap: 7 }}>
            <span className="text-xs text-muted">
              {!stage.qualifiedStage2
                ? 'Complete these 4 checks across Abled, Safe & Successful to unlock Stage 2 (Stability):'
                : !stage.qualifiedStage3
                  ? 'Complete these 4 checks across Abled, Safe & Successful to unlock Stage 3 (Mastery):'
                  : 'All 3 financial stages earned — keep compounding calmly.'}
            </span>
            {(stage.qualifiedStage2 ? stage.stage2Checks : stage.stage1Checks).map((chk) => (
              <div
                key={chk.id}
                className="row-between text-sm"
                style={{ gap: 8, flexWrap: 'wrap' }}
              >
                <div className="row" style={{ gap: 7, flexWrap: 'wrap' }}>
                  {chk.met ? (
                    <CheckCircle2 size={15} color="var(--accent)" />
                  ) : (
                    <Circle size={15} color="var(--text-muted)" />
                  )}
                  <PillarBadge pillar={chk.pillar} />
                  <span
                    style={{
                      color: chk.met ? 'var(--text-muted)' : 'var(--text-secondary)',
                      textDecoration: chk.met ? 'line-through' : 'none',
                    }}
                  >
                    {chk.label}
                  </span>
                </div>
                <span className="text-xs text-muted">{chk.detail}</span>
              </div>
            ))}
          </div>
        )}

        {fin.manualUnlock && !stage.qualifiedStage3 && (
          <p className="text-xs text-muted">
            Override active: you unlocked all stages early. Your earned stage is currently{' '}
            <strong>{STAGE_META[stage.earnedStage].title}</strong>.
          </p>
        )}
      </section>

      {/* Calm Locked Stage Gate */}
      {viewingLockedStage && (
        <section className="card-warm stack-md" aria-label="Stage locked">
          <div className="row" style={{ gap: 8 }}>
            <Lock size={17} color="var(--accent-warm)" />
            <h3>
              {viewingLockedStage2
                ? 'Qualify for Stage 2 · Stability first'
                : 'Qualify for Stage 3 · Mastery first'}
            </h3>
          </div>
          <p className="text-sm text-secondary" style={{ lineHeight: 1.58 }}>
            {viewingLockedStage2
              ? 'Each stage takes Abled, Safe, and Successful further. Finish your Stage 1 foundation first—positive cash flow, visible debts, a 1-month starter buffer, and early momentum.'
              : 'Stage 3 (target rebalancing, Freedom Runway, and big decisions) feels much steadier once Stage 2 is solid—full emergency fortress, zero toxic debt, Protection Shield, and your first growth account.'}
          </p>

          <div className="stack-sm" style={{ gap: 8 }}>
            <span className="section-label">
              {viewingLockedStage2 ? 'Required for Stage 2' : 'Required for Stage 3'}
            </span>
            {(!stage.qualifiedStage2 ? stage.stage1Checks : stage.stage2Checks).map((chk) => (
              <div
                key={chk.id}
                className="row-between text-sm"
                style={{
                  gap: 8,
                  flexWrap: 'wrap',
                  padding: '8px 12px',
                  borderRadius: 'var(--radius-sm)',
                  backgroundColor: 'var(--surface)',
                  border: '1px solid var(--border)',
                }}
              >
                <div className="row" style={{ gap: 7, flexWrap: 'wrap' }}>
                  {chk.met ? (
                    <CheckCircle2 size={16} color="var(--accent)" />
                  ) : (
                    <Circle size={16} color="var(--accent-warm)" />
                  )}
                  <PillarBadge pillar={chk.pillar} />
                  <span>{chk.label}</span>
                </div>
                <span className="text-xs text-muted">{chk.detail}</span>
              </div>
            ))}
          </div>

          <div className="row-wrap" style={{ marginTop: 4 }}>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() =>
                updateFinance((prev) => ({
                  ...prev,
                  level: stage.qualifiedStage2 ? 'stage2' : 'stage1',
                }))
              }
            >
              Back to {stage.qualifiedStage2 ? 'Stage 2' : 'Stage 1'}
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => {
                updateFinance((prev) => ({ ...prev, manualUnlock: true }));
                showToast('All stages unlocked. You can return to guided stages anytime.');
              }}
            >
              I already track this — unlock all stages
            </button>
          </div>
        </section>
      )}

      {/* AI Money Partner (collapsed behind the single header button) */}
      {showAiPartner && (
      <section className="card-sage stack-md" aria-label="AI Money Partner">
        <div className="row-between" style={{ flexWrap: 'wrap', gap: 6 }}>
          <span className="section-label" style={{ color: 'var(--accent)' }}>
            <Sparkles size={13} /> AI Money Partner
          </span>
          <span className="text-xs text-muted">Works with Gemini key or Copy / Paste</span>
        </div>

        <form
          className="row"
          style={{ flexWrap: 'wrap' }}
          onSubmit={(e) => {
            e.preventDefault();
            askMoneyAI(aiQuestion, 'analyst', 'Finance AI chat');
          }}
        >
          <input
            className="input"
            style={{ flex: 1, minWidth: 220 }}
            placeholder="Describe income, bills, debts, insurance, or ask about a purchase..."
            value={aiQuestion}
            onChange={(e) => setAiQuestion(e.target.value)}
          />
          <button type="submit" className="btn btn-primary btn-sm" disabled={!aiQuestion.trim()}>
            <Send size={14} /> Ask AI
          </button>
        </form>

        <div className="pill-row">
          <button
            type="button"
            className="pill"
            onClick={() =>
              askMoneyAI(
                'Check all 3 of my financial pillars (Abled, Safe, Successful) at my current Stillwater stage. Show what is holding me back from the next stage and recommend one calm next step.',
                'analyst',
                'Check my 3 pillars'
              )
            }
          >
            Check my 3 pillars
          </button>
          <button
            type="button"
            className="pill"
            onClick={() =>
              setAiQuestion(
                'Can I comfortably afford [item & price] without weakening my safety cushion or peace of mind?'
              )
            }
          >
            Can I afford a purchase?
          </button>
          <button
            type="button"
            className="pill"
            onClick={() =>
              askMoneyAI(
                `Audit my recurring bills and debts (my toxic debt cutoff is >${stage.toxicThreshold}% APR). Suggest where to simplify or pay off first.`,
                'analyst',
                'Audit bills & debt'
              )
            }
          >
            Audit bills & debt
          </button>
          <button
            type="button"
            className="pill"
            onClick={() =>
              askMoneyAI(
                'Help me auto-fill my Stillwater Finances by asking me short, plain-English questions about my cash flow, debts, bills, Protection Shield, and accounts — then return Stillwater update cards I can approve with one tap.',
                'planner',
                'Auto-fill Finances with AI'
              )
            }
          >
            Auto-fill by describing
          </button>
        </div>

        <div className="row-wrap">
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={handleCopyFinanceContext}
          >
            <Copy size={13} /> Copy Finance Context
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() =>
              openReflectWithPrompt({
                kind: 'finance',
                title: 'Imported finance updates',
                mode: 'analyst',
                starterPrompt: '',
                openPasteModal: true,
              })
            }
          >
            <ClipboardPaste size={13} /> Paste AI Updates
          </button>
        </div>
      </section>
      )}

      {/* STAGE 1: FOUNDATION */}
      <section className="card stack-md">
        <div className="row-between" style={{ flexWrap: 'wrap' }}>
          <span className="section-label">Monthly Cash Flow & Pulse</span>
          <PillarBadge pillar="Abled" />
        </div>

        <div className="stat-grid">
          <div className="field">
            <label className="field-label" htmlFor="fin-income">
              Monthly Income ({sym})
            </label>
            <input
              id="fin-income"
              type="number"
              min={0}
              className="input"
              value={fin.monthlyIncome || ''}
              placeholder="0"
              onChange={(e) =>
                updateFinance((prev) => ({ ...prev, monthlyIncome: parseAmount(e.target.value) }))
              }
            />
          </div>
          <div className="field">
            <label className="field-label" htmlFor="fin-needs">
              {cf.includeTracked ? `Other Needs / Essentials (${sym})` : `Needs / Essentials (${sym})`}
            </label>
            <input
              id="fin-needs"
              type="number"
              min={0}
              className="input"
              value={fin.monthlyNeeds || ''}
              placeholder={
                cf.includeTracked
                  ? 'Rent, groceries (excl. bills & loans)'
                  : 'Rent, food, bills'
              }
              onChange={(e) =>
                updateFinance((prev) => ({ ...prev, monthlyNeeds: parseAmount(e.target.value) }))
              }
            />
            {cf.includeTracked && (cf.essentialBills > 0 || cf.trackedDebts > 0) && (
              <span className="text-xs text-muted">
                {[
                  cf.essentialBills > 0 ? `+ ${fmt(cf.essentialBills)} bills` : '',
                  cf.trackedDebts > 0 ? `+ ${fmt(cf.trackedDebts)} debts` : '',
                ]
                  .filter(Boolean)
                  .join(' ')}{' '}
                → <strong>Total Needs: {fmt(cf.needs)}</strong>
              </span>
            )}
          </div>
          <div className="field">
            <label className="field-label" htmlFor="fin-wants">
              {cf.includeTracked ? `Other Wants / Lifestyle (${sym})` : `Wants / Lifestyle (${sym})`}
            </label>
            <input
              id="fin-wants"
              type="number"
              min={0}
              className="input"
              value={fin.monthlyWants || ''}
              placeholder={
                cf.includeTracked
                  ? 'Dining, shopping (excl. subscriptions)'
                  : 'Eating out, shopping'
              }
              onChange={(e) =>
                updateFinance((prev) => ({ ...prev, monthlyWants: parseAmount(e.target.value) }))
              }
            />
            {cf.includeTracked && cf.optionalBills > 0 && (
              <span className="text-xs text-muted">
                + {fmt(cf.optionalBills)} subscriptions → <strong>Total Wants: {fmt(cf.wants)}</strong>
              </span>
            )}
          </div>
        </div>

        <label className="row text-xs text-secondary" style={{ cursor: 'pointer' }}>
          <input
            type="checkbox"
            checked={cf.includeTracked}
            onChange={(e) =>
              updateFinance((prev) => ({
                ...prev,
                includeBillsAndDebtsInCashFlow: e.target.checked,
              }))
            }
          />
          Auto-include active bills &amp; debt payments in Cash Flow
        </label>

        <div className="stat-grid">
          <div className="stat-tile">
            <span className="text-xs text-muted">Monthly Leftover</span>
            <span
              className="stat-value"
              style={{ color: cf.leftover < 0 ? 'var(--danger)' : 'var(--accent)' }}
            >
              {fmt(cf.leftover)}
            </span>
            {cf.totalOut > 0 && (
              <span className="text-xs text-muted">Total out: {fmt(cf.totalOut)}/mo</span>
            )}
          </div>
          <div className="stat-tile">
            <span className="text-xs text-muted">Savings Rate</span>
            <span className="stat-value">{cf.income > 0 ? `${cf.savingsRatePct}%` : '—'}</span>
            <span className="text-xs text-muted">Stage 1 aim: ≥10% · Stage 2: ≥15%</span>
          </div>
        </div>

        <div className="field">
          <label className="field-label" htmlFor="fin-pulse">
            Money pulse (optional — how does money feel lately?)
          </label>
          <input
            id="fin-pulse"
            className="input"
            placeholder="e.g. Feeling steadier after canceling unused subscriptions..."
            value={fin.moneyPulseNote}
            onChange={(e) =>
              updateFinance((prev) => ({ ...prev, moneyPulseNote: e.target.value }))
            }
          />
        </div>
      </section>

      {/* Safety Cushion / Emergency Fortress */}
      <section className="card stack-md">
        <div className="row-between" style={{ flexWrap: 'wrap' }}>
          <span className="section-label">Safety Cushion / Emergency Fortress</span>
          <PillarBadge pillar="Safe" />
        </div>

        <div className="stat-grid">
          <div className="field">
            <label className="field-label" htmlFor="fin-ef-current">
              Safe Cash Available ({sym})
            </label>
            <input
              id="fin-ef-current"
              type="number"
              min={0}
              className="input"
              value={fin.emergencyFundCurrent || ''}
              placeholder="Savings / liquid FD"
              onChange={(e) =>
                updateFinance((prev) => ({
                  ...prev,
                  emergencyFundCurrent: parseAmount(e.target.value),
                }))
              }
            />
          </div>
          <div className="field">
            <label className="field-label" htmlFor="fin-ef-target">
              Full Fortress Target (months)
            </label>
            <input
              id="fin-ef-target"
              type="number"
              min={3}
              max={24}
              className="input"
              value={fin.emergencyFundTargetMonths}
              onChange={(e) =>
                updateFinance((prev) => ({
                  ...prev,
                  emergencyFundTargetMonths: Math.max(3, Number(e.target.value) || 6),
                }))
              }
            />
          </div>
        </div>

        <div className="stack-sm" style={{ gap: 6 }}>
          <div className="progress-track">
            <div className="progress-fill" style={{ width: `${ef.progressPct}%` }} />
          </div>
          <div className="row-between text-xs text-muted" style={{ flexWrap: 'wrap' }}>
            <span>
              {ef.monthlyBase > 0
                ? `${ef.monthsCovered.toFixed(1)} of ${ef.targetMonths} months covered (Stage 1 starter: 1.0 mo)`
                : 'Enter monthly Needs above to measure months covered'}
            </span>
            {ef.targetAmount > 0 && <span>Full target: {fmt(ef.targetAmount)}</span>}
          </div>
        </div>
      </section>

      {/* Quiet Leaks — Recurring Bills & Subscriptions (Moved up to Stage 1) */}
      <section className="card stack-md">
        <div className="row-between" style={{ flexWrap: 'wrap' }}>
          <div className="stack-sm" style={{ gap: 2 }}>
            <div className="row" style={{ gap: 8 }}>
              <span className="section-label">Quiet Leaks — Recurring Bills & Subscriptions</span>
              <PillarBadge pillar="Abled" />
            </div>
            <p className="text-xs text-muted">
              Active total: {fmt(bills.totalMonthly)}/mo (Essential {fmt(bills.essentialMonthly)} ·
              Optional {fmt(bills.optionalMonthly)})
            </p>
          </div>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => setShowBillForm(!showBillForm)}
          >
            <Plus size={14} /> Add bill
          </button>
        </div>

        {showBillForm && (
          <form className="card-quiet stack-sm" onSubmit={handleAddBill}>
            <div className="stat-grid">
              <input
                className="input"
                placeholder={
                  billFreq === 'prepaid'
                    ? 'Name (e.g. Mobile SIM, Wi-Fi pack)'
                    : 'Bill or subscription name'
                }
                value={billName}
                onChange={(e) => setBillName(e.target.value)}
                required
              />
              <input
                type="number"
                min={0}
                className="input"
                placeholder={`Amount (${sym})`}
                value={billAmount}
                onChange={(e) => setBillAmount(e.target.value)}
                required
              />
              <select
                aria-label="Bill frequency"
                className="select"
                value={billFreq}
                onChange={(e) => setBillFreq(e.target.value as BillFrequency)}
              >
                <option value="monthly">Monthly</option>
                <option value="yearly">Yearly</option>
                <option value="prepaid">Prepaid Recharge</option>
              </select>
              {billFreq === 'prepaid' && (
                <>
                  <input
                    type="number"
                    min={1}
                    max={730}
                    className="input"
                    aria-label="Validity in days"
                    placeholder="Validity (days), e.g. 28"
                    value={billValidityDays}
                    onChange={(e) => setBillValidityDays(e.target.value)}
                  />
                  <input
                    type="date"
                    className="input"
                    aria-label="Next recharge date"
                    title="Next recharge date (optional)"
                    value={billDueDate}
                    onChange={(e) => setBillDueDate(e.target.value)}
                  />
                </>
              )}
            </div>
            {billFreq === 'prepaid' && (
              <div className="row-wrap" style={{ gap: 6, alignItems: 'center' }}>
                {['28', '56', '84', '365'].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    className={`pill ${billValidityDays === preset ? 'active' : ''}`}
                    style={{ cursor: 'pointer', fontSize: '0.72rem', padding: '2px 9px' }}
                    onClick={() => setBillValidityDays(preset)}
                  >
                    {preset}d
                  </button>
                ))}
                {parseAmount(billAmount) > 0 && (
                  <span className="text-xs text-muted">
                    ≈{fmt(
                      Math.round(
                        computeBillMonthlyAmount({
                          id: 'preview',
                          name: '',
                          amount: parseAmount(billAmount),
                          frequency: 'prepaid',
                          validityDays: Math.max(1, Math.round(Number(billValidityDays) || 28)),
                          essential: false,
                          active: true,
                          updatedAt: '',
                        })
                      )
                    )}
                    /mo
                  </span>
                )}
              </div>
            )}
            <label className="row text-sm text-secondary" style={{ cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={billEssential}
                onChange={(e) => setBillEssential(e.target.checked)}
              />
              Essential bill (uncheck for optional subscriptions)
            </label>
            <div className="row">
              <button type="submit" className="btn btn-primary btn-sm">
                Save
              </button>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setShowBillForm(false)}
              >
                Cancel
              </button>
            </div>
          </form>
        )}

        {fin.bills.length === 0 ? (
          <p className="text-sm text-muted">
            No recurring bills recorded yet. Adding fixed subscriptions makes hidden leaks visible.
          </p>
        ) : (
          fin.bills.map((b) => {
            if (editingBillId === b.id) {
              return (
                <div key={b.id} className="card-quiet stack-sm">
                  <div className="stat-grid">
                    <input
                      className="input"
                      value={edBillName}
                      onChange={(e) => setEdBillName(e.target.value)}
                      placeholder="Bill name"
                    />
                    <input
                      type="number"
                      min={0}
                      className="input"
                      value={edBillAmt}
                      onChange={(e) => setEdBillAmt(e.target.value)}
                      placeholder={`Amount (${sym})`}
                    />
                    <select
                      aria-label="Edit bill frequency"
                      className="select"
                      value={edBillFreq}
                      onChange={(e) => setEdBillFreq(e.target.value as BillFrequency)}
                    >
                      <option value="monthly">Monthly</option>
                      <option value="yearly">Yearly</option>
                      <option value="prepaid">Prepaid Recharge</option>
                    </select>
                    {edBillFreq === 'prepaid' && (
                      <>
                        <input
                          type="number"
                          min={1}
                          max={730}
                          className="input"
                          aria-label="Edit validity in days"
                          placeholder="Validity (days), e.g. 28"
                          value={edBillValidityDays}
                          onChange={(e) => setEdBillValidityDays(e.target.value)}
                        />
                        <input
                          type="date"
                          className="input"
                          aria-label="Edit next recharge date"
                          value={edBillDueDate}
                          onChange={(e) => setEdBillDueDate(e.target.value)}
                        />
                      </>
                    )}
                  </div>
                  {edBillFreq === 'prepaid' && (
                    <div className="row-wrap" style={{ gap: 6, alignItems: 'center' }}>
                      {['28', '56', '84', '365'].map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          className={`pill ${edBillValidityDays === preset ? 'active' : ''}`}
                          style={{ cursor: 'pointer', fontSize: '0.72rem', padding: '2px 9px' }}
                          onClick={() => setEdBillValidityDays(preset)}
                        >
                          {preset}d
                        </button>
                      ))}
                    </div>
                  )}
                  <label className="row text-sm text-secondary" style={{ cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={edBillEss}
                      onChange={(e) => setEdBillEss(e.target.checked)}
                    />
                    Essential bill
                  </label>
                  <div className="row">
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => handleUpdateBill(b.id)}
                    >
                      Save
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => setEditingBillId(null)}
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              );
            }

            const isPrepaid = b.frequency === 'prepaid';
            const days = Math.max(1, Math.round(Number(b.validityDays) || 28));
            const monthlyEq = Math.round(computeBillMonthlyAmount(b));
            const dueDelta = isPrepaid ? daysUntilDate(b.nextDueDate) : null;
            const dueLabel =
              dueDelta === null
                ? null
                : dueDelta === 0
                  ? 'Due today'
                  : dueDelta > 0
                    ? `Due in ${dueDelta}d (${b.nextDueDate})`
                    : `${Math.abs(dueDelta)}d past due (${b.nextDueDate})`;

            return (
              <div
                key={b.id}
                className="row-between"
                style={{
                  padding: '8px 12px',
                  borderRadius: 'var(--radius-sm)',
                  border: '1px solid var(--border)',
                  opacity: b.active ? 1 : 0.55,
                  flexWrap: 'wrap',
                  gap: 8,
                }}
              >
                <div className="row-wrap" style={{ gap: 6 }}>
                  <span style={{ fontWeight: 500, fontSize: '0.92rem' }}>{b.name}</span>
                  <span className={`pill ${b.essential ? 'active' : 'pill-warm'}`}>
                    {b.essential ? 'Essential' : 'Optional'}
                  </span>
                  {isPrepaid && (
                    <span className="pill" style={{ fontSize: '0.7rem', padding: '2px 8px' }}>
                      Prepaid · {days}d
                    </span>
                  )}
                  {dueLabel && (
                    <span
                      className={`pill ${dueDelta !== null && dueDelta <= 0 ? 'pill-warm' : ''}`}
                      style={{ fontSize: '0.7rem', padding: '2px 8px' }}
                    >
                      {dueLabel}
                    </span>
                  )}
                </div>
                <div className="row-wrap" style={{ gap: 6 }}>
                  <span className="text-sm" style={{ fontWeight: 500 }}>
                    {isPrepaid
                      ? `${fmt(b.amount)}/${days}d`
                      : `${fmt(b.amount)}/${b.frequency === 'yearly' ? 'yr' : 'mo'}`}
                    {isPrepaid && (
                      <span className="text-xs text-muted"> (≈{fmt(monthlyEq)}/mo)</span>
                    )}
                  </span>
                  {isPrepaid && b.active && (
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      style={{ padding: '4px 10px', fontSize: '0.78rem' }}
                      onClick={() => handleMarkRecharged(b)}
                    >
                      <CheckCircle2 size={13} /> Recharged
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() =>
                      updateFinance((prev) => ({
                        ...prev,
                        bills: prev.bills.map((item) =>
                          item.id === b.id
                            ? { ...item, active: !item.active, updatedAt: nowIso() }
                            : item
                        ),
                      }))
                    }
                  >
                    {b.active ? 'Pause' : 'Resume'}
                  </button>
                  <button
                    type="button"
                    className="icon-btn"
                    style={{ width: 28, height: 28 }}
                    aria-label="Edit bill"
                    title="Edit bill"
                    onClick={() => {
                      setEditingBillId(b.id);
                      setEdBillName(b.name);
                      setEdBillAmt(String(b.amount));
                      setEdBillFreq(b.frequency);
                      setEdBillValidityDays(String(b.validityDays ?? 28));
                      setEdBillDueDate(b.nextDueDate ?? '');
                      setEdBillEss(b.essential);
                    }}
                  >
                    <Edit3 size={13} />
                  </button>
                  <button
                    type="button"
                    className="icon-btn"
                    style={{ width: 28, height: 28 }}
                    aria-label="Delete bill"
                    onClick={() =>
                      updateFinance((prev) => ({
                        ...prev,
                        bills: prev.bills.filter((item) => item.id !== b.id),
                      }))
                    }
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </section>

      {/* Debt Triage List (Moved up to Stage 1, default >17% APR editable) */}
      <section className="card stack-md">
        <div className="row-between" style={{ flexWrap: 'wrap', gap: 8 }}>
          <div className="stack-sm" style={{ gap: 2 }}>
            <div className="row" style={{ gap: 8 }}>
              <span className="section-label">Debt Triage List</span>
              <PillarBadge pillar="Safe" />
            </div>
            <p className="text-xs text-muted">
              Monthly EMIs: {fmt(nw.monthlyDebtPayments)}
              {cf.income > 0 ? ` (${stage.emiPct}% of income · healthy ceiling ≤30%)` : ''}
            </p>
          </div>

          <div className="row-wrap">
            <label className="row text-xs text-muted" style={{ gap: 5 }}>
              High-interest cutoff:
              <input
                type="number"
                min={1}
                max={60}
                className="input"
                style={{ width: 64, padding: '4px 7px', fontSize: '0.82rem' }}
                value={fin.toxicAprThreshold}
                onChange={(e) =>
                  updateFinance((prev) => ({
                    ...prev,
                    toxicAprThreshold: Math.max(1, Number(e.target.value) || 17),
                  }))
                }
              />
              % APR
            </label>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setShowDebtForm(!showDebtForm)}
            >
              <Plus size={14} /> Add debt
            </button>
          </div>
        </div>

        {showDebtForm && (() => {
          const previewDebt: FinanceDebt = {
            id: 'preview',
            name: debtName,
            balance: parseAmount(debtBalance),
            monthlyPayment: parseAmount(debtPayment),
            interestRate: debtRate.trim() ? Math.max(0, Number(debtRate)) : undefined,
            interestRateBasis: debtRateBasis,
            repaymentType: debtRepaymentType,
            scheduleType: debtScheduleType,
            cycleDays:
              debtScheduleType === 'every_n_days'
                ? Math.max(1, Math.round(Number(debtCycleDays) || 30))
                : undefined,
            updatedAt: '',
          };
          const previewInfo = computeDebtCycleInfo(previewDebt);
          return (
            <form className="card-quiet stack-sm" onSubmit={handleAddDebt}>
              <div className="stat-grid">
                <input
                  className="input"
                  placeholder="Name (e.g. Personal loan, credit card)"
                  value={debtName}
                  onChange={(e) => setDebtName(e.target.value)}
                  required
                />
                <input
                  type="number"
                  min={0}
                  step="any"
                  className="input"
                  placeholder={
                    debtRepaymentType === 'flexible_principal'
                      ? `Remaining principal (${sym})`
                      : `Remaining balance (${sym})`
                  }
                  value={debtBalance}
                  onChange={(e) => setDebtBalance(e.target.value)}
                  required
                />
                {(debtRepaymentType === 'fixed_emi' || !debtRate.trim()) && (
                  <input
                    type="number"
                    min={0}
                    step="any"
                    className="input"
                    placeholder={
                      debtRepaymentType === 'flexible_principal'
                        ? `Interest amount ${debtScheduleType === 'every_n_days' ? `every ${Math.max(1, Math.round(Number(debtCycleDays) || 30))} days` : 'per month'} (${sym})`
                        : debtScheduleType === 'every_n_days'
                          ? `Payment every ${Math.max(1, Math.round(Number(debtCycleDays) || 30))} days (${sym})`
                          : `Monthly payment (${sym})`
                    }
                    value={debtPayment}
                    onChange={(e) => setDebtPayment(e.target.value)}
                  />
                )}
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  className="input"
                  placeholder={
                    debtRateBasis === 'daily'
                      ? 'Interest % per day'
                      : debtRateBasis === 'monthly'
                        ? 'Interest % per month'
                        : 'Interest % APR (opt.)'
                  }
                  value={debtRate}
                  onChange={(e) => setDebtRate(e.target.value)}
                />
              </div>

              <button
                type="button"
                className="btn btn-ghost btn-sm"
                style={{ alignSelf: 'flex-start', padding: '2px 6px', fontSize: '0.78rem' }}
                onClick={() => setShowDebtMore(!showDebtMore)}
                aria-expanded={showDebtMore}
              >
                {showDebtMore ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                More options (Flexible principal, Every N days, Rate basis, Due date)
              </button>

              {showDebtMore && (
                <div className="stat-grid">
                  <select
                    aria-label="Repayment type"
                    className="select"
                    value={debtRepaymentType}
                    onChange={(e) => setDebtRepaymentType(e.target.value as DebtRepaymentType)}
                  >
                    <option value="fixed_emi">Fixed Payment (EMI)</option>
                    <option value="flexible_principal">Flexible Principal (Interest-Only)</option>
                  </select>
                  <select
                    aria-label="Payment schedule"
                    className="select"
                    value={debtScheduleType}
                    onChange={(e) => setDebtScheduleType(e.target.value as DebtScheduleType)}
                  >
                    <option value="monthly">Monthly schedule</option>
                    <option value="every_n_days">Every N days</option>
                  </select>
                  {debtScheduleType === 'every_n_days' && (
                    <input
                      type="number"
                      min={1}
                      max={365}
                      className="input"
                      aria-label="Cycle length in days"
                      placeholder="Every (days), e.g. 30"
                      value={debtCycleDays}
                      onChange={(e) => setDebtCycleDays(e.target.value)}
                    />
                  )}
                  <select
                    aria-label="Interest rate basis"
                    className="select"
                    value={debtRateBasis}
                    onChange={(e) => setDebtRateBasis(e.target.value as InterestRateBasis)}
                  >
                    <option value="annual">% per year (APR)</option>
                    <option value="monthly">% per month</option>
                    <option value="daily">% per day</option>
                  </select>
                  <input
                    type="date"
                    className="input"
                    aria-label="Next due date"
                    title="Next due date (optional)"
                    value={debtDueDate}
                    onChange={(e) => setDebtDueDate(e.target.value)}
                  />
                </div>
              )}

              {debtRate.trim() && (
                <p className="text-xs text-muted" style={{ margin: 0 }}>
                  {debtRepaymentType === 'flexible_principal' && previewDebt.balance > 0
                    ? `Interest due ${previewInfo.cycleLabel}: ${fmt(Math.round(previewInfo.cyclePayment))} · Effective APR: ${previewInfo.effectiveApr}%`
                    : `Effective APR: ${previewInfo.effectiveApr}%`}
                  {previewInfo.effectiveApr > stage.toxicThreshold
                    ? ` (above your ${stage.toxicThreshold}% high-interest threshold)`
                    : ''}
                </p>
              )}
              <div className="row">
                <button type="submit" className="btn btn-primary btn-sm">
                  Save
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => {
                    setShowDebtMore(false);
                    setShowDebtForm(false);
                  }}
                >
                  Cancel
                </button>
              </div>
            </form>
          );
        })()}

        {fin.debts.length === 0 ? (
          <label className="row text-sm text-secondary" style={{ cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={Boolean(fin.noDebtsConfirmed)}
              onChange={(e) =>
                updateFinance((prev) => ({ ...prev, noDebtsConfirmed: e.target.checked }))
              }
            />
            I have no debts right now
          </label>
        ) : (
          fin.debts.map((d) => {
            if (editingDebtId === d.id) {
              const edPreviewDebt: FinanceDebt = {
                id: d.id,
                name: edDebtName,
                balance: parseAmount(edDebtBal),
                monthlyPayment: parseAmount(edDebtPay),
                interestRate: edDebtRate.trim() ? Math.max(0, Number(edDebtRate)) : undefined,
                interestRateBasis: edDebtRateBasis,
                repaymentType: edDebtRepaymentType,
                scheduleType: edDebtScheduleType,
                cycleDays:
                  edDebtScheduleType === 'every_n_days'
                    ? Math.max(1, Math.round(Number(edDebtCycleDays) || 30))
                    : undefined,
                updatedAt: d.updatedAt,
              };
              const edPreviewInfo = computeDebtCycleInfo(edPreviewDebt);
              return (
                <div key={d.id} className="card-quiet stack-sm">
                  <div className="stat-grid">
                    <input
                      className="input"
                      placeholder="Debt name"
                      value={edDebtName}
                      onChange={(e) => setEdDebtName(e.target.value)}
                    />
                    <input
                      type="number"
                      min={0}
                      step="any"
                      className="input"
                      placeholder={
                        edDebtRepaymentType === 'flexible_principal'
                          ? `Remaining principal (${sym})`
                          : `Remaining balance (${sym})`
                      }
                      value={edDebtBal}
                      onChange={(e) => setEdDebtBal(e.target.value)}
                    />
                    {(edDebtRepaymentType === 'fixed_emi' || !edDebtRate.trim()) && (
                      <input
                        type="number"
                        min={0}
                        step="any"
                        className="input"
                        placeholder={
                          edDebtRepaymentType === 'flexible_principal'
                            ? `Interest amount ${edDebtScheduleType === 'every_n_days' ? `every ${Math.max(1, Math.round(Number(edDebtCycleDays) || 30))} days` : 'per month'} (${sym})`
                            : edDebtScheduleType === 'every_n_days'
                              ? `Payment every ${Math.max(1, Math.round(Number(edDebtCycleDays) || 30))} days (${sym})`
                              : `Monthly payment (${sym})`
                        }
                        value={edDebtPay}
                        onChange={(e) => setEdDebtPay(e.target.value)}
                      />
                    )}
                    <input
                      type="number"
                      min={0}
                      step="0.01"
                      className="input"
                      placeholder={
                        edDebtRateBasis === 'daily'
                          ? 'Interest % per day'
                          : edDebtRateBasis === 'monthly'
                            ? 'Interest % per month'
                            : 'Interest % APR'
                      }
                      value={edDebtRate}
                      onChange={(e) => setEdDebtRate(e.target.value)}
                    />
                  </div>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    style={{ alignSelf: 'flex-start', padding: '2px 6px', fontSize: '0.78rem' }}
                    onClick={() => setEdShowDebtMore(!edShowDebtMore)}
                    aria-expanded={edShowDebtMore}
                  >
                    {edShowDebtMore ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                    More options (Flexible principal, Every N days, Rate basis, Due date)
                  </button>
                  {edShowDebtMore && (
                    <div className="stat-grid">
                      <select
                        aria-label="Repayment type"
                        className="select"
                        value={edDebtRepaymentType}
                        onChange={(e) => setEdDebtRepaymentType(e.target.value as DebtRepaymentType)}
                      >
                        <option value="fixed_emi">Fixed Payment (EMI)</option>
                        <option value="flexible_principal">Flexible Principal (Interest-Only)</option>
                      </select>
                      <select
                        aria-label="Payment schedule"
                        className="select"
                        value={edDebtScheduleType}
                        onChange={(e) => setEdDebtScheduleType(e.target.value as DebtScheduleType)}
                      >
                        <option value="monthly">Monthly schedule</option>
                        <option value="every_n_days">Every N days</option>
                      </select>
                      {edDebtScheduleType === 'every_n_days' && (
                        <input
                          type="number"
                          min={1}
                          max={365}
                          className="input"
                          aria-label="Cycle length in days"
                          placeholder="Every (days), e.g. 30"
                          value={edDebtCycleDays}
                          onChange={(e) => setEdDebtCycleDays(e.target.value)}
                        />
                      )}
                      <select
                        aria-label="Interest rate basis"
                        className="select"
                        value={edDebtRateBasis}
                        onChange={(e) => setEdDebtRateBasis(e.target.value as InterestRateBasis)}
                      >
                        <option value="annual">% per year (APR)</option>
                        <option value="monthly">% per month</option>
                        <option value="daily">% per day</option>
                      </select>
                      <input
                        type="date"
                        className="input"
                        aria-label="Next due date"
                        title="Next due date (optional)"
                        value={edDebtDueDate}
                        onChange={(e) => setEdDebtDueDate(e.target.value)}
                      />
                    </div>
                  )}
                  {edDebtRate.trim() && (
                    <p className="text-xs text-muted" style={{ margin: 0 }}>
                      {edDebtRepaymentType === 'flexible_principal' && edPreviewDebt.balance > 0
                        ? `Interest due ${edPreviewInfo.cycleLabel}: ${fmt(Math.round(edPreviewInfo.cyclePayment))} · Effective APR: ${edPreviewInfo.effectiveApr}%`
                        : `Effective APR: ${edPreviewInfo.effectiveApr}%`}
                    </p>
                  )}
                  <div className="row">
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => handleUpdateDebt(d.id)}
                    >
                      Save
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => setEditingDebtId(null)}
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              );
            }
            const info = computeDebtCycleInfo(d);
            const isToxic = (Number(d.balance) || 0) > 0 && info.effectiveApr > stage.toxicThreshold;
            const dueDelta = daysUntilDate(d.nextDueDate);
            const dueLabel =
              dueDelta === null
                ? null
                : dueDelta === 0
                  ? 'Due today'
                  : dueDelta > 0
                    ? `Due in ${dueDelta}d (${d.nextDueDate})`
                    : `${Math.abs(dueDelta)}d past due (${d.nextDueDate})`;
            const showMarkPaid =
              info.repaymentType === 'flexible_principal' ||
              info.scheduleType === 'every_n_days' ||
              Boolean(d.nextDueDate);

            const subtitleParts: string[] = [];
            if (info.repaymentType === 'flexible_principal') {
              subtitleParts.push(
                `Interest: ${fmt(Math.round(info.cyclePayment))} ${info.cycleLabel}${
                  info.scheduleType === 'every_n_days'
                    ? ` (≈${fmt(Math.round(info.monthlyEquivalentPayment))}/mo)`
                    : ''
                }`
              );
            } else if (info.cyclePayment > 0) {
              subtitleParts.push(
                info.scheduleType === 'every_n_days'
                  ? `${fmt(Math.round(info.cyclePayment))} ${info.cycleLabel} (≈${fmt(Math.round(info.monthlyEquivalentPayment))}/mo)`
                  : `${fmt(Math.round(info.cyclePayment))}/mo`
              );
            }
            subtitleParts.push(info.rateLabel);

            return (
              <div
                key={d.id}
                className="stack-sm"
                style={{
                  padding: '10px 12px',
                  borderRadius: 'var(--radius-sm)',
                  border: `1px solid ${
                    isToxic
                      ? 'color-mix(in srgb, var(--accent-warm) 48%, var(--border))'
                      : 'var(--border)'
                  }`,
                }}
              >
                <div className="row-between" style={{ flexWrap: 'wrap', gap: 8 }}>
                  <div className="stack-sm" style={{ gap: 4 }}>
                    <div className="row-wrap" style={{ gap: 6 }}>
                      <span style={{ fontWeight: 500, fontSize: '0.92rem' }}>{d.name}</span>
                      {(info.repaymentType === 'flexible_principal' ||
                        info.scheduleType === 'every_n_days') && (
                        <span className="pill" style={{ fontSize: '0.7rem', padding: '2px 8px' }}>
                          {info.repaymentType === 'flexible_principal' &&
                          info.scheduleType === 'every_n_days'
                            ? `Flexible · every ${info.cycleDays}d`
                            : info.repaymentType === 'flexible_principal'
                              ? 'Flexible principal'
                              : `Every ${info.cycleDays} days`}
                        </span>
                      )}
                      {isToxic && (
                        <span className="pill pill-warm">
                          High interest (&gt;{stage.toxicThreshold}%)
                        </span>
                      )}
                      {dueLabel && (
                        <span
                          className={`pill ${dueDelta !== null && dueDelta <= 0 ? 'pill-warm' : ''}`}
                          style={{ fontSize: '0.7rem', padding: '2px 8px' }}
                        >
                          {dueLabel}
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-muted">{subtitleParts.join(' · ')}</div>
                  </div>
                  <div className="row">
                    <span style={{ fontWeight: 600 }}>{fmt(d.balance)}</span>
                    <button
                      type="button"
                      className="icon-btn"
                      style={{ width: 28, height: 28 }}
                      aria-label={`Edit ${d.name}`}
                      title="Edit debt"
                      onClick={() => {
                        setEditingDebtId(d.id);
                        setEdDebtName(d.name);
                        setEdDebtBal(String(d.balance));
                        setEdDebtPay(String(d.monthlyPayment || ''));
                        setEdDebtRate(d.interestRate !== undefined ? String(d.interestRate) : '');
                        setEdDebtRateBasis(d.interestRateBasis ?? 'annual');
                        setEdDebtRepaymentType(d.repaymentType ?? 'fixed_emi');
                        setEdDebtScheduleType(d.scheduleType ?? 'monthly');
                        setEdDebtCycleDays(String(d.cycleDays ?? 30));
                        setEdDebtDueDate(d.nextDueDate ?? '');
                        setEdShowDebtMore(
                          d.repaymentType === 'flexible_principal' ||
                            d.scheduleType === 'every_n_days' ||
                            Boolean(d.interestRateBasis && d.interestRateBasis !== 'annual') ||
                            Boolean(d.nextDueDate)
                        );
                      }}
                    >
                      <Edit3 size={13} />
                    </button>
                    <button
                      type="button"
                      className="icon-btn"
                      style={{ width: 28, height: 28 }}
                      aria-label="Remove debt"
                      onClick={() =>
                        updateFinance((prev) => ({
                          ...prev,
                          debts: prev.debts.filter((item) => item.id !== d.id),
                        }))
                      }
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>

                {(showMarkPaid || (info.repaymentType === 'flexible_principal' && d.balance > 0)) && (
                  <div className="row-wrap" style={{ gap: 6 }}>
                    {showMarkPaid && (
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        style={{ padding: '4px 10px', fontSize: '0.78rem' }}
                        onClick={() => handleMarkDebtPaid(d)}
                      >
                        <CheckCircle2 size={13} />
                        {info.repaymentType === 'flexible_principal'
                          ? 'Mark Interest Paid'
                          : 'Mark Paid'}
                      </button>
                    )}
                    {info.repaymentType === 'flexible_principal' && d.balance > 0 && (
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        style={{ padding: '4px 10px', fontSize: '0.78rem' }}
                        onClick={() => {
                          setPayingPrincipalId(payingPrincipalId === d.id ? null : d.id);
                          setPrincipalPaidAmount('');
                        }}
                      >
                        Pay Principal
                      </button>
                    )}
                  </div>
                )}

                {payingPrincipalId === d.id && (
                  <div className="row-wrap" style={{ gap: 6 }}>
                    <input
                      type="number"
                      min={0}
                      step="any"
                      className="input"
                      style={{ width: 170, padding: '6px 10px', fontSize: '0.84rem' }}
                      placeholder={`Principal paid (${sym})`}
                      value={principalPaidAmount}
                      onChange={(e) => setPrincipalPaidAmount(e.target.value)}
                    />
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => handlePayPrincipal(d)}
                    >
                      Apply
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => {
                        setPayingPrincipalId(null);
                        setPrincipalPaidAmount('');
                      }}
                    >
                      Cancel
                    </button>
                  </div>
                )}
              </div>
            );
          })
        )}

        {cf.income > 0 && stage.emiPct > 30 && (
          <p className="text-xs" style={{ color: 'var(--accent-warm)' }}>
            Your monthly debt payments are {stage.emiPct}% of income—try to keep mandatory EMIs at
            or below 30% for breathing room.
          </p>
        )}
      </section>

      {/* Financial Goals / Sinking Funds (Linked to Direction) */}
      <section className="card stack-md">
        <div className="row-between" style={{ flexWrap: 'wrap' }}>
          <div className="row" style={{ gap: 8 }}>
            <span className="section-label">Financial Goals & Sinking Funds</span>
            <PillarBadge pillar="Successful" />
          </div>
          <div className="row">
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => setActiveTab('direction')}
            >
              Open Direction
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setShowGoalForm(!showGoalForm)}
            >
              <Plus size={14} /> Add goal
            </button>
          </div>
        </div>

        {showGoalForm && (
          <form className="card-quiet stack-sm" onSubmit={handleAddFinancialGoal}>
            <input
              className="input"
              placeholder="e.g. Save for annual insurance / Build 6-month fortress"
              value={goalTitle}
              onChange={(e) => setGoalTitle(e.target.value)}
              required
            />
            <input
              className="input"
              placeholder="Why does this matter?"
              value={goalWhy}
              onChange={(e) => setGoalWhy(e.target.value)}
            />
            <div className="row">
              <button type="submit" className="btn btn-primary btn-sm">
                Save goal
              </button>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setShowGoalForm(false)}
              >
                Cancel
              </button>
            </div>
          </form>
        )}

        {financialGoals.length === 0 ? (
          <p className="text-sm text-muted">
            No active financial goals yet. Add one here and it stays connected in Direction too.
          </p>
        ) : (
          financialGoals.map((g) => (
            <div
              key={g.id}
              className="stack-sm"
              style={{
                padding: '10px 12px',
                borderRadius: 'var(--radius-sm)',
                backgroundColor: 'var(--surface-subtle)',
                gap: 2,
              }}
            >
              <div style={{ fontWeight: 500, fontSize: '0.94rem' }}>{g.title}</div>
              {g.why && <p className="text-xs text-muted">{g.why}</p>}
            </div>
          ))
        )}
      </section>

      {/* STAGE 2: STABILITY */}
      {showStage2 && (
        <>
          {/* Protection Shield Checklist */}
          <section className="card stack-md">
            <div className="row-between" style={{ flexWrap: 'wrap' }}>
              <div className="row" style={{ gap: 8 }}>
                <ShieldCheck size={15} color="var(--accent)" />
                <span className="section-label">Protection Shield Checklist</span>
              </div>
              <PillarBadge pillar="Safe" />
            </div>

            <div className="stack-sm">
              <label className="row text-sm" style={{ cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={fin.protection.healthInsurance}
                  onChange={(e) =>
                    updateFinance((prev) => ({
                      ...prev,
                      protection: { ...prev.protection, healthInsurance: e.target.checked },
                    }))
                  }
                />
                <span>Adequate Health / Medical insurance active</span>
              </label>

              <div className="row-between" style={{ flexWrap: 'wrap', gap: 8 }}>
                <span className="text-sm">Pure Term Life insurance (avoid bundled fee traps)</span>
                <select
                  aria-label="Term life status"
                  className="select"
                  style={{ width: 'auto', padding: '5px 10px', fontSize: '0.82rem' }}
                  value={fin.protection.termLifeStatus}
                  onChange={(e) =>
                    updateFinance((prev) => ({
                      ...prev,
                      protection: {
                        ...prev.protection,
                        termLifeStatus: e.target.value as 'covered' | 'no_dependents' | 'needed',
                      },
                    }))
                  }
                >
                  <option value="needed">Still needed</option>
                  <option value="covered">Covered</option>
                  <option value="no_dependents">Not needed (no dependents)</option>
                </select>
              </div>

              <label className="row text-sm" style={{ cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={fin.protection.nomineesUpdated}
                  onChange={(e) =>
                    updateFinance((prev) => ({
                      ...prev,
                      protection: { ...prev.protection, nomineesUpdated: e.target.checked },
                    }))
                  }
                />
                <span>Nominees / beneficiaries updated on key accounts</span>
              </label>

              <label className="row text-sm" style={{ cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={fin.protection.emergencyDocsReady}
                  onChange={(e) =>
                    updateFinance((prev) => ({
                      ...prev,
                      protection: { ...prev.protection, emergencyDocsReady: e.target.checked },
                    }))
                  }
                />
                <span>Emergency records sheet organized (bonus continuity habit)</span>
              </label>
            </div>
          </section>

          {/* Debt Payoff Planner */}
          {orderedDebts.length > 0 && (
            <section className="card stack-md">
              <div className="row-between" style={{ flexWrap: 'wrap', gap: 8 }}>
                <div className="row" style={{ gap: 8 }}>
                  <span className="section-label">Debt Payoff Order</span>
                  <PillarBadge pillar="Safe" />
                </div>
                <div className="segmented">
                  <button
                    type="button"
                    className={`segmented-btn ${fin.debtPayoffMethod === 'avalanche' ? 'active' : ''}`}
                    onClick={() =>
                      updateFinance((prev) => ({ ...prev, debtPayoffMethod: 'avalanche' }))
                    }
                  >
                    Avalanche (highest APR)
                  </button>
                  <button
                    type="button"
                    className={`segmented-btn ${fin.debtPayoffMethod === 'snowball' ? 'active' : ''}`}
                    onClick={() =>
                      updateFinance((prev) => ({ ...prev, debtPayoffMethod: 'snowball' }))
                    }
                  >
                    Snowball (smallest first)
                  </button>
                </div>
              </div>
              <div className="stack-sm">
                {orderedDebts.map((d, idx) => {
                  const info = computeDebtCycleInfo(d);
                  return (
                    <div key={d.id} className="row-between text-sm">
                      <span>
                        <strong>#{idx + 1}</strong> {d.name}{' '}
                        <span className="text-xs text-muted">
                          ({info.effectiveApr}% APR)
                        </span>
                      </span>
                      <span style={{ fontWeight: 500 }}>{fmt(d.balance)}</span>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* Monthly Net Worth Snapshots */}
          <section className="card stack-md">
            <div className="row-between" style={{ flexWrap: 'wrap' }}>
              <span className="section-label">Monthly Net Worth Snapshots</span>
              <PillarBadge pillar="Abled" />
            </div>

            <div className="stat-grid">
              <div className="stat-tile">
                <span className="text-xs text-muted">Total Assets</span>
                <span className="stat-value">{fmt(nw.totalAssets)}</span>
              </div>
              <div className="stat-tile">
                <span className="text-xs text-muted">Total Debts</span>
                <span className="stat-value">{fmt(nw.totalDebts)}</span>
              </div>
              <div className="stat-tile">
                <span className="text-xs text-muted">Net Worth</span>
                <span
                  className="stat-value"
                  style={{ color: nw.netWorth < 0 ? 'var(--danger)' : 'var(--accent)' }}
                >
                  {fmt(nw.netWorth)}
                </span>
              </div>
            </div>

            <div className="row" style={{ flexWrap: 'wrap' }}>
              <input
                className="input"
                style={{ flex: 1, minWidth: 180 }}
                placeholder="Optional note for this month's snapshot..."
                value={snapNote}
                onChange={(e) => setSnapNote(e.target.value)}
              />
              <button type="button" className="btn btn-primary btn-sm" onClick={handleSaveSnapshot}>
                Save Snapshot
              </button>
            </div>

            {fin.snapshots.length > 0 && (
              <div className="stack-sm">
                {fin.snapshots.slice(0, 6).map((s) =>
                  editingSnapId === s.id ? (
                    <div key={s.id} className="card-quiet stack-sm">
                      <div className="stat-grid">
                        <input
                          type="number"
                          min={0}
                          className="input"
                          placeholder={`Assets (${sym})`}
                          value={edSnapAssets}
                          onChange={(e) => setEdSnapAssets(e.target.value)}
                        />
                        <input
                          type="number"
                          min={0}
                          className="input"
                          placeholder={`Debts (${sym})`}
                          value={edSnapDebts}
                          onChange={(e) => setEdSnapDebts(e.target.value)}
                        />
                      </div>
                      <input
                        className="input"
                        placeholder="Snapshot note"
                        value={edSnapNote}
                        onChange={(e) => setEdSnapNote(e.target.value)}
                      />
                      <div className="row">
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          onClick={() => handleUpdateSnapshot(s.id)}
                        >
                          Save
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => setEditingSnapId(null)}
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div
                      key={s.id}
                      className="row-between"
                      style={{
                        padding: '8px 12px',
                        borderRadius: 'var(--radius-sm)',
                        backgroundColor: 'var(--surface-subtle)',
                        flexWrap: 'wrap',
                      }}
                    >
                      <div>
                        <span style={{ fontWeight: 600, fontSize: '0.9rem' }}>
                          {fmt(s.netWorth)}
                        </span>{' '}
                        <span className="text-xs text-muted">{formatShortDate(s.createdAt)}</span>
                        {s.note && <p className="text-xs text-muted">{s.note}</p>}
                      </div>
                      <div className="row" style={{ gap: 2 }}>
                        <button
                          type="button"
                          className="icon-btn"
                          style={{ width: 28, height: 28 }}
                          aria-label="Edit snapshot"
                          title="Edit snapshot"
                          onClick={() => {
                            setEditingSnapId(s.id);
                            setEdSnapAssets(String(s.assets));
                            setEdSnapDebts(String(s.debts));
                            setEdSnapNote(s.note);
                          }}
                        >
                          <Edit3 size={13} />
                        </button>
                        <button
                          type="button"
                          className="icon-btn"
                          style={{ width: 28, height: 28 }}
                          aria-label="Delete snapshot"
                          onClick={() =>
                            updateFinance((prev) => ({
                              ...prev,
                              snapshots: prev.snapshots.filter((item) => item.id !== s.id),
                            }))
                          }
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>
                  )
                )}
              </div>
            )}
          </section>

          {/* Accounts & First Growth Account */}
          <section className="card stack-md">
            <div className="row-between" style={{ flexWrap: 'wrap' }}>
              <div className="stack-sm" style={{ gap: 2 }}>
                <div className="row" style={{ gap: 8 }}>
                  <span className="section-label">Accounts & Growth Investments</span>
                  <PillarBadge pillar="Successful" />
                </div>
                <p className="text-xs text-muted">
                  Total assets: {fmt(nw.totalAssets)} · Add at least 1 non-cash growth account for
                  Stage 3.
                </p>
              </div>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setShowAccForm(!showAccForm)}
              >
                <Plus size={14} /> Add account
              </button>
            </div>

            {showAccForm && (
              <form className="card-quiet stack-sm" onSubmit={handleAddAccount}>
                <div className="stat-grid">
                  <input
                    className="input"
                    placeholder="Account name (e.g. Nifty 50 Index Fund)"
                    value={accName}
                    onChange={(e) => setAccName(e.target.value)}
                    required
                  />
                  <select
                    className="select"
                    value={accCategory}
                    onChange={(e) => setAccCategory(e.target.value as AssetCategory)}
                  >
                    {ASSET_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {ASSET_CATEGORY_META[cat].label}
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    min={0}
                    className="input"
                    placeholder={`Balance (${sym})`}
                    value={accBalance}
                    onChange={(e) => setAccBalance(e.target.value)}
                    required
                  />
                </div>
                <label className="row text-sm text-secondary" style={{ cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={accIsEf}
                    onChange={(e) => setAccIsEf(e.target.checked)}
                  />
                  Count toward Emergency Fund if manual cash box is blank
                </label>
                <div className="row">
                  <button type="submit" className="btn btn-primary btn-sm">
                    Save
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => setShowAccForm(false)}
                  >
                    Cancel
                  </button>
                </div>
              </form>
            )}

            {fin.accounts.length === 0 ? (
              <p className="text-sm text-muted">No accounts added yet.</p>
            ) : (
              fin.accounts.map((acc) =>
                editingAccId === acc.id ? (
                  <div key={acc.id} className="card-quiet stack-sm">
                    <div className="stat-grid">
                      <input
                        className="input"
                        value={edAccName}
                        onChange={(e) => setEdAccName(e.target.value)}
                        placeholder="Account name"
                      />
                      <select
                        aria-label="Edit account category"
                        className="select"
                        value={edAccCat}
                        onChange={(e) => setEdAccCat(e.target.value as AssetCategory)}
                      >
                        {ASSET_CATEGORIES.map((cat) => (
                          <option key={cat} value={cat}>
                            {ASSET_CATEGORY_META[cat].label}
                          </option>
                        ))}
                      </select>
                      <input
                        type="number"
                        min={0}
                        className="input"
                        value={edAccBal}
                        onChange={(e) => setEdAccBal(e.target.value)}
                        placeholder={`Balance (${sym})`}
                      />
                    </div>
                    <label className="row text-sm text-secondary" style={{ cursor: 'pointer' }}>
                      <input
                        type="checkbox"
                        checked={edAccEf}
                        onChange={(e) => setEdAccEf(e.target.checked)}
                      />
                      Count toward Emergency Fund if manual cash box is blank
                    </label>
                    <div className="row">
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        onClick={() => handleUpdateAccount(acc.id)}
                      >
                        Save
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => setEditingAccId(null)}
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  <div
                    key={acc.id}
                    className="row-between"
                    style={{
                      padding: '8px 12px',
                      borderRadius: 'var(--radius-sm)',
                      border: '1px solid var(--border)',
                      flexWrap: 'wrap',
                    }}
                  >
                    <div className="row-wrap" style={{ gap: 8 }}>
                      <span
                        className="pill-dot"
                        style={{ backgroundColor: ASSET_CATEGORY_META[acc.category].color }}
                      />
                      <span style={{ fontWeight: 500, fontSize: '0.92rem' }}>{acc.name}</span>
                      <span className="text-xs text-muted">
                        {ASSET_CATEGORY_META[acc.category].label}
                      </span>
                    </div>
                    <div className="row">
                      <span style={{ fontWeight: 600 }}>{fmt(acc.balance)}</span>
                      <button
                        type="button"
                        className="icon-btn"
                        style={{ width: 28, height: 28 }}
                        aria-label="Edit account"
                        title="Edit account"
                        onClick={() => {
                          setEditingAccId(acc.id);
                          setEdAccName(acc.name);
                          setEdAccCat(acc.category);
                          setEdAccBal(String(acc.balance));
                          setEdAccEf(acc.isEmergencyFund);
                        }}
                      >
                        <Edit3 size={13} />
                      </button>
                      <button
                        type="button"
                        className="icon-btn"
                        style={{ width: 28, height: 28 }}
                        aria-label="Delete account"
                        onClick={() =>
                          updateFinance((prev) => ({
                            ...prev,
                            accounts: prev.accounts.filter((item) => item.id !== acc.id),
                          }))
                        }
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>
                )
              )
            )}
          </section>
        </>
      )}

      {/* STAGE 3: MASTERY */}
      {showStage3 && (
        <>
          {/* Calm Asset Allocation, Target Rebalancing & Core vs Satellite */}
          <section className="card stack-md">
            <div className="row-between" style={{ flexWrap: 'wrap' }}>
              <span className="section-label">Target Allocation & Core vs. Satellite</span>
              <div className="row" style={{ gap: 5 }}>
                <PillarBadge pillar="Abled" />
                <PillarBadge pillar="Safe" />
              </div>
            </div>

            {allocation.length > 0 ? (
              <>
                <div className="alloc-bar" aria-label="Asset allocation breakdown">
                  {allocation.map((item) => (
                    <div
                      key={item.category}
                      style={{ width: `${item.pct}%`, backgroundColor: item.color }}
                      title={`${item.label}: ${item.pct}%`}
                    />
                  ))}
                </div>

                <div className="stat-grid">
                  <div className="stat-tile">
                    <span className="text-xs text-muted">Diversified Core</span>
                    <span className="stat-value" style={{ color: 'var(--accent)' }}>
                      {coreSat.corePct}%
                    </span>
                    <span className="text-xs text-muted">Cash, FD, Index Funds, Real Estate</span>
                  </div>
                  <div className="stat-tile">
                    <span className="text-xs text-muted">Satellite / Higher Risk</span>
                    <span className="stat-value" style={{ color: 'var(--accent-warm)' }}>
                      {coreSat.satellitePct}%
                    </span>
                    <span className="text-xs text-muted">Individual Stocks, Business, Other</span>
                  </div>
                </div>

                <div className="stack-sm">
                  {allocation.map((item) => {
                    const targetVal = Number(fin.targetAllocation?.[item.category] ?? 0);
                    const drift = targetVal > 0 ? item.pct - targetVal : null;
                    return (
                      <div
                        key={item.category}
                        className="row-between text-sm"
                        style={{ flexWrap: 'wrap', gap: 8 }}
                      >
                        <div className="row" style={{ gap: 7 }}>
                          <span className="pill-dot" style={{ backgroundColor: item.color }} />
                          <span>
                            {item.label}: <strong>{item.pct}%</strong>{' '}
                            <span className="text-xs text-muted">({fmt(item.amount)})</span>
                          </span>
                        </div>
                        <div className="row" style={{ gap: 6 }}>
                          <span className="text-xs text-muted">Target %</span>
                          <input
                            type="number"
                            min={0}
                            max={100}
                            className="input"
                            style={{ width: 64, padding: '4px 7px', fontSize: '0.82rem' }}
                            value={fin.targetAllocation?.[item.category] ?? ''}
                            placeholder="—"
                            onChange={(e) => {
                              const raw = e.target.value.trim();
                              updateFinance((prev) => ({
                                ...prev,
                                targetAllocation: {
                                  ...(prev.targetAllocation ?? {}),
                                  [item.category]: raw ? Math.max(0, Math.min(100, Number(raw))) : 0,
                                },
                              }));
                            }}
                          />
                          {drift !== null && (
                            <span
                              className="text-xs"
                              style={{
                                minWidth: 68,
                                textAlign: 'right',
                                color:
                                  Math.abs(drift) >= 5 ? 'var(--accent-warm)' : 'var(--accent)',
                              }}
                            >
                              {Math.abs(drift) < 5
                                ? 'On target'
                                : drift > 0
                                  ? `+${drift}% over`
                                  : `${drift}% under`}
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                  {targetAllocSum > 0 && targetAllocSum !== 100 && (
                    <p className="text-xs text-muted">
                      Your target percentages currently add up to {targetAllocSum}% (aim for 100%).
                    </p>
                  )}
                </div>
              </>
            ) : (
              <p className="text-sm text-muted">
                Add accounts in Stage 2 to see your allocation and calm target rebalancing.
              </p>
            )}
          </section>

          {/* Freedom Runway & FI Horizon */}
          <section className="card stack-md">
            <div className="row-between" style={{ flexWrap: 'wrap', gap: 8 }}>
              <div className="row" style={{ gap: 8 }}>
                <span className="section-label">Freedom Runway & FI Horizon</span>
                <PillarBadge pillar="Successful" />
              </div>
              <label className="row text-xs text-muted" style={{ gap: 5 }}>
                FI multiplier:
                <select
                  className="select"
                  style={{ width: 'auto', padding: '4px 8px', fontSize: '0.8rem' }}
                  value={fin.fiMultiplier}
                  onChange={(e) =>
                    updateFinance((prev) => ({
                      ...prev,
                      fiMultiplier: Number(e.target.value) || 25,
                    }))
                  }
                >
                  <option value={25}>25× (4% rule)</option>
                  <option value={28}>28× (3.5% rule)</option>
                  <option value={33}>33× (3% conservative)</option>
                </select>
              </label>
            </div>

            <div className="stat-grid">
              <div className="stat-tile">
                <span className="text-xs text-muted">Years of Essentials Funded</span>
                <span className="stat-value" style={{ color: 'var(--accent)' }}>
                  {runway.annualNeeds > 0 ? `${runway.yearsOfNeedsFunded.toFixed(1)} yrs` : '—'}
                </span>
              </div>
              <div className="stat-tile">
                <span className="text-xs text-muted">Base FI Target (Needs)</span>
                <span className="stat-value">{runway.baseFiPct}%</span>
                {runway.baseFiTarget > 0 && (
                  <span className="text-xs text-muted">{fmt(runway.baseFiTarget)}</span>
                )}
              </div>
              <div className="stat-tile">
                <span className="text-xs text-muted">Full FI Target (Needs + Wants)</span>
                <span className="stat-value">{runway.fullFiPct}%</span>
                {runway.fullFiTarget > 0 && (
                  <span className="text-xs text-muted">{fmt(runway.fullFiTarget)}</span>
                )}
              </div>
            </div>

            {financialPrinciples.length > 0 && (
              <div className="stack-sm" style={{ paddingTop: 4 }}>
                <span className="text-xs text-muted">Linked principles guiding your wealth:</span>
                {financialPrinciples.slice(0, 3).map((pr) => (
                  <p key={pr.id} className="font-serif text-sm" style={{ fontStyle: 'italic' }}>
                    “{pr.statement}”
                  </p>
                ))}
              </div>
            )}
          </section>

          {/* Major Financial Decisions Log */}
          <section className="card stack-md">
            <div className="row-between" style={{ flexWrap: 'wrap' }}>
              <div className="row" style={{ gap: 8 }}>
                <span className="section-label">Major Financial Decisions Log</span>
                <PillarBadge pillar="Abled" />
              </div>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setShowDecForm(!showDecForm)}
              >
                <Plus size={14} /> Log decision
              </button>
            </div>

            {showDecForm && (
              <form className="card-quiet stack-sm" onSubmit={handleAddDecision}>
                <div className="stat-grid">
                  <input
                    className="input"
                    placeholder="Decision (e.g. Rent vs buy evaluation)"
                    value={decTitle}
                    onChange={(e) => setDecTitle(e.target.value)}
                    required
                  />
                  <input
                    type="number"
                    min={0}
                    className="input"
                    placeholder={`Amount (${sym}, optional)`}
                    value={decAmount}
                    onChange={(e) => setDecAmount(e.target.value)}
                  />
                </div>
                <textarea
                  className="textarea"
                  style={{ minHeight: 68 }}
                  placeholder="Why did you make this choice? What assumptions are you making?"
                  value={decReason}
                  onChange={(e) => setDecReason(e.target.value)}
                  required
                />
                <div className="row">
                  <button type="submit" className="btn btn-primary btn-sm">
                    Save decision
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => setShowDecForm(false)}
                  >
                    Cancel
                  </button>
                </div>
              </form>
            )}

            {fin.decisions.length === 0 ? (
              <p className="text-sm text-muted">
                Record big money choices here so your future self can learn from how you thought.
              </p>
            ) : (
              fin.decisions.map((dec) =>
                editingDecId === dec.id ? (
                  <div key={dec.id} className="card-quiet stack-sm">
                    <div className="stat-grid">
                      <input
                        className="input"
                        value={edDecTitle}
                        onChange={(e) => setEdDecTitle(e.target.value)}
                        placeholder="Decision title"
                      />
                      <input
                        type="number"
                        min={0}
                        className="input"
                        value={edDecAmount}
                        onChange={(e) => setEdDecAmount(e.target.value)}
                        placeholder={`Amount (${sym}, opt.)`}
                      />
                    </div>
                    <textarea
                      className="textarea"
                      style={{ minHeight: 62 }}
                      value={edDecReason}
                      onChange={(e) => setEdDecReason(e.target.value)}
                      placeholder="Reasoning"
                    />
                    <input
                      className="input"
                      value={edDecOutcome}
                      onChange={(e) => setEdDecOutcome(e.target.value)}
                      placeholder="Outcome / lesson (optional)"
                    />
                    <div className="row">
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        onClick={() => handleUpdateDecision(dec.id)}
                      >
                        Save
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => setEditingDecId(null)}
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  <article
                    key={dec.id}
                    className="stack-sm"
                    style={{
                      padding: '12px 14px',
                      borderRadius: 'var(--radius-sm)',
                      border: '1px solid var(--border)',
                    }}
                  >
                    <div className="row-between" style={{ flexWrap: 'wrap' }}>
                      <div>
                        <span style={{ fontWeight: 600 }}>{dec.title}</span>
                        {dec.amount ? (
                          <span className="text-sm text-muted"> · {fmt(dec.amount)}</span>
                        ) : null}
                        <p className="text-xs text-muted">{formatShortDate(dec.createdAt)}</p>
                      </div>
                      <div className="row" style={{ gap: 2 }}>
                        <button
                          type="button"
                          className="icon-btn"
                          style={{ width: 28, height: 28 }}
                          aria-label="Edit decision"
                          title="Edit decision"
                          onClick={() => {
                            setEditingDecId(dec.id);
                            setEdDecTitle(dec.title);
                            setEdDecAmount(dec.amount !== undefined ? String(dec.amount) : '');
                            setEdDecReason(dec.reasoning);
                            setEdDecOutcome(dec.outcome ?? '');
                          }}
                        >
                          <Edit3 size={13} />
                        </button>
                        <button
                          type="button"
                          className="icon-btn"
                          style={{ width: 28, height: 28 }}
                          aria-label="Delete decision"
                          onClick={() =>
                            updateFinance((prev) => ({
                              ...prev,
                              decisions: prev.decisions.filter((item) => item.id !== dec.id),
                            }))
                          }
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>
                    <p className="text-sm text-secondary">{dec.reasoning}</p>
                    {dec.outcome ? (
                      <p className="text-xs text-muted">
                        <strong>Outcome:</strong> {dec.outcome}
                      </p>
                    ) : null}

                    {editingOutcomeId === dec.id ? (
                      <div className="row" style={{ flexWrap: 'wrap' }}>
                        <input
                          className="input"
                          style={{ flex: 1, minWidth: 180 }}
                          placeholder="What happened later? What did you learn?"
                          value={outcomeDraft}
                          onChange={(e) => setOutcomeDraft(e.target.value)}
                        />
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          onClick={() => handleSaveOutcome(dec.id)}
                        >
                          Save
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => setEditingOutcomeId(null)}
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <div>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => {
                            setEditingOutcomeId(dec.id);
                          setOutcomeDraft(dec.outcome ?? '');
                        }}
                      >
                        {dec.outcome ? 'Update outcome' : 'Add outcome later'}
                      </button>
                    </div>
                  )}
                  </article>
                )
              )
            )}
          </section>
        </>
      )}
    </div>
  );
}
