import { test, expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const owner = '11111111-1111-4111-8111-111111111111';
const customerId = '22222222-2222-4222-8222-222222222222';
async function fixture(page: Page, authenticated: boolean) {
  await page.addInitScript(() => localStorage.setItem('fiado_pro_migrated_v1', '1'));
  await page.route('**/api/**', async route => {
    const path = new URL(route.request().url()).pathname;
    const adminUser = { id: customerId, full_name: 'Conta Fictícia', is_active: true, role: 'user', plan: 'FREE' };
    if (path.endsWith(`/admin/users/${customerId}`)) return route.fulfill({ json: { success: true, user: adminUser } });
    if (path.endsWith('/admin/users')) return route.fulfill({ json: { success: true, users: [adminUser], meta: { total: 1, page: 1, totalPages: 1 } } });
    if (path.endsWith('/auth/me')) return authenticated ? route.fulfill({ json: { success: true, user: { id: owner, full_name: 'Pessoa Fictícia', email: 'teste@example.test', role: 'admin', phone: '1'.repeat(11) } } }) : route.fulfill({ status: 401, json: { success: false } });
    if (path.endsWith('/customers')) return route.fulfill({ json: { success: true, customers: [{ id: customerId, owner_user_id: owner, is_active: true, name: 'Cliente Fictício', created_at: new Date().toISOString(), balance: 100, notes: [] }] } });
    if (path.endsWith('/transactions')) return route.fulfill({ json: { success: true, transactions: [], balances: [{ customer_id: customerId, balance: 100 }] } });
    if (path.endsWith('/billing/status')) return route.fulfill({ json: { success: true, plan: 'FREE', activeCustomerCount: 1, maxCustomers: 20 } });
    return route.fulfill({ json: { success: true, items: [], events: [], creative: null, reads: [] } });
  });
}
async function audit(page: Page, screen: string) {
  const results = await new AxeBuilder({ page }).analyze();
  const serious = results.violations.filter(v => v.impact === 'serious' || v.impact === 'critical');
  console.log(`${screen}: ${serious.map(v => `${v.id}(${v.nodes.length})`).join(', ') || 'zero'}`);
  expect.soft(serious.map(v => `${v.id}(${v.nodes.length})`), screen).toEqual([]);
  const smallTargets = await page.locator('button, a[href], input, select, textarea').evaluateAll(elements => elements.filter(element => {
    if (element.closest('[inert], [aria-hidden="true"]')) return false;
    const target = element instanceof HTMLInputElement && ['checkbox', 'radio'].includes(element.type) ? element.closest('label') ?? element : element;
    const rect = target.getBoundingClientRect();
    const style = getComputedStyle(target);
    return rect.width > 0 && rect.height > 0 && style.visibility !== 'hidden' && (rect.width < 44 || rect.height < 44);
  }).map(element => `${element.tagName}.${element.getAttribute('class') ?? ''} ${element.getBoundingClientRect().width}x${element.getBoundingClientRect().height}`));
  expect.soft(smallTargets, `alvos: ${screen}`).toEqual([]);

}
for (const width of [390, 1440]) {
  test(`acessibilidade em ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await fixture(page, false);
    await page.goto('/entrar');
    await expect(page.getByRole('heading', { name: 'Entrar' })).toBeVisible();
    await audit(page, `login ${width}`);
    await page.goto('/cadastro');
    await audit(page, `cadastro ${width}`);
  });
  test(`área autenticada em ${width}px`, async ({ page }) => {
    test.setTimeout(60000);
    await page.setViewportSize({ width, height: 900 });
    await fixture(page, true);
    await page.goto('/app');
    await expect(page.getByRole('heading', { name: 'Olá, Pessoa' })).toBeVisible();
    await audit(page, `início ${width}`);
    const trigger = page.getByRole('button', { name: 'Recebi', exact: true }).first();
    await trigger.click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await audit(page, `recebi ${width}`);
    for (let i = 0; i < 15; i++) {
      await page.keyboard.press('Tab');
      expect(await page.getByRole('dialog').evaluate(el => el.contains(document.activeElement))).toBe(true);
    }
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toBeHidden();
    await expect(trigger).toBeFocused();
    await page.getByRole('button', { name: 'Me devem', exact: true }).first().click();
    await audit(page, `lançamento ${width}`);
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Novo cliente', exact: true }).first().click();
    await audit(page, `novo cliente ${width}`);
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Clientes', exact: true }).first().click();
    await audit(page, `clientes ${width}`);
    await page.getByRole('button', { name: /Cliente Fictício/ }).first().click();
    await audit(page, `detalhe ${width}`);
    await page.getByRole('button', { name: 'Início', exact: true }).first().click();
    await page.getByRole('button', { name: /Em atraso/ }).first().click();
    await audit(page, `em atraso ${width}`);
    await page.getByRole('button', { name: 'Minha conta', exact: true }).first().click();
    await audit(page, `minha conta ${width}`);
    await page.getByRole('button', { name: 'Mais', exact: true }).first().click();
    await page.getByRole('button', { name: /Assinaturas/ }).first().click();
    await expect(page.getByRole('heading', { name: 'Assinaturas', exact: true })).toBeVisible();
    await expect(page.getByRole('progressbar', { name: 'Clientes ativos usados' })).toBeVisible();
    await audit(page, `assinaturas ${width}`);
    await page.getByRole('button', { name: width === 390 ? 'Mais' : 'Menu', exact: true }).first().click();
    await page.getByRole('button', { name: /^Admin/ }).first().click();
    await expect(page.getByText('Painel administrativo')).toBeVisible();
    await expect(page.getByText('1 contas')).toBeVisible();
    await audit(page, `admin ${width}`);
    const editTrigger = page.getByRole('button', { name: 'Editar', exact: true });
    await editTrigger.click();
    const editDialog = page.getByRole('dialog', { name: 'Editar usuário' });
    await expect(editDialog).toBeVisible();
    await audit(page, `editar usuário admin ${width}`);
    for (let i = 0; i < 4; i++) {
      await page.keyboard.press('Tab');
      expect(await editDialog.evaluate(el => el.contains(document.activeElement))).toBe(true);
    }
    await page.keyboard.press('Escape');
    await expect(editDialog).toBeHidden();
    await expect(editTrigger).toBeFocused();
    const adminTrigger = page.getByRole('button', { name: 'Bloquear acesso' });
    await adminTrigger.click();
    const adminDialog = page.getByRole('dialog', { name: 'Bloquear acesso' });
    await expect(adminDialog).toBeVisible();
    await expect.poll(async () => (await adminDialog.getByLabel('Motivo').boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
    await audit(page, `modal admin ${width}`);
    for (let i = 0; i < 6; i++) {
      await page.keyboard.press('Tab');
      expect(await adminDialog.evaluate(el => el.contains(document.activeElement))).toBe(true);
    }
    await page.keyboard.press('Escape');
    await expect(adminDialog).toBeHidden();
    await expect(adminTrigger).toBeFocused();
  });
}
