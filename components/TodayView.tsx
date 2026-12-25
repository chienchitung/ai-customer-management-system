import { MeetingDraft } from './calendar/MeetingModal';
import { CustomerMeeting, meetingsToLog, upcomingMeetings } from '../lib/meetings';
import { useNow } from '../hooks/useNow';
import { ExpiryText } from './customers/ProductsCard';
import { expiringProducts } from '../lib/products';
import { DealAmount, useCurrency, useSecondAmount } from './Currency';
import { convertMoney, formatMoney } from '../lib/currency';
import React, { useMemo, useState } from 'react';
import { Customer, NextAction, Meeting } from '../types';
import { t, tf } from '../localization';
import { buildWorkList, computeMetrics, TaskKind, WorkItem } from '../lib/insights';
import { addDays } from '../lib/dates';
import { getCachedProactiveSummary, getProactiveSummary } from '../services/geminiService';
import { StatusBadge } from './ui';
import { formatDate } from '../lib/format';
import { aiErrorMessage } from './Dialogs';
import { CheckIcon } from './icons';

type Language = 'en' | 'zh';

const GROUP_LIMIT = 5;

interface TodayViewProps {
  onOpenMeeting: (draft: MeetingDraft) => void;
  onLogMeeting: (customerId: string, meeting: Meeting) => void;
  customers: Customer[];
  language: Language;
  onOpenCustomer: (id: string) => void;
  onComplete: (id: string) => void;
  onSnooze: (id: string, days: number) => void;
  onSetNextAction: (id: string, action: NextAction) => void;
}



