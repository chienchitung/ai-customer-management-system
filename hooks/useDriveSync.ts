import { useCallback, useEffect, useRef, useState } from 'react';
import { Customer } from '../types';
import { isDemoCustomer } from '../data/demo';
import { DriveError, DriveProblem, driveClient } from '../lib/drive';
import { DriveBase, syncWithDrive } from '../lib/driveSync';
import { mergeRemote, snapshotOf } from '../lib/sync';
import { GOOGLE_CLIENT_ID, SignInError, SignInProblem, clearToken, isTokenKey, loadGoogleScript, readToken, requestToken, saveToken } from '../lib/googleAuth';
import { todayISO } from '../lib/dates';
import { readCustomers, readStoredCustomers } from '../lib/storage';
import { isCloud } from '../lib/supabase';
import { readAiKey, saveAiKey } from '../lib/aiKey';
import { followKeyOnDrive } from '../lib/aiKeyDrive';

const ACCOUNT_KEY = 'aicms.drive.account.v1';
const BASE_KEY = 'aicms.drive.base.v1';
const STATUS_KEY = 'aicms.drive.status.v1';
const SAVE_DELAY_MS = 1500;
const CHECK_EVERY_MS = 60_000;

export type DriveStatus = 'syncing' | 'saved' | 'expired' | Exclude<DriveProblem, 'auth'>;
export type DriveAccount = { id: string; email: string; name?: string; photo?: string; fileId?: string; link?: string; backupDay?: string; syncedAt?: string };
export type ConnectProblem = SignInProblem | 'wrongAccount' | DriveProblem;

const read = <T,>(key: string): T | null => { try { return JSON.parse(localStorage.getItem(key) ?? 'null'); } catch { return null; } };
const write = (key: string, value: unknown) => { try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch { return false; } };
const remove = (...keys: string[]) => { try { keys.forEach(k => localStorage.removeItem(k)); } catch { /* storage unavailable */ } };

const problemOf = (err: unknown): ConnectProblem => (err instanceof SignInError || err instanceof DriveError ? err.problem : 'other');

/** With a Google client ID (and no Supabase), signing in is required and customers are kept on the user's Drive. */
export const driveAvailable = !isCloud && !!GOOGLE_CLIENT_ID;

/**
 * Keeps the customer list in a JSON file on the user's own Google Drive. The browser copy stays the
 * working copy, so nothing is lost offline or when the hour-long sign-in runs out.
 * Only one tab syncs at a time; the others pass their edits on through browser storage.
 */
