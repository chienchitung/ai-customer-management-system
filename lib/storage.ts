import { CURRENCIES, normalizeCurrency } from './currency';
import { todayISO } from './dates';
import { generateId } from './ids';
import { productsLabel } from './products';
import { Customer, CustomerStatus, InteractionType } from '../types';

// Local persistence. Every read/write is guarded because storage can be
// unavailable (private mode, quota, blocked site data).

const CUSTOMERS_KEY = 'aicms.customers.v1';
const PREFS_KEY = 'aicms.prefs.v1';

export interface Prefs {
  language: 'en' | 'zh';
  theme: 'light' | 'dark';
  viewMode: 'list' | 'kanban';
  mainView: 'today' | 'management' | 'calendar' | 'dashboard';
  isAIAssistantOpen: boolean;
  sidebarCollapsed: boolean;
  dueReminders: boolean;
}

const defaultLanguage = (): Prefs['language'] =>
  typeof navigator !== 'undefined' && navigator.language?.toLowerCase().startsWith('en') ? 'en' : 'zh';

const defaultTheme = (): Prefs['theme'] =>
  typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';

export const loadPrefs = (): Prefs => {
  const defaults: Prefs = {
    language: defaultLanguage(),
    theme: defaultTheme(),
    viewMode: 'list',
    mainView: 'today',
    isAIAssistantOpen: false,
    sidebarCollapsed: false,
    dueReminders: false,
  };
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    return raw ? { ...defaults, ...JSON.parse(raw) } : defaults;
  } catch {
    return defaults;
  }
};

export const savePrefs = (prefs: Prefs) => {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    /* storage unavailable */
  }
};

/** The stored text, for noticing writes by another tab. */
export const readStoredCustomers = (): string | null => {
  try { return localStorage.getItem(CUSTOMERS_KEY); } catch { return null; }
};

/** Calls back when another tab saves the customer list. */
export const onStoredCustomers = (callback: (raw: string) => void) => {
  const listener = (e: StorageEvent) => { if (e.key === CUSTOMERS_KEY && e.newValue) callback(e.newValue); };
  window.addEventListener('storage', listener);
  return () => window.removeEventListener('storage', listener);
};

const BACKUP_KEY = 'aicms.customers.unreadable.v1';
let unreadable: string | null = null;

/** The original data when some of it could not be loaded this time; null otherwise. Clears once read. */
export const takeUnreadableData = () => { const raw = unreadable; unreadable = null; return raw; };

// The app saves over the stored list right after loading, so keep the original first.
const keepOriginal = (raw: string) => {
  unreadable = raw;
  try {
    const kept = localStorage.getItem(BACKUP_KEY);
    if (kept !== raw) localStorage.setItem(kept ? `${BACKUP_KEY}.${Date.now()}` : BACKUP_KEY, raw);
  } catch { /* storage full or unavailable; the copy is still offered for download */ }
};

/** Loads saved customers. One bad record never discards the others. */
export const loadCustomers = (fallback: Customer[]): Customer[] => {
  let raw: string | null = null;
  try { raw = localStorage.getItem(CUSTOMERS_KEY); } catch { /* storage unavailable */ }
  if (!raw) return fallback;
  const read = readCustomers(raw);
  if (!read || read.rejected) keepOriginal(raw);
  return read ? read.customers : fallback;
};

/** Returns false when the write failed, so the UI can warn the user. */
export const saveCustomers = (json: string): boolean => {
  try {
    localStorage.setItem(CUSTOMERS_KEY, json);
    return true;
  } catch {
    return false;
  }
};

const isCustomer = (c: any): c is Customer =>
  c && typeof c === 'object' &&
  (c.dealCurrency === undefined || CURRENCIES.includes(c.dealCurrency)) &&
  (c.dealValue === undefined || (Number.isFinite(c.dealValue) && c.dealValue >= 0)) &&
  (c.products === undefined || Array.isArray(c.products)) &&
  (c.meetings === undefined || Array.isArray(c.meetings)) &&
  typeof c.id === 'string' && typeof c.name === 'string' && typeof c.company === 'string' &&
  Object.values(CustomerStatus).includes(c.status) && Array.isArray(c.interactions);

/** An unsupported currency (saved by an older version) moves to the notes instead of making the record invalid. */
const repairCurrency = (c: any) => {
  if (!c || typeof c !== 'object' || c.dealCurrency === undefined || CURRENCIES.includes(c.dealCurrency)) return c;
  const known = normalizeCurrency(c.dealCurrency);
  if (known) return { ...c, dealCurrency: known };
  const { dealValue, dealCurrency, ...rest } = c;
  if (dealValue === undefined || dealValue === null || !Array.isArray(c.interactions)) return rest;
  const date = c.lastContact || todayISO();
  return { ...rest, interactions: [{ id: generateId(), type: InteractionType.NOTE, date, summary: `${dealCurrency} ${dealValue}` }, ...c.interactions] };
};

export const readCustomers = (json: string): { customers: Customer[]; rejected: number } | null => {
  try {
    const data = JSON.parse(json);
    const list = Array.isArray(data) ? data : data?.customers;
    if (!Array.isArray(list)) return null;
    const valid = list.map(repairCurrency).filter(isCustomer);
    return {
      rejected: list.length - valid.length,
      customers: valid.map((c: Customer) => ({
        ...c,
        email: c.email ?? '',
        lastContact: c.lastContact ?? '',
        interactions: c.interactions.filter(i => Object.values(InteractionType).includes(i?.type)),
      })),
    };
  } catch {
    return null;
  }
};

/** Parses a JSON customer list for import; null when any record is invalid, so nothing is imported by halves. */
export const parseCustomers = (json: string): Customer[] | null => {
  const read = readCustomers(json);
  return read && !read.rejected ? read.customers : null;
};

export const exportJSON = (customers: Customer[]) =>
  JSON.stringify({ version: 1, exportedAt: new Date().toISOString(), customers }, null, 2);

const csvCell = (v: unknown) => {
  let s = v === undefined || v === null ? '' : String(v);
  // Excel runs text starting with these as a formula; a leading ' makes it plain text (import strips it).
  if (typeof v === 'string' && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export const exportCSV = (customers: Customer[]) => {
  const header = ['Name', 'Company', 'Email', 'Status', 'Deal Value', 'Currency', 'Last Contact', 'Next Action', 'Due Date', 'Products', 'Key Contacts', 'Pain Points', 'Competitors', 'Closed Reason', 'Interactions'];
  const rows = customers.map(c => [
    c.name, c.company, c.email, c.status, c.dealValue ?? '', c.dealCurrency || 'USD', c.lastContact,
    c.nextAction?.description ?? '', c.nextAction?.dueDate ?? '',
    (c.products ?? []).map(p => `${productsLabel([p])}${p.expiresOn ? ` (${p.expiresOn})` : ''}`).join('; '),
    (c.keyContacts ?? []).map(k => `${k.name} (${k.title})`).join('; '),
    (c.customerPainPoints ?? []).join('; '), (c.competitors ?? []).join('; '),
    c.closedReason ?? '', c.interactions.length,
  ].map(csvCell).join(','));
  // BOM so Excel opens UTF-8 (Chinese) correctly.
  return '﻿' + [header.join(','), ...rows].join('\n');
};

export const downloadFile = (filename: string, content: string, mime: string) => {
  const url = URL.createObjectURL(new Blob([content], { type: mime }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 0);
};
