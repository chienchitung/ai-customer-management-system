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

/**
 * Applies edits made on top of `base` (what was on screen when loading began) to the freshly
 * loaded list. Everything the user did not touch comes from the server, so a stale cache is
 * never written back over newer data.
 */
export const mergeRemote = (base: Snapshot, current: Customer[], remote: Customer[]): Customer[] => {
  const { upserts, deletes } = diffCustomers(base, current);
  const edited = new Map(upserts.map(c => [c.id, c]));
  const remoteIds = new Set(remote.map(c => c.id));
  return [
    ...upserts.filter(c => !remoteIds.has(c.id)),
    ...remote.filter(c => !deletes.includes(c.id)).map(c => edited.get(c.id) ?? c),
  ];
};
