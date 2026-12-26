import { AiKey, cleanAiKey, readAiKey, saveAiKey } from './aiKey';
import { DriveError, driveClient } from './drive';
import { readAppDataToken, requestToken, saveToken } from './googleAuth';

// Keeps the AI key in the hidden app folder of the user's Drive.

export interface KeyOwner { id: string; email: string }

/** A token that opens the app folder. Asks Google if needed, so call it straight from a click. */
const access = async (owner: KeyOwner): Promise<string> => {
  const known = readAppDataToken();
  if (known) return known;
  const fresh = await requestToken(owner.email, true);
  if (!fresh.appData) throw new DriveError('other', 'App folder not allowed');
  if ((await driveClient(fresh.token).user()).id !== owner.id) throw new DriveError('other', 'Another Google account');
  saveToken(fresh);
  return fresh.token;
};

const readRemote = async (token: string): Promise<string | null> => {
  const text = await driveClient(token).readSettings();
  try { return cleanAiKey(JSON.parse(text ?? '{}').geminiKey ?? ''); } catch { return null; }
};

export const storeKeyOnDrive = async (owner: KeyOwner, key: string) => {
  await driveClient(await access(owner)).writeSettings(JSON.stringify({ version: 1, geminiKey: key }));
  saveAiKey({ key, onDrive: true });
};

/** Looks for a key saved from another device. Returns whether there was one. */
export const fetchKeyFromDrive = async (owner: KeyOwner): Promise<boolean> => {
  const key = await readRemote(await access(owner));
  if (key) saveAiKey({ key, onDrive: true });
  return !!key;
};

export const removeKey = async (owner: KeyOwner | null, current: AiKey) => {
  // Drive first: a copy left there would come back at the next sign-in.
  if (current.onDrive && owner) await driveClient(await access(owner)).deleteSettings();
  saveAiKey(null);
};

/** Follows a key that was added, changed or removed on another device. Never opens a window. */
export const followKeyOnDrive = async (isSignedIn: () => boolean) => {
  const before = readAiKey();
  const token = readAppDataToken();
  if (!token || (before && !before.onDrive)) return;
  const remote = await readRemote(token);
  if (!isSignedIn() || readAiKey()?.key !== before?.key) return; // changed here meanwhile
  if (remote !== (before?.key ?? null)) saveAiKey(remote ? { key: remote, onDrive: true } : null);
};
