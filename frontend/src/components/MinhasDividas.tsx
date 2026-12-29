import React, { useEffect, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { Browser } from '@capacitor/browser';
import { Wallet, MessageCircle, RefreshCw, ChevronRight } from 'lucide-react';
import { Counterpart, fetchCounterparts } from '../services/syncService';
import { normalizeWhatsAppPhone } from '../utils/credit';
import CounterpartDetail from './CounterpartDetail';
import { BalanceSummary } from './ui/BalanceSummary';
import { EmptyState } from './ui/EmptyState';
import { IconCircle } from './ui/IconCircle';

interface MinhasDividasProps {
  formatCurrency: (v: number) => string;
}

/**
 * Minha visão como CLIENTE de outros usuários: o que devo (saldo positivo)
 * ou tenho a receber (saldo negativo) por comerciante, só com lançamentos
 * confirmados.
 */
export default function MinhasDividas({ formatCurrency }: MinhasDividasProps) {
  const [counterparts, setCounterparts] = useState<Counterpart[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<Counterpart | null>(null);

  const reload = async () => {
    setLoading(true);
    const data = await fetchCounterparts();
    setCounterparts(data);
    // Mantém a seleção sincronizada com o saldo/contagens mais recentes
    if (selected) {
      const updated = data.find((c) => c.customer_id === selected.customer_id);
      setSelected(updated ?? null);
    }
    setLoading(false);
  };

  useEffect(() => {
    void reload();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (selected) {
    return (
      <CounterpartDetail
        counterpart={selected}
        formatCurrency={formatCurrency}
        onBack={() => setSelected(null)}
        onChanged={() => void reload()}
      />
    );
  }

  return (
    <section className="fp-balance-list fp-linked-debts">
      <header className="fp-view-intro">
        <h1 className="fp-view-title">Minhas dívidas</h1>
        <p className="fp-view-lead">Saldos nos cadastros vinculados à sua conta.</p>
      </header>
      <BalanceSummary
        label="Total que devo"
        amount={formatCurrency(
          counterparts.reduce((sum, cp) => sum + Math.max(0, Number(cp.balance) || 0), 0),
        )}
      />
      <div className="fp-card-head">
        <h2 className="fp-view-section-title">Seus vínculos</h2>
        <button
          type="button"
          className="fp-btn fp-btn-secondary"
          onClick={() => void reload()}
          aria-label="Atualizar dívidas"
        >
          <RefreshCw size={16} strokeWidth={1.5} aria-hidden="true" /> Atualizar
        </button>
      </div>
      {loading && (
        <p role="status" className="fp-view-lead">
          Carregando…
        </p>
      )}
      {!loading && counterparts.length === 0 && (
        <EmptyState
          icon={Wallet}
          text="Nenhum vínculo por aqui"
          description="Quando alguém cadastrar seu telefone ou e-mail, você verá aqui seu saldo e lançamentos aguardando aprovação."
        />
      )}
      {counterparts.length > 0 && (
        <div className="fp-list">
          {counterparts.map((counterpart) => {
            const balance = Number(counterpart.balance);
            const pending = Number(counterpart.pending_count);
            const whatsApp = counterpart.owner_phone
              ? normalizeWhatsAppPhone(counterpart.owner_phone)
              : null;
            const status = balance > 0 ? 'Você deve' : balance < 0 ? 'A receber' : 'Em dia';
            return (
              <article key={counterpart.customer_id} className="fp-linked-row">
                <button
                  type="button"
                  className="fp-list-row"
                  onClick={() => setSelected(counterpart)}
                >
                  <IconCircle icon={Wallet} />
                  <span className="fp-list-grow">
                    <strong>{counterpart.owner_name}</strong>
                    <span>
                      {pending > 0
                        ? `${pending} ${pending === 1 ? 'lançamento aguardando' : 'lançamentos aguardando'} aprovação`
                        : status}
                    </span>
                  </span>
                  {balance !== 0 && (
                    <span
                      className="fp-list-amt"
                      aria-label={`${status}: ${formatCurrency(Math.abs(balance))}`}
                    >
                      {formatCurrency(Math.abs(balance))}
                    </span>
                  )}
                  <ChevronRight
                    className="fp-chev"
                    size={16}
                    strokeWidth={1.5}
                    aria-hidden="true"
                  />
                </button>
                {whatsApp && (
                  <a
                    className="fp-text-link fp-linked-action"
                    href={`https://wa.me/${whatsApp}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(event) => { if (Capacitor.isNativePlatform()) { event.preventDefault(); void Browser.open({ url: `https://wa.me/${whatsApp}` }); } }}
                  >
                    <MessageCircle size={16} strokeWidth={1.5} aria-hidden="true" /> WhatsApp
                  </a>
                )}
                {counterpart.owner_pix_key && (
                  <p className="fp-linked-pix">Pix para pagamento: {counterpart.owner_pix_key}</p>
                )}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
