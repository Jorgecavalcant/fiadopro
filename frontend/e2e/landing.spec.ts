import { expect, test } from '@playwright/test';

const prices = { free: 0, monthly: 27.96, annual: 215.52, annualSavingsPercent: 36 };
test.beforeEach(async ({ page }) => {
  await page.route('**/api/**', async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith('/auth/me')) return route.fulfill({ status: 401, json: { success: false } });
    if (path.endsWith('/billing/prices')) return route.fulfill({ json: { success: true, prices } });
    return route.fulfill({ json: { success: true, data: [] } });
  });
});

test('landing, entrar e logo', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('landing')).toBeVisible();
  await expect(page.getByTestId('landing-prices')).toContainText('27,96');
  await page.getByRole('link', { name: 'Entrar', exact: true }).click();
  await expect(page).toHaveURL(/\/entrar$/);
  await page.getByRole('link', { name: 'Fiado Pro — início' }).click();
  await expect(page).toHaveURL('/');
  await expect(page.getByTestId('landing')).toBeVisible();
});

test('cadastro abre sem selecionar assinatura', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('link', { name: 'Criar conta' }).click();
  await expect(page).toHaveURL(/\/cadastro$/);
  await expect(page.getByLabel('Seu nome')).toBeVisible();
});

test('falha no catálogo mostra estado em breve', async ({ page }) => {
  await page.route('**/api/billing/prices', route => route.fulfill({ status: 503, body: '' }));
  await page.goto('/');
  await expect(page.getByTestId('landing-prices')).toContainText('Em breve', { ignoreCase: true });
});

test('sessão ativa na raiz abre o painel', async ({ page }) => {
  await page.route('**/api/auth/me', route => route.fulfill({ json: { success: true, user: {
    id: '00000000-0000-4000-8000-000000000001', full_name: 'Pessoa Teste', email: 'teste@example.test', phone: '11999999999',
  } } }));
  await page.goto('/');
  await expect(page).toHaveURL(/\/app$/);
  await expect(page.getByTestId('landing')).toHaveCount(0);
});

test('link antigo de recuperação abre redefinição', async ({ page }) => {
  await page.goto('/?reset_token=token-sintetico#teste');
  await expect(page).toHaveURL(/\/entrar#teste$/);
  await expect(page.getByText('Redefinir senha', { exact: false }).first()).toBeVisible();
});

test('PWA instalado que ainda inicia na raiz abre login', async ({ page }) => {
  await page.addInitScript(() => {
    const original = window.matchMedia.bind(window);
    window.matchMedia = (query) => query === '(display-mode: standalone)'
      ? { ...original(query), matches: true } : original(query);
  });
  await page.goto('/');
  await expect(page).toHaveURL(/\/entrar$/);
  await expect(page.getByTestId('landing')).toHaveCount(0);
});

test('link antigo de login preserva query e hash', async ({ page }) => {
  await page.goto('/login?origem=teste#secao');
  await expect(page).toHaveURL(/\/entrar\?origem=teste#secao$/);
});