const TodayView: React.FC<TodayViewProps> = ({ onOpenMeeting, onLogMeeting, customers, language, onOpenCustomer, onComplete, onSnooze, onSetNextAction }) => {
  const { today, time } = useNow();
  const meetingsToday = useMemo(() => upcomingMeetings(customers, today, time).filter(m => m.meeting.date === today), [customers, today, time]);
  const toLog = useMemo(() => meetingsToLog(customers, today, time), [customers, today, time]);
  const fx = useCurrency();
  const second = useSecondAmount();
  const items = useMemo(
    () => buildWorkList(customers, today, 7, c => convertMoney(c.dealValue ?? 0, c.dealCurrency || 'USD', fx.currency, fx.rates) ?? 0),
    [customers, today, fx.currency, fx.rates],
  );
  const expiring = useMemo(() => expiringProducts(customers, today), [customers, today]);
  const missing = customers.some(c => c.dealValue != null && convertMoney(c.dealValue, c.dealCurrency || 'USD', fx.currency, fx.rates) == null);
  const metrics = useMemo(() => computeMetrics(customers.map(c => ({ ...c, dealValue: c.dealValue == null ? undefined : convertMoney(c.dealValue, c.dealCurrency || 'USD', fx.currency, fx.rates) ?? undefined })), today), [customers, today, fx.currency, fx.rates]);
  const [hints, setHints] = useState<Record<string, string>>({});
  const [expanded, setExpanded] = useState<Set<TaskKind>>(new Set());
  const [loadingHints, setLoadingHints] = useState(false);

  const count = (kind: TaskKind) => items.filter(i => i.kind === kind).length;

  const loadHints = async () => {
    setLoadingHints(true);
    const top = items.slice(0, 5);
    // Sequential to stay friendly to the rate limit; results are cached per customer state.
    for (const item of top) {
      try {
        const text = await getProactiveSummary(item.customer, language);
        setHints(h => ({ ...h, [item.customer.id]: text }));
      } catch (e) {
        setHints(h => ({ ...h, [item.customer.id]: aiErrorMessage(e, language) }));
        break;
      }
    }
    setLoadingHints(false);
  };

  const reason = (item: WorkItem) => {
    switch (item.kind) {
      case 'overdue': return tf('todayView.daysOverdue', language, { n: item.days });
      case 'stale': return tf('todayView.daysSince', language, { n: item.days });
      case 'upcoming': return tf('todayView.inDays', language, { n: item.days });
      default: return t(`todayView.${item.kind}`, language);
    }
  };

  const GROUPS: TaskKind[] = ['overdue', 'dueToday', 'stale', 'noNextAction', 'upcoming'];
  const REASON_TONE: Record<TaskKind, string> = {
    overdue: 'text-rose-700 dark:text-rose-400', dueToday: 'text-amber-700 dark:text-amber-400', stale: 'text-text-primary',
    noNextAction: 'text-text-secondary', upcoming: 'text-text-primary',
  };

  /** One line of the day: what to do first, for whom second. */
  const row = ({ key, onOpen, done, title, who, note, amount, when, actions }: {
    key: string; onOpen: () => void; done?: { label: string; run: () => void }; title: React.ReactNode; who: React.ReactNode;
    note?: React.ReactNode; amount?: React.ReactNode; when?: React.ReactNode; actions?: React.ReactNode;
  }) => (
    <li key={key} className="group grid grid-cols-[2.75rem_minmax(0,1fr)_auto] md:grid-cols-[2.5rem_minmax(0,1fr)_8rem_8.5rem] items-start gap-y-1 py-3 border-b border-border last:border-b-0">
      <span className="-ml-2 -mt-1.5 md:-mt-1">
        {done && (
          <button onClick={done.run} aria-label={done.label} title={t('todayView.complete', language)} className="w-11 h-11 md:w-9 md:h-9 flex items-center justify-center rounded-md group/tick">
            <span className="w-5 h-5 rounded border-[1.5px] border-text-secondary flex items-center justify-center text-transparent group-hover/tick:border-primary group-hover/tick:text-primary transition-colors"><CheckIcon className="w-3.5 h-3.5" strokeWidth={3} /></span>
          </button>
        )}
      </span>
      <button onClick={onOpen} className="min-w-0 text-left md:pr-6">
        <span className="block text-[15px] leading-snug font-medium break-words group-hover:underline underline-offset-4 decoration-border">{title}</span>
        <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-1 text-[13px] text-text-secondary">{who}</span>
        {note && <span className="block mt-2 pl-3 border-l-2 border-primary text-[13px] leading-relaxed text-text-primary">{note}</span>}
      </button>
      <span className="hidden md:block text-sm tabular-nums text-right pr-2">{amount}</span>
      <span className="flex flex-col items-end gap-1 pl-3 text-right">
        <span className="text-[13px] font-medium whitespace-nowrap leading-5">{when}</span>
        <span className="flex items-center justify-end whitespace-nowrap -mr-2">{actions}</span>
      </span>
    </li>
  );

  const part = (title: string, count: number, list: React.ReactNode, tone = '', after?: React.ReactNode) => (
    <section key={title} aria-label={title} className="border-t border-text-primary pt-3 lg:grid lg:grid-cols-[9.5rem_minmax(0,1fr)] lg:gap-6">
      <h2 className={`flex lg:block items-baseline gap-2 text-base font-semibold lg:pt-2.5 ${tone}`}>{title}<span className="lg:block text-sm font-normal text-text-secondary tabular-nums">{tf('todayView.items', language, { n: count })}</span></h2>
      <div className="min-w-0"><ul>{list}</ul>{after}</div>
    </section>
  );

  const person = (c: Customer) => <><span className="text-text-primary">{c.name}</span><span>{c.company}</span></>;

  const renderGroup = (kind: TaskKind) => {
    const group = items.filter(i => i.kind === kind);
    if (!group.length) return null;
    // Long groups are capped so the list stays a short, actionable to-do list.
    const isExpanded = expanded.has(kind);
    const visible = isExpanded ? group : group.slice(0, GROUP_LIMIT);
    return part(t(`todayView.${kind}`, language), group.length, visible.map(item => {
      const c = item.customer;
      const hint = hints[c.id] ?? getCachedProactiveSummary(c, language);
      const amount = c.dealValue ? <DealAmount customer={c} /> : null;
      return row({
        key: c.id,
        onOpen: () => onOpenCustomer(c.id),
        done: c.nextAction && { label: `${t('todayView.complete', language)}: ${c.nextAction.description}`, run: () => onComplete(c.id) },
        title: c.nextAction ? c.nextAction.description : c.name,
        who: <>{c.nextAction ? person(c) : <span>{c.company}</span>}<StatusBadge status={c.status} language={language} />{amount && <span className="md:hidden tabular-nums">{formatMoney(c.dealValue!, c.dealCurrency || 'USD')}</span>}</>,
        note: hint && hint.replace(/\*\*/g, ''),
        amount,
        when: <span className={REASON_TONE[item.kind]} title={c.nextAction?.dueDate && formatDate(c.nextAction.dueDate, language)}>{reason(item)}</span>,
        actions: c.nextAction
          ? <button onClick={() => onSnooze(c.id, 1)} className="btn btn-ghost btn-sm">{t('todayView.snooze', language)}</button>
          : <button onClick={() => onSetNextAction(c.id, { description: tf('todayView.defaultAction', language, { name: c.name }), dueDate: addDays(today, 1) })} className="btn btn-secondary btn-sm mr-2">{t('todayView.setAction', language)}</button>,
      });
    }), kind === 'overdue' ? 'text-rose-700 dark:text-rose-400' : '', group.length > GROUP_LIMIT && (
      <button
        onClick={() => setExpanded(prev => { const next = new Set(prev); if (next.has(kind)) next.delete(kind); else next.add(kind); return next; })}
        aria-expanded={isExpanded}
        className="btn btn-ghost btn-sm mb-2 ml-8"
      >
        {isExpanded ? t('todayView.showLess', language) : tf('todayView.showAll', language, { n: group.length })}
      </button>
    ));
  };

  const meetingSection = (title: string, list: CustomerMeeting[], over = false) => list.length > 0 && part(t(title, language), list.length, list.map(({ customer: c, meeting: m }) => row({
    key: m.id,
    onOpen: () => onOpenMeeting({ customerId: c.id, meeting: m }),
    title: m.title,
    who: <>{person(c)}{m.location && !/^https?:/i.test(m.location) && <span>{m.location}</span>}</>,
    when: <span className="tabular-nums">{over && `${formatDate(m.date, language)} `}{m.start}–{m.end}</span>,
    actions: over
      ? <button onClick={() => onLogMeeting(c.id, m)} className="btn btn-primary btn-sm mr-2">{t('meetings.log', language)}</button>
      : /^https?:\/\//i.test(m.location ?? '') && <a href={m.location} target="_blank" rel="noopener noreferrer" className="btn btn-primary btn-sm mr-2">{t('meetings.join', language)}</a>,
  })));

  const expirySection = expiring.length > 0 && part(t('products.expiring', language), expiring.length, expiring.map(({ customer: c, product: p }) => row({
    key: `${c.id}-${p.id}`,
    onOpen: () => onOpenCustomer(c.id),
    title: <>{p.name}{p.quantity !== undefined && ` × ${p.quantity}`}</>,
    who: <>{person(c)}<ExpiryText date={p.expiresOn!} language={language} /></>,
    // Never replace a next action the user already planned.
    actions: c.nextAction
      ? <span className="text-[13px] text-text-secondary mr-2">{t('products.planned', language)}</span>
      : <button onClick={() => onSetNextAction(c.id, { description: tf('products.renewAction', language, { name: c.name, product: p.name }), dueDate: today })} className="btn btn-secondary btn-sm mr-2">{t('products.renew', language)}</button>,
  })));

  const figure = (label: string, value: string | number, tone = '', note?: string, box = '') => (
    <div className={`metric-card min-w-0 ${box}`}>
      <dt className="text-[13px] text-text-secondary">{label}</dt>
      <dd className={`mt-0.5 text-2xl leading-8 font-semibold tabular-nums ${value ? tone : 'text-text-secondary'}`}>{value}</dd>
      {note && <dd className="text-[13px] text-text-secondary tabular-nums">{note}</dd>}
    </div>
  );
  const longDate = new Intl.DateTimeFormat(language === 'zh' ? 'zh-TW' : 'en-US', { month: 'long', day: 'numeric' }).format(new Date(`${today}T00:00`));
  const weekday = new Intl.DateTimeFormat(language === 'zh' ? 'zh-TW' : 'en-US', { weekday: 'long' }).format(new Date(`${today}T00:00`));

  return (
    <div className="h-full overflow-y-auto -mx-4 md:-mx-8 px-4 md:px-8">
      <div className="max-w-5xl mx-auto pb-10">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-x-10 gap-y-5 pt-1 pb-6">
          <p className="text-[28px] leading-9 font-semibold">{longDate} <span className="font-normal text-text-secondary whitespace-nowrap">{weekday}</span></p>
          <dl className="grid grid-cols-3 sm:flex gap-x-6 sm:gap-x-9 gap-y-3">
            {figure(t('todayView.statOverdue', language), count('overdue'), 'text-rose-700 dark:text-rose-400')}
            {figure(t('todayView.statToday', language), count('dueToday'), 'text-amber-700 dark:text-amber-400')}
            {figure(t('todayView.statStale', language), count('stale'))}
            {figure(t('todayView.statForecast', language), missing ? '—' : formatMoney(Math.round(metrics.weightedForecast), fx.currency), '', missing ? '' : second(metrics.weightedForecast), 'col-span-3 sm:border-l sm:border-border sm:pl-9')}
          </dl>
        </div>

        {items.length + expiring.length + meetingsToday.length + toLog.length === 0 ? (
          <p className="border-t border-text-primary py-16 text-center text-text-secondary">{t('todayView.allClear', language)}</p>
        ) : <div className="space-y-4">{meetingSection('meetings.today', meetingsToday)}{meetingSection('meetings.toLog', toLog, true)}{GROUPS.slice(0, 2).map(renderGroup)}{expirySection}{GROUPS.slice(2).map(renderGroup)}</div>}

        {items.length > 0 && (
          <div className="mt-8 pt-4 border-t border-border flex flex-wrap items-center gap-x-4 gap-y-2 text-[13px] text-text-secondary">
            <span className="flex-grow basis-60">{t('todayView.subtitle', language)}</span>
            <button onClick={loadHints} disabled={loadingHints} className="btn btn-secondary">{loadingHints ? t('generating', language) : t('todayView.aiHintLoad', language)}</button>
          </div>
        )}
      </div>
    </div>
  );
};

export default TodayView;
