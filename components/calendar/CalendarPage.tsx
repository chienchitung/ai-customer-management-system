import React, { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Customer } from '../../types';
import { t, tf } from '../../localization';
import { addDays } from '../../lib/dates';
import { formatDate } from '../../lib/format';
import { CalendarItem, CalendarKind, calendarItems, monthGrid, shiftMonth, weekStart } from '../../lib/meetings';
import { useMediaQuery } from '../../hooks/useMediaQuery';
import { useNow } from '../../hooks/useNow';
import { PlusIcon } from '../icons';
import { MeetingDraft } from './MeetingModal';

const KINDS: CalendarKind[] = ['meeting', 'action', 'expiry'];
const TONE: Record<CalendarKind, string> = {
  meeting: 'bg-emerald-100 text-emerald-900 dark:bg-emerald-500/20 dark:text-emerald-100',
  action: 'bg-amber-100 text-amber-900 dark:bg-amber-500/20 dark:text-amber-100',
  expiry: 'bg-violet-100 text-violet-900 dark:bg-violet-500/25 dark:text-violet-100',
};
const DOT: Record<CalendarKind, string> = { meeting: 'bg-emerald-600', action: 'bg-amber-500', expiry: 'bg-violet-500' };
const MAX_IN_CELL = 3;

const CalendarPage: React.FC<{
  customers: Customer[];
  language: 'en' | 'zh';
  onOpenCustomer: (id: string) => void;
  onOpenMeeting: (draft: MeetingDraft) => void;
}> = ({ customers, language, onOpenCustomer, onOpenMeeting }) => {
  const { today } = useNow();
  const isPhone = useMediaQuery('(max-width: 767px)');
  const [view, setView] = useState<'month' | 'week'>('month');
  const [selected, setSelected] = useState(today);
  const [hidden, setHidden] = useState<Set<CalendarKind>>(new Set());
  const mode = isPhone ? 'month' : view;

  const days = useMemo(() => (mode === 'month' ? monthGrid(selected) : Array.from({ length: 7 }, (_, i) => addDays(weekStart(selected), i))), [mode, selected]);
  const byDay = useMemo(() => {
    const all = calendarItems(customers, days[0], days[days.length - 1]);
    return new Map([...all].map(([day, items]) => [day, items.filter(i => !hidden.has(i.kind))]));
  }, [customers, days, hidden]);
  const month = selected.slice(0, 7);
  const [y, m] = month.split('-').map(Number);
  const heading = mode === 'month'
    ? new Intl.DateTimeFormat(language === 'zh' ? 'zh-TW' : 'en-US', { year: 'numeric', month: 'long' }).format(new Date(y, m - 1, 1))
    : `${formatDate(days[0], language)} – ${formatDate(days[6], language)}`;
  const move = (by: number) => setSelected(s => (mode === 'month' ? shiftMonth(s, by) : addDays(s, by * 7)));

  const open = (i: CalendarItem) => (i.meeting ? onOpenMeeting({ customerId: i.customer.id, meeting: i.meeting }) : onOpenCustomer(i.customer.id));
  const describe = (i: CalendarItem) => `${t(`meetings.kinds.${i.kind}`, language)}: ${i.kind === 'meeting' ? `${i.time} ${i.customer.name}, ${i.title}` : `${i.title}, ${i.customer.name}`}`;

  const chip = (i: CalendarItem) => (
    <button key={i.key} onClick={() => open(i)} title={describe(i)} aria-label={describe(i)}
      className={`w-full text-left text-xs px-1.5 py-1 rounded truncate hover:brightness-95 ${TONE[i.kind]} ${i.meeting?.logged ? 'opacity-70 line-through decoration-1' : ''}`}>
      {i.time && <span className="font-semibold tabular-nums">{i.time} </span>}{i.kind === 'meeting' ? i.customer.name : i.title}
    </button>
  );

  const agendaRow = (i: CalendarItem) => (
    <li key={i.key}>
      <button onClick={() => open(i)} className="w-full text-left flex items-start gap-3 px-3 py-2.5 hover:bg-secondary/50">
        <span className={`w-2 h-2 rounded-full mt-1.5 flex-shrink-0 ${DOT[i.kind]}`} aria-hidden="true" />
        <span className="min-w-0 flex-grow">
          <span className={`block text-sm font-medium break-words ${i.meeting?.logged ? 'text-text-secondary line-through decoration-1' : ''}`}>{i.title}</span>
          <span className="block text-xs text-text-secondary">{i.meeting ? `${i.meeting.start}–${i.meeting.end}` : t(`meetings.kinds.${i.kind}`, language)} · {i.customer.name} · {i.customer.company}</span>
        </span>
      </button>
    </li>
  );

  const dayPanel = (
    <section className="card overflow-hidden xl:w-80 flex-shrink-0 self-start w-full" aria-label={t('meetings.dayAgenda', language)}>
      <div className="flex items-center justify-between gap-2 p-3 border-b border-border">
        <h2 className="card-title">{formatDate(selected, language)}{selected === today && ` · ${t('dates.today', language)}`}</h2>
        <button onClick={() => onOpenMeeting({ date: selected })} className="btn btn-ghost btn-sm text-primary"><PlusIcon className="w-4 h-4" />{t('meetings.schedule', language)}</button>
      </div>
      {byDay.get(selected)?.length ? <ul className="divide-y divide-border">{byDay.get(selected)!.map(agendaRow)}</ul>
        : <p className="p-3 text-sm text-text-secondary">{t('meetings.emptyDay', language)}</p>}
    </section>
  );

  // Phones list the days that have something, instead of a grid too small to read.
  const monthDays = days.filter(d => d.startsWith(month) && byDay.get(d)?.length);
  const agendaDay = (d: string) => (
    <section key={d} aria-label={formatDate(d, language)}>
      <h2 className={`text-xs font-medium mb-1.5 ${d === today ? 'text-primary' : 'text-text-secondary'}`}>{formatDate(d, language)}{d === today && ` · ${t('dates.today', language)}`}</h2>
      <ul className="card divide-y divide-border overflow-hidden">{byDay.get(d)!.map(agendaRow)}</ul>
    </section>
  );
  const earlier = today.startsWith(month) ? monthDays.filter(d => d < today) : [];
  const agenda = monthDays.length ? <>
    {earlier.length > 0 && (
      <details>
        <summary className="text-sm text-text-secondary cursor-pointer py-1">{tf('meetings.earlier', language, { n: earlier.length })}</summary>
        <div className="space-y-4 mt-2">{earlier.map(agendaDay)}</div>
      </details>
    )}
    {monthDays.slice(earlier.length).map(agendaDay)}
  </> : <p className="card p-8 text-center text-sm text-text-secondary">{t('meetings.emptyMonth', language)}</p>;

  return (
    <div className="h-full overflow-y-auto -mx-4 md:-mx-6 px-4 md:px-6">
      <div className="max-w-7xl mx-auto pb-8 space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <button onClick={() => move(-1)} className="btn btn-secondary btn-icon" aria-label={t('meetings.previous', language)}><ChevronLeft className="w-4 h-4" /></button>
          <button onClick={() => move(1)} className="btn btn-secondary btn-icon" aria-label={t('meetings.following', language)}><ChevronRight className="w-4 h-4" /></button>
          <button onClick={() => setSelected(today)} className="btn btn-secondary">{t('dates.today', language)}</button>
          <p className="text-base font-semibold px-1" aria-live="polite">{heading}</p>
          <span className="flex-grow" />
          {!isPhone && (
            <div role="group" aria-label={t('meetings.view', language)} className="flex rounded-md border border-border p-0.5 text-sm">
              {(['month', 'week'] as const).map(v => (
                <button key={v} aria-pressed={view === v} onClick={() => setView(v)} className={`px-3 py-1 rounded ${view === v ? 'bg-secondary text-text-primary font-medium' : 'text-text-secondary hover:text-text-primary'}`}>{t(`meetings.${v}`, language)}</button>
              ))}
            </div>
          )}
          <button onClick={() => onOpenMeeting({ date: selected < today ? today : selected })} className="btn btn-primary"><PlusIcon className="w-4 h-4" />{t('meetings.schedule', language)}</button>
        </div>
        <div role="group" aria-label={t('meetings.show', language)} className="flex flex-wrap gap-1.5">
          {KINDS.map(k => (
            <button key={k} aria-pressed={!hidden.has(k)} onClick={() => setHidden(prev => { const next = new Set(prev); if (!next.delete(k)) next.add(k); return next; })}
              className={`btn btn-sm btn-secondary ${hidden.has(k) ? 'text-text-secondary line-through' : ''}`}><span className={`w-2 h-2 rounded-full ${hidden.has(k) ? 'border border-current' : DOT[k]}`} />{t(`meetings.kinds.${k}`, language)}</button>
          ))}
        </div>

        {isPhone ? <div className="space-y-4">{agenda}</div> : (
          <div className="flex flex-col xl:flex-row gap-4">
            <div className="card overflow-hidden flex-grow min-w-0">
              <div className="grid grid-cols-7 border-b border-border text-xs font-medium text-text-secondary" aria-hidden="true">
                {days.slice(0, 7).map(d => <span key={d} className="px-2 py-1.5 text-center">{new Intl.DateTimeFormat(language === 'zh' ? 'zh-TW' : 'en-US', { weekday: 'short' }).format(new Date(`${d}T00:00`))}</span>)}
              </div>
              <ol className="grid grid-cols-7 gap-px bg-border">
                {days.map(d => {
                  const items = byDay.get(d) ?? [];
                  const shown = mode === 'week' || items.length <= MAX_IN_CELL ? items : items.slice(0, MAX_IN_CELL - 1);
                  return (
                    <li key={d} className={`p-1 space-y-1 min-w-0 ${mode === 'week' ? 'min-h-[22rem]' : 'min-h-[6.75rem]'} ${d === selected ? 'bg-secondary' : 'bg-surface'}`}>
                      <button onClick={() => setSelected(d)} aria-pressed={d === selected} aria-current={d === today ? 'date' : undefined} aria-label={`${formatDate(d, language)}, ${tf('meetings.count', language, { n: items.length })}`}
                        className={`min-w-[24px] h-6 px-1.5 rounded-full text-xs tabular-nums ${d === today ? 'bg-primary text-on-primary font-semibold' : mode === 'week' || d.startsWith(month) ? 'text-text-primary hover:bg-border' : 'text-text-secondary hover:bg-border'}`}>{Number(d.slice(8))}</button>
                      {shown.map(chip)}
                      {shown.length < items.length && <button onClick={() => setSelected(d)} className="block w-full text-left text-xs px-1.5 py-1 rounded text-text-secondary hover:bg-border">{tf('meetings.more', language, { n: items.length - shown.length })}</button>}
                    </li>
                  );
                })}
              </ol>
            </div>
            {dayPanel}
          </div>
        )}
      </div>
    </div>
  );
};

export default CalendarPage;
