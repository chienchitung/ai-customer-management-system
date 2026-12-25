import AxeBuilder from '@axe-core/playwright';
import { expect, openView, test } from './helpers';

// Every main view with the demo data: accessibility rules, and nothing wider than the screen.
for (const [device, viewport] of [['desktop', { width: 1440, height: 900 }], ['phone', { width: 390, height: 844 }]] as const) {
  for (const view of ['today', 'customers', 'dashboard'] as const) {
    test(`${view} on ${device} is accessible and fits the screen`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await openView(page, view);
      await expect(page.locator('#main-content')).toBeVisible();
      await page.waitForTimeout(500); // fade-in
      const { violations } = await new AxeBuilder({ page }).analyze();
      expect(violations.map(v => `${v.id}: ${v.nodes[0].html.slice(0, 120)}`)).toEqual([]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    });
  }
}

test('the AI assistant opens as a drawer on laptop widths and closes with Esc', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 860 });
  await openView(page, 'customers');
  await page.getByRole('button', { name: 'AI 助理' }).click();
  const drawer = page.getByRole('complementary', { name: 'AI 助理' });
  await expect(drawer).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(drawer).toHaveCount(0);
});

test('offers a reload when a view can no longer be downloaded', async ({ page }) => {
  await page.route('**/components/AnalyticsDashboard.tsx*', r => r.abort());
  await openView(page, 'dashboard');
  await expect(page.getByRole('alert')).toContainText('重新載入');
  await page.keyboard.press('1');
  await expect(page.getByRole('alert')).toHaveCount(0); // other views still work
});

test('a phone can reach text capture and document reading from the + button', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  for (const name of ['貼上建檔', '讀取文件']) {
    await page.getByRole('button', { name: '新增', exact: true }).click();
    await page.getByRole('menuitem', { name }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
  }
  await expect(page.getByText('USD 75,000', { exact: true }).first()).toBeVisible(); // deal amounts show on phones
});
