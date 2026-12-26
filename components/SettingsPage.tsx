import { t } from '../localization';
import { DriveActions, DriveSettings, privacyUrl } from './DriveAccount';
import type { DriveSync } from '../hooks/useDriveSync';
import type { Prefs } from '../lib/storage';
import { ArrowLeft, Bell, Database, Mail, Sparkle, SlidersHorizontal, UserRound } from 'lucide-react';
import { AiSettings } from './AiSettings';
import { CurrencyControls } from './Currency';
import React from 'react';
import { MenuItem, SettingsSection } from './AppChrome';
import { useGmail } from '../hooks/useGmail';
import { AccountPhoto } from './ui';
import { notificationsSupported } from '../hooks/useDueReminders';

/** One setting: what it is on the left, its control on the right (below it on a phone). */
const Row: React.FC<{ title: string; note?: React.ReactNode; inline?: boolean; children: React.ReactNode }> = ({ title, note, inline, children }) => (
  <div className={`py-5 border-t border-border first:border-t-0 first:pt-0 flex gap-x-8 gap-y-3 ${inline ? 'items-start justify-between' : 'flex-col lg:flex-row lg:items-start lg:justify-between'}`}>
    <div className="min-w-0 max-w-md">
      <h3 className="text-sm font-semibold">{title}</h3>
      {note && <div className="text-sm text-text-secondary mt-1 leading-relaxed">{note}</div>}
    </div>
    <div className="flex-shrink-0 max-w-full">{children}</div>
  </div>
);

function Choice<K extends string>({ label, value, options, onChange }: { label: string; value: K; options: [K, string][]; onChange: (value: K) => void }) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex p-[3px] gap-0.5 rounded-md bg-secondary">
      {options.map(([key, text]) => (
        <label key={key} className={`btn btn-toggle h-8 px-3 cursor-pointer has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-primary ${key === value ? 'bg-surface text-text-primary shadow-sm' : 'text-text-secondary hover:text-text-primary'}`}>
          <input type="radio" className="sr-only" name={label} checked={key === value} onChange={() => onChange(key)} />{text}
        </label>
      ))}
    </div>
  );
}

/** Opt-in daily desktop notification for due and overdue follow-ups. */
function ReminderSetting({ enabled, onChange, zh }: { enabled: boolean; onChange: (on: boolean) => void; zh: boolean }) {
  const supported = notificationsSupported();
  const permission = supported ? Notification.permission : 'denied';
  const toggle = async () => {
    if (enabled) return onChange(false);
    if (!supported) return;
    const result = permission === 'granted' ? 'granted' : await Notification.requestPermission();
    onChange(result === 'granted');
  };
  const label = zh ? '到期提醒' : 'Due reminders';
  const items = zh
    ? ['每天一次：今天到期與逾期的跟進，以及 7 天內到期的產品', '每場會議開始前 15 分鐘']
    : ['Once a day: follow-ups due or overdue, and products expiring within 7 days', '15 minutes before each meeting'];
  return (
    <Row inline title={label} note={<>
      <ul className="list-disc pl-5 space-y-1">{items.map(i => <li key={i}>{i}</li>)}</ul>
      <p className="mt-2">{zh ? 'PulseCRM AI 的網頁需要開著才能提醒。' : 'PulseCRM AI must be open in a tab.'}</p>
      {!supported && <p className="mt-2 text-text-primary">{zh ? '此瀏覽器不支援桌面通知。' : 'This browser does not support desktop notifications.'}</p>}
      {supported && permission === 'denied' && <p className="mt-2 text-rose-600 dark:text-rose-400">{zh ? '通知已被瀏覽器封鎖，請在瀏覽器的網站設定中允許通知。' : 'Notifications are blocked. Allow them in your browser\'s site settings.'}</p>}
    </>}>
      <button type="button" role="switch" aria-checked={enabled} disabled={!supported || (permission === 'denied' && !enabled)} onClick={toggle}
        className={`relative w-11 h-6 rounded-full transition-colors disabled:opacity-50 ${enabled ? 'bg-primary' : 'bg-text-secondary/50'}`} aria-label={label}>
        <span className={`absolute top-0.5 w-5 h-5 rounded-full shadow transition-all ${enabled ? 'left-[22px] bg-on-primary' : 'left-0.5 bg-white'}`} />
      </button>
    </Row>
  );
}

