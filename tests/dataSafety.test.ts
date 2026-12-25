import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Customer, CustomerStatus } from '../types';
import { DocumentAnalysis, applyDocument, prefillFromDocument, proposeChanges } from '../lib/documentAgent';
import { exportCSV, exportJSON, loadCustomers, parseCustomers, takeUnreadableData } from '../lib/storage';
import { buildImport } from '../lib/csvImport';
import { mergeRemote, snapshotOf } from '../lib/sync';
import { normalizeCurrency, readAmount } from '../lib/currency';
import { salesSystemInstruction } from '../services/geminiService';

const KEY = 'aicms.customers.v1';
const store = new Map<string, string>();
vi.stubGlobal('localStorage', {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, v),
  removeItem: (k: string) => void store.delete(k),
});
beforeEach(() => { store.clear(); takeUnreadableData(); });

const make = (id: string, over: Partial<Customer> = {}): Customer => ({
  id, name: `N ${id}`, company: `C ${id}`, email: '', status: CustomerStatus.LEAD, lastContact: '2026-12-01', interactions: [], dealValue: 100, dealCurrency: 'TWD', ...over,
});
const doc = (over: Partial<DocumentAnalysis>): DocumentAnalysis => ({
  documentType: 'quote', title: 'Q', summary: 'S', counterpartyName: 'K', counterpartyCompany: 'K', counterpartyEmail: '', matchedCustomerId: '', ...over,
});
const demo = [make('demo')];

describe('currencies read by AI', () => {
  it('maps common names, and refuses unsupported or ambiguous ones', () => {
    expect(['nt$', 'NTD', 'usd', '€', 'RMB', '港幣'].map(normalizeCurrency)).toEqual(['TWD', 'TWD', 'USD', 'EUR', 'CNY', 'HKD']);
    expect(['BRL', 'INR', '$', '¥', ''].map(normalizeCurrency)).toEqual([null, null, null, null, null]);
    expect(readAmount(38000, 'brl')).toEqual({ unsupported: 'BRL 38,000' });
    expect(readAmount(5, undefined, 'TWD')).toEqual({ value: 5, currency: 'TWD' });
  });

  it('never stores an unsupported currency from a document, and the list survives a reload', () => {
    const c = make('a');
    const cny = doc({ amount: 38000, currency: 'BRL' });
    expect(proposeChanges(c, cny, '2026-12-25')).toEqual([]);
    const saved = applyDocument(c, cny, ['dealValue'], 'log', '2026-12-25');
    expect([saved.dealValue, saved.dealCurrency]).toEqual([100, 'TWD']);
    expect(prefillFromDocument(cny, '2026-12-25').dealValue).toBeUndefined();
    store.set(KEY, JSON.stringify([saved, make('b')]));
    expect(loadCustomers(demo).map(x => x.id)).toEqual(['a', 'b']);
  });

  it('notices a currency change even when the number is the same', () => {
    expect(proposeChanges(make('a'), doc({ amount: 100, currency: 'USD' }), '2026-12-25')[0]).toMatchObject({ from: 'TWD 100', to: 'USD 100' });
  });
});

describe('loading saved customers', () => {
  it('repairs a record an older version saved with an unsupported currency, keeping the amount as a note', () => {
    store.set(KEY, JSON.stringify([make('a', { dealCurrency: 'BRL', dealValue: 38000 }), make('b')]));
    const [a, b] = loadCustomers(demo);
    expect(a.dealValue).toBeUndefined();
    expect(a.interactions[0].summary).toBe('BRL 38000');
    expect(b.id).toBe('b');
    expect(takeUnreadableData()).toBeNull();
  });

  it('keeps the good records and a copy of the original when one cannot be read', () => {
    const raw = JSON.stringify([make('a'), { id: 'broken' }, null]);
    store.set(KEY, raw);
    expect(loadCustomers(demo).map(c => c.id)).toEqual(['a']);
    expect(takeUnreadableData()).toBe(raw);
    expect(store.get('aicms.customers.unreadable.v1')).toBe(raw);
  });

  it('keeps a copy when the stored text is not JSON at all', () => {
    store.set(KEY, '[{"id":');
    expect(loadCustomers(demo)).toBe(demo);
    expect(store.get('aicms.customers.unreadable.v1')).toBe('[{"id":');
  });

  it('imports an exported backup, but refuses a file with an invalid record', () => {
    expect(parseCustomers(exportJSON([make('a', { dealCurrency: 'INR' })]))).toHaveLength(1);
    expect(parseCustomers(JSON.stringify([make('a'), { id: 'x' }]))).toBeNull();
  });
});

describe('CSV', () => {
  it('neutralises formulas on export and restores the text on import', () => {
    const csv = exportCSV([make('a', { name: '=1+1', company: '@Acme' })]);
    expect(csv).toContain("'=1+1,'@Acme");
    expect(buildImport(csv, []).customers[0]).toMatchObject({ name: '=1+1', company: '@Acme' });
  });

  it('reports an unsupported currency instead of importing it as USD', () => {
    const r = buildImport('Name,Company,Amount,Currency\nA,X,1000,BRL\nB,Y,1000,NT$\nC,Z,1000,', []);
    expect(r.issues).toEqual([{ row: 2, reason: 'badCurrency', detail: 'BRL' }]);
    expect(r.customers.map(c => c.dealCurrency)).toEqual(['TWD', 'USD']);
  });
});

describe('mergeRemote', () => {
  it('takes the server version of anything untouched, and keeps edits made while loading', () => {
    const cached = [make('stale', { name: 'old' }), make('edited'), make('gone'), make('removed')];
    const base = snapshotOf(cached);
    const current = [make('new'), cached[0], { ...cached[1], name: 'my edit' }, cached[2]]; // 'removed' deleted here
    const remote = [make('stale', { name: 'newer on server' }), make('edited'), make('removed'), make('added elsewhere')];
    expect(mergeRemote(base, current, remote).map(c => [c.id, c.name])).toEqual([
      ['new', 'N new'], ['stale', 'newer on server'], ['edited', 'my edit'], ['added elsewhere', 'N added elsewhere'],
    ]);
  });
});

it('tells the AI the real deal currency', () => {
  expect(salesSystemInstruction(make('a'), 'en')).toContain('Estimated Deal Value: TWD 100');
});
