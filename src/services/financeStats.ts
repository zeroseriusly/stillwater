import type {
  AssetCategory,
  CreditCardItem,
  DebtRepaymentType,
  DebtScheduleType,
  FinanceAccount,
  FinanceData,
  FinanceDebt,
  FinanceLevel,
  InterestRateBasis,
  RecurringBill,
} from '../types/models';

export type FinancePillar = 'Abled' | 'Safe' | 'Successful';

export interface FinanceStageCheck {
  id: string;
  pillar: FinancePillar;
  label: string;
  detail: string;
  met: boolean;
}

export interface FinanceStageSummary {
  earnedStage: FinanceLevel;
  qualifiedStage2: boolean;
  qualifiedStage3: boolean;
  stage1Checks: FinanceStageCheck[];
  stage2Checks: FinanceStageCheck[];
  emiPct: number;
  toxicThreshold: number;
  toxicDebts: FinanceDebt[];
  coreShieldComplete: boolean;
  hasGrowthAccount: boolean;
}

export const STAGE_META: Record<
  FinanceLevel,
  { short: string; title: string; promise: string }
> = {
  stage1: {
    short: 'Stage 1',
    title: 'Stage 1 · Foundation',
    promise: 'See money clearly, protect against tiny shocks, and build early momentum.',
  },
  stage2: {
    short: 'Stage 2',
    title: 'Stage 2 · Stability',
    promise: 'Stay steady through real shocks while your surplus begins compounding.',
  },
  stage3: {
    short: 'Stage 3',
    title: 'Stage 3 · Mastery',
    promise: 'Steer complex choices calmly and let compounding fund the life you choose.',
  },
};

export const ASSET_CATEGORY_META: Record<
  AssetCategory,
  { label: string; color: string; bucket: 'core' | 'satellite' }
> = {
  cash: { label: 'Cash & Bank', color: '#4F6D5A', bucket: 'core' },
  fixed_deposit: { label: 'Fixed Deposits', color: '#5B6B7C', bucket: 'core' },
  index_funds: { label: 'Index / Mutual Funds', color: '#B67B43', bucket: 'core' },
  real_estate: { label: 'Real Estate', color: '#A1685E', bucket: 'core' },
  stocks: { label: 'Stocks', color: '#736582', bucket: 'satellite' },
  business: { label: 'Business', color: '#4D7378', bucket: 'satellite' },
  other: { label: 'Gold / Other', color: '#8A846E', bucket: 'satellite' },
};

export function computeCashFlow(finance: FinanceData) {
  const income = Math.max(0, Number(finance.monthlyIncome) || 0);
  const manualNeeds = Math.max(0, Number(finance.monthlyNeeds) || 0);
  const manualWants = Math.max(0, Number(finance.monthlyWants) || 0);
  const includeTracked = finance.includeBillsAndDebtsInCashFlow !== false;

  const bills = computeMonthlyBills(finance);
  const nw = computeNetWorth(finance);

  const essentialBills = includeTracked ? Math.round(bills.essentialMonthly) : 0;
  const optionalBills = includeTracked ? Math.round(bills.optionalMonthly) : 0;
  const trackedDebts = includeTracked ? Math.round(nw.monthlyDebtPayments) : 0;
  const trackedCardSpend = includeTracked
    ? (finance.creditCards ?? []).reduce(
        (sum, c) =>
          sum + computeCreditCardCashFlowImpact(c, finance.bills, finance.debts).netCashFlowAmount,
        0
      )
    : 0;

  const needs = manualNeeds + essentialBills + trackedDebts;
  const wants = manualWants + optionalBills + trackedCardSpend;
  const totalOut = needs + wants;
  const leftover = income - totalOut;
  const savingsRatePct = income > 0 ? Math.round((leftover / income) * 100) : 0;

  return {
    income,
    manualNeeds,
    manualWants,
    essentialBills,
    optionalBills,
    trackedDebts,
    trackedCardSpend,
    includeTracked,
    needs,
    wants,
    totalOut,
    leftover,
    savingsRatePct,
  };
}

