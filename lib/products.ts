import { Customer, CustomerStatus, Product } from '../types';
import { addDays, daysBetween } from './dates';
import { generateId } from './ids';

/** Expiry reminders start this many days ahead, and stay this long after the date has passed. */
export const EXPIRY_WINDOW_DAYS = 30;

export const productSubtotal = (p: Product) => (p.unitPrice === undefined ? undefined : p.unitPrice * (p.quantity ?? 1));

/** Sum of the priced products; undefined when none has a price. */
export const productsTotal = (products: Product[] = []): number | undefined => {
  const priced = products.map(productSubtotal).filter((n): n is number => n !== undefined);
  return priced.length ? priced.reduce((a, b) => a + b, 0) : undefined;
};

/** 'License ×40; Training' */
export const productsLabel = (products: Product[] = []) =>
  products.map(p => (p.quantity && p.quantity !== 1 ? `${p.name} ×${p.quantity}` : p.name)).join('; ');

export interface ExpiringProduct {
  customer: Customer;
  product: Product;
  /** Days until it expires; negative once it has. */
  days: number;
}

/** Products about to expire or recently expired, soonest first. Lost deals are left out; won ones are the point. */
export const expiringProducts = (customers: Customer[], today: string, window = EXPIRY_WINDOW_DAYS): ExpiringProduct[] => {
  const [from, to] = [addDays(today, -EXPIRY_WINDOW_DAYS), addDays(today, window)];
  return customers
    .filter(c => c.status !== CustomerStatus.CLOSED_LOST)
    .flatMap(customer => (customer.products ?? [])
      .filter(p => p.expiresOn && p.expiresOn >= from && p.expiresOn <= to)
      .map(product => ({ customer, product, days: daysBetween(today, product.expiresOn!) })))
    .sort((a, b) => a.days - b.days);
};

const isDate = (s?: string) => !!s && /^\d{4}-\d{2}-\d{2}$/.test(s);

export type ReadProduct = { name?: string; quantity?: number; unitPrice?: number; expiresOn?: string };

/** Products read by AI that the customer does not have yet, cleaned up. */
export const newProducts = (existing: Product[] = [], incoming: ReadProduct[] = []): Product[] => {
  const seen = new Set(existing.map(p => p.name.trim().toLowerCase()));
  return incoming.flatMap(p => {
    const name = p.name?.trim() ?? '';
    if (!name || seen.has(name.toLowerCase())) return [];
    seen.add(name.toLowerCase());
    return [{
      id: generateId(), name,
      ...(p.quantity && p.quantity > 0 ? { quantity: p.quantity } : {}),
      ...(p.unitPrice !== undefined && p.unitPrice >= 0 ? { unitPrice: p.unitPrice } : {}),
      ...(isDate(p.expiresOn) ? { expiresOn: p.expiresOn } : {}),
    }];
  });
};
