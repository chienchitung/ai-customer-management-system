import { MeetingDraft } from '../calendar/MeetingModal';
import React, { useState, useMemo, useEffect, useRef } from 'react';
import { convertMoney } from '../../lib/currency';
import { Customer, CustomerStatus, Interaction, NextAction, Meeting } from '../../types';
import { t, tf, translateStatus } from '../../localization';
import { isDemoCustomer } from '../../data/demo';
import { useMediaQuery } from '../../hooks/useMediaQuery';
import { daysBetween, todayISO } from '../../lib/dates';
import { isOpen, STALE_DAYS } from '../../lib/insights';
import { DealAmount, useCurrency } from '../Currency';
import AIAssistant from '../AIAssistant';
import { useConfirm } from '../ConfirmDialog';
import { Avatar, STATUS_DOT } from '../ui';
import { PlusIcon, ArrowLeftIcon, SearchIcon, FilterIcon, CloseIcon } from '../icons';
import { CustomerDetails } from './CustomerDetails';
import { BulkBar } from './BulkBar';

export interface CustomerDashboardProps {
  viewMode: 'list' | 'kanban';
  customers: Customer[];
  selectedCustomer: Customer | null;
  onSelectCustomer: (id: string | null) => void;
  onAddInteraction: (customerId: string, interaction: Omit<Interaction, 'id'>) => void;
  onUpdateCustomer: (customerId: string, updatedData: Partial<Omit<Customer, 'id'>>) => void;
  onMoveCustomer: (draggedId: string, newStatus: CustomerStatus, newIndex: number) => void;
  onOpenAddCustomerModal: (status?: CustomerStatus) => void;
  onEditCustomer: (customer: Customer) => void;
  language: 'en' | 'zh';
  isAIAssistantOpen: boolean;
  onCloseAIAssistant: () => void;
  onSetNextAction: (customerId: string, action: NextAction | undefined) => void;
  onSnooze: (customerId: string, days: number) => void;
  onCompleteAction: (customerId: string) => void;
  onDeleteCustomers: (ids: string[]) => void;
  onBulkUpdate: (ids: string[], patch: { status?: CustomerStatus; followUpDays?: number }) => void;
  onUpdateInteraction: (customerId: string, interactionId: string, patch: Partial<Omit<Interaction, 'id'>>) => void;
  onDeleteInteraction: (customerId: string, interactionId: string) => void;
  onReadDocument: (customerId: string) => void;
  onOpenMeeting: (draft: MeetingDraft) => void;
  onLogMeeting: (customerId: string, meeting: Meeting) => void;
}

const SORT_KEY = 'aicms.sort.v1';
const SORT_KEYS = ['default', 'due', 'value', 'lastContact', 'name'] as const;
type SortKey = typeof SORT_KEYS[number];

