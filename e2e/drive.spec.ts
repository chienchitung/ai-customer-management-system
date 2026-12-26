import { BrowserContext, Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { DRIVE_URL } from '../playwright.config';
import { customer, expect, openView, seed, stored, test } from './helpers';

test.use({ baseURL: DRIVE_URL });

/** A Google Drive shared by every browser context that uses it, and Google's sign-in window. */
class MockGoogle {
  files: { id: string; name: string; kind: string; rev: number; content: string; created: number }[] = [];
  user: { emailAddress: string; permissionId: string; displayName?: string; photoLink?: string } = { emailAddress: 'rep@example.com', permissionId: 'p1' };
  tokenOk = true;
  /** What the user allowed so far; Google adds it to every later token. */
  appData = false;
  denyAppData = false;
  settings: string | null = null;
  n = 0;
  get main() { return this.files.find(f => f.kind === 'customers'); }
  get customers() { return this.main ? JSON.parse(this.main.content).customers : null; }
  save(id: string, content: string) { const f = this.files.find(x => x.id === id)!; f.content = content; f.rev = ++this.n; }

  async install(context: BrowserContext) {
    await context.exposeFunction('grantedScopes', (asked: string) => {
      if (asked.includes('drive.appdata') && !this.denyAppData) this.appData = true;
      return `openid https://www.googleapis.com/auth/drive.file${this.appData ? ' https://www.googleapis.com/auth/drive.appdata' : ''}`;
    });
    await context.route('https://accounts.google.com/gsi/client', r => r.fulfill({ contentType: 'text/javascript', body: `
      window.google = { accounts: { oauth2: { initTokenClient: c => ({ requestAccessToken: () => {
        window.lastHint = c.login_hint;
        window.grantedScopes(c.scope).then(scope => c.callback({ access_token: 't', expires_in: 3599, scope: window.denyDrive ? 'openid' : scope }));
      } }) } } };` }));
    await context.route('https://www.googleapis.com/**', async r => {
      const req = r.request();
      const url = new URL(req.url());
      const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
      if (req.method() === 'OPTIONS') return r.fulfill({ headers: cors });
      if (!this.tokenOk) return r.fulfill({ status: 401, headers: cors, json: {} });
      if (url.searchParams.get('spaces') === 'appDataFolder') return r.fulfill({ headers: cors, json: { files: this.settings === null ? [] : [{ id: 'settings' }] } });
      if (url.pathname.endsWith('/files/settings')) {
        if (req.method() === 'DELETE') { this.settings = null; return r.fulfill({ status: 204, headers: cors }); }
        if (req.method() === 'PATCH') { this.settings = req.postDataBuffer()!.toString('utf8'); return r.fulfill({ headers: cors, json: { id: 'settings' } }); }
        return r.fulfill({ headers: cors, body: this.settings! });
      }
      const view = (f: MockGoogle['files'][number]) => ({ id: f.id, name: f.name, headRevisionId: String(f.rev), webViewLink: 'https://drive.google.com/file/d/' + f.id });
      const add = (kind: string, name: string, content: string) => { const f = { id: `f${++this.n}`, name, kind, content, rev: ++this.n, created: this.n }; this.files.push(f); return f; };
      const id = url.pathname.match(/files\/([^/]+)/)?.[1];
      const file = this.files.find(f => f.id === id);
      if (url.pathname.endsWith('/about')) return r.fulfill({ headers: cors, json: { user: this.user } });
      if (url.pathname.endsWith('/copy')) { const b = req.postDataJSON(); return r.fulfill({ headers: cors, json: view(add(b.appProperties.pulse, b.name, file!.content)) }); }
      if (!id && req.method() === 'GET') { const kind = url.searchParams.get('q')!.match(/value='(\w+)'/)![1]; return r.fulfill({ headers: cors, json: { files: this.files.filter(f => f.kind === kind).map(view) } }); }
      if (!id && url.searchParams.get('uploadType') === 'multipart') {
        const [, meta, content] = req.postDataBuffer()!.toString('utf8').split(/--pulse-[\w-]+(?:--)?/).map(p => p.split('\r\n\r\n').slice(1).join('\r\n\r\n').trim());
        const m = JSON.parse(meta);
        if (m.parents[0] === 'appDataFolder') { this.settings = content; return r.fulfill({ headers: cors, json: { id: 'settings' } }); }
        return r.fulfill({ headers: cors, json: view(add(m.appProperties.pulse, m.name, content)) });
      }
      if (!id) { const b = req.postDataJSON(); return r.fulfill({ headers: cors, json: view(add(b.appProperties.pulse, b.name, '')) }); }
      if (!file) return r.fulfill({ status: 404, headers: cors, json: {} });
      if (url.searchParams.get('uploadType') === 'media') { this.save(file.id, req.postDataBuffer()!.toString('utf8')); return r.fulfill({ headers: cors, json: view(file) }); }
      if (url.searchParams.get('alt') === 'media') return r.fulfill({ headers: cors, contentType: 'application/json', body: file.content });
      return r.fulfill({ headers: cors, json: view(file) });
    });
  }
}

const openAccount = async (page: Page) => {
  await page.getByRole('button', { name: /rep/ }).last().click();
  await page.getByRole('menuitem', { name: '設定' }).click();
};
const signInButton = (page: Page) => page.getByRole('banner').getByRole('button', { name: '登入', exact: true });
const signIn = async (page: Page) => { await page.goto('/'); await signInButton(page).click(); };
const log = async (page: Page, text: string) => {
  await page.locator('#interaction-log-input').fill(text);
  await page.getByRole('button', { name: '記錄互動', exact: true }).click();
};
const syncNow = (page: Page) => page.evaluate(() => window.dispatchEvent(new Event('online')));

test('two devices share customers through Drive, and signing out clears the browser', async ({ page, context, browser }) => {
  const google = new MockGoogle();
  await google.install(context);
  await seed(page, [customer('a'), { ...customer('demo-1'), name: 'Example' }]);
  await signIn(page);
  await expect(page.getByRole('dialog')).toContainText('有 1 位客戶，要存到 rep@example.com');
  await page.getByRole('button', { name: '存到 Drive' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Google Drive' }).first()).toBeVisible();
  expect(google.main!.name).toBe('Pulse CRM 客戶資料.json');
  expect(google.customers.map((c: any) => c.id)).toEqual(['a']); // without the demo customer

  const other = await browser.newContext({ locale: 'zh-TW', viewport: { width: 1440, height: 900 }, baseURL: new URL(page.url()).origin });
  await google.install(other);
  const phone = await other.newPage();
  await signIn(phone); // only demo customers here, so nothing to ask
  await expect(phone.getByRole('status').filter({ hasText: 'Google Drive' }).first()).toBeVisible();
  await openView(phone, 'customers');
  await expect(phone.getByRole('heading', { name: 'Name a', level: 2 })).toBeVisible();

  // Both write to the same customer.
  await openView(page, 'customers');
  await log(page, 'from laptop');
  await log(phone, 'from phone');
  const summaries = () => google.customers[0].interactions.map((i: any) => i.summary).sort();
  await expect.poll(summaries, { timeout: 10_000 }).toEqual(['from laptop', 'from phone']);
  await syncNow(page); await syncNow(phone);
  for (const p of [page, phone]) await expect.poll(async () => (await stored(p))[0].interactions.length).toBe(2);

  await openAccount(phone);
  await phone.getByRole('main').getByRole('button', { name: '登出' }).click();
  await phone.getByRole('dialog').getByRole('button', { name: '登出' }).click();
  await expect(signInButton(phone)).toBeVisible();
  expect(await stored(phone)).toEqual([]);
  await phone.waitForTimeout(2500); // longer than the save delay
  expect(google.customers).toHaveLength(1);
  expect(await phone.evaluate(() => JSON.stringify(localStorage))).not.toContain('Name a');
  await other.close();
});

test('an expired sign-in keeps edits here until reconnecting, and refuses another account', async ({ page, context }) => {
  const google = new MockGoogle();
  await google.install(context);
  await seed(page, [customer('a')]);
  await signIn(page);
  await page.getByRole('button', { name: '存到 Drive' }).click();
  await expect.poll(() => google.customers?.length).toBe(1);
  google.tokenOk = false;
  await openView(page, 'customers');
  await log(page, 'while expired');
  const reconnect = page.getByRole('button', { name: '重新連線 Google' });
  await expect(reconnect).toBeVisible();
  await page.reload();
  await expect(reconnect).toBeVisible();
  google.tokenOk = true;
  google.user = { emailAddress: 'someone@example.com', permissionId: 'p2' };
  await reconnect.click();
  await expect(page.getByText('這是另一個 Google 帳號')).toBeVisible();
  expect(google.customers[0].interactions).toEqual([]);
  google.user = { emailAddress: 'rep@example.com', permissionId: 'p1' };
  await reconnect.click();
  await expect.poll(() => google.customers[0].interactions.length).toBe(1);
  expect(await page.evaluate(() => (window as any).lastHint)).toBe('rep@example.com');
  await expect(reconnect).toHaveCount(0);
});

test('a lost browser copy or a damaged Drive file never deletes customers', async ({ page, context }) => {
  const google = new MockGoogle();
  await google.install(context);
  await seed(page, [customer('a'), customer('b')]);
  await signIn(page);
  await page.getByRole('button', { name: '存到 Drive' }).click();
  await expect.poll(() => google.customers?.length).toBe(2);
  await expect.poll(() => page.evaluate(() => localStorage.getItem('aicms.drive.base.v1'))).not.toBeNull();
  await page.evaluate(() => localStorage.removeItem('aicms.customers.v1'));
  await page.reload();
  await expect.poll(async () => (await stored(page)).map(c => c.id)).toEqual(['a', 'b']);
  expect(google.customers).toHaveLength(2);

  google.save(google.main!.id, '{"customers":[{"broken":true}]}');
  await syncNow(page);
  await expect(page.getByText('無法讀取')).toBeVisible();
  expect(google.main!.content).toBe('{"customers":[{"broken":true}]}');
  expect(await stored(page)).toHaveLength(2);
});

test('a second tab passes its edits on, and takes over when the first closes', async ({ page, context }) => {
  const google = new MockGoogle();
  await google.install(context);
  await seed(page, [customer('a')]);
  await signIn(page);
  await page.getByRole('button', { name: '存到 Drive' }).click();
  await expect.poll(() => google.customers?.length).toBe(1);
  const second = await context.newPage();
  await openView(second, 'customers');
  await log(second, 'one');
  await expect.poll(() => google.customers[0].interactions.length, { timeout: 10_000 }).toBe(1);
  await page.close();
  await log(second, 'two');
  await expect.poll(() => google.customers[0].interactions.length, { timeout: 10_000 }).toBe(2);
});

test('nothing but the sign-in page shows before signing in', async ({ page, context }) => {
  await new MockGoogle().install(context);
  await seed(page, [customer('a')]);
  await page.goto('/');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(signInButton(page)).toBeVisible();
  await page.keyboard.press('n');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByText('Name a')).toHaveCount(0);
  await page.waitForTimeout(300);
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations.map(v => v.id)).toEqual([]);
});

test('customers already in the browser: cancel keeps them, or sign in without them', async ({ page, context }) => {
  const google = new MockGoogle();
  await google.install(context);
  await seed(page, [customer('a')]);
  await signIn(page);
  await page.getByRole('dialog').getByRole('button', { name: '不要存' }).click();
  await page.getByRole('dialog').getByRole('button', { name: '取消' }).click();
  await expect(signInButton(page)).toBeEnabled();
  expect(await stored(page)).toHaveLength(1);

  await page.evaluate(() => { (window as any).denyDrive = true; });
  await signInButton(page).click();
  await expect(page.getByText('請勾選 Drive 的授權')).toBeVisible();
  expect(google.files).toEqual([]);

  await page.evaluate(() => { (window as any).denyDrive = false; });
  await signInButton(page).click();
  await page.getByRole('dialog').getByRole('button', { name: '不要存' }).click();
  const download = page.waitForEvent('download');
  await page.getByRole('dialog').getByRole('button', { name: '移除並登入' }).click();
  expect((await download).suggestedFilename()).toMatch(/^customers-.*json$/);
  await expect.poll(() => google.customers).toEqual([]);
  expect(await stored(page)).toEqual([]);
});

test('the public page explains the app and links to a privacy policy that needs no script', async ({ page, context, browser }) => {
  await new MockGoogle().install(context);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('客戶管理工具');
  await expect(page.getByText('PulseCRM AI 可以記錄客戶')).toBeVisible();
  await expect(signInButton(page)).toBeInViewport();
  // Without motion the example shows its result at once, and there is nothing to pause.
  await expect(page.getByRole('listitem').filter({ hasText: '寄報價單' }).locator('> div')).toHaveCSS('opacity', '1');
  await expect(page.getByRole('button', { name: '暫停動畫' })).toHaveCount(0);
  await page.getByRole('img', { name: /今日工作台/ }).scrollIntoViewIfNeeded();
  await expect.poll(() => page.getByRole('img', { name: /今日工作台/ }).evaluate((i: HTMLImageElement) => i.naturalWidth)).toBeGreaterThan(0);
  expect((await new AxeBuilder({ page }).analyze()).violations.map(v => v.id)).toEqual([]);
  await page.getByRole('button', { name: 'English' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toContainText('solo salespeople');
  await expect(page.getByRole('link', { name: 'Privacy policy' }).first()).toHaveAttribute('href', '/privacy/#en');
  // Signing in stays in reach while scrolling.
  await page.getByRole('contentinfo').scrollIntoViewIfNeeded();
  await expect(page.getByRole('banner').getByRole('button', { name: 'Sign in', exact: true })).toBeInViewport();

  const plain = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 390, height: 844 }, baseURL: DRIVE_URL });
  const policy = await plain.newPage();
  await policy.goto('/privacy/');
  await expect(policy.locator('h1')).toHaveText(['PulseCRM AI 隱私權政策', 'PulseCRM AI Privacy Policy']);
  // One language at a time, also after following a link inside the English text.
  await expect(policy.getByText('資料存在哪裡')).toBeVisible();
  await expect(policy.getByText('Where data is stored')).toBeHidden();
  await policy.getByRole('link', { name: 'English' }).click();
  await expect(policy.getByText('Where data is stored')).toBeVisible();
  await expect(policy.getByText('資料存在哪裡')).toBeHidden();
  await policy.setViewportSize({ width: 1280, height: 800 });
  await policy.getByRole('link', { name: 'Security' }).click();
  await expect(policy.getByRole('heading', { name: 'Security' })).toBeInViewport();
  await expect(policy.getByText('Where data is stored')).toBeVisible();
  await plain.close();
  await page.goto('/privacy/');
  expect((await new AxeBuilder({ page }).analyze()).violations.map(v => v.id)).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
  await page.goto('/privacy/#en');
  await page.getByRole('contentinfo').getByRole('link', { name: 'Your data' }).click();
  await expect(page.getByRole('heading', { name: 'Your customers stay on your own Google Drive' })).toBeInViewport();
  await page.goto('/privacy/');
  await page.getByRole('link', { name: 'PulseCRM AI', exact: true }).click();
  await expect(page.getByRole('banner').getByRole('button', { name: 'Sign in', exact: true })).toBeVisible();
});

