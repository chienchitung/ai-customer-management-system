import { customer, expect, mockAI, mockComPDF, seed, stored, test } from './helpers';

const pdf = { name: 'po.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4') };
const analysis = {
  documentType: 'purchase_order', title: 'PO-118', summary: '訂購 40 套授權。', counterpartyName: 'Name a', counterpartyCompany: 'Company a',
  counterpartyEmail: 'a@example.com', matchedCustomerId: 'a', amount: 92000, currency: 'USD', suggestedStatus: 'Negotiation',
  nextActionDescription: '寄出合約', nextActionDueDate: '2099-01-01', watchItems: ['付款條件 60 天'],
};

test('reads a document and applies only the ticked updates', async ({ page }) => {
  await seed(page, [customer('b'), customer('a')]);
  await mockComPDF(page, '# PO-118');
  await mockAI(page, analysis);
  await page.goto('/');
  await page.getByRole('button', { name: '讀取文件' }).click();
  await page.locator('[role=dialog] input[type=file]').setInputFiles(pdf);
  await expect(page.locator('#doc-customer')).toHaveValue('a', { timeout: 15_000 });
  await page.getByRole('checkbox', { name: /階段/ }).uncheck();
  await page.getByRole('button', { name: '套用並記錄' }).click();
  await expect.poll(async () => (await stored(page)).find(c => c.id === 'a')).toMatchObject({
    dealValue: 92000, status: 'Prospect', nextAction: { description: '寄出合約', dueDate: '2099-01-01' },
  });
  expect((await stored(page)).find(c => c.id === 'a')!.interactions[0].summary).toContain('PO-118');
});

test('never stores an unsupported currency from a document', async ({ page }) => {
  await seed(page, [customer('a')]);
  await mockComPDF(page, 'x');
  await mockAI(page, { ...analysis, currency: 'CNY' });
  await page.goto('/');
  await page.getByRole('button', { name: '讀取文件' }).click();
  await page.locator('[role=dialog] input[type=file]').setInputFiles(pdf);
  await expect(page.getByRole('dialog').getByRole('status')).toContainText('CNY 92,000', { timeout: 15_000 });
  await page.getByRole('button', { name: '套用並記錄' }).click();
  await expect.poll(async () => (await stored(page))[0].interactions.length).toBe(1);
  expect((await stored(page))[0]).toMatchObject({ dealValue: 1000, dealCurrency: 'USD' });
  await page.reload();
  expect((await stored(page)).map(c => c.id)).toEqual(['a']);
});

test('creates a customer from pasted text, with its currency', async ({ page }) => {
  await seed(page, [customer('a')]);
  await mockAI(page, { name: '林小美', company: 'Acme', email: 'amy@acme.com', dealValue: 500000, dealCurrency: 'NT$' });
  await page.goto('/');
  await page.getByRole('button', { name: '貼上建檔' }).click();
  await page.getByRole('dialog').locator('textarea').fill('您好，我是 Acme 的林小美');
  await page.getByRole('dialog').getByRole('button', { name: /擷取/ }).click();
  await expect(page.locator('#customer-dealValue')).toHaveValue('500000');
  await page.getByRole('dialog').locator('[type=submit]').click();
  await expect.poll(async () => (await stored(page))[0]).toMatchObject({ name: '林小美', dealValue: 500000, dealCurrency: 'TWD' });
});

test('asks for the access code, retries a wrong one, then remembers it', async ({ page }) => {
  await seed(page, [customer('a')]);
  const sent: (string | undefined)[] = [];
  await page.route('**/api/ai', r => {
    const code = r.request().headers()['x-access-code'];
    sent.push(code);
    return code === 'right' ? r.fulfill({ contentType: 'text/plain; charset=utf-8', body: '關係穩定' })
      : r.fulfill({ status: 401, json: { error: code ? 'access_code_invalid' : 'access_code_required' } });
  });
  await page.goto('/');
  await page.keyboard.press('2');
  await page.getByRole('button', { name: 'AI 助理' }).click();
  await page.getByRole('button', { name: '總結客戶關係' }).click();
  const field = page.getByRole('textbox', { name: '存取碼' });
  await field.fill('wrong');
  await page.getByRole('button', { name: '繼續' }).click();
  await expect(page.getByText('存取碼不正確，請再試一次。')).toBeVisible();
  await field.fill('right');
  await page.getByRole('button', { name: '繼續' }).click();
  await expect(page.getByText('關係穩定')).toBeVisible();
  await page.getByRole('button', { name: '總結客戶關係' }).click();
  await expect.poll(() => sent).toEqual([undefined, 'wrong', 'right', 'right']);
});
