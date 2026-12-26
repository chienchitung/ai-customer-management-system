import React, { useState } from 'react';
import { t } from '../localization';
import { cleanAiKey, saveAiKey, useAiKey } from '../lib/aiKey';
import { KeyOwner, fetchKeyFromDrive, removeKey, storeKeyOnDrive } from '../lib/aiKeyDrive';
import { GeminiError, testGeminiKey } from '../lib/gemini';
import { readAppDataToken } from '../lib/googleAuth';
import { useConfirm } from './ConfirmDialog';
import { useToast } from './Toast';

const KEYS_URL = 'https://aistudio.google.com/apikey';
const TERMS_URL = 'https://ai.google.dev/gemini-api/terms';

type Busy = 'test' | 'drive' | 'fetch' | 'remove' | null;

/** The user's own Gemini key: paste, test, keep on Drive, remove. `owner` is the signed-in Google account, if any. */
export const AiSettings: React.FC<{ owner: KeyOwner | null; language: 'en' | 'zh' }> = ({ owner, language }) => {
  const saved = useAiKey();
  const confirm = useConfirm();
  const toast = useToast();
  const [input, setInput] = useState('');
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState<Busy>(null);
  const [error, setError] = useState<string | null>(null);
  const text = (key: string) => t(`aiKey.${key}`, language);

  const run = async (what: Busy, action: () => Promise<void>, failed: string) => {
    if (busy) return;
    setBusy(what);
    setError(null);
    try { await action(); } catch (e) {
      if (e instanceof GeminiError) setError([t(`ai.errors.${e.code}`, language), e.detail].filter(Boolean).join(' '));
      else { console.error('AI key:', e); setError(text(failed)); }
    } finally { setBusy(null); }
  };

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    const key = cleanAiKey(input);
    if (!key) return setError(text('malformed'));
    void run('test', async () => {
      await testGeminiKey(key);
      saveAiKey({ key, onDrive: false });
      setInput('');
      setEditing(false);
      toast(text('works'));
      // Without the permission, the user is offered a button instead of an unannounced Google window.
      if (owner && readAppDataToken()) await storeKeyOnDrive(owner, key);
    }, 'driveFailed');
  };

  const remove = async () => {
    if (!saved || !(await confirm(text('confirmRemove'), { danger: true, confirmLabel: text('remove') }))) return;
    void run('remove', async () => { await removeKey(owner, saved); toast(text('removed')); }, 'removeFailed');
  };

  return (
    <div className="max-w-2xl">
      <p className="text-sm text-text-secondary leading-relaxed">{text(saved ? 'introOwn' : 'introShared')}</p>

      {saved && !editing ? (
        <div className="mt-5 rounded-lg border border-border p-4">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
            <div className="min-w-0 flex-grow">
              <p className="text-sm font-semibold">Google Gemini</p>
              <p className="mt-1 text-sm text-text-secondary"><span className="sr-only">{text('endsWith')}</span><span aria-hidden="true">•••• </span><span className="tabular-nums">{saved.key.slice(-4)}</span> · {text(saved.onDrive ? 'onDrive' : 'inBrowser')}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => { setEditing(true); setError(null); }} disabled={!!busy} className="btn btn-secondary">{text('change')}</button>
              <button type="button" onClick={remove} disabled={!!busy} className="btn btn-secondary text-rose-600 dark:text-rose-400">{text(busy === 'remove' ? 'removing' : 'remove')}</button>
            </div>
          </div>
          {!saved.onDrive && owner && (
            <div className="mt-4 pt-4 border-t border-border flex flex-col sm:flex-row sm:items-center gap-3">
              <p className="text-sm text-text-secondary flex-grow">{text('driveOffer')}</p>
              <button type="button" onClick={() => run('drive', async () => { await storeKeyOnDrive(owner, saved.key); toast(text('onDrive')); }, 'driveFailed')} disabled={!!busy} className="btn btn-primary self-start">{text(busy === 'drive' ? 'storing' : 'store')}</button>
            </div>
          )}
        </div>
      ) : (
        <form onSubmit={save} className="mt-5">
          <label htmlFor="ai-key" className="text-sm font-semibold">{text('label')}</label>
          <div className="mt-2 flex flex-col sm:flex-row gap-2">
            <input id="ai-key" type="password" autoComplete="off" spellCheck={false} data-1p-ignore data-lpignore="true" value={input} onChange={e => { setInput(e.target.value); setError(null); }}
              aria-describedby="ai-key-help" aria-invalid={!!error} className="input" />
            <div className="flex gap-2 flex-shrink-0">
              <button type="submit" disabled={!input.trim() || !!busy} className="btn btn-primary">{text(busy === 'test' ? 'testing' : 'save')}</button>
              {editing && <button type="button" onClick={() => { setEditing(false); setInput(''); setError(null); }} disabled={!!busy} className="btn btn-secondary">{t('modal.cancel', language)}</button>}
            </div>
          </div>
          <p id="ai-key-help" className="mt-2 text-sm text-text-secondary"><a href={KEYS_URL} target="_blank" rel="noopener noreferrer" className="text-text-primary underline underline-offset-4">{text('getKey')}</a></p>
          {owner && !saved && !readAppDataToken() && (
            <p className="mt-4 text-sm text-text-secondary">{text('fetchHint')} <button type="button" disabled={!!busy} className="text-text-primary underline underline-offset-4"
              onClick={() => run('fetch', async () => { if (!(await fetchKeyFromDrive(owner))) setError(text('noneOnDrive')); }, 'driveFailed')}>{text(busy === 'fetch' ? 'fetching' : 'fetch')}</button></p>
          )}
        </form>
      )}
      {error && <p role="alert" className="mt-3 text-sm text-rose-600 dark:text-rose-400">{error}</p>}

      <h3 className="mt-8 pt-5 border-t border-border text-sm font-semibold">{text('notesTitle')}</h3>
      <ul className="mt-2 list-disc pl-5 space-y-1.5 text-sm text-text-secondary leading-relaxed">
        <li>{text('noteDirect')}</li>
        <li>{text('notePlan')} <a href={TERMS_URL} target="_blank" rel="noopener noreferrer" className="text-text-primary underline underline-offset-4">{text('terms')}</a></li>
        <li>{text('noteDocuments')}</li>
        <li>{text('noteSignOut')}</li>
      </ul>
    </div>
  );
};