test('the example on the public page files the notes one by one, and can be paused', async ({ page, context }) => {
  await new MockGoogle().install(context);
  await page.setViewportSize({ width: 1440, height: 1200 });
  await page.goto('/');
  const scene = page.getByRole('group', { name: /示範/ });
  const row = (text: string) => scene.getByRole('listitem').filter({ hasText: text }).locator('> div');
  await expect(row('寄報價單')).toHaveCSS('opacity', '1', { timeout: 10_000 });
  await page.getByRole('button', { name: '暫停動畫' }).click();
  await page.waitForTimeout(3200); // longer than reading and filing the next one takes
  await expect(row('談車隊系統續約')).toHaveCSS('opacity', '0');
  await page.getByRole('button', { name: '播放動畫' }).click();
  await expect(row('談車隊系統續約')).toHaveCSS('opacity', '1', { timeout: 10_000 });
});

test('the account shows the Google name and photo, or an initial without one', async ({ page, context }) => {
  const google = new MockGoogle();
  google.user = { ...google.user, displayName: 'Rep Wang', photoLink: 'https://lh3.googleusercontent.com/a/me=s64' };
  await google.install(context);
  let missing = false;
  const asked: string[] = [];
  await context.route('https://lh3.googleusercontent.com/**', r => {
    asked.push(r.request().url());
    return missing ? r.fulfill({ status: 404 }) : r.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="9" height="9"/>' });
  });
  await signIn(page);
  await openAccount(page);
  const account = page.getByRole('region', { name: '帳號' });
  await expect(account).toContainText('Rep Wang');
  await expect(account.locator('img')).toHaveJSProperty('naturalWidth', 9);
  expect(asked[0]).toContain('=s128');

  // Signed in before the photo was kept: it is fetched without signing in again.
  await page.evaluate(() => {
    const key = 'aicms.drive.account.v1';
    const { name: _name, photo: _photo, ...old } = JSON.parse(localStorage.getItem(key)!);
    localStorage.setItem(key, JSON.stringify(old));
  });
  await page.reload();
  await expect(page.getByRole('button', { name: /Rep Wang/ }).locator('img')).toBeVisible();

  missing = true;
  await page.reload();
  await expect(page.getByRole('button', { name: /Rep Wang/ }).locator('img')).toHaveCount(0);
  await expect(page.getByRole('button', { name: /Rep Wang/ })).toContainText('R');
});

