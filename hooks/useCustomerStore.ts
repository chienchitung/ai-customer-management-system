import { useCallback, useEffect, useRef, useState } from 'react';
import { Customer } from '../types';
import { isCloud } from '../lib/supabase';
import { loadCustomers, onStoredCustomers, readCustomers, readStoredCustomers, saveCustomers } from '../lib/storage';
import { deleteCustomers, fetchCustomers, upsertCustomers } from '../lib/remoteStore';
import { Snapshot, diffCustomers, mergeRemote, snapshotOf } from '../lib/sync';

export type SyncStatus = 'local' | 'loading' | 'saving' | 'saved' | 'error';

const cacheKey = (userId: string) => `aicms.cache.${userId}`;
const SAVE_DEBOUNCE_MS = 600;

/**
 * Owns the customer list.
 * - Local mode: persisted to localStorage, and kept in step with other tabs.
 * - Cloud mode: loaded from Supabase for the signed-in user; edits are diffed
 *   and written back (debounced), with a per-user cache for instant startup.
 */
export const useCustomerStore = (userId: string | null, localFallback: () => Customer[]) => {
  const [customers, setCustomers] = useState<Customer[]>(() => (isCloud ? [] : loadCustomers(localFallback())));
  const [status, setStatus] = useState<SyncStatus>(isCloud ? 'loading' : 'local');
  const [loaded, setLoaded] = useState(!isCloud);
  const synced = useRef<Snapshot>(new Map());
  const latest = useRef(customers);
  latest.current = customers;
  const flushing = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [localSaveFailed, setLocalSaveFailed] = useState(false);

  // Local mode: the list and text this tab last read or wrote. When the stored text differs, another
  // tab has saved in the meantime, and this tab's edits are applied on top of it instead of over it.
  const shared = useRef<{ list: Customer[]; raw: string | null } | null>(null);
  shared.current ??= { list: customers, raw: isCloud ? null : readStoredCustomers() };

  const withOtherTabs = useCallback((current: Customer[], raw: string | null) => {
    if (!raw || raw === shared.current!.raw) return current;
    const stored = readCustomers(raw);
    return stored ? mergeRemote(snapshotOf(shared.current!.list), current, stored.customers) : current;
  }, []);

  useEffect(() => isCloud ? undefined : onStoredCustomers(raw => {
    const merged = withOtherTabs(latest.current, raw);
    shared.current = { list: readCustomers(raw)?.customers ?? shared.current!.list, raw };
    latest.current = merged;
    setCustomers(merged);
  }), [withOtherTabs]);

  // What was on screen when loading began; edits are measured against it (see mergeRemote).
  const loadBase = useRef<Snapshot>(new Map());
  const loadId = useRef(0);

  const load = useCallback(async () => {
    const id = ++loadId.current;
    setStatus('loading');
    try {
      const remote = await fetchCustomers();
      if (id !== loadId.current) return;
      synced.current = snapshotOf(remote);
      setCustomers(mergeRemote(loadBase.current, latest.current, remote));
      setLoaded(true);
      setStatus('saved');
    } catch (err) {
      console.error('Failed to load customers:', err);
      if (id === loadId.current) setStatus('error');
    }
  }, []);

  const cancelLoad = useCallback(() => { loadId.current++; }, []);

  // Initial load for the signed-in user, showing the cached list meanwhile.
  useEffect(() => {
    if (!isCloud || !userId) return;
    let cached: Customer[] = [];
    try {
      const raw = JSON.parse(localStorage.getItem(cacheKey(userId)) ?? '[]');
      if (Array.isArray(raw)) cached = raw;
    } catch { /* ignore */ }
    loadBase.current = snapshotOf(cached);
    latest.current = cached;
    setCustomers(cached);
    setLoaded(false);
    void load();
    return cancelLoad;
  }, [userId, load, cancelLoad]);

  const flush = useCallback(async () => {
    if (!isCloud || !userId || flushing.current) return;
    const current = latest.current;
    const { upserts, deletes } = diffCustomers(synced.current, current);
    if (!upserts.length && !deletes.length) {
      setStatus('saved');
      return;
    }
    flushing.current = true;
    setStatus('saving');
    try {
      await upsertCustomers(upserts);
      await deleteCustomers(deletes);
      synced.current = snapshotOf(current);
      flushing.current = false;
      // More edits may have arrived while saving.
      if (latest.current !== current) await flush();
      else setStatus('saved');
    } catch (err) {
      flushing.current = false;
      console.error('Failed to save customers:', err);
      setStatus('error');
    }
  }, [userId]);

  // Persist on every change.
  useEffect(() => {
    if (!isCloud) {
      const raw = readStoredCustomers();
      const merged = withOtherTabs(customers, raw);
      const json = JSON.stringify(merged);
      if (json !== raw && !saveCustomers(json)) { setLocalSaveFailed(true); return; }
      shared.current = { list: merged, raw: json };
      if (merged !== customers) setCustomers(merged);
      return;
    }
    if (!userId || !loaded) return;
    try { localStorage.setItem(cacheKey(userId), JSON.stringify(customers)); } catch { /* ignore */ }
    clearTimeout(timer.current);
    timer.current = setTimeout(flush, SAVE_DEBOUNCE_MS);
  }, [customers, userId, loaded, flush, withOtherTabs]);

  // Warn before closing the tab with unsaved changes.
  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (status === 'saving' || status === 'error') e.preventDefault();
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [status]);

  // Until the server list has loaded, retry means loading again, never saving the cache over it.
  return { customers, setCustomers, status, loaded, retry: loaded ? flush : load, localSaveFailed };
};
