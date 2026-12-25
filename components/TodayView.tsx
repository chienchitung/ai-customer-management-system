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
import { Avatar, StatusBadge } from './ui';
import { formatDate } from '../lib/format';
import { aiErrorMessage } from './Dialogs';
import { CheckIcon, SparklesIcon } from './icons';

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
  const DOT: Record<TaskKind, string> = {
    overdue: 'bg-rose-500', dueToday: 'bg-amber-500', stale: 'bg-sky-500', noNextAction: 'bg-zinc-400', upcoming: 'bg-emerald-500',
  };
  const REASON_TONE: Record<TaskKind, string> = {
    overdue: 'text-rose-600 dark:text-rose-400', dueToday: 'text-amber-700 dark:text-amber-400', stale: 'text-sky-700 dark:text-sky-400',
    noNextAction: 'text-text-secondary', upcoming: 'text-emerald-700 dark:text-emerald-400',
  };

  const stat = (label: string, value: string | number, dot?: string, note?: string) => (
    <div className="card metric-card px-4 sm:px-5 py-4 min-w-0">
      <p className="text-xs text-text-secondary flex items-center gap-1.5">{dot && <span className={`w-1.5 h-1.5 rounded-full ${dot}`} />}{label}</p>
      <p className="text-base sm:text-xl xl:text-2xl font-bold tracking-tight mt-1 tabular-nums">{value}</p>
      {note && <p className="text-xs text-text-secondary mt-0.5 tabular-nums">{note}</p>}
    </div>
  );

  const renderGroup = (kind: TaskKind) => {
    const group = items.filter(i => i.kind === kind);
    if (!group.length) return null;
    // Long groups are capped so the list stays a short, actionable to-do list.
    const isExpanded = expanded.has(kind);
    const visible = isExpanded ? group : group.slice(0, GROUP_LIMIT);
    return (
      <section key={kind} aria-label={t(`todayView.${kind}`, language)}>
        <h2 className="flex items-center gap-2 mb-2 text-xs font-medium text-text-secondary">
          <span className={`w-1.5 h-1.5 rounded-full ${DOT[kind]}`} />
          {t(`todayView.${kind}`, language)}
          <span className="tabular-nums">{group.length}</span>
        </h2>
        <ul className="card divide-y divide-border overflow-hidden shadow-sm">
          {visible.map(item => {
            const c = item.customer;
            const hint = hints[c.id] ?? getCachedProactiveSummary(c, language);
            return (
              <li key={c.id} className="group flex flex-col lg:flex-row lg:items-center gap-3 px-4 py-3 hover:bg-secondary/50 transition-colors">
                <button onClick={() => onOpenCustomer(c.id)} className="flex items-start gap-3 flex-grow min-w-0 text-left">
                  <Avatar name={c.name} />
                  <span className="min-w-0 flex-grow">
                    <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span className="text-sm font-medium group-hover:text-primary transition-colors">{c.name}</span>
                      <span className="text-sm text-text-secondary">{c.company}</span>
                      <StatusBadge status={c.status} language={language} />
                    </span>
                    <span className="flex flex-wrap items-center gap-x-1.5 mt-0.5 text-xs text-text-secondary">
                      <span className={`font-medium ${REASON_TONE[item.kind]}`}>{reason(item)}</span>
                      {c.nextAction && <><span aria-hidden="true">·</span><span className="truncate max-w-[28rem]">{c.nextAction.description}</span></>}
                      {c.nextAction?.dueDate && <span className="whitespace-nowrap">· {formatDate(c.nextAction.dueDate, language)}</span>}
                    </span>
                    {hint && (
                      <span className="flex gap-1.5 mt-1.5 text-xs text-text-primary">
                        <SparklesIcon className="w-3.5 h-3.5 text-primary flex-shrink-0 mt-px" />
                        <span>{hint.replace(/\*\*/g, '')}</span>
                      </span>
                    )}
                  </span>
                </button>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 lg:flex-shrink-0 pl-11 lg:pl-0">
                  {c.dealValue ? <span className="text-sm font-medium tabular-nums flex-shrink-0 mr-auto lg:mr-0 lg:min-w-[150px] lg:text-right"><DealAmount customer={c} /></span> : <span className="hidden lg:block lg:min-w-[150px]" />}
                  {/* Fixed width keeps the amount column aligned whichever actions a row has. */}
                  <div className="flex items-center justify-end gap-1.5 whitespace-nowrap lg:w-[14.5rem]">
                  {c.nextAction ? (
                    <>
                      <button onClick={() => onSnooze(c.id, 1)} className="btn btn-ghost btn-sm">{t('todayView.snooze', language)}</button>
                      <button onClick={() => onComplete(c.id)} className="btn btn-secondary btn-sm"><CheckIcon className="w-3.5 h-3.5" />{t('todayView.complete', language)}</button>
                    </>
                  ) : (
                    <button
                      onClick={() => onSetNextAction(c.id, { description: tf('todayView.defaultAction', language, { name: c.name }), dueDate: addDays(today, 1) })}
                      className="btn btn-secondary btn-sm"
                    >
                      {t('todayView.setAction', language)}
                    </button>
                  )}
                  <button onClick={() => onOpenCustomer(c.id)} className="btn btn-ghost btn-sm">{t('todayView.open', language)}</button>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
        {group.length > GROUP_LIMIT && (
          <button
            onClick={() => setExpanded(prev => { const next = new Set(prev); if (next.has(kind)) next.delete(kind); else next.add(kind); return next; })}
            aria-expanded={isExpanded}
            className="btn btn-ghost btn-sm mt-1 text-text-secondary"
          >
            {isExpanded ? t('todayView.showLess', language) : tf('todayView.showAll', language, { n: group.length })}
          </button>
        )}
      </section>
    );
  };

  const meetingSection = (title: string, list: CustomerMeeting[], over = false) => list.length > 0 && (
    <section aria-label={t(title, language)}>
      <h2 className="flex items-center gap-2 mb-2 text-xs font-medium text-text-secondary">
        <span className={`w-1.5 h-1.5 rounded-full ${over ? 'bg-rose-500' : 'bg-emerald-600'}`} />{t(title, language)}<span className="tabular-nums">{list.length}</span>
      </h2>
      <ul className="card divide-y divide-border overflow-hidden shadow-sm">
        {list.map(({ customer: c, meeting: m }) => (
          <li key={m.id} className="flex flex-col sm:flex-row sm:items-center gap-2 px-4 py-3">
            <button onClick={() => onOpenMeeting({ customerId: c.id, meeting: m })} className="flex items-start gap-3 flex-grow min-w-0 text-left">
              <Avatar name={c.name} />
              <span className="min-w-0">
                <span className="block text-sm"><span className="font-medium">{m.title}</span> <span className="text-text-secondary">{c.name}</span></span>
                <span className="block text-xs mt-0.5 text-text-secondary">{over && `${formatDate(m.date, language)} `}<span className="font-medium text-text-primary tabular-nums">{m.start}–{m.end}</span>{m.location && ` · ${m.location}`}</span>
              </span>
            </button>
            <span className="flex items-center justify-end gap-1.5 whitespace-nowrap">
              {over
                ? <button onClick={() => onLogMeeting(c.id, m)} className="btn btn-primary btn-sm">{t('meetings.log', language)}</button>
                : /^https?:\/\//i.test(m.location ?? '') && <a href={m.location} target="_blank" rel="noopener noreferrer" className="btn btn-primary btn-sm">{t('meetings.join', language)}</a>}
              <button onClick={() => onOpenCustomer(c.id)} className="btn btn-ghost btn-sm">{t('todayView.open', language)}</button>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );

  const expirySection = expiring.length > 0 && (
    <section aria-label={t('products.expiring', language)}>
      <h2 className="flex items-center gap-2 mb-2 text-xs font-medium text-text-secondary">
        <span className="w-1.5 h-1.5 rounded-full bg-violet-500" />{t('products.expiring', language)}<span className="tabular-nums">{expiring.length}</span>
      </h2>
      <ul className="card divide-y divide-border overflow-hidden shadow-sm">
        {expiring.map(({ customer: c, product: p }) => (
          <li key={`${c.id}-${p.id}`} className="flex flex-col sm:flex-row sm:items-center gap-2 px-4 py-3">
            <button onClick={() => onOpenCustomer(c.id)} className="flex items-start gap-3 flex-grow min-w-0 text-left">
              <Avatar name={c.name} />
              <span className="min-w-0">
                <span className="block text-sm"><span className="font-medium">{p.name}</span>{p.quantity !== undefined && <span className="text-text-secondary"> × {p.quantity}</span>} <span className="text-text-secondary">{c.name} · {c.company}</span></span>
                <span className="block text-xs mt-0.5"><ExpiryText date={p.expiresOn!} language={language} /></span>
              </span>
            </button>
            <span className="flex items-center justify-end gap-1.5 whitespace-nowrap">
              {/* Never replace a next action the user already planned. */}
              {c.nextAction
                ? <span className="text-xs text-text-secondary px-2">{t('products.planned', language)}</span>
                : <button onClick={() => onSetNextAction(c.id, { description: tf('products.renewAction', language, { name: c.name, product: p.name }), dueDate: today })} className="btn btn-secondary btn-sm">{t('products.renew', language)}</button>}
              <button onClick={() => onOpenCustomer(c.id)} className="btn btn-ghost btn-sm">{t('todayView.open', language)}</button>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );

  return (
    <div className="h-full overflow-y-auto -mx-4 md:-mx-6 px-4 md:px-6">
      <div className="max-w-6xl mx-auto space-y-7 pb-8">
        <div className="flex flex-wrap items-end justify-between gap-3 pt-1">
          <div><p className="text-sm text-text-secondary">
            <span className="font-medium text-text-primary">{formatDate(today, language)}</span> · {t('todayView.subtitle', language)}
          </p></div>
          {items.length > 0 && (
            <button onClick={loadHints} disabled={loadingHints} className="btn btn-secondary">
              <SparklesIcon className="w-4 h-4 text-primary" />
              {loadingHints ? t('generating', language) : t('todayView.aiHintLoad', language)}
            </button>
          )}
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {stat(t('todayView.statOverdue', language), count('overdue'), DOT.overdue)}
          {stat(t('todayView.statToday', language), count('dueToday'), DOT.dueToday)}
          {stat(t('todayView.statStale', language), count('stale'), DOT.stale)}
          {stat(t('todayView.statForecast', language), missing ? '—' : formatMoney(Math.round(metrics.weightedForecast), fx.currency), undefined, missing ? '' : second(metrics.weightedForecast))}
        </div>

        {items.length + expiring.length + meetingsToday.length + toLog.length === 0 ? (
          <div className="card p-12 text-center">
            <CheckIcon className="w-8 h-8 mx-auto text-emerald-500" />
            <p className="mt-3 text-sm text-text-secondary">{t('todayView.allClear', language)}</p>
          </div>
        ) : <>{meetingSection('meetings.today', meetingsToday)}{meetingSection('meetings.toLog', toLog, true)}{GROUPS.slice(0, 2).map(renderGroup)}{expirySection}{GROUPS.slice(2).map(renderGroup)}</>}
      </div>
    </div>
  );
};

export default TodayView;
