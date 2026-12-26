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
  meeting: 'bg-ink text-surface hover:bg-ink/90',
  action: 'bg-surface text-text-primary border border-border hover:border-text-secondary',
  expiry: 'bg-marker-soft text-text-primary border border-marker hover:border-text-secondary',
};
/** The same three looks as small marks: solid, outlined, yellow. */
const MARK: Record<CalendarKind, string> = { meeting: 'bg-ink border border-ink', action: 'border border-text-secondary', expiry: 'bg-marker border border-marker' };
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
      className={`w-full text-left text-xs px-1.5 py-1 rounded truncate transition-colors ${TONE[i.kind]} ${i.meeting?.logged ? 'opacity-70 line-through decoration-1' : ''}`}>
      {i.time && <span className="font-semibold tabular-nums">{i.time} </span>}{i.kind === 'meeting' ? i.customer.name : i.title}
    </button>
  );

  const agendaRow = (i: CalendarItem) => (
    <li key={i.key}>
      <button onClick={() => open(i)} className="w-full text-left grid grid-cols-[5.5rem_minmax(0,1fr)] gap-2 py-3 group">
        <span className={`text-[13px] leading-5 tabular-nums ${i.meeting ? 'font-medium' : 'text-text-secondary'}`}>{i.meeting ? `${i.meeting.start}–${i.meeting.end}` : t(`meetings.kinds.${i.kind}`, language)}</span>
        <span className="min-w-0">
          <span className={`block text-sm font-medium break-words group-hover:underline underline-offset-4 decoration-border ${i.meeting?.logged ? 'text-text-secondary line-through decoration-1' : ''}`}>{i.title}</span>
          <span className="block text-[13px] text-text-secondary">{i.customer.name} · {i.customer.company}</span>
        </span>
      </button>
    </li>
  );

  const dayPanel = (
    <section className="border-t border-text-primary xl:w-72 flex-shrink-0 self-start w-full" aria-label={t('meetings.dayAgenda', language)}>
      <div className="flex items-center justify-between gap-2 py-2 border-b border-border">
        <h2 className="card-title">{formatDate(selected, language)}{selected === today && ` · ${t('dates.today', language)}`}</h2>
        <button onClick={() => onOpenMeeting({ date: selected })} className="btn btn-ghost btn-sm text-primary -mr-2"><PlusIcon className="w-4 h-4" />{t('meetings.schedule', language)}</button>
      </div>
      {byDay.get(selected)?.length ? <ul className="divide-y divide-border">{byDay.get(selected)!.map(agendaRow)}</ul>
        : <p className="py-4 text-sm text-text-secondary">{t('meetings.emptyDay', language)}</p>}
    </section>
  );

  // Phones get a compact month to pick a day from, then the agenda from that day on.
  const laterDays = days.filter(d => d.startsWith(month) && d > selected && byDay.get(d)?.length);
  const agendaDay = (d: string) => (
    <section key={d} aria-label={formatDate(d, language)} className="border-t border-text-primary pt-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className={`text-base font-semibold `}>{formatDate(d, language)}{d === today && ` · ${t('dates.today', language)}`}</h2>
        {d === selected && <button onClick={() => onOpenMeeting({ date: d })} className="btn btn-secondary btn-sm">{t('meetings.schedule', language)}</button>}
      </div>
      {byDay.get(d)?.length ? <ul className="divide-y divide-border">{byDay.get(d)!.map(agendaRow)}</ul> : <p className="py-3 text-sm text-text-secondary">{t('meetings.emptyDay', language)}</p>}
    </section>
  );
  const phoneMonth = (
    <ol className="grid grid-cols-7">
      {days.map(d => {
        const kinds = KINDS.filter(k => byDay.get(d)?.some(i => i.kind === k));
        return (
          <li key={d}>
            <button onClick={() => setSelected(d)} aria-pressed={d === selected} aria-current={d === today ? 'date' : undefined} aria-label={`${formatDate(d, language)}, ${tf('meetings.count', language, { n: byDay.get(d)?.length ?? 0 })}`}
              className={`w-full h-12 rounded-md flex flex-col items-center justify-center gap-1 text-[15px] tabular-nums ${d === today ? `bg-marker text-on-marker font-semibold ${d === selected ? 'ring-2 ring-inset ring-ink' : ''}` : d === selected ? 'bg-ink text-surface font-semibold' : d.startsWith(month) ? '' : 'text-text-secondary'}`}>
              {Number(d.slice(8))}
              <span className="flex gap-0.5 h-1.5">{kinds.map(k => <span key={k} className={`w-1.5 h-1.5 rounded-[1px] ${d === today ? 'bg-on-marker' : d === selected ? 'bg-surface' : MARK[k]}`} />)}</span>
            </button>
          </li>
        );
      })}
    </ol>
  );

  return (
    <div className="h-full overflow-y-auto -mx-4 md:-mx-8 px-4 md:px-8">
      <div className="max-w-7xl mx-auto pb-10 space-y-4">
        <div className="flex flex-wrap items-center gap-x-1 gap-y-3">
          <p className="text-xl md:text-2xl font-semibold mr-auto md:mr-3" aria-live="polite">{heading}</p>
          <button onClick={() => move(-1)} className="btn btn-ghost btn-icon" aria-label={t('meetings.previous', language)}><ChevronLeft className="w-5 h-5" /></button>
          <button onClick={() => setSelected(today)} className="btn btn-ghost">{t('dates.today', language)}</button>
          <button onClick={() => move(1)} className="btn btn-ghost btn-icon" aria-label={t('meetings.following', language)}><ChevronRight className="w-5 h-5" /></button>
          <span className="hidden md:block flex-grow" />
          {!isPhone && (
            <div role="group" aria-label={t('meetings.view', language)} className="flex rounded-md bg-secondary p-[3px] text-sm mr-2">
              {(['month', 'week'] as const).map(v => (
                <button key={v} aria-pressed={view === v} onClick={() => setView(v)} className={`px-3 h-[30px] rounded ${view === v ? 'bg-surface text-text-primary font-medium shadow-sm' : 'text-text-secondary hover:text-text-primary'}`}>{t(`meetings.${v}`, language)}</button>
              ))}
            </div>
          )}
          <button onClick={() => onOpenMeeting({ date: selected < today ? today : selected })} className="btn btn-primary hidden md:inline-flex">{t('meetings.schedule', language)}</button>
        </div>
        <div role="group" aria-label={t('meetings.show', language)} className="flex flex-wrap gap-x-1 -ml-2">
          {KINDS.map(k => (
            <button key={k} aria-pressed={!hidden.has(k)} onClick={() => setHidden(prev => { const next = new Set(prev); if (!next.delete(k)) next.add(k); return next; })}
              className={`btn btn-sm btn-ghost ${hidden.has(k) ? 'line-through' : 'text-text-primary'}`}><span className={`w-2.5 h-2.5 rounded-[2px] ${hidden.has(k) ? 'bg-border' : MARK[k]}`} />{t(`meetings.kinds.${k}`, language)}</button>
          ))}
        </div>

        {isPhone ? <div className="space-y-5">{phoneMonth}{[selected, ...laterDays].map(agendaDay)}</div> : (
          <div className="flex flex-col xl:flex-row gap-8">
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
                        className={`min-w-[24px] h-6 px-1.5 rounded text-xs tabular-nums ${d === today ? 'bg-marker text-on-marker font-semibold' : mode === 'week' || d.startsWith(month) ? 'text-text-primary hover:bg-border' : 'text-text-secondary hover:bg-border'}`}>{Number(d.slice(8))}</button>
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
