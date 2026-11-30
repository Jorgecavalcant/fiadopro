// @vitest-environment happy-dom
import React from 'react';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const getPlatform = vi.fn(() => 'web');
vi.mock('@capacitor/core', () => ({ Capacitor: { getPlatform: () => getPlatform() } }));
import UpgradePlano from './UpgradePlano';

let root: Root;
let host: HTMLDivElement;
let status: Record<string, unknown>;
const fetchMock = vi.fn();
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

async function renderPage() {
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => {
    root.render(<UpgradePlano />);
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

beforeEach(() => {
  status = {
    success: true,
    plan: 'FREE',
    status: null,
    currentPeriodEnd: null,
    canceledAt: null,
    canCancel: false,
    cancelAtPeriodEnd: false,
    prices: {
      free: 0,
      pro: 27.96,
      monthly: 27.96,
      annual: 215.52,
      annualSavingsPercent: Math.round((1 - 21552 / (2796 * 12)) * 100),
    },
    activeCustomerCount: 14,
    maxCustomers: 20,
  };
  fetchMock.mockImplementation(async () => new Response(JSON.stringify(status), { status: 200 }));
  vi.stubGlobal('fetch', fetchMock);
  getPlatform.mockReturnValue('web');
});

afterEach(async () => {
  if (root) await act(async () => root.unmount());
  host?.remove();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe('área de assinaturas', () => {
  it('destaca o mensal e mostra o anual com economia calculada', async () => {
    await renderPage();
    expect(host.textContent).toContain('14 de 20 clientes');
    expect(host.textContent).toContain('RECOMENDADO');
    expect(host.textContent).toContain('PRO mensal');
    const visibleText = host.textContent?.replace(/\u00a0/g, ' ');
    expect(visibleText).toContain('R$ 27,96');
    expect(visibleText).toContain('R$ 215,52');
    expect(visibleText).toContain('depois R$ 27,96/mês');
    expect(visibleText).toContain('depois R$ 215,52/ano');
    expect(host.textContent).toContain('ECONOMIZE 36%');
    expect(host.textContent).toContain('Começar 10 dias grátis');
    expect(host.textContent).not.toContain('2 meses grátis');
  });

  it('avisa quando está perto do limite e quando chegou ao limite', async () => {
    status = { ...status, activeCustomerCount: 18 };
    await renderPage();
    expect(host.textContent).toContain('perto do limite');
    await act(async () => root.unmount());
    status = { ...status, activeCustomerCount: 20 };
    await renderPage();
    expect(host.textContent).toContain('chegou ao limite');
  });

  it('mostra apenas o total ativo quando o plano não tem teto', async () => {
    status = { ...status, plan: 'ADMIN', maxCustomers: null, activeCustomerCount: 27 };
    await renderPage();
    expect(host.textContent).toContain('27 clientes ativos');
    expect(host.textContent).not.toContain('de 20 clientes');
    expect(host.querySelector('[role="progressbar"]')).toBeNull();
  });

  it.each([
    ['active', 'Seu plano PRO está ativo'],
    ['incomplete', 'Estamos confirmando sua assinatura'],
    ['past_due', 'Precisamos atualizar seu pagamento'],
    ['canceled', 'Seu plano foi cancelado'],
  ])('apresenta o estado %s', async (state, text) => {
    status = {
      ...status,
      plan: state === 'active' || state === 'canceled' ? 'PRO' : 'FREE',
      status: state,
      currentPeriodEnd: '2027-01-10T00:00:00Z',
      canceledAt: state === 'canceled' ? '2026-11-30T00:00:00Z' : null,
      canCancel: true,
    };
    await renderPage();
    expect(host.textContent).toContain(text);
    if (state === 'canceled') expect(host.textContent).not.toContain('PRO mensal');
  });

  it('no Android mostra apenas o status, sem preço, compra ou portal', async () => {
    getPlatform.mockReturnValue('android');
    status = { ...status, plan: 'PRO', status: 'active', canCancel: true };
    await renderPage();
    expect(host.textContent).toContain('Seu plano PRO está ativo');
    expect(host.textContent).not.toContain('R$');
    expect(host.textContent).not.toContain('Começar 10 dias grátis');
    expect(host.textContent).not.toContain('Gerenciar assinatura');
    expect(host.textContent).toContain('Para comprar ou gerenciar seu plano, acesse o site.');
    expect(host.querySelectorAll('button')).toHaveLength(0);
    expect(fetchMock.mock.calls[0][1]).toMatchObject({
      headers: { 'X-Fiado-Platform': 'android' },
    });
  });

  it('não oferece o portal a quem tem PRO sem assinatura Stripe', async () => {
    status = { ...status, plan: 'ADMIN', status: 'active', canCancel: false };
    await renderPage();
    expect(host.textContent).toContain('Seu plano PRO está ativo');
    expect(host.textContent).not.toContain('Gerenciar assinatura');
  });
});