export function computeEmergencyFund(finance: FinanceData) {
  const accountsFlagged = finance.accounts
    .filter((a) => a.isEmergencyFund)
    .reduce((sum, a) => sum + (Number(a.balance) || 0), 0);
  const current =
    finance.emergencyFundCurrent > 0 ? finance.emergencyFundCurrent : accountsFlagged;
  const targetMonths = Math.max(1, Number(finance.emergencyFundTargetMonths) || 6);
  const cf = computeCashFlow(finance);
  const monthlyBase = cf.needs > 0 ? cf.needs : Math.max(0, cf.needs + cf.wants);
  const targetAmount = monthlyBase * targetMonths;
  const monthsCovered = monthlyBase > 0 ? current / monthlyBase : 0;
  const progressPct =
    targetAmount > 0 ? Math.min(100, Math.round((current / targetAmount) * 100)) : 0;

  return { current, monthlyBase, targetMonths, targetAmount, monthsCovered, progressPct };
}

export function getEffectiveAnnualRate(
  debt: Pick<FinanceDebt, 'interestRate' | 'interestRateBasis' | 'scheduleType' | 'cycleDays'>
): number {
  const rate = Number(debt.interestRate);
  if (!Number.isFinite(rate) || rate <= 0) return 0;
  const basis: InterestRateBasis = debt.interestRateBasis ?? 'annual';
  if (basis === 'daily') {
    return Number((rate * 365).toFixed(2));
  }
  if (basis === 'monthly') {
    const multiplier = debt.scheduleType === 'every_n_days' ? 365 / 30 : 12;
    return Number((rate * multiplier).toFixed(2));
  }
  return Number(rate.toFixed(2));
}

export function computeDebtCycleInfo(debt: FinanceDebt) {
  const repaymentType: DebtRepaymentType = debt.repaymentType ?? 'fixed_emi';
  const scheduleType: DebtScheduleType = debt.scheduleType ?? 'monthly';
  const cycleDays = Math.max(1, Math.round(Number(debt.cycleDays) || 30));
  const rateBasis: InterestRateBasis = debt.interestRateBasis ?? 'annual';
  const rawRate =
    debt.interestRate !== undefined && Number.isFinite(Number(debt.interestRate))
      ? Math.max(0, Number(debt.interestRate))
      : undefined;
  const balance = Math.max(0, Number(debt.balance) || 0);
  const effectiveApr = getEffectiveAnnualRate(debt);

  let cyclePayment = Math.max(0, Number(debt.monthlyPayment) || 0);
  if (repaymentType === 'flexible_principal' && rawRate !== undefined && rawRate > 0) {
    const frac = rawRate / 100;
    if (rateBasis === 'daily') {
      cyclePayment =
        scheduleType === 'every_n_days' ? balance * frac * cycleDays : balance * frac * (365 / 12);
    } else if (rateBasis === 'monthly') {
      cyclePayment =
        scheduleType === 'every_n_days' ? balance * frac * (cycleDays / 30) : balance * frac;
    } else {
      cyclePayment =
        scheduleType === 'every_n_days' ? balance * frac * (cycleDays / 365) : (balance * frac) / 12;
    }
  }

  const monthlyEquivalentPayment =
    scheduleType === 'every_n_days' ? cyclePayment * (365 / 12 / cycleDays) : cyclePayment;

  const cycleLabel = scheduleType === 'every_n_days' ? `every ${cycleDays} days` : '/mo';

  let rateLabel = 'No interest entered';
  if (rawRate !== undefined) {
    if (rateBasis === 'daily') {
      rateLabel = `${rawRate}%/day (≈${effectiveApr}% APR)`;
    } else if (rateBasis === 'monthly') {
      rateLabel = `${rawRate}%/mo (≈${effectiveApr}% APR)`;
    } else {
      rateLabel = `${rawRate}%/yr`;
    }
  }

  return {
    repaymentType,
    scheduleType,
    cycleDays,
    rateBasis,
    effectiveApr,
    cyclePayment,
    monthlyEquivalentPayment,
    cycleLabel,
    rateLabel,
  };
}

function getLocalTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function advanceDueDate(
  isoDate: string | undefined,
  scheduleType: DebtScheduleType,
  cycleDays = 30
): string {
  const validMatch = isoDate ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate.trim()) : null;
  const baseStr = validMatch ? isoDate!.trim() : getLocalTodayIso();
  const [y, m, d] = baseStr.split('-').map(Number);

  if (scheduleType === 'every_n_days') {
    const dt = new Date(Date.UTC(y, m - 1, d));
    dt.setUTCDate(dt.getUTCDate() + Math.max(1, Math.round(cycleDays)));
    return dt.toISOString().slice(0, 10);
  }

  // Calendar monthly: clamp day to last day of target month (e.g. Jan 31 -> Feb 28)
  const targetYear = m === 12 ? y + 1 : y;
  const targetMonthIndex = m === 12 ? 0 : m;
  const daysInTargetMonth = new Date(Date.UTC(targetYear, targetMonthIndex + 1, 0)).getUTCDate();
  const clampedDay = Math.min(d, daysInTargetMonth);
  const dt = new Date(Date.UTC(targetYear, targetMonthIndex, clampedDay));
  return dt.toISOString().slice(0, 10);
}

export function daysUntilDate(isoDate?: string, referenceDate?: Date): number | null {
  if (!isoDate) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate.trim());
  if (!match) return null;
  const [, ys, ms, ds] = match;
  const targetUtc = Date.UTC(Number(ys), Number(ms) - 1, Number(ds));
  const ref = referenceDate ?? new Date();
  const todayUtc = Date.UTC(ref.getFullYear(), ref.getMonth(), ref.getDate());
  return Math.round((targetUtc - todayUtc) / (1000 * 60 * 60 * 24));
}

function clampIsoDateForMonth(year: number, monthIndex: number, day: number): string {
  const normalizedYear = year + Math.floor(monthIndex / 12);
  const normalizedMonth = ((monthIndex % 12) + 12) % 12;
  const lastDay = new Date(Date.UTC(normalizedYear, normalizedMonth + 1, 0)).getUTCDate();
  const clamped = Math.min(Math.max(1, Math.round(day)), lastDay);
  return new Date(Date.UTC(normalizedYear, normalizedMonth, clamped)).toISOString().slice(0, 10);
}

export function getCreditCardNextDates(
  card: Pick<CreditCardItem, 'statementDay' | 'dueDay' | 'billPaid'>,
  referenceDate: Date = new Date()
) {
  const y = referenceDate.getFullYear();
  const m = referenceDate.getMonth();
  const d = referenceDate.getDate();

  const stmtDay = Math.min(31, Math.max(1, Math.round(Number(card.statementDay) || 1)));
  const dueDay = Math.min(31, Math.max(1, Math.round(Number(card.dueDay) || 1)));
  const thisMonthLastDay = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();

  const clampedStmtToday = Math.min(stmtDay, thisMonthLastDay);
  const isStatementDayToday = d === clampedStmtToday;
  const nextStatementDate =
    d <= clampedStmtToday
      ? clampIsoDateForMonth(y, m, stmtDay)
      : clampIsoDateForMonth(y, m + 1, stmtDay);

  const clampedDueToday = Math.min(dueDay, thisMonthLastDay);
  const nextDueDate = card.billPaid
    ? clampIsoDateForMonth(y, m + 1, dueDay)
    : d <= clampedDueToday
      ? clampIsoDateForMonth(y, m, dueDay)
      : clampIsoDateForMonth(y, m + 1, dueDay);

  return {
    nextStatementDate,
    nextDueDate,
    isStatementDayToday,
    daysUntilStatement: daysUntilDate(nextStatementDate, referenceDate) ?? 0,
    daysUntilDue: daysUntilDate(nextDueDate, referenceDate) ?? 0,
  };
}

function subtractDaysIso(isoDate: string, days: number): string | undefined {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate.trim());
  if (!match) return undefined;
  const [, ys, ms, ds] = match;
  const dt = new Date(Date.UTC(Number(ys), Number(ms) - 1, Number(ds)));
  dt.setUTCDate(dt.getUTCDate() - Math.max(0, Math.round(days)));
  return dt.toISOString().slice(0, 10);
}

export function getCreditCardStatementWindow(
  statementDay: number,
  referenceDate: Date = new Date()
) {
  const y = referenceDate.getFullYear();
  const m = referenceDate.getMonth();
  const d = referenceDate.getDate();
  const stmtDay = Math.min(31, Math.max(1, Math.round(Number(statementDay) || 1)));
  const thisMonthLastDay = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  const clampedStmtThisMonth = Math.min(stmtDay, thisMonthLastDay);

  if (d >= clampedStmtThisMonth) {
    return {
      previousStatementDate: clampIsoDateForMonth(y, m - 1, stmtDay),
      latestStatementDate: clampIsoDateForMonth(y, m, stmtDay),
      nextStatementDate: clampIsoDateForMonth(y, m + 1, stmtDay),
    };
  }
  return {
    previousStatementDate: clampIsoDateForMonth(y, m - 2, stmtDay),
    latestStatementDate: clampIsoDateForMonth(y, m - 1, stmtDay),
    nextStatementDate: clampIsoDateForMonth(y, m, stmtDay),
  };
}

