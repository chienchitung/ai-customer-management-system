import { MeetingDraft } from '../calendar/MeetingModal';
import { MeetingsCard } from '../calendar/MeetingsCard';
import { ChevronDown } from 'lucide-react';
import React, { useState, useMemo, useEffect } from 'react';
import { ArrowRight, CalendarPlus, Mail, MessageSquareText, NotebookPen } from 'lucide-react';
import { Customer, CustomerStatus, Interaction, InteractionType, NextAction, Meeting } from '../../types';
import { t, translateStatus, translateInteractionType } from '../../localization';
import { useGmail } from '../../hooks/useGmail';
import { DealAmount } from '../Currency';
import { GmailPanel } from '../Gmail';
import { StageMeter, Tabs } from '../ui';
import { PencilIcon, TrashIcon, DocumentIcon } from '../icons';
import { InteractionLogger } from './InteractionLogger';
import { InteractionTable } from './InteractionTable';
import { ProductsCard } from './ProductsCard';
import { NextActionCard } from './NextActionCard';
import { KeyContactsCard } from './ProfileCards';
import { CustomerProfileCard } from './ProfileCards';

export const CustomerDetails: React.FC<{
  customer: Customer;
  onAddInteraction: (customerId: string, interaction: Omit<Interaction, 'id'>) => void;
  onUpdateCustomer: (customerId: string, updatedData: Partial<Omit<Customer, 'id'>>) => void;
  onEditCustomer: () => void;
  onReadDocument: () => void;
  onOpenAssistant: () => void;
  onOpenMeeting: (draft: MeetingDraft) => void;
  onLogMeeting: (customerId: string, meeting: Meeting) => void;
  onSetNextAction: (customerId: string, action: NextAction | undefined) => void;
  onSnooze: (customerId: string, days: number) => void;
  onCompleteAction: (customerId: string) => void;
  onDelete: () => void;
  onUpdateInteraction: (customerId: string, interactionId: string, patch: Partial<Omit<Interaction, 'id'>>) => void;
  onDeleteInteraction: (customerId: string, interactionId: string) => void;
  language: 'en' | 'zh';
}> = ({ customer, onAddInteraction, onUpdateCustomer, onEditCustomer, onReadDocument, onOpenAssistant, onOpenMeeting, onLogMeeting, onSetNextAction, onSnooze, onCompleteAction, onDelete, onUpdateInteraction, onDeleteInteraction, language }) => {
    const [typeFilter, setTypeFilter] = useState<string>('all');
    const [startDateFilter, setStartDateFilter] = useState<string>('');
    const [endDateFilter, setEndDateFilter] = useState<string>('');

    // Reset filters when the customer changes
    useEffect(() => {
        setTypeFilter('all');
        setStartDateFilter('');
        setEndDateFilter('');
    }, [customer.id]);

    const filteredInteractions = useMemo(() => {
        return customer.interactions.filter(interaction => {
            const typeMatch = typeFilter === 'all' || interaction.type === typeFilter;
            const date = new Date(interaction.date);
            const startDate = startDateFilter ? new Date(startDateFilter) : null;
            const endDate = endDateFilter ? new Date(endDateFilter) : null;

            // Adjust start date to the beginning of the day and end date to the end of the day
            if (startDate) startDate.setHours(0, 0, 0, 0);
            if (endDate) endDate.setHours(23, 59, 59, 999);

            const startDateMatch = !startDate || date >= startDate;
            const endDateMatch = !endDate || date <= endDate;

            return typeMatch && startDateMatch && endDateMatch;
        });
    }, [customer.interactions, typeFilter, startDateFilter, endDateFilter]);

    const gmail = useGmail();
    const [tab, setTab] = useState<'overview' | 'activity' | 'gmail'>('overview');
    useEffect(() => setTab('overview'), [customer.id]);

    const quickClass = 'h-14 rounded-md bg-secondary text-text-primary flex flex-col items-center justify-center gap-1 text-xs font-medium';
    const quick = (icon: React.ReactNode, label: string, run: () => void) => <button onClick={run} className={quickClass}>{icon}{label}</button>;

    const tabs = [
        { key: 'overview' as const, label: t('shell.overview', language) },
        { key: 'activity' as const, label: t('shell.activity', language), count: customer.interactions.length },
        ...(gmail.status.available ? [{ key: 'gmail' as const, label: 'Gmail' }] : []),
    ];

    return (
    <>
        <div>
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-x-6 gap-y-2">
                <div className="min-w-0">
                    <h2 className="text-2xl md:text-[28px] md:leading-9 font-semibold break-words">{customer.name}</h2>
                    <p className="text-[15px] text-text-secondary mt-0.5 break-words">
                        {customer.company}
                        {customer.email && <span className="hidden sm:inline"> &middot; <a href={`mailto:${customer.email}`} className="hover:text-primary underline underline-offset-4 decoration-border">{customer.email}</a></span>}
                    </p>
                </div>
                {customer.dealValue ? <p className="text-xl font-semibold tabular-nums sm:text-right flex-shrink-0"><DealAmount customer={customer} also="all" /></p> : null}
            </div>
            <div className="flex flex-wrap items-center gap-1 mt-4">
                <label className="relative mr-auto">
                    <span className="sr-only">{t('filters.status', language)}</span>
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none flex"><StageMeter status={customer.status} /></span>
                    <select
                        aria-label={t('filters.status', language)}
                        value={customer.status}
                        onChange={(e) => onUpdateCustomer(customer.id, { status: e.target.value as CustomerStatus })}
                        className="btn btn-secondary pl-11 pr-8 appearance-none cursor-pointer"
                    >
                        {Object.values(CustomerStatus).map(status => (
                            <option key={status} value={status}>{translateStatus(status, language)}</option>
                        ))}
                    </select>
                    <ChevronDown className="absolute right-2.5 top-1/2 -translate-y-1/2 w-4 h-4 pointer-events-none text-text-secondary" aria-hidden="true" />
                </label>
                <button onClick={onReadDocument} className="btn btn-ghost px-2.5" title={t('docAgent.button', language)} aria-label={t('docAgent.button', language)}>
                    <DocumentIcon className="w-4 h-4" /><span className="hidden sm:inline">{t('docAgent.button', language)}</span>
                </button>
                <button onClick={onEditCustomer} className="btn btn-ghost px-2.5" title={t('editCustomer', language)} aria-label={t('editCustomer', language)}>
                    <PencilIcon className="w-4 h-4" /><span className="hidden sm:inline">{t('editCustomer', language)}</span>
                </button>
                <button onClick={onDelete} className="btn btn-ghost btn-icon hover:text-rose-600" title={t('deleteCustomer', language)} aria-label={t('deleteCustomer', language)}>
                    <TrashIcon className="w-4 h-4" />
                </button>
            </div>
            {/* On a phone: the things done right after a call, within reach of a thumb. */}
            <div className="lg:hidden grid grid-flow-col auto-cols-fr gap-2 mt-3">
                {quick(<NotebookPen className="w-5 h-5" />, t('detail.log', language), () => { setTab('overview'); requestAnimationFrame(() => { const el = document.getElementById('interaction-log-input'); el?.focus(); el?.scrollIntoView({ block: 'center' }); }); })}
                {quick(<CalendarPlus className="w-5 h-5" />, t('detail.meeting', language), () => onOpenMeeting({ customerId: customer.id }))}
                {customer.email && <a href={`mailto:${customer.email}`} className={quickClass}><Mail className="w-5 h-5" aria-hidden="true" />{t('detail.email', language)}</a>}
                {quick(<MessageSquareText className="w-5 h-5" />, t('aiAssistant', language), onOpenAssistant)}
            </div>
        </div>

        <Tabs tabs={tabs} active={tab} onChange={setTab} label={customer.name} />

        {tab === 'overview' && (
            <div className="pane-columns">
                <div className="space-y-6 min-w-0">
                    <NextActionCard
                        customer={customer}
                        language={language}
                        onComplete={() => onCompleteAction(customer.id)}
                        onSnooze={days => onSnooze(customer.id, days)}
                        onSet={action => onSetNextAction(customer.id, action)}
                    />
                    <InteractionLogger customer={customer} onAddInteraction={onAddInteraction} onUpdateCustomer={onUpdateCustomer} onSetNextAction={onSetNextAction} language={language} />
                    <section className="part">
                        <div className="flex items-center justify-between mb-1">
                            <h3 className="card-title">{t('shell.recent', language)}</h3>
                            {customer.interactions.length > 3 && (
                                <button onClick={() => setTab('activity')} className="btn btn-ghost btn-sm">{t('shell.viewAll', language)} <ArrowRight className="w-4 h-4" /></button>
                            )}
                        </div>
                        <InteractionTable interactions={customer.interactions.slice(0, 3)} language={language} onUpdate={(id, patch) => onUpdateInteraction(customer.id, id, patch)} onDelete={id => onDeleteInteraction(customer.id, id)} />
                    </section>
                </div>
                <div className="space-y-6 min-w-0">
                    <MeetingsCard customer={customer} language={language} onOpenMeeting={onOpenMeeting} onLogMeeting={onLogMeeting} />
                    <ProductsCard customer={customer} language={language} onEdit={onEditCustomer} />
                    <KeyContactsCard contacts={customer.keyContacts} language={language} />
                    <CustomerProfileCard customer={customer} language={language} />
                </div>
            </div>
        )}

        {tab === 'activity' && (
            <div className="space-y-3">
                <InteractionLogger customer={customer} onAddInteraction={onAddInteraction} onUpdateCustomer={onUpdateCustomer} onSetNextAction={onSetNextAction} language={language} />
                <div className="grid grid-cols-2 sm:flex items-center gap-2">
                    <select
                        value={typeFilter}
                        onChange={e => setTypeFilter(e.target.value)}
                        aria-label={t('filters.type', language)}
                        className="input col-span-2 sm:w-auto"
                    >
                        <option value="all">{t('filters.all', language)}</option>
                        {Object.values(InteractionType).map(it => <option key={it} value={it}>{translateInteractionType(it, language)}</option>)}
                    </select>
                    <input type="date" value={startDateFilter} onChange={e => setStartDateFilter(e.target.value)} className="input sm:w-auto min-w-0" aria-label={t('filters.from', language)} />
                    <span className="hidden sm:inline text-text-secondary text-sm">–</span>
                    <input type="date" value={endDateFilter} onChange={e => setEndDateFilter(e.target.value)} min={startDateFilter} className="input sm:w-auto min-w-0" aria-label={t('filters.to', language)} />
                </div>
                <div>
                    <InteractionTable interactions={filteredInteractions} language={language} onUpdate={(id, patch) => onUpdateInteraction(customer.id, id, patch)} onDelete={id => onDeleteInteraction(customer.id, id)} />
                </div>
            </div>
        )}

        {tab === 'gmail' && (
            <GmailPanel customer={customer} language={language} onAddInteraction={onAddInteraction} onSetNextAction={(id, a) => onSetNextAction(id, a)} />
        )}
    </>
    );
};
