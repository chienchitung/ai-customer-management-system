import { Customer } from '../types';

export interface SearchHit { customer: Customer; /** Where the words were found, when the name and company do not show it. */ found?: string }

/** The words around the first match, on one line. */
const excerpt = (text: string, term: string) => {
  const line = text.replace(/\s+/g, ' ').trim();
  const at = Math.max(0, line.toLowerCase().indexOf(term));
  const from = Math.max(0, at - 12);
  return `${from ? '…' : ''}${line.slice(from, at + 60)}${line.length > at + 60 ? '…' : ''}`;
};

/** Customers by name, company, contact or email first, then by products, meetings and what was logged. Without words: the latest contacted. */
export const searchCustomers = (customers: Customer[], query: string, limit = 20): SearchHit[] => {
  const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (!terms.length) return [...customers].sort((a, b) => b.lastContact.localeCompare(a.lastContact)).slice(0, 6).map(customer => ({ customer }));
  const direct: SearchHit[] = [];
  const inside: SearchHit[] = [];
  for (const customer of customers) {
    const names = `${customer.name} ${customer.company}`.toLowerCase();
    const details = [
      customer.email, ...(customer.keyContacts ?? []).flatMap(k => [k.name, k.title]), ...(customer.products ?? []).map(p => p.name),
      ...(customer.meetings ?? []).map(m => m.title), customer.nextAction?.description, ...customer.interactions.map(i => i.summary),
    ].filter((d): d is string => !!d);
    const missing = terms.filter(term => !names.includes(term));
    if (!missing.length) { direct.push({ customer }); continue; }
    if (!missing.every(term => details.some(d => d.toLowerCase().includes(term)))) continue;
    inside.push({ customer, found: excerpt(details.find(d => d.toLowerCase().includes(missing[0]))!, missing[0]) });
  }
  return [...direct, ...inside].slice(0, limit);
};