test('every settings section is accessible, and the theme can follow the system', async ({ page, context }) => {
  await new MockGoogle().install(context);
  await signIn(page);
  await openAccount(page);
  for (const section of ['帳號', 'AI', '通知', '資料', '偏好']) {
    await page.getByRole('navigation', { name: '設定分類' }).getByRole('button', { name: section }).click();
    await expect(page.getByRole('region', { name: section })).toBeVisible();
    await page.waitForTimeout(200); // colour transitions
    expect((await new AxeBuilder({ page }).analyze()).violations.map(v => v.id)).toEqual([]);
  }
  const html = page.locator('html');
  await page.getByText('深色', { exact: true }).click();
  await expect(html).toHaveClass(/dark/);
  await page.getByText('跟隨系統').click();
  await expect(html).not.toHaveClass(/dark/);
  await page.emulateMedia({ colorScheme: 'dark' });
  await expect(html).toHaveClass(/dark/);
});

const KEY = 'AIzaTestKey_0123456789abcdefghij-1234';
/** Gemini as the browser sees it: accepts only KEY and streams its answer in two pieces. */
const mockGemini = async (context: BrowserContext, over: { status?: number } = {}) => {
  const asked: { key?: string; body: any }[] = [];
  await context.route('https://generativelanguage.googleapis.com/**', r => {
    const req = r.request();
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
    if (req.method() === 'OPTIONS') return r.fulfill({ headers: cors });
    const key = req.headers()['x-goog-api-key'];
    if (key !== KEY) return r.fulfill({ status: 400, headers: cors, json: { error: { message: 'API key not valid. Please pass a valid API key.', details: [{ reason: 'API_KEY_INVALID' }] } } });
    if (over.status) return r.fulfill({ status: over.status, headers: cors, json: { error: { message: 'x' } } });
    asked.push({ key, body: req.postDataJSON() });
    const reply = (text: string) => ({ candidates: [{ content: { parts: [{ text }] } }] });
    if (!req.url().includes('stream')) return r.fulfill({ headers: cors, json: reply('OK') });
    return r.fulfill({ headers: { ...cors, 'content-type': 'text/event-stream' }, body: ['關係', '穩定'].map(p => `data: ${JSON.stringify(reply(p))}\r\n\r\n`).join('') });
  });
  return asked;
};
const openAi = async (page: Page) => { await openAccount(page); await page.getByRole('navigation', { name: '設定分類' }).getByRole('button', { name: 'AI' }).click(); };
const addKey = async (page: Page, key: string) => { await page.getByLabel('Gemini API 金鑰').fill(key); await page.getByRole('button', { name: '測試並儲存' }).click(); };

