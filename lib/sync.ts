import { Customer } from '../types';

// Computes the minimal set of writes between the last synced state and the current state.

export type Snapshot = Map<string, string>;

export const snapshotOf = (customers: Customer[]): Snapshot =>
  new Map(customers.map(c => [c.id, JSON.stringify(c)]));

export const diffCustomers = (synced: Snapshot, current: Customer[]) => {
  const currentIds = new Set(current.map(c => c.id));
  const upserts = current.filter(c => synced.get(c.id) !== JSON.stringify(c));
  const deletes = [...synced.keys()].filter(id => !currentIds.has(id));
  return { upserts, deletes };
};

type Item = { id: string };
/** Also true for an empty list: a first entry on one side must merge with none on the other. */
const isItemList = (v: unknown): v is Item[] => Array.isArray(v) && v.every(i => typeof i?.id === 'string');
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** Keeps what either side added, and drops what either side removed. */
const mergeItems = (base: Item[], current: Item[], remote: Item[]): Item[] => {
  const was = new Map(base.map(i => [i.id, i]));
  const mine = new Map(current.map(i => [i.id, i]));
  const theirs = new Set(remote.map(i => i.id));
  return [
    ...current.filter(i => !theirs.has(i.id) && !same(was.get(i.id), i)),
    ...remote.filter(i => mine.has(i.id) || !was.has(i.id)).map(i => {
      const own = mine.get(i.id);
      return own && was.has(i.id) && !same(own, was.get(i.id)) ? own : i;
    }),
  ];
};

/** One customer changed on both sides: takes each field from the side that changed it; this side wins a tie. */
const mergeCustomer = (base: Customer | undefined, current: Customer, remote: Customer): Customer => {
  const [b, c, r] = [base ?? {}, current, remote] as Record<string, unknown>[];
  const out: Record<string, unknown> = { ...r };
  for (const key of new Set([...Object.keys(b), ...Object.keys(c), ...Object.keys(r)])) {
    if (same(c[key], b[key]) || same(c[key], r[key])) continue; // unchanged here
    if (isItemList(c[key]) && isItemList(r[key])) out[key] = mergeItems(isItemList(b[key]) ? b[key] : [], c[key], r[key]);
    else if (base || r[key] === undefined) out[key] = c[key]; // with no common past, the stored copy wins
  }
  if (!base || (!same(b.lastContact, c.lastContact) && !same(b.lastContact, r.lastContact))) {
    out.lastContact = [current.lastContact, remote.lastContact].sort().at(-1);
  }
  return out as unknown as Customer;
};

/**
 * Applies edits made on top of `base` (what was on screen when loading began) to the freshly
 * loaded list. Everything the user did not touch comes from the server, so a stale cache is
 * never written back over newer data. A customer changed on both sides is merged field by field.
 */
export const mergeRemote = (base: Snapshot, current: Customer[], remote: Customer[]): Customer[] => {
  const { upserts, deletes } = diffCustomers(base, current);
  const edited = new Map(upserts.map(c => [c.id, c]));
  const remoteIds = new Set(remote.map(c => c.id));
  return [
    ...upserts.filter(c => !remoteIds.has(c.id)),
    ...remote.filter(c => !deletes.includes(c.id)).map(c => {
      const mine = edited.get(c.id);
      const was = base.get(c.id);
      return mine ? mergeCustomer(was ? JSON.parse(was) : undefined, mine, c) : c;
    }),
  ];
};
