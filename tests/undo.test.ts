import { describe, expect, it } from 'vitest';
import { Customer, CustomerStatus, Interaction, InteractionType } from '../types';
import { undoChange } from '../lib/undo';

const note = (id: string): Interaction => ({ id, type: InteractionType.NOTE, date: '2026-12-01', summary: id });
const make = (id: string, over: Partial<Customer> = {}): Customer => ({
  id, name: id, company: 'C', email: '', status: CustomerStatus.LEAD, lastContact: '2026-12-01', interactions: [], ...over,
});

describe('undoChange', () => {
  const [a, b, c] = [make('a'), make('b'), make('c')];

  it('brings back a deleted customer where it was, keeping edits made since', () => {
    const edited = { ...c, interactions: [note('later')] };
    expect(undoChange([a, b, c], [a, c], [make('new'), a, edited])).toEqual([make('new'), b, a, edited]);
  });

  it('removes imported customers, except ones already worked on', () => {
    const touched = { ...b, name: 'edited' };
    expect(undoChange([a], [b, c, a], [touched, c, a])).toEqual([touched, a]);
  });

  it('takes back only the fields and log entries the action changed', () => {
    const before = make('a', { dealValue: 1, email: 'old', interactions: [note('old')] });
    const after = { ...before, dealValue: 2, email: 'doc', interactions: [note('doc'), note('old')] };
    const now = { ...after, email: 'mine', closedReason: 'later', interactions: [note('later'), ...after.interactions] };
    expect(undoChange([before], [after], [now])).toEqual([
      { ...before, email: 'mine', closedReason: 'later', interactions: [note('later'), note('old')] },
    ]);
  });

  it('restores the list exactly when nothing happened in between', () => {
    expect(undoChange([a, b, c], [b], [b])).toEqual([a, b, c]);
    expect(undoChange([a, b], [], [])).toEqual([a, b]);
  });
});
