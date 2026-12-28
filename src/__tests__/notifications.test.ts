import { describe, expect, it } from 'vitest';
import { buildReminderPlan } from '../services/notifications';
import {
  DEFAULT_FINANCE_DATA,
  DEFAULT_NOTIFICATION_SETTINGS,
  DEFAULT_SETTINGS,
  type StillwaterData,
} from '../types/models';

function makeData(overrides: Partial<StillwaterData> = {}): StillwaterData {
  return {
    lifeAreas: [],
    principles: [],
    goals: [],
    entries: [],
    reflections: [],
    finance: {
      ...DEFAULT_FINANCE_DATA,
      protection: { ...DEFAULT_FINANCE_DATA.protection },
      accounts: [],
      debts: [],
      bills: [],
      snapshots: [],
      decisions: [],
    },
    settings: {
      ...DEFAULT_SETTINGS,
      notifications: { ...DEFAULT_NOTIFICATION_SETTINGS },
    },
    ...overrides,
  };
}

describe('buildReminderPlan', () => {
  const refNow = new Date(2026, 11, 28, 8, 0, 0, 0); // Dec 28, 2026 08:00 local

  it('returns empty array when notifications are disabled', () => {
    const data = makeData({
      settings: {
        ...DEFAULT_SETTINGS,
        notifications: {
          enabled: false,
          paymentReminders: true,
          dailyTaskNudge: true,
          reminderTime: '09:00',
        },
      },
      finance: {
        ...DEFAULT_FINANCE_DATA,
        protection: { ...DEFAULT_FINANCE_DATA.protection },
        bills: [
          {
            id: 'b1',
            name: 'SIM',
            amount: 299,
            frequency: 'prepaid',
            validityDays: 28,
            nextDueDate: '2026-12-30',
            essential: true,
            active: true,
            updatedAt: '',
          },
        ],
      },
    });
    expect(buildReminderPlan(data, refNow)).toEqual([]);
  });

  it('schedules 1-day-before and day-of reminders for prepaid bills and unpaid debts', () => {
    const data = makeData({
      settings: {
        ...DEFAULT_SETTINGS,
        notifications: {
          enabled: true,
          paymentReminders: true,
          dailyTaskNudge: false,
          reminderTime: '09:00',
        },
      },
      finance: {
        ...DEFAULT_FINANCE_DATA,
        protection: { ...DEFAULT_FINANCE_DATA.protection },
        currency: 'INR',
        bills: [
          {
            id: 'b1',
            name: 'Mobile SIM',
            amount: 299,
            frequency: 'prepaid',
            validityDays: 28,
            nextDueDate: '2026-12-30',
            essential: true,
            active: true,
            updatedAt: '',
          },
          {
            id: 'b_paused',
            name: 'Paused SIM',
            amount: 199,
            frequency: 'prepaid',
            validityDays: 28,
            nextDueDate: '2026-12-30',
            essential: false,
            active: false,
            updatedAt: '',
          },
        ],
        debts: [
          {
            id: 'd1',
            name: 'Flex Loan',
            balance: 80000,
            monthlyPayment: 0,
            interestRate: 1.5,
            interestRateBasis: 'monthly',
            repaymentType: 'flexible_principal',
            scheduleType: 'every_n_days',
            cycleDays: 30,
            nextDueDate: '2026-12-31',
            updatedAt: '',
          },
        ],
      },
    });

    const plan = buildReminderPlan(data, refNow);
    expect(plan).toHaveLength(4);
    expect(plan.map((r) => r.title)).toEqual([
      'Stillwater · Recharge tomorrow',
      'Stillwater · Recharge due today',
      'Stillwater · Loan interest tomorrow',
      'Stillwater · Loan interest due today',
    ]);
    expect(plan[0].body).toContain('Mobile SIM');
    expect(plan[2].body).toContain('Flex Loan');
    expect(plan[2].body).toContain('1,200');
  });

  it('schedules daily gentle task nudges and filters out past times', () => {
    const afterNine = new Date(2026, 11, 28, 10, 0, 0, 0);
    const data = makeData({
      settings: {
        ...DEFAULT_SETTINGS,
        notifications: {
          enabled: true,
          paymentReminders: false,
          dailyTaskNudge: true,
          reminderTime: '09:00',
        },
      },
      goals: [
        {
          id: 'g1',
          title: 'Calm Mornings',
          why: 'Start steady',
          linkedPrincipleIds: [],
          status: 'active',
          focused: true,
          steps: [
            { id: 's1', text: 'Done step', done: true, createdAt: '' },
            { id: 's2', text: 'Read 5 pages', done: false, createdAt: '' },
          ],
          statusHistory: [],
          createdAt: '',
          updatedAt: '',
          lastReviewedAt: '',
        },
      ],
    });

    const plan = buildReminderPlan(data, afterNine);
    // Today's 09:00 already passed, so days 1..6 remain = 6 reminders
    expect(plan).toHaveLength(6);
    expect(plan[0].title).toBe('Stillwater · One tiny step');
    expect(plan[0].body).toBe('Read 5 pages (Calm Mornings)');
    expect(plan.every((r) => r.triggerAtMillis > afterNine.getTime())).toBe(true);
  });

  it('schedules credit card statement and 3d/1d/day-of due reminders, skipping due reminders when paid', () => {
    const dec28 = new Date(2026, 11, 28, 8, 0, 0, 0);
    const unpaidData = makeData({
      settings: {
        ...DEFAULT_SETTINGS,
        notifications: {
          enabled: true,
          paymentReminders: true,
          dailyTaskNudge: false,
          reminderTime: '09:00',
        },
      },
      finance: {
        ...DEFAULT_FINANCE_DATA,
        protection: { ...DEFAULT_FINANCE_DATA.protection },
        currency: 'INR',
        creditCards: [
          {
            id: 'cc_1',
            name: 'HDFC Card',
            statementDay: 5,
            dueDay: 1,
            currentBillAmount: 12000,
            billPaid: false,
            cashFlowMode: 'already_counted',
            updatedAt: '',
          },
        ],
      },
    });

    const unpaidPlan = buildReminderPlan(unpaidData, dec28);
    expect(unpaidPlan.map((r) => r.title)).toEqual([
      'Stillwater · HDFC Card bill due in 3 days',
      'Stillwater · HDFC Card bill due tomorrow',
      'Stillwater · HDFC Card bill due today',
      'Stillwater · HDFC Card statement out',
    ]);

    const paidData = {
      ...unpaidData,
      finance: {
        ...unpaidData.finance,
        creditCards: [{ ...unpaidData.finance.creditCards[0], billPaid: true }],
      },
    };
    const paidPlan = buildReminderPlan(paidData, dec28);
    expect(paidPlan.map((r) => r.title)).toEqual(['Stillwater · HDFC Card statement out']);
  });
});