export function classifyCardChargeCycle(
  chargeDate: string | undefined,
  window: { previousStatementDate: string; latestStatementDate: string; nextStatementDate: string },
  isPeriodicCharge = false
): 'current' | 'next' {
  if (!chargeDate || !/^\d{4}-\d{2}-\d{2}$/.test(chargeDate.trim())) {
    return 'current';
  }
  const clean = chargeDate.trim();
  if (clean > window.latestStatementDate) {
    return 'next';
  }
  if (isPeriodicCharge && clean <= window.previousStatementDate) {
    return 'next';
  }
  return 'current';
}

export function computeCreditCardCashFlowImpact(
  card: CreditCardItem,
  bills: RecurringBill[],
  debts: FinanceDebt[] = [],
  referenceDate: Date = new Date()
) {
  const window = getCreditCardStatementWindow(card.statementDay, referenceDate);

  let linkedBillsCurrent = 0;
  let linkedDebtsCurrent = 0;
  let linkedNextCycle = 0;

  for (const b of bills) {
    if (!b.active || b.paidViaCardId !== card.id) continue;
    const chargeDate =
      b.frequency === 'prepaid' && b.nextDueDate
        ? subtractDaysIso(b.nextDueDate, Math.max(1, Math.round(Number(b.validityDays) || 28))) ??
          b.cardChargeDate
        : b.cardChargeDate;
    const cycle = classifyCardChargeCycle(chargeDate, window, b.frequency === 'prepaid');
    const amt = computeBillMonthlyAmount(b);
    if (cycle === 'current') {
      linkedBillsCurrent += amt;
    } else {
      linkedNextCycle += amt;
    }
  }

  for (const d of debts) {
    if ((Number(d.balance) || 0) <= 0 || d.paidViaCardId !== card.id) continue;
    const chargeDate = d.cardChargeDate
      ? d.cardChargeDate
      : d.scheduleType === 'every_n_days' && d.nextDueDate
        ? subtractDaysIso(d.nextDueDate, Math.max(1, Math.round(Number(d.cycleDays) || 30)))
        : undefined;
    const cycle = classifyCardChargeCycle(chargeDate, window, d.scheduleType === 'every_n_days');
    const amt = computeDebtCycleInfo(d).monthlyEquivalentPayment;
    if (cycle === 'current') {
      linkedDebtsCurrent += amt;
    } else {
      linkedNextCycle += amt;
    }
  }

  const linkedBillsMonthly = Math.round(linkedBillsCurrent);
  const linkedDebtsMonthly = Math.round(linkedDebtsCurrent);
  const totalLinkedCurrent = linkedBillsMonthly + linkedDebtsMonthly;
  const linkedNextCycleMonthly = Math.round(linkedNextCycle);
  const statementAmount = Math.max(0, Number(card.currentBillAmount) || 0);
  const netCashFlowAmount =
    card.cashFlowMode === 'include_in_cashflow'
      ? Math.max(0, Math.round(statementAmount - totalLinkedCurrent))
      : 0;

  return {
    statementAmount,
    linkedBillsMonthly,
    linkedDebtsMonthly,
    totalLinkedCurrent,
    linkedNextCycleMonthly,
    latestStatementDate: window.latestStatementDate,
    nextStatementDate: window.nextStatementDate,
    netCashFlowAmount,
  };
}

