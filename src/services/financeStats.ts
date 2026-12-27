import type {
  AssetCategory,
  FinanceAccount,
  FinanceData,
  FinanceDebt,
  FinanceLevel,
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
  const needs = Math.max(0, Number(finance.monthlyNeeds) || 0);
  const wants = Math.max(0, Number(finance.monthlyWants) || 0);
  const totalOut = needs + wants;
  const leftover = income - totalOut;
  const savingsRatePct = income > 0 ? Math.round((leftover / income) * 100) : 0;

  return { income, needs, wants, totalOut, leftover, savingsRatePct };
}

export function computeEmergencyFund(finance: FinanceData) {
  const accountsFlagged = finance.accounts
    .filter((a) => a.isEmergencyFund)
    .reduce((sum, a) => sum + (Number(a.balance) || 0), 0);
  const current =
    finance.emergencyFundCurrent > 0 ? finance.emergencyFundCurrent : accountsFlagged;
  const targetMonths = Math.max(1, Number(finance.emergencyFundTargetMonths) || 6);
  const monthlyBase =
    finance.monthlyNeeds > 0
      ? finance.monthlyNeeds
      : Math.max(0, finance.monthlyNeeds + finance.monthlyWants);
  const targetAmount = monthlyBase * targetMonths;
  const monthsCovered = monthlyBase > 0 ? current / monthlyBase : 0;
  const progressPct =
    targetAmount > 0 ? Math.min(100, Math.round((current / targetAmount) * 100)) : 0;

  return { current, monthlyBase, targetMonths, targetAmount, monthsCovered, progressPct };
}

export function computeNetWorth(finance: FinanceData) {
  const totalAssets = finance.accounts.reduce((sum, a) => sum + (Number(a.balance) || 0), 0);
  const totalDebts = finance.debts.reduce((sum, d) => sum + (Number(d.balance) || 0), 0);
  const monthlyDebtPayments = finance.debts.reduce(
    (sum, d) => sum + (Number(d.monthlyPayment) || 0),
    0
  );
  return {
    totalAssets,
    totalDebts,
    netWorth: totalAssets - totalDebts,
    monthlyDebtPayments,
  };
}

export function computeMonthlyBills(finance: FinanceData) {
  let essentialMonthly = 0;
  let optionalMonthly = 0;
  for (const bill of finance.bills) {
    if (!bill.active) continue;
    const monthly =
      bill.frequency === 'yearly' ? (Number(bill.amount) || 0) / 12 : Number(bill.amount) || 0;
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
    const rateDiff = (Number(b.interestRate) || 0) - (Number(a.interestRate) || 0);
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
    (d) => (Number(d.balance) || 0) > 0 && (Number(d.interestRate) || 0) > toxicThreshold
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
