import React, { useEffect, useRef, useState } from 'react';
import Modal from '../Modal';
import { MarkdownRenderer } from '../Markdown';
import { aiErrorMessage } from '../Dialogs';
import { CalendarIcon, SparklesIcon, TrashIcon } from '../icons';
import { Customer, Meeting } from '../../types';
import { t, tf } from '../../localization';
import { googleCalendarUrl, icsFile } from '../../lib/calendar';
import { todayISO } from '../../lib/dates';
import { generateId } from '../../lib/ids';
import { addMinutes, conflictingMeetings, isValidMeeting, meetingDate } from '../../lib/meetings';
import { downloadFile } from '../../lib/storage';
import { MEETING_BRIEF_PROMPT, salesSystemInstruction, streamText } from '../../services/geminiService';

/** What the dialog opens with: an existing meeting, or a customer and day to start from. */
export interface MeetingDraft { customerId?: string; meeting?: Meeting; date?: string }

const calendarEvent = (customer: Customer, m: Meeting) => ({
  title: `${m.title} · ${customer.name}`,
  details: [customer.company, m.notes].filter(Boolean).join('\n'),
  date: m.date, start: meetingDate(m), end: meetingDate(m, 'end'), location: m.location, guest: customer.email || undefined,
});

export const MeetingModal: React.FC<{
  draft: MeetingDraft;
  customers: Customer[];
  language: 'en' | 'zh';
  onClose: () => void;
  onSave: (customerId: string, meeting: Meeting) => void;
  onDelete: (meetingId: string) => void;
  onLog: (customerId: string, meeting: Meeting) => void;
}> = ({ draft, customers, language, onClose, onSave, onDelete, onLog }) => {
  const [initial] = useState(() => {
    const m = draft.meeting;
    const customer = customers.find(c => c.id === draft.customerId);
    return {
      customerId: draft.customerId ?? '',
      title: m?.title ?? (customer ? tf('meetings.defaultTitle', language, { company: customer.company }) : ''),
      date: m?.date ?? draft.date ?? todayISO(), start: m?.start ?? '10:00', end: m?.end ?? '11:00',
      location: m?.location ?? '', notes: m?.notes ?? '',
    };
  });
  const [form, setForm] = useState(initial);
  const [error, setError] = useState('');
  const [brief, setBrief] = useState<{ text: string; loading: boolean; error?: string } | null>(null);
  const abort = useRef<AbortController | null>(null);
  useEffect(() => () => abort.current?.abort(), []);

  const set = (patch: Partial<typeof form>) => { setForm(f => ({ ...f, ...patch })); setError(''); };
  const customer = customers.find(c => c.id === form.customerId);
  const saved = draft.meeting;
  const meeting: Meeting = {
    id: saved?.id ?? 'new', title: form.title.trim(), date: form.date, start: form.start, end: form.end,
    ...(form.location.trim() ? { location: form.location.trim() } : {}),
    ...(form.notes.trim() ? { notes: form.notes.trim() } : {}),
    ...(saved?.logged ? { logged: true } : {}),
  };
  const conflicts = isValidMeeting(meeting) ? conflictingMeetings(customers, meeting) : [];

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customer) return setError(t('meetings.needCustomer', language));
    if (!meeting.title) return setError(t('meetings.needTitle', language));
    if (!isValidMeeting(meeting)) return setError(t('meetings.badTime', language));
    onSave(customer.id, saved ? meeting : { ...meeting, id: generateId() });
  };

  const loadBrief = async () => {
    if (!customer) return;
    const controller = new AbortController();
    abort.current = controller;
    setBrief({ text: '', loading: true });
    try {
      const text = await streamText([{ role: 'user', text: MEETING_BRIEF_PROMPT }], salesSystemInstruction(customer, language), partial => setBrief({ text: partial, loading: true }), controller.signal);
      setBrief({ text, loading: false });
    } catch (err) {
      if ((err as Error).name !== 'AbortError') setBrief({ text: '', loading: false, error: aiErrorMessage(err, language) });
    }
  };

  const label = 'block text-xs font-medium text-text-secondary mb-1';
  const isUrl = /^https?:\/\//i.test(saved?.location ?? '');
  return (
    <Modal size="md" isOpen onClose={onClose} confirmClose={form !== initial ? t('modal.discard', language) : undefined} title={t(saved ? 'meetings.edit' : 'meetings.schedule', language)}>
      <form onSubmit={submit} noValidate className="space-y-4">
        <label className="block"><span className={label}>{t('meetings.customer', language)} *</span>
          <select autoFocus={!form.customerId} value={form.customerId} className="input" onChange={e => {
            const next = customers.find(c => c.id === e.target.value);
            const untouched = !form.title || (customer && form.title === tf('meetings.defaultTitle', language, { company: customer.company }));
            set({ customerId: e.target.value, ...(next && untouched ? { title: tf('meetings.defaultTitle', language, { company: next.company }) } : {}) });
          }}>
            <option value="" disabled>{t('meetings.pickCustomer', language)}</option>
            {customers.map(c => <option key={c.id} value={c.id}>{c.name} · {c.company}</option>)}
          </select>
        </label>
        <label className="block"><span className={label}>{t('meetings.title', language)} *</span>
          <input value={form.title} onChange={e => set({ title: e.target.value })} className="input" />
        </label>
        <div className="grid grid-cols-2 sm:grid-cols-[1fr,8rem,8rem] gap-3">
          <label className="col-span-2 sm:col-span-1"><span className={label}>{t('meetings.date', language)}</span>
            <input type="date" value={form.date} onChange={e => set({ date: e.target.value })} className="input" /></label>
          <label><span className={label}>{t('meetings.start', language)}</span>
            {/* Moving the start keeps the length. */}
            <input type="time" value={form.start} className="input" onChange={e => {
              const start = e.target.value;
              const [a, b] = [form.start, form.end].map(x => Number(x.slice(0, 2)) * 60 + Number(x.slice(3)));
              set({ start, ...(start && b > a ? { end: addMinutes(start, b - a) } : {}) });
            }} /></label>
          <label><span className={label}>{t('meetings.end', language)}</span>
            <input type="time" value={form.end} onChange={e => set({ end: e.target.value })} className="input" /></label>
        </div>
        {conflicts.length > 0 && (
          <p role="status" className="text-sm text-amber-800 dark:text-amber-300">
            {t('meetings.conflict', language)} {conflicts.map(({ customer: c, meeting: m }) => `${m.start}–${m.end} ${m.title} (${c.name})`).join('; ')}
          </p>
        )}
        <label className="block"><span className={label}>{t('meetings.location', language)}</span>
          <input value={form.location} onChange={e => set({ location: e.target.value })} className="input" placeholder={t('meetings.locationHint', language)} /></label>
        <label className="block"><span className={label}>{t('meetings.notes', language)}</span>
          <textarea rows={3} value={form.notes} onChange={e => set({ notes: e.target.value })} className="input" /></label>

        {saved && customer && (
          <div className="flex flex-wrap gap-1.5 border-t border-border pt-3">
            {isUrl && <a href={saved.location} target="_blank" rel="noopener noreferrer" className="btn btn-primary btn-sm">{t('meetings.join', language)}</a>}
            {!saved.logged && <button type="button" disabled={form !== initial} onClick={() => onLog(customer.id, saved)} className="btn btn-secondary btn-sm">{t('meetings.log', language)}</button>}
            <button type="button" onClick={loadBrief} disabled={brief?.loading} className="btn btn-secondary btn-sm"><SparklesIcon className="w-4 h-4 text-primary" />{t(brief?.loading ? 'generating' : 'meetings.brief', language)}</button>
            <a href={googleCalendarUrl(calendarEvent(customer, saved))} target="_blank" rel="noopener noreferrer" className="btn btn-ghost btn-sm"><CalendarIcon className="w-4 h-4" />{t('calendar.google', language)}</a>
            <button type="button" className="btn btn-ghost btn-sm" title={t('calendar.icsTitle', language)}
              onClick={() => downloadFile(`${customer.name}-${saved.date}.ics`, icsFile(calendarEvent(customer, saved), saved.id), 'text/calendar;charset=utf-8')}>.ics</button>
          </div>
        )}
        {brief && (brief.text || brief.error) && (
          <div className="rounded-md border border-border bg-secondary/40 p-3 max-h-72 overflow-y-auto" aria-live="polite">
            {brief.error ? <p role="alert" className="text-sm text-rose-700 dark:text-rose-400">{brief.error}</p> : <MarkdownRenderer content={brief.text} />}
          </div>
        )}
        {error && <p role="alert" className="text-sm text-rose-700 dark:text-rose-400">{error}</p>}
        <div className="flex justify-end gap-2">
          {saved && <button type="button" onClick={() => onDelete(saved.id)} className="btn btn-ghost mr-auto hover:text-rose-600"><TrashIcon className="w-4 h-4" />{t('meetings.delete', language)}</button>}
          <button type="button" onClick={onClose} className="btn btn-secondary">{t('modal.cancel', language)}</button>
          <button type="submit" className="btn btn-primary">{t('meetings.save', language)}</button>
        </div>
      </form>
    </Modal>
  );
};

