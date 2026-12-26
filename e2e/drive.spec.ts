import { BrowserContext, Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { DRIVE_URL } from '../playwright.config';
import { customer, expect, openView, seed, stored, test } from './helpers';

test.use({ baseURL: DRIVE_URL });

/** A Google Drive shared by every browser context that uses it, and Google's sign-in window. */
class MockGoogle {
  files: { id: string; name: string; kind: string; rev: number; content: string; created: number }[] = [];
  user = { emailAddress: 'rep@example.com', permissionId: 'p1' };
  tokenOk = true;
  n = 0;
  get main() { return this.files.find(f => f.kind === 'customers'); }
  get customers() { return this.main ? JSON.parse(this.main.content).customers : null; }
  save(id: string, content: string) { const f = this.files.find(x => x.id === id)!; f.content = content; f.rev = ++this.n; }

  async install(context: BrowserContext) {
    await context.route('https://accounts.google.com/gsi/client', r => r.fulfill({ contentType: 'text/javascript', body: `
      window.google = { accounts: { oauth2: { initTokenClient: c => ({ requestAccessToken: () => {
        window.lastHint = c.login_hint;
        setTimeout(() => window.denyDrive ? c.callback({ access_token: 't', expires_in: 3599, scope: 'openid' })
          : c.callback({ access_token: 't', expires_in: 3599, scope: 'openid ' + c.scope }), 10);
      } }) } } };` }));
    await context.route('https://www.googleapis.com/**', async r => {
      const req = r.request();
      const url = new URL(req.url());
      const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
      if (req.method() === 'OPTIONS') return r.fulfill({ headers: cors });
      if (!this.tokenOk) return r.fulfill({ status: 401, headers: cors, json: {} });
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
  await page.getByRole('menuitem', { name: '帳號資訊' }).click();
};
const signInButton = (page: Page) => page.getByRole('button', { name: '使用 Google 登入' });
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
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Pulse CRM');
  await expect(signInButton(page)).toBeInViewport();
  await expect.poll(() => page.getByRole('img', { name: /今日工作台/ }).evaluate((i: HTMLImageElement) => i.naturalWidth)).toBeGreaterThan(0);
  expect((await new AxeBuilder({ page }).analyze()).violations.map(v => v.id)).toEqual([]);
  await page.getByRole('button', { name: 'English' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toContainText('who to contact today');
  await expect(page.getByRole('link', { name: 'Privacy policy' }).first()).toHaveAttribute('href', '/privacy/#en');

  const plain = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 390, height: 844 }, baseURL: DRIVE_URL });
  const policy = await plain.newPage();
  await policy.goto('/privacy/');
  await expect(policy.getByRole('heading', { level: 1 })).toHaveText(['Pulse CRM 隱私權政策', 'Pulse CRM Privacy Policy']);
  await expect(policy.getByText('drive.file')).toHaveCount(2);
  await plain.close();
  await page.goto('/privacy/');
  expect((await new AxeBuilder({ page }).analyze()).violations.map(v => v.id)).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
  await page.getByRole('link', { name: 'Pulse CRM', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Sign in with Google' })).toBeVisible();
});