export function computeCardEmiDetails(input: {
  principal: number;
  tenureMonths: number;
  annualRatePct: number;
  processingFee?: number;
  gstPct?: number;
}) {
  const P = Math.max(0, Number(input.principal) || 0);
  const n = Math.max(1, Math.round(Number(input.tenureMonths) || 6));
  const annualRate = Math.max(0, Number(input.annualRatePct) || 0);
  const gstRate = Math.max(0, Number(input.gstPct) || 0) / 100;
  const r = annualRate / 100 / 12;

  const baseEmi =
    P === 0
      ? 0
      : r === 0
        ? P / n
        : (P * r * Math.pow(1 + r, n)) / (Math.pow(1 + r, n) - 1);

  const totalBaseInterest = Math.max(0, baseEmi * n - P);
  const interestGst = totalBaseInterest * gstRate;
  const avgMonthlyEmi = (P + totalBaseInterest + interestGst) / n;
  const feeWithGst = Math.max(0, Number(input.processingFee) || 0) * (1 + gstRate);
  const totalExtraCost = totalBaseInterest + interestGst + feeWithGst;

  // Solve for true effective monthly rate via bisection: PV(avgMonthlyEmi, n, m) = P - feeWithGst
  let effectiveApr = 0;
  const netProceeds = P - feeWithGst;
  if (P > 0 && totalExtraCost > 0 && netProceeds > 0) {
    let low = 0;
    let high = 0.5; // up to 600% APR upper bound
    const pvAt = (rate: number) =>
      rate === 0 ? avgMonthlyEmi * n : avgMonthlyEmi * ((1 - Math.pow(1 + rate, -n)) / rate);

    while (pvAt(high) > netProceeds && high < 5) {
      high *= 2;
    }
    for (let i = 0; i < 35; i++) {
      const mid = (low + high) / 2;
      if (pvAt(mid) > netProceeds) {
        low = mid;
      } else {
        high = mid;
      }
    }
    effectiveApr = Number((((low + high) / 2) * 12 * 100).toFixed(1));
  }

  return {
    baseEmi: Math.round(baseEmi),
    avgMonthlyEmi: Math.round(avgMonthlyEmi),
    totalBaseInterest: Math.round(totalBaseInterest),
    interestGst: Math.round(interestGst),
    feeWithGst: Math.round(feeWithGst),
    totalExtraCost: Math.round(totalExtraCost),
    effectiveApr,
  };
}

export function computeNetWorth(finance: FinanceData) {
  const totalAssets = finance.accounts.reduce((sum, a) => sum + (Number(a.balance) || 0), 0);
  const totalDebts = finance.debts.reduce((sum, d) => sum + (Number(d.balance) || 0), 0);
  const monthlyDebtPayments = finance.debts.reduce(
    (sum, d) =>
      sum + ((Number(d.balance) || 0) > 0 ? computeDebtCycleInfo(d).monthlyEquivalentPayment : 0),
    0
  );
  return {
    totalAssets,
    totalDebts,
    netWorth: totalAssets - totalDebts,
    monthlyDebtPayments,
  };
}

export function computeBillMonthlyAmount(bill: RecurringBill): number {
  const amt = Number(bill.amount) || 0;
  if (bill.frequency === 'yearly') return amt / 12;
  if (bill.frequency === 'prepaid') {
    const days = Math.max(1, Math.round(Number(bill.validityDays) || 28));
    return amt * (365 / 12 / days);
  }
  return amt;
}

export function computeMonthlyBills(finance: FinanceData) {
  let essentialMonthly = 0;
  let optionalMonthly = 0;
  for (const bill of finance.bills) {
    if (!bill.active) continue;
    const monthly = computeBillMonthlyAmount(bill);
    if (bill.essential) {
      essentialMonthly += monthly;
    } else {
      optionalMonthly += monthly;
    }
  }
  return {
    essentialMonthly,
    optionalMonthly,
    totalMonthly: essentialMonthly + optionalMonthly,
  };
}

export function computeAssetAllocation(accounts: FinanceAccount[]) {
  const total = accounts.reduce((sum, a) => sum + Math.max(0, Number(a.balance) || 0), 0);
  const map = new Map<AssetCategory, number>();
  for (const acc of accounts) {
    const val = Math.max(0, Number(acc.balance) || 0);
    if (val <= 0) continue;
    map.set(acc.category, (map.get(acc.category) ?? 0) + val);
  }
  return Array.from(map.entries())
    .map(([category, amount]) => ({
      category,
      label: ASSET_CATEGORY_META[category].label,
      color: ASSET_CATEGORY_META[category].color,
      bucket: ASSET_CATEGORY_META[category].bucket,
      amount,
      pct: total > 0 ? Math.round((amount / total) * 100) : 0,
    }))
    .sort((a, b) => b.amount - a.amount);
}

