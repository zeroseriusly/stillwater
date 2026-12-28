import type { FinanceData, Goal, JournalEntry, LifeArea, Principle } from '../types/models';

export function buildStarterLifeAreas(): LifeArea[] {
  const ts = new Date().toISOString();
  const areas: Array<{ id: string; name: string; description: string; color: string }> = [
    {
      id: 'area_health',
      name: 'Health & Energy',
      description: 'Sleep, movement, nourishment, and how steady your body feels.',
      color: '#4F6D5A',
    },
    {
      id: 'area_work',
      name: 'Work & Craft',
      description: 'Meaningful effort, skills you are sharpening, and your calling.',
      color: '#5B6B7C',
    },
    {
      id: 'area_relationships',
      name: 'Relationships',
      description: 'Family, close friends, kindness, and showing up for people you love.',
      color: '#A1685E',
    },
    {
      id: 'area_mind',
      name: 'Mind & Learning',
      description: 'Curiosity, reading, reflection, clarity, and emotional steadiness.',
      color: '#736582',
    },
    {
      id: 'area_finances',
      name: 'Finances',
      description: 'Peace of mind, steady habits, and living intentionally within your means.',
      color: '#B67B43',
    },
    {
      id: 'area_character',
      name: 'Character & Growth',
      description: 'Integrity, personal principles, patience, and who you are becoming.',
      color: '#6C7055',
    },
  ];

  return areas.map((a, index) => ({
    ...a,
    archived: false,
    sortOrder: index,
    createdAt: ts,
    updatedAt: ts,
  }));
}

export function buildSampleData(): {
  principles: Principle[];
  goals: Goal[];
  entries: JournalEntry[];
} {
  const dayMs = 1000 * 60 * 60 * 24;
  const daysAgo = (d: number) => new Date(Date.now() - d * dayMs).toISOString();

  const principles: Principle[] = [
    {
      id: 'sample_prin_1',
      statement: 'Protect a calm morning before reacting to other people’s urgency.',
      context: 'I make clearer choices when I spend the first quiet stretch thinking for myself.',
      lifeAreaId: 'area_character',
      status: 'active',
      createdAt: daysAgo(45),
      updatedAt: daysAgo(12),
      revisions: [
        {
          id: 'sample_rev_1a',
          statement: 'Wake up at 5:30 AM every single day without exception.',
          reason: 'Started as a strict rule to build discipline.',
          status: 'active',
          createdAt: daysAgo(45),
        },
        {
          id: 'sample_rev_1b',
          statement: 'Protect a calm morning before reacting to other people’s urgency.',
          reason:
            'Strict wake-up times turned into guilt on tired mornings. The real point was mental quiet, not the clock.',
          status: 'active',
          createdAt: daysAgo(12),
        },
      ],
    },
    {
      id: 'sample_prin_2',
      statement: 'A pause is not a failure—returning gently matters more than never stopping.',
      context: 'Helps me avoid throwing away a whole plan just because I missed a few days.',
      lifeAreaId: 'area_mind',
      status: 'questioning',
      createdAt: daysAgo(28),
      updatedAt: daysAgo(28),
      revisions: [
        {
          id: 'sample_rev_2a',
          statement: 'A pause is not a failure—returning gently matters more than never stopping.',
          reason: 'Noticed I often abandon good directions out of frustration after a busy week.',
          status: 'questioning',
          createdAt: daysAgo(28),
        },
      ],
    },
  ];

  const goals: Goal[] = [
    {
      id: 'sample_goal_1',
      title: 'Build a steadier evening wind-down',
      why: 'Better sleep makes everything else feel lighter and less reactive.',
      lifeAreaId: 'area_health',
      linkedPrincipleIds: ['sample_prin_1'],
      status: 'active',
      focused: true,
      createdAt: daysAgo(24),
      updatedAt: daysAgo(4),
      lastReviewedAt: daysAgo(4),
      steps: [
        {
          id: 'sample_step_1a',
          text: 'Put phone to charge away from the bed 30 minutes before sleep',
          done: false,
          createdAt: daysAgo(20),
        },
        {
          id: 'sample_step_1b',
          text: 'Read a few pages of a calm book instead of scrolling',
          done: true,
          createdAt: daysAgo(20),
          doneAt: daysAgo(6),
        },
      ],
      statusHistory: [
        {
          id: 'sample_gh_1',
          to: 'active',
          note: 'Started because late nights were quietly draining my mornings.',
          createdAt: daysAgo(24),
        },
      ],
    },
    {
      id: 'sample_goal_2',
      title: 'Revisit my monthly spending habits calmly',
      why: 'I want money choices to reflect what I actually value, not impulse.',
      lifeAreaId: 'area_finances',
      linkedPrincipleIds: [],
      status: 'active',
      focused: false,
      createdAt: daysAgo(32),
      updatedAt: daysAgo(19),
      lastReviewedAt: daysAgo(19),
      steps: [
        {
          id: 'sample_step_2a',
          text: 'Look over the last month and circle expenses that truly felt worth it',
          done: false,
          createdAt: daysAgo(32),
        },
      ],
      statusHistory: [
        {
          id: 'sample_gh_2',
          to: 'active',
          note: 'Set as an intention to build peace of mind.',
          createdAt: daysAgo(32),
        },
      ],
    },
  ];

  const entries: JournalEntry[] = [
    {
      id: 'sample_entry_1',
      text: 'I realized today that I drop plans not because I stop caring, but because returning feels heavy after a break. If I make returning simple, I stay much steadier.',
      kind: 'lesson',
      lifeAreaId: 'area_character',
      goalId: undefined,
      tags: ['continuity', 'sample'],
      isMilestone: true,
      createdAt: daysAgo(12),
      updatedAt: daysAgo(12),
    },
    {
      id: 'sample_entry_2',
      text: 'Decided to keep mornings offline for the first 20 minutes even when my day looks busy. One small stretch of quiet changed the tone of the whole afternoon.',
      kind: 'decision',
      lifeAreaId: 'area_mind',
      goalId: 'sample_goal_1',
      tags: ['mornings', 'sample'],
      isMilestone: false,
      createdAt: daysAgo(7),
      updatedAt: daysAgo(7),
    },
    {
      id: 'sample_entry_3',
      text: 'Felt stretched thin this week and stopped checking my goals for a few days. Instead of feeling guilty, just pausing to notice why: too many small commitments piled up at once.',
      kind: 'struggle',
      lifeAreaId: 'area_work',
      goalId: undefined,
      tags: ['energy', 'sample'],
      isMilestone: false,
      createdAt: daysAgo(3),
      updatedAt: daysAgo(3),
    },
  ];

  return { principles, goals, entries };
}

