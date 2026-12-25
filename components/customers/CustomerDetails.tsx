import { MeetingDraft } from '../calendar/MeetingModal';
import { MeetingsCard } from '../calendar/MeetingsCard';
import { ChevronDown } from 'lucide-react';
import React, { useState, useMemo, useEffect } from 'react';
import { ArrowRight } from 'lucide-react';
import { Customer, CustomerStatus, Interaction, InteractionType, NextAction, Meeting } from '../../types';
import { t, translateStatus, translateInteractionType } from '../../localization';
import { useGmail } from '../../hooks/useGmail';
import { DealAmount } from '../Currency';
import { GmailPanel } from '../Gmail';
import { Avatar, STATUS_DOT, Tabs } from '../ui';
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
  onOpenMeeting: (draft: MeetingDraft) => void;
  onLogMeeting: (customerId: string, meeting: Meeting) => void;
  onSetNextAction: (customerId: string, action: NextAction | undefined) => void;
  onSnooze: (customerId: string, days: number) => void;
  onCompleteAction: (customerId: string) => void;
  onDelete: () => void;
  onUpdateInteraction: (customerId: string, interactionId: string, patch: Partial<Omit<Interaction, 'id'>>) => void;
  onDeleteInteraction: (customerId: string, interactionId: string) => void;
  language: 'en' | 'zh';
}> = ({ customer, onAddInteraction, onUpdateCustomer, onEditCustomer, onReadDocument, onOpenMeeting, onLogMeeting, onSetNextAction, onSnooze, onCompleteAction, onDelete, onUpdateInteraction, onDeleteInteraction, language }) => {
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

    const tabs = [
        { key: 'overview' as const, label: t('shell.overview', language) },
        { key: 'activity' as const, label: t('shell.activity', language), count: customer.interactions.length },
        ...(gmail.status.available ? [{ key: 'gmail' as const, label: 'Gmail' }] : []),
    ];

    return (
    <>
        <div className="flex flex-wrap items-start gap-4">
            <Avatar name={customer.name} size="lg" />
            <div className="flex-grow min-w-0">
                <h2 className="text-xl font-semibold tracking-tight">{customer.name}</h2>
                <p className="text-sm text-text-secondary mt-0.5 truncate">
                    {customer.company}
                    {customer.email && <> &middot; <a href={`mailto:${customer.email}`} className="hover:text-primary hover:underline">{customer.email}</a></>}
                </p>
                {customer.dealValue ? <p className="text-sm font-medium mt-0.5"><DealAmount customer={customer} also="all" /></p> : null}
            </div>
            <div className="flex items-center gap-1">
                <label className="relative">
                    <span className="sr-only">{t('filters.status', language)}</span>
                    <span className={`absolute left-2.5 top-1/2 -translate-y-1/2 w-1.5 h-1.5 rounded-full pointer-events-none ${STATUS_DOT[customer.status]}`} aria-hidden="true" />
                    <select
                        aria-label={t('filters.status', language)}
                        value={customer.status}
                        onChange={(e) => onUpdateCustomer(customer.id, { status: e.target.value as CustomerStatus })}
                        className="btn btn-secondary pl-6 pr-8 appearance-none cursor-pointer"
                    >
                        {Object.values(CustomerStatus).map(status => (
                            <option key={status} value={status}>{translateStatus(status, language)}</option>
                        ))}
                    </select>
                    <ChevronDown className="absolute right-2.5 top-1/2 -translate-y-1/2 w-4 h-4 pointer-events-none text-text-secondary" aria-hidden="true" />
                </label>
                <button onClick={onReadDocument} className="btn btn-ghost btn-icon" title={t('docAgent.button', language)} aria-label={t('docAgent.button', language)}>
                    <DocumentIcon className="w-4 h-4" />
                </button>
                <button onClick={onEditCustomer} className="btn btn-ghost btn-icon" title={t('editCustomer', language)} aria-label={t('editCustomer', language)}>
                    <PencilIcon className="w-4 h-4" />
                </button>
                <button onClick={onDelete} className="btn btn-ghost btn-icon hover:text-rose-600" title={t('deleteCustomer', language)} aria-label={t('deleteCustomer', language)}>
                    <TrashIcon className="w-4 h-4" />
                </button>
            </div>
        </div>

        <Tabs tabs={tabs} active={tab} onChange={setTab} label={customer.name} />

        {tab === 'overview' && (
            <div className="space-y-4">
                <div className="grid grid-cols-1 2xl:grid-cols-2 gap-4">
                    <NextActionCard
                        customer={customer}
                        language={language}
                        onComplete={() => onCompleteAction(customer.id)}
                        onSnooze={days => onSnooze(customer.id, days)}
                        onSet={action => onSetNextAction(customer.id, action)}
                    />
                    <MeetingsCard customer={customer} language={language} onOpenMeeting={onOpenMeeting} onLogMeeting={onLogMeeting} />
                </div>
                <KeyContactsCard contacts={customer.keyContacts} language={language} />
                <ProductsCard customer={customer} language={language} onEdit={onEditCustomer} />
                <InteractionLogger customer={customer} onAddInteraction={onAddInteraction} onUpdateCustomer={onUpdateCustomer} onSetNextAction={onSetNextAction} language={language} />
                <CustomerProfileCard customer={customer} language={language} />
                <div className="card">
                    <div className="flex items-center justify-between px-4 pt-3">
                        <h3 className="card-title">{t('shell.recent', language)}</h3>
                        {customer.interactions.length > 3 && (
                            <button onClick={() => setTab('activity')} className="btn btn-ghost btn-sm">{t('shell.viewAll', language)} <ArrowRight className="w-4 h-4" /></button>
                        )}
                    </div>
                    <InteractionTable interactions={customer.interactions.slice(0, 3)} language={language} onUpdate={(id, patch) => onUpdateInteraction(customer.id, id, patch)} onDelete={id => onDeleteInteraction(customer.id, id)} />
                </div>
            </div>
        )}

        {tab === 'activity' && (
            <div className="space-y-3">
                <InteractionLogger customer={customer} onAddInteraction={onAddInteraction} onUpdateCustomer={onUpdateCustomer} onSetNextAction={onSetNextAction} language={language} />
                <div className="flex flex-wrap items-center gap-2">
                    <select
                        value={typeFilter}
                        onChange={e => setTypeFilter(e.target.value)}
                        aria-label={t('filters.type', language)}
                        className="input w-auto"
                    >
                        <option value="all">{t('filters.all', language)}</option>
                        {Object.values(InteractionType).map(it => <option key={it} value={it}>{translateInteractionType(it, language)}</option>)}
                    </select>
                    <input type="date" value={startDateFilter} onChange={e => setStartDateFilter(e.target.value)} className="input w-auto" aria-label={t('filters.from', language)} />
                    <span className="text-text-secondary text-sm">–</span>
                    <input type="date" value={endDateFilter} onChange={e => setEndDateFilter(e.target.value)} min={startDateFilter} className="input w-auto" aria-label={t('filters.to', language)} />
                </div>
                <div className="card">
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