export function computeCoreVsSatellite(accounts: FinanceAccount[]) {
  let core = 0;
  let satellite = 0;
  for (const acc of accounts) {
    const val = Math.max(0, Number(acc.balance) || 0);
    if (ASSET_CATEGORY_META[acc.category].bucket === 'core') {
      core += val;
    } else {
      satellite += val;
    }
  }
  const total = core + satellite;
  return {
    core,
    satellite,
    total,
    corePct: total > 0 ? Math.round((core / total) * 100) : 0,
    satellitePct: total > 0 ? Math.round((satellite / total) * 100) : 0,
  };
}

export function orderDebtsForPayoff(
  debts: FinanceDebt[],
  method: 'avalanche' | 'snowball'
): FinanceDebt[] {
  const unpaid = debts.filter((d) => (Number(d.balance) || 0) > 0);
  return [...unpaid].sort((a, b) => {
    if (method === 'snowball') {
      return (Number(a.balance) || 0) - (Number(b.balance) || 0);
    }
    const rateDiff = getEffectiveAnnualRate(b) - getEffectiveAnnualRate(a);
    if (rateDiff !== 0) return rateDiff;
    return (Number(a.balance) || 0) - (Number(b.balance) || 0);
  });
}

export function computeFreedomRunway(finance: FinanceData) {
  const cf = computeCashFlow(finance);
  const nw = computeNetWorth(finance);
  const ef = computeEmergencyFund(finance);
  const annualNeeds = cf.needs * 12;
  const annualFull = (cf.needs + cf.wants) * 12;
  const investableAssets = Math.max(nw.totalAssets, ef.current);
  const fiMultiplier = Math.max(20, Number(finance.fiMultiplier) || 25);

  const yearsOfNeedsFunded = annualNeeds > 0 ? investableAssets / annualNeeds : 0;
  const baseFiTarget = annualNeeds * fiMultiplier;
  const fullFiTarget = annualFull * fiMultiplier;

  return {
    annualNeeds,
    annualFull,
    investableAssets,
    yearsOfNeedsFunded,
    fiMultiplier,
    baseFiTarget,
    baseFiPct: baseFiTarget > 0 ? Math.min(100, Math.round((investableAssets / baseFiTarget) * 100)) : 0,
    fullFiTarget,
    fullFiPct: fullFiTarget > 0 ? Math.min(100, Math.round((investableAssets / fullFiTarget) * 100)) : 0,
  };
}

/**
 * Pure 3-Stage × 3-Pillar qualification engine (Abled · Safe · Successful):
 * Every stage develops all three pillars together and raises the bar step by step.
 */
