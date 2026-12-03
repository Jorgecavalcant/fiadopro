import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { fetchPublicPrices, type PriceState } from '../landing/prices';

/** Integration stub; the landing design replaces this component. */
export default function LandingPage() {
  const [pricing, setPricing] = useState<PriceState>({ status: 'loading' });
  useEffect(() => { void fetchPublicPrices().then(setPricing); }, []);
  const brl = (amount: number) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(amount);
  return <main data-testid="landing">
    <Link to="/" aria-label="Fiado Pro — início">Fiado Pro</Link>
    <nav><Link to="/entrar">Entrar</Link></nav>
    <h1>Fiado Pro</h1>
    <section aria-label="Planos" data-testid="landing-prices">
      {pricing.status === 'loading' ? 'Carregando planos…' : pricing.status === 'unavailable' ? 'Preços em breve' : <>
        <p>Free: {brl(pricing.prices.free)}</p>
        <p>Pro mensal: {brl(pricing.prices.monthly)}/mês</p>
        <p>Pro anual: {brl(pricing.prices.annual)}/ano</p>
      </>}
    </section>
    <Link to="/cadastro">Criar conta</Link>
  </main>;
}
