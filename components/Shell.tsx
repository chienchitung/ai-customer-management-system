import React, { useEffect, useMemo, useRef, useState } from 'react';
import ReactDOM from 'react-dom';
import { Customer } from '../types';
import { t } from '../localization';
import { Avatar, StatusBadge, Wordmark } from './ui';
import { SearchIcon, PlusIcon, PasteIcon, DocumentIcon } from './icons';

import { CircleCheck, CalendarDays, Users, ChartNoAxesColumn, PanelLeftClose, PanelLeftOpen } from 'lucide-react';
type Language = 'en' | 'zh';
export type MainView = 'today' | 'management' | 'calendar' | 'dashboard';

export const NavIcon: React.FC<{ view: MainView; className?: string }> = ({ view, className = 'w-[18px] h-[18px]' }) => { const Icon = { today: CircleCheck, management: Users, calendar: CalendarDays, dashboard: ChartNoAxesColumn }[view]; return <Icon className={className} aria-hidden="true" />; };

export const isMac = () => typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);

// ---------- Sidebar (desktop) ----------

export const Sidebar: React.FC<{
  collapsed: boolean;
  /** Omitted when the sidebar is forced into the rail (narrow screens). */
  onToggle?: () => void;
  /** Undefined when a page outside the main nav (e.g. Settings) is shown. */
  view?: MainView;
  onChange: (v: MainView) => void;
  todayCount: number;
  customerCount: number;
  language: Language;
  onOpenPalette: () => void;
  onNewCustomer: () => void;
  onCapture: () => void;
  onReadDocument: () => void;
  footer: React.ReactNode;
}> = ({ collapsed, onToggle, view, onChange, todayCount, customerCount, language, onOpenPalette, onNewCustomer, onCapture, onReadDocument, footer }) => {
  const item = (v: MainView, key: string, count?: number, highlight?: boolean) => (
    <button
      key={v}
      onClick={() => onChange(v)}
      aria-label={collapsed ? t(`shell.titles.${v}`, language) : undefined}
      aria-current={view === v ? 'page' : undefined}
      title={`${t(`shell.titles.${v}`, language)} (${key})`}
      className={`relative w-full flex items-center gap-3 h-9 px-2.5 rounded-md text-sm transition-colors ${collapsed ? 'justify-center' : ''} ${
        view === v ? 'bg-secondary text-text-primary font-semibold [&>svg]:text-marker before:absolute before:left-0 before:inset-y-2 before:w-[3px] before:rounded-full before:bg-marker' : 'text-text-secondary hover:bg-secondary/60 hover:text-text-primary'
      }`}
    >
      <NavIcon view={v} />
        {!collapsed && <span className="flex-grow text-left">{t(`shell.titles.${v}`, language)}</span>}
      {!collapsed && count !== undefined && count > 0 && (
        <span className={`text-xs tabular-nums ${highlight ? 'min-w-[20px] h-5 px-1.5 rounded bg-rose-600 text-white font-semibold flex items-center justify-center' : 'text-text-secondary'}`}>{count}</span>
      )}
    </button>
  );

  const toggleLabel = language === 'zh' ? (collapsed ? '展開側欄' : '收合側欄') : (collapsed ? 'Expand sidebar' : 'Collapse sidebar');
  const extra = (label: string, icon: React.ReactNode, onClick: () => void) => (
    <button onClick={onClick} title={label} aria-label={collapsed ? label : undefined} className={`w-full flex items-center gap-3 h-9 px-2.5 rounded-md text-sm text-text-secondary hover:bg-secondary hover:text-text-primary transition-colors ${collapsed ? 'justify-center' : ''}`}>
      {icon}{!collapsed && <span className="flex-grow text-left">{label}</span>}
    </button>
  );

  return (
    <aside className={`app-sidebar hidden md:flex ${collapsed ? 'w-16' : 'w-56'} transition-[width] duration-200 flex-shrink-0 flex-col px-2.5 py-3 gap-3`} aria-label={t('settings.menu', language)}>
      <div className={`flex items-center gap-2.5 h-9 flex-shrink-0 [@media(max-height:500px)]:hidden ${collapsed ? 'justify-center' : 'pl-2'}`}>
        {(!collapsed || !onToggle) && <img src="/pulse-logo.svg" alt="" className="w-7 h-7 flex-shrink-0" aria-hidden="true" />}
        {!collapsed && <span className="flex-grow font-semibold text-[15px]"><Wordmark /></span>}
        {onToggle && <button onClick={onToggle} aria-expanded={!collapsed} aria-label={toggleLabel} title={toggleLabel} className="btn btn-ghost btn-icon">{collapsed ? <PanelLeftOpen className="w-[18px] h-[18px]" /> : <PanelLeftClose className="w-[18px] h-[18px]" />}</button>}
      </div>

      <button aria-label={collapsed ? t('shell.search', language) : undefined} title={t('shell.search', language)} onClick={onOpenPalette} className={`w-full flex-shrink-0 flex items-center gap-3 h-9 px-2.5 rounded-md bg-surface text-sm text-text-secondary hover:text-text-primary transition-colors ${collapsed ? 'justify-center' : ''}`}>
        <SearchIcon className="w-[18px] h-[18px]" />
        {!collapsed && <span className="flex-grow min-w-0 truncate text-left">{t('shell.search', language)}</span>}
        <kbd className={collapsed ? 'hidden' : 'text-xs whitespace-nowrap flex-shrink-0'}>{isMac() ? '⌘K' : 'Ctrl K'}</kbd>
      </button>

      {/* The one place to add a customer, the same on every page. */}
      <button onClick={onNewCustomer} aria-label={collapsed ? t('shell.newCustomer', language) : undefined} title={`${t('shell.newCustomer', language)} (N)`} className="btn btn-primary w-full flex-shrink-0 font-semibold">
        <PlusIcon className="w-[18px] h-[18px]" />{!collapsed && t('shell.newCustomer', language)}
      </button>

      {/* Scrolls on short screens (a phone on its side), so the account menu below stays in reach. */}
      <div className="flex-1 min-h-0 overflow-y-auto space-y-3 -mx-1 px-1">
      <nav className="space-y-0.5" aria-label="Main">
        {item('today', '1', todayCount, true)}
        {item('management', '2', customerCount)}
        {item('calendar', '3')}
        {item('dashboard', '4')}
      </nav>

      <div className="space-y-0.5 border-t border-border pt-3">
        {extra(t('capture.button', language), <PasteIcon className="w-[18px] h-[18px]" />, onCapture)}
        {extra(t('docAgent.button', language), <DocumentIcon className="w-[18px] h-[18px]" />, onReadDocument)}
      </div>
      </div>

      <div className="flex-shrink-0">{footer}</div>
    </aside>
  );
};