interface Props {
  section: SettingsSection;
  onSection: (section: SettingsSection) => void;
  language: 'en' | 'zh';
  theme: Prefs['theme'];
  userEmail: string | null;
  drive: DriveSync;
  driveActions: DriveActions;
  onLanguage: (language: 'en' | 'zh') => void;
  onTheme: (theme: Prefs['theme']) => void;
  dataItems: MenuItem[];
  onBack: () => void;
  dueReminders: boolean;
  onDueReminders: (on: boolean) => void;
}
export default function SettingsPage({ section, onSection, language, theme, userEmail, drive, driveActions, onLanguage, onTheme, dataItems, onBack, dueReminders, onDueReminders }: Props) {
  const zh = language === 'zh';
  const gmail = useGmail();
  const sections: [SettingsSection, string, typeof Bell][] = [
    ['account', zh ? '帳號' : 'Account', UserRound],
    ['preferences', zh ? '偏好' : 'Preferences', SlidersHorizontal],
    ['ai', 'AI', Sparkle],
    ['notifications', zh ? '通知' : 'Notifications', Bell],
    ...(gmail.status.available ? [['integrations', 'Gmail', Mail] as [SettingsSection, string, typeof Bell]] : []),
    ['data', zh ? '資料' : 'Data', Database],
  ];
  const title = sections.find(([key]) => key === section)?.[1];
  const storage = userEmail ? (zh ? '客戶資料使用雲端儲存。' : 'Customer data uses cloud storage.')
    : drive.account ? t('drive.details', language)
    : (zh ? '客戶資料儲存在此瀏覽器，建議定期匯出備份。' : 'Data is stored in this browser. Export backups regularly.');
  const actions = (...picked: MenuItem[]) => <div className="flex flex-wrap gap-2">{picked.map(item => <button key={item.label} onClick={item.onClick} className="btn btn-secondary">{item.label}</button>)}</div>;
  const [exportJson, exportCsv, importCsv, importJson] = dataItems;
  return <div className="h-full overflow-y-auto pb-10 max-w-5xl">
    <button onClick={onBack} className="btn btn-ghost -ml-3.5 mb-4"><ArrowLeft className="w-4 h-4" />{zh ? '返回工作區' : 'Back to workspace'}</button>
    <div className="flex flex-col md:flex-row gap-6 md:gap-12">
      <nav aria-label={zh ? '設定分類' : 'Settings sections'} className="flex md:flex-col overflow-x-auto gap-1 -mx-1 px-1 md:w-44 flex-shrink-0">
        {sections.map(([key, label, Icon]) => <button key={key} onClick={() => onSection(key)} aria-current={key === section ? 'page' : undefined} className={'btn justify-start md:gap-3 ' + (key === section ? 'bg-secondary text-text-primary font-semibold' : 'btn-ghost')}><Icon className="hidden md:block w-4 h-4" aria-hidden="true" />{label}</button>)}
      </nav>
      <section className="flex-grow min-w-0" aria-label={title}>
        <h2 className="text-xl font-semibold border-b border-text-primary pb-3 mb-5">{title}</h2>
        <div>
          {section === 'account' && (userEmail
            ? <div className="flex items-center gap-4"><AccountPhoto size="lg" name={userEmail} /><div className="min-w-0"><p className="font-semibold truncate">{userEmail.split('@')[0]}</p><p className="text-sm text-text-secondary truncate">{userEmail}</p></div></div>
            : <DriveSettings drive={drive} actions={driveActions} language={language} />)}
          {section === 'preferences' && <>
            <Row title={zh ? '介面語言' : 'Language'}><Choice label={zh ? '介面語言' : 'Language'} value={language} options={[['zh', '繁體中文'], ['en', 'English']]} onChange={onLanguage} /></Row>
            <Row title={zh ? '外觀' : 'Theme'}><Choice label={zh ? '外觀' : 'Theme'} value={theme} options={[['light', zh ? '淺色' : 'Light'], ['dark', zh ? '深色' : 'Dark'], ['system', zh ? '跟隨系統' : 'System']]} onChange={onTheme} /></Row>
            <Row title={zh ? '顯示幣別' : 'Display currencies'} note={zh ? '總額以第一種幣別計算，第二種顯示在下方。' : 'Totals use the first currency; the second is shown below them.'}><div className="lg:w-96"><CurrencyControls language={language} /></div></Row>
          </>}
          {section === 'ai' && <AiSettings owner={drive.account} language={language} />}
          {section === 'notifications' && <ReminderSetting enabled={dueReminders} onChange={onDueReminders} zh={zh} />}
          {section === 'integrations' && <Row title="Gmail" note={gmail.status.connected ? gmail.status.email : zh ? '連結信箱，在客戶頁查看往來郵件。' : 'Connect your inbox to view customer emails.'}><button className="btn btn-secondary" onClick={gmail.status.connected ? gmail.disconnect : gmail.connect}>{gmail.status.connected ? (zh ? '解除連結' : 'Disconnect') : (zh ? '連結 Gmail' : 'Connect Gmail')}</button></Row>}
          {section === 'data' && <>
            <Row title={zh ? '匯出' : 'Export'} note={zh ? 'JSON 是完整備份，可以再匯入；CSV 可用 Excel 開啟。' : 'JSON is a full backup you can import again; CSV opens in Excel.'}>{actions(exportJson, exportCsv)}</Row>
            <Row title={zh ? '匯入' : 'Import'} note={zh ? 'CSV 會新增客戶；JSON 備份會取代目前的客戶。' : 'CSV adds customers; a JSON backup replaces the current ones.'}>{actions(importCsv, importJson)}</Row>
            <Row title={zh ? '儲存與隱私' : 'Storage and privacy'} note={storage}><a href={privacyUrl(language)} target="_blank" rel="noopener noreferrer" className="btn btn-secondary">{t('home.privacy', language)}</a></Row>
            <Row title={zh ? '重設' : 'Reset'} note={zh ? `用示範客戶取代目前所有的客戶${drive.account ? '，Google Drive 上的資料也會一起更換' : ''}。請先匯出備份，執行前會再次確認。` : `Replaces all current customers with examples${drive.account ? ', on Google Drive too' : ''}. Export a backup first. You will be asked to confirm.`}>{dataItems.filter(item => item.danger).map(item => <button key={item.label} onClick={item.onClick} className="btn btn-secondary text-rose-600 dark:text-rose-400">{item.label}</button>)}</Row>
          </>}
        </div>
      </section>
    </div>
  </div>;
}
