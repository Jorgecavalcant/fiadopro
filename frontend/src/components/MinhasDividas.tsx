import React, { useEffect, useState } from 'react';
import { Wallet, MessageCircle, RefreshCw, ChevronRight } from 'lucide-react';
import { Counterpart, fetchCounterparts } from '../services/syncService';
import { normalizeWhatsAppPhone } from '../utils/credit';
import CounterpartDetail from './CounterpartDetail';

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
    <div className="p-4 max-w-2xl mx-auto">
      <section className="mb-5 rounded-2xl bg-[var(--fp-navy)] text-white p-5" aria-label="Resumo das dívidas">
        <p className="text-sm opacity-90">Total que devo</p>
        <p className="text-3xl font-bold mt-1">{formatCurrency(counterparts.reduce((sum, cp) => sum + Math.max(0, Number(cp.balance) || 0), 0))}</p>
      </section>
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-xl font-bold text-slate-800">Minhas dívidas</h2>
        <button
          onClick={() => void reload()}
          className="min-h-11 inline-flex items-center gap-2 px-3 rounded-lg hover:bg-slate-100 text-slate-700"
          aria-label="Atualizar dívidas"
        >
          <RefreshCw size={18} /> Atualizar
        </button>
      </div>

      {loading && <p className="text-slate-500 text-sm">Carregando…</p>}

      {!loading && counterparts.length === 0 && (
        <div className="text-center py-12 text-slate-400">
          <Wallet size={40} className="mx-auto mb-3" />
          <p>Você ainda não está vinculado como cliente de ninguém.</p>
          <p className="text-xs mt-2">
            Quando alguém cadastrar seu telefone ou e-mail, você verá aqui: o saldo (a partir dos
            lançamentos já aprovados) e as pendências aguardando sua aprovação.
          </p>
        </div>
      )}

      <div className="space-y-3">
        {counterparts.map((cp) => {
          const balance = Number(cp.balance);
          const devo = balance > 0;
          const wa = cp.owner_phone ? normalizeWhatsAppPhone(cp.owner_phone) : null;
          return (
            <div
              key={cp.customer_id}
              onClick={() => setSelected(cp)}
              className="bg-white rounded-xl shadow-sm border border-slate-100 p-4 cursor-pointer hover:border-[var(--fp-navy)] transition-colors"
            >
              <div className="flex justify-between items-center gap-3">
                <div>
                  <p className="font-semibold text-slate-800">{cp.owner_name}</p>
                  <p
                    className={`text-lg font-bold mt-1 ${devo ? 'text-red-600' : balance < 0 ? 'text-emerald-600' : 'text-slate-500'}`}
                  >
                    {devo
                      ? `Você deve ${formatCurrency(balance)}`
                      : balance < 0
                        ? `A receber ${formatCurrency(-balance)}`
                        : 'Em dia'}
                  </p>
                  {Number(cp.pending_count) > 0 && (
                    <p className="text-xs text-amber-600 mt-1">
                      {cp.pending_count} lançamento(s) aguardando sua aprovação
                    </p>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  {wa && (
                    <a
                      href={`https://wa.me/${wa}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={(e) => e.stopPropagation()}
                      className="flex items-center gap-1 text-emerald-600 bg-emerald-50 rounded-lg px-3 py-2 text-sm font-semibold"
                    >
                      <MessageCircle size={16} /> WhatsApp
                    </a>
                  )}
                  <ChevronRight size={18} className="text-slate-300" />
                </div>
              </div>
              {cp.owner_pix_key && (
                <p className="text-xs text-slate-400 mt-2">
                  PIX para pagamento:{' '}
                  <span className="font-mono text-slate-600">{cp.owner_pix_key}</span>
                </p>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
