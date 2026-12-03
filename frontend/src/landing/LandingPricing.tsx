import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { fetchPublicPrices, type PriceState } from './prices';

const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

export function LandingPricing() {
  const [pricing, setPricing] = useState<PriceState>({ status: 'loading' });

  useEffect(() => {
    let mounted = true;
    void fetchPublicPrices().then((next) => {
      if (mounted) setPricing(next);
    });
    return () => {
      mounted = false;
    };
  }, []);

  const plans =
    pricing.status === 'available'
      ? [
          { name: 'Free', price: pricing.prices.free, period: '', cta: 'Criar conta' },
          {
            name: 'Pro mensal',
            price: pricing.prices.monthly,
            period: '/mês',
            cta: 'Começar com Pro mensal',
          },
          {
            name: 'Pro anual',
            price: pricing.prices.annual,
            period: '/ano',
            cta: 'Começar com Pro anual',
            recommended: true,
            savings: pricing.prices.annualSavingsPercent,
          },
        ]
      : [];

  return (
    <section
      className="pricing"
      id="precos"
      aria-labelledby="pricing-title"
      data-testid="landing-prices"
    >
      <h2 className="section-title" id="pricing-title">
        Planos e preços.
      </h2>
      {pricing.status === 'available' ? (
        <ul className="plan-list" aria-label="Planos disponíveis">
          {plans.map(({ name, price, period, cta, recommended, savings }) => (
            <li key={name} className={recommended ? 'plan plan-recommended' : 'plan'}>
              <div>
                <h3>
                  {name}
                  {recommended && <span> · Recomendado</span>}
                </h3>
                <p className="plan-price">
                  <strong>{brl.format(price)}</strong>
                  {period}
                </p>
                {!!savings && <p>{savings}% de economia sobre o mensal</p>}
              </div>
              <Link className="button" to="/cadastro">
                {cta}
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <div className="price-note">
          <p role="status">{pricing.status === 'loading' ? 'Carregando planos…' : 'Em breve'}</p>
          <Link className="text-link" to="/cadastro">
            Criar conta
          </Link>
        </div>
      )}
    </section>
  );
}
