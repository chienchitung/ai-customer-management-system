import React, { useEffect, useMemo, useRef, useState } from 'react';
import ReactDOM from 'react-dom';
import { Customer } from '../types';
import { t, tf } from '../localization';
import { searchCustomers } from '../lib/customerSearch';
import { Avatar, StatusBadge } from './ui';
import { PlusIcon, SearchIcon } from './icons';

interface Props {
  customers: Customer[];
  language: 'en' | 'zh';
  onClose: () => void;
  onOpenCustomer: (id: string) => void;
  onCreate: (name: string) => void;
}

/** Finds a customer from any page (⌘K). Pages and actions are left to the menus that already show them. */
export const CustomerSearch: React.FC<Props> = ({ customers, language, onClose, onOpenCustomer, onCreate }) => {
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const listRef = useRef<HTMLUListElement>(null);
  const hits = useMemo(() => searchCustomers(customers, query), [customers, query]);
  const name = query.trim();
  const canCreate = !!name && !hits.length;

  useEffect(() => setActive(0), [query]);
  useEffect(() => { listRef.current?.querySelector('[aria-selected=true]')?.scrollIntoView({ block: 'nearest' }); }, [active]);

  const open = (id: string) => { onClose(); onOpenCustomer(id); };
  const create = (value: string) => { onClose(); onCreate(value); };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive(a => Math.max(0, Math.min(a + 1, hits.length - 1))); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive(a => Math.max(a - 1, 0)); }
    else if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
      e.preventDefault();
      // The input's live value, so a fast Enter never acts on stale results.
      const live = e.currentTarget.value;
      const hit = live === query ? hits[active] : searchCustomers(customers, live)[0];
      if (hit) open(hit.customer.id);
      else if (live.trim()) create(live.trim());
    }
    else if (e.key === 'Escape') { e.preventDefault(); onClose(); }
  };

  const option = (selected: boolean) => `flex items-center gap-3 px-2 py-2 min-h-[3rem] rounded-md cursor-pointer text-sm ${selected ? 'bg-secondary' : ''}`;
  return ReactDOM.createPortal(
    <div className="fixed inset-0 z-50 bg-black/40 flex items-start justify-center pt-4 sm:pt-[12vh] px-4" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label={t('shell.search', language)} className="w-full max-w-xl bg-surface border border-border rounded-lg shadow-2xl overflow-hidden animate-fade-in" onClick={e => e.stopPropagation()}>
        <div className="flex items-center gap-2 px-4 border-b border-border">
          <SearchIcon className="w-4 h-4 text-text-secondary" />
          <input
            autoFocus value={query} onChange={e => setQuery(e.target.value)} onKeyDown={onKeyDown}
            placeholder={t('shell.searchHint', language)} aria-label={t('shell.search', language)}
            role="combobox" aria-expanded="true" aria-controls="customer-search-list"
            aria-activedescendant={canCreate ? 'found-new' : hits[active] ? `found-${hits[active].customer.id}` : undefined}
            className="flex-grow min-w-0 h-12 bg-transparent outline-none focus-visible:outline-none text-sm placeholder:text-text-secondary/70"
          />
          <kbd className="kbd">Esc</kbd>
        </div>
        <div className="max-h-[50vh] overflow-y-auto p-2">
          {!name && hits.length > 0 && <p className="px-2 pt-1 pb-1.5 text-xs font-medium text-text-secondary">{t('shell.recentCustomers', language)}</p>}
          {!hits.length && <p className="px-2 pt-2 pb-2 text-sm text-text-secondary" role="status">{t(name ? 'shell.noResults' : 'shell.noCustomers', language)}</p>}
          <ul id="customer-search-list" ref={listRef} role="listbox" aria-label={t('shell.customers', language)}>
            {hits.map(({ customer, found }, i) => (
              <li key={customer.id} id={`found-${customer.id}`} role="option" aria-selected={i === active} onMouseMove={() => setActive(i)} onClick={() => open(customer.id)} className={option(i === active)}>
                <Avatar name={customer.name} size="sm" />
                <span className="min-w-0 flex-grow">
                  <span className="block truncate">{customer.name}<span className="ml-2 text-xs text-text-secondary">{customer.company}</span></span>
                  {found && <span className="block truncate text-xs text-text-secondary">{found}</span>}
                </span>
                <StatusBadge status={customer.status} language={language} />
              </li>
            ))}
            {canCreate && (
              <li id="found-new" role="option" aria-selected="true" onClick={() => create(name)} className={option(true)}>
                <PlusIcon className="w-4 h-4" /><span className="truncate">{tf('shell.createNamed', language, { name })}</span>
              </li>
            )}
          </ul>
        </div>
      </div>
    </div>,
    document.body,
  );
};
