import AxeBuilder from '@axe-core/playwright';
import { expect, test } from './helpers';

// Every main view with the demo data: accessibility rules, and nothing wider than the screen.
for (const [device, viewport] of [['desktop', { width: 1440, height: 900 }], ['phone', { width: 390, height: 844 }]] as const) {
  for (const [view, key] of [['today', '1'], ['customers', '2'], ['dashboard', '3']] as const) {
    test(`${view} on ${device} is accessible and fits the screen`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.goto('/');
      await page.keyboard.press(key);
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
  await page.goto('/');
  await page.keyboard.press('2');
  await page.getByRole('button', { name: 'AI 助理' }).click();
  const drawer = page.getByRole('complementary', { name: 'AI 助理' });
  await expect(drawer).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(drawer).toHaveCount(0);
});

test('offers a reload when a view can no longer be downloaded', async ({ page }) => {
  await page.route('**/components/AnalyticsDashboard.tsx*', r => r.abort());
  await page.goto('/');
  await page.keyboard.press('3');
  await expect(page.getByRole('alert')).toContainText('重新載入');
  await page.keyboard.press('1');
  await expect(page.getByRole('alert')).toHaveCount(0); // other views still work
});
