import { customer, expect, openView, seed, stored, test } from './helpers';

test.beforeEach(({ page }) => page.clock.setFixedTime(new Date('2026-12-16T09:00:00')));

test('schedules a meeting from the calendar, warns about an overlap, and deletes with undo', async ({ page }) => {
  await seed(page, [customer('a'), customer('b', { meetings: [{ id: 'm', title: 'Busy', date: '2026-12-18', start: '10:30', end: '11:30' }] })]);
  await openView(page, 'calendar');
  await page.getByRole('button', { name: /^12\/18/ }).click();
  await page.getByRole('region', { name: '選取的日期' }).getByRole('button', { name: '安排會議' }).click();
  const form = page.getByRole('dialog');
  await form.getByRole('button', { name: '儲存' }).click();
  await expect(form.getByRole('alert')).toHaveText('請選擇客戶。');
  await form.getByLabel('客戶').selectOption('a');
  await expect(form.getByLabel('標題')).toHaveValue('與 Company a 的會議');
  await expect(form.getByRole('status')).toContainText('10:30–11:30 Busy');
  await form.getByLabel('開始').fill('14:00');
  await expect(form.getByLabel('結束')).toHaveValue('15:00'); // keeps the length
  await expect(form.getByRole('status')).toHaveCount(0);
  await form.getByRole('button', { name: '儲存' }).click();
  expect((await stored(page)).find(c => c.id === 'a')!.meetings).toMatchObject([{ date: '2026-12-18', start: '14:00', end: '15:00' }]);

  await page.getByRole('button', { name: /會議: 14:00/ }).click();
  await page.getByRole('dialog').getByRole('button', { name: '刪除會議' }).click();
  await expect(page.getByRole('button', { name: /會議: 14:00/ })).toHaveCount(0);
  await page.getByRole('button', { name: '復原' }).click();
  await expect(page.getByRole('button', { name: /會議: 14:00/ })).toBeVisible();
});

test('records the outcome of a past meeting and plans the next step', async ({ page }) => {
  await seed(page, [customer('a', { meetings: [{ id: 'm', title: 'Demo', date: '2026-12-15', start: '10:00', end: '11:00' }] })]);
  await openView(page);
  await page.getByRole('region', { name: '會議待記錄' }).getByRole('button', { name: '記錄結果' }).click();
  const form = page.getByRole('dialog');
  await form.getByLabel('會議結果').fill('決定採購');
  await form.getByLabel(/下一步/).fill('寄合約');
  await form.getByLabel('截止日期').fill('2026-12-16');
  await form.getByRole('button', { name: '記錄', exact: true }).click();
  await expect(page.getByRole('region', { name: '會議待記錄' })).toHaveCount(0);
  await expect(page.getByRole('region', { name: '今天到期' })).toContainText('寄合約');
  expect((await stored(page))[0]).toMatchObject({ meetings: [{ logged: true }], lastContact: '2026-12-15', interactions: [{ type: 'Meeting', date: '2026-12-15', summary: 'Demo: 決定採購' }] });
});

test('shows the next meeting on the customer page, with a briefing', async ({ page }) => {
  await seed(page, [customer('a', { meetings: [{ id: 'm', title: 'Kickoff', date: '2026-12-17', start: '10:00', end: '11:00', location: 'https://meet.example.com/x' }] })]);
  await page.route('**/api/ai', r => r.fulfill({ contentType: 'text/plain; charset=utf-8', body: '**重點**' }));
  await openView(page, 'customers');
  await page.getByRole('button', { name: /Kickoff/ }).click();
  const form = page.getByRole('dialog');
  await expect(form.getByRole('link', { name: '加入會議' })).toHaveAttribute('href', 'https://meet.example.com/x');
  await expect(form.getByRole('link', { name: /Google/ })).toHaveAttribute('href', /dates=20261217T/);
  await form.getByRole('button', { name: 'AI 會前簡報' }).click();
  await expect(form.getByText('重點')).toBeVisible();
});

test('week view, filters, and the phone agenda', async ({ page }) => {
  await seed(page, [customer('a', { nextAction: { description: 'Call back', dueDate: '2026-12-17' }, products: [{ id: 'p', name: 'License', expiresOn: '2026-12-30' }] })]);
  await openView(page, 'calendar');
  await expect(page.getByRole('button', { name: /產品到期: License/ })).toBeVisible();
  await page.getByRole('button', { name: '產品到期', exact: true }).click();
  await expect(page.getByRole('button', { name: /產品到期: License/ })).toHaveCount(0);
  await page.getByRole('button', { name: '週', exact: true }).click();
  await expect(page.getByRole('button', { name: /待辦: Call back/ })).toBeVisible();
  await page.getByRole('button', { name: '下一頁' }).click();
  await expect(page.getByRole('button', { name: /待辦: Call back/ })).toHaveCount(0);

  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('button', { name: '今天', exact: true }).click();
  await expect(page.getByRole('region', { name: '12/17 (四)' })).toContainText('Call back');
});
