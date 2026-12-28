import { describe, expect, it } from 'vitest';
import {
  buildCopyablePrompt,
  buildOnboardingInterviewPrompt,
  buildResumePrompt,
  computeDaysAway,
  findNeglectedPriorities,
} from '../services/contextBuilder';
import { parseProposals } from '../services/proposalParser';
import {
  DEFAULT_FINANCE_DATA,
  DEFAULT_SETTINGS,
  type Goal,
  type JournalEntry,
  type StillwaterData,
} from '../types/models';

const DAY_MS = 1000 * 60 * 60 * 24;

describe('context builder & proposal parser', () => {
  it('computes whole days away accurately', () => {
    const now = new Date('2026-05-10T12:00:00.000Z').getTime();
    expect(computeDaysAway(undefined, now)).toBe(0);
    expect(computeDaysAway('2026-05-10T08:00:00.000Z', now)).toBe(0);
    expect(computeDaysAway('2026-05-05T11:00:00.000Z', now)).toBe(5);
  });

  it('finds active goals untouched beyond staleDays and skips paused/recent ones', () => {
    const now = new Date('2026-05-20T00:00:00.000Z').getTime();
    const isoDaysAgo = (d: number) => new Date(now - d * DAY_MS).toISOString();

    const goals: Goal[] = [
      {
        id: 'g_stale',
        title: 'Old forgotten goal',
        why: 'Still written down',
        linkedPrincipleIds: [],
        status: 'active',
        focused: true,
        steps: [],
        statusHistory: [],
        createdAt: isoDaysAgo(30),
        updatedAt: isoDaysAgo(20),
        lastReviewedAt: isoDaysAgo(20),
      },
      {
        id: 'g_recent_entry',
        title: 'Referenced in journal',
        why: '',
        linkedPrincipleIds: [],
        status: 'active',
        focused: false,
        steps: [],
        statusHistory: [],
        createdAt: isoDaysAgo(30),
        updatedAt: isoDaysAgo(20),
        lastReviewedAt: isoDaysAgo(20),
      },
      {
        id: 'g_paused',
        title: 'Paused goal',
        why: '',
        linkedPrincipleIds: [],
        status: 'paused',
        focused: false,
        steps: [],
        statusHistory: [],
        createdAt: isoDaysAgo(40),
        updatedAt: isoDaysAgo(40),
        lastReviewedAt: isoDaysAgo(40),
      },
    ];

    const entries: JournalEntry[] = [
      {
        id: 'e1',
        text: 'Worked on this briefly.',
        goalId: 'g_recent_entry',
        tags: [],
        isMilestone: false,
        createdAt: isoDaysAgo(3),
        updatedAt: isoDaysAgo(3),
      },
    ];

    const neglected = findNeglectedPriorities(goals, entries, now, 14);
    expect(neglected.map((g) => g.id)).toEqual(['g_stale']);
  });

  it('builds a non-judgmental resume prompt containing context', () => {
    const data: StillwaterData = {
      lifeAreas: [],
      principles: [
        {
          id: 'p1',
          statement: 'Choose clarity over urgency.',
          context: 'Keeps decisions grounded.',
          status: 'active',
          revisions: [],
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
      ],
      goals: [
        {
          id: 'g1',
          title: 'Walk outdoors every morning',
          why: 'Steadies my mood.',
          linkedPrincipleIds: ['p1'],
          status: 'active',
          focused: true,
          steps: [],
          statusHistory: [],
          createdAt: '2026-04-01T00:00:00.000Z',
          updatedAt: '2026-04-01T00:00:00.000Z',
          lastReviewedAt: '2026-04-01T00:00:00.000Z',
        },
      ],
      entries: [],
      reflections: [],
      finance: { ...DEFAULT_FINANCE_DATA },
      settings: { ...DEFAULT_SETTINGS },
    };

    const prompt = buildResumePrompt(data, 6);
    expect(prompt).toContain('6 days');
    expect(prompt).toContain('non-judgmental');
    expect(prompt).toContain('Choose clarity over urgency.');
    expect(prompt).toContain('Walk outdoors every morning');
    expect(prompt).toContain('Guided by principle: "Choose clarity over urgency."');
  });

  it('extracts valid proposal blocks and strips them from visible text', () => {
    const raw = `Welcome back. It makes sense that this week felt full.

\`\`\`stillwater-proposals
[
  {
    "type": "add_goal_step",
    "summary": "Add next step: take a 10-minute walk",
    "payload": { "goalId": "g1", "text": "Take a 10-minute walk" }
  },
  {
    "type": "unknown_type",
    "summary": "Should be ignored",
    "payload": {}
  }
]
\`\`\``;

    const { cleanText, proposals } = parseProposals(raw);
    expect(cleanText).toBe('Welcome back. It makes sense that this week felt full.');
    expect(cleanText).not.toContain('stillwater-proposals');
    expect(proposals).toHaveLength(1);
    expect(proposals[0].type).toBe('add_goal_step');
    expect(proposals[0].status).toBe('pending');
  });

  it('handles malformed proposal JSON gracefully without losing the reply', () => {
    const raw = `Here is a calm reflection.

\`\`\`stillwater-proposals
{ not valid json [
\`\`\``;

    const { cleanText, proposals } = parseProposals(raw);
    expect(cleanText).toBe('Here is a calm reflection.');
    expect(proposals).toEqual([]);
  });

  it('parses create_life_area and falls back to generic json fenced blocks', () => {
    const raw = `Here are your updates from our chat:

\`\`\`json
[
  {
    "type": "create_life_area",
    "summary": "Add life area: Creativity",
    "payload": { "name": "Creativity", "description": "Writing and making things", "color": "#736582" }
  },
  {
    "type": "create_goal",
    "summary": "Create goal 'Write weekly' with 2 steps",
    "payload": { "title": "Write weekly", "why": "Clarify thinking", "lifeAreaName": "Creativity", "steps": ["Pick a quiet hour", "Draft 300 words"] }
  }
]
\`\`\``;

    const { cleanText, proposals } = parseProposals(raw);
    expect(cleanText).toBe('Here are your updates from our chat:');
    expect(proposals).toHaveLength(2);
    expect(proposals[0].type).toBe('create_life_area');
    expect(proposals[1].type).toBe('create_goal');
    expect((proposals[1].payload.steps as string[]).length).toBe(2);
  });

  it('includes stillwater-proposals and create_life_area instructions in Copy Context prompt', () => {
    const data: StillwaterData = {
      lifeAreas: [
        {
          id: 'area_1',
          name: 'Health & Energy',
          description: 'Sleep and movement',
          color: '#4F6D5A',
          archived: false,
          sortOrder: 0,
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
      ],
      principles: [],
      goals: [],
      entries: [],
      reflections: [],
      finance: { ...DEFAULT_FINANCE_DATA },
      settings: { ...DEFAULT_SETTINGS },
    };

    const prompt = buildCopyablePrompt(data, 'adaptive');
    expect(prompt).toContain('Health & Energy');
    expect(prompt).toContain('stillwater-proposals');
    expect(prompt).toContain('create_life_area');
    expect(prompt).toContain('Paste AI Updates');
  });

  it('builds a calm onboarding starter interview prompt with proposal instructions', () => {
    const data: StillwaterData = {
      lifeAreas: [],
      principles: [],
      goals: [],
      entries: [],
      reflections: [],
      finance: { ...DEFAULT_FINANCE_DATA },
      settings: { ...DEFAULT_SETTINGS },
    };

    const prompt = buildOnboardingInterviewPrompt(data);
    expect(prompt).toContain('5-question setup interview');
    expect(prompt).toContain('stillwater-proposals');
    expect(prompt).toContain('principles');
  });
});
