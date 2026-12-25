import { describe, expect, it } from 'vitest';
import { Customer, CustomerStatus, Meeting } from '../types';
import { addMinutes, calendarItems, conflictingMeetings, isValidMeeting, meetingsToLog, monthGrid, shiftMonth, upcomingMeetings, weekStart } from '../lib/meetings';
import { googleCalendarUrl, icsFile } from '../lib/calendar';
import { buildWorkList } from '../lib/insights';

const TODAY = '2026-12-16'; // a Wednesday
const meet = (id: string, date: string, start: string, end: string, over: Partial<Meeting> = {}): Meeting => ({ id, title: id, date, start, end, ...over });
const make = (id: string, over: Partial<Customer> = {}): Customer => ({
  id, name: id, company: 'C', email: '', status: CustomerStatus.PROSPECT, lastContact: TODAY, interactions: [], ...over,
});

describe('meetings', () => {
  const list = [
    make('a', { meetings: [meet('later', TODAY, '15:00', '16:00'), meet('over', TODAY, '08:00', '09:00'), meet('old', '2026-12-01', '10:00', '11:00', { logged: true })] }),
    make('b', { meetings: [meet('running', TODAY, '08:30', '09:30'), meet('yesterday', '2026-12-15', '10:00', '11:00')] }),
  ];

  it('separates what is still ahead from what needs an outcome', () => {
    expect(upcomingMeetings(list, TODAY, '09:00').map(m => m.meeting.id)).toEqual(['running', 'later']);
    expect(meetingsToLog(list, TODAY, '09:00').map(m => m.meeting.id)).toEqual(['over', 'yesterday']);
  });

  it('finds overlaps across customers, but not back-to-back meetings or itself', () => {
    const ids = (start: string, end: string, id = 'new') => conflictingMeetings(list, { id, date: TODAY, start, end }).map(m => m.meeting.id);
    expect(ids('15:30', '15:45')).toEqual(['later']);
    expect(ids('16:00', '17:00')).toEqual([]);
    expect(ids('14:00', '17:00', 'later')).toEqual([]);
  });

  it('checks times and keeps a shifted end within the day', () => {
    expect(isValidMeeting(meet('x', TODAY, '10:00', '10:00'))).toBe(false);
    expect(isValidMeeting(meet('x', '', '10:00', '11:00'))).toBe(false);
    expect(addMinutes('10:15', 60)).toBe('11:15');
    expect(addMinutes('23:30', 60)).toBe('23:59');
  });

  it('counts a planned meeting as the next step', () => {
    const c = make('x', { lastContact: '2026-01-01' });
    expect(buildWorkList([c], TODAY)[0].kind).toBe('stale');
    expect(buildWorkList([{ ...c, meetings: [meet('m', '2026-12-20', '10:00', '11:00')] }], TODAY)).toEqual([]);
  });
});

describe('calendar', () => {
  it('collects meetings, follow-ups and expiries by day, meetings first', () => {
    const due = { nextAction: { description: 'call', dueDate: TODAY }, products: [{ id: 'p', name: 'License', expiresOn: TODAY }, { id: 'q', name: 'None' }] };
    const days = calendarItems([
      make('a', { ...due, meetings: [meet('m2', TODAY, '15:00', '16:00'), meet('m1', TODAY, '09:00', '10:00'), meet('out', '2027-02-01', '09:00', '10:00')] }),
      make('lost', { ...due, status: CustomerStatus.CLOSED_LOST }),
    ], '2026-12-01', '2026-12-31');
    expect([...days.keys()]).toEqual([TODAY]);
    expect(days.get(TODAY)!.map(i => i.title)).toEqual(['m1', 'm2', 'call', 'License']);
  });

  it('builds whole weeks and moves between months of different lengths', () => {
    const grid = monthGrid('2026-12-16');
    expect([grid[0], grid.at(-1), grid.length]).toEqual(['2026-11-30', '2027-01-03', 35]);
    expect(monthGrid('2027-02-10')).toHaveLength(28);
    expect(shiftMonth('2027-01-31', 1)).toBe('2027-02-28');
    expect(shiftMonth('2027-01-15', -1)).toBe('2026-12-15');
    expect(weekStart('2026-12-20')).toBe('2026-12-14');
  });

  it('hands timed events to other calendars', () => {
    const e = { title: 'T', details: 'D', date: TODAY, start: new Date(Date.UTC(2026, 11, 16, 2)), end: new Date(Date.UTC(2026, 11, 16, 3)), location: 'Taipei', guest: 'a@x.com' };
    const url = new URL(googleCalendarUrl(e));
    expect(url.searchParams.get('dates')).toBe('20261216T020000Z/20261216T030000Z');
    expect(url.searchParams.get('add')).toBe('a@x.com');
    expect(icsFile(e, 'u')).toContain('DTSTART:20261216T020000Z\r\nDTEND:20261216T030000Z\r\nLOCATION:Taipei');
  });
});
