import React, { useState } from 'react';
import { Customer, NextAction } from '../../types';
import { t, tf } from '../../localization';
import { googleCalendarUrl, icsFile } from '../../lib/calendar';
import { downloadFile } from '../../lib/storage';
import { friendlyDate } from '../../lib/format';
import { daysBetween, todayISO, addDays } from '../../lib/dates';
import { CalendarIcon, PencilIcon, CheckIcon } from '../icons';

export const NextActionCard: React.FC<{
    customer: Customer;
    language: 'en' | 'zh';
    onComplete: () => void;
    onSnooze: (days: number) => void;
    onSet: (action: NextAction | undefined) => void;
}> = ({ customer, language, onComplete, onSnooze, onSet }) => {
    const [editing, setEditing] = useState(false);
    const [desc, setDesc] = useState('');
    const [due, setDue] = useState('');
    const today = todayISO();
    const action = customer.nextAction;

    const startEdit = () => {
        setDesc(action?.description ?? '');
        setDue(action?.dueDate || addDays(today, 1));
        setEditing(true);
    };

    const dueTone = !action?.dueDate ? 'text-text-secondary'
        : action.dueDate < today ? 'text-rose-600 dark:text-rose-400'
        : action.dueDate === today ? 'text-amber-700 dark:text-amber-400'
        : 'text-text-secondary';
    const dueLabel = !action?.dueDate ? '' 
        : action.dueDate < today ? tf('nextActionCard.overdueBy', language, { n: daysBetween(action.dueDate, today) })
        : action.dueDate === today ? t('nextActionCard.dueTodayLabel', language)
        : friendlyDate(action.dueDate, language);

    const smallBtn = 'btn btn-sm';

    return (
    <div className="card p-4">
        <div className="flex items-center justify-between mb-2">
            <h3 className="card-title">{t('nextAction', language)}</h3>
            {!editing && (
                <button onClick={startEdit} className="p-1 rounded text-text-secondary hover:bg-secondary" aria-label={t('nextActionCard.edit', language)} title={t('nextActionCard.edit', language)}>
                    <PencilIcon className="w-4 h-4" />
                </button>
            )}
        </div>
        {editing ? (
            <form
                className="space-y-2"
                onSubmit={e => {
                    e.preventDefault();
                    onSet(desc.trim() ? { description: desc.trim(), dueDate: due } : undefined);
                    setEditing(false);
                }}
            >
                <textarea aria-label={t('modal.nextActionDesc', language)} autoFocus value={desc} onChange={e => setDesc(e.target.value)} rows={2} className="input" />
                <div className="flex gap-2 items-center">
                    <input aria-label={t('modal.nextActionDueDate', language)} type="date" value={due} onChange={e => setDue(e.target.value)} className="input w-auto" />
                    <button type="submit" className={`${smallBtn} btn-primary`}>{t('closeReason.save', language)}</button>
                    <button type="button" onClick={() => setEditing(false)} className={`${smallBtn} btn-secondary`}>{t('modal.cancel', language)}</button>
                </div>
            </form>
        ) : action ? (
            <div>
                <p className="text-sm text-text-primary">{action.description}</p>
                {dueLabel && (
                    <div className={`flex items-center gap-1.5 mt-1.5 text-xs font-medium ${dueTone}`}>
                        <CalendarIcon className="w-4 h-4" />
                        <span>{dueLabel}</span>
                    </div>
                )}
                <div className="flex flex-wrap gap-2 mt-3">
                    <button onClick={onComplete} className={`${smallBtn} btn-primary flex items-center gap-1`}><CheckIcon className="w-3.5 h-3.5" />{t('nextActionCard.complete', language)}</button>
                    <button onClick={() => onSnooze(1)} className={`${smallBtn} btn-secondary`}>{t('nextActionCard.snooze', language)}</button>
                    <button onClick={() => onSnooze(7)} className={`${smallBtn} btn-secondary`}>{t('nextActionCard.snoozeWeek', language)}</button>
                    {action.dueDate && (() => {
                        const event = {
                            title: `${action.description} · ${customer.name}`,
                            details: [customer.company, customer.email].filter(Boolean).join(' · '),
                            date: action.dueDate,
                        };
                        return (
                            <span className="inline-flex gap-1 ml-auto">
                                <a href={googleCalendarUrl(event)} target="_blank" rel="noopener noreferrer" className={`${smallBtn} btn-ghost`} title={t('calendar.google', language)}>
                                    <CalendarIcon className="w-3.5 h-3.5" />{t('calendar.google', language)}
                                </a>
                                <button type="button" className={`${smallBtn} btn-ghost`} title={t('calendar.icsTitle', language)}
                                    onClick={() => downloadFile(`${customer.name}-${action.dueDate}.ics`, icsFile(event, `${customer.id}-${action.dueDate}`), 'text/calendar;charset=utf-8')}>
                                    .ics
                                </button>
                            </span>
                        );
                    })()}
                </div>
            </div>
        ) : (
            <div>
                <p className="text-text-secondary text-sm">{t('noNextAction', language)}</p>
                <button onClick={startEdit} className={`${smallBtn} mt-2 btn-primary`}>{t('todayView.setAction', language)}</button>
            </div>
        )}
    </div>
    );
};