export function computeFinanceStage(
  finance: FinanceData,
  activeFinanceGoalsCount = 0
): FinanceStageSummary {
  const cf = computeCashFlow(finance);
  const ef = computeEmergencyFund(finance);
  const nw = computeNetWorth(finance);

  const toxicThreshold =
    Number.isFinite(finance.toxicAprThreshold) && finance.toxicAprThreshold > 0
      ? finance.toxicAprThreshold
      : 17;

  const toxicDebts = finance.debts.filter(
    (d) => (Number(d.balance) || 0) > 0 && getEffectiveAnnualRate(d) > toxicThreshold
  );
  const emiPct = cf.income > 0 ? Math.round((nw.monthlyDebtPayments / cf.income) * 100) : 0;

  const protection = finance.protection ?? {
    healthInsurance: false,
    termLifeStatus: 'needed',
    nomineesUpdated: false,
    emergencyDocsReady: false,
  };
  const coreShieldComplete =
    Boolean(protection.healthInsurance) &&
    protection.termLifeStatus !== 'needed' &&
    Boolean(protection.nomineesUpdated);

  const hasGrowthAccount = finance.accounts.some(
    (a) => a.category !== 'cash' && (Number(a.balance) || 0) > 0
  );

  const debtsVisible = finance.debts.length > 0 || Boolean(finance.noDebtsConfirmed);

  // Stage 1 → Stage 2 (4 checks spanning Abled, Safe, Successful)
  const stage1Checks: FinanceStageCheck[] = [
    {
      id: 'cash_flow_positive',
      pillar: 'Abled',
      label: 'Income & Needs recorded, spending less than you earn',
      detail:
        cf.income <= 0 || cf.needs <= 0
          ? 'Enter income & needs below'
          : cf.leftover > 0
            ? `Positive (${cf.savingsRatePct}% leftover)`
            : 'Needs + Wants meet or exceed income',
      met: cf.income > 0 && cf.needs > 0 && cf.leftover > 0,
    },
    {
      id: 'debts_visible',
      pillar: 'Safe',
      label: 'All debts listed (or confirmed debt-free)',
      detail:
        finance.debts.length > 0
          ? `${finance.debts.length} listed`
          : finance.noDebtsConfirmed
            ? 'Confirmed debt-free'
            : 'List debts or tick "no debts"',
      met: debtsVisible,
    },
    {
      id: 'starter_buffer',
      pillar: 'Safe',
      label: 'Starter safety buffer (1+ month of Needs)',
      detail:
        ef.monthlyBase <= 0
          ? 'Enter monthly needs first'
          : `${ef.monthsCovered.toFixed(1)} / 1.0 mo covered`,
      met: ef.monthlyBase > 0 && ef.monthsCovered >= 1,
    },
    {
      id: 'early_momentum',
      pillar: 'Successful',
      label: 'Early momentum (≥10% savings rate or 1 Financial Goal)',
      detail:
        cf.income > 0 && cf.savingsRatePct >= 10
          ? `${cf.savingsRatePct}% savings rate`
          : activeFinanceGoalsCount >= 1
            ? `${activeFinanceGoalsCount} active goal`
            : 'Save ≥10% or add 1 goal',
      met: (cf.income > 0 && cf.savingsRatePct >= 10) || activeFinanceGoalsCount >= 1,
    },
  ];

  // Stage 2 → Stage 3 (4 checks spanning Abled, Safe, Successful)
  const stage2Checks: FinanceStageCheck[] = [
    {
      id: 'snapshot_and_emi',
      pillar: 'Abled',
      label: '1+ Net Worth Snapshot saved & EMIs ≤30% of income',
      detail:
        finance.snapshots.length < 1
          ? 'Save a snapshot in Stage 2'
          : cf.income > 0 && emiPct > 30
            ? `EMIs are ${emiPct}% (aim ≤30%)`
            : `${finance.snapshots.length} saved · EMIs ${emiPct}%`,
      met: finance.snapshots.length >= 1 && (cf.income === 0 || emiPct <= 30),
    },
    {
      id: 'full_fortress',
      pillar: 'Safe',
      label: `Full Emergency Fortress (${ef.targetMonths} months of Needs)`,
      detail:
        ef.monthlyBase <= 0
          ? 'Enter monthly needs first'
          : `${ef.monthsCovered.toFixed(1)} / ${ef.targetMonths}.0 mo covered`,
      met: ef.monthlyBase > 0 && ef.monthsCovered >= ef.targetMonths,
    },
    {
      id: 'toxic_debt_and_shield',
      pillar: 'Safe',
      label: `Zero unpaid debt >${toxicThreshold}% APR & core Protection Shield done`,
      detail:
        toxicDebts.length > 0
          ? `${toxicDebts.length} debt${toxicDebts.length === 1 ? '' : 's'} >${toxicThreshold}% APR`
          : coreShieldComplete
            ? 'Clear & protected'
            : 'Finish Health, Term & Nominees',
      met: toxicDebts.length === 0 && coreShieldComplete,
    },
    {
      id: 'compounding_habit',
      pillar: 'Successful',
      label: '≥15% savings rate & 1+ growth/investment account',
      detail:
        cf.income <= 0 || cf.savingsRatePct < 15
          ? `Savings rate ${cf.savingsRatePct}% (aim ≥15%)`
          : hasGrowthAccount
            ? `${cf.savingsRatePct}% saved · investing`
            : 'Add 1 non-cash account in Stage 2',
      met: cf.income > 0 && cf.savingsRatePct >= 15 && hasGrowthAccount,
    },
  ];

  const qualifiedStage2 = stage1Checks.every((c) => c.met);
  const qualifiedStage3 = qualifiedStage2 && stage2Checks.every((c) => c.met);
  const earnedStage: FinanceLevel = qualifiedStage3
    ? 'stage3'
    : qualifiedStage2
      ? 'stage2'
      : 'stage1';

  return {
    earnedStage,
    qualifiedStage2,
    qualifiedStage3,
    stage1Checks,
    stage2Checks,
    emiPct,
    toxicThreshold,
    toxicDebts,
    coreShieldComplete,
    hasGrowthAccount,
  };
}