export function buildSampleFinanceData(): FinanceData {
  const dayMs = 1000 * 60 * 60 * 24;
  const daysAgo = (d: number) => new Date(Date.now() - d * dayMs).toISOString();

  return {
    level: 'stage1',
    manualUnlock: false,
    currency: 'INR',
    monthlyIncome: 50000,
    monthlyNeeds: 26000,
    monthlyWants: 10000,
    emergencyFundCurrent: 85000,
    emergencyFundTargetMonths: 6,
    noDebtsConfirmed: true,
    toxicAprThreshold: 17,
    debtPayoffMethod: 'avalanche',
    protection: {
      healthInsurance: true,
      termLifeStatus: 'no_dependents',
      nomineesUpdated: false,
      emergencyDocsReady: false,
    },
    targetAllocation: {},
    fiMultiplier: 25,
    moneyPulseNote: 'Feeling calmer after canceling two unused subscriptions.',
    updatedAt: daysAgo(1),
    accounts: [
      {
        id: 'sample_acc_1',
        name: 'Savings Bank Account',
        category: 'cash',
        balance: 85000,
        isEmergencyFund: true,
        updatedAt: daysAgo(2),
      },
      {
        id: 'sample_acc_2',
        name: 'Nifty 50 Index Fund',
        category: 'index_funds',
        balance: 60000,
        isEmergencyFund: false,
        updatedAt: daysAgo(2),
      },
    ],
    debts: [],
    creditCards: [],
    bills: [
      {
        id: 'sample_bill_1',
        name: 'Phone & Internet',
        amount: 900,
        frequency: 'monthly',
        essential: true,
        active: true,
        updatedAt: daysAgo(10),
      },
      {
        id: 'sample_bill_2',
        name: 'Streaming Subscription',
        amount: 499,
        frequency: 'monthly',
        essential: false,
        active: true,
        updatedAt: daysAgo(10),
      },
    ],
    snapshots: [
      {
        id: 'sample_snap_1',
        assets: 145000,
        debts: 0,
        netWorth: 145000,
        note: 'First calm baseline snapshot.',
        createdAt: daysAgo(18),
        updatedAt: daysAgo(18),
      },
    ],
    decisions: [],
  };
}
