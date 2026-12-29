import type { PlanoAtivo } from '../types/protocol';

export type PlanChange = {
  path: (string | number)[];
  before: unknown;
  after: unknown;
};

// Walk the actual prescriptions, independent of the summary supplied by the agent.
// Position is significant for exercises and sets. Object key order is not.
export function planDiff(previous: PlanoAtivo, proposed: PlanoAtivo): PlanChange[] {
  const changes: PlanChange[] = [];
  function compare(before: unknown, after: unknown, path: PlanChange['path']) {
    if (before === after) return;
    if (Array.isArray(before) && Array.isArray(after)) {
      for (let i = 0; i < Math.max(before.length, after.length); i++)
        compare(before[i], after[i], [...path, i]);
      return;
    }
    if (isRecord(before) && isRecord(after)) {
      const keys = new Set([...Object.keys(before), ...Object.keys(after)]);
      for (const k of keys) {
        compare(
          Object.hasOwn(before, k) ? before[k] : undefined,
          Object.hasOwn(after, k) ? after[k] : undefined,
          [...path, k],
        );
      }
      return;
    }
    // Keep an added/removed object intact, including any null or empty fields.
    changes.push({ path, before, after });
  }
  compare(previous, proposed, []);
  return changes;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}