export const useDriveSync = (customers: Customer[], setCustomers: React.Dispatch<React.SetStateAction<Customer[]>>) => {
  const [account, setAccount] = useState<DriveAccount | null>(() => {
    if (!driveAvailable) return null;
    // If the browser copy went missing or is damaged, its gaps are not deletions: forget the common past.
    const list = readCustomers(readStoredCustomers() ?? '');
    if (!list || list.rejected) remove(BASE_KEY);
    return read<DriveAccount>(ACCOUNT_KEY);
  });
  const [status, setStatusState] = useState<DriveStatus>(() => (readToken() ? 'saved' : 'expired'));
  const latest = useRef(customers);
  latest.current = customers;
  const isLeader = useRef(false);
  const base = useRef<DriveBase | null>(null);
  const [unsavedBase, setUnsavedBase] = useState<DriveBase | null>(null);

  const setStatus = useCallback((next: DriveStatus) => { setStatusState(next); write(STATUS_KEY, next); }, []);
  const saveAccount = useCallback((next: DriveAccount) => { write(ACCOUNT_KEY, next); setAccount(next); }, []);
  const currentBase = useCallback(() => base.current ?? read<DriveBase>(BASE_KEY), []);
  const isSynced = useCallback(() => JSON.stringify(currentBase()?.customers) === JSON.stringify(latest.current), [currentBase]);

  const syncRef = useRef<() => Promise<void>>(async () => {});
  const syncOnce = useCallback(async () => {
    const acc = read<DriveAccount>(ACCOUNT_KEY);
    if (!acc) return;
    const token = readToken();
    if (!token) return setStatus('expired');
    const known = currentBase();
    // Demo customers left over from before signing in are not the user's data.
    const local = known ? latest.current : latest.current.filter(c => !isDemoCustomer(c));
    // A tab that has just taken over may not have caught up with the stored list yet. Compared with the
    // newer common past, what it is missing would look deleted.
    if (known && !base.current && readStoredCustomers() !== JSON.stringify(latest.current)) {
      setTimeout(() => { if (isLeader.current) void syncRef.current(); }, 500);
      return;
    }
    if (!isSynced()) setStatus('syncing');
    try {
      const drive = driveClient(token);
      // Accounts signed in before the name and photo were kept. The sync does not depend on it.
      const user = acc.photo === undefined ? await drive.user().catch(() => null) : null;
      const profile = user?.id === acc.id ? { name: user.name, photo: user.photo } : {};
      const result = await syncWithDrive(drive, { fileId: acc.fileId, base: known, local, today: todayISO(), backupDay: acc.backupDay });
      if (read<DriveAccount>(ACCOUNT_KEY)?.id !== acc.id) return; // signed out meanwhile
      base.current = result.base;
      setUnsavedBase(result.base);
      if (JSON.stringify(result.base.customers) !== JSON.stringify(latest.current)) {
        // Edits made during the sync stay on top.
        const started = known ? local : latest.current;
        setCustomers(now => mergeRemote(snapshotOf(started), now, result.base.customers));
      }
      saveAccount({ ...acc, ...profile, fileId: result.file.id, link: result.file.webViewLink, backupDay: result.backupDay, syncedAt: new Date().toISOString() });
      setStatus('saved');
    } catch (err) {
      const problem = problemOf(err);
      if (problem === 'auth') clearToken();
      else console.error('Drive sync failed:', err);
      setStatus(problem === 'auth' ? 'expired' : (problem as DriveStatus));
    }
  }, [saveAccount, setCustomers, setStatus, currentBase, isSynced]);

  const running = useRef<Promise<void> | null>(null);
  const again = useRef(false);
  const sync = useCallback(() => {
    if (running.current) { again.current = true; return running.current; }
    running.current = (async () => {
      do { again.current = false; await syncOnce(); } while (again.current);
    })().finally(() => { running.current = null; });
    return running.current;
  }, [syncOnce]);
  syncRef.current = sync;

  // The common past is stored only once the matching list is (its effect ran just before this one).
  // The other way round, a tab closed in between would make Drive's newer customers look deleted here.
  useEffect(() => {
    if (!unsavedBase || readStoredCustomers() !== JSON.stringify(customers)) return;
    if (read<DriveAccount>(ACCOUNT_KEY)) write(BASE_KEY, unsavedBase);
    setUnsavedBase(null);
  }, [unsavedBase, customers]);

  // One tab at a time.
  const accountId = account?.id;
  useEffect(() => {
    if (!accountId) return;
    let release = () => {};
    const lead = () => {
      isLeader.current = true;
      const start = setTimeout(() => void sync(), 300); // lets edits from the previous leader arrive
      return new Promise<void>(resolve => { release = () => { clearTimeout(start); isLeader.current = false; base.current = null; resolve(); }; });
    };
    const waiting = new AbortController();
    if (navigator.locks) navigator.locks.request('pulse-drive-sync', { signal: waiting.signal }, lead).catch(() => { /* left before it was this tab's turn */ });
    else void lead();
    return () => { waiting.abort(); release(); };
  }, [accountId, sync]);

  useEffect(() => {
    if (!accountId || !isLeader.current || isSynced()) return;
    const timer = setTimeout(() => void sync(), SAVE_DELAY_MS);
    return () => clearTimeout(timer);
  }, [customers, accountId, sync, isSynced]);

  // Picks up changes from other devices.
  useEffect(() => {
    if (!accountId) return;
    const check = () => { if (isLeader.current && document.visibilityState === 'visible') void sync(); };
    const timer = setInterval(check, CHECK_EVERY_MS);
    document.addEventListener('visibilitychange', check);
    window.addEventListener('online', check);
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', check); window.removeEventListener('online', check); };
  }, [accountId, sync]);

  // Signing in or out, and the sync status, reach the other tabs through browser storage.
  useEffect(() => {
    if (!driveAvailable) return;
    void loadGoogleScript().catch(() => { /* reported when the user signs in */ });
    const onStorage = (e: StorageEvent) => {
      if (e.key === ACCOUNT_KEY) setAccount(read<DriveAccount>(ACCOUNT_KEY));
      if (e.key === STATUS_KEY && !isLeader.current) setStatusState(read<DriveStatus>(STATUS_KEY) ?? 'saved');
      if (isTokenKey(e.key) && e.newValue && isLeader.current) void sync();
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [sync]);

  // The user's own AI key, once signed in and after every renewal.
  const connected = status !== 'expired';
  useEffect(() => {
    if (!accountId || !connected) return;
    followKeyOnDrive(() => read<DriveAccount>(ACCOUNT_KEY)?.id === accountId).catch(err => console.error('Reading the AI key from Drive failed:', err));
  }, [accountId, connected]);

  /** Signs in, or renews an expired sign-in. Call from a click. Returns what went wrong, or null. */
  const connect = useCallback(async (askAboutLocal: (own: Customer[], email: string) => Promise<'upload' | 'discard' | 'cancel'>): Promise<ConnectProblem | null> => {
    const known = read<DriveAccount>(ACCOUNT_KEY);
    try {
      const token = await requestToken(known?.email, !!known && !!readAiKey()?.onDrive);
      const user = await driveClient(token.token).user();
      if (known) {
        // Another account's Drive must not receive this one's customers.
        if (known.id !== user.id) return 'wrongAccount';
        saveToken(token);
        saveAccount({ ...(read<DriveAccount>(ACCOUNT_KEY) ?? known), ...user });
        setStatusState('syncing');
        if (isLeader.current) await sync(); // otherwise the syncing tab notices the new token
        return null;
      }
      const own = latest.current.filter(c => !isDemoCustomer(c));
      const choice = own.length ? await askAboutLocal(own, user.email) : 'discard';
      if (choice === 'cancel') return 'cancelled';
      setCustomers(choice === 'upload' ? own : []);
      remove(BASE_KEY);
      base.current = null;
      saveToken(token);
      setStatus('syncing');
      saveAccount(user);
      return null;
    } catch (err) { return problemOf(err); }
  }, [saveAccount, setCustomers, setStatus, sync]);

  /**
   * Saves what is left to Drive, then removes the customers from this browser. When that save fails,
   * asks before giving up the unsaved changes. Returns whether the user is signed out.
   */
  const signOut = useCallback(async (mayDiscard: () => Promise<boolean>): Promise<boolean> => {
    const acc = read<DriveAccount>(ACCOUNT_KEY);
    if (!acc) return true;
    await running.current;
    if (!isSynced()) {
      try {
        let token = readToken();
        if (!token) {
          const fresh = await requestToken(acc.email);
          if ((await driveClient(fresh.token).user()).id !== acc.id) throw new DriveError('other', 'wrong account');
          token = fresh.token;
        }
        await syncWithDrive(driveClient(token), { fileId: acc.fileId, base: currentBase(), local: latest.current, today: todayISO(), backupDay: acc.backupDay });
      } catch (err) {
        console.error('Drive sync before signing out failed:', err);
        if (!(await mayDiscard())) return false;
      }
    }
    // The account goes first: from then on no tab takes the emptied list for deletions.
    remove(ACCOUNT_KEY, BASE_KEY, STATUS_KEY);
    saveAiKey(null);
    clearToken();
    base.current = null;
    setUnsavedBase(null);
    setAccount(null);
    setCustomers([]);
    return true;
  }, [setCustomers, currentBase, isSynced]);

  /** False on a new device until the first answer from Drive, when an empty list does not mean there are no customers. */
  const ready = !account || !!account.fileId || status !== 'syncing';

  return { account, status, ready, sync, connect, signOut };
};

export type DriveSync = ReturnType<typeof useDriveSync>;
