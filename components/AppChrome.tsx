import { Cloud, CloudOff, Monitor, MoreHorizontal } from 'lucide-react';
import { NavIcon } from './Shell';
import React from 'react';
import { DropdownMenu as Menu } from 'radix-ui';
import { t } from '../localization';
import { SyncStatus } from '../hooks/useCustomerStore';
import type { DriveStatus } from '../hooks/useDriveSync';
import { CheckIcon, PlusIcon } from './icons';
import { Avatar } from './ui';

type Language = 'en' | 'zh';
export interface MenuItem { label: string; onClick: () => void; danger?: boolean; }
export type SettingsSection = 'account' | 'preferences' | 'integrations' | 'data';

export const SyncBadge: React.FC<{ status: SyncStatus; drive?: DriveStatus; onRetry: () => void; language: Language }> = ({ status, drive, onRetry, language }) => {
  if (drive) {
    const [icon, label] = drive === 'saved' ? [<Cloud key="i" className="w-3.5 h-3.5" />, 'Google Drive'] : drive === 'syncing' ? [null, t('sync.saving', language)] : [<CloudOff key="i" className="w-3.5 h-3.5" />, t('drive.notSynced', language)];
    return <span role="status" className={`text-xs flex items-center gap-1 ${drive === 'saved' || drive === 'syncing' ? 'text-text-secondary' : 'text-amber-700 dark:text-amber-400'}`}>{icon}{label}</span>;
  }
  if (status === 'error') return <button onClick={onRetry} className="chip text-rose-600" role="status">{t('sync.error', language)} · {t('sync.retry', language)}</button>;
  if (status === 'saved') return null;
  return <span role="status" className="text-xs text-text-secondary flex items-center gap-1"><CheckIcon className="w-3.5 h-3.5" />{status === 'local' ? (language === 'zh' ? '本機儲存' : 'Local storage') : t('sync.' + status, language)}</span>;
};

export const SettingsMenu: React.FC<{
  language: Language; userEmail: string | null;
  onOpenSettings: (section: SettingsSection) => void;
  onShowShortcuts: () => void; onSignOut: () => void;
  /** Present when signing in is possible and has not happened. */
  onSignIn?: () => void;
  variant?: 'icon' | 'account';
}> = ({ language, userEmail, onOpenSettings, onShowShortcuts, onSignOut, onSignIn, variant = 'icon' }) => {
  const zh = language === 'zh';
  const name = userEmail?.split('@')[0] || (zh ? '本機模式' : 'Local mode');
  const identity = userEmail ? <Avatar name={name} size="sm" /> : <span className="w-8 h-8 rounded-lg bg-secondary flex items-center justify-center" aria-hidden="true"><Monitor className="w-5 h-5" /></span>;
  const entries: [SettingsSection, string][] = [
    ['account', zh ? '帳號資訊' : 'Account'],
    ['preferences', zh ? '外觀與語言' : 'Appearance & language'],
    ['integrations', zh ? '整合服務' : 'Integrations'],
    ['data', zh ? '資料管理' : 'Data management'],
  ];
  return <Menu.Root>
    <Menu.Trigger asChild>
      <button className={variant === 'account' ? 'w-full flex items-center gap-3 p-2 rounded-lg hover:bg-secondary text-left' : 'btn btn-ghost btn-icon'} aria-label={variant === 'account' ? undefined : (zh ? '帳號與設定' : 'Account & settings')} title={zh ? '帳號與設定' : 'Account & settings'}>
        {identity}
        {variant === 'account' && <span className="min-w-0 flex-grow"><span className="block text-sm font-semibold truncate">{name}</span><span className="block text-xs text-text-secondary truncate">{userEmail || (zh ? '僅限此裝置' : 'This device only')}</span></span>}
        {variant === 'account' && <MoreHorizontal className="w-4 h-4" aria-hidden="true" />}
      </button>
    </Menu.Trigger>
    <Menu.Portal>
      <Menu.Content side={variant === 'account' ? 'right' : 'bottom'} align="end" sideOffset={8} collisionPadding={12} className="z-[100] w-64 max-w-[calc(100vw-24px)] rounded-xl border border-border bg-surface p-1.5 text-text-primary shadow-xl outline-none">
        <Menu.Label className="px-2 py-3"><span className="block text-sm font-semibold">{name}</span><span className="block text-xs text-text-secondary truncate">{userEmail || (zh ? '尚未登入雲端帳號' : 'No cloud account signed in')}</span></Menu.Label>
        <Menu.Separator className="h-px bg-border my-1" />
        {onSignIn && <><Menu.Item onSelect={onSignIn} className="px-3 py-2.5 text-sm font-medium text-primary rounded-md cursor-pointer outline-none data-[highlighted]:bg-secondary">{t('drive.signIn', language)}</Menu.Item><Menu.Separator className="h-px bg-border my-1" /></>}
        {entries.map(([section, label]) => <Menu.Item key={section} onSelect={() => onOpenSettings(section)} className="px-3 py-2.5 text-sm rounded-md cursor-pointer outline-none data-[highlighted]:bg-secondary">{label}</Menu.Item>)}
        <Menu.Separator className="h-px bg-border my-1" />
        <Menu.Item onSelect={onShowShortcuts} className="px-3 py-2.5 text-sm rounded-md cursor-pointer outline-none data-[highlighted]:bg-secondary">{zh ? '說明與快捷鍵' : 'Help & shortcuts'}</Menu.Item>
        {userEmail && <><Menu.Separator className="h-px bg-border my-1" /><Menu.Item onSelect={onSignOut} className="px-3 py-2.5 text-sm text-rose-600 rounded-md cursor-pointer outline-none data-[highlighted]:bg-secondary">{t('settings.signOut', language)}</Menu.Item></>}
      </Menu.Content>
    </Menu.Portal>
  </Menu.Root>;
};

