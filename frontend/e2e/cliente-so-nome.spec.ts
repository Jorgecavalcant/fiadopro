import { expect, test, type Page } from '@playwright/test';

const fakeUser = {
  id: '11111111-1111-4111-8111-111111111111',
  full_name: 'Pessoa Fictícia',
  email: 'teste@example.test',
  phone: '11999990000',
};
const fakeEvent = {
  id: '33333333-3333-4333-8333-333333333333',
  name: 'Conta Fictícia',
  date: Date.now(),
  items: [{ id: '44444444-4444-4444-8444-444444444444', name: 'Lanche fictício', price: 20, quantity: 1, unitPrice: 20 }],
  participants: [{ id: '55555555-5555-4555-8555-555555555555', name: 'Participante Fictício', itemIds: ['44444444-4444-4444-8444-444444444444'] }],
  isCompleted: false,
  ownerParticipating: false,
  splitDirty: false,
};

async function mockApi(page: Page) {
  await page.addInitScript(() => localStorage.setItem('fiado_pro_migrated_v1', '1'));
  await page.route('**/api/**', async route => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith('/auth/me')) return route.fulfill({ json: { success: true, user: fakeUser } });
    if (path.endsWith('/customers/split-participants') && route.request().method() === 'POST') {
      const { names } = route.request().postDataJSON();
      return route.fulfill({ json: { success: true, customers: names.map((name: string, index: number) => ({
        name,
        customer: { id: `22222222-2222-4222-8222-22222222222${index}`, name, phone: '', email: null, pix_key: null, is_active: true },
      })) } });
    }
    if (path.endsWith('/customers/confirm-split') && route.request().method() === 'POST') {
      return route.fulfill({ json: { success: true } });
    }
    if (path.endsWith('/events') && route.request().method() === 'GET') {
      return route.fulfill({ json: { success: true, events: [fakeEvent] } });
    }
    if (path.endsWith('/customers') && route.request().method() === 'POST') {
      const body = route.request().postDataJSON();
      return route.fulfill({ json: { success: true, customer: { ...body, owner_user_id: fakeUser.id, created_at: new Date().toISOString() } } });
    }
    if (path.endsWith('/customers')) return route.fulfill({ json: { success: true, customers: [] } });
    if (path.endsWith('/transactions')) return route.fulfill({ json: { success: true, transactions: [], balances: [] } });
    if (path.endsWith('/billing/status')) return route.fulfill({ json: { success: true, plan: 'FREE' } });
    return route.fulfill({ json: { success: true, items: [], events: [], creative: null, reads: [] } });
  });
}

test('cadastra cliente somente com nome pelo atalho em 390px', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await mockApi(page);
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

test('Me devem começa com cadastro vazio e cria cliente só com nome', async ({ page }) => {
  await mockApi(page);
  await page.goto('/app');
  await expect(page.getByRole('heading', { name: 'Olá, Pessoa' })).toBeVisible();
  await page.getByRole('button', { name: 'Me devem', exact: true }).first().click();
  const chooser = page.getByRole('dialog');
  await chooser.getByRole('button', { name: 'Novo cliente' }).click();
  const dialog = page.getByRole('dialog', { name: 'Novo cliente' });
  for (const field of ['name', 'phone', 'email', 'pixKey']) await expect(dialog.locator(`[name="${field}"]`)).toHaveValue('');
  await expect(dialog.locator('[data-registration-field="cpf"]')).toHaveValue('');
  await dialog.locator('[name="name"]').fill('Cliente Me Devem');
  const sent = page.waitForRequest(request => request.url().endsWith('/customers') && request.method() === 'POST');
  await dialog.getByRole('button', { name: 'Salvar cliente' }).click();
  const payload = (await sent).postDataJSON();
  expect(payload.name).toBe('Cliente Me Devem');
  expect(payload.phone || '').toBe('');
});

test('Dividir conta cria cliente novo usando somente o nome do participante', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await mockApi(page);
  await page.goto('/app');
  await expect(page.getByRole('heading', { name: 'Olá, Pessoa' })).toBeVisible();
  await page.getByRole('button', { name: 'Dividir conta', exact: true }).click();
  await page.locator('.fp-list-row').filter({ hasText: 'Conta Fictícia' }).click();
  await page.getByRole('button', { name: 'Ir para participantes' }).click();
  await page.getByRole('button', { name: 'Adicionar cliente' }).click();
  const search = page.getByRole('textbox', { name: 'Buscar cliente para adicionar' });
  await expect(search).toHaveValue('');
  await page.getByRole('button', { name: 'Adicionar cliente' }).click({ force: true });
  await page.getByRole('button', { name: 'Revisar divisão' }).click({ force: true });
  const confirmRequest = page.waitForRequest(request => request.url().endsWith('/customers/confirm-split') && request.method() === 'POST');
  await page.getByRole('button', { name: 'Confirmar divisão' }).click({ force: true });
  await page.getByRole('alertdialog', { name: 'Confirmar divisão?' }).getByRole('button', { name: 'Confirmar' }).click({ force: true });
  const body = (await confirmRequest).postDataJSON();
  expect(body.customers).toEqual([{ id: expect.any(String), name: 'Participante Fictício' }]);
  expect(body.creates).toEqual([expect.objectContaining({ customerName: 'Participante Fictício', amount: 20 })]);
});
