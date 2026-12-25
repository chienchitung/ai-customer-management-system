import { devices, Page } from '@playwright/test';
import { expect, test } from './helpers';

// Real phone behaviour: touch, and the layout width of the device.
test.use({ hasTouch: true, isMobile: true });

const SCREENS = { 'folded phone': [280, 653], 'small phone': [320, 568], phone: [390, 844], 'phone on its side': [844, 390], tablet: [768, 1024] } as const;

/** Buttons and fields that stick out of the screen (and are not in a strip that scrolls sideways), or are too small to tap. */
const problems = (page: Page) => page.evaluate(() => {
  const root = [...document.querySelectorAll('[role=dialog]')].at(-1) ?? document.body;
  const scrolls = (el: Element) => { for (let p = el.parentElement; p; p = p.parentElement) if (/auto|scroll/.test(getComputedStyle(p).overflowX) && p.scrollWidth > p.clientWidth + 1) return true; return false; };
  const out: string[] = [];
  if (document.documentElement.scrollWidth > innerWidth) out.push('page scrolls sideways');
  for (const el of root.querySelectorAll<HTMLElement>('button, input:not([type=file]), select, textarea, h1, h2')) {
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2 || el.closest('.sr-only')) continue;
    const name = (el.getAttribute('aria-label') || el.innerText || el.tagName).trim().slice(0, 30);
    if ((r.right > innerWidth + 1 || r.left < -1) && !scrolls(el)) out.push(`outside: ${name}`);
    if (el.tagName === 'BUTTON' && (r.width < 24 || r.height < 24)) out.push(`too small: ${name}`);
    // iPhones zoom in on a field with text under 16px.
    if (/INPUT|SELECT|TEXTAREA/.test(el.tagName) && !/checkbox|radio/.test((el as HTMLInputElement).type) && parseFloat(getComputedStyle(el).fontSize) < 16) out.push(`small text: ${name}`);
  }
  return out;
});

for (const [name, [width, height]] of Object.entries(SCREENS)) {
  test(`every page fits a ${name}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');
    const tab = (label: RegExp) => page.locator('nav').getByRole('button', { name: label }).filter({ visible: true }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('今日工作台');
    expect(await problems(page)).toEqual([]);
    for (const label of [/行事曆/, /儀表板/, /客戶/]) {
      await tab(label);
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(label);
      await expect(page.getByRole('main').getByRole('button').first()).toBeVisible();
      expect(await problems(page)).toEqual([]);
    }
    await page.getByRole('button', { name: /Aidan Gallagher/ }).click();
    await page.getByRole('button', { name: '編輯客戶' }).click();
    await expect(page.getByRole('dialog')).toBeInViewport({ ratio: 0.99 });
    expect(await problems(page)).toEqual([]);
    await page.keyboard.press('Escape');
    // The account menu (settings, signing out) is always in reach.
    await expect(page.getByRole('button', { name: '帳號與設定' }).filter({ visible: true })).toBeInViewport({ ratio: 0.99 });
  });
}

test('on a phone the assistant covers the screen, and Back returns to the list', async ({ page }) => {
  await page.setViewportSize(devices['iPhone 13'].viewport);
  await page.goto('/');
  await page.locator('nav').getByRole('button', { name: '客戶' }).filter({ visible: true }).click();
  await page.getByRole('button', { name: /Aidan Gallagher/ }).click();
  await page.getByRole('button', { name: 'AI 助理' }).click();
  const assistant = page.getByRole('complementary', { name: 'AI 助理' });
  await expect(assistant).toBeInViewport({ ratio: 0.99 });
  expect(await assistant.boundingBox()).toEqual({ x: 0, y: 0, ...devices['iPhone 13'].viewport });
  await assistant.getByRole('button', { name: '關閉 AI 助理' }).click();
  await page.getByRole('button', { name: '記錄', exact: true }).click();
  await expect(page.locator('#interaction-log-input')).toBeFocused();
  await page.getByRole('button', { name: '所有客戶' }).click();
  await expect(page.getByRole('button', { name: /Eleanor Vance/ })).toBeVisible();

  // Ticking several customers is a mode here, so the boxes do not take room from every row.
  await expect(page.getByRole('checkbox').first()).toBeHidden();
  await page.getByRole('button', { name: '選取' }).click();
  await page.getByRole('checkbox').first().check();
  await expect(page.getByText(/已選/)).toBeVisible();
});

test('Tab stays inside an open dialog', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 860 });
  await page.goto('/');
  await page.getByRole('button', { name: '貼上建檔' }).click();
  for (let i = 0; i < 12; i++) await page.keyboard.press('Tab');
  expect(await page.evaluate(() => !!document.activeElement?.closest('[role=dialog]'))).toBe(true);
});
