import { Customer } from '../types';
import { Drive, DriveError, DriveFile } from './drive';
import { exportJSON, readCustomers } from './storage';
import { mergeRemote, snapshotOf } from './sync';

// The names on Drive stay as they were, so data saved before the product was renamed is still found.
const FOLDER_NAME = 'Pulse CRM';
const FILE_NAME = 'Pulse CRM 客戶資料.json';
const BACKUP_PREFIX = 'Pulse CRM 備份 ';
export const BACKUPS_KEPT = 14;

/** The list as it was when this browser and Drive last agreed, and which revision of the file that was. */
export interface DriveBase { rev: string; customers: Customer[] }

export interface SyncInput {
  fileId?: string;
  base: DriveBase | null;
  local: Customer[];
  today: string;
  /** The day the last backup was made, if this browser knows. */
  backupDay?: string;
}
export interface SyncResult { file: DriveFile; base: DriveBase; backupDay?: string }

const sameList = (a: Customer[], b: Customer[]) => JSON.stringify(a) === JSON.stringify(b);

/** Never merges a file it cannot fully read: whatever was left out would then be written back as deleted. */
const readRemote = (text: string): Customer[] => {
  const read = readCustomers(text);
  let version: unknown;
  try { version = JSON.parse(text)?.version; } catch { /* reported below */ }
  if (!read || read.rejected || (typeof version === 'number' && version > 1)) throw new DriveError('unreadable');
  return read.customers;
};

const folderId = async (drive: Drive) => (await drive.list('folder'))[0]?.id ?? drive.createFolder(FOLDER_NAME);

/** Copies the file before the day's first change to it, and keeps the latest copies. */
const backUp = async (drive: Drive, file: DriveFile, today: string) => {
  const name = `${BACKUP_PREFIX}${today}.json`;
  const backups = await drive.list('backup');
  if (backups.some(b => b.name === name)) return;
  await drive.backup(file.id, name, await folderId(drive));
  for (const old of backups.slice(0, Math.max(0, backups.length + 1 - BACKUPS_KEPT))) await drive.trash(old.id);
};

/**
 * Brings this browser and the Drive file together: edits made on either side since they last agreed
 * are kept. Drive cannot refuse a write based on an outdated revision, so the revision is checked
 * right before writing; Drive's own version history covers the split second in between.
 */
export const syncWithDrive = async (drive: Drive, input: SyncInput): Promise<SyncResult> => {
  const { base, local, today } = input;
  let { backupDay } = input;
  const locate = async () => (input.fileId ? await drive.get(input.fileId) : null) ?? (await drive.list('customers'))[0];
  let file = await locate();
  if (!file) {
    file = await drive.create(FILE_NAME, await folderId(drive), exportJSON(local));
    return { file, base: { rev: file.headRevisionId, customers: local }, backupDay };
  }

  for (let attempt = 0; ; attempt++) {
    const remote = base && base.rev === file.headRevisionId ? base.customers : readRemote(await drive.read(file.id));
    const merged = mergeRemote(snapshotOf(base?.customers ?? []), local, remote);
    if (sameList(merged, remote)) return { file, base: { rev: file.headRevisionId, customers: remote }, backupDay };

    if (backupDay !== today) {
      // A failed backup must not keep the user's work from being saved.
      try { await backUp(drive, file, today); backupDay = today; } catch (err) { if (err instanceof DriveError && err.problem === 'auth') throw err; }
    }
    const now = await drive.get(file.id);
    if (now && now.headRevisionId !== file.headRevisionId && attempt < 3) { file = now; continue; } // another device saved meanwhile
    if (!now) throw new DriveError('other', 'The file was removed during the sync');
    const written = await drive.write(file.id, exportJSON(merged));
    return { file: written, base: { rev: written.headRevisionId, customers: merged }, backupDay };
  }
};
