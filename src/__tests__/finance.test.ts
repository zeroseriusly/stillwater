import { describe, expect, it } from 'vitest';
import {
  advanceDueDate,
  computeAssetAllocation,
  computeBillMonthlyAmount,
  computeCardEmiDetails,
  computeCashFlow,
  computeCoreVsSatellite,
  computeCreditCardCashFlowImpact,
  computeDebtCycleInfo,
  computeEmergencyFund,
  computeFinanceStage,
  computeFreedomRunway,
  computeMonthlyBills,
  computeNetWorth,
  daysUntilDate,
  getCreditCardNextDates,
  getCreditCardStatementWindow,
  getEffectiveAnnualRate,
  orderDebtsForPayoff,
} from '../services/financeStats';
import { parseProposals } from '../services/proposalParser';
import { mergePayloads, sanitizeFinanceData } from '../storage/db';
import {
  DEFAULT_FINANCE_DATA,
  DEFAULT_SETTINGS,
  type FinanceData,
  type StillwaterData,
} from '../types/models';
import { formatMoney } from '../utils/currency';

function makeFinance(overrides: Partial<FinanceData> = {}): FinanceData {
  return {
    ...DEFAULT_FINANCE_DATA,
    protection: { ...DEFAULT_FINANCE_DATA.protection },
    ...overrides,
  };
}

