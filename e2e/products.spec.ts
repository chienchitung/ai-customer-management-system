import { CustomerStatus } from '../types';
import { customer, expect, openView, seed, stored, test } from './helpers';

const inDays = (n: number) => { const d = new Date(); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

test('adds a product with an expiry date, then plans its renewal from Today', async ({ page }) => {
  await seed(page, [customer('a', { status: CustomerStatus.CLOSED_WON })]);
  await openView(page, 'customers');
  await page.getByRole('button', { name: '新增產品' }).click();
  const form = page.getByRole('dialog');
  await form.getByRole('button', { name: '新增產品' }).click();
  await form.getByLabel('數量 1').fill('40');
  await form.locator('[type=submit]').click();
  await expect(form.getByRole('alert')).toContainText('請填寫產品名稱');
  await form.getByLabel('產品名稱 1').fill('授權');
  await form.getByLabel('單價 1').fill('50');
  await form.getByLabel('到期日 1').fill(inDays(10));
  await form.getByRole('button', { name: '以 USD 2,000 作為交易金額' }).click();
  await form.locator('[type=submit]').click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect((await stored(page))[0]).toMatchObject({ dealValue: 2000, products: [{ name: '授權', quantity: 40, unitPrice: 50, expiresOn: inDays(10) }] });
  await expect(page.getByText('剩 10 天')).toBeVisible();

  await page.keyboard.press('1');
  const section = page.getByRole('region', { name: '產品到期提醒' });
  await expect(section).toContainText('授權');
  await section.getByRole('button', { name: '安排續約' }).click();
  await expect(section).toContainText('已有下一步');
  await expect(page.getByRole('region', { name: '今天到期' })).toContainText('聯絡 Name a 續約 授權');
});

test('shows every amount in two chosen currencies, and filters by deal currency', async ({ page }) => {
  await seed(page, [customer('a', { dealValue: 1000, dealCurrency: 'USD' }), customer('b', { dealValue: 3200, dealCurrency: 'TWD' })]);
  await openView(page, 'dashboard');
  await page.getByLabel('主要幣別').selectOption('EUR');
  await page.getByLabel('第二幣別').selectOption('TWD');
  await expect(page.locator('.metric-card').first()).toContainText('EUR 990');
  await expect(page.locator('.metric-card').first()).toContainText('≈ TWD 35.2K');
  await page.getByRole('button', { name: '對調兩種幣別' }).click();
  await expect(page.locator('.metric-card').first()).toContainText('TWD 35.2K');
  await expect(page.locator('.metric-card').first()).toContainText('≈ EUR 990');
  await page.getByRole('button', { name: '對調兩種幣別' }).click();
  await page.keyboard.press('2');
  // Other pages keep the same controls behind one header button.
  await page.getByRole('button', { name: '顯示幣別: EUR / TWD' }).click();
  await expect(page.getByLabel('第二幣別')).toHaveValue('TWD');
  await page.keyboard.press('Escape');
  const list = page.getByRole('main');
  await expect(list.getByRole('button', { name: /Name a/ })).toContainText('≈ TWD 32,000');
  await expect(list.getByRole('button', { name: /Name b/ })).toContainText('≈ EUR 90'); // already in the second currency
  await page.getByRole('button', { name: '進階篩選' }).click();
  await page.getByRole('group', { name: /交易幣別/ }).getByRole('button', { name: 'TWD' }).click();
  await expect(list.getByRole('button', { name: /Name a/ })).toHaveCount(0);
  await expect(list.getByRole('button', { name: /Name b/ })).toBeVisible();
  await page.reload();
  await page.keyboard.press('4');
  await expect(page.getByLabel('第二幣別')).toHaveValue('TWD');
});
