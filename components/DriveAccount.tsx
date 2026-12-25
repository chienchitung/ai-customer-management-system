import React, { useState } from 'react';
import { t, tf } from '../localization';
import type { DriveSync } from '../hooks/useDriveSync';
import { useConfirm } from './ConfirmDialog';
import { useToast } from './Toast';
import { Avatar } from './ui';
import { GoogleLogo } from './AuthScreen';
import { todayISO } from '../lib/dates';
import { downloadFile, exportJSON } from '../lib/storage';

type Language = 'en' | 'zh';

/** Sign-in and sign-out with their questions and messages, shared by the menu, banner and settings. */
export const useDriveActions = (drive: DriveSync, language: Language) => {
  const confirm = useConfirm();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const run = async (action: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    try { await action(); } finally { setBusy(false); }
  };
  return {
    busy,
    connect: () => run(async () => {
      const problem = await drive.connect(async (own, email) => {
        const n = own.length;
        if (await confirm(tf('drive.confirmUpload', language, { n, email }), { confirmLabel: t('drive.upload', language), cancelLabel: t('drive.dontUpload', language) })) return 'upload';
        // Someone else's customers on a shared computer: offer a way in that does not take them along.
        if (!(await confirm(tf('drive.confirmRemoveLocal', language, { n }), { danger: true, confirmLabel: t('drive.removeLocal', language) }))) return 'cancel';
        downloadFile(`customers-${todayISO()}.json`, exportJSON(own), 'application/json');
        return 'discard';
      });
      if (problem && problem !== 'cancelled') toast(t(`drive.problems.${problem}`, language), { tone: 'error' });
    }),
    signOut: () => run(async () => {
      if (!(await confirm(t('drive.confirmSignOut', language), { confirmLabel: t('settings.signOut', language) }))) return;
      const done = await drive.signOut(() => confirm(t('drive.confirmDiscard', language), { danger: true, confirmLabel: t('drive.discard', language) }));
      if (done) toast(t('drive.signedOut', language));
    }),
  };
};
export type DriveActions = ReturnType<typeof useDriveActions>;

/** Shown while saving to Drive needs the user: an expired sign-in, or a problem that will not pass by itself. */
export const DriveBanner: React.FC<{ drive: DriveSync; actions: DriveActions; language: Language }> = ({ drive, actions, language }) => {
  const { account, status } = drive;
  if (!account || status === 'saved' || status === 'syncing') return null;
  // Once the first sync has worked, a dropped connection sorts itself out and only shows in the status.
  if (account.fileId && (status === 'network' || status === 'other')) return null;
  const expired = drive.status === 'expired';
  return (
    <div className="border-b border-border bg-amber-50 dark:bg-amber-500/10 px-4 md:px-8 py-2 flex flex-wrap items-center gap-2 text-sm" role="status">
      <span className="flex-grow min-w-0">{t(expired ? 'drive.expired' : `drive.problems.${drive.status}`, language)}</span>
      <button onClick={expired ? actions.connect : () => void drive.sync()} disabled={actions.busy} className="btn btn-primary btn-sm">{t(expired ? 'drive.reconnect' : 'sync.retry', language)}</button>
    </div>
  );
};

export const DriveSettings: React.FC<{ drive: DriveSync; actions: DriveActions; language: Language }> = ({ drive, actions, language }) => {
  const { account, status } = drive;
  if (!account) return <p className="rounded-lg bg-secondary p-4 text-sm text-text-secondary">{t('drive.unavailable', language)}</p>;
  return (
    <div className="rounded-lg border border-border p-4 space-y-4">
      <div className="flex items-center gap-3">
        <Avatar name={account.email} />
        <div className="min-w-0"><p className="font-medium truncate">{account.email}</p>
          <p className="text-sm text-text-secondary">{t(status === 'expired' ? 'drive.expired' : status === 'saved' || status === 'syncing' ? `drive.${status}` : `drive.problems.${status}`, language)}
            {status === 'saved' && account.syncedAt && ` · ${new Date(account.syncedAt).toLocaleString(language === 'zh' ? 'zh-TW' : 'en-US', { dateStyle: 'short', timeStyle: 'short' })}`}</p></div>
      </div>
      <div className="flex flex-wrap gap-2">
        {status === 'expired'
          ? <button onClick={actions.connect} disabled={actions.busy} className="btn btn-primary">{t('drive.reconnect', language)}</button>
          : <button onClick={() => void drive.sync()} disabled={status === 'syncing'} className="btn btn-secondary">{t('drive.syncNow', language)}</button>}
        {account.link && <a href={account.link} target="_blank" rel="noopener noreferrer" className="btn btn-secondary">{t('drive.open', language)}</a>}
        <button onClick={actions.signOut} disabled={actions.busy} className="btn btn-ghost">{t('settings.signOut', language)}</button>
      </div>
      <p className="text-xs text-text-secondary">{t('drive.details', language)}</p>
    </div>
  );
};

/** The only page shown before signing in. */
export const DriveSignIn: React.FC<{ actions: DriveActions; language: Language; onToggleLanguage: () => void }> = ({ actions, language, onToggleLanguage }) => (
  <main className="min-h-screen bg-sidebar flex items-center justify-center p-4 text-text-primary">
    <div className="w-full max-w-sm card shadow-sm p-7 space-y-6">
      <div className="flex justify-between items-start gap-2">
        <img src="/pulse-logo.svg" alt="" className="w-11 h-11" />
        <button onClick={onToggleLanguage} className="btn btn-sm btn-secondary">{language === 'en' ? '中文' : 'EN'}</button>
      </div>
      <div>
        <h1 className="text-xl font-semibold tracking-tight">Pulse CRM</h1>
        <p className="text-sm text-text-secondary mt-2">{t('drive.intro', language)}</p>
      </div>
      <button onClick={actions.connect} disabled={actions.busy} className="btn btn-secondary w-full h-11"><GoogleLogo />{t('drive.signIn', language)}</button>
    </div>
  </main>
);
