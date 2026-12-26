import { expect, test } from '@playwright/test';

// Only what a visitor can do without leaving anything on the server.
test('the live site opens, keeps a task and reaches its server', async ({ page, request }) => {
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/');
  await page.getByRole('button', { name: 'skip', exact: true }).click();
  await page.getByRole('button', { name: 'add a task' }).click();
  await page.getByLabel('what needs doing?').fill('Check the deploy');
  await page.getByRole('button', { name: 'add it' }).click();
  await page.reload();
  await expect(page.getByText('Check the deploy', { exact: true })).toBeVisible();
  expect(errors).toEqual([]);

  const session = await request.get('/api/auth/get-session');
  expect(session.status()).toBe(200);
  await page.goto('/shelf/ny-genesis');
  await expect(page.getByRole('heading', { name: /a shelf of/ })).toBeVisible();
});
