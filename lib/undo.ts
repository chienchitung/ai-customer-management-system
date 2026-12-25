import { Customer, Interaction } from '../types';

// Undo reverses one action, not everything since. Restoring a snapshot of the whole list would
// also erase whatever the user did between the action and pressing Undo.

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** Reverts what the action did to the log: drops entries it added, returns ones it changed or removed. */
const revertInteractions = (before: Interaction[], after: Interaction[], current: Interaction[]): Interaction[] => {
  const was = new Map(before.map(i => [i.id, i]));
  const became = new Map(after.map(i => [i.id, i]));
  const now = new Set(current.map(i => i.id));
  return [
    ...current
      .filter(i => was.has(i.id) || !became.has(i.id))
      .map(i => (was.has(i.id) && same(i, became.get(i.id)) ? was.get(i.id)! : i)),
    ...before.filter(i => !became.has(i.id) && !now.has(i.id)),
  ];
};

const revertCustomer = (before: Customer, after: Customer, current: Customer): Customer => {
  const next = { ...current } as Record<string, unknown>;
  const [b, a] = [before, after] as unknown as Record<string, unknown>[];
  for (const key of new Set([...Object.keys(b), ...Object.keys(a)])) {
    if (same(b[key], a[key])) continue; // the action did not touch this field
    if (key === 'interactions') next[key] = revertInteractions(before.interactions, after.interactions, current.interactions);
    else if (same(next[key], a[key])) next[key] = b[key]; // unless the user has changed it again since
  }
  return next as unknown as Customer;
};

/** The current list with the change from `before` to `after` taken back, and all later edits kept. */
export const undoChange = (before: Customer[], after: Customer[], current: Customer[]): Customer[] => {
  const was = new Map(before.map(c => [c.id, c]));
  const became = new Map(after.map(c => [c.id, c]));
  const result = current
    // Customers the action added go away, unless the user has worked on them since.
    .filter(c => was.has(c.id) || !became.has(c.id) || !same(c, became.get(c.id)))
    .map(c => {
      const [b, a] = [was.get(c.id), became.get(c.id)];
      return b && a ? revertCustomer(b, a, c) : c;
    });
  // Customers the action removed come back where they were.
  const present = new Set(result.map(c => c.id));
  before.forEach((c, i) => {
    if (!became.has(c.id) && !present.has(c.id)) result.splice(Math.min(i, result.length), 0, c);
  });
  return result;
};
