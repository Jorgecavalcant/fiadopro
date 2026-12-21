import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Download, Search, Paperclip, X } from 'lucide-react';
import {
  Counterpart,
  CounterpartTransaction,
  fetchCounterpartTransactions,
  createCounterpartPayment,
  cancelTransaction,
} from '../services/syncService';
import { amountFieldMessage, formatBrDate } from '../utils/formatBr';
import CurrencyInput from './CurrencyInput';
import SaveButton from './SaveButton';
import FullScreenModal from './FullScreenModal';

interface CounterpartDetailProps {
  counterpart: Counterpart;
  formatCurrency: (v: number) => string;
  onBack: () => void;
  onChanged: () => void;
}

const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024;

const STATUS_LABEL: Record<CounterpartTransaction['status'], { label: string; className: string }> =
  {
    CONFIRMED: { label: 'Confirmado', className: 'ok' },
    PENDING: { label: 'Aguardando aprovação', className: 'pending' },
    REJECTED: { label: 'Recusado', className: 'danger' },
    CANCELLED: { label: 'Cancelado', className: 'neutral' },
  };

const TYPE_LABEL: Record<CounterpartTransaction['type'], string> = {
  DEBT: 'Me devem',
  PAYMENT: 'Recebi',
  REFUND: 'Devolução',
  ABATIMENTO: 'Dinheiro a devolver',
};

export function counterpartTypeLabel(type: CounterpartTransaction['type'], debtorView: boolean): string {
  if (!debtorView) return TYPE_LABEL[type];
  if (type === 'DEBT') return 'Você deve';
  if (type === 'PAYMENT') return 'Paguei';
  if (type === 'REFUND') return 'Devolvido para você';
  return 'Abatimento';
}

export function visibleCounterpartTransactions(transactions: CounterpartTransaction[]): CounterpartTransaction[] {
  return transactions.filter((transaction) => transaction.status === 'CONFIRMED' || transaction.status === 'PENDING');
}

export function openCounterpartDebts(transactions: CounterpartTransaction[]): CounterpartTransaction[] {
  return transactions.filter((transaction) => transaction.type === 'DEBT'
    && (transaction.status === 'CONFIRMED' || transaction.status === 'PENDING')
    && !transaction.deleted_at);
}

