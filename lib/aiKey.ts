import { useSyncExternalStore } from 'react';

// The user's own Gemini API key. It is used straight from this browser and kept in the hidden app
// folder of the user's Drive, so it follows them to other devices. It never goes to our server.

const KEY = 'aicms.ai.key.v1';

/** `onDrive` is false when the user did not allow the app folder: the key then stays in this browser. */
export interface AiKey { key: string; onDrive: boolean }

const listeners = new Set<() => void>();
const notify = () => listeners.forEach(fn => fn());

const parse = (raw: string | null): AiKey | null => {
  try {
    const v = JSON.parse(raw ?? 'null');
    return typeof v?.key === 'string' && v.key ? { key: v.key, onDrive: !!v.onDrive } : null;
  } catch { return null; }
};
const readRaw = () => { try { return localStorage.getItem(KEY); } catch { return null; } };

export const readAiKey = (): AiKey | null => parse(readRaw());
export const saveAiKey = (value: AiKey | null) => {
  try { if (value) localStorage.setItem(KEY, JSON.stringify(value)); else localStorage.removeItem(KEY); } catch { /* storage unavailable */ }
  notify();
};

const subscribe = (fn: () => void) => {
  const onStorage = (e: StorageEvent) => { if (e.key === KEY) fn(); };
  listeners.add(fn);
  window.addEventListener('storage', onStorage);
  return () => { listeners.delete(fn); window.removeEventListener('storage', onStorage); };
};
export const useAiKey = (): AiKey | null => parse(useSyncExternalStore(subscribe, readRaw));

/** What was pasted without the spaces, line breaks or quotes around it; null if it cannot be a key. */
export const cleanAiKey = (text: string): string | null => {
  const key = text.trim().replace(/^(['"])(.*)\1$/, '$2').trim();
  return /^[\w.-]{20,200}$/.test(key) ? key : null;
};
