import React from 'react';
import { Product } from '../types';
import { t, tf } from '../localization';
import { formatMoney } from '../lib/currency';
import { generateId } from '../lib/ids';
import { productsTotal } from '../lib/products';
import { PlusIcon, TrashIcon } from './icons';

/** Form rows hold text while typing; toProducts turns them into data. */
export interface ProductRow { id: string; name: string; quantity: string; unitPrice: string; expiresOn: string }

export const toRows = (products: Product[] = []): ProductRow[] =>
  products.map(p => ({ id: p.id, name: p.name, quantity: p.quantity?.toString() ?? '', unitPrice: p.unitPrice?.toString() ?? '', expiresOn: p.expiresOn ?? '' }));

const isEmpty = (r: ProductRow) => !r.name.trim() && !r.quantity && !r.unitPrice && !r.expiresOn;

export const rowsMissingName = (rows: ProductRow[]) => rows.some(r => !isEmpty(r) && !r.name.trim());

export const toProducts = (rows: ProductRow[]): Product[] =>
  rows.filter(r => r.name.trim()).map(r => ({
    id: r.id,
    name: r.name.trim(),
    ...(Number(r.quantity) > 0 ? { quantity: Number(r.quantity) } : {}),
    ...(r.unitPrice !== '' && Number(r.unitPrice) >= 0 ? { unitPrice: Number(r.unitPrice) } : {}),
    ...(r.expiresOn ? { expiresOn: r.expiresOn } : {}),
  }));

export const ProductFields: React.FC<{
  rows: ProductRow[];
  onChange: (rows: ProductRow[]) => void;
  currency: string;
  dealValue: string;
  onUseTotal: (total: number) => void;
  language: 'en' | 'zh';
}> = ({ rows, onChange, currency, dealValue, onUseTotal, language }) => {
  const set = (id: string, patch: Partial<ProductRow>) => onChange(rows.map(r => (r.id === id ? { ...r, ...patch } : r)));
  const total = productsTotal(toProducts(rows));
  const field = (r: ProductRow, i: number, key: 'name' | 'quantity' | 'unitPrice' | 'expiresOn', props: React.InputHTMLAttributes<HTMLInputElement>, className: string) => (
    <label className={className}>
      <span className="block text-xs font-medium text-text-secondary mb-1">{t(`products.${key}`, language)}{key === 'unitPrice' ? ` (${currency})` : ''}</span>
      <input {...props} aria-label={`${t(`products.${key}`, language)} ${i + 1}`} value={r[key]} onChange={e => set(r.id, { [key]: e.target.value })} className="input" />
    </label>
  );
  return (
    <div>
      <h3 className="card-title">{t('products.title', language)}</h3>
      <div className="space-y-3 mt-3">
        {rows.map((r, i) => (
          <div key={r.id} className="grid grid-cols-2 md:grid-cols-[minmax(0,1fr),5.5rem,8.5rem,10rem,auto] gap-2 items-end rounded-md border border-border md:border-0 p-3 md:p-0">
            {field(r, i, 'name', { type: 'text' }, 'col-span-2 md:col-span-1')}
            {field(r, i, 'quantity', { type: 'number', min: 0, step: 'any' }, '')}
            {field(r, i, 'unitPrice', { type: 'number', min: 0, step: 'any' }, '')}
            {field(r, i, 'expiresOn', { type: 'date' }, '')}
            <button type="button" onClick={() => onChange(rows.filter(x => x.id !== r.id))} className="btn btn-ghost btn-icon justify-self-end hover:text-rose-600" aria-label={`${t('modal.remove', language)} ${r.name || i + 1}`}><TrashIcon className="w-4 h-4" /></button>
          </div>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2 mt-2">
        <button type="button" onClick={() => onChange([...rows, { id: generateId(), name: '', quantity: '', unitPrice: '', expiresOn: '' }])} className="btn btn-ghost btn-sm text-primary"><PlusIcon className="w-4 h-4" />{t('products.add', language)}</button>
        {total !== undefined && Number(dealValue || NaN) !== total && (
          <button type="button" onClick={() => onUseTotal(total)} className="btn btn-secondary btn-sm">{tf('products.useTotal', language, { amount: formatMoney(total, currency) })}</button>
        )}
      </div>
    </div>
  );
};
