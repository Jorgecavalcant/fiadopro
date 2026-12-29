import React, { useCallback, useEffect, useState } from 'react';
import { Check, Crown, ExternalLink, Loader2, RefreshCw } from 'lucide-react';
import { canShowCheckout } from '../utils/androidStore';
import { Browser } from '@capacitor/browser';
import './Subscriptions.css';

const API_URL = import.meta.env.VITE_API_URL || 'https://www.fiadopro.com.br/api';
type BillingStatus = {
  plan: string;
  status: string | null;
  currentPeriodEnd: string | null;
  canceledAt: string | null;
  canCancel: boolean;
  cancelAtPeriodEnd: boolean;
  prices: { monthly: number; annual: number; annualSavingsPercent: number } | null;
  activeCustomerCount: number;
  maxCustomers: number | null;
};
const brl = (amount: number) =>
  new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(amount);
const date = (value: string | null) =>
  value ? new Intl.DateTimeFormat('pt-BR').format(new Date(value)) : null;

/** Página de planos no site; em Android apenas consulta e apresenta o status. */
const UpgradePlano: React.FC<{ notice?: string | null }> = ({ notice }) => {
  const checkout = canShowCheckout();
  const [data, setData] = useState<BillingStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [returningFromCheckout, setReturningFromCheckout] = useState(
    () =>
      typeof window !== 'undefined' &&
      new URLSearchParams(window.location.search).get('billing') === 'success',
  );

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch(`${API_URL}/billing/status`, {
        credentials: 'include',
        headers: { 'X-Fiado-Platform': checkout ? 'web' : 'android' },
      });
      const payload = await response.json();
      if (!response.ok || !payload.success)
        throw new Error('Não foi possível consultar seu plano.');
      setData({ ...payload, prices: payload.prices || null });
      if (payload.plan === 'PRO' || payload.status === 'active' || payload.status === 'trialing') {
        setReturningFromCheckout(false);
      }
      if (
        typeof window !== 'undefined' &&
        new URLSearchParams(window.location.search).has('billing')
      ) {
        window.history.replaceState({}, '', window.location.pathname);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível consultar seu plano.');
    } finally {
      setLoading(false);
    }
  }, [checkout]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const go = async (path: 'checkout' | 'portal', plan?: 'monthly' | 'annual') => {
    if (path === 'checkout' && !checkout) return;
    setBusy(true);
    setError('');
    try {
      const response = await fetch(`${API_URL}/billing/${path}`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(plan ? { plan } : {}),
      });
      const payload = await response.json();
      if (!response.ok || !payload.success || typeof payload.url !== 'string')
        throw new Error(payload.error?.message || 'Não foi possível abrir a cobrança.');
      if (checkout) await Browser.open({ url: payload.url });
      else window.location.assign(payload.url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível abrir a cobrança.');
    } finally {
      setBusy(false);
    }
  };

  const active = data?.plan === 'PRO' || data?.plan === 'ADMIN' || data?.plan === 'ENTERPRISE';
  const failed = data?.status === 'past_due' || data?.status === 'unpaid';
  const pending = data?.status === 'incomplete' || data?.status === 'pending';
  const canceled = Boolean(data?.canceledAt) || data?.status === 'canceled';
  const periodEnded =
    !data?.currentPeriodEnd || new Date(data.currentPeriodEnd).getTime() <= Date.now();

  return (
    <section className="fp-subscriptions" aria-labelledby="subscriptions-title">
      <header className="fp-subscriptions__header">
        <h1 id="subscriptions-title">Assinaturas</h1>
        <p>Escolha o plano que acompanha o ritmo do seu negócio.</p>
      </header>
      {notice && (
        <p role="status" className="fp-subscriptions__notice">
          {notice}
        </p>
      )}
      {error && (
        <p role="alert" className="fp-subscriptions__alert">
          {error}
        </p>
      )}
      {loading ? (
        <div className="fp-subscriptions__loading">
          <Loader2 className="spin" size={22} /> Consultando seu plano…
        </div>
      ) : null}
      {!loading && active && !failed && !canceled ? (
        <section className="fp-subscriptions__state" aria-live="polite">
          <span className="fp-subscriptions__icon">
            <Crown size={24} />
          </span>
          <h2>Seu plano PRO está ativo</h2>
          <p>
            {data?.cancelAtPeriodEnd
              ? `O plano permanece disponível até ${date(data.currentPeriodEnd) || 'o fim do período atual'}.`
              : `Próxima renovação${date(data?.currentPeriodEnd || null) ? ` em ${date(data?.currentPeriodEnd || null)}` : ''}.`}
          </p>
          {checkout && data?.canCancel && (
            <button
              className="fp-subscriptions__button fp-subscriptions__button--secondary"
              disabled={busy}
              onClick={() => void go('portal')}
            >
              <ExternalLink size={16} /> Gerenciar assinatura
            </button>
          )}
        </section>
      ) : null}
      {!loading && (pending || returningFromCheckout) ? (
        <section className="fp-subscriptions__state">
          <h2>Estamos confirmando sua assinatura</h2>
          <p>Seu plano será atualizado assim que a confirmação chegar.</p>
          <button
            className="fp-subscriptions__button fp-subscriptions__button--secondary"
            onClick={() => void refresh()}
          >
            <RefreshCw size={16} /> Conferir novamente
          </button>
        </section>
      ) : null}
      {!loading && failed ? (
        <section className="fp-subscriptions__state fp-subscriptions__state--warning">
          <h2>Precisamos atualizar seu pagamento</h2>
          <p>
            Seus benefícios permanecem durante o período já pago. Atualize a forma de pagamento para
            manter o plano.
          </p>
          {checkout && (
            <button
              className="fp-subscriptions__button"
              disabled={busy}
              onClick={() => void go('portal')}
            >
              Atualizar pagamento
            </button>
          )}
        </section>
      ) : null}
      {!loading && data && (
        <section className="fp-subscriptions__usage" aria-label="Uso de clientes">
          <p className="fp-subscriptions__usage-count">
            {data.maxCustomers === null
              ? `${data.activeCustomerCount} clientes ativos`
              : `${data.activeCustomerCount} de ${data.maxCustomers} clientes`}
          </p>
          {data.maxCustomers !== null && (
            <>
              <div
                className="fp-subscriptions__usage-track"
                role="progressbar"
                aria-label="Clientes ativos usados"
                aria-valuemin={0}
                aria-valuemax={data.maxCustomers}
                aria-valuenow={Math.min(data.activeCustomerCount, data.maxCustomers)}
              >
                <span style={{ width: `${Math.min(100, (data.activeCustomerCount / data.maxCustomers) * 100)}%` }} />
              </div>
              {data.activeCustomerCount >= data.maxCustomers ? (
                <p className="fp-subscriptions__usage-warning" role="status">Você chegou ao limite de clientes do seu plano.</p>
              ) : data.activeCustomerCount >= Math.max(0, data.maxCustomers - 2) || data.activeCustomerCount / data.maxCustomers >= 0.8 ? (
                <p className="fp-subscriptions__usage-warning" role="status">Você está perto do limite de clientes do seu plano.</p>
              ) : null}
            </>
          )}
        </section>
      )}
      {!loading && canceled ? (
        <section className="fp-subscriptions__state">
          <h2>Seu plano foi cancelado</h2>
          <p>
            {data?.currentPeriodEnd
              ? `Você mantém acesso até ${date(data.currentPeriodEnd)}.`
              : 'Você pode voltar ao plano PRO quando quiser.'}
          </p>
        </section>
      ) : null}
      {!loading &&
      !pending &&
      !returningFromCheckout &&
      ((!active && !canceled) || (failed && periodEnded) || (canceled && periodEnded)) &&
      checkout ? (
        <section className="fp-subscriptions__plans" aria-label="Planos disponíveis">
          <article className="fp-subscriptions__plan">
            <h2>Grátis</h2>
            <p className="fp-subscriptions__price">{brl(0)}</p>
            <p>Para começar e organizar seus clientes.</p>
            <ul>
              <li>
                <Check size={16} /> Até 20 clientes
              </li>
              <li>
                <Check size={16} /> 15 eventos
              </li>
              <li>
                <Check size={16} /> Com anúncios
              </li>
            </ul>
            <span className="fp-subscriptions__current">Plano atual</span>
          </article>
          <article className="fp-subscriptions__plan fp-subscriptions__plan--featured">
            <span className="fp-subscriptions__badge">RECOMENDADO</span>
            <h2>PRO mensal</h2>
            <p className="fp-subscriptions__price">
              {data?.prices ? brl(data.prices.monthly) : '—'}
              <small> / mês</small>
            </p>
            <p>Flexibilidade mês a mês.</p>
            <ul>
              <li>
                <Check size={16} /> Até 500 clientes
              </li>
              <li>
                <Check size={16} /> Eventos ilimitados
              </li>
              <li>
                <Check size={16} /> Sem anúncios
              </li>
            </ul>
            <p className="fp-subscriptions__trial">
              10 dias grátis, depois{' '}
              {data?.prices ? `${brl(data.prices.monthly)}/mês` : 'cobrança mensal'}.
            </p>
            <button
              className="fp-subscriptions__button"
              disabled={busy || !data?.prices}
              onClick={() => void go('checkout', 'monthly')}
            >
              Começar 10 dias grátis
            </button>
          </article>
          <article className="fp-subscriptions__plan">
            <span className="fp-subscriptions__badge fp-subscriptions__badge--quiet">
              {data?.prices ? `ECONOMIZE ${data.prices.annualSavingsPercent}%` : 'PLANO ANUAL'}
            </span>
            <h2>PRO anual</h2>
            <p className="fp-subscriptions__price">
              {data?.prices ? brl(data.prices.annual) : '—'}
              <small> / ano</small>
            </p>
            <p>
              {data?.prices
                ? `Equivale a ${brl(data.prices.annual / 12)} por mês.`
                : 'Cobrança anual.'}
            </p>
            <ul>
              <li>
                <Check size={16} /> Até 500 clientes
              </li>
              <li>
                <Check size={16} /> Eventos ilimitados
              </li>
              <li>
                <Check size={16} /> Sem anúncios
              </li>
            </ul>
            <p className="fp-subscriptions__trial">
              10 dias grátis, depois{' '}
              {data?.prices ? `${brl(data.prices.annual)}/ano` : 'cobrança anual'}.
            </p>
            <button
              className="fp-subscriptions__button fp-subscriptions__button--secondary"
              disabled={busy || !data?.prices}
              onClick={() => void go('checkout', 'annual')}
            >
              Começar 10 dias grátis
            </button>
          </article>
        </section>
      ) : null}
      {!checkout && !loading && (
        <p className="fp-subscriptions__mobile-note">
          A compra e a gestão do plano estão disponíveis no site.
        </p>
      )}
      {busy && (
        <p className="fp-subscriptions__loading" role="status">
          <Loader2 className="spin" size={18} /> Abrindo com segurança…
        </p>
      )}
      <p className="fp-subscriptions__footnote">
        {checkout
          ? 'O teste dura 10 dias. Você pode cancelar a qualquer momento pelo portal de cobrança.'
          : 'Para comprar ou gerenciar seu plano, acesse o site.'}
      </p>
    </section>
  );
};

export default UpgradePlano;