// ---------- Command palette (⌘K) ----------

interface Command {
  id: string;
  group: 'customers' | 'pages' | 'actions';
  label: string;
  hint?: string;
  icon: React.ReactNode;
  keywords: string;
  run: () => void;
}

export const CommandPalette: React.FC<{
  isOpen: boolean;
  onClose: () => void;
  customers: Customer[];
  language: Language;
  onOpenCustomer: (id: string) => void;
  onNavigate: (v: MainView) => void;
  actions: { id: string; label: string; icon: React.ReactNode; run: () => void; hint?: string }[];
}> = ({ isOpen, onClose, customers, language, onOpenCustomer, onNavigate, actions }) => {
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const listRef = useRef<HTMLUListElement>(null);

  // Mounted fresh on every open (see App), so query/selection always start empty.

  const commands = useMemo<Command[]>(() => [
    ...customers.map(c => ({
      id: `c-${c.id}`, group: 'customers' as const, label: c.name, hint: c.company,
      icon: <Avatar name={c.name} size="sm" />,
      keywords: `${c.name} ${c.company} ${c.email} ${(c.keyContacts ?? []).map(k => k.name).join(' ')}`.toLowerCase(),
      run: () => onOpenCustomer(c.id),
    })),
    ...(['today', 'management', 'calendar', 'dashboard'] as MainView[]).map((v, i) => ({
      id: `p-${v}`, group: 'pages' as const, label: t(`shell.titles.${v}`, language), hint: String(i + 1),
      icon: <NavIcon view={v} className="w-4 h-4" />, keywords: `${v} ${t(`shell.titles.${v}`, language)}`.toLowerCase(),
      run: () => onNavigate(v),
    })),
    ...actions.map(a => ({ ...a, group: 'actions' as const, keywords: a.label.toLowerCase() })),
  ], [customers, language, actions, onOpenCustomer, onNavigate]);

  const filterCommands = (raw: string) => {
    const q = raw.trim().toLowerCase();
    if (!q) return commands.filter(c => c.group !== 'customers' || commands.indexOf(c) < 5);
    return commands.filter(c => q.split(/\s+/).every(term => c.keywords.includes(term))).slice(0, 30);
  };
  const q = query.trim().toLowerCase();
  const results = useMemo(() => filterCommands(query), [commands, query]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => setActive(0), [q]);
  useEffect(() => {
    listRef.current?.querySelector(`[data-index="${active}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [active]);

  if (!isOpen) return null;

  const run = (cmd?: Command) => {
    if (!cmd) return;
    onClose();
    cmd.run();
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive(a => Math.min(a + 1, results.length - 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive(a => Math.max(a - 1, 0)); }
    else if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
      e.preventDefault();
      // Use the input's live value so a fast Enter never acts on stale results.
      const live = (e.currentTarget as HTMLInputElement).value;
      run(live === query ? results[active] : filterCommands(live)[0]);
    }
    else if (e.key === 'Escape') { e.preventDefault(); onClose(); }
  };

  const groups: Command['group'][] = ['customers', 'pages', 'actions'];
  let index = -1;

  return ReactDOM.createPortal(
    <div className="fixed inset-0 z-50 bg-black/40 flex items-start justify-center pt-4 sm:pt-[12vh] px-4" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label={t('shortcuts.palette', language)} className="w-full max-w-xl bg-surface border border-border rounded-lg shadow-2xl overflow-hidden animate-fade-in" onClick={e => e.stopPropagation()}>
        <div className="flex items-center gap-2 px-4 border-b border-border">
          <SearchIcon className="w-4 h-4 text-text-secondary" />
          <input
            autoFocus
            value={query}
            onChange={e => setQuery(e.target.value)}
            onKeyDown={onKeyDown}
            placeholder={t('shell.search', language)}
            aria-label={t('shell.search', language)}
            role="combobox"
            aria-expanded="true"
            aria-controls="palette-list"
            aria-activedescendant={results[active] ? `cmd-${results[active].id}` : undefined}
            className="flex-grow h-12 bg-transparent outline-none focus-visible:outline-none text-sm placeholder:text-text-secondary/70"
          />
          <kbd className="kbd">Esc</kbd>
        </div>
        <ul id="palette-list" ref={listRef} role="listbox" className="max-h-[50vh] overflow-y-auto p-2">
          {results.length === 0 && <li className="px-3 py-6 text-center text-sm text-text-secondary">{t('shell.noResults', language)}</li>}
          {groups.map(group => {
            const items = results.filter(r => r.group === group);
            if (!items.length) return null;
            return (
              <li key={group} role="presentation">
                <p className="px-2 pt-2 pb-1 text-xs font-medium text-text-secondary">{t(`shell.${group}`, language)}</p>
                <ul role="presentation">
                  {items.map(cmd => {
                    index += 1;
                    const i = index;
                    const customer = cmd.group === 'customers' ? customers.find(c => `c-${c.id}` === cmd.id) : null;
                    return (
                      <li
                        key={cmd.id}
                        id={`cmd-${cmd.id}`}
                        role="option"
                        aria-selected={i === active}
                        data-index={i}
                        onMouseMove={() => setActive(i)}
                        onClick={() => run(cmd)}
                        className={`flex items-center gap-3 px-2 h-11 sm:h-9 rounded-md cursor-pointer text-sm ${i === active ? 'bg-secondary text-text-primary' : 'text-text-primary'}`}
                      >
                        <span className="text-text-secondary flex-shrink-0">{cmd.icon}</span>
                        <span className="truncate">{cmd.label}</span>
                        {cmd.hint && <span className="text-xs text-text-secondary truncate">{cmd.hint}</span>}
                        {customer && <span className="ml-auto"><StatusBadge status={customer.status} language={language} /></span>}
                      </li>
                    );
                  })}
                </ul>
              </li>
            );
          })}
        </ul>
        <div className="px-4 py-2 border-t border-border text-xs text-text-secondary hidden sm:flex gap-4">
          <span><kbd className="kbd">↑</kbd> <kbd className="kbd">↓</kbd> {language === 'zh' ? '選擇' : 'Navigate'}</span>
          <span><kbd className="kbd">Enter</kbd> {language === 'zh' ? '開啟' : 'Open'}</span>
        </div>
      </div>
    </div>,
    document.body,
  );
};
