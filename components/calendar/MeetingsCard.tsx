import React from 'react';
import { Customer, Meeting } from '../../types';
import { t } from '../../localization';
import { friendlyDate } from '../../lib/format';
import { meetingsToLog, upcomingMeetings } from '../../lib/meetings';
import { useNow } from '../../hooks/useNow';
import { MeetingDraft } from './MeetingModal';

/** The customer's next meetings, and past ones whose outcome is still missing. */
export const MeetingsCard: React.FC<{
  customer: Customer;
  language: 'en' | 'zh';
  onOpenMeeting: (draft: MeetingDraft) => void;
  onLogMeeting: (customerId: string, meeting: Meeting) => void;
}> = ({ customer, language, onOpenMeeting, onLogMeeting }) => {
  const { today, time } = useNow();
  const next = upcomingMeetings([customer], today, time);
  const toLog = meetingsToLog([customer], today, time);
  const row = (m: Meeting, action?: React.ReactNode) => (
    <li key={m.id} className="py-2 flex items-center gap-3 text-sm">
      <button onClick={() => onOpenMeeting({ customerId: customer.id, meeting: m })} className="flex-grow min-w-0 text-left hover:text-primary">
        <span className="block font-medium truncate">{m.title}</span>
        <span className="block text-xs text-text-secondary truncate">{friendlyDate(m.date, language)} · {m.start}–{m.end}{m.location && ` · ${m.location}`}</span>
      </button>
      {action}
    </li>
  );
  return (
    <section className="part">
      <div className="flex items-center justify-between gap-2 mb-1">
        <h3 className="card-title">{t('meetings.next', language)}</h3>
        <button onClick={() => onOpenMeeting({ customerId: customer.id })} className="btn btn-secondary btn-sm">{t('meetings.schedule', language)}</button>
      </div>
      {!next.length && !toLog.length && <p className="text-sm text-text-secondary">{t('meetings.none', language)}</p>}
      <ul className="divide-y divide-border">
        {toLog.map(({ meeting: m }) => row(m, <button onClick={() => onLogMeeting(customer.id, m)} className="btn btn-primary btn-sm">{t('meetings.log', language)}</button>))}
        {next.map(({ meeting: m }) => row(m))}
      </ul>
    </section>
  );
};
