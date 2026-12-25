import { Page } from '@playwright/test';
import { customer, expect, mockComPDF, openView, seed, stored, test } from './helpers';

const add = async (page: Page, name: string) => {
  await page.keyboard.press('n');
  await page.getByRole('dialog').locator('[name=name]').fill(name);
  await page.getByRole('dialog').locator('[name=company]').fill('X');
  await page.getByRole('dialog').locator('[type=submit]').click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
};

test('two open tabs keep each other\'s customers', async ({ page, context }) => {
  await seed(page, [customer('a')]);
  await openView(page, 'customers');
  const other = await context.newPage();
  await openView(other, 'customers');
  await add(page, 'From tab 1');
  await expect(other.getByText('From tab 1')).toBeVisible(); // shows up without a reload
  await add(other, 'From tab 2');
  await expect(page.getByText('From tab 2')).toBeVisible();
  await page.getByRole('button', { name: /Name a/ }).click();
  await page.getByRole('button', { name: '刪除客戶' }).click();
  await page.getByRole('dialog').getByRole('button').last().click();
  await expect(other.getByRole('button', { name: /Name a/ })).toHaveCount(0);
  expect((await stored(page)).map(c => c.name).sort()).toEqual(['From tab 1', 'From tab 2']);
});

test('a tab that missed another tab\'s save still does not overwrite it', async ({ page }) => {
  await seed(page, [customer('a')]);
  await openView(page, 'customers');
  // The page that writes storage gets no storage event, as when a sleeping tab misses one.
  await page.evaluate(c => localStorage.setItem('aicms.customers.v1', JSON.stringify([c, ...JSON.parse(localStorage.getItem('aicms.customers.v1')!)])), customer('elsewhere'));
  await add(page, 'Mine');
  await expect.poll(async () => (await stored(page)).map(c => c.name).sort()).toEqual(['Mine', 'Name a', 'Name elsewhere']);
});

test('Undo brings back a deleted customer without erasing later work', async ({ page }) => {
  await seed(page, [customer('a'), customer('b')]);
  await openView(page, 'customers');
  await page.getByRole('button', { name: '刪除客戶' }).click();
  await page.getByRole('dialog').getByRole('button').last().click();
  await page.getByRole('button', { name: /Name b/ }).click();
  await page.locator('#interaction-log-input').fill('later work');
  await page.getByRole('button', { name: '記錄互動', exact: true }).click();
  await page.getByRole('button', { name: '復原' }).click();
  await expect.poll(async () => (await stored(page)).map(c => `${c.id}:${c.interactions.length}`)).toEqual(['a:0', 'b:1']);
});

test('a click outside or Esc asks before throwing away a filled form', async ({ page }) => {
  await seed(page, [customer('a')]);
  await openView(page);
  await page.keyboard.press('n');
  const form = page.getByRole('dialog', { name: '新增客戶' });
  await page.mouse.click(5, 400);
  await expect(form).toHaveCount(0); // nothing typed: closes at once

  await page.keyboard.press('n');
  await form.locator('[name=name]').fill('Half typed');
  const ask = page.getByRole('dialog').filter({ hasText: '要放棄已經輸入的內容嗎？' });
  for (const leave of [() => page.mouse.click(5, 400), () => page.keyboard.press('Escape')]) {
    await leave();
    await expect(ask).toBeVisible();
    await page.keyboard.press('Enter'); // the default keeps the form
    await expect(ask).toHaveCount(0);
    await expect(form.locator('[name=name]')).toHaveValue('Half typed');
  }
  await page.mouse.click(5, 400);
  await ask.getByRole('button', { name: '放棄' }).click();
  await expect(form).toHaveCount(0);
});

test('shrinks a large photo to fit the upload limit; a large PDF is explained', async ({ page }) => {
  await seed(page, [customer('a')]);
  await openView(page);
  // A noisy 4000 x 3000 image, which compresses as badly as a real photo.
  const base64 = await page.evaluate(async () => {
    const canvas = Object.assign(document.createElement('canvas'), { width: 4000, height: 3000 });
    const ctx = canvas.getContext('2d')!;
    const data = ctx.createImageData(4000, 3000);
    for (let i = 0; i < data.data.length; i += 65536) crypto.getRandomValues(data.data.subarray(i, i + 65536));
    ctx.putImageData(data, 0, 0);
    const blob: Blob = await new Promise(r => canvas.toBlob(b => r(b!), 'image/jpeg', 0.7));
    const reader = new FileReader();
    return new Promise<string>(r => { reader.onload = () => r(String(reader.result).split(',')[1]); reader.readAsDataURL(blob); });
  });
  const photo = Buffer.from(base64, 'base64');
  expect(photo.length).toBeGreaterThan(3 * 1024 * 1024);
  await mockComPDF(page, 'x');
  await page.getByRole('button', { name: '讀取文件' }).click();
  const input = page.locator('[role=dialog] input[type=file]');

  await input.setInputFiles({ name: 'big.pdf', mimeType: 'application/pdf', buffer: Buffer.alloc(3 * 1024 * 1024 + 1) });
  await expect(page.getByRole('alert')).toContainText('PDF 超過 3 MB');

  const upload = page.waitForRequest(r => r.url().includes('/api/documents/parse') && r.method() === 'POST');
  await input.setInputFiles({ name: 'IMG_1.jpg', mimeType: 'image/jpeg', buffer: photo });
  const sent = (await upload).postDataJSON();
  expect(sent).toMatchObject({ fileName: 'IMG_1.jpg', contentType: 'image/jpeg' });
  const bytes = Buffer.from(sent.dataBase64, 'base64');
  expect(bytes.length).toBeLessThanOrEqual(3 * 1024 * 1024);
  expect([...bytes.subarray(0, 2)]).toEqual([0xff, 0xd8]); // still a JPEG
});
