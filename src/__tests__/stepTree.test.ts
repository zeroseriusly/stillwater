import { describe, expect, it } from 'vitest';
import {
  addSubtaskInTree,
  buildStepTreeFromAI,
  countOpenSteps,
  deleteStepInTree,
  editStepInTree,
  findStepByIdOrText,
  formatStepsForContext,
  getFirstOpenStep,
  toggleStepInTree,
} from '../utils/stepTree';

describe('3-level subtask tree helpers', () => {
  it('adds subtasks up to Level 3 and blocks Level 4', () => {
    const l1 = addSubtaskInTree([], null, 'Level 1 task');
    expect(l1.added).toBe(true);
    const id1 = l1.steps[0].id;

    const l2 = addSubtaskInTree(l1.steps, id1, 'Level 2 subtask');
    expect(l2.added).toBe(true);
    const id2 = l2.steps[0].subtasks![0].id;

    const l3 = addSubtaskInTree(l2.steps, id2, 'Level 3 sub-subtask');
    expect(l3.added).toBe(true);
    const id3 = l3.steps[0].subtasks![0].subtasks![0].id;

    const l4 = addSubtaskInTree(l3.steps, id3, 'Should be blocked at depth 4');
    expect(l4.added).toBe(false);
    expect(l4.steps[0].subtasks![0].subtasks![0].subtasks).toBeUndefined();
  });

  it('edits, toggles, and deletes nested steps at any depth', () => {
    const tree = buildStepTreeFromAI([
      {
        text: 'Plan trip',
        subtasks: [
          {
            text: 'Book transport',
            subtasks: ['Compare train times'],
          },
        ],
      },
    ]);
    const id3 = tree[0].subtasks![0].subtasks![0].id;

    const edited = editStepInTree(tree, id3, 'Compare morning trains');
    expect(edited[0].subtasks![0].subtasks![0].text).toBe('Compare morning trains');

    const toggled = toggleStepInTree(edited, id3, '2026-12-28T00:00:00.000Z');
    expect(toggled[0].subtasks![0].subtasks![0].done).toBe(true);

    const deleted = deleteStepInTree(toggled, id3);
    expect(deleted[0].subtasks![0].subtasks).toEqual([]);
  });

  it('clamps AI nested step payloads to 3 levels and finds nested steps by text', () => {
    const built = buildStepTreeFromAI([
      'Simple top-level step',
      {
        text: 'Launch app',
        subtasks: [
          {
            text: 'Prepare release',
            subtasks: [
              {
                text: 'Test APK',
                subtasks: ['Level 4 should be dropped'],
              },
            ],
          },
        ],
      },
    ]);

    expect(built).toHaveLength(2);
    const found = findStepByIdOrText(built, { text: 'Prepare release' });
    expect(found?.depth).toBe(2);
    expect(built[1].subtasks![0].subtasks![0].text).toBe('Test APK');
    expect(built[1].subtasks![0].subtasks![0].subtasks).toBeUndefined();

    const formatted = formatStepsForContext(built);
    expect(formatted).toContain('Launch app');
    expect(formatted).toContain('  - [ ]');
    expect(formatted).toContain('Test APK');
  });

  it('counts open steps recursively and picks the first open step cleanly', () => {
    const tree = buildStepTreeFromAI([
      {
        text: 'Step A',
        subtasks: ['Step A1', 'Step A2'],
      },
      'Step B',
    ]);
    expect(countOpenSteps(tree)).toBe(4);
    expect(getFirstOpenStep(tree)?.text).toBe('Step A');

    // Mark top-level Step A and Step B done while Step A1 & A2 remain open
    let updated = toggleStepInTree(tree, tree[0].id);
    updated = toggleStepInTree(updated, tree[1].id);
    expect(countOpenSteps(updated)).toBe(2);
    expect(getFirstOpenStep(updated)?.text).toBe('Step A1');
  });
});
