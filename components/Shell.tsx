import React from 'react';
import { t } from '../localization';
import { Wordmark } from './ui';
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
  onOpenSearch: () => void;
  onNewCustomer: () => void;
  onCapture: () => void;
  onReadDocument: () => void;
  footer: React.ReactNode;
}> = ({ collapsed, onToggle, view, onChange, todayCount, customerCount, language, onOpenSearch, onNewCustomer, onCapture, onReadDocument, footer }) => {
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

      <button aria-label={collapsed ? t('shell.search', language) : undefined} title={t('shell.search', language)} onClick={onOpenSearch} className={`w-full flex-shrink-0 flex items-center gap-3 h-9 px-2.5 rounded-md bg-surface text-sm text-text-secondary hover:text-text-primary transition-colors ${collapsed ? 'justify-center' : ''}`}>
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