export default function CounterpartDetail({
  counterpart,
  formatCurrency,
  onBack,
  onChanged,
}: CounterpartDetailProps) {
  const [transactions, setTransactions] = useState<CounterpartTransaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [isPayModalOpen, setIsPayModalOpen] = useState(false);

  const reload = async () => {
    setLoading(true);
    setTransactions(await fetchCounterpartTransactions(counterpart.customer_id));
    setLoading(false);
  };

  useEffect(() => {
    void reload();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [counterpart.customer_id]);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    const visibleTransactions = visibleCounterpartTransactions(transactions);
    if (!term) return visibleTransactions;
    return visibleTransactions.filter((t) => t.description.toLowerCase().includes(term));
  }, [transactions, search]);

  const openDebts = openCounterpartDebts(transactions);
  const rawBalance = Number(counterpart.balance);
  // Esta tela só aparece em Minhas dívidas. O histórico mantém a direção da
  // transação mesmo quando o saldo agregado chega a zero ou muda de sinal.

  const handleExport = () => {
    const blob = new Blob([JSON.stringify(transactions, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `lancamentos-${counterpart.owner_name.replace(/\s+/g, '-')}-${new Date().toISOString().split('T')[0]}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="p-4 max-w-2xl mx-auto">
      <div className="flex items-center gap-3 mb-4">
        <button onClick={onBack} className="p-2 rounded-lg hover:bg-slate-100 text-slate-500">
          <ArrowLeft size={20} />
        </button>
        <div className="flex-1">
          <h2 className="text-lg font-bold text-slate-800">{counterpart.owner_name}</h2>
          <p className="text-sm text-slate-500">
            {rawBalance > 0 ? 'Você deve' : rawBalance < 0 ? 'Me devem' : 'Saldo'}: <span className="font-bold">{formatCurrency(Math.abs(rawBalance))}</span>
          </p>
        </div>
        <button
          onClick={handleExport}
          className="p-2 rounded-lg hover:bg-slate-100 text-slate-500"
          title="Exportar"
        >
          <Download size={18} />
        </button>
      </div>

      <div className="flex gap-3 mb-4">
        <div className="flex-1 relative">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar lançamento..."
            className="w-full pl-9 pr-4 py-2.5 bg-slate-50 border-none rounded-xl text-sm font-medium outline-none"
          />
        </div>
        {counterpart.owner_closed ? (
          <p className="text-sm font-bold text-amber-700 self-center">conta encerrada</p>
        ) : (
          <button
            onClick={() => setIsPayModalOpen(true)}
            className="bg-emerald-600 text-white px-4 py-2.5 rounded-xl font-bold text-sm shadow-lg hover:bg-emerald-700 transition-all active:scale-95"
          >
            Realizar Pagamento
          </button>
        )}
      </div>

      {loading && <p className="text-slate-500 text-sm">Carregando…</p>}

      {!loading && filtered.length === 0 && (
        <p className="text-center text-slate-400 py-12">Nenhum lançamento encontrado.</p>
      )}

      <div className="space-y-2">
        {filtered.map((t) => {
          const status = STATUS_LABEL[t.status];
          return (
            <div key={t.id} className="bg-white rounded-xl shadow-sm border border-slate-100 p-4">
              <div className="flex justify-between items-start gap-3">
                <div>
                  <p className="font-semibold text-slate-800 text-sm">
                    {counterpartTypeLabel(t.type, true)}{t.description ? ` · ${t.description}` : ''}
                  </p>
                  <p className="text-xs text-slate-600 mt-1">
                    {counterpartTypeLabel(t.type, true)} · {formatBrDate(t.occurred_at)}
                  </p>
                </div>
                <div className="text-right">
                  <p className="font-bold text-slate-700">{formatCurrency(Number(t.amount))}</p>
                  <span className={`fp-status-pill ${status.className}`}>
                    {status.label}
                  </span>
                </div>
              </div>
              {counterpart.owner_closed && t.status === 'PENDING' && (
                <button
                  type="button"
                  className="mt-2 text-xs font-bold text-slate-600 underline"
                  onClick={() => {
                    void cancelTransaction(t.id).then((ok) => {
                      if (ok) void reload();
                    });
                  }}
                >
                  Cancelar pendente
                </button>
              )}
              {t.attachment && (
                <p className="text-xs text-slate-600 mt-2 flex items-center gap-1">
                  <Paperclip size={12} /> Comprovante anexado
                </p>
              )}
            </div>
          );
        })}
      </div>

      {isPayModalOpen && (
        <PaymentModal
          openDebts={openDebts}
          onClose={() => setIsPayModalOpen(false)}
          ownerName={counterpart.owner_name}
          onSubmit={async (payload) => {
            const ok = await createCounterpartPayment(counterpart.customer_id, payload);
            if (ok) {
              setIsPayModalOpen(false);
              await reload();
              onChanged();
            }
            return ok;
          }}
        />
      )}
    </div>
  );
}

interface PaymentModalProps {
  openDebts: CounterpartTransaction[];
  ownerName: string;
  onClose: () => void;
  onSubmit: (payload: {
    amount: number;
    description: string;
    payment_method: 'PIX' | 'CREDIT_CARD' | 'DEBIT_CARD' | 'COMPENSATION';
    attachment?: { data: string; mimeType: string; name: string } | null;
    applies_to_transaction_id: string | null;
  }) => Promise<boolean>;
}

function PaymentModal({ openDebts, ownerName, onClose, onSubmit }: PaymentModalProps) {
  const [amount, setAmount] = useState<number | null>(null);
  const [amountError, setAmountError] = useState('');
  const [description, setDescription] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<
    'PIX' | 'CREDIT_CARD' | 'DEBIT_CARD' | 'COMPENSATION'
  >('PIX');
  const [reference, setReference] = useState<string>('');
  const [attachment, setAttachment] = useState<{
    data: string;
    mimeType: string;
    name: string;
  } | null>(null);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > MAX_ATTACHMENT_BYTES) {
      setError('Comprovante muito grande (máx. 10MB).');
      return;
    }
    const reader = new FileReader();
    reader.onload = (ev) => {
      setAttachment({ data: ev.target?.result as string, mimeType: file.type, name: file.name });
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const nextAmountError = amountFieldMessage(amount);
    if (nextAmountError || amount == null) {
      setAmountError(nextAmountError || 'Informe um valor maior que zero');
      return;
    }
    setAmountError('');
    setError('');
    setSubmitting(true);
    const ok = await onSubmit({
      amount,
      description: description || 'Pagamento',
      payment_method: paymentMethod,
      attachment,
      applies_to_transaction_id: reference || null,
    });
    setSubmitting(false);
    if (!ok) setError('Não foi possível registrar o pagamento. Tente novamente.');
  };

  return (
    <FullScreenModal onClose={onClose}>
      <div
        className="fp-page-slide"
        style={{
          position: 'fixed',
          inset: 0,
          zIndex: 300,
          background: '#F8FAFF',
          display: 'flex',
          flexDirection: 'column',
        }}
      >
        {/* Header — mesmo padrão sticky colorido do modal de lançamento do dono */}
        <div
          style={{
            position: 'sticky',
            top: 0,
            zIndex: 10,
            display: 'flex',
            alignItems: 'center',
            gap: 12,
            padding: '0 16px',
            height: 60,
            flexShrink: 0,
            background: 'linear-gradient(135deg,#2E9D6F,#25835D)',
          }}
        >
          <button
            onClick={onClose}
            style={{
              width: 38,
              height: 38,
              borderRadius: 12,
              background: 'rgba(255,255,255,0.2)',
              border: 'none',
              cursor: 'pointer',
              color: 'white',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <X size={20} />
          </button>
          <p style={{ fontSize: 17, fontWeight: 900, color: 'white', margin: 0 }}>
            Realizar Pagamento
          </p>
        </div>

        <div style={{ flex: 1, overflowY: 'auto' }}>
          <div style={{ maxWidth: 520, margin: '0 auto', padding: '24px 16px' }}>
            <form noValidate onSubmit={handleSubmit} className="space-y-6">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-2">
                  Valor (R$)
                </label>
                <CurrencyInput
                  aria-label="Valor"
                  value={amount}
                  autoFocus
                  onChange={(next) => {
                    setAmount(next);
                    if (amountError) setAmountError('');
                  }}
                  className="w-full px-5 py-4 bg-white border-2 border-[var(--fp-divider)] rounded-t42md text-4xl font-bold focus:border-[var(--fp-brand)]"
                />
                {amountError ? (
                  <p role="alert" className="text-sm font-bold text-red-600 mt-2">
                    {amountError}
                  </p>
                ) : null}
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-2">
                  Descrição
                </label>
                <input
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Ex: Pagamento via Pix"
                  className="w-full px-5 py-4 bg-white border-2 border-[var(--fp-divider)] rounded-t42md font-bold focus:border-[var(--fp-brand)]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-2">
                  Referente a
                </label>
                <select
                  value={reference}
                  onChange={(e) => setReference(e.target.value)}
                  className="w-full px-5 py-3 bg-white border-2 border-[var(--fp-divider)] rounded-t42md font-bold focus:border-[var(--fp-brand)]"
                >
                  <option value="">Pagamento avulso (contra o saldo total)</option>
                  {openDebts.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.description || 'Dívida'} — {formatBrDate(d.occurred_at)}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-2">
                  Forma de Pagamento
                </label>
                <select
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value as typeof paymentMethod)}
                  className="w-full px-5 py-3 bg-white border-2 border-[var(--fp-divider)] rounded-t42md font-bold focus:border-[var(--fp-brand)]"
                >
                  <option value="PIX">Pix</option>
                  <option value="CREDIT_CARD">Cartão Crédito</option>
                  <option value="DEBIT_CARD">Cartão Débito</option>
                  <option value="COMPENSATION">Compensação</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-2">
                  Comprovante (opcional)
                </label>
                <label className="flex items-center gap-2 bg-white border-2 border-dashed border-[var(--fp-divider)] text-slate-600 px-5 py-3 rounded-t42md font-bold text-sm cursor-pointer hover:border-[var(--fp-brand)] hover:text-[var(--fp-brand)] transition-all w-fit">
                  <Paperclip size={16} /> {attachment ? attachment.name : 'Anexar comprovante'}
                  <input
                    type="file"
                    accept="image/*,application/pdf"
                    className="hidden"
                    onChange={handleFile}
                  />
                </label>
              </div>

              {error && <p className="text-sm font-bold text-red-600">{error}</p>}

              <SaveButton
                saving={submitting}
                label="Enviar Pagamento"
                style={{
                  width: '100%',
                  padding: '16px',
                  borderRadius: 14,
                  border: 'none',
                  cursor: submitting ? 'not-allowed' : 'pointer',
                  fontWeight: 800,
                  fontSize: 16,
                  color: 'white',
                  background: 'linear-gradient(135deg,#2E9D6F,#25835D)',
                  boxShadow: '0 8px 24px rgba(16,22,47,0.18)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 8,
                  opacity: submitting ? 0.6 : 1,
                }}
              />
              <p className="text-xs text-fp-small text-center">
                {ownerName} será notificado e precisa aprovar este pagamento.
              </p>
            </form>
          </div>
        </div>
      </div>
    </FullScreenModal>
  );
}
