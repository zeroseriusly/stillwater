import type { ActionStep } from '../types/models';
import { createId, nowIso } from './idAndDate';

export const MAX_STEP_DEPTH = 3;

/**
 * Builds nested ActionStep[] from AI proposal payloads (supports strings or
 * `{ text, subtasks }` objects), clamping cleanly to MAX_STEP_DEPTH (3 levels).
 */
export function buildStepTreeFromAI(
  rawSteps: unknown,
  depth = 1,
  timestamp: string = nowIso()
): ActionStep[] {
  if (!Array.isArray(rawSteps) || depth > MAX_STEP_DEPTH) return [];

  const result: ActionStep[] = [];
  for (const raw of rawSteps) {
    if (typeof raw === 'string') {
      const text = raw.trim();
      if (!text) continue;
      result.push({
        id: createId('step'),
        text,
        done: false,
        createdAt: timestamp,
      });
    } else if (raw && typeof raw === 'object') {
      const obj = raw as { text?: unknown; title?: unknown; subtasks?: unknown; steps?: unknown };
      const text =
        typeof obj.text === 'string'
          ? obj.text.trim()
          : typeof obj.title === 'string'
            ? obj.title.trim()
            : '';
      if (!text) continue;
      const childrenRaw = Array.isArray(obj.subtasks)
        ? obj.subtasks
        : Array.isArray(obj.steps)
          ? obj.steps
          : [];
      const subtasks =
        depth < MAX_STEP_DEPTH ? buildStepTreeFromAI(childrenRaw, depth + 1, timestamp) : [];
      result.push({
        id: createId('step'),
        text,
        done: false,
        createdAt: timestamp,
        ...(subtasks.length > 0 ? { subtasks } : {}),
      });
    }
  }
  return result;
}

/**
 * Finds a step anywhere in the 3-level tree by id or case-insensitive text,
 * returning both the step and its depth (1..3).
 */
export function findStepByIdOrText(
  steps: ActionStep[],
  query: { id?: string; text?: string },
  depth = 1
): { step: ActionStep; depth: number } | null {
  const targetId = query.id?.trim();
  const targetText = query.text?.trim().toLowerCase();

  for (const step of steps) {
    if (targetId && step.id === targetId) {
      return { step, depth };
    }
    if (!targetId && targetText && step.text.trim().toLowerCase() === targetText) {
      return { step, depth };
    }
    if (step.subtasks && step.subtasks.length > 0) {
      const found = findStepByIdOrText(step.subtasks, query, depth + 1);
      if (found) return found;
    }
  }

  // Soft partial text fallback if exact match not found
  if (!targetId && targetText) {
    for (const step of steps) {
      const low = step.text.trim().toLowerCase();
      if (low.includes(targetText) || targetText.includes(low)) {
        return { step, depth };
      }
      if (step.subtasks && step.subtasks.length > 0) {
        const found = findStepByIdOrText(step.subtasks, query, depth + 1);
        if (found) return found;
      }
    }
  }

  return null;
}

/**
 * Adds a step at Level 1 (`parentStepId == null`) or as a subtask under `parentStepId`
 * (only when parent depth < MAX_STEP_DEPTH). Returns `{ steps, added }`.
 */
export function addSubtaskInTree(
  steps: ActionStep[],
  parentStepId: string | null,
  text: string,
  nestedRawSubtasks?: unknown,
  depth = 1,
  timestamp: string = nowIso()
): { steps: ActionStep[]; added: boolean } {
  const trimmed = text.trim();
  if (!trimmed) return { steps, added: false };

  if (!parentStepId) {
    const subtasks = buildStepTreeFromAI(nestedRawSubtasks, 2, timestamp);
    const newStep: ActionStep = {
      id: createId('step'),
      text: trimmed,
      done: false,
      createdAt: timestamp,
      ...(subtasks.length > 0 ? { subtasks } : {}),
    };
    return { steps: [...steps, newStep], added: true };
  }

  let added = false;
  const next = steps.map((step) => {
    if (step.id === parentStepId) {
      if (depth >= MAX_STEP_DEPTH) return step;
      const subtasks = buildStepTreeFromAI(nestedRawSubtasks, depth + 2, timestamp);
      const child: ActionStep = {
        id: createId('step'),
        text: trimmed,
        done: false,
        createdAt: timestamp,
        ...(subtasks.length > 0 ? { subtasks } : {}),
      };
      added = true;
      return {
        ...step,
        subtasks: [...(step.subtasks ?? []), child],
      };
    }
    if (step.subtasks && step.subtasks.length > 0) {
      const res = addSubtaskInTree(
        step.subtasks,
        parentStepId,
        trimmed,
        nestedRawSubtasks,
        depth + 1,
        timestamp
      );
      if (res.added) {
        added = true;
        return { ...step, subtasks: res.steps };
      }
    }
    return step;
  });

  return { steps: next, added };
}

export function toggleStepInTree(
  steps: ActionStep[],
  stepId: string,
  timestamp: string = nowIso()
): ActionStep[] {
  return steps.map((step) => {
    if (step.id === stepId) {
      const nextDone = !step.done;
      return { ...step, done: nextDone, doneAt: nextDone ? timestamp : undefined };
    }
    if (step.subtasks && step.subtasks.length > 0) {
      return { ...step, subtasks: toggleStepInTree(step.subtasks, stepId, timestamp) };
    }
    return step;
  });
}

export function editStepInTree(
  steps: ActionStep[],
  stepId: string,
  newText: string
): ActionStep[] {
  const trimmed = newText.trim();
  if (!trimmed) return steps;
  return steps.map((step) => {
    if (step.id === stepId) {
      return { ...step, text: trimmed };
    }
    if (step.subtasks && step.subtasks.length > 0) {
      return { ...step, subtasks: editStepInTree(step.subtasks, stepId, trimmed) };
    }
    return step;
  });
}

export function deleteStepInTree(steps: ActionStep[], stepId: string): ActionStep[] {
  return steps
    .filter((step) => step.id !== stepId)
    .map((step) =>
      step.subtasks && step.subtasks.length > 0
        ? { ...step, subtasks: deleteStepInTree(step.subtasks, stepId) }
        : step
    );
}

/**
 * Recursively counts all incomplete steps across all levels (1..3).
 */
export function countOpenSteps(steps: ActionStep[]): number {
  let count = 0;
  for (const s of steps) {
    if (!s.done) count += 1;
    if (s.subtasks && s.subtasks.length > 0) {
      count += countOpenSteps(s.subtasks);
    }
  }
  return count;
}

/**
 * Returns the first open top-level step, falling back to the first open
 * descendant if a top-level step is checked while a subtask remains open.
 */
export function getFirstOpenStep(steps: ActionStep[]): ActionStep | null {
  for (const s of steps) {
    if (!s.done) return s;
  }
  for (const s of steps) {
    if (s.subtasks && s.subtasks.length > 0) {
      const child = getFirstOpenStep(s.subtasks);
      if (child) return child;
    }
  }
  return null;
}

/**
 * Formats nested steps cleanly for AI context snapshots.
 */
export function formatStepsForContext(steps: ActionStep[], indent = 0): string {
  const pad = '  '.repeat(indent);
  const lines: string[] = [];
  for (const s of steps) {
    const mark = s.done ? '[x]' : '[ ]';
    lines.push(`${pad}- ${mark} [stepId:${s.id}] ${s.text}`);
    if (s.subtasks && s.subtasks.length > 0) {
      lines.push(formatStepsForContext(s.subtasks, indent + 1));
    }
  }
  return lines.join('\n');
}
