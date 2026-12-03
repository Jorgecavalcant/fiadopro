import { expect, test } from '@playwright/test';

const owner = '11111111-1111-4111-8111-111111111111';
const customerId = '22222222-2222-4222-8222-222222222222';
const debtId = '33333333-3333-4333-8333-333333333333';
const debt2Id = '44444444-4444-4444-8444-444444444444';

for (const width of [390, 1440]) {
  test(`cliente, baixa e gráfico em ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    const today = new Date().toISOString();
    const due = '2025-01-01T00:00:00.000Z';
    const customer = { id: customerId, owner_user_id: owner, linked_user_id: null, is_active: true, name: 'Cliente Fictício', phone: '11999990000', email: null, pix_key: null, trusted: false, overpayment_strategy: 'RETURN', notes: [], score: null, created_at: today, balance: 180 };
    const debt = (id: string, amount: number, description: string) => ({ id, customer_id: customerId, owner_user_id: owner, created_by_user_id: owner, type: 'DEBT', status: 'CONFIRMED', amount, description, occurred_at: today, due_date: due, payment_method: null, attachment: null, installment_number: null, total_installments: null, installment_group_id: null, interest_rate: null, event_id: null, allocations: [] });
    const transactions: Array<Record<string, unknown>> = [debt(debtId, 100, 'Compra A'), debt(debt2Id, 80, 'Compra B')];
    let authCalls = 0;
    await page.addInitScript(() => localStorage.setItem('fiado_pro_migrated_v1', '1'));
    await page.route('**/api/**', async (route) => {
      const url = new URL(route.request().url());
      const path = url.pathname;
      const method = route.request().method();
      if (path.endsWith('/auth/me')) {
        authCalls += 1;
        if (authCalls === 2) await new Promise((resolve) => setTimeout(resolve, 300));
        return route.fulfill({ json: { success: true, user: { id: owner, full_name: 'Pessoa Fictícia', email: 'teste@example.test', phone: '11999990000' } } });
      }
      if (path.endsWith('/status') && path.includes('/customers/')) {
        customer.is_active = route.request().postDataJSON().isActive;
        return route.fulfill({ json: { success: true, customer: { id: customerId, is_active: customer.is_active } } });
      }
      if (path.endsWith('/customers') && method === 'GET') return route.fulfill({ json: { success: true, customers: [customer] } });
      if (path.endsWith('/transactions') && method === 'GET') {
        await new Promise((resolve) => setTimeout(resolve, 600));
        return route.fulfill({ json: { success: true, transactions, balances: [{ customer_id: customerId, balance: customer.balance }] } });
      }
      if (path.endsWith('/transactions') && method === 'POST') {
        const body = route.request().postDataJSON();
        let left = Math.round(body.amount * 100);
        const allocations = [debtId, debt2Id].filter((id) => (body.selected_debt_ids ?? []).includes(id)).flatMap((id) => {
          const amount = Math.min(left, id === debtId ? 10000 : 8000); left -= amount;
          return amount ? [{ debtId: id, amount: amount / 100 }] : [];
        });
        customer.balance -= body.amount;
        const tx = { ...body, customer_id: customerId, owner_user_id: owner, created_by_user_id: owner, status: 'CONFIRMED', occurred_at: today, allocations };
        transactions.push(tx);
        return route.fulfill({ json: { success: true, transaction: tx, balance: customer.balance } });
      }
      if (path.endsWith('/events')) return route.fulfill({ json: { success: true, events: [] } });
      if (path.endsWith('/billing/status')) return route.fulfill({ json: { success: true, plan: 'FREE' } });
      return route.fulfill({ json: { success: true, items: [], events: [], creative: null, reads: [] } });
    });
    await page.goto('/app');
    await expect(page.getByRole('heading', { name: 'Olá, Pessoa' })).toBeVisible({ timeout: 15000 });
    await expect(page.getByRole('button', { name: /Me devem R\$ 180,00/ })).toBeVisible({ timeout: 20000 });
    const chart = page.locator(width === 390 ? '.fp-chart-mobile .fp-chart' : '.fp-chart-desk .fp-chart');
    await expect(chart).toBeVisible();
    await expect(chart.locator('svg')).toContainText('R$');
    await expect(chart.locator('.recharts-label-list text').filter({ hasText: 'R$' }).first()).toBeVisible();
    await chart.evaluate((element) => element.scrollIntoView({ block: 'center' }));
    await chart.screenshot({ path: `/tmp/fiado-chart-${width}.png` });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    const boxes = await chart.locator('.recharts-label-list text').filter({ hasText: 'R$' }).evaluateAll((elements) => elements.map((element) => {
      const rect = element.getBoundingClientRect();
      return { x: rect.x, y: rect.y, right: rect.right, bottom: rect.bottom };
    }));
    for (let i = 0; i < boxes.length; i += 1) for (let j = i + 1; j < boxes.length; j += 1) {
      expect(boxes[i].x < boxes[j].right && boxes[i].right > boxes[j].x && boxes[i].y < boxes[j].bottom && boxes[i].bottom > boxes[j].y).toBe(false);
    }
    await page.getByRole('button', { name: 'Recebi', exact: true }).first().click();
    await page.getByRole('dialog').getByRole('button', { name: /Cliente Fictício/ }).click();
    await expect(page.getByRole('checkbox', { name: /Compra A/ })).not.toBeChecked();
    await page.getByRole('checkbox', { name: /Compra A/ }).check();
    await page.getByRole('checkbox', { name: /Compra B/ }).check();
    await expect(page.getByRole('checkbox', { name: /Compra A/ })).toBeChecked();
    await expect(page.getByRole('checkbox', { name: /Compra B/ })).toBeChecked();
    await page.getByLabel('Valor').fill('50,00');
    await page.getByLabel('Descrição').fill('Pagamento parcial fictício');
    const sent = page.waitForRequest((request) => request.url().endsWith('/transactions') && request.method() === 'POST');
    await page.getByRole('button', { name: 'Confirmar', exact: true }).click();
    expect((await sent).postDataJSON().selected_debt_ids).toEqual([debtId, debt2Id]);
    await page.getByRole('button', { name: 'Início', exact: true }).click();
    await page.getByRole('button', { name: /Em atraso/ }).first().click();
    await page.getByRole('button', { name: /Cliente Fictício/ }).click();
    await page.getByRole('button', { name: /Compra A/ }).click();
    await page.getByRole('button', { name: 'Registrar pagamento' }).click();
    await expect(page.getByRole('checkbox', { name: /Compra A/ })).toBeChecked();
    await expect(page.getByLabel('Descrição')).toHaveValue(/Pagamento referente à baixa do lançamento Compra A/);
    await expect(page.getByLabel('Valor')).toHaveValue(/50,00/);
    await page.getByRole('button', { name: 'Confirmar', exact: true }).click();
    await expect(page.getByText('Pago', { exact: true }).first()).toBeVisible();
    await page.getByRole('button', { name: /Dados e configurações de Cliente Fictício/ }).click();
    await expect(page.getByRole('button', { name: 'Editar dados cadastrais' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Inativar cliente' })).toBeVisible();
    await page.getByRole('button', { name: 'Editar dados cadastrais' }).click();
    await expect(page.getByRole('button', { name: 'Salvar alterações' })).toBeVisible();
    await page.getByRole('dialog', { name: 'Editar cliente' }).getByRole('button', { name: 'Cliente Fictício' }).click();
    await page.getByRole('button', { name: /Dados e configurações de Cliente Fictício/ }).click();
    await page.getByRole('button', { name: 'Inativar cliente' }).click();
    await page.getByRole('dialog', { name: /Inativar Cliente Fictício/ }).getByRole('button', { name: 'Inativar', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Reativar cliente' })).toBeVisible();
    await page.getByRole('button', { name: 'Reativar cliente' }).click();
    await page.getByRole('dialog', { name: /Reativar Cliente Fictício/ }).getByRole('button', { name: 'Reativar', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Inativar cliente' })).toBeVisible();
    await page.getByRole('dialog', { name: 'Dados e configurações' }).getByRole('button', { name: 'Fechar' }).click();
    await page.getByRole('button', { name: 'Registrar pagamento', exact: true }).click();
    await expect(page.getByRole('checkbox', { name: /Compra B/ })).not.toBeChecked();
    await page.getByLabel('Valor').fill('10,00');
    await page.getByLabel('Descrição').fill('Recebimento avulso');
    const unlinked = page.waitForRequest((request) => request.url().endsWith('/transactions') && request.method() === 'POST');
    await page.getByRole('button', { name: 'Confirmar', exact: true }).click();
    expect((await unlinked).postDataJSON().selected_debt_ids).toEqual([]);
    await page.locator('main').getByRole('button', { name: 'Clientes', exact: true }).click();
    await expect(page.getByRole('button', { name: /Cliente Fictício/ })).toBeVisible();
    await expect(page.getByRole('button', { name: /Inativar|Reativar/ })).toHaveCount(0);
  });
}