test('the user\'s own Gemini key goes straight to Google and follows them to another device', async ({ page, context, browser }) => {
  const google = new MockGoogle();
  await google.install(context);
  const over: { status?: number } = {};
  const asked = await mockGemini(context, over);
  const server: string[] = [];
  page.on('request', r => { if (r.url().startsWith(DRIVE_URL)) server.push(r.url() + (r.postData() ?? '') + JSON.stringify(r.headers())); });
  await signIn(page);
  await expect(page.getByRole('status').filter({ hasText: 'Google Drive' }).first()).toBeVisible();
  expect(google.appData).toBe(false); // the second permission is not asked for at sign-in
  await openAi(page);
  const ai = page.getByRole('region', { name: 'AI' });
  await addKey(page, 'not a key');
  await expect(ai.getByRole('alert')).toContainText('看起來不是');
  await addKey(page, `${KEY}5`);
  await expect(ai.getByRole('alert')).toContainText('不接受');
  await addKey(page, ` "${KEY}"\n`);
  await expect(ai).toContainText('存在這個瀏覽器');
  expect(google.settings).toBeNull();
  google.denyAppData = true;
  await ai.getByRole('button', { name: '存到 Drive' }).click();
  await expect(ai.getByRole('alert')).toContainText('同意 Google 詢問的權限');
  await expect(ai).toContainText('存在這個瀏覽器');
  google.denyAppData = false;
  await ai.getByRole('button', { name: '存到 Drive' }).click();
  await expect(ai).toContainText('已存到 Google Drive');
  expect(JSON.parse(google.settings!)).toEqual({ version: 1, geminiKey: KEY });
  await expect(ai).not.toContainText(KEY);
  await page.waitForTimeout(300); // colour transitions
  expect((await new AxeBuilder({ page }).analyze()).violations.map(v => v.id)).toEqual([]);

  // Another device: the key arrives with the sign-in.
  const other = await browser.newContext({ locale: 'zh-TW', viewport: { width: 1440, height: 900 }, baseURL: DRIVE_URL });
  await google.install(other);
  await mockGemini(other);
  const phone = await other.newPage();
  await signIn(phone);
  await openAi(phone);
  await expect(phone.getByRole('region', { name: 'AI' })).toContainText('已存到 Google Drive');

  // Asking the assistant: Gemini gets the question, our server nothing.
  google.save(google.main!.id, JSON.stringify({ version: 1, customers: [customer('a')] }));
  await syncNow(page);
  await expect.poll(async () => (await stored(page)).length).toBe(1);
  await openView(page, 'customers');
  await page.getByRole('button', { name: 'AI 助理' }).first().click();
  await page.getByRole('button', { name: '總結客戶關係' }).click();
  await expect(page.getByText('關係穩定')).toBeVisible();
  expect(asked.at(-1)!.body.systemInstruction.parts[0].text).toContain('Name a');
  over.status = 429;
  await page.getByRole('button', { name: '總結客戶關係' }).click();
  await expect(page.getByText('已達用量上限')).toBeVisible();
  expect(server.filter(r => r.includes('/api/ai') || r.includes(KEY))).toEqual([]);

  // Removed on one device, gone on the other after its next start.
  await openAi(phone);
  await phone.getByRole('button', { name: '移除' }).click();
  await phone.getByRole('dialog').getByRole('button', { name: '移除' }).click();
  await expect(phone.getByLabel('Gemini API 金鑰')).toBeVisible();
  expect(google.settings).toBeNull();
  await page.reload();
  await expect.poll(() => page.evaluate(() => localStorage.getItem('aicms.ai.key.v1'))).toBeNull();
  await other.close();
});

test('signing out removes the AI key from the browser and keeps it on Drive', async ({ page, context }) => {
  const google = new MockGoogle();
  google.appData = true;
  google.settings = JSON.stringify({ version: 1, geminiKey: KEY });
  await google.install(context);
  await signIn(page);
  await expect.poll(() => page.evaluate(() => localStorage.getItem('aicms.ai.key.v1'))).toContain(KEY);
  await openAccount(page);
  await page.getByRole('main').getByRole('button', { name: '登出' }).click();
  await page.getByRole('dialog').getByRole('button', { name: '登出' }).click();
  await expect(signInButton(page)).toBeVisible();
  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain(KEY);
  expect(google.settings).toContain(KEY);
});
