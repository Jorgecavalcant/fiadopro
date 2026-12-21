import { expect, test } from '@playwright/test';

test('cadastra cliente somente com nome pelo atalho em 390px', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => localStorage.setItem('fiado_pro_migrated_v1', '1'));
  await page.route('**/api/**', async route => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith('/auth/me')) return route.fulfill({ json: { success: true, user: { id: '11111111-1111-4111-8111-111111111111', full_name: 'Pessoa Fictícia', email: 'teste@example.test', phone: '11999990000' } } });
    if (path.endsWith('/customers') && route.request().method() === 'POST') {
      const body = route.request().postDataJSON();
      return route.fulfill({ json: { success: true, customer: { ...body, owner_user_id: '11111111-1111-4111-8111-111111111111', created_at: new Date().toISOString() } } });
    }
    if (path.endsWith('/customers')) return route.fulfill({ json: { success: true, customers: [] } });
    if (path.endsWith('/transactions')) return route.fulfill({ json: { success: true, transactions: [], balances: [] } });
    if (path.endsWith('/billing/status')) return route.fulfill({ json: { success: true, plan: 'FREE' } });
    return route.fulfill({ json: { success: true, items: [], events: [], creative: null, reads: [] } });
  });
  await page.goto('/app');
  await expect(page.getByRole('heading', { name: 'Olá, Pessoa' })).toBeVisible();
  await page.getByRole('button', { name: 'Novo cliente', exact: true }).first().click();
  const dialog = page.getByRole('dialog', { name: 'Novo cliente' });
  for (const field of ['name', 'phone', 'email', 'pixKey']) await expect(dialog.locator(`[name="${field}"]`)).toHaveValue('');
  await expect(dialog.locator('[data-registration-field="cpf"]')).toHaveValue('');
  await dialog.locator('[name="name"]').fill('Cliente Fictício');
  const sent = page.waitForRequest(request => request.url().endsWith('/customers') && request.method() === 'POST');
  await dialog.getByRole('button', { name: 'Salvar cliente' }).click();
  const body = (await sent).postDataJSON();
  expect(body.name).toBe('Cliente Fictício');
  expect(body.phone || '').toBe('');
  await expect(dialog).toBeHidden();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await page.getByRole('button', { name: 'Clientes', exact: true }).click();
  await page.getByRole('button', { name: 'Novo cliente', exact: true }).first().click();
  const listForm = page.getByRole('dialog', { name: 'Novo cliente' });
  for (const field of ['name', 'phone', 'email', 'pixKey']) await expect(listForm.locator(`[name="${field}"]`)).toHaveValue('');
  await expect(listForm.locator('[data-registration-field="cpf"]')).toHaveValue('');
  await listForm.locator('[name="name"]').fill('Pessoa da Lista');
  const fromList = page.waitForRequest(request => request.url().endsWith('/customers') && request.method() === 'POST');
  await listForm.getByRole('button', { name: 'Salvar cliente' }).click();
  expect((await fromList).postDataJSON().name).toBe('Pessoa da Lista');
  await expect(listForm).toBeHidden();
  await page.getByRole('button', { name: 'Início', exact: true }).click();
  await page.getByRole('button', { name: 'Recebi', exact: true }).first().click();
  await page.getByRole('dialog').getByRole('button', { name: 'Novo cliente' }).click();
  const reopened = page.getByRole('dialog', { name: 'Novo cliente' });
  for (const field of ['name', 'phone', 'email', 'pixKey']) await expect(reopened.locator(`[name="${field}"]`)).toHaveValue('');
  await expect(reopened.locator('[data-registration-field="cpf"]')).toHaveValue('');
  await reopened.locator('[name="name"]').fill('Outra Pessoa');
  const second = page.waitForRequest(request => request.url().endsWith('/customers') && request.method() === 'POST');
  await reopened.getByRole('button', { name: 'Salvar cliente' }).click();
  expect((await second).postDataJSON().name).toBe('Outra Pessoa');
});