/** After the meeting: what came out of it, and what happens next. */
export const MeetingOutcomeModal: React.FC<{
  customer: Customer;
  meeting: Meeting;
  language: 'en' | 'zh';
  onClose: () => void;
  onSave: (summary: string, next: { description: string; dueDate: string } | null) => void;
}> = ({ customer, meeting, language, onClose, onSave }) => {
  const [summary, setSummary] = useState('');
  const [next, setNext] = useState('');
  const [due, setDue] = useState('');
  return (
    <Modal size="md" isOpen onClose={onClose} confirmClose={summary.trim() || next.trim() ? t('modal.discard', language) : undefined} title={`${t('meetings.log', language)} · ${customer.name}`}>
      <form className="space-y-4" onSubmit={e => { e.preventDefault(); if (summary.trim()) onSave(summary.trim(), next.trim() ? { description: next.trim(), dueDate: due } : null); }}>
        <p className="text-sm text-text-secondary">{meeting.title} · {meeting.date} {meeting.start}–{meeting.end}</p>
        <label className="block"><span className="block text-xs font-medium text-text-secondary mb-1">{t('meetings.outcome', language)} *</span>
          <textarea autoFocus rows={4} value={summary} onChange={e => setSummary(e.target.value)} className="input" /></label>
        <div className="grid sm:grid-cols-[1fr,11rem] gap-3">
          <label><span className="block text-xs font-medium text-text-secondary mb-1">{t('completeAction.next', language)}</span>
            <input value={next} onChange={e => setNext(e.target.value)} className="input" placeholder={customer.nextAction?.description} /></label>
          <label><span className="block text-xs font-medium text-text-secondary mb-1">{t('modal.nextActionDueDate', language)}</span>
            <input type="date" value={due} onChange={e => setDue(e.target.value)} className="input" /></label>
        </div>
        {customer.nextAction && <p className="text-xs text-text-secondary">{t('meetings.keepsNext', language)}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="btn btn-secondary">{t('modal.cancel', language)}</button>
          <button type="submit" disabled={!summary.trim()} className="btn btn-primary">{t('meetings.saveOutcome', language)}</button>
        </div>
      </form>
    </Modal>
  );
};
