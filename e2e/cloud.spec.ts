import { CLOUD_URL } from '../playwright.config';
import { toRow } from '../lib/customerRow';
import { customer, expect, test } from './helpers';

const user = { id: '11111111-1111-1111-1111-111111111111', aud: 'authenticated', email: 'rep@example.com' };
const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
test.use({ baseURL: CLOUD_URL });

test('Retry after a failed load never writes the stale cache over newer server data', async ({ page }) => {
  await page.addInitScript(([u, cache]) => {
    const now = Math.floor(Date.now() / 1000);
    localStorage.setItem('sb-fake-auth-token', JSON.stringify({ access_token: 'a.b.c', refresh_token: 'r', token_type: 'bearer', expires_in: 9999, expires_at: now + 9999, user: u }));
    if (!sessionStorage.getItem('seeded')) localStorage.setItem(`aicms.cache.${u.id}`, cache);
    sessionStorage.setItem('seeded', '1');
  }, [user, JSON.stringify([customer('a', { name: 'Stale' })])] as const);

  let down = true;
  const writes: any[] = [];
  await page.route('**/api/**', r => r.fulfill({ json: { available: false, connected: false, email: null } }));
  await page.route('https://fake.supabase.co/**', r => {
    const req = r.request();
    if (req.method() === 'OPTIONS') return r.fulfill({ headers: cors });
    if (!req.url().includes('/rest/v1/customers')) return r.fulfill({ headers: cors, json: user });
    if (req.method() !== 'GET') { writes.push(req.postDataJSON()); return r.fulfill({ status: 201, headers: cors, json: [] }); }
    return down ? r.fulfill({ status: 500, headers: cors, json: { message: 'down' } }) : r.fulfill({ headers: cors, json: [toRow(customer('a', { name: 'Fresh' }))] });
  });

  await page.goto('/');
  const retry = page.getByRole('button', { name: '重試' }).or(page.locator('button[role=status]')).first();
  await retry.waitFor();
  down = false;
  await retry.click();
  await page.keyboard.press('2');
  await expect(page.getByRole('heading', { name: 'Fresh', level: 2 })).toBeVisible();
  await page.waitForTimeout(1000); // longer than the save debounce
  expect(writes).toEqual([]);

  // Saving works again after the recovery.
  await page.locator('#interaction-log-input').fill('hello');
  await page.getByRole('button', { name: '記錄互動', exact: true }).click();
  await expect.poll(() => writes.length).toBe(1);
  expect(writes[0][0]).toMatchObject({ id: 'a', name: 'Fresh', deal_currency: 'USD' });
});
