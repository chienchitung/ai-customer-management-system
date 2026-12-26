// The few Google Drive calls the app needs. Files are recognised by a private marker
// (appProperties), so the user may rename or move them.

const API = 'https://www.googleapis.com/drive/v3';
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3';
const FIELDS = 'id,name,headRevisionId,webViewLink,trashed';
const SETTINGS = 'settings.json';
const FOLDER = 'application/vnd.google-apps.folder';

export type DriveProblem = 'auth' | 'full' | 'api' | 'network' | 'unreadable' | 'other';
export class DriveError extends Error { constructor(public problem: DriveProblem, message: string = problem) { super(message); } }

export interface DriveFile { id: string; name: string; headRevisionId: string; webViewLink?: string; trashed?: boolean }
export type FileKind = 'customers' | 'backup' | 'folder';

export interface Drive {
  /** `photo` is the picture Google shows for the account: the user's own, or Google's initial. Empty if there is none. */
  user(): Promise<{ id: string; email: string; name: string; photo: string }>;
  get(id: string): Promise<DriveFile | null>;
  /** Oldest first, so every device settles on the same file. */
  list(kind: FileKind): Promise<DriveFile[]>;
  read(id: string): Promise<string>;
  createFolder(name: string): Promise<string>;
  create(name: string, folder: string, content: string): Promise<DriveFile>;
  write(id: string, content: string): Promise<DriveFile>;
  backup(id: string, name: string, folder: string): Promise<void>;
  trash(id: string): Promise<void>;
}
/** The settings file in the app's hidden folder. Needs a token with access to that folder. */
export interface AppSettings {
  readSettings(): Promise<string | null>;
  writeSettings(content: string): Promise<void>;
  deleteSettings(): Promise<void>;
}

const problemOf = async (res: Response): Promise<DriveError> => {
  const body = await res.text().catch(() => '');
  if (res.status === 401) return new DriveError('auth');
  if (/storageQuotaExceeded/.test(body)) return new DriveError('full');
  if (/accessNotConfigured|SERVICE_DISABLED/.test(body)) return new DriveError('api');
  return new DriveError('other', `Drive ${res.status}: ${body.slice(0, 200)}`);
};

export const driveClient = (token: string): Drive & AppSettings => {
  const call = async (url: string, init: RequestInit = {}) => {
    let res: Response;
    try {
      res = await fetch(url, { ...init, headers: { ...init.headers, Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(30_000) });
    } catch { throw new DriveError('network'); }
    if (!res.ok && res.status !== 404) throw await problemOf(res);
    return res;
  };
  const found = async (url: string, init?: RequestInit) => {
    const res = await call(url, init);
    if (res.status === 404) throw new DriveError('other', 'Drive 404');
    return res;
  };
  const json = (method: string, body: unknown): RequestInit => ({ method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

  /** One request for name and content, so a dropped connection never leaves an empty file behind. */
  const upload = async (meta: object, content: string) => {
    const boundary = `pulse-${crypto.randomUUID()}`;
    const part = (body: string) => `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${body}\r\n`;
    return (await found(`${UPLOAD}/files?uploadType=multipart&fields=${FIELDS}`, {
      method: 'POST', headers: { 'Content-Type': `multipart/related; boundary=${boundary}` },
      body: `${part(JSON.stringify(meta))}${part(content)}--${boundary}--`,
    })).json();
  };
  const media = async (id: string, content: string) => (await found(`${UPLOAD}/files/${encodeURIComponent(id)}?uploadType=media&fields=${FIELDS}`, {
    method: 'PATCH', headers: { 'Content-Type': 'application/json; charset=UTF-8' }, body: content,
  })).json();
  const text = async (id: string) => (await found(`${API}/files/${encodeURIComponent(id)}?alt=media`)).text();
  const settings = async (): Promise<DriveFile[]> => {
    const q = encodeURIComponent(`name = '${SETTINGS}'`);
    return (await (await found(`${API}/files?spaces=appDataFolder&q=${q}&orderBy=createdTime&fields=files(${FIELDS})`)).json()).files ?? [];
  };

  return {
    async user() {
      const { user } = await (await found(`${API}/about?fields=user(emailAddress,permissionId,displayName,photoLink)`)).json();
      const photo = /^https:/.test(user.photoLink ?? '') ? user.photoLink.replace(/=s\d+$/, '=s128') : '';
      return { id: user.permissionId, email: user.emailAddress, name: user.displayName ?? '', photo };
    },
    async get(id) {
      const res = await call(`${API}/files/${encodeURIComponent(id)}?fields=${FIELDS}`);
      if (res.status === 404) return null;
      const file: DriveFile = await res.json();
      return file.trashed ? null : file;
    },
    async list(kind) {
      const q = encodeURIComponent(`appProperties has { key='pulse' and value='${kind}' } and trashed = false`);
      return (await (await found(`${API}/files?q=${q}&orderBy=createdTime&pageSize=100&fields=files(${FIELDS})`)).json()).files ?? [];
    },
    read: text,
    async createFolder(name) {
      return (await (await found(`${API}/files?fields=id`, json('POST', { name, mimeType: FOLDER, appProperties: { pulse: 'folder' } }))).json()).id;
    },
    create: (name, folder, content) => upload({ name, mimeType: 'application/json', parents: [folder], appProperties: { pulse: 'customers' } }, content),
    write: media,
    async backup(id, name, folder) {
      await found(`${API}/files/${encodeURIComponent(id)}/copy?fields=id`, json('POST', { name, parents: [folder], appProperties: { pulse: 'backup' } }));
    },
    async trash(id) { await call(`${API}/files/${encodeURIComponent(id)}?fields=id`, json('PATCH', { trashed: true })); },
    async readSettings() {
      const [file] = await settings();
      return file ? text(file.id) : null;
    },
    async writeSettings(content) {
      const [file] = await settings();
      if (file) await media(file.id, content);
      else await upload({ name: SETTINGS, mimeType: 'application/json', parents: ['appDataFolder'] }, content);
    },
    // Files in the app folder have no trash; this removes them for good.
    async deleteSettings() { for (const file of await settings()) await call(`${API}/files/${encodeURIComponent(file.id)}`, { method: 'DELETE' }); },
  };
};
