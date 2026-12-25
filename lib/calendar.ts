import { addDays } from './dates';

// Calendar hand-off for a next action: a Google Calendar template link and an
// .ics file (Outlook / Apple Calendar). Neither needs extra OAuth permissions.

export interface CalendarEvent {
  title: string;
  details: string;
  /** Event date, 'YYYY-MM-DD'. All day unless start and end are given. */
  date: string;
  start?: Date;
  end?: Date;
  location?: string;
  guest?: string;
}

const compact = (iso: string) => iso.replace(/-/g, '');
const utc = (d: Date) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');

export const googleCalendarUrl = (e: CalendarEvent) => {
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: e.title,
    details: e.details,
    dates: e.start && e.end ? `${utc(e.start)}/${utc(e.end)}` : `${compact(e.date)}/${compact(addDays(e.date, 1))}`, // all-day: end date is exclusive
    ...(e.location ? { location: e.location } : {}),
    ...(e.guest ? { add: e.guest } : {}),
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
};

/** RFC 5545 text escaping. */
const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');

export const icsFile = (e: CalendarEvent, uid: string, now = new Date()) => {
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Pulse CRM//Next action//EN',
    'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT',
    `UID:${uid}@pulse-crm`,
    `DTSTAMP:${utc(now)}`,
    ...(e.start && e.end
      ? [`DTSTART:${utc(e.start)}`, `DTEND:${utc(e.end)}`]
      : [`DTSTART;VALUE=DATE:${compact(e.date)}`, `DTEND;VALUE=DATE:${compact(addDays(e.date, 1))}`]),
    ...(e.location ? [`LOCATION:${esc(e.location)}`] : []),
    `SUMMARY:${esc(e.title)}`,
    `DESCRIPTION:${esc(e.details)}`,
    'END:VEVENT',
    'END:VCALENDAR',
    '',
  ].join('\r\n');
};
