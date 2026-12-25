import { Customer, CustomerStatus, InteractionType } from '../types';
import { withStatus } from './insights';
import { generateId } from './ids';
import { normalizeCurrency, readAmount } from './currency';
import { ReadProduct, newProducts, productsLabel } from './products';

// The document agent: ComPDF turns a file into text, the model reads it, and these pure
// functions decide what that means for the CRM. Nothing here changes data on its own;
// the dialog shows every proposed change and the user picks which ones to apply.

export const DOCUMENT_KINDS = ['quote_request', 'quote', 'purchase_order', 'contract', 'invoice', 'other'] as const;
export type DocumentKind = (typeof DOCUMENT_KINDS)[number];

export interface DocumentAnalysis {
  documentType: DocumentKind;
  title: string;
  summary: string;
  counterpartyName: string;
  counterpartyCompany: string;
  counterpartyEmail: string;
  /** Id from the customer list given to the model, or '' when it found no match. */
  matchedCustomerId: string;
  amount?: number;
  currency?: string;
  keyDates?: { label: string; date: string }[];
  suggestedStatus?: string;
  nextActionDescription?: string;
  nextActionDueDate?: string;
  newPainPoints?: string[];
  newCompetitors?: string[];
  products?: ReadProduct[];
  /** Clauses or terms the rep should check before acting (payment terms, penalties, renewals). */
  watchItems?: string[];
}

// Models sometimes fill unknown fields with a placeholder instead of leaving them empty.
const PLACEHOLDER = /^(n\/?a|none|null|unknown|not (specified|applicable|available)|-+|—|不適用|無|未知|未提供|未註明|不詳)$/i;
const real = (s?: string) => (s && !PLACEHOLDER.test(s.trim()) ? s.trim() : '');

/** Blanks placeholder values such as "N/A" or "不適用" so they never reach the CRM. */
export const cleanAnalysis = (a: DocumentAnalysis): DocumentAnalysis => ({
  ...a,
  counterpartyName: real(a.counterpartyName),
  counterpartyCompany: real(a.counterpartyCompany),
  counterpartyEmail: real(a.counterpartyEmail),
  matchedCustomerId: real(a.matchedCustomerId),
  nextActionDescription: real(a.nextActionDescription),
  watchItems: (a.watchItems ?? []).map(real).filter(Boolean),
  newPainPoints: (a.newPainPoints ?? []).map(real).filter(Boolean),
  newCompetitors: (a.newCompetitors ?? []).map(real).filter(Boolean),
});

/** Whether the document names anyone a new customer could be created from. */
export const hasCounterparty = (a: DocumentAnalysis) => !!(a.counterpartyName || a.counterpartyCompany || a.counterpartyEmail);

export type MatchReason = 'email' | 'ai' | 'company';

const normCompany = (s: string) =>
  s.toLowerCase()
    .replace(/股份有限公司|有限公司|公司|\b(inc|corp|corporation|co|ltd|llc|limited|gmbh|plc)\b\.?/g, '')
    .replace(/[\s.,()（）&-]+/g, '');

/** Picks the customer a document belongs to. An exact email beats the model's guess, which beats a company-name match. */
export const matchCustomer = (a: DocumentAnalysis, customers: Customer[]): { customerId: string; reason: MatchReason } | null => {
  const email = a.counterpartyEmail.trim().toLowerCase();
  if (email) {
    const byEmail = customers.find(c => c.email.trim().toLowerCase() === email);
    if (byEmail) return { customerId: byEmail.id, reason: 'email' };
  }
  if (a.matchedCustomerId && customers.some(c => c.id === a.matchedCustomerId)) {
    return { customerId: a.matchedCustomerId, reason: 'ai' };
  }
  const company = normCompany(a.counterpartyCompany);
  if (company.length >= 2) {
    const byCompany = customers.filter(c => normCompany(c.company) === company);
    if (byCompany.length === 1) return { customerId: byCompany[0].id, reason: 'company' };
  }
  return null;
};

export type ChangeKey = 'dealValue' | 'status' | 'nextAction' | 'products' | 'painPoints' | 'competitors';

export interface ProposedChange {
  key: ChangeKey;
  from: string;
  to: string;
}

const STAGE_ORDER = [CustomerStatus.LEAD, CustomerStatus.PROSPECT, CustomerStatus.NEGOTIATION, CustomerStatus.CLOSED_WON];
const isISODate = (s?: string) => !!s && /^\d{4}-\d{2}-\d{2}$/.test(s);
const newItems = (existing: string[] | undefined, incoming: string[] | undefined) => {
  const seen = new Set((existing ?? []).map(s => s.trim().toLowerCase()));
  return (incoming ?? []).map(s => s.trim()).filter(s => s && !seen.has(s.toLowerCase()));
};

/**
 * Lists the changes a document implies for a customer. The stage only moves forward, and never
 * to Closed (Lost): a document alone is not enough evidence to lose a deal.
 */
