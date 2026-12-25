import { Page, test as base, expect } from '@playwright/test';
import { Customer, CustomerStatus } from '../types';

const KEY = 'aicms.customers.v1';

export const customer = (id: string, over: Partial<Customer> = {}): Customer => ({
  id, name: `Name ${id}`, company: `Company ${id}`, email: `${id}@example.com`, status: CustomerStatus.PROSPECT,
  lastContact: '2026-01-01', interactions: [], dealValue: 1000, dealCurrency: 'USD', ...over,
});

/** Starts with these customers in browser storage (once, so reloads see the app's own writes). */
export const seed = (page: Page, customers: unknown[]) =>
  page.addInitScript(([key, value]) => {
    if (sessionStorage.getItem('seeded')) return;
    sessionStorage.setItem('seeded', '1');
    localStorage.setItem(key, value);
  }, [KEY, JSON.stringify(customers)] as const);

export const stored = (page: Page): Promise<Customer[]> =>
  page.evaluate(key => JSON.parse(localStorage.getItem(key) ?? '[]'), KEY);

export const mockAI = (page: Page, reply: unknown) =>
  page.route('**/api/ai', r => r.fulfill({ json: { text: typeof reply === 'string' ? reply : JSON.stringify(reply) } }));

/** ComPDF answers "processing" once, then returns the text. */
export const mockComPDF = async (page: Page, text: string) => {
  let polls = 0;
  await page.route('**/api/documents/parse*', r => r.fulfill({
    json: r.request().method() === 'POST' ? { task: 'signed' }
      : polls++ === 0 ? { status: 'processing' }
      : { status: 'done', text, truncated: false, pages: null, taskId: 't' },
  }));
};

/** Fails any test in which the page throws, and keeps tests off the network (exchange rates). */
export const test = base.extend<{ guard: void }>({
  guard: [async ({ page }, use) => {
    const errors: string[] = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.context().route('https://accounts.google.com/**', r => r.abort());
    await page.route('https://api.frankfurter.dev/**', r => r.fulfill({
      json: Object.entries({ TWD: 32, EUR: 0.9, JPY: 150, GBP: 0.8, CNY: 7, HKD: 7.8, KRW: 1300, SGD: 1.3, AUD: 1.5, CAD: 1.4, CHF: 0.9, THB: 34, VND: 26000, MYR: 4 }).map(([quote, rate]) => ({ date: '2026-01-01', base: 'USD', quote, rate })),
    }));
    await use();
    expect(errors).toEqual([]);
  }, { auto: true }],
});
export { expect };

const VIEW_KEYS = { today: '1', customers: '2', calendar: '3', dashboard: '4' } as const;

/** Opens the app on a view by its shortcut. Waits for the app first: a key pressed before it has mounted is lost. */
export const openView = async (page: Page, view: keyof typeof VIEW_KEYS = 'today') => {
  await page.goto('/');
  await page.getByRole('heading', { level: 1 }).waitFor();
  await page.waitForFunction(() => document.querySelector('[aria-busy=true]') === null);
  await expect(async () => {
    await page.keyboard.press(VIEW_KEYS[view]);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText({ today: '今日工作台', customers: '客戶', calendar: '行事曆', dashboard: '儀表板' }[view], { timeout: 500 });
  }).toPass({ timeout: 10_000 });
};