export const CustomerList: React.FC<CustomerDashboardProps> = ({
  customers,
  selectedCustomer,
  onSelectCustomer,
  onAddInteraction,
  onUpdateCustomer,
  onOpenAddCustomerModal,
  onEditCustomer,
  language,
  isAIAssistantOpen,
  onCloseAIAssistant,
  onSetNextAction,
  onSnooze,
  onCompleteAction,
  onDeleteCustomers,
  onBulkUpdate,
  onUpdateInteraction,
  onDeleteInteraction,
  onReadDocument,
  onOpenMeeting,
  onLogMeeting,
}) => {
    const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
    const toggleSelected = (id: string) => setSelectedIds(prev => {
        const next = new Set(prev);
        if (next.has(id)) next.delete(id); else next.add(id);
        return next;
    });
    // Drop selections for customers that no longer exist.
    useEffect(() => {
        setSelectedIds(prev => new Set([...prev].filter(id => customers.some(c => c.id === id))));
    }, [customers]);
    const today = todayISO();
    const confirm = useConfirm();
    // Side-by-side AI column needs ~1440px (sidebar + list + details + AI). Between 1024 and 1440px
    // (common on laptops with display scaling) it slides over the details from the right; below that
    // it stacks under the details.
    const isLargeScreen = useMediaQuery('(min-width: 1440px)');
    const isDesktop = useMediaQuery('(min-width: 1024px)');
    const aiMode: 'column' | 'drawer' | 'stacked' = isLargeScreen ? 'column' : isDesktop ? 'drawer' : 'stacked';
    const stackedAIRef = useRef<HTMLDivElement>(null);
    // When the assistant opens below the details, bring it into view.
    useEffect(() => {
        if (isAIAssistantOpen && aiMode === 'stacked') stackedAIRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, [isAIAssistantOpen, aiMode]);
    useEffect(() => {
        if (!isAIAssistantOpen || aiMode !== 'drawer') return;
        const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !e.defaultPrevented && !document.querySelector('[role=dialog][aria-modal=true]')) onCloseAIAssistant(); };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [isAIAssistantOpen, aiMode, onCloseAIAssistant]);
    const [searchQuery, setSearchQuery] = useState('');
    const [sortBy, setSortBy] = useState<SortKey>(() => {
        try { const v = localStorage.getItem(SORT_KEY); return (SORT_KEYS as readonly string[]).includes(v ?? '') ? v as SortKey : 'default'; } catch { return 'default'; }
    });
    useEffect(() => { try { localStorage.setItem(SORT_KEY, sortBy); } catch { /* storage unavailable */ } }, [sortBy]);
    const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);
    const [statusFilter, setStatusFilter] = useState('all');
    const [currencyFilter, setCurrencyFilter] = useState<string[]>([]);
    const usedCurrencies = [...new Set(customers.filter(c => c.dealValue != null).map(c => c.dealCurrency || 'USD'))].sort();
    const [lastContactStart, setLastContactStart] = useState('');
    const [lastContactEnd, setLastContactEnd] = useState('');
    const fx = useCurrency();
    const [dealValueMin, setDealValueMin] = useState('');
    const [dealValueMax, setDealValueMax] = useState('');

    const handleClearFilters = () => {
        setSearchQuery('');
        setStatusFilter('all');
        setCurrencyFilter([]);
        setLastContactStart('');
        setLastContactEnd('');
        setDealValueMin('');
        setDealValueMax('');
    };

    const filteredCustomers = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        return customers
            .filter(customer =>
                // Search across name, company, email and contacts
                !q ||
                customer.name.toLowerCase().includes(q) ||
                customer.company.toLowerCase().includes(q) ||
                customer.email.toLowerCase().includes(q) ||
                (customer.keyContacts ?? []).some(k => k.name.toLowerCase().includes(q))
            )
            .filter(customer => {
                // Status Filter
                if (statusFilter === 'all') return true;
                return customer.status === statusFilter;
            })
            .filter(customer => !currencyFilter.length || (customer.dealValue != null && currencyFilter.includes(customer.dealCurrency || 'USD')))
            .filter(customer => {
                // Last Contact Date Filter
                if (!lastContactStart && !lastContactEnd) return true;
                const customerDate = new Date(customer.lastContact);
                if (lastContactStart && customerDate < new Date(lastContactStart)) return false;
                if (lastContactEnd) {
                    const endDate = new Date(lastContactEnd);
                    endDate.setHours(23, 59, 59, 999);
                    if (customerDate > endDate) return false;
                }
                return true;
            })
            .filter(customer => {
                // Deal Value Filter
                const min = dealValueMin ? parseFloat(dealValueMin) : null;
                const max = dealValueMax ? parseFloat(dealValueMax) : null;
                if (min === null && max === null) return true;
                
                const value = customer.dealValue == null ? undefined : convertMoney(customer.dealValue, customer.dealCurrency || 'USD', fx.currency, fx.rates) ?? undefined;
                if (value === undefined) return false;
                
                const minMatch = min === null || value >= min;
                const maxMatch = max === null || value <= max;
                return minMatch && maxMatch;
            });
    }, [customers, searchQuery, statusFilter, currencyFilter, lastContactStart, lastContactEnd, dealValueMin, dealValueMax, fx.currency, fx.rates]);

    const sortedCustomers = useMemo(() => {
        if (sortBy === 'default') return filteredCustomers;
        const value = (c: Customer) => c.dealValue == null ? -1 : convertMoney(c.dealValue, c.dealCurrency || 'USD', fx.currency, fx.rates) ?? -1;
        const list = [...filteredCustomers];
        switch (sortBy) {
            // Customers without a due date go last.
            case 'due': return list.sort((a, b) => (a.nextAction?.dueDate || '9999').localeCompare(b.nextAction?.dueDate || '9999'));
            case 'value': return list.sort((a, b) => value(b) - value(a));
            case 'lastContact': return list.sort((a, b) => (a.lastContact || '').localeCompare(b.lastContact || ''));
            case 'name': return list.sort((a, b) => a.name.localeCompare(b.name, language === 'zh' ? 'zh-Hant' : 'en'));
        }
        return list;
    }, [filteredCustomers, sortBy, fx.currency, fx.rates, language]);


    return (
         <div className="flex h-full overflow-hidden">
            {/* Customer List Panel (Sidebar on desktop, full view on mobile) */}
            <div className={`
                ${selectedCustomer ? 'hidden lg:flex' : 'flex'}
                w-full lg:w-72 xl:w-80 flex-shrink-0
                flex-col lg:border-r border-border
            `}>
                <div className="p-3 border-b border-border">
                  <div className="flex items-center gap-2">
                    <div className="relative flex-grow">
                      <input
                        id="customer-search"
                        type="search"
                        aria-label={t('searchCustomer', language)}
                        placeholder={`${t('searchCustomer', language)}  /`}
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className="input pl-8"
                      />
                      <div className="absolute inset-y-0 left-0 pl-2.5 flex items-center pointer-events-none">
                        <SearchIcon className="w-4 h-4 text-text-secondary" />
                      </div>
                    </div>
                    <button 
                        onClick={() => setShowAdvancedFilters(prev => !prev)}
                        className={`btn btn-icon ${showAdvancedFilters ? 'btn-secondary text-primary' : 'btn-ghost'}`}
                        title={t('filters.advancedFilters', language)}
                        aria-label={t('filters.advancedFilters', language)}
                        aria-expanded={showAdvancedFilters}
                    >
                        <FilterIcon className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="flex items-center justify-between gap-2 mt-2 text-xs text-text-secondary">
                    <span aria-live="polite">{tf('sort.count', language, { n: sortedCustomers.length })}</span>
                    <label className="flex items-center gap-1">
                      {t('sort.label', language)}
                      <select value={sortBy} onChange={e => setSortBy(e.target.value as SortKey)} className="bg-transparent text-text-primary font-medium rounded-md px-1 py-1 cursor-pointer">
                        {SORT_KEYS.map(k => <option key={k} value={k}>{t(`sort.${k}`, language)}</option>)}
                      </select>
                    </label>
                  </div>
                  {showAdvancedFilters && (
                    <div className="p-3 mt-3 space-y-3 rounded-md border border-border bg-secondary/40">
                        <div>
                            <label className="text-xs font-medium text-text-secondary">{t('filters.status', language)}</label>
                            <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)} className="input mt-1">
                                <option value="all">{t('filters.allStatuses', language)}</option>
                                {Object.values(CustomerStatus).map(s => <option key={s} value={s}>{translateStatus(s, language)}</option>)}
                            </select>
                        </div>
                        <div>
                            <label className="text-xs font-medium text-text-secondary">{t('filters.lastContact', language)}</label>
                            <div className="flex items-center gap-2 mt-1">
                                <input type="date" value={lastContactStart} onChange={e => setLastContactStart(e.target.value)} className="input" />
                                <span className="text-text-secondary text-sm">-</span>
                                <input type="date" value={lastContactEnd} onChange={e => setLastContactEnd(e.target.value)} min={lastContactStart} className="input" />
                            </div>
                        </div>
                        <div>
                            <label className="text-xs font-medium text-text-secondary">{t('filters.dealValue', language)} ({fx.currency})</label>
                             <div className="flex items-center gap-2 mt-1">
                                <input type="number" placeholder={t('filters.min', language)} value={dealValueMin} onChange={e => setDealValueMin(e.target.value)} className="input" />
                                <span className="text-text-secondary text-sm">-</span>
                                <input type="number" placeholder={t('filters.max', language)} value={dealValueMax} onChange={e => setDealValueMax(e.target.value)} className="input" />
                            </div>
                        </div>
                        {usedCurrencies.length > 1 && (
                        <div role="group" aria-label={t('filters.currency', language)}>
                            <span className="text-xs font-medium text-text-secondary">{t('filters.currency', language)}</span>
                            <div className="flex flex-wrap gap-1.5 mt-1">
                                {usedCurrencies.map(c => (
                                    <button key={c} type="button" aria-pressed={currencyFilter.includes(c)} onClick={() => setCurrencyFilter(prev => (prev.includes(c) ? prev.filter(x => x !== c) : [...prev, c]))}
                                        className={`btn btn-sm ${currencyFilter.includes(c) ? 'btn-primary' : 'btn-secondary'}`}>{c}</button>
                                ))}
                            </div>
                        </div>
                        )}
                        <button onClick={handleClearFilters} className="btn btn-ghost btn-sm w-full">{t('filters.clear', language)}</button>
                    </div>
                  )}
                </div>
                {selectedIds.size > 0 && (
                    <BulkBar
                        count={selectedIds.size}
                        language={language}
                        onSelectAll={() => setSelectedIds(new Set(filteredCustomers.map(c => c.id)))}
                        onClear={() => setSelectedIds(new Set())}
                        onStatus={status => onBulkUpdate([...selectedIds], { status })}
                        onFollowUp={() => onBulkUpdate([...selectedIds], { followUpDays: 3 })}
                        onDelete={async () => {
                            if (await confirm(tf('bulk.confirmDelete', language, { n: selectedIds.size }), { danger: true, confirmLabel: t('bulk.delete', language) })) {
                                onDeleteCustomers([...selectedIds]);
                                setSelectedIds(new Set());
                            }
                        }}
                    />
                )}
                <ul className="p-2 space-y-px flex-grow overflow-y-auto">
                {sortedCustomers.map(customer => {
                    const due = customer.nextAction?.dueDate;
                    const overdue = isOpen(customer) && !!due && due < today;
                    const dueToday = isOpen(customer) && due === today;
                    const since = customer.lastContact ? daysBetween(customer.lastContact, today) : null;
                    const stale = isOpen(customer) && since !== null && since >= STALE_DAYS;
                    return (
                    <li
                        key={customer.id}
                        className={`group px-2 py-2 rounded-md transition-colors flex items-center gap-2.5 ${
                            selectedCustomer?.id === customer.id ? 'bg-secondary' : 'hover:bg-secondary/60'
                        }`}
                    >
                        <label className="flex-shrink-0 flex items-center justify-center w-7 h-8 cursor-pointer" onClick={e => e.stopPropagation()}>
                            <input
                                type="checkbox"
                                aria-label={tf('bulk.selectOne', language, { name: customer.name })}
                                checked={selectedIds.has(customer.id)}
                                onClick={e => e.stopPropagation()}
                                onChange={() => toggleSelected(customer.id)}
                                className="accent-primary w-4 h-4 cursor-pointer"
                            />
                        </label>
                        {/* The row body is a button so the list works with keyboard and screen readers. */}
                        <button
                            type="button"
                            onClick={() => onSelectCustomer(customer.id)}
                            aria-current={selectedCustomer?.id === customer.id ? 'true' : undefined}
                            className="flex-grow min-w-0 flex items-center gap-2.5 text-left rounded-md"
                        >
                        <Avatar name={customer.name} />
                        <div className="flex-grow min-w-0">
                            <div className="flex justify-between items-center gap-2">
                                <div className="flex items-center gap-1.5 min-w-0">
                                    <p className="text-sm font-medium text-text-primary truncate">{customer.name}</p>
                                    {isDemoCustomer(customer) && <span className="flex-shrink-0 text-[10px] font-medium px-1 py-px rounded border border-amber-300 text-amber-800 dark:border-amber-500/40 dark:text-amber-300">{t('demo.tag', language)}</span>}
                                </div>
                                <span className="flex-shrink-0 whitespace-nowrap text-xs text-text-secondary">
                                    {overdue ? <span className="text-rose-700 dark:text-rose-400 font-medium">{t('todayView.overdue', language)}</span>
                                    : dueToday ? <span className="text-amber-700 dark:text-amber-400 font-medium">{t('todayView.dueToday', language)}</span>
                                    : since !== null ? <span className={stale ? 'text-sky-700 dark:text-sky-400 font-medium' : ''}>{tf('lastContactAgo', language, { n: since })}</span> : null}
                                </span>
                            </div>
                            <div className="flex items-start gap-1.5 text-xs text-text-secondary min-w-0">
                                <span className={`w-1.5 h-1.5 mt-[5px] rounded-full flex-shrink-0 ${STATUS_DOT[customer.status]}`} title={translateStatus(customer.status, language)} />
                                <span className="truncate">{customer.company}</span>
                                {customer.dealValue ? <span className="ml-auto flex-shrink-0 tabular-nums text-right"><DealAmount customer={customer} /></span> : null}
                            </div>
                        </div>
                        </button>
                    </li>
                    );
                })}
                </ul>
            </div>

            {/* Main Content (Details + AI) */}
            <div className={`
                ${selectedCustomer ? 'flex' : 'hidden lg:flex'}
                flex-grow flex-col min-w-0
            `}>
                {selectedCustomer ? (
                <div className="flex h-full min-w-0">
                    <div
                        key={`${selectedCustomer.id}-${language}`}
                        className="flex-auto overflow-y-auto min-w-0"
                    >
                      <div className="max-w-3xl mx-auto px-4 md:px-8 py-6 space-y-5">
                        {/* Back button for mobile */}
                        <button
                            onClick={() => onSelectCustomer(null)}
                            className="lg:hidden btn btn-ghost btn-sm -ml-2"
                            aria-label={t('allCustomers', language)}
                        >
                            <ArrowLeftIcon className="w-4 h-4" />
                            <span>{t('allCustomers', language)}</span>
                        </button>

                        <CustomerDetails
                            customer={selectedCustomer}
                            onAddInteraction={onAddInteraction}
                            onUpdateInteraction={onUpdateInteraction}
                            onDeleteInteraction={onDeleteInteraction}
                            onUpdateCustomer={onUpdateCustomer}
                            onEditCustomer={() => onEditCustomer(selectedCustomer)}
                            onReadDocument={() => onReadDocument(selectedCustomer.id)}
                            onOpenMeeting={onOpenMeeting}
                            onLogMeeting={onLogMeeting}
                            onSetNextAction={onSetNextAction}
                            onSnooze={onSnooze}
                            onCompleteAction={onCompleteAction}
                            onDelete={async () => {
                                if (await confirm(tf('confirmDeleteOne', language, { name: selectedCustomer.name }), { danger: true, confirmLabel: t('bulk.delete', language) })) onDeleteCustomers([selectedCustomer.id]);
                            }}
                            language={language}
                        />
                        {aiMode === 'stacked' && isAIAssistantOpen && (
                            <div ref={stackedAIRef} className="h-[600px] card overflow-hidden scroll-mt-4">
                                <AIAssistant customer={selectedCustomer} language={language} onAddInteraction={onAddInteraction} onSetNextAction={onSetNextAction} />
                            </div>
                        )}
                      </div>
                    </div>
                    {aiMode === 'drawer' && isAIAssistantOpen && (
                    <aside className="fixed top-0 right-0 bottom-0 z-40 w-[400px] max-w-[85vw] bg-surface border-l border-border shadow-2xl animate-fade-in" aria-label={t('aiAssistant', language)}>
                        {/* The assistant has its own header; the close button sits in its empty right corner. */}
                        <button onClick={onCloseAIAssistant} className="btn btn-ghost btn-icon absolute top-2.5 right-2.5 z-10" aria-label={language === 'zh' ? '關閉 AI 助理' : 'Close AI assistant'} title={language === 'zh' ? '關閉（Esc）' : 'Close (Esc)'}>
                            <CloseIcon className="w-4 h-4" />
                        </button>
                        <div className="h-full overflow-hidden">
                            <AIAssistant customer={selectedCustomer} language={language} onAddInteraction={onAddInteraction} onSetNextAction={onSetNextAction} />
                        </div>
                    </aside>
                    )}
                    {aiMode === 'column' && isAIAssistantOpen && (
                    <aside
                        className={`flex-shrink-0 border-l border-border transition-all duration-200 ease-out ${isAIAssistantOpen ? 'w-80 2xl:w-96' : 'w-0 opacity-0 pointer-events-none border-l-0'}`}
                        aria-hidden={!isAIAssistantOpen}
                    >
                        <div className="h-full overflow-hidden">
                            <AIAssistant customer={selectedCustomer} language={language} onAddInteraction={onAddInteraction} onSetNextAction={onSetNextAction} />
                        </div>
                    </aside>
                    )}
                </div>
                ) : (
                <div className="hidden lg:flex flex-col items-center justify-center h-full text-text-secondary">
                    <p className="text-sm">{t('selectCustomerPrompt', language)}</p>
                    <button onClick={() => onOpenAddCustomerModal()} className="btn btn-secondary mt-4"><PlusIcon className="w-4 h-4" />{t('addNewCustomer', language)}</button>
                </div>
                )}
            </div>
        </div>
    );
};
