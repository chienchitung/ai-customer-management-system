import { Customer, CustomerStatus, Meeting } from '../types';
import { addDays, todayISO } from './dates';

// Meetings live on their customer. Times are the user's local wall-clock time.

export interface CustomerMeeting { customer: Customer; meeting: Meeting }

const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;

export const nowHHMM = (d = new Date()) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;

/** Local Date of a meeting's start or end. */
export const meetingDate = (m: Meeting, which: 'start' | 'end' = 'start') => {
  const [y, mo, d] = m.date.split('-').map(Number);
  const [h, mi] = m[which].split(':').map(Number);
  return new Date(y, mo - 1, d, h, mi);
};

/** '10:00' + 60 -> '11:00', stopping at the end of the day. */
export const addMinutes = (time: string, minutes: number) => {
  const [h, m] = time.split(':').map(Number);
  const total = Math.min(h * 60 + m + minutes, 23 * 60 + 59);
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
};

export const isValidMeeting = (m: Pick<Meeting, 'date' | 'start' | 'end'>) =>
  /^\d{4}-\d{2}-\d{2}$/.test(m.date) && HHMM.test(m.start) && HHMM.test(m.end) && m.start < m.end;

const bySchedule = (a: CustomerMeeting, b: CustomerMeeting) =>
  `${a.meeting.date} ${a.meeting.start}`.localeCompare(`${b.meeting.date} ${b.meeting.start}`);

export const allMeetings = (customers: Customer[]): CustomerMeeting[] =>
  customers.flatMap(customer => (customer.meetings ?? []).map(meeting => ({ customer, meeting }))).sort(bySchedule);

const hasEnded = (m: Meeting, today: string, now: string) => m.date < today || (m.date === today && m.end <= now);

/** Not over yet, soonest first. */
export const upcomingMeetings = (customers: Customer[], today = todayISO(), now = nowHHMM()) =>
  allMeetings(customers).filter(({ meeting: m }) => !m.logged && !hasEnded(m, today, now));

/** Over, but without a recorded outcome, most recent first. */
export const meetingsToLog = (customers: Customer[], today = todayISO(), now = nowHHMM()) =>
  allMeetings(customers).filter(({ meeting: m }) => !m.logged && hasEnded(m, today, now)).reverse();

/** Other meetings that overlap this time. Back-to-back meetings do not. */
export const conflictingMeetings = (customers: Customer[], m: Pick<Meeting, 'id' | 'date' | 'start' | 'end'>) =>
  allMeetings(customers).filter(({ meeting: o }) => o.id !== m.id && !o.logged && o.date === m.date && o.start < m.end && m.start < o.end);

export type CalendarKind = 'meeting' | 'action' | 'expiry';

export interface CalendarItem {
  key: string;
  kind: CalendarKind;
  date: string;
  time?: string;
  title: string;
  customer: Customer;
  meeting?: Meeting;
}

/** Meetings, next actions and product expiries between two dates, by day; meetings first, in time order. */
export const calendarItems = (customers: Customer[], from: string, to: string): Map<string, CalendarItem[]> => {
  const items: CalendarItem[] = customers.flatMap(customer => {
    const list: CalendarItem[] = (customer.meetings ?? []).map(meeting => (
      { key: meeting.id, kind: 'meeting', date: meeting.date, time: meeting.start, title: meeting.title, customer, meeting }));
    if (customer.status === CustomerStatus.CLOSED_LOST) return list; // the meetings stay as history
    if (customer.nextAction?.dueDate) list.push({ key: `${customer.id}-action`, kind: 'action', date: customer.nextAction.dueDate, title: customer.nextAction.description, customer });
    for (const p of customer.products ?? []) if (p.expiresOn) list.push({ key: `${customer.id}-${p.id}`, kind: 'expiry', date: p.expiresOn, title: p.name, customer });
    return list;
  });
  const order: Record<CalendarKind, number> = { meeting: 0, action: 1, expiry: 2 };
  const days = new Map<string, CalendarItem[]>();
  items
    .filter(i => i.date >= from && i.date <= to)
    .sort((a, b) => a.date.localeCompare(b.date) || order[a.kind] - order[b.kind] || (a.time ?? '').localeCompare(b.time ?? ''))
    .forEach(i => days.set(i.date, [...(days.get(i.date) ?? []), i]));
  return days;
};

/** Monday of the week. */
export const weekStart = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number);
  return addDays(iso, -((new Date(y, m - 1, d).getDay() + 6) % 7));
};

/** Whole weeks covering the month: 28 to 42 days, starting on a Monday. */
export const monthGrid = (iso: string): string[] => {
  const first = `${iso.slice(0, 7)}-01`;
  const last = addDays(shiftMonth(first, 1), -1);
  const days: string[] = [];
  for (let day = weekStart(first); day <= last || days.length % 7; day = addDays(day, 1)) days.push(day);
  return days;
};

/** The same day in another month, or that month's last day when it is shorter. */
export const shiftMonth = (iso: string, months: number) => {
  const [y, m, d] = iso.split('-').map(Number);
  const lastDay = new Date(y, m - 1 + months + 1, 0);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${lastDay.getFullYear()}-${pad(lastDay.getMonth() + 1)}-${pad(Math.min(d, lastDay.getDate()))}`;
};
