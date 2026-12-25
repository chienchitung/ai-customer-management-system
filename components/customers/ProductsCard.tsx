import React from 'react';
import { Customer } from '../../types';
import { t, tf } from '../../localization';
import { formatMoney } from '../../lib/currency';
import { daysBetween, todayISO } from '../../lib/dates';
import { formatDate } from '../../lib/format';
import { EXPIRY_WINDOW_DAYS, productSubtotal } from '../../lib/products';

/** '12/31 · 6 days left', in amber when close and red once past. */
export const ExpiryText: React.FC<{ date: string; language: 'en' | 'zh' }> = ({ date, language }) => {
  const days = daysBetween(todayISO(), date);
  const tone = days < 0 ? 'text-rose-700 dark:text-rose-400 font-medium' : days <= EXPIRY_WINDOW_DAYS ? 'text-amber-700 dark:text-amber-400 font-medium' : 'text-text-secondary';
  const left = days < 0 ? tf('products.expiredAgo', language, { n: -days }) : days === 0 ? t('products.expiresToday', language) : tf('products.daysLeft', language, { n: days });
  return <span className={tone}>{formatDate(date, language)} · {left}</span>;
};

export const ProductsCard: React.FC<{ customer: Customer; language: 'en' | 'zh'; onEdit: () => void }> = ({ customer, language, onEdit }) => {
  const currency = customer.dealCurrency || 'USD';
  return (
    <section className="part">
      <div className="flex items-center justify-between gap-2 mb-2">
        <h3 className="card-title">{t('products.title', language)}</h3>
        <button onClick={onEdit} className="btn btn-ghost btn-sm -mr-2">{t(customer.products?.length ? 'products.edit' : 'products.add', language)}</button>
      </div>
      {!customer.products?.length ? <p className="text-sm text-text-secondary">{t('products.none', language)}</p> : (
        <ul className="divide-y divide-border">
          {customer.products.map(p => {
            const subtotal = productSubtotal(p);
            return (
              <li key={p.id} className="py-2 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 text-sm">
                <span className="min-w-0 break-words"><span className="font-medium">{p.name}</span>{p.quantity !== undefined && <span className="text-text-secondary tabular-nums"> × {p.quantity.toLocaleString('en-US')}</span>}</span>
                <span className="flex flex-wrap gap-x-4 text-xs">
                  {p.expiresOn && <ExpiryText date={p.expiresOn} language={language} />}
                  {subtotal !== undefined && <span className="tabular-nums text-sm">{formatMoney(subtotal, currency)}</span>}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
};
