import { expect, test } from '@playwright/test';

test('gráfico mostra semana e valores em reais no toque', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, reducedMotion: 'reduce' });
  const page = await context.newPage();
  const now = new Date().toISOString();
  const owner = '11111111-1111-4111-8111-111111111111';
  const customer = '22222222-2222-4222-8222-222222222222';
  await page.addInitScript(() => localStorage.setItem('fiado_pro_migrated_v1', '1'));
  await page.route('**/api/**', async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith('/auth/me')) return route.fulfill({ json: { success: true, user: { id: owner, full_name: 'Pessoa Fictícia', email: 'teste@example.test', phone: ['11', '99999', '0000'].join('') } } });
    if (path.endsWith('/customers')) return route.fulfill({ json: { success: true, customers: [{ id: customer, owner_user_id: owner, name: 'Cliente Fictício', is_active: true, balance: 1000 }] } });
    if (path.endsWith('/transactions')) return route.fulfill({ json: { success: true, transactions: [
      { id: '33333333-3333-4333-8333-333333333333', customer_id: customer, owner_user_id: owner, type: 'DEBT', status: 'CONFIRMED', amount: 100, occurred_at: now },
      { id: '44444444-4444-4444-8444-444444444444', customer_id: customer, owner_user_id: owner, type: 'PAYMENT', status: 'CONFIRMED', amount: 0, occurred_at: now },
      { id: '55555555-5555-4555-8555-555555555555', customer_id: customer, owner_user_id: owner, type: 'DEBT', status: 'CONFIRMED', amount: 10000, occurred_at: new Date(Date.now() - 14 * 24 * 60 * 60 * 1000).toISOString() },
    ], balances: [{ customer_id: customer, balance: 1000 }] } });
    if (path.endsWith('/billing/status')) return route.fulfill({ json: { success: true, plan: 'FREE' } });
    return route.fulfill({ json: { success: true, items: [], events: [], creative: null, reads: [] } });
  });
  await page.goto('/app');
  const chart = page.locator('.fp-chart-mobile .fp-chart');
  await expect(chart).toBeVisible();
  await expect(page.locator('.fp-chart-mobile tbody')).toContainText('R$ 100,00');
  await chart.scrollIntoViewIfNeeded();
  await expect(chart.locator('.fp-chart-active-point')).toHaveCount(0);
  const box = await chart.boundingBox();
  if (!box) throw new Error('Gráfico indisponível');
  await page.touchscreen.tap(box.x + box.width - 10, box.y + 80);
  await expect(chart.locator('.fp-chart-active-point')).toHaveCount(2);
  await expect(chart.locator('.fp-chart-active-point').nth(0)).toContainText('R$ 100,00');
  await expect(chart.locator('.fp-chart-active-point').nth(1)).toContainText('R$ 0,00');
  const labelBounds = await chart.locator('.fp-chart-active-point text').evaluateAll((elements) => elements.map((element) => element.getBoundingClientRect().toJSON()));
  expect(Math.abs(labelBounds[0].y - labelBounds[1].y)).toBeGreaterThanOrEqual(15);
  await expect(chart.locator('.fp-chart-tooltip')).toContainText(/\d{2}\/\d{2} a \d{2}\/\d{2}/);
  await expect(chart.locator('.recharts-tooltip-cursor')).toHaveAttribute('d', /M.+L/);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await context.close();
});
