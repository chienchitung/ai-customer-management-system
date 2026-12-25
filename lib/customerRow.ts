import { Customer, CustomerStatus } from '../types';

// Maps Customer objects to rows of public.customers (see supabase/migrations).

export interface CustomerRow {
  id: string;
  name: string;
  company: string;
  email: string;
  status: CustomerStatus;
  deal_value: number | null;
  deal_currency?: string;
  last_contact: string | null;
  next_action: Customer['nextAction'] | null;
  products?: NonNullable<Customer['products']>;
  meetings?: NonNullable<Customer['meetings']>;
  key_contacts: NonNullable<Customer['keyContacts']>;
  pain_points: string[];
  competitors: string[];
  closed_reason: string | null;
  status_history: NonNullable<Customer['statusHistory']>;
  interactions: Customer['interactions'];
  created_at?: string;
}

export const toRow = (c: Customer): CustomerRow => ({
  id: c.id,
  name: c.name,
  company: c.company,
  email: c.email ?? '',
  status: c.status,
  deal_value: typeof c.dealValue === 'number' ? c.dealValue : null,
  deal_currency: c.dealCurrency || 'USD',
  last_contact: c.lastContact || null,
  next_action: c.nextAction ?? null,
  products: c.products ?? [],
  meetings: c.meetings ?? [],
  key_contacts: c.keyContacts ?? [],
  pain_points: c.customerPainPoints ?? [],
  competitors: c.competitors ?? [],
  closed_reason: c.closedReason ?? null,
  status_history: c.statusHistory ?? [],
  interactions: c.interactions,
  ...(c.createdAt ? { created_at: c.createdAt } : {}),
});

export const fromRow = (r: CustomerRow): Customer => ({
  id: r.id,
  name: r.name,
  company: r.company,
  email: r.email ?? '',
  status: r.status,
  dealValue: r.deal_value === null || r.deal_value === undefined ? undefined : Number(r.deal_value),
  dealCurrency: r.deal_currency || 'USD',
  lastContact: r.last_contact ?? '',
  nextAction: r.next_action ?? undefined,
  products: r.products ?? [],
  meetings: r.meetings ?? [],
  keyContacts: r.key_contacts ?? [],
  customerPainPoints: r.pain_points ?? [],
  competitors: r.competitors ?? [],
  closedReason: r.closed_reason ?? undefined,
  statusHistory: r.status_history ?? [],
  interactions: r.interactions ?? [],
  createdAt: r.created_at,
});