// ---------- Mobile bottom navigation ----------

/** The phone's "+" button. The sidebar holds these actions on larger screens. */
export const AddMenu: React.FC<{ actions: { label: string; icon: React.ReactNode; run: () => void }[]; language: Language }> = ({ actions, language }) => (
  <Menu.Root>
    <Menu.Trigger asChild>
      <button className="btn btn-primary md:hidden" aria-label={t('addMenu', language)}><PlusIcon className="w-4 h-4" /></button>
    </Menu.Trigger>
    <Menu.Portal>
      <Menu.Content align="end" sideOffset={8} collisionPadding={12} className="z-50 min-w-[12rem] rounded-xl border border-border bg-surface p-1.5 shadow-xl">
        {actions.map(a => (
          <Menu.Item key={a.label} onSelect={a.run} className="flex items-center gap-3 px-3 py-3 text-sm rounded-md cursor-pointer outline-none data-[highlighted]:bg-secondary">{a.icon}{a.label}</Menu.Item>
        ))}
      </Menu.Content>
    </Menu.Portal>
  </Menu.Root>
);

export const BottomNav: React.FC<{
  /** Undefined while Settings is open (no main tab is active). */
  view?: 'today' | 'management' | 'calendar' | 'dashboard';
  onChange: (v: 'today' | 'management' | 'calendar' | 'dashboard') => void;
  todayCount: number;
  language: Language;
}> = ({ view, onChange, todayCount, language }) => {
  const items = (['today', 'management', 'calendar', 'dashboard'] as const).map(key => ({ key, label: t(`shell.titles.${key}`, language) }));
  return (
    <nav className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-surface/95 backdrop-blur border-t border-border flex pb-[env(safe-area-inset-bottom)]" aria-label="Mobile">
      {items.map(i => (
        <button
          key={i.key}
          onClick={() => onChange(i.key)}
          aria-current={view === i.key ? 'page' : undefined}
          className={`flex-1 flex flex-col items-center gap-0.5 py-2 text-xs font-medium relative ${view === i.key ? 'text-primary' : 'text-text-secondary'}`}
        >
          <NavIcon view={i.key} className="w-6 h-6" />
          {i.label}
          {i.key === 'today' && todayCount > 0 && (
            <span className="absolute top-1 left-1/2 ml-2 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 text-white text-[10px] font-bold flex items-center justify-center">{todayCount}</span>
          )}
        </button>
      ))}
    </nav>
  );
};
