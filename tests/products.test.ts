import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'fs';
import { resolve } from 'path';
import { Customer, CustomerStatus, Product } from '../types';
import { expiringProducts, newProducts, productsLabel, productsTotal } from '../lib/products';
import { DocumentAnalysis, applyDocument, proposeChanges } from '../lib/documentAgent';
import { buildWorkList } from '../lib/insights';
import { CURRENCIES } from '../lib/currency';
import { fromRow, toRow } from '../lib/customerRow';

const TODAY = '2026-12-25';
const make = (id: string, over: Partial<Customer> = {}): Customer => ({
  id, name: id, company: 'C', email: '', status: CustomerStatus.CLOSED_WON, lastContact: TODAY, interactions: [], dealCurrency: 'USD', ...over,
});
const p = (name: string, over: Partial<Product> = {}): Product => ({ id: name, name, ...over });

describe('products', () => {
  it('lists what expires within 30 days or did recently, soonest first, except for lost deals', () => {
    const list = expiringProducts([
      make('a', { products: [p('soon', { expiresOn: '2027-01-24' }), p('later', { expiresOn: '2027-01-25' }), p('none')] }),
      make('b', { products: [p('past', { expiresOn: '2026-12-20' }), p('long gone', { expiresOn: '2026-11-24' })] }),
      make('c', { status: CustomerStatus.CLOSED_LOST, products: [p('lost', { expiresOn: TODAY })] }),
    ], TODAY);
    expect(list.map(x => [x.product.name, x.days])).toEqual([['past', -5], ['soon', 30]]);
  });

  it('adds up priced products and labels quantities', () => {
    const list = [p('A', { quantity: 40, unitPrice: 2000 }), p('B', { unitPrice: 12000 }), p('C')];
    expect(productsTotal(list)).toBe(92000);
    expect(productsTotal([p('C')])).toBeUndefined();
    expect(productsLabel(list)).toBe('A ×40; B; C');
  });

  it('takes new products from a document, and prices only in the deal\'s currency', () => {
    const a: DocumentAnalysis = {
      documentType: 'purchase_order', title: 'PO', summary: '', counterpartyName: '', counterpartyCompany: '', counterpartyEmail: '', matchedCustomerId: '',
      amount: 100, currency: 'EUR', products: [{ name: 'License', quantity: 2, unitPrice: 50, expiresOn: '2027-12-31' }, { name: ' setup ' }, { name: 'bad', expiresOn: 'next year', quantity: -1 }],
    };
    const c = make('a', { products: [p('Setup')] });
    expect(proposeChanges(c, a, TODAY).find(x => x.key === 'products')?.to).toBe('License ×2; bad');
    const both = applyDocument(c, a, ['dealValue', 'products'], 'log', TODAY);
    expect(both.products).toMatchObject([{ name: 'Setup' }, { name: 'License', quantity: 2, unitPrice: 50, expiresOn: '2027-12-31' }, { name: 'bad' }]);
    const onlyProducts = applyDocument(c, a, ['products'], 'log', TODAY); // the deal stays in USD
    expect(onlyProducts.products![1].unitPrice).toBeUndefined();
    expect(newProducts([], undefined)).toEqual([]);
  });

  it('survives the trip to the database', () => {
    const c = make('a', { products: [p('License', { expiresOn: '2027-01-01' })] });
    expect(fromRow(toRow(c)).products).toEqual(c.products);
  });
});

describe('work list', () => {
  it('shows a won deal only when a next step such as a renewal is planned', () => {
    expect(buildWorkList([make('a', { lastContact: '2026-01-01' })], TODAY)).toEqual([]);
    expect(buildWorkList([make('a', { nextAction: { description: 'renew', dueDate: TODAY } })], TODAY)[0].kind).toBe('dueToday');
  });

  it('ranks by value in one currency', () => {
    const due = { status: CustomerStatus.PROSPECT, nextAction: { description: 'x', dueDate: '2026-12-01' } };
    const list = [make('twd', { ...due, dealValue: 40000, dealCurrency: 'TWD' }), make('usd', { ...due, dealValue: 30000 })];
    expect(buildWorkList(list, TODAY, 7, c => c.dealValue! / (c.dealCurrency === 'TWD' ? 32 : 1)).map(i => i.customer.id)).toEqual(['usd', 'twd']);
  });
});

it('the database accepts exactly the currencies the app offers', () => {
  const dir = resolve(__dirname, '../supabase/migrations');
  const sql = readFileSync(resolve(dir, readdirSync(dir).filter(f => f.includes('currenc')).sort().at(-1)!), 'utf8');
  expect([...sql.matchAll(/'([A-Z]{3})'/g)].map(m => m[1]).sort()).toEqual([...CURRENCIES].sort());
});