describe('finance 3-stage x 3-pillar strategist engine', () => {
  it('computes cash flow leftover and savings rate', () => {
    const cf = computeCashFlow(
      makeFinance({ monthlyIncome: 50000, monthlyNeeds: 25000, monthlyWants: 10000 })
    );
    expect(cf.totalOut).toBe(35000);
    expect(cf.leftover).toBe(15000);
    expect(cf.savingsRatePct).toBe(30);
  });

  it('computes emergency fund months covered and falls back to flagged accounts', () => {
    const ef = computeEmergencyFund(
      makeFinance({
        monthlyNeeds: 20000,
        emergencyFundCurrent: 0,
        emergencyFundTargetMonths: 6,
        accounts: [
          {
            id: 'a1',
            name: 'Savings',
            category: 'cash',
            balance: 60000,
            isEmergencyFund: true,
            updatedAt: '2026-01-01T00:00:00.000Z',
          },
        ],
      })
    );
    expect(ef.current).toBe(60000);
    expect(ef.monthsCovered).toBe(3);
    expect(ef.targetAmount).toBe(120000);
    expect(ef.progressPct).toBe(50);
  });

  it('computes recurring bills converting yearly to monthly and skipping paused ones', () => {
    const bills = computeMonthlyBills(
      makeFinance({
        bills: [
          {
            id: 'b1',
            name: 'Internet',
            amount: 1000,
            frequency: 'monthly',
            essential: true,
            active: true,
            updatedAt: '2026-01-01T00:00:00.000Z',
          },
          {
            id: 'b2',
            name: 'Annual App',
            amount: 1200,
            frequency: 'yearly',
            essential: false,
            active: true,
            updatedAt: '2026-01-01T00:00:00.000Z',
          },
          {
            id: 'b3',
            name: 'Paused Gym',
            amount: 2000,
            frequency: 'monthly',
            essential: false,
            active: false,
            updatedAt: '2026-01-01T00:00:00.000Z',
          },
        ],
      })
    );
    expect(bills.essentialMonthly).toBe(1000);
    expect(bills.optionalMonthly).toBe(100);
    expect(bills.totalMonthly).toBe(1100);
  });

  it('computes asset allocation, core vs satellite, and currency formatting', () => {
    const accounts = [
      {
        id: 'a1',
        name: 'Bank',
        category: 'cash' as const,
        balance: 25000,
        isEmergencyFund: true,
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
      {
        id: 'a2',
        name: 'Index',
        category: 'index_funds' as const,
        balance: 55000,
        isEmergencyFund: false,
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
      {
        id: 'a3',
        name: 'Individual Stocks',
        category: 'stocks' as const,
        balance: 20000,
        isEmergencyFund: false,
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
    ];
    const alloc = computeAssetAllocation(accounts);
    expect(alloc[0].category).toBe('index_funds');
    expect(alloc[0].pct).toBe(55);

    const cs = computeCoreVsSatellite(accounts);
    expect(cs.corePct).toBe(80);
    expect(cs.satellitePct).toBe(20);

    expect(formatMoney(100000, 'INR')).toContain('1,00,000');
    expect(formatMoney(1000, 'USD')).toContain('$1,000');
  });

  it('orders debts for Avalanche and Snowball payoff strategies', () => {
    const debts = [
      { id: 'd1', name: 'Small Low APR', balance: 15000, monthlyPayment: 1000, interestRate: 10, updatedAt: '' },
      { id: 'd2', name: 'Big High APR', balance: 80000, monthlyPayment: 4000, interestRate: 24, updatedAt: '' },
    ];
    expect(orderDebtsForPayoff(debts, 'avalanche').map((d) => d.id)).toEqual(['d2', 'd1']);
    expect(orderDebtsForPayoff(debts, 'snowball').map((d) => d.id)).toEqual(['d1', 'd2']);
  });

  it('computes Freedom Runway & FI Horizon targets', () => {
    const runway = computeFreedomRunway(
      makeFinance({
        monthlyNeeds: 20000,
        monthlyWants: 10000,
        fiMultiplier: 25,
        accounts: [
          {
            id: 'a1',
            name: 'Index',
            category: 'index_funds',
            balance: 480000,
            isEmergencyFund: false,
            updatedAt: '',
          },
        ],
      })
    );
    expect(runway.yearsOfNeedsFunded).toBeCloseTo(2.0);
    expect(runway.baseFiTarget).toBe(6000000);
    expect(runway.baseFiPct).toBe(8);
    expect(runway.fullFiTarget).toBe(9000000);
  });

  it('migrates legacy basic/intermediate/advanced levels with zero data loss', () => {
    expect(sanitizeFinanceData({ level: 'basic' }).level).toBe('stage1');
    expect(sanitizeFinanceData({ level: 'intermediate' }).level).toBe('stage2');
    expect(sanitizeFinanceData({ level: 'advanced' }).level).toBe('stage3');
    expect(sanitizeFinanceData({}).toxicAprThreshold).toBe(17);

    const local: StillwaterData = {
      lifeAreas: [],
      principles: [],
      goals: [],
      entries: [],
      reflections: [],
      settings: { ...DEFAULT_SETTINGS },
      finance: makeFinance({
        updatedAt: '2026-12-05T00:00:00.000Z',
        monthlyIncome: 60000,
        bills: [
          {
            id: 'bill_local',
            name: 'Internet',
            amount: 900,
            frequency: 'monthly',
            essential: true,
            active: true,
            updatedAt: '2026-12-05T00:00:00.000Z',
          },
        ],
      }),
    };

    const remoteOld = {
      lifeAreas: [],
      principles: [],
      goals: [],
      entries: [],
      reflections: [],
      settings: { ...DEFAULT_SETTINGS },
      finance: undefined as unknown as FinanceData,
    } as StillwaterData;

    const merged = mergePayloads(local, remoteOld);
    expect(merged.finance.monthlyIncome).toBe(60000);
    expect(merged.finance.bills).toHaveLength(1);
    expect(merged.finance.level).toBe('stage1');
  });

  it('parses all finance AI proposal types including update_protection_shield', () => {
    const raw = `Updated your finance picture!

\`\`\`stillwater-proposals
[
  { "type": "update_finance_cashflow", "summary": "Update cash flow", "payload": { "monthlyIncome": 60000, "monthlyNeeds": 28000 } },
  { "type": "update_protection_shield", "summary": "Mark health insurance active", "payload": { "healthInsurance": true, "termLifeStatus": "no_dependents" } },
  { "type": "add_finance_account", "summary": "Add Savings ₹1,00,000", "payload": { "name": "Savings", "category": "cash", "balance": 100000 } },
  { "type": "add_finance_debt", "summary": "Add Loan ₹50,000", "payload": { "name": "Loan", "balance": 50000, "monthlyPayment": 5000 } },
  { "type": "add_recurring_bill", "summary": "Add Music App ₹199/mo", "payload": { "name": "Music App", "amount": 199, "frequency": "monthly", "essential": false } },
  { "type": "log_finance_decision", "summary": "Bought refurbished laptop", "payload": { "title": "Refurbished laptop", "amount": 35000, "reasoning": "Needed for work without taking debt." } }
]
\`\`\``;

    const { cleanText, proposals } = parseProposals(raw);
    expect(cleanText).toBe('Updated your finance picture!');
    expect(proposals.map((p) => p.type)).toEqual([
      'update_finance_cashflow',
      'update_protection_shield',
      'add_finance_account',
      'add_finance_debt',
      'add_recurring_bill',
      'log_finance_decision',
    ]);
  });

  it('qualifies Stage 1 -> Stage 2 -> Stage 3 across all 3 pillars with >17% APR default cutoff', () => {
    // Empty -> Stage 1
    expect(computeFinanceStage(makeFinance()).earnedStage).toBe('stage1');

    // Stage 1 met (Abled positive cash flow + Safe debts confirmed + Safe 1+ mo buffer + Successful >=10% saved)
    const s2 = computeFinanceStage(
      makeFinance({
        monthlyIncome: 50000,
        monthlyNeeds: 25000,
        monthlyWants: 10000,
        emergencyFundCurrent: 30000,
        noDebtsConfirmed: true,
      })
    );
    expect(s2.earnedStage).toBe('stage2');
    expect(s2.qualifiedStage2).toBe(true);
    expect(s2.qualifiedStage3).toBe(false);

    // Loan at 15% APR passes default 17% cutoff!
    // Monthly needs = 25000 manual + 4000 mandatory debt = 29000 => 6mo fortress = 174000
    const okMarketLoan = computeFinanceStage(
      makeFinance({
        monthlyIncome: 50000,
        monthlyNeeds: 25000,
        monthlyWants: 10000,
        emergencyFundCurrent: 174000,
        emergencyFundTargetMonths: 6,
        toxicAprThreshold: 17,
        protection: {
          healthInsurance: true,
          termLifeStatus: 'no_dependents',
          nomineesUpdated: true,
          emergencyDocsReady: false,
        },
        snapshots: [
          { id: 's1', assets: 250000, debts: 50000, netWorth: 200000, note: '', createdAt: '', updatedAt: '' },
        ],
        debts: [
          { id: 'd1', name: 'Market loan', balance: 50000, monthlyPayment: 4000, interestRate: 15, updatedAt: '' },
        ],
        accounts: [
          { id: 'a1', name: 'Index Fund', category: 'index_funds', balance: 100000, isEmergencyFund: false, updatedAt: '' },
        ],
      })
    );
    expect(okMarketLoan.toxicDebts).toHaveLength(0);
    expect(okMarketLoan.earnedStage).toBe('stage3');

    // Loan at 18% APR blocks Stage 3!
    const blockedByToxicDebt = computeFinanceStage(
      makeFinance({
        monthlyIncome: 50000,
        monthlyNeeds: 25000,
        monthlyWants: 10000,
        emergencyFundCurrent: 150000,
        emergencyFundTargetMonths: 6,
        toxicAprThreshold: 17,
        protection: {
          healthInsurance: true,
          termLifeStatus: 'no_dependents',
          nomineesUpdated: true,
          emergencyDocsReady: false,
        },
        snapshots: [
          { id: 's1', assets: 250000, debts: 50000, netWorth: 200000, note: '', createdAt: '', updatedAt: '' },
        ],
        debts: [
          { id: 'd1', name: 'Card loan', balance: 50000, monthlyPayment: 4000, interestRate: 18, updatedAt: '' },
        ],
        accounts: [
          { id: 'a1', name: 'Index Fund', category: 'index_funds', balance: 100000, isEmergencyFund: false, updatedAt: '' },
        ],
      })
    );
    expect(blockedByToxicDebt.toxicDebts).toHaveLength(1);
    expect(blockedByToxicDebt.earnedStage).toBe('stage2');
  });

  it('computes effective APR for annual, monthly, and daily rate bases', () => {
    expect(getEffectiveAnnualRate({ interestRate: 14, interestRateBasis: 'annual' })).toBe(14);
    expect(
      getEffectiveAnnualRate({
        interestRate: 1.5,
        interestRateBasis: 'monthly',
        scheduleType: 'monthly',
      })
    ).toBe(18);
    expect(
      getEffectiveAnnualRate({
        interestRate: 1.5,
        interestRateBasis: 'monthly',
        scheduleType: 'every_n_days',
        cycleDays: 30,
      })
    ).toBe(18.25);
    expect(
      getEffectiveAnnualRate({
        interestRate: 0.05,
        interestRateBasis: 'daily',
        scheduleType: 'every_n_days',
        cycleDays: 30,
      })
    ).toBe(18.25);
  });

  it('handles flexible principal and every-N-days loans accurately', () => {
    const monthlyBasisDebt = {
      id: 'd_flex_m',
      name: 'Flexible 30-day loan',
      balance: 100000,
      monthlyPayment: 0,
      interestRate: 1.5,
      interestRateBasis: 'monthly' as const,
      repaymentType: 'flexible_principal' as const,
      scheduleType: 'every_n_days' as const,
      cycleDays: 30,
      updatedAt: '',
    };
    const infoM = computeDebtCycleInfo(monthlyBasisDebt);
    expect(infoM.cyclePayment).toBeCloseTo(1500, 2);
    expect(infoM.effectiveApr).toBe(18.25);
    expect(infoM.monthlyEquivalentPayment).toBeCloseTo(1500 * (365 / 12 / 30), 2);
    expect(infoM.cycleLabel).toBe('every 30 days');

    const dailyBasisDebt = {
      ...monthlyBasisDebt,
      id: 'd_flex_d',
      interestRate: 0.05,
      interestRateBasis: 'daily' as const,
    };
    const infoD = computeDebtCycleInfo(dailyBasisDebt);
    expect(infoD.cyclePayment).toBeCloseTo(1500, 2);
    expect(infoD.effectiveApr).toBe(18.25);

    const biweeklyEmi = {
      id: 'd_bw',
      name: 'Biweekly loan',
      balance: 50000,
      monthlyPayment: 1400,
      interestRate: 14,
      interestRateBasis: 'annual' as const,
      repaymentType: 'fixed_emi' as const,
      scheduleType: 'every_n_days' as const,
      cycleDays: 14,
      updatedAt: '',
    };
    const infoBw = computeDebtCycleInfo(biweeklyEmi);
    expect(infoBw.cyclePayment).toBe(1400);
    expect(infoBw.monthlyEquivalentPayment).toBeCloseTo(1400 * (365 / 12 / 14), 2);

    const nw = computeNetWorth(makeFinance({ debts: [monthlyBasisDebt] }));
    expect(nw.monthlyDebtPayments).toBeCloseTo(1500 * (365 / 12 / 30), 2);

    const annual14 = {
      id: 'd_14',
      name: 'Bank Loan',
      balance: 100000,
      monthlyPayment: 3000,
      interestRate: 14,
      updatedAt: '',
    };
    expect(orderDebtsForPayoff([annual14, monthlyBasisDebt], 'avalanche').map((d) => d.id)).toEqual([
      'd_flex_m',
      'd_14',
    ]);

    const stage = computeFinanceStage(makeFinance({ toxicAprThreshold: 17, debts: [monthlyBasisDebt] }));
    expect(stage.toxicDebts.map((d) => d.id)).toEqual(['d_flex_m']);
  });

  it('advances due dates accurately for every-N-days and calendar monthly schedules', () => {
    expect(advanceDueDate('2026-01-31', 'every_n_days', 30)).toBe('2026-03-02');
    expect(advanceDueDate('2026-12-31', 'every_n_days', 30)).toBe('2027-01-30');
    expect(advanceDueDate('2026-01-31', 'monthly')).toBe('2026-02-28');
    expect(advanceDueDate('2026-12-15', 'monthly')).toBe('2027-01-15');
    expect(daysUntilDate('2026-12-31', new Date(2026, 11, 28))).toBe(3);
    expect(daysUntilDate('2026-12-25', new Date(2026, 11, 28))).toBe(-3);
  });

  it('computes monthly equivalent cost for active and paused prepaid recharges', () => {
    const sim28 = {
      id: 'b_pre_28',
      name: 'Mobile SIM',
      amount: 299,
      frequency: 'prepaid' as const,
      validityDays: 28,
      nextDueDate: '2026-12-31',
      essential: true,
      active: true,
      updatedAt: '',
    };
    const sim84 = {
      id: 'b_pre_84',
      name: 'Backup SIM',
      amount: 840,
      frequency: 'prepaid' as const,
      validityDays: 84,
      essential: false,
      active: true,
      updatedAt: '',
    };
    const simPaused = {
      id: 'b_pre_paused',
      name: 'Paused SIM',
      amount: 299,
      frequency: 'prepaid' as const,
      validityDays: 28,
      essential: false,
      active: false,
      updatedAt: '',
    };

    const expected28 = 299 * (365 / 12 / 28);
    const expected84 = 840 * (365 / 12 / 84);
    expect(computeBillMonthlyAmount(sim28)).toBeCloseTo(expected28, 2);
    expect(computeBillMonthlyAmount(sim84)).toBeCloseTo(expected84, 2);

    const summary = computeMonthlyBills(makeFinance({ bills: [sim28, sim84, simPaused] }));
    expect(summary.essentialMonthly).toBeCloseTo(expected28, 2);
    expect(summary.optionalMonthly).toBeCloseTo(expected84, 2);
    expect(summary.totalMonthly).toBeCloseTo(expected28 + expected84, 2);
    expect(advanceDueDate('2026-12-31', 'every_n_days', 28)).toBe('2027-01-28');
  });

  it('auto-syncs active bills and unpaid debts into cash flow and emergency fund', () => {
    const base = makeFinance({
      monthlyIncome: 60000,
      monthlyNeeds: 20000,
      monthlyWants: 5000,
      emergencyFundCurrent: 25000,
      emergencyFundTargetMonths: 6,
      bills: [
        {
          id: 'b_ess',
          name: 'Mobile SIM',
          amount: 299,
          frequency: 'prepaid',
          validityDays: 28,
          essential: true,
          active: true,
          updatedAt: '',
        },
        {
          id: 'b_opt',
          name: 'Music App',
          amount: 199,
          frequency: 'monthly',
          essential: false,
          active: true,
          updatedAt: '',
        },
      ],
      debts: [
        {
          id: 'd_active',
          name: 'Flex Loan',
          balance: 80000,
          monthlyPayment: 0,
          interestRate: 1.5,
          interestRateBasis: 'monthly',
          repaymentType: 'flexible_principal',
          scheduleType: 'every_n_days',
          cycleDays: 30,
          updatedAt: '',
        },
        {
          id: 'd_paid_off',
          name: 'Old Paid Loan',
          balance: 0,
          monthlyPayment: 5000,
          interestRate: 12,
          updatedAt: '',
        },
      ],
    });

    const synced = computeCashFlow(base);
    expect(synced.includeTracked).toBe(true);
    expect(synced.essentialBills).toBe(325);
    expect(synced.optionalBills).toBe(199);
    expect(synced.trackedDebts).toBe(1217); // 1200 * (365/12/30) rounded; paid-off debt excluded
    expect(synced.needs).toBe(20000 + 325 + 1217);
    expect(synced.wants).toBe(5000 + 199);
    expect(synced.totalOut).toBe(26741);
    expect(synced.leftover).toBe(60000 - 26741);

    const ef = computeEmergencyFund(base);
    expect(ef.monthlyBase).toBe(synced.needs);
    expect(ef.targetAmount).toBe(synced.needs * 6);

    // Pausing optional subscription increases leftover by 199 immediately
    const paused = computeCashFlow({
      ...base,
      bills: base.bills.map((b) => (b.id === 'b_opt' ? { ...b, active: false } : b)),
    });
    expect(paused.optionalBills).toBe(0);
    expect(paused.leftover).toBe(synced.leftover + 199);

    // Opting out falls back to manual-only Needs/Wants
    const manualOnly = computeCashFlow({
      ...base,
      includeBillsAndDebtsInCashFlow: false,
    });
    expect(manualOnly.includeTracked).toBe(false);
    expect(manualOnly.needs).toBe(20000);
    expect(manualOnly.wants).toBe(5000);
    expect(manualOnly.leftover).toBe(35000);
  });

  it('computes credit card dates, Way A vs Way B cash flow with linked bills, and steady paid state', () => {
    const unpaid = getCreditCardNextDates(
      { statementDay: 15, dueDay: 5, billPaid: false },
      new Date(2026, 11, 20)
    );
    expect(unpaid.nextStatementDate).toBe('2027-01-15');
    expect(unpaid.nextDueDate).toBe('2027-01-05');
    expect(unpaid.isStatementDayToday).toBe(false);

    const onStmtDay = getCreditCardNextDates(
      { statementDay: 15, dueDay: 5, billPaid: false },
      new Date(2026, 11, 15)
    );
    expect(onStmtDay.isStatementDayToday).toBe(true);

    const paid = getCreditCardNextDates(
      { statementDay: 15, dueDay: 5, billPaid: true },
      new Date(2027, 0, 3)
    );
    expect(paid.nextDueDate).toBe('2027-02-05');

    const bills = [
      {
        id: 'b_net',
        name: 'Netflix',
        amount: 499,
        frequency: 'monthly' as const,
        paidViaCardId: 'cc_1',
        essential: false,
        active: true,
        updatedAt: '',
      },
      {
        id: 'b_wifi',
        name: 'Wi-Fi',
        amount: 1000,
        frequency: 'monthly' as const,
        paidViaCardId: 'cc_1',
        essential: true,
        active: true,
        updatedAt: '',
      },
    ];

    const cardWayA = {
      id: 'cc_a',
      name: 'Card A',
      statementDay: 15,
      dueDay: 5,
      currentBillAmount: 10000,
      billPaid: false,
      cashFlowMode: 'already_counted' as const,
      updatedAt: '',
    };
    expect(computeCreditCardCashFlowImpact(cardWayA, bills).netCashFlowAmount).toBe(0);

    const cardWayB = {
      id: 'cc_1',
      name: 'HDFC',
      statementDay: 15,
      dueDay: 5,
      currentBillAmount: 10499,
      billPaid: true, // Even after paying in full, Way B keeps latest bill in Cash Flow!
      cashFlowMode: 'include_in_cashflow' as const,
      updatedAt: '',
    };
    const impact = computeCreditCardCashFlowImpact(cardWayB, bills);
    expect(impact.linkedBillsMonthly).toBe(1499);
    expect(impact.netCashFlowAmount).toBe(9000);

    const cf = computeCashFlow(
      makeFinance({
        monthlyIncome: 50000,
        monthlyNeeds: 15000,
        monthlyWants: 0,
        bills,
        creditCards: [cardWayA, cardWayB],
      })
    );
    expect(cf.trackedCardSpend).toBe(9000);
    expect(cf.totalOut).toBe(15000 + 1000 + 499 + 9000);
    expect(cf.leftover).toBe(50000 - 25499);
  });

  it('calculates fixed Credit Card EMI with processing fee, GST, and true effective APR', () => {
    const emi = computeCardEmiDetails({
      principal: 15000,
      tenureMonths: 6,
      annualRatePct: 16,
      processingFee: 299,
      gstPct: 18,
    });
    expect(emi.feeWithGst).toBe(Math.round(299 * 1.18)); // 353
    expect(emi.avgMonthlyEmi).toBeGreaterThan(emi.baseEmi);
    expect(emi.totalExtraCost).toBeGreaterThan(emi.totalBaseInterest);
    expect(emi.effectiveApr).toBeGreaterThan(20); // Fee + GST pushes true APR well above 16%!
  });

  it('auto-deducts card-linked EMIs and places Month 1 vs Month 2 charges by statement date', () => {
    const winDec28 = getCreditCardStatementWindow(15, new Date(2026, 11, 28));
    expect(winDec28.latestStatementDate).toBe('2026-12-15');
    expect(winDec28.nextStatementDate).toBe('2027-01-15');

    const winJan10 = getCreditCardStatementWindow(15, new Date(2027, 0, 10));
    expect(winJan10.latestStatementDate).toBe('2026-12-15');
    expect(winJan10.nextStatementDate).toBe('2027-01-15');

    const winJan16 = getCreditCardStatementWindow(15, new Date(2027, 0, 16));
    expect(winJan16.latestStatementDate).toBe('2027-01-15');
    expect(winJan16.nextStatementDate).toBe('2027-02-15');

    const card = {
      id: 'cc_hdfc',
      name: 'HDFC Card',
      statementDay: 15,
      dueDay: 5,
      currentBillAmount: 15000,
      billPaid: false,
      cashFlowMode: 'include_in_cashflow' as const,
      updatedAt: '',
    };

    const bills = [
      {
        id: 'b_music',
        name: 'Music App',
        amount: 199,
        frequency: 'monthly' as const,
        paidViaCardId: 'cc_hdfc',
        essential: false,
        active: true,
        updatedAt: '',
      },
      {
        id: 'b_sim_m2',
        name: 'Prepaid SIM',
        amount: 299,
        frequency: 'prepaid' as const,
        validityDays: 28,
        nextDueDate: '2027-01-17', // recharged on 2026-12-20 (> 2026-12-15 -> Month 2!)
        paidViaCardId: 'cc_hdfc',
        essential: true,
        active: true,
        updatedAt: '',
      },
    ];

    const emiM1 = {
      id: 'd_m1',
      name: 'Laptop EMI',
      balance: 10000,
      monthlyPayment: 1759,
      interestRate: 20,
      paidViaCardId: 'cc_hdfc',
      cardChargeDate: '2026-12-10', // <= 2026-12-15 -> Month 1!
      updatedAt: '',
    };

    const emiM2 = {
      id: 'd_m2',
      name: 'Phone EMI',
      balance: 12000,
      monthlyPayment: 2000,
      interestRate: 18,
      paidViaCardId: 'cc_hdfc',
      cardChargeDate: '2026-12-28', // > 2026-12-15 -> Month 2!
      updatedAt: '',
    };

    // On Dec 28, 2026 (latest stmt = Dec 15): Music (199) + Laptop EMI (1759) deducted now;
    // Prepaid SIM (325) + Phone EMI (2000) queued for Jan 15 statement!
    const impactDec28 = computeCreditCardCashFlowImpact(
      card,
      bills,
      [emiM1, emiM2],
      new Date(2026, 11, 28)
    );
    expect(impactDec28.linkedBillsMonthly).toBe(199);
    expect(impactDec28.linkedDebtsMonthly).toBe(1759);
    expect(impactDec28.totalLinkedCurrent).toBe(1958);
    expect(impactDec28.netCashFlowAmount).toBe(15000 - 1958);
    expect(impactDec28.linkedNextCycleMonthly).toBe(325 + 2000);

    // On Jan 16, 2027 (latest stmt = Jan 15): Phone EMI AND Prepaid SIM automatically move into Month 1 deductions!
    const impactJan16 = computeCreditCardCashFlowImpact(
      card,
      bills,
      [emiM1, emiM2],
      new Date(2027, 0, 16)
    );
    expect(impactJan16.linkedBillsMonthly).toBe(199 + 325);
    expect(impactJan16.linkedDebtsMonthly).toBe(1759 + 2000);
    expect(impactJan16.linkedNextCycleMonthly).toBe(0);
    expect(impactJan16.netCashFlowAmount).toBe(15000 - (199 + 325 + 1759 + 2000));
  });
});