export const proposeChanges = (customer: Customer, a: DocumentAnalysis, today: string): ProposedChange[] => {
  const changes: ProposedChange[] = [];
  const amount = readAmount(a.amount, a.currency, customer.dealCurrency || 'USD');
  if (amount.value && (amount.value !== customer.dealValue || amount.currency !== (customer.dealCurrency || 'USD'))) {
    changes.push({
      key: 'dealValue',
      from: customer.dealValue ? `${customer.dealCurrency || 'USD'} ${customer.dealValue.toLocaleString('en-US')}` : '',
      to: `${amount.currency} ${amount.value.toLocaleString('en-US')}`,
    });
  }
  const target = STAGE_ORDER.find(s => s === a.suggestedStatus);
  const current = STAGE_ORDER.indexOf(customer.status);
  if (target && current !== -1 && STAGE_ORDER.indexOf(target) > current) {
    changes.push({ key: 'status', from: customer.status, to: target });
  }
  if (a.nextActionDescription?.trim()) {
    const due = isISODate(a.nextActionDueDate) && a.nextActionDueDate! >= today ? a.nextActionDueDate! : today;
    changes.push({ key: 'nextAction', from: customer.nextAction?.description ?? '', to: `${a.nextActionDescription.trim()} (${due})` });
  }
  const products = newProducts(customer.products, a.products);
  if (products.length) changes.push({ key: 'products', from: '', to: productsLabel(products) });
  const pains = newItems(customer.customerPainPoints, a.newPainPoints);
  if (pains.length) changes.push({ key: 'painPoints', from: '', to: pains.join('; ') });
  const rivals = newItems(customer.competitors, a.newCompetitors);
  if (rivals.length) changes.push({ key: 'competitors', from: '', to: rivals.join('; ') });
  return changes;
};

/** The document's products, without prices when those are in another currency than the deal's. */
const pricedIn = (a: DocumentAnalysis, dealCurrency: string): ReadProduct[] => {
  const matches = !a.currency?.trim() || normalizeCurrency(a.currency) === dealCurrency;
  return (a.products ?? []).map(p => (matches ? p : { ...p, unitPrice: undefined }));
};

/** One interaction-log line for the document, so the history shows what was read and what to watch. */
export const documentLogText = (a: DocumentAnalysis, fileName: string, typeLabel: string, watchLabel: string) => {
  const head = `${typeLabel}「${a.title || fileName}」(${fileName})`;
  const watch = (a.watchItems ?? []).filter(Boolean);
  return `${head}: ${a.summary.trim()}${watch.length ? `\n${watchLabel}: ${watch.join('; ')}` : ''}`;
};

/** Applies the selected changes and logs the document as a note. */
export const applyDocument = (
  customer: Customer,
  a: DocumentAnalysis,
  selected: ChangeKey[],
  logText: string,
  today: string,
): Customer => {
  const pick = new Set(selected);
  let c: Customer = { ...customer };
  const amount = readAmount(a.amount, a.currency, customer.dealCurrency || 'USD');
  if (pick.has('dealValue') && amount.value) {
    c.dealValue = amount.value;
    c.dealCurrency = amount.currency;
  }
  if (pick.has('status')) {
    const target = STAGE_ORDER.find(s => s === a.suggestedStatus);
    if (target) c = withStatus(c, target, today);
    // The win/loss panel on the dashboard reads closedReason; the document is the evidence.
    if (target === CustomerStatus.CLOSED_WON && !c.closedReason) c.closedReason = a.title || a.summary;
  }
  if (pick.has('nextAction') && a.nextActionDescription?.trim()) {
    const due = isISODate(a.nextActionDueDate) && a.nextActionDueDate! >= today ? a.nextActionDueDate! : today;
    c.nextAction = { description: a.nextActionDescription.trim(), dueDate: due };
  }
  if (pick.has('products')) c.products = [...(c.products ?? []), ...newProducts(c.products, pricedIn(a, c.dealCurrency || 'USD'))];
  if (pick.has('painPoints')) c.customerPainPoints = [...(c.customerPainPoints ?? []), ...newItems(c.customerPainPoints, a.newPainPoints)];
  if (pick.has('competitors')) c.competitors = [...(c.competitors ?? []), ...newItems(c.competitors, a.newCompetitors)];
  c.interactions = [{ id: generateId(), type: InteractionType.NOTE, date: today, summary: logText }, ...c.interactions];
  c.lastContact = !c.lastContact || today > c.lastContact ? today : c.lastContact;
  return c;
};

/** Prefill for the new-customer form when the document is from someone not in the CRM yet. */
export const prefillFromDocument = (a: DocumentAnalysis, today: string): Partial<Customer> => ({
  name: a.counterpartyName || a.counterpartyCompany,
  company: a.counterpartyCompany || a.counterpartyName,
  email: a.counterpartyEmail,
  dealValue: readAmount(a.amount, a.currency).value,
  dealCurrency: readAmount(a.amount, a.currency).currency,
  products: newProducts([], pricedIn(a, readAmount(a.amount, a.currency).currency ?? 'USD')),
  customerPainPoints: a.newPainPoints ?? [],
  competitors: a.newCompetitors ?? [],
  nextAction: a.nextActionDescription?.trim()
    ? { description: a.nextActionDescription.trim(), dueDate: isISODate(a.nextActionDueDate) && a.nextActionDueDate! >= today ? a.nextActionDueDate! : today }
    : undefined,
});
