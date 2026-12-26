import { expect, type Page } from '@playwright/test';
import { customer, seed, stored, test } from './helpers';
import { CustomerStatus } from '../types';

test.use({ viewport: { width: 1366, height: 800 } });

const column = (page: Page, name: string) => page.getByRole('region', { name });
const card = (page: Page, id: string) => page.locator(`li[data-card="${id}"]`);
const order = async (page: Page, status: string) => (await stored(page)).filter((c: { status: string }) => c.status === status).map((c: { id: string }) => c.id);

/** Picks the card up and holds it with its top edge at `top`, in the middle of the column. */
async function hold(page: Page, id: string, columnName: string, top: number) {
  const box = (await card(page, id).boundingBox())!;
  const target = (await column(page, columnName).boundingBox())!;
  await page.mouse.move(box.x + 20, box.y + 10);
  await page.mouse.down();
  await page.mouse.move(box.x + 30, box.y + 20, { steps: 3 });
  await page.mouse.move(target.x + target.width / 2, top + 10, { steps: 8 });
  await expect(column(page, columnName).locator('[data-gap]')).toBeVisible();
}

test.beforeEach(async ({ page }) => {
  await seed(page, ['a', 'b', 'c'].map(id => customer(id, { status: CustomerStatus.LEAD })).concat(customer('x', { status: CustomerStatus.PROSPECT })));
  await page.goto('/');
  await page.keyboard.press('2');
  await page.getByRole('button', { name: '看板視圖' }).click();
  await expect(card(page, 'a')).toBeVisible();
});

test('a card can be dropped between two others, in another column and in its own', async ({ page }) => {
  const second = (await card(page, 'b').boundingBox())!;
  await hold(page, 'x', '銷售線索', second.y);
  await page.mouse.up();
  await expect.poll(() => order(page, 'Lead')).toEqual(['a', 'x', 'b', 'c']);

  await page.waitForTimeout(250);
  const last = (await card(page, 'c').boundingBox())!;
  await hold(page, 'a', '銷售線索', last.y);
  await page.mouse.up();
  await expect.poll(() => order(page, 'Lead')).toEqual(['x', 'b', 'c', 'a']);
  // Dropping is not a click: the board is still there.
  await expect(card(page, 'a')).toBeVisible();
});

test('Esc puts the card back', async ({ page }) => {
  await hold(page, 'a', '潛在客戶', 300);
  await page.keyboard.press('Escape');
  await expect(page.locator('[data-gap]')).toHaveCount(0);
  await page.mouse.up();
  expect(await order(page, 'Lead')).toEqual(['a', 'b', 'c']);
});

test('clicking a card opens the customer, and the board is one click back', async ({ page }) => {
  const name = await card(page, 'b').getByRole('button').first().innerText();
  await card(page, 'b').click();
  await expect(page.getByRole('heading', { level: 2, name })).toBeVisible();
  await page.getByRole('button', { name: '返回看板' }).click();
  await expect(card(page, 'b')).toBeVisible();
});

test('the edit form keeps Save in view', async ({ page }) => {
  await card(page, 'b').click();
  await page.getByRole('button', { name: '編輯客戶' }).first().click();
  await expect(page.getByRole('button', { name: '儲存變更' })).toBeInViewport({ ratio: 1 });
});
