import { describe, expect, it, beforeEach } from 'vitest';
import {
  createBackupPayload,
  mergePayloads,
  revisePrinciple,
  saveLocalSecrets,
  loadLocalSecrets,
} from '../storage/db';
import {
  DEFAULT_FINANCE_DATA,
  DEFAULT_SETTINGS,
  type Principle,
  type StillwaterData,
} from '../types/models';

function makeBaseData(): StillwaterData {
  return {
    lifeAreas: [],
    principles: [],
    goals: [],
    entries: [],
    reflections: [],
    finance: { ...DEFAULT_FINANCE_DATA },
    settings: { ...DEFAULT_SETTINGS },
  };
}

describe('storage & history integrity', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('preserves full immutable history when revising a principle', () => {
    const initial: Principle = {
      id: 'p1',
      statement: 'Never miss a day.',
      context: 'Early rule for discipline.',
      status: 'active',
      revisions: [
        {
          id: 'r1',
          statement: 'Never miss a day.',
          reason: 'Started strictly.',
          status: 'active',
          createdAt: '2026-01-01T00:00:00.000Z',
        },
      ],
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    };

    const revised = revisePrinciple(
      initial,
      'Return gently after any pause.',
      'Strict streaks caused guilt instead of consistency.',
      'active',
      '2026-02-01T00:00:00.000Z'
    );

    expect(revised.statement).toBe('Return gently after any pause.');
    expect(revised.revisions).toHaveLength(2);
    expect(revised.revisions[0].statement).toBe('Never miss a day.');
    expect(revised.revisions[1].statement).toBe('Return gently after any pause.');
    expect(revised.revisions[1].reason).toContain('guilt');
    // Original object untouched
    expect(initial.revisions).toHaveLength(1);
    expect(initial.statement).toBe('Never miss a day.');
  });

  it('never includes API keys or OAuth Client IDs inside exported backup payloads', () => {
    saveLocalSecrets({
      geminiApiKey: 'AIzaSECRET_TEST_KEY_12345',
      googleDriveClientId: '12345.apps.googleusercontent.com',
    });

    const loaded = loadLocalSecrets();
    expect(loaded.geminiApiKey).toBe('AIzaSECRET_TEST_KEY_12345');

    const payload = createBackupPayload(makeBaseData());
    const serialized = JSON.stringify(payload);
    expect(serialized).not.toContain('AIzaSECRET_TEST_KEY_12345');
    expect(serialized).not.toContain('12345.apps.googleusercontent.com');
    expect(serialized).not.toContain('geminiApiKey');
    expect(serialized).not.toContain('googleDriveClientId');
  });

  it('merges local and remote datasets cleanly and unions principle revisions', () => {
    const local = makeBaseData();
    local.entries = [
      {
        id: 'e1',
        text: 'Local note',
        tags: [],
        isMilestone: false,
        createdAt: '2026-03-01T00:00:00.000Z',
        updatedAt: '2026-03-01T00:00:00.000Z',
      },
      {
        id: 'e_shared',
        text: 'Older version',
        tags: [],
        isMilestone: false,
        createdAt: '2026-03-01T00:00:00.000Z',
        updatedAt: '2026-03-01T00:00:00.000Z',
      },
    ];
    local.principles = [
      {
        id: 'p1',
        statement: 'Version A',
        context: '',
        status: 'active',
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-02-01T00:00:00.000Z',
        revisions: [
          {
            id: 'r1',
            statement: 'Origin',
            reason: 'Start',
            status: 'active',
            createdAt: '2026-01-01T00:00:00.000Z',
          },
          {
            id: 'r_local',
            statement: 'Version A',
            reason: 'Phone thought',
            status: 'active',
            createdAt: '2026-02-01T00:00:00.000Z',
          },
        ],
      },
    ];

    const remote = makeBaseData();
    remote.entries = [
      {
        id: 'e2',
        text: 'Remote note',
        tags: [],
        isMilestone: true,
        createdAt: '2026-03-02T00:00:00.000Z',
        updatedAt: '2026-03-02T00:00:00.000Z',
      },
      {
        id: 'e_shared',
        text: 'Newer remote edit',
        tags: [],
        isMilestone: false,
        createdAt: '2026-03-01T00:00:00.000Z',
        updatedAt: '2026-03-05T00:00:00.000Z',
      },
    ];
    remote.principles = [
      {
        id: 'p1',
        statement: 'Version B',
        context: '',
        status: 'questioning',
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-03-03T00:00:00.000Z',
        revisions: [
          {
            id: 'r1',
            statement: 'Origin',
            reason: 'Start',
            status: 'active',
            createdAt: '2026-01-01T00:00:00.000Z',
          },
          {
            id: 'r_remote',
            statement: 'Version B',
            reason: 'Laptop insight',
            status: 'questioning',
            createdAt: '2026-03-03T00:00:00.000Z',
          },
        ],
      },
    ];

    const merged = mergePayloads(local, remote);

    expect(merged.entries).toHaveLength(3);
    expect(merged.entries.find((e) => e.id === 'e_shared')?.text).toBe('Newer remote edit');
    expect(merged.principles).toHaveLength(1);
    expect(merged.principles[0].statement).toBe('Version B');
    expect(merged.principles[0].revisions.map((r) => r.id)).toEqual([
      'r1',
      'r_local',
      'r_remote',
    ]);
  });
});
