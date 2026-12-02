import React, { useState, useEffect, useMemo, useCallback, useRef, useReducer } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Plus,
  Search,
  ChevronRight,
  ArrowUpRight,
  ArrowDownLeft,
  UserPlus,
  History,
  Sparkles,
  CheckCircle2,
  Phone,
  Trash2,
  Users,
  TrendingUp,
  Receipt,
  ArrowLeft,
  Share2,
  Wallet,
  XCircle,
  Edit3,
  FileText,
  Printer,
  CheckCircle,
  Loader2,
  RefreshCcw,
  Filter,
  Upload,
  ClipboardList,
  Camera,
  Undo2,
} from 'lucide-react';
import {
  AppView,
  Customer,
  Transaction,
  CustomerWithBalance,
  TransactionType,
  Language,
  User,
  BillEvent,
  BillItem,
  Participant,
  PaymentMethod,
  CustomerNote,
  Debt,
  AuditEntry,
  PlanType,
  SubscriptionPlan,
  OwnerExpense,
  UserCredentials,
} from './types';
import Layout from './components/Layout';
import TransactionDetailView from './components/TransactionDetailView';
import AdminPanel from './components/AdminPanel';
import { adminPanelFor } from './utils/adminAccess';
import FullScreenModal from './components/FullScreenModal';
import { requestAccountDeletion, requestImmediateAccountDeletion } from './utils/deleteAccountFlow';
import {
  getFinancialAdvice,
  getGeneralBusinessAdvice,
  extractItemsFromInvoice,
} from './services/aiService';
import { translations, Translation } from './translations';
import HelpView from './components/HelpView';
import { MenuView } from './components/MenuView';
import UpgradePlano from './components/UpgradePlano';
import { MinhaConta } from './components/MinhaConta';
import { StatementView } from './components/StatementView';
import { AppDialog } from './components/ui/AppDialog';
import { HomePanel } from './components/HomePanel';
import { CompleteSignupGate, needsPhoneCompletion } from './components/CompleteSignupGate';
import { skipFullscreenThisSession } from './components/HomeAds';
import { CustomerIdentity } from './components/CustomerIdentity';
import CustomerInvitePanel from './components/CustomerInvitePanel';
import { EmptyState } from './components/ui/EmptyState';
import { PageHeader } from './components/ui/PageHeader';
import { IconCircle } from './components/ui/IconCircle';
import { Chip } from './components/ui/Chip';
import { LedgerTitle } from './components/ui/LedgerTitle';
import { ledgerDueText } from './components/ui/ledgerDue';
import { Switch } from './components/ui/Switch';
import { esc } from './utils/escapeHtml';
import { cumulativeThrough, periodRange, periodToReceive, sumConfirmed, sumConfirmedPaymentsByCustomer, type PeriodPreset } from './utils/ledgerPeriod';
import { showQuickActions } from './utils/quickActions';
import { persistCache } from './utils/persistCache';
import { formatPhoneDisplay } from './utils/formatPhoneDisplay';
import { SplitItemNameInput, SplitItemPriceInput, SplitItemQuantityInput } from './components/SplitItemFields';
import { attentionItems } from './utils/attention';
import CurrencyInput from './components/CurrencyInput';
import BrDateField from './components/BrDateField';
import SaveButton from './components/SaveButton';
import {
  balanceDirection,
  counterpartBalanceDirection,
  CreditBalanceNotice,
  CurrentBalanceBanner,
  WholeBalanceButton,
} from './components/BalancePanels';
import ReceivablesListView from './components/ReceivablesListView';
import ReceivedPaymentsListView from './components/ReceivedPaymentsListView';
import CustomersListView from './components/CustomersListView';
import OverdueCustomersListView from './components/OverdueCustomersListView';
import { SplashScreen } from '@capacitor/splash-screen';
import { StatusBar, Style } from '@capacitor/status-bar';
import { Network } from '@capacitor/network';
import { App as CapacitorApp } from '@capacitor/app';
import { Keyboard } from '@capacitor/keyboard';
import { PushNotifications } from '@capacitor/push-notifications';
import { hapticMedium, hapticSuccess } from './utils/haptics';
import { showToast } from './utils/toast';
import { confirmDialog } from './utils/confirmDialog';
import { filterOwnerExpenses, type ExpensePeriod } from './utils/ownerExpenses';
import { matchesCustomerSearch, normalizeCustomerSearch } from './utils/customerSearch';
import { customerNameError as validateCustomerName, customerPhoneError } from './utils/customerFormValidation';
import { initialInvoiceReviewState, invoiceReviewReducer } from './utils/invoiceReview';
import { mapAuthUser } from './services/sessionUser';
import { clearLogoutIntent, fetchCurrentSession, getSessionGateState, hasLogoutIntent, logoutSession, markLogoutIntent } from './services/authSession';
import { createEvent, updateEvent, deleteEvent, isDefinitiveEventError, isValidBillEvent, loadUserEvents, migrateUserEvents, readPendingEvents, savePendingEvents, clearPendingEvents, shouldCreateEvent } from './services/eventsService';
import { canShowCheckout } from './utils/androidStore';
import {
  DuplicateCustomerNotice,
  normalizeCustomerPhone,
} from './components/DuplicateCustomerNotice';
import { showsFullscreenAd } from './utils/planPrice';
import InboxAprovacoes from './components/InboxAprovacoes';
import MinhasDividas from './components/MinhasDividas';
import AccountClosedConfirm from './components/AccountClosedConfirm';
import { AttachmentViewer, AttachmentFile } from './components/AttachmentViewer';
import {
  bootstrapSync,
  schedulePush,
  resetSyncState,
  fetchInbox,
  resendTransaction,
  cancelTransaction,
  saveCustomerToServer,
  updateCustomerActiveStatus,
  confirmSplitAtomically,
} from './services/syncService';
import {
  STORAGE_KEY,
  clearBusinessLocalCache,
  isStoredUserMismatch,
  readStoredUserIdentity,
} from './services/localBusinessCache';
import {
  calculateScore,
  balanceSign,
  computeRawBalance,
  buildChargeMessage,
  buildWhatsAppUrl,
} from './utils/credit';
import { getScoreCategory } from './utils/scoreCategory';
import { isOverdueDebt, summarizeOverdue } from './utils/overdue';
import {
  canSelectSplitParticipant,
  hasValidSplitParticipants,
  findSplitCustomerId,
  computeItemPrice,
  getItemQuantity,
  getItemUnitPrice,
  planEventSplitRecords,
} from './utils/billSplit';
import {
  amountFieldMessage,
  brDateInputToTimestamp,
  descriptionFieldMessage,
  formatBrDate,
  formatBrDateTime,
  timestampToIsoDate,
} from './utils/formatBr';
import { pastZeroPrompt } from './utils/launchBalance';
import { captureTransactionFormData } from './utils/transactionForm';
import { summarizeInstallmentGroup } from './utils/installments';

function balanceBeforeEdit(rawBalance: number, edited: Transaction | null): number {
  if (!edited || edited.status !== 'CONFIRMED' || edited.deletedAt) return rawBalance;
  const cents = Math.round(rawBalance * 100);
  const amount = Math.round(edited.amount * 100);
  return (cents - balanceSign(edited.type) * amount) / 100;
}

const API_URL = import.meta.env.VITE_API_URL || 'https://www.fiadopro.com.br/api';
// JWT gerenciado via httpOnly cookie
const GOOGLE_CLIENT_ID = '488168583801-r8pvtmis98qq12bonh2h1pkrp0rmt2v5.apps.googleusercontent.com';

const generateId = (): string => crypto.randomUUID();

// Password hashing — PBKDF2 with per-user random salt (100 000 iterations, SHA-256)
// Plan definitions
const PLANS: Record<PlanType, SubscriptionPlan> = {
  FREE: {
    type: 'FREE',
    maxCustomers: 20,
    maxEvents: 15,
    maxParticipantsPerEvent: 20,
    hasAI: false,
    hasAds: false,
    monthlyPrice: 0,
  },
  PRO: {
    type: 'PRO',
    maxCustomers: 500,
    maxEvents: Infinity,
    maxParticipantsPerEvent: 500,
    hasAI: true,
    hasAds: false,
    monthlyPrice: null,
  },
  ENTERPRISE: {
    type: 'ENTERPRISE',
    maxCustomers: Infinity,
    maxEvents: Infinity,
    maxParticipantsPerEvent: 500,
    hasAI: true,
    hasAds: false,
    monthlyPrice: null,
  },
};

// AdBanner component
const AdBanner = ({ onUpgrade, t }: { onUpgrade: () => void; t: any }) => (
  <div className="w-full bg-amber-50 border-b border-amber-200 flex items-center justify-center h-10 text-xs text-amber-700 font-medium shrink-0 px-4 gap-3">
    <span className="bg-amber-200 px-2 py-0.5 rounded text-xs font-bold uppercase tracking-wider">
      Anúncio
    </span>
    <span className="hidden sm:inline">{t.adBannerText}</span>
    {canShowCheckout() && (
      <button
        onClick={onUpgrade}
        className="text-[var(--fp-navy)] font-bold hover:underline whitespace-nowrap"
      >
        {t.subscribePro}
      </button>
    )}
  </div>
);

// MyExpensesView component
const MyExpensesView = ({
  ownerExpenses,
  setOwnerExpenses,
  formatCurrency,
  t,
}: {
  ownerExpenses: OwnerExpense[];
  setOwnerExpenses: React.Dispatch<React.SetStateAction<OwnerExpense[]>>;
  formatCurrency: (v: number) => string;
  t: any;
}) => {
  const [period, setPeriod] = useState<ExpensePeriod>('month');
  const [customStart, setCustomStart] = useState('');
  const [customEnd, setCustomEnd] = useState('');
  const periodExpenses = filterOwnerExpenses(ownerExpenses, period, new Date(), customStart, customEnd);
  const pending = periodExpenses.filter((e) => !e.isPaid);
  const paid = periodExpenses.filter((e) => e.isPaid);
  return (
    <div className="space-y-6 animate-in fade-in duration-500">
      <div className="flex items-center justify-between">
        <h2 className="text-2xl font-bold text-slate-900">{t.myExpenses}</h2>
        <span className="text-sm font-bold text-slate-400">
          {ownerExpenses.length} despesa{ownerExpenses.length !== 1 ? 's' : ''}
        </span>
      </div>
      <section className="rounded-2xl bg-[var(--fp-navy)] text-white p-5" aria-label="Resumo do período">
        <label htmlFor="expense-period" className="block text-sm opacity-90">Período</label>
        <select id="expense-period" value={period} onChange={(event) => setPeriod(event.target.value as ExpensePeriod)} className="mt-2 min-h-11 rounded-lg px-3 text-slate-900">
          <option value="month">Este mês</option><option value="previous">Mês anterior</option><option value="custom">Personalizado</option>
        </select>
        {period === 'custom' && <div className="mt-3 flex flex-wrap gap-3"><label>De <input aria-label="Data inicial" type="date" value={customStart} onChange={(event) => setCustomStart(event.target.value)} className="min-h-11 rounded px-2 text-slate-900" /></label><label>Até <input aria-label="Data final" type="date" value={customEnd} onChange={(event) => setCustomEnd(event.target.value)} className="min-h-11 rounded px-2 text-slate-900" /></label></div>}
        <p className="mt-4 text-sm">Total do período</p><p className="text-3xl font-bold">{formatCurrency(periodExpenses.reduce((sum, expense) => sum + Number(expense.amount || 0), 0))}</p>
      </section>
      {pending.length > 0 && (
        <div className="space-y-3">
          <h3 className="text-xs font-bold uppercase tracking-widest text-slate-400">
            {t.ownerExpensePending}
          </h3>
          {pending.map((exp) => (
            <div
              key={exp.id}
              className="bg-white p-6 rounded-3xl border border-amber-200 shadow-sm flex items-center justify-between gap-4"
            >
              <div className="flex-1 min-w-0">
                <p className="font-bold text-slate-900 truncate">{exp.description}</p>
                <p className="text-xs text-slate-400 font-bold mt-1">
                  {exp.eventName} · {formatBrDate(exp.date)}
                </p>
              </div>
              <div className="text-right shrink-0">
                <p className="text-xl font-bold text-red-600">{formatCurrency(exp.amount)}</p>
                <button
                  onClick={async () => {
                    if (
                      await confirmDialog(
                        `Confirmar pagamento de ${formatCurrency(exp.amount)} para ${exp.eventName}?`,
                      )
                    ) {
                      setOwnerExpenses((prev) =>
                        prev.map((e) =>
                          e.id === exp.id ? { ...e, isPaid: true, paidAt: Date.now() } : e,
                        ),
                      );
                    }
                  }}
                  className="mt-2 px-4 py-2 bg-green-600 text-white text-xs font-bold rounded-xl hover:bg-green-700 transition-all"
                >
                  {t.payNow}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
      {paid.length > 0 && (
        <div className="space-y-3">
          <h3 className="text-xs font-bold uppercase tracking-widest text-slate-400">
            {t.ownerExpensePaid}
          </h3>
          {paid.map((exp) => (
            <div
              key={exp.id}
              className="bg-slate-50 p-6 rounded-3xl border border-slate-100 flex items-center justify-between gap-4 opacity-70"
            >
              <div className="flex-1 min-w-0">
                <p className="font-bold text-slate-700 truncate">{exp.description}</p>
                <p className="text-xs text-slate-400 font-bold mt-1">
                  {exp.eventName} · {formatBrDate(exp.date)}
                </p>
              </div>
              <div className="text-right shrink-0">
                <p className="text-lg font-bold text-slate-400">{formatCurrency(exp.amount)}</p>
                <p className="text-xs text-green-600 font-bold mt-1">✓ {t.ownerExpensePaid}</p>
              </div>
            </div>
          ))}
        </div>
      )}
      {ownerExpenses.length === 0 && (
        <div className="py-20 text-center text-slate-400">
          <Receipt className="w-12 h-12 mx-auto mb-4 opacity-30" />
          <p className="font-bold">Nenhuma despesa pessoal registrada.</p>
          <p className="text-sm mt-1">
            Participe de um evento de divisão de conta para ver sua parte aqui.
          </p>
        </div>
      )}
    </div>
  );
};

// --- Sub-components ---

const DashboardView = ({
  stats,
  formatCurrency,
  setActiveView,
  isPro,
  adPlan,
  flowOpen,
  userName,
  customersWithBalance,
  transactions,
  onNewDebt,
  onReceive,
  onNewCustomer,
  onOpenCustomer,
  onUpgrade,
  canUpgrade,
  language,
  onLanguage,
  notificationCount = 0,
  onNotifications,
}: any) => {
  const month = sumConfirmed(transactions || [], periodRange('month', Date.now()));
  const receivedTotal = sumConfirmed(transactions || []).payment;
  const monthName = new Intl.DateTimeFormat('pt-BR', { month: 'long', timeZone: 'America/Sao_Paulo' }).format(new Date());
  const label = monthName.charAt(0).toUpperCase() + monthName.slice(1);

  return (
    <HomePanel
      userName={userName}
      initial={userName}
      formatCurrency={formatCurrency}
      receivable={stats.totalReceivable || 0}
      receivedTotal={receivedTotal}
      overdue={stats.totalOverdue || 0}
      activeDebtors={stats.activeDebtors || 0}
      onNewDebt={onNewDebt}
      onReceive={onReceive}
      onSplit={() => setActiveView(AppView.SPLIT_BILL)}
      onNewCustomer={onNewCustomer}
      onReceivable={() => setActiveView(AppView.RECEIVABLES_LIST)}
      onReceived={() => setActiveView(AppView.RECEIVED_LIST)}
      onOverdue={() => setActiveView(AppView.OVERDUE_LIST)}
      onStatement={() => setActiveView(AppView.STATEMENT)}
      onOpenCustomer={onOpenCustomer}
      onSeeAll={() => setActiveView(AppView.CUSTOMERS)}
      onAvatar={() => setActiveView(AppView.PROFILE)}
      onLanguage={onLanguage}
      language={language}
      isPro={isPro}
      adPlan={adPlan}
      flowOpen={flowOpen}
      canUpgrade={canUpgrade}
      onUpgrade={onUpgrade}
      attention={attentionItems(customersWithBalance || [], transactions || [])}
      monthLabel={label}
      launched={month.debt}
      received={month.payment}
      stillToReceive={periodToReceive(month)}
      evolution={stats.evolutionData || []}
      notificationCount={notificationCount}
      onNotifications={onNotifications}
    />
  );
};

type RankingType =
  | 'maiores_devedores'
  | 'maiores_pagadores'
  | 'mais_dias_atraso'
  | 'maior_saldo_atraso'
  | 'menor_score'
  | 'maior_score';

const CustomerManagementView = ({
  customersWithBalance,
  transactions,
  navigateToCustomer,
  formatCurrency,
  t,
}: {
  customersWithBalance: any[];
  transactions: any[];
  navigateToCustomer: (id: string) => void;
  formatCurrency: (v: number) => string;
  t: Translation;
}) => {
  const [activeTab, setActiveTab] = React.useState<'todos' | RankingType>('todos');
  const [search, setSearch] = React.useState('');

  const computed = React.useMemo(() => {
    const paidTotals: Record<string, number> = {};
    const txCount: Record<string, number> = {};
    const oldestDueDates: Record<string, number> = {};
    transactions.forEach((tx: any) => {
      if (tx.status !== 'CONFIRMED' || tx.deletedAt) return;
      txCount[tx.customerId] = (txCount[tx.customerId] || 0) + 1;
      if (tx.type === 'PAYMENT')
        paidTotals[tx.customerId] = (paidTotals[tx.customerId] || 0) + tx.amount;
      if (tx.type === 'DEBT' && tx.dueDate) {
        if (!oldestDueDates[tx.customerId] || tx.dueDate < oldestDueDates[tx.customerId]) {
          oldestDueDates[tx.customerId] = tx.dueDate;
        }
      }
    });
    return { paidTotals, txCount, oldestDueDates };
  }, [transactions]);

  const stats = React.useMemo(
    () => ({
      total: customersWithBalance.length,
      withDebt: customersWithBalance.filter((c) => c.rawBalance > 0).length,
      overdue: summarizeOverdue(transactions, customersWithBalance).count,
      creditBalance: customersWithBalance.filter((c) => c.rawBalance < 0).length,
      avgScore: customersWithBalance.length
        ? Math.round(
            customersWithBalance.reduce((s, c) => s + (c.score ?? 500), 0) /
              customersWithBalance.length,
          )
        : 0,
      totalReceivable: customersWithBalance.reduce((s, c) => s + Math.max(0, c.rawBalance), 0),
    }),
    [customersWithBalance, transactions],
  );

  const rankingLists = React.useMemo(
    () => ({
      maiores_devedores: [...customersWithBalance]
        .filter((c) => c.rawBalance > 0)
        .sort((a, b) => b.rawBalance - a.rawBalance)
        .slice(0, 10),
      maiores_pagadores: [...customersWithBalance]
        .filter((c) => (computed.paidTotals[c.id] || 0) > 0)
        .sort((a, b) => (computed.paidTotals[b.id] || 0) - (computed.paidTotals[a.id] || 0))
        .slice(0, 10),
      mais_dias_atraso: [...customersWithBalance]
        .filter((c) => c.isOverdue && computed.oldestDueDates[c.id])
        .sort((a, b) => (computed.oldestDueDates[a.id] || 0) - (computed.oldestDueDates[b.id] || 0))
        .slice(0, 10),
      maior_saldo_atraso: [...customersWithBalance]
        .filter((c) => c.isOverdue)
        .sort((a, b) => b.rawBalance - a.rawBalance)
        .slice(0, 10),
      menor_score: [...customersWithBalance]
        .sort((a, b) => (a.score ?? 500) - (b.score ?? 500))
        .slice(0, 10),
      maior_score: [...customersWithBalance]
        .sort((a, b) => (b.score ?? 500) - (a.score ?? 500))
        .slice(0, 10),
    }),
    [customersWithBalance, computed],
  );

  const allFiltered = React.useMemo(
    () => {
      return customersWithBalance.filter((customer) => matchesCustomerSearch(customer, search));
    },
    [customersWithBalance, search],
  );

  const tabs: { id: 'todos' | RankingType; label: string; badge?: number }[] = [
    { id: 'todos', label: 'Todos os clientes', badge: customersWithBalance.length },
    {
      id: 'maiores_devedores',
      label: 'Maiores Devedores',
      badge: rankingLists.maiores_devedores.length,
    },
    {
      id: 'maiores_pagadores',
      label: 'Maiores Pagadores',
      badge: rankingLists.maiores_pagadores.length,
    },
    { id: 'mais_dias_atraso', label: 'Em Atraso', badge: rankingLists.mais_dias_atraso.length },
    { id: 'menor_score', label: 'Menor pontualidade' },
    { id: 'maior_score', label: 'Maior pontualidade' },
  ];

  const getRankingMetric = (c: any) => {
    if (activeTab === 'maiores_devedores')
      return { label: 'Deve', value: formatCurrency(c.rawBalance), color: '#B42318' };
    if (activeTab === 'maiores_pagadores')
      return {
        label: 'Pagou',
        value: formatCurrency(computed.paidTotals[c.id] || 0),
        color: '#067647',
      };
    if (activeTab === 'mais_dias_atraso') {
      const days = computed.oldestDueDates[c.id]
        ? Math.floor((Date.now() - computed.oldestDueDates[c.id]) / 86400000)
        : 0;
      return { label: 'Dias', value: `${days}d`, color: '#B54708' };
    }
    if (activeTab === 'maior_saldo_atraso')
      return { label: 'Atraso', value: formatCurrency(c.rawBalance), color: '#B42318' };
    const score = c.score ?? 500;
    return {
      label: 'Score',
      value: String(score),
      color: getScoreCategory(score).hex,
    };
  };

  const scoreBar = (score: number) => {
    const pct = Math.round(score / 10);
    const category = getScoreCategory(score);
    const color = category.hex;
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        <div
          style={{
            height: 6,
            background: '#F1F5F9',
            borderRadius: 99,
            overflow: 'hidden',
          }}
        >
          <div
            style={{
              width: `${pct}%`,
              height: '100%',
              background: color,
              borderRadius: 99,
              transition: 'width 600ms',
            }}
          />
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, fontSize: 12, lineHeight: 1.3 }}>
          <span style={{ fontWeight: 800, color }}>{score}</span>
          <span style={{ fontWeight: 700, color }}>{category.label}</span>
        </div>
      </div>
    );
  };

  const statusBadge = (c: any) => {
    if (c.isOverdue)
      return (
        <span
          style={{
            fontSize: 12,
            fontWeight: 800,
            background: '#FEE4E2',
            color: '#B42318',
            padding: '2px 8px',
            borderRadius: 99,
          }}
        >
          Em Atraso
        </span>
      );
    if (c.rawBalance < 0)
      return (
        <span
          style={{
            fontSize: 12,
            fontWeight: 800,
            background: '#D1FADF',
            color: '#067647',
            padding: '2px 8px',
            borderRadius: 99,
          }}
        >
          Você deve
        </span>
      );
    if (c.rawBalance > 0)
      return (
        <span
          style={{
            fontSize: 12,
            fontWeight: 800,
            background: '#FEF0C7',
            color: '#B54708',
            padding: '2px 8px',
            borderRadius: 99,
          }}
        >
          Devedor
        </span>
      );
    return (
      <span
        style={{
          fontSize: 12,
          fontWeight: 800,
          background: '#F1F5F9',
          color: '#64748B',
          padding: '2px 8px',
          borderRadius: 99,
        }}
      >
        Quitado
      </span>
    );
  };

  const currentRankingList =
    activeTab !== 'todos' ? rankingLists[activeTab as RankingType] || [] : [];

  return (
    <div
      style={{ display: 'flex', flexDirection: 'column', gap: 20 }}
      className="animate-in fade-in slide-in-from-bottom-2 duration-200"
    >
      <header>
        <h1 style={{ margin: 0, fontSize: 22, fontWeight: 700, color: '#141820' }}>Gestão de clientes</h1>
        <p style={{ margin: '4px 0 0', fontSize: 14, color: 'var(--fp-muted)' }}>Acompanhe saldos, atrasos e pontualidade em um só lugar.</p>
      </header>
      {/* Stats row */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))',
          gap: 12,
        }}
      >
        {[
          { label: 'Clientes', value: stats.total, color: '#2B2F77', bg: '#ECEDF7' },
          {
            label: 'A Receber',
            value: formatCurrency(stats.totalReceivable),
            color: '#B42318',
            bg: '#FEF2F2',
          },
          { label: 'Em Atraso', value: stats.overdue, color: '#B54708', bg: '#FEF0C7' },
          {
            label: 'Score Médio',
            value: stats.avgScore,
            color: stats.avgScore >= 700 ? '#067647' : '#B54708',
            bg: stats.avgScore >= 700 ? '#D1FADF' : '#FEF0C7',
          },
        ].map((s) => (
          <div key={s.label} style={{ background: s.bg, borderRadius: 20, padding: '16px 20px' }}>
            <p
              style={{
                fontSize: 12,
                fontWeight: 800,
                color: s.color,
                letterSpacing: '0.08em',
                textTransform: 'uppercase',
                marginBottom: 4,
              }}
            >
              {s.label}
            </p>
            <p style={{ fontSize: 22, fontWeight: 900, color: s.color }}>{s.value}</p>
          </div>
        ))}
      </div>

      {/* Tabs */}
      <div role="tablist" aria-label="Gestão de clientes" style={{ display: 'flex', gap: 8, overflowX: 'auto', paddingBottom: 4 }}>
        {tabs.map((tab) => (
          <button
            key={tab.id}
            role="tab"
            aria-selected={activeTab === tab.id}
            onClick={() => setActiveTab(tab.id)}
            style={{
              flexShrink: 0,
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              padding: '8px 16px',
              borderRadius: 14,
              border: 'none',
              cursor: 'pointer',
              fontWeight: 800,
              fontSize: 13,
              background: activeTab === tab.id ? 'var(--fp-navy)' : 'white',
              color: activeTab === tab.id ? 'white' : '#475569',
              boxShadow:
                activeTab === tab.id
                  ? '0 4px 12px rgba(43,47,119,0.18)'
                  : '0 1px 3px rgba(0,0,0,0.06)',
              transition: 'all 150ms',
            }}
          >
            {tab.label}
            {tab.badge !== undefined && tab.badge > 0 && (
              <span
                style={{
                  minWidth: 20,
                  height: 20,
                  borderRadius: 99,
                  fontSize: 12,
                  fontWeight: 900,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  padding: '0 5px',
                  background: activeTab === tab.id ? 'rgba(255,255,255,0.25)' : 'var(--fp-navy-soft)',
                  color: activeTab === tab.id ? 'white' : 'var(--fp-navy)',
                }}
              >
                {tab.badge}
              </span>
            )}
          </button>
        ))}
      </div>
      {activeTab !== 'todos' && <p role="note" className="text-sm text-slate-600">{t.rankingExplanation}</p>}

      {/* TODOS: full customer table */}
      {activeTab === 'todos' && (
        <>
          <div style={{ position: 'relative' }}>
            <Search
              style={{
                position: 'absolute',
                left: 14,
                top: '50%',
                transform: 'translateY(-50%)',
                width: 16,
                height: 16,
                color: 'var(--fp-text-muted)',
              }}
            />
            <input
              type="text"
              placeholder="Buscar por nome ou telefone..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              style={{
                width: '100%',
                paddingLeft: 40,
                paddingRight: 16,
                paddingTop: 12,
                paddingBottom: 12,
                background: 'white',
                border: '1px solid #E2E8F0',
                borderRadius: 14,
                fontWeight: 600,
                fontSize: 14,
                outline: 'none',
                boxSizing: 'border-box',
              }}
            />
          </div>
          {allFiltered.length === 0 ? (
            <div
              style={{
                textAlign: 'center',
                padding: '60px 0',
                background: 'white',
                borderRadius: 24,
                border: '1px solid #F1F5F9',
              }}
            >
              <Users style={{ width: 48, height: 48, color: '#CBD5E1', margin: '0 auto 12px' }} />
              <p style={{ fontWeight: 800, color: '#5C5C5C' }}>Nenhum cliente encontrado</p>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {allFiltered.map((c: any) => {
                const txQty = computed.txCount[c.id] || 0;
                const paid = computed.paidTotals[c.id] || 0;
                return (
                  <div
                    key={c.id}
                    onClick={() => navigateToCustomer(c.id)}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 14,
                      padding: '14px 18px',
                      background: 'white',
                      borderRadius: 18,
                      border: '1px solid #F1F5F9',
                      cursor: 'pointer',
                      transition: 'all 150ms',
                    }}
                    onMouseEnter={(e) => {
                      (e.currentTarget as HTMLDivElement).style.borderColor = 'var(--fp-border)';
                      (e.currentTarget as HTMLDivElement).style.boxShadow =
                        '0 4px 16px rgba(43,47,119,0.08)';
                    }}
                    onMouseLeave={(e) => {
                      (e.currentTarget as HTMLDivElement).style.borderColor = '#F1F5F9';
                      (e.currentTarget as HTMLDivElement).style.boxShadow = 'none';
                    }}
                  >
                    <div
                      style={{
                        width: 44,
                        height: 44,
                        borderRadius: 14,
                        background: '#ECEDF7',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontWeight: 900,
                        fontSize: 18,
                        color: 'var(--fp-navy)',
                        flexShrink: 0,
                      }}
                    >
                      {c.name.charAt(0).toUpperCase()}
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div
                        style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}
                      >
                        <span style={{ fontWeight: 800, fontSize: 14, color: '#0F172A' }}>
                          {c.name}
                        </span>
                        {statusBadge(c)}
                      </div>
                      <div style={{ display: 'flex', gap: 14, marginTop: 4, flexWrap: 'wrap' }}>
                        <span style={{ fontSize: 12, color: 'var(--fp-text-muted)', fontWeight: 600 }}>
                          {c.phone ? formatPhoneDisplay(c.phone) : 'Sem telefone'}
                        </span>
                        <span style={{ fontSize: 12, color: 'var(--fp-text-muted)', fontWeight: 600 }}>
                          {txQty} transaç{txQty === 1 ? 'ão' : 'ões'}
                        </span>
                        {paid > 0 && (
                          <span style={{ fontSize: 12, color: '#059669', fontWeight: 700 }}>
                            Pagou {formatCurrency(paid)}
                          </span>
                        )}
                      </div>
                    </div>
                    <div style={{ textAlign: 'right', flexShrink: 0, minWidth: 120 }}>
                      {scoreBar(c.score ?? 500)}
                      {(() => {
                        const sense = balanceDirection(c.rawBalance, formatCurrency);
                        return (
                          <p
                            style={{
                              fontSize: 13,
                              fontWeight: 900,
                              marginTop: 6,
                              color: sense.color,
                            }}
                          >
                            {sense.text}
                          </p>
                        );
                      })()}
                    </div>
                    <ChevronRight
                      style={{ width: 16, height: 16, color: '#CBD5E1', flexShrink: 0 }}
                    />
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* RANKING tabs */}
      {activeTab !== 'todos' &&
        (currentRankingList.length === 0 ? (
          <div
            style={{
              textAlign: 'center',
              padding: '60px 0',
              background: 'white',
              borderRadius: 24,
              border: '1px solid #F1F5F9',
            }}
          >
            <TrendingUp
              style={{ width: 48, height: 48, color: '#CBD5E1', margin: '0 auto 12px' }}
            />
            <p style={{ fontWeight: 800, color: '#5C5C5C' }}>Nenhum cliente neste ranking ainda</p>
            <p style={{ fontSize: 13, color: 'var(--fp-text-muted)', marginTop: 4 }}>
              Registre transações para ver os rankings
            </p>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {currentRankingList.map((c: any, index: number) => {
              const { label, value, color } = getRankingMetric(c);
              const medalBg =
                index === 0
                  ? '#FEF3C7'
                  : index === 1
                    ? '#F1F5F9'
                    : index === 2
                      ? '#FEF3C7'
                      : 'var(--fp-navy-soft)';
              const medalColor =
                index === 0
                  ? '#D97706'
                  : index === 1
                    ? '#64748B'
                    : index === 2
                      ? '#92400E'
                      : 'var(--fp-navy)';
              return (
                <div
                  key={c.id}
                  onClick={() => navigateToCustomer(c.id)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 14,
                    padding: '14px 18px',
                    background: 'white',
                    borderRadius: 18,
                    border: '1px solid #F1F5F9',
                    cursor: 'pointer',
                    transition: 'all 150ms',
                  }}
                  onMouseEnter={(e) => {
                    (e.currentTarget as HTMLDivElement).style.borderColor = 'var(--fp-border)';
                    (e.currentTarget as HTMLDivElement).style.boxShadow =
                      '0 4px 16px rgba(43,47,119,0.08)';
                  }}
                  onMouseLeave={(e) => {
                    (e.currentTarget as HTMLDivElement).style.borderColor = '#F1F5F9';
                    (e.currentTarget as HTMLDivElement).style.boxShadow = 'none';
                  }}
                >
                  <div
                    style={{
                      width: 34,
                      height: 34,
                      borderRadius: 10,
                      background: medalBg,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontWeight: 900,
                      fontSize: 15,
                      color: medalColor,
                      flexShrink: 0,
                    }}
                  >
                    {index + 1}
                  </div>
                  <div
                    style={{
                      width: 40,
                      height: 40,
                      borderRadius: 12,
                      background: 'var(--fp-navy-soft)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontWeight: 900,
                      fontSize: 17,
                      color: 'var(--fp-navy)',
                      flexShrink: 0,
                    }}
                  >
                    {c.name.charAt(0).toUpperCase()}
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <p
                      style={{
                        fontWeight: 800,
                        color: '#0F172A',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {c.name}
                    </p>
                    <p style={{ fontSize: 12, color: 'var(--fp-text-muted)', fontWeight: 600 }}>
                      {c.phone ? formatPhoneDisplay(c.phone) : '—'}
                    </p>
                  </div>
                  <div style={{ textAlign: 'right', flexShrink: 0 }}>
                    <p
                      style={{
                        fontSize: 12,
                        fontWeight: 800,
                        color: 'var(--fp-text-muted)',
                        textTransform: 'uppercase',
                        letterSpacing: '0.06em',
                      }}
                    >
                      {label}
                    </p>
                    <p style={{ fontSize: 18, fontWeight: 900, color }}>{value}</p>
                  </div>
                  <ChevronRight
                    style={{ width: 16, height: 16, color: '#CBD5E1', flexShrink: 0 }}
                  />
                </div>
              );
            })}
          </div>
        ))}
    </div>
  );
};

const DebtorsListView: React.FC<{
  debts: Debt[];
  setDebts: React.Dispatch<React.SetStateAction<Debt[]>>;
  customers: Customer[];
  events: BillEvent[];
  formatCurrency: (amount: number) => string;
  navigateToCustomer: (id: string) => void;
  t: Translation;
  setTransactions: React.Dispatch<React.SetStateAction<Transaction[]>>;
}> = ({
  debts,
  setDebts,
  customers,
  events,
  formatCurrency,
  navigateToCustomer,
  t,
  setTransactions,
}) => {
  const pendingDebts = debts.filter((d) => !d.isPaid);

  const handleMarkAsPaid = (debtId: string) => {
    const debtToMark = pendingDebts.find((d) => d.id === debtId);
    if (!debtToMark) return;

    setDebts((prev) => prev.map((d) => (d.id === debtId ? { ...d, isPaid: true } : d)));

    // Criar uma transação de pagamento correspondente
    setTransactions((prev) => [
      ...prev,
      {
        id: generateId(),
        customerId: debtToMark.customerId,
        amount: debtToMark.amount,
        type: 'PAYMENT',
        description: `${t.paymentFor} ${debtToMark.description}`,
        timestamp: Date.now(),
        eventId: debtToMark.eventId,
        status: 'CONFIRMED',
      },
    ]);
  };

  if (pendingDebts.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center h-full py-20 text-slate-400">
        <CheckCircle2 className="w-24 h-24 mb-6" />
        <p className="text-xl font-semibold">{t.noPendingDebts}</p>
        <p className="text-sm text-slate-500 mt-2">{t.allGoodHere}</p>
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-in fade-in duration-500">
      <h2 className="text-3xl font-bold text-slate-900 mb-6">{t.debtorsList}</h2>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {pendingDebts.map((debt) => {
          const customer = customers.find((c) => c.id === debt.customerId);
          const event = events.find((e) => e.id === debt.eventId);
          return (
            <div
              key={debt.id}
              onClick={() => navigateToCustomer(debt.customerId)}
              className="bg-white p-8 rounded-t42xl border border-slate-200 hover:border-slate-300 transition-all cursor-pointer group"
            >
              <div className="flex items-center gap-5 mb-8">
                <div className="w-16 h-16 bg-slate-50 rounded-2xl flex items-center justify-center text-[var(--fp-navy)] font-bold text-2xl group-hover:bg-[var(--fp-navy)] group-hover:text-white transition-all shadow-sm">
                  {customer?.name.charAt(0) || '?'}
                </div>
                <div>
                  <h3 className="text-lg font-bold text-slate-900 group-hover:text-[var(--fp-navy)] transition-colors">
                    {customer?.name || t.unknownCustomer}
                  </h3>
                  <p className="text-xs text-slate-400 font-bold">
                    {event?.name || t.unknownEvent}
                  </p>
                </div>
              </div>
              <div className="pt-6 border-t border-slate-50 flex justify-between items-end">
                <div>
                  <p className="text-xs text-slate-600 font-bold uppercase tracking-[0.2em] mb-1">
                    {t.amountDue}
                  </p>
                  <p className={`text-2xl font-bold text-rose-500`}>
                    {formatCurrency(debt.amount)}
                  </p>
                </div>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    handleMarkAsPaid(debt.id);
                  }}
                  className="bg-emerald-500 text-white px-6 py-3 rounded-xl font-bold text-sm shadow-lg active:scale-95 transition-all flex items-center gap-2"
                >
                  <CheckCircle className="w-5 h-5" /> {t.markAsPaid}
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

const SplitBillView = ({
  events,
  removeEvent,
  eventsLoading,
  setIsEventModalOpen,
  setSelectedEventId,
  setActiveView,
  formatCurrency,
  t,
  setTransactions,
  setDebts,
  eventLimit,
}: any) => {
  const [eventToDelete, setEventToDelete] = useState<any>(null);
  return (
  <>
  <div className="fp-flow" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
    <p style={{ margin: 0, fontSize: 13, color: 'var(--fp-muted)', overflowWrap: 'break-word' }}>
      Divida uma conta entre clientes e acompanhe quem já pagou.
    </p>
    <p style={{ margin: 0, fontSize: 13, color: 'var(--fp-muted)' }}>{events.length} de {Number.isFinite(eventLimit) ? eventLimit : 'ilimitado'} eventos</p>
    <button type="button" className="fp-btn fp-btn-primary fp-btn-block" onClick={() => setIsEventModalOpen(true)}>
      <Plus size={18} strokeWidth={1.5} /> {t.newEvent}
    </button>

    {eventsLoading && <p role="status" style={{ color: 'var(--fp-muted)' }}>Carregando eventos...</p>}
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
      {events.length === 0 ? (
        <EmptyState text="Nenhum evento criado ainda." />
      ) : (
        events.map((event: any) => {
          const total = event.items.reduce((sum: number, i: any) => sum + i.price, 0);
          return (
            <div key={event.id} className="relative group">
              <div
                onClick={() => {
                  setSelectedEventId(event.id);
                  setActiveView(AppView.EVENT_DETAIL);
                }}
                className="fp-list-row"
                style={{ cursor: 'pointer', width: '100%', background: '#fff', border: '1px solid #eaeae5', borderRadius: 16, padding: 12 }}
              >
                <span className="fp-list-grow">
                  <strong>{event.name}</strong>
                  <span>{formatBrDate(event.date)}</span>
                </span>
                <span className="fp-chip">{event.isCompleted ? 'Quitado' : 'Aberto'}</span>
                <strong style={{ fontSize: 15, fontWeight: 600 }}>{formatCurrency(total)}</strong>
                <span style={{ display: 'flex', alignItems: 'center' }}>
                    <button
                      type="button"
                      aria-label="Excluir"
                      onClick={(e) => {
                        e.stopPropagation();
                        setEventToDelete(event);
                      }}
                      style={{ border: 0, background: 'transparent', color: '#B3261E', padding: 4, cursor: 'pointer' }}
                    >
                      <Trash2 size={16} strokeWidth={1.5} />
                    </button>
                  </span>
              </div>
            </div>
          );
        })
      )}
    </div>
  </div>
  {eventToDelete && <AppDialog title="Excluir evento?" confirmText={eventToDelete.name} confirmLabel="Excluir" onCancel={() => setEventToDelete(null)} onConfirm={() => {
    void removeEvent(eventToDelete);
    setTransactions((prev: Transaction[]) => prev.filter((tx: Transaction) => tx.eventId !== eventToDelete.id));
    setDebts((prev: Debt[]) => prev.filter((d: Debt) => d.eventId !== eventToDelete.id));
    setEventToDelete(null);
  }}>Digite o nome do evento para excluir <strong>{eventToDelete.name}</strong> e os lançamentos associados.</AppDialog>}
  </>
  );
};

const EventDetailView = ({
  selectedEventId,
  events,
  setEvents,
  removeEvent,
  setActiveView,
  customers,
  setCustomers,
  transactions,
  setTransactions,
  debts,
  setDebts,
  setOwnerExpenses,
  formatCurrency,
  t,
  user,
  addAuditEntry,
  maxParticipantsPerEvent,
  onParticipantsLimit,
}: any) => {
  const [isScanning, setIsScanning] = useState(false);
  const [invoiceReview, dispatchInvoiceReview] = useReducer(invoiceReviewReducer, initialInvoiceReviewState);
  const invoicePreview = invoiceReview.items;
  const [invoiceError, setInvoiceError] = useState<string | null>(null);
  const [confirmEventDelete, setConfirmEventDelete] = useState(false);
  const [confirmSplit, setConfirmSplit] = useState(false);
  const [confirmSplitBusy, setConfirmSplitBusy] = useState(false);
  const confirmSplitInFlight = useRef(false);
  const [participantDropdown, setParticipantDropdown] = useState<string | null>(null);
  const [participantSearch, setParticipantSearch] = useState<Record<string, string>>({});
  const [addingParticipantSearch, setAddingParticipantSearch] = useState<string | null>(null);
  const [lastAddedParticipantId, setLastAddedParticipantId] = useState<string | null>(null);
  const participantRefs = useRef<Map<string, HTMLTextAreaElement>>(new Map());
  const [lastAddedItemId, setLastAddedItemId] = useState<string | null>(null);
  const [splitDueDate, setSplitDueDate] = useState('');
  const [splitStep, setSplitStep] = useState(0);
  const itemRefs = useRef<Map<string, HTMLInputElement>>(new Map());
  const event = events.find((e: any) => e.id === selectedEventId);

  // Foca e rola até o participante recém-criado (adicionado via botão "Adicionar Pessoa").
  useEffect(() => {
    if (!lastAddedParticipantId) return;
    const el = participantRefs.current.get(lastAddedParticipantId);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      el.focus();
    }
    setLastAddedParticipantId(null);
  }, [lastAddedParticipantId]);

  // Foca e rola até o item recém-criado (adicionado via botão "Adicionar Item").
  useEffect(() => {
    if (!lastAddedItemId) return;
    const el = itemRefs.current.get(lastAddedItemId);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      el.focus();
    }
    setLastAddedItemId(null);
  }, [lastAddedItemId]);

  useEffect(() => {
    setSplitDueDate('');
    setSplitStep(0);
  }, [selectedEventId]);

  if (!event) return null;

  // Aplica uma edição de conteúdo (itens/participantes) ao evento e marca splitDirty
  // quando o evento já tinha sido confirmado antes (isCompleted) — sinaliza que a
  // divisão precisa ser reconfirmada. Toggle manual de "Quitado/Pendente" (fora daqui)
  // não passa por esta função, então não marca dirty.
  const updateEventContent = (updater: (ev: BillEvent) => BillEvent) => {
    setEvents((prev: BillEvent[]) =>
      prev.map((ev: BillEvent) => {
        if (ev.id !== event.id) return ev;
        const updated = updater(ev);
        const persisted = ev.isCompleted ? { ...updated, splitDirty: true } : updated;
        return persisted;
      }),
    );
  };

  const calculateShares = () => {
    const result: Record<string, number> = {};
    event.items.forEach((item: any) => {
      if (item.price <= 0) return;
      const itemParticipants = event.participants.filter((p: any) => p.itemIds.includes(item.id));
      if (itemParticipants.length === 0) return;
      const cents = Math.round(item.price * 100);
      const base = Math.floor(cents / itemParticipants.length);
      let remainder = cents % itemParticipants.length;
      itemParticipants.forEach((p: any) => {
        let participantCents = base;
        if (remainder > 0) {
          participantCents += 1;
          remainder -= 1;
        }
        result[p.id] = (result[p.id] || 0) + participantCents / 100;
      });
    });
    Object.keys(result).forEach((id) => { result[id] = Math.round(result[id] * 100) / 100; });
    return result;
  };

  const shares = calculateShares();
  const totalBill = event.items.reduce((sum: number, item: any) => sum + item.price, 0);

  const handleScanInvoice = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const input = e.target;
    const acceptedTypes = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
    if (!acceptedTypes.includes(file.type)) {
      setInvoiceError(file.name.toLowerCase().endsWith('.heic') || file.type === 'image/heic' || file.type === 'image/heif'
        ? 'Formato HEIC não aceito. Converta para JPG ou PNG e tente novamente.'
        : 'Formato não aceito. Use JPG, PNG, WebP ou PDF.');
      input.value = '';
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      setInvoiceError(t.fileTooLarge);
      input.value = '';
      return;
    }
    setIsScanning(true);
    setInvoiceError(null);
    try {
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => typeof reader.result === 'string' ? resolve(reader.result) : reject(new Error('Não foi possível ler o arquivo.'));
        reader.onerror = () => reject(new Error('Não foi possível ler o arquivo.'));
        reader.readAsDataURL(file);
      });
      const items = await extractItemsFromInvoice(base64, file.type);
      if (!items.length) throw new Error('Nenhum item foi encontrado. Tente uma imagem mais nítida.');
      dispatchInvoiceReview({ type: 'open', items: items.map((item) => ({ name: item.name, price: item.price })) });
    } catch (error) {
      setInvoiceError(error instanceof Error ? error.message : t.scanError);
    } finally {
      setIsScanning(false);
      input.value = '';
    }
  };

  const updateInvoiceItem = (index: number, values: Partial<{ name: string; price: number }>) => {
    dispatchInvoiceReview({ type: 'update', index, values });
  };

  const confirmInvoiceItems = () => {
    const items = invoicePreview.filter((item) => item.name.trim() && Number.isFinite(item.price) && item.price >= 0);
    if (!items.length) return;
    updateEventContent((ev) => ({ ...ev, items: [...ev.items, ...items.map((item) => ({ id: generateId(), name: item.name.trim(), quantity: 1, unitPrice: item.price, price: item.price }))] }));
    dispatchInvoiceReview({ type: 'discard' });
  };

  const handlePrintEvent = () => {
    // Sem noopener/noreferrer: é uma janela de impressão própria (gerada por nós, não
    // um link externo) — com noopener o navegador sempre retorna null de window.open,
    // então a função saía em silêncio sem imprimir nem avisar (bug corrigido aqui).
    const printWindow = window.open('', '_blank');
    if (!printWindow) {
      showToast('Permita pop-ups para abrir a impressão do evento.');
      return;
    }

    const itemsList = event.items
      .map((i: any) => {
        const quantity = getItemQuantity(i);
        const unitPrice = getItemUnitPrice(i);
        return `<tr><td>${esc(i.name)}</td><td style="text-align:right">${quantity}</td><td style="text-align:right">${formatCurrency(unitPrice)}</td><td style="text-align:right">${formatCurrency(i.price)}</td></tr>`;
      })
      .join('');
    const participantsList = event.participants
      .map((p: any) => {
        const amount = shares[p.id] || 0;
        const pItems = event.items
          .filter((i: any) => p.itemIds.includes(i.id))
          .map((i: any) => esc(i.name))
          .join(', ');
        return `<tr><td>${esc(p.name)} ${p.isOwner ? '(Eu)' : ''}</td><td>${pItems}</td><td style="text-align:right">${formatCurrency(amount)}</td></tr>`;
      })
      .join('');

    const statusColor = event.isCompleted ? '#10b981' : '#f59e0b';
    const content = `<html lang="pt-BR"><head><meta charset="utf-8"><title>${esc(event.name)}</title><style>@page{margin:16mm}*{box-sizing:border-box}body{font-family:"IBM Plex Sans",sans-serif;padding:24px;color:#141820}.brand{color:#1B2450;font-weight:700;letter-spacing:.04em}table{width:100%;border-collapse:collapse;margin-bottom:24px}thead{display:table-header-group}tr{break-inside:avoid;page-break-inside:avoid}th,td{padding:8px;border-bottom:1px solid #d8d9d4;text-align:left;font-size:12px}th{color:#4b5563}.status{font-weight:bold;color:${statusColor}}@media print{body{padding:0}}</style></head><body><div class="brand">FIADO PRO</div><h1>${esc(event.name)} <span class="status">${event.isCompleted ? 'Quitado' : 'Pendente'}</span></h1><p>Data: ${esc(formatBrDate(event.date))} | Total: ${formatCurrency(totalBill)}</p><h3>Itens consumidos</h3><table><thead><tr><th>Item</th><th style="text-align:right">Qtd</th><th style="text-align:right">Valor unitário</th><th style="text-align:right">Total</th></tr></thead><tbody>${itemsList}</tbody></table><h3>Divisão por cliente</h3><table><thead><tr><th>Nome</th><th>Itens</th><th style="text-align:right">Parte</th></tr></thead><tbody>${participantsList}</tbody></table><script>window.onload = () => window.print();</script></body></html>`;
    printWindow.document.write(content);
    printWindow.document.close();
  };

  const handleConfirmSplit = () => setConfirmSplit(true);

  const confirmSplitNow = async () => {
    if (confirmSplitInFlight.current) return;
    confirmSplitInFlight.current = true;
    setConfirmSplitBusy(true);
    const finalParticipants = event.participants;
    const hasUnselectedParticipantSearch = finalParticipants.some((participant: Participant) => {
      if (participant.isOwner || participantSearch[participant.id] === undefined) return false;
      return findSplitCustomerId(participantSearch[participant.id], customers) !== findSplitCustomerId(participant.name, customers);
    });
    const activeCustomers = customers.filter((customer: Customer) => customer.isActive !== false);
    if (hasUnselectedParticipantSearch || !hasValidSplitParticipants(finalParticipants, activeCustomers.map((customer: Customer) => customer.name))) {
      setConfirmSplit(false);
      confirmSplitInFlight.current = false;
      setConfirmSplitBusy(false);
      showToast('Escolha cada participante na lista de clientes e use nomes diferentes.');
      return;
    }
    const participantCeiling = Number(maxParticipantsPerEvent);
    if (Number.isFinite(participantCeiling) && finalParticipants.filter((participant: Participant) => !participant.isOwner).length > participantCeiling) {
      setConfirmSplit(false);
      confirmSplitInFlight.current = false;
      setConfirmSplitBusy(false);
      onParticipantsLimit?.();
      return;
    }
    const resolvedCustomers = customers;
    const resolvedEvent = { ...event, participants: finalParticipants };
    setParticipantSearch({});
    setEvents((previous: BillEvent[]) => previous.map((current) => current.id === event.id ? resolvedEvent : current));
    setConfirmSplit(false);
    const chosenDue = brDateInputToTimestamp(splitDueDate);
    const wasAlreadyConfirmed = event.isCompleted;
    // Um item por participante com valor a pagar — usado por planEventSplitRecords para
    // decidir se a transação/dívida deste evento deve ser ATUALIZADA (participante já
    // tinha um registro para este evento) ou CRIADA (participante novo no rateio).
    const participantShares: Array<{
      participantId: string;
      customerId: string;
      amount: number;
      description: string;
    }> = [];

    // Processar cada participante
    finalParticipants.forEach((p: Participant) => {
      if (p.isOwner) return;

      const pName = p.name ? p.name.trim() : '';
      if (!pName) return;
      const otherNames = event.participants.filter((participant) => participant.id !== p.id).map((participant) => participant.name);
      if (!canSelectSplitParticipant(pName, otherNames)) return;

      // Tentar encontrar cliente existente (na lista global ou nos novos desta rodada)
      const targetCustomerId = findSplitCustomerId(pName, resolvedCustomers);
      if (!targetCustomerId) return;

      // Calcular valor devido por este participante
      const amount = shares[p.id] || 0;
      if (amount > 0) {
        const itemsNames = event.items
          .filter((i: BillItem) => p.itemIds.includes(i.id))
          .map((i: BillItem) => i.name)
          .join(', ');

        const desc = itemsNames ? `${event.name}: ${itemsNames}` : `${event.name} (Rateio)`;
        participantShares.push({
          participantId: p.id,
          customerId: targetCustomerId,
          amount,
          description: desc,
        });
      }
    });

    // Decide, por participante, se atualiza um registro já existente para este evento
    // (reconfirmação) ou cria um novo — nunca duplica (ver utils/billSplit.ts).
    const txPlan = planEventSplitRecords(participantShares, transactions, event.id);
    const debtPlan = planEventSplitRecords(participantShares, debts, event.id);
    const updatedCustomerIds = new Set(
      txPlan.updates
        .map((u) => transactions.find((tx: Transaction) => tx.id === u.id)?.customerId)
        .filter((id): id is string => Boolean(id)),
    );

    const createdTransactions: Transaction[] = txPlan.creates.map((c) => ({
      id: generateId(), customerId: c.customerId, amount: c.amount, type: 'DEBT',
      description: c.description, timestamp: Date.now(), eventId: event.id,
      status: resolvedCustomers.find((customer: Customer) => customer.id === c.customerId)?.linkedUserId ? 'PENDING' : 'CONFIRMED',
      ...(chosenDue ? { dueDate: chosenDue } : {}),
    }));
    const transactionUpdates = txPlan.updates.map((update) => ({
      id: update.id, amount: update.amount, description: update.description,
      dueDate: chosenDue ?? transactions.find((tx: Transaction) => tx.id === update.id)?.dueDate ?? null,
    }));
    const syncError = await confirmSplitAtomically({
      eventId: event.id,
      event: { ...resolvedEvent, isCompleted: true, splitDirty: false },
      customers: [],
      creates: createdTransactions.map((transaction) => ({
        id: transaction.id,
        customerName: resolvedCustomers.find((customer: Customer) => customer.id === transaction.customerId)?.name ?? '',
        amount: transaction.amount,
        description: transaction.description,
        dueDate: transaction.dueDate ?? null,
      })),
      updates: transactionUpdates,
      syncedTransactions: [
        ...transactions.map((transaction: Transaction) => {
          const update = txPlan.updates.find((item) => item.id === transaction.id);
          return update ? { ...transaction, amount: update.amount, description: update.description, ...(chosenDue ? { dueDate: chosenDue } : {}) } : transaction;
        }).filter((transaction: Transaction) => txPlan.updates.some((item) => item.id === transaction.id)),
        ...createdTransactions,
      ],
    });
    if (syncError) {
      setConfirmSplit(false);
      confirmSplitInFlight.current = false;
      setConfirmSplitBusy(false);
      showToast(syncError);
      return;
    }
    setParticipantSearch({});
    setEvents((previous: BillEvent[]) => previous.map((current) => current.id === event.id ? { ...resolvedEvent, isCompleted: true, splitDirty: false } : current));
    setConfirmSplit(false);

    // Atualizar todos os estados
    setTransactions((prev: Transaction[]) => {
      const updatesById = new Map(txPlan.updates.map((u) => [u.id, u]));
      const mapped = prev.map((tx) => {
        const upd = updatesById.get(tx.id);
        if (!upd) return tx;
        return {
          ...tx,
          amount: upd.amount,
          description: upd.description,
          ...(chosenDue ? { dueDate: chosenDue } : {}),
        };
      });
      return createdTransactions.length > 0 ? [...mapped, ...createdTransactions] : mapped;
    });

    setDebts((prev: Debt[]) => {
      const updatesById = new Map(debtPlan.updates.map((u) => [u.id, u]));
      const mapped = prev.map((d) => {
        const upd = updatesById.get(d.id);
        return upd ? { ...d, amount: upd.amount, description: upd.description } : d;
      });
      const created: Debt[] = debtPlan.creates.map((c) => ({
        id: generateId(),
        customerId: c.customerId,
        eventId: event.id,
        amount: c.amount,
        description: c.description,
        createdAt: Date.now(),
        isPaid: false,
      }));
      return created.length > 0 ? [...mapped, ...created] : mapped;
    });

    // Histórico da reconfirmação: só quando o evento já tinha sido confirmado antes e
    // algum participante teve a transação ATUALIZADA (não criada agora pela 1ª vez).
    if (wasAlreadyConfirmed && updatedCustomerIds.size > 0) {
      const noteText = `Divisão atualizada em ${formatBrDate(new Date())}`;
      setCustomers((prev: Customer[]) =>
        prev.map((c) =>
          updatedCustomerIds.has(c.id)
            ? {
                ...c,
                notes: [
                  ...(c.notes || []),
                  { id: generateId(), text: noteText, createdAt: Date.now() },
                ],
              }
            : c,
        ),
      );
      if (addAuditEntry) {
        updatedCustomerIds.forEach((customerId) => {
          addAuditEntry('SPLIT_CONFIRMED', 'CUSTOMER', customerId as string, noteText);
        });
      }
    }

    const completedEvent = { ...resolvedEvent, isCompleted: true, splitDirty: false };
    setEvents((prev: BillEvent[]) => prev.map((e) => (e.id === event.id ? completedEvent : e)));

    // If owner participating, create (or update, numa reconfirmação) owner expense
    if (event.ownerParticipating) {
      const ownerParticipant = event.participants.find((p: Participant) => p.isOwner);
      if (ownerParticipant) {
        const ownerShare = shares[ownerParticipant.id] || 0;
        if (ownerShare > 0 && setOwnerExpenses) {
          const roundedShare = Math.round(ownerShare * 100) / 100;
          setOwnerExpenses((prev: OwnerExpense[]) => {
            const existingIdx = prev.findIndex((oe) => oe.eventId === event.id);
            if (existingIdx >= 0) {
              return prev.map((oe, idx) =>
                idx === existingIdx ? { ...oe, amount: roundedShare } : oe,
              );
            }
            return [
              ...prev,
              {
                id: generateId(),
                eventId: event.id,
                eventName: event.name,
                amount: roundedShare,
                description: `Minha parte — ${event.name}`,
                date: Date.now(),
                isPaid: false,
              },
            ];
          });
        }
      }
    }

    showToast(t.splitConfirmedSuccess || 'Divisão confirmada! Devedores atualizados.');
    setActiveView(AppView.CUSTOMERS);
    confirmSplitInFlight.current = false;
    setConfirmSplitBusy(false);
  };

  return (
    <div className="fp-flow fp-split-flow" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <PageHeader
        title={event.name}
        badge={
          <button
            type="button"
            className="fp-chip"
            onClick={() =>
              {
                const updated = { ...event, isCompleted: !event.isCompleted };
                setEvents((prev: BillEvent[]) => prev.map((e) => e.id === event.id ? updated : e));
              }
            }
          >
            {event.isCompleted ? 'Quitado' : 'Aberto'}
          </button>
        }
        onBack={() => setActiveView(AppView.SPLIT_BILL)}
        actions={
          <>
            <button type="button" aria-label="Baixar PDF" onClick={handlePrintEvent}>
              <Printer size={18} strokeWidth={1.5} />
            </button>
            <button
              type="button"
              aria-label="Excluir"
              onClick={() => setConfirmEventDelete(true)}
            >
              <Trash2 size={18} strokeWidth={1.5} />
            </button>
          </>
        }
      />
      {confirmEventDelete && (
        <AppDialog title="Excluir evento?" confirmText={event.name} onCancel={() => setConfirmEventDelete(false)} onConfirm={() => {
          void removeEvent(event);
          setActiveView(AppView.SPLIT_BILL);
          setConfirmEventDelete(false);
        }} confirmLabel="Excluir">
          Confirme a exclusão do evento <strong>{event.name}</strong>.
        </AppDialog>
      )}
      {confirmSplit && (
        <AppDialog title="Confirmar divisão?" confirmDisabled={confirmSplitBusy} onCancel={() => setConfirmSplit(false)} onConfirm={confirmSplitNow}>
          {t.confirmSplitQuestion || `${t.confirmSplit}?`}
        </AppDialog>
      )}
      <div className="fp-card fp-split-content">
        <div className="fp-split-overview">
          <div className="fp-split-event-meta">
            <h2>{event.name}</h2>
            <p style={{ margin: 0, fontSize: 13, color: 'var(--fp-muted)' }}>{formatBrDate(event.date)}</p>
          </div>
          <div className="fp-split-overview-total">
            <p style={{ margin: '0 0 4px', fontSize: 13, color: 'var(--fp-muted)' }}>
              {t.totalBill}
            </p>
            <p>{formatCurrency(totalBill)}</p>
            <span className="fp-split-status">{event.isCompleted ? 'Divisão confirmada' : 'Divisão em andamento'}</span>
          </div>
        </div>

        <div className="fp-split-layout">
        <section className={`fp-split-step${splitStep === 0 ? ' is-active' : ''}`} aria-label="Passo 1: itens">
          <div className="space-y-8">
            <div className="flex justify-between items-center gap-2 flex-wrap pb-4 border-b border-slate-100">
              <h3 className="text-xl font-semibold text-slate-800 flex items-center gap-3">
                <Receipt className="w-6 h-6 text-slate-700" /> {t.itemsList}
              </h3>
              <div className="fp-split-item-actions">
                <label className="fp-btn fp-btn-secondary">
                  {isScanning ? (
                    <Loader2 className="w-3 h-3 animate-spin" />
                  ) : (
                    <Sparkles className="w-3 h-3" />
                  )}
                  {isScanning ? t.thinking : t.scanInvoice}
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp,application/pdf,.heic,.heif"
                    className="hidden"
                    onChange={handleScanInvoice}
                    disabled={isScanning}
                  />
                </label>
                {invoiceError && <p role="alert" className="w-full text-sm text-red-700 bg-red-50 rounded-xl p-3">{invoiceError}</p>}
                {invoicePreview.length > 0 && !invoiceReview.isOpen && <button type="button" className="fp-btn fp-btn-secondary min-h-11" onClick={() => dispatchInvoiceReview({ type: 'open', items: invoicePreview })}>{t.continueInvoiceReview} ({invoicePreview.length})</button>}
                {invoiceReview.isOpen && invoicePreview.length > 0 && <div role="dialog" aria-modal="true" aria-label="Revisar itens da nota fiscal" className="fixed inset-0 z-[100] bg-black/50 p-4 flex items-center justify-center" onClick={() => dispatchInvoiceReview({ type: 'dismiss' })}>
                  <div className="bg-white rounded-2xl p-5 w-full max-w-xl max-h-[85vh] overflow-auto" onClick={(event) => event.stopPropagation()}>
                    <h3 className="text-lg font-bold mb-1">Revise os itens da nota</h3><p className="text-sm text-slate-600 mb-4">Edite nome e valor antes de adicionar ao evento.</p>
                    <div className="space-y-3">{invoicePreview.map((item, index) => <div key={index} className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <input aria-label={`Nome do item ${index + 1}`} value={item.name} onChange={(event) => updateInvoiceItem(index, { name: event.target.value })} className="border rounded-lg px-3 py-2 min-w-0" />
                      <input aria-label={`Valor do item ${index + 1}`} inputMode="decimal" value={item.price.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })} onChange={(event) => { const digits = event.target.value.replace(/\D/g, ''); updateInvoiceItem(index, { price: Number(digits) / 100 }); }} className="border rounded-lg px-3 py-2 min-w-0" />
                    </div>)}</div>
                    <div className="flex flex-col-reverse sm:flex-row justify-end gap-2 mt-5"><button type="button" className="fp-btn fp-btn-secondary" onClick={() => dispatchInvoiceReview({ type: 'discard' })}>Descartar</button><button type="button" className="fp-btn fp-btn-primary" onClick={confirmInvoiceItems}>Confirmar e adicionar</button></div>
                  </div>
                </div>}
                <button
                  onClick={() => {
                    const newItemId = generateId();
                    updateEventContent((ev: BillEvent) => ({
                      ...ev,
                      items: [
                        ...ev.items,
                        { id: newItemId, name: '', price: 0, quantity: 1, unitPrice: 0 },
                      ],
                    }));
                    setLastAddedItemId(newItemId);
                  }}
                  className="fp-btn fp-btn-secondary fp-split-add-item"
                >
                  {t.addItem}
                </button>
              </div>
            </div>
            <div className="space-y-3">
              {event.items.map((item: any) => {
                const quantity = getItemQuantity(item);
                const unitPrice = getItemUnitPrice(item);
                return (
                  <div key={item.id} className="fp-item-row">
                    <div className="flex gap-3">
                      <SplitItemNameInput
                        ref={(el) => {
                          if (el) itemRefs.current.set(item.id, el);
                          else itemRefs.current.delete(item.id);
                        }}
                        value={item.name}
                        onCommit={(name) =>
                          updateEventContent((ev: BillEvent) => ({
                            ...ev,
                            items: ev.items.map((i: any) =>
                              i.id === item.id ? { ...i, name } : i,
                            ),
                          }))
                        }
                        placeholder={t.itemName}
                        className="flex-1 px-5 py-3 bg-white border-2 border-[#E4E8F5] rounded-t42md font-bold text-sm outline-none focus:border-[#1B2450]"
                      />
                      <button
                        onClick={() =>
                          updateEventContent((ev: BillEvent) => ({
                            ...ev,
                            items: ev.items.filter((i: any) => i.id !== item.id),
                          }))
                        }
                        className="p-2 text-slate-300 hover:text-red-500 transition-colors"
                      >
                        <XCircle className="w-5 h-5" />
                      </button>
                    </div>
                    <div className="flex gap-3 items-center">
                      <div className="flex flex-col">
                        <label className="fp-label">
                          {t.quantity}
                        </label>
                        <SplitItemQuantityInput
                          type="number"
                          step="1"
                          min="0"
                          value={quantity}
                          onCommit={(newQuantity) => {
                            updateEventContent((ev: BillEvent) => ({
                              ...ev,
                              items: ev.items.map((i: any) =>
                                i.id === item.id
                                  ? {
                                      ...i,
                                      quantity: newQuantity,
                                      unitPrice: getItemUnitPrice(i),
                                      price: computeItemPrice({
                                        quantity: newQuantity,
                                        unitPrice: getItemUnitPrice(i),
                                        price: i.price,
                                      }),
                                    }
                                  : i,
                              ),
                            }));
                          }}
                          placeholder="1"
                          className="w-16 px-3 py-2 bg-white border-2 border-[#E4E8F5] rounded-t42sm !font-semibold !text-base text-center outline-none focus:border-[#1B2450]"
                        />
                      </div>
                      <div className="relative flex-1">
                        <label className="fp-label">
                          {t.unitPrice}
                        </label>
                        <SplitItemPriceInput
                          aria-label={t.unitPrice}
                          value={unitPrice}
                          onCommit={(newUnitPrice) => {
                            updateEventContent((ev: BillEvent) => ({
                              ...ev,
                              items: ev.items.map((i: any) =>
                                i.id === item.id
                                  ? {
                                      ...i,
                                      unitPrice: newUnitPrice,
                                      quantity: getItemQuantity(i),
                                      price: computeItemPrice({
                                        quantity: getItemQuantity(i),
                                        unitPrice: newUnitPrice,
                                        price: i.price,
                                      }),
                                    }
                                  : i,
                              ),
                            }));
                          }}
                          placeholder="R$ 0,00"
                          className="w-full px-4 py-2 bg-white border-2 border-[#E4E8F5] rounded-t42sm !font-semibold !text-base text-right outline-none focus:border-[#1B2450]"
                        />
                      </div>
                      <div className="flex flex-col items-end">
                        <label className="fp-label">
                          {t.itemTotal}
                        </label>
                        <p className="px-2 py-2 font-semibold text-base text-slate-900 whitespace-nowrap">
                          {formatCurrency(item.price)}
                        </p>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
        <section className={`fp-split-step fp-split-participants${splitStep === 1 ? ' is-active' : ''}`} aria-label="Passo 2: participantes">
          <div className="space-y-8">
            <div className="flex justify-between items-center gap-2 flex-wrap pb-4 border-b border-slate-100">
              <h3 className="text-xl font-semibold text-slate-800 flex items-center gap-3">
                <Users className="w-6 h-6 text-emerald-600" /> {t.participants}
              </h3>
              <div className="flex items-center gap-4 flex-wrap">
                <Switch
                  checked={event.ownerParticipating}
                  label={t.ownerParticipating}
                  onChange={(isChecked) => {
                      updateEventContent((ev: BillEvent) => {
                        let newParticipants = [...ev.participants];
                        if (isChecked && !newParticipants.some((p) => p.isOwner)) {
                          newParticipants = [
                            {
                              id: generateId(),
                              name: user?.name || 'Eu',
                              itemIds: [],
                              isOwner: true,
                            },
                            ...newParticipants,
                          ];
                        } else if (!isChecked) {
                          newParticipants = newParticipants.filter((p) => !p.isOwner);
                        }
                        return {
                          ...ev,
                          ownerParticipating: isChecked,
                          participants: newParticipants,
                        };
                      });
                    }}
                />
                <button
                  onClick={() => {
                    const participantCeiling = Number(maxParticipantsPerEvent);
                    if (
                      Number.isFinite(participantCeiling) &&
                      event.participants.filter((participant: Participant) => !participant.isOwner).length >= participantCeiling &&
                      onParticipantsLimit
                    ) {
                      onParticipantsLimit();
                      return;
                    }
                    setAddingParticipantSearch((current) => current === null ? '' : null);
                  }}
                  className="fp-btn fp-btn-secondary"
                >
                  {t.addParticipant}
                </button>
                {addingParticipantSearch !== null && (
                  <div className="w-full space-y-2">
                    <input
                      autoFocus
                      aria-label="Buscar cliente para adicionar"
                      value={addingParticipantSearch}
                      onChange={(e) => setAddingParticipantSearch(e.target.value)}
                      placeholder="Buscar cliente por nome, telefone ou e-mail"
                      className="w-full min-h-11 px-3 rounded-xl border border-slate-300"
                    />
                    <div className="max-h-48 overflow-y-auto rounded-xl border border-slate-200 bg-white">
                      {customers
                        .filter((customer: Customer) => customer.isActive !== false)
                        .filter((customer: Customer) =>
                          matchesCustomerSearch(customer, addingParticipantSearch) &&
                          canSelectSplitParticipant(customer.name, event.participants.map((participant: Participant) => participant.name),
                          ),
                        )
                        .map((customer: Customer) => (
                          <button
                            key={customer.id}
                            type="button"
                            className="block min-h-11 w-full px-4 py-2 text-left hover:bg-slate-50"
                            onClick={() => {
                              const newParticipantId = generateId();
                              updateEventContent((ev: BillEvent) => ({
                                ...ev,
                                participants: [...ev.participants, { id: newParticipantId, name: customer.name, itemIds: [] }],
                              }));
                              setAddingParticipantSearch(null);
                              setLastAddedParticipantId(newParticipantId);
                            }}
                          >
                            {customer.name}
                          </button>
                        ))}
                      {addingParticipantSearch.trim() && customers.filter((customer: Customer) => customer.isActive !== false && matchesCustomerSearch(customer, addingParticipantSearch)).length === 0 && <p className="px-4 py-3 text-sm text-slate-600">Nenhum cliente encontrado. Cadastre ou reative a pessoa em Clientes antes de adicioná-la.</p>}
                      {!addingParticipantSearch.trim() && customers.length === 0 && <p className="px-4 py-3 text-sm text-slate-600">Cadastre um cliente antes de adicioná-lo à divisão.</p>}
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div className="space-y-3">
              <button
                type="button"
                onClick={() => {
                  const allItemIds = event.items.map((item: BillItem) => item.id);
                  if (allItemIds.length === 0 || event.participants.length === 0) return;
                  updateEventContent((ev: BillEvent) => ({
                    ...ev,
                    participants: ev.participants.map((person) => ({
                      ...person,
                      itemIds: allItemIds,
                    })),
                  }));
                }}
                disabled={event.items.length === 0 || event.participants.length === 0}
                className="fp-btn fp-btn-secondary fp-btn-block"
              >
                Dividir igualmente entre todos
              </button>
              <p className="fp-help">
                Toque no nome de cada item, embaixo do cliente, para marcar o que ela consumiu. O
                botão acima marca todos os itens para todos os clientes. Cada item continua dividido
                só entre quem está marcado.
              </p>
            </div>

            <div className="space-y-6">
              {event.participants.map((p: any) => (
                <div
                  key={p.id}
                  className="bg-slate-50 p-6 rounded-t42lg border border-slate-100 animate-in fade-in slide-in-from-right-4 duration-200"
                >
                  <div className="fp-participant">
                    <div className="relative" style={{ minWidth: 0 }}>
                      <textarea
                        rows={2}
                        ref={(el) => {
                          if (el) participantRefs.current.set(p.id, el);
                          else participantRefs.current.delete(p.id);
                        }}
                        value={
                          p.isOwner
                            ? p.name
                                : participantSearch[p.id] !== undefined
                                ? participantSearch[p.id]
                                : p.name
                        }
                        onChange={(e) => {
                          if (p.isOwner) return;
                          const val = e.target.value;
                          setParticipantSearch((prev) => ({ ...prev, [p.id]: val }));
                          setParticipantDropdown(p.id);
                        }}
                        onFocus={() => {
                          if (!p.isOwner) setParticipantDropdown(p.id);
                        }}
                        onBlur={() => setTimeout(() => setParticipantDropdown(null), 150)}
                        placeholder={t.fullName}
                        className="fp-participant-name"
                        disabled={p.isOwner}
                      />
                      {participantDropdown === p.id &&
                        !p.isOwner &&
                        (() => {
                          const query = normalizeCustomerSearch(participantSearch[p.id] || '');
                          const filtered = customers.filter(
                            (c: any) =>
                              c.isActive !== false &&
                              matchesCustomerSearch(c, query) &&
                              canSelectSplitParticipant(c.name, event.participants.filter((par: any) => par.id !== p.id).map((par: any) => par.name)),
                          );
                          return (
                            <div
                              style={{
                                position: 'absolute',
                                top: '100%',
                                left: 0,
                                right: 0,
                                background: 'white',
                                borderRadius: 14,
                                boxShadow: '0 8px 24px rgba(0,0,0,0.12)',
                                border: '1px solid #E2E8F0',
                                zIndex: 50,
                                maxHeight: 200,
                                overflowY: 'auto',
                                marginTop: 4,
                              }}
                            >
                              {filtered.map((c: any) => (
                                <button
                                  key={c.id}
                                  type="button"
                                  onMouseDown={(e) => e.preventDefault()}
                                  onClick={() => {
                                    updateEventContent((ev: BillEvent) => ({
                                      ...ev,
                                      participants: ev.participants.map((participant) =>
                                        participant.id === p.id ? { ...participant, name: c.name } : participant,
                                      ),
                                    }));
                                    setParticipantSearch((prev) => ({ ...prev, [p.id]: c.name }));
                                    setParticipantDropdown(null);
                                  }}
                                  style={{
                                    display: 'block',
                                    width: '100%',
                                    textAlign: 'left',
                                    padding: '12px 16px',
                                    fontSize: 14,
                                    fontWeight: 700,
                                    color: 'var(--fp-text)',
                                    background: 'none',
                                    border: 'none',
                                    cursor: 'pointer',
                                    borderBottom: '1px solid #F1F5F9',
                                  }}
                                  onMouseEnter={(e) =>
                                    (e.currentTarget.style.background = 'var(--fp-tile)')
                                  }
                                  onMouseLeave={(e) => (e.currentTarget.style.background = 'none')}
                                >
                                  {c.name}
                                  {c.phone && (
                                    <span style={{ fontSize: 12, color: 'var(--fp-text-muted)', marginLeft: 8 }}>
                                      {formatPhoneDisplay(c.phone)}
                                    </span>
                                  )}
                                </button>
                              ))}
                              {query.trim() && filtered.length === 0 && (
                                <p className="px-4 py-3 text-sm text-slate-600">Nenhum cliente ativo encontrado. Reative o cliente em Clientes para adicioná-lo.</p>
                              )}
                              {participantSearch[p.id]?.trim() && filtered.length === 0 && (
                                <p className="px-4 py-3 text-sm text-slate-600">Nenhum cliente encontrado. Escolha uma pessoa cadastrada.</p>
                              )}
                            </div>
                          );
                        })()}
                    </div>
                    <div className="fp-participant-share">
                      <p>{t.sharePerPerson}</p>
                      <strong>{formatCurrency(shares[p.id] || 0)}</strong>
                    </div>
                    {!p.isOwner && (
                      <button
                        onClick={() =>
                          updateEventContent((ev: BillEvent) => ({
                            ...ev,
                            participants: ev.participants.filter((par: any) => par.id !== p.id),
                          }))
                        }
                        className="p-2 text-slate-300 hover:text-red-500 transition-colors"
                      >
                        <XCircle className="w-5 h-5" />
                      </button>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {event.items.map((it: any) => (
                      <button
                        key={it.id}
                        onClick={() => {
                          updateEventContent((ev: BillEvent) => ({
                            ...ev,
                            participants: ev.participants.map((par: any) => {
                              if (par.id !== p.id) return par;
                              const itemIds = par.itemIds.includes(it.id)
                                ? par.itemIds.filter((id: string) => id !== it.id)
                                : [...par.itemIds, it.id];
                              return { ...par, itemIds };
                            }),
                          }));
                        }}
                        className={`fp-split-item-pill ${p.itemIds.includes(it.id) ? 'selected' : ''}`}
                      >
                        {it.name || '...'}
                      </button>
                    ))}
                  </div>
                  {p.itemIds.length === 0 && event.items.length > 0 && (
                    <p className="fp-help">
                      Nenhum item marcado para este cliente.
                    </p>
                  )}
                </div>
              ))}
            </div>

            <div className="fp-form-card fp-split-summary fp-split-due">
              <h2>Vencimento e confirmação</h2>
              <label htmlFor="split-due-date" className="fp-label">
                Vencimento das dívidas (opcional)
              </label>
              <BrDateField
                id="split-due-date"
                ariaLabel="Vencimento das dívidas"
                value={splitDueDate}
                onChange={setSplitDueDate}
                className="fp-participant-name"
              />
              <p className="fp-help">
                {splitDueDate
                  ? `Vence em ${formatBrDate(splitDueDate)}`
                  : 'Se ficar em branco, a dívida fica sem vencimento.'}
              </p>
              <p className="fp-split-launch-count">{event.splitDirty ? 'Os lançamentos existentes serão atualizados para refletir esta divisão.' : `Serão criados ou atualizados ${Object.keys(shares).filter((participantId) => !event.participants.find((participant: Participant) => participant.id === participantId)?.isOwner).length} lançamentos.`}</p>
              <div className="fp-desktop-confirm-wrap">
                <button
                  onClick={handleConfirmSplit}
                  disabled={totalBill <= 0 || event.isCompleted}
                  className="fp-btn fp-btn-primary fp-btn-block fp-desktop-confirm"
                >
                  {event.isCompleted ? 'Divisão já confirmada' : t.confirmSplitBtn || 'Confirmar divisão'}
                </button>
                {event.splitDirty && <button type="button" onClick={handleConfirmSplit} className="fp-btn fp-btn-secondary fp-btn-block" style={{ marginTop: 12 }}>Atualizar divisão</button>}
              </div>
            </div>
          </div>
        </section>
        <section className={`fp-split-step fp-split-mobile-summary${splitStep === 2 ? ' is-active' : ''}`} aria-label="Passo 3: resumo">
          <div className="fp-form-card">
            <h2>Resumo da divisão</h2>
            <p className="fp-split-total-label">Total da conta</p>
            <strong className="fp-split-total">{formatCurrency(totalBill)}</strong>
            <div className="fp-split-summary-list">
              {event.participants.map((participant: Participant) => (
                <div key={participant.id}>
                  <span>{participant.name || (participant.isOwner ? 'Eu' : 'Pessoa')}</span>
                  <strong>{formatCurrency(shares[participant.id] || 0)}</strong>
                </div>
              ))}
            </div>
            <p className="fp-split-sum-check">{Math.abs(Object.values(shares).reduce((sum, share) => sum + Number(share || 0), 0) - totalBill) < 0.01 ? 'A soma das partes fecha com o total da conta.' : 'Confira os itens marcados: a soma das partes ainda não fecha com o total.'}</p>
            <label htmlFor="split-due-date-mobile" className="fp-label" style={{ marginTop: 16 }}>Vencimento das dívidas (opcional)</label>
            <BrDateField id="split-due-date-mobile" ariaLabel="Vencimento das dívidas" value={splitDueDate} onChange={setSplitDueDate} className="fp-participant-name" />
            <p className="fp-help">{splitDueDate ? `Vence em ${formatBrDate(splitDueDate)}` : 'Se ficar em branco, a dívida fica sem vencimento.'}</p>
          </div>
        </section>
        <aside className="fp-split-aside" aria-label="Resumo da divisão">
      <div className="fp-form-card">
            <h2>Resumo da divisão</h2>
            <p className="fp-split-total-label">Total da conta</p>
            <strong className="fp-split-total">{formatCurrency(totalBill)}</strong>
            <div className="fp-split-summary-list">
              {event.participants.map((participant: Participant) => (
                <div key={participant.id}>
                  <span>{participant.name || (participant.isOwner ? 'Eu' : 'Pessoa')}</span>
                  <strong>{formatCurrency(shares[participant.id] || 0)}</strong>
                </div>
              ))}
            </div>
            <p className="fp-split-sum-check">{Math.abs(Object.values(shares).reduce((sum, share) => sum + Number(share || 0), 0) - totalBill) < 0.01 ? 'A soma das partes fecha com o total da conta.' : 'Confira os itens marcados: a soma das partes ainda não fecha com o total.'}</p>
            <p className="fp-split-launch-count">{event.splitDirty ? 'Os lançamentos existentes serão atualizados para refletir esta divisão.' : `Serão criados ou atualizados ${Object.keys(shares).filter((participantId) => !event.participants.find((participant: Participant) => participant.id === participantId)?.isOwner).length} lançamentos.`}</p>
            <div className="fp-split-secondary-actions">
              <button type="button" className="fp-btn fp-btn-secondary" onClick={handlePrintEvent}>Imprimir / PDF</button>
              <button type="button" className="fp-btn fp-btn-danger-quiet" onClick={() => setConfirmEventDelete(true)}>Excluir evento</button>
            </div>
            <button
              type="button"
              onClick={handleConfirmSplit}
              disabled={totalBill <= 0 || event.isCompleted}
              className="fp-btn fp-btn-primary fp-btn-block"
            >
              {event.isCompleted ? 'Divisão já confirmada' : t.confirmSplitBtn || 'Confirmar divisão'}
            </button>
            {event.splitDirty && <button type="button" onClick={handleConfirmSplit} className="fp-btn fp-btn-secondary fp-btn-block">Atualizar divisão</button>}
          </div>
        </aside>
        </div>
        <nav className="fp-split-mobile-nav" aria-label="Etapas da divisão">
          {['Itens', 'Participantes', 'Resumo'].map((label, index) => (
            <button key={label} type="button" className={splitStep === index ? 'on' : ''} onClick={() => setSplitStep(index)} aria-current={splitStep === index ? 'step' : undefined}>
              <span>{index + 1}</span>{label}
            </button>
          ))}
        </nav>
        <div className="fp-split-mobile-footer">
          {splitStep > 0 && <button type="button" className="fp-btn fp-btn-secondary" onClick={() => setSplitStep((step) => step - 1)}>Voltar</button>}
          {splitStep < 2 ? (
            <button type="button" className="fp-btn fp-btn-primary" onClick={() => setSplitStep((step) => step + 1)}>Próximo</button>
          ) : (
            <button type="button" className="fp-btn fp-btn-primary" onClick={handleConfirmSplit} disabled={totalBill <= 0 || (event.isCompleted && !event.splitDirty)}>{event.isCompleted && !event.splitDirty ? 'Divisão já confirmada' : event.splitDirty ? 'Atualizar divisão' : 'Confirmar divisão'}</button>
          )}
        </div>
      </div>
    </div>
  );
};

// --- InstallmentGroupCard Component ---
interface InstallmentGroup {
  groupId: string;
  baseDescription: string;
  totalInstallments: number;
  installmentValue: number;
  totalAmount: number;
  totalPaid: number;
  remaining: number;
  paidTransactionIds: Set<string>;
  remainingByTransactionId: Map<string, number>;
  interestRate?: number;
  firstDate: number;
  installments: Transaction[];
}

export const InstallmentGroupCard = ({
  group,
  formatCurrency,
  t,
  onPayInstallment,
  onSettleInstallmentGroup,
  customerRawBalance = 0,
}: {
  group: InstallmentGroup;
  formatCurrency: (v: number) => string;
  t: any;
  onPayInstallment: (tx: Transaction) => void;
  onSettleInstallmentGroup: () => void;
  customerRawBalance?: number;
}) => {
  const [isExpanded, setIsExpanded] = useState(false);

  const getInstallmentStatus = (tx: Transaction) => {
    if (group.paidTransactionIds.has(tx.id)) return 'paid';
    if (tx.deletedAt || tx.status === 'CANCELLED' || tx.status === 'REJECTED') return 'inactive';
    const isOverdue = isOverdueDebt(tx, customerRawBalance);
    return isOverdue ? 'overdue' : 'pending';
  };

  const paidCount = group.installments.filter((tx) => getInstallmentStatus(tx) === 'paid').length;
  const saldo = group.totalAmount - group.totalPaid;

  return (
    <div className="bg-white rounded-t42lg border border-slate-200 overflow-hidden shadow-sm">
      <button
        onClick={() => setIsExpanded(!isExpanded)}
        className="w-full p-6 flex items-center justify-between hover:bg-slate-50 transition-colors"
      >
        <div className="flex items-center gap-4 text-left">
          <div className="bg-slate-100 p-3 rounded-2xl">
            <svg
              xmlns="http://www.w3.org/2000/svg"
              width="22"
              height="22"
              viewBox="0 0 24 24"
              fill="none"
              stroke="var(--fp-navy)"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
              <line x1="16" y1="2" x2="16" y2="6" />
              <line x1="8" y1="2" x2="8" y2="6" />
              <line x1="3" y1="10" x2="21" y2="10" />
            </svg>
          </div>
          <div>
            <p className="font-bold text-slate-900 text-base">{group.baseDescription}</p>
            <div className="flex items-center gap-2 mt-1 flex-wrap">
              <span className="text-xs font-semibold text-slate-700 bg-slate-100 px-2 py-1 rounded-full">
                {group.totalInstallments}x {formatCurrency(group.installmentValue)}
              </span>
              {group.interestRate && group.interestRate > 0 && (
                <span className="text-xs font-bold text-amber-700 bg-amber-50 px-2 py-0.5 rounded-full">
                  {group.interestRate}% a.m.
                </span>
              )}
              <span className="text-xs font-bold text-slate-400 bg-slate-100 px-2 py-0.5 rounded-full">
                {paidCount}/{group.totalInstallments} {t.installmentStatus_paid || 'Pagas'}
              </span>
            </div>
          </div>
        </div>
        <div className="flex items-center gap-4 flex-shrink-0">
          <div className="text-right hidden sm:block">
            <p className="text-xs font-bold text-slate-400 uppercase">
              {t.installmentBalance || 'Saldo'}
            </p>
            <p className={`font-bold text-lg ${saldo > 0 ? 'text-red-600' : 'text-emerald-600'}`}>
              {formatCurrency(saldo)}
            </p>
          </div>
          <svg
            xmlns="http://www.w3.org/2000/svg"
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="#94a3b8"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            className={`transition-transform duration-200 ${isExpanded ? 'rotate-180' : ''}`}
          >
            <polyline points="6 9 12 15 18 9" />
          </svg>
        </div>
      </button>

      {isExpanded && (
        <div className="border-t border-slate-100">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-slate-50">
                  <th className="text-left py-3 px-4 text-xs font-bold text-slate-400 uppercase">
                    {t.installmentHeader_number || '#'}
                  </th>
                  <th className="text-left py-3 px-4 text-xs font-bold text-slate-400 uppercase">
                    {t.installmentHeader_dueDate || 'Vencimento'}
                  </th>
                  <th className="text-right py-3 px-4 text-xs font-bold text-slate-400 uppercase">
                    {t.installmentHeader_amount || 'Valor'}
                  </th>
                  <th className="text-center py-3 px-4 text-xs font-bold text-slate-400 uppercase">
                    {t.installmentHeader_status || 'Status'}
                  </th>
                  <th className="py-3 px-4"></th>
                </tr>
              </thead>
              <tbody>
                {group.installments.map((tx) => {
                  const status = getInstallmentStatus(tx);
                  const rowClass =
                    status === 'overdue'
                      ? 'border-t border-red-100 bg-red-50/40 hover:bg-red-50/70 transition-colors'
                      : status === 'paid'
                        ? 'border-t border-slate-50 bg-emerald-50/20 hover:bg-emerald-50/40 transition-colors'
                        : 'border-t border-slate-50 hover:bg-slate-50/50 transition-colors';
                  return (
                    <tr key={tx.id} className={rowClass}>
                      <td className="py-3 px-4 font-bold text-slate-600">
                        {tx.installmentNumber}
                      </td>
                      <td
                        className={`py-3 px-4 font-bold text-xs ${status === 'overdue' ? 'text-red-600 font-bold' : 'text-slate-500'}`}
                      >
                        {tx.dueDate ? formatBrDate(tx.dueDate) : 'Sem vencimento'}
                      </td>
                      <td
                        className={`py-3 px-4 text-right font-bold ${status === 'overdue' ? 'text-red-700' : 'text-slate-900'}`}
                      >
                        {formatCurrency(tx.amount)}
                      </td>
                      <td className="py-3 px-4 text-center">
                        {status === 'paid' ? (
                          <span className="text-xs font-bold text-emerald-700 bg-emerald-50 px-2 py-1 rounded-full">
                            {t.installmentStatus_paid || 'Pago'}
                          </span>
                        ) : status === 'inactive' ? (
                          <span className="fp-status-pill neutral">
                            {tx.deletedAt ? 'Excluída' : tx.status === 'CANCELLED' ? 'Cancelada' : 'Recusada'}
                          </span>
                        ) : status === 'overdue' ? (
                          <span className="text-xs font-bold text-red-700 bg-red-50 px-2 py-1 rounded-full">
                            {t.installmentStatus_overdue || 'Em Atraso'}
                          </span>
                        ) : (
                          <span className="text-xs font-bold text-amber-700 bg-amber-50 px-2 py-1 rounded-full">
                            ⏳ {t.installmentStatus_pending || 'Pendente'}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        {status !== 'paid' && status !== 'inactive' && (
                          <button
                            onClick={() => onPayInstallment(tx)}
                            className="px-3 py-2 bg-slate-900 text-white text-xs font-semibold rounded-full whitespace-nowrap"
                          >
                            {t.installmentPay || 'Pagar'}
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="flex items-center justify-between px-6 py-4 bg-slate-50 border-t border-slate-100 flex-wrap gap-3">
            <div className="flex gap-6">
              <div>
                <p className="text-xs font-bold text-slate-400 uppercase">
                  {t.installmentTotal || 'Total'}
                </p>
                <p className="font-bold text-slate-900">{formatCurrency(group.totalAmount)}</p>
              </div>
              <div>
                <p className="text-xs font-bold text-slate-400 uppercase">
                  {t.installmentPaid || 'Pago'}
                </p>
                <p className="font-bold text-emerald-600">{formatCurrency(group.totalPaid)}</p>
              </div>
            </div>
            <div>
              <p className="text-xs font-bold text-slate-400 uppercase">
                {t.installmentBalance || 'Saldo'}
              </p>
              <p
                className={`font-bold text-lg ${saldo > 0 ? 'text-red-600' : 'text-emerald-600'}`}
              >
                {formatCurrency(Math.max(0, saldo))}
              </p>
            </div>
          </div>
          {group.remaining > 0 && (
            <div className="flex justify-end px-6 py-4 border-t border-slate-100">
              <button
                type="button"
                onClick={onSettleInstallmentGroup}
                className="fp-btn fp-btn-primary min-h-11"
              >
                Quitar empréstimo
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

// --- CustomerDetailView Component ---
const CustomerDetailView = ({
  selectedCustomer,
  transactions,
  setTransactions,
  setActiveView,
  setTransactionType,
  setIsTransactionModalOpen,
  handleGetAdvice,
  isAILoading,
  aiAdvice,
  isPro,
  setIsUpgradeModalOpen,
  handleShareWhatsApp,
  deleteCustomer,
  setIsEditCustomerModalOpen,
  setCustomers,
  formatCurrency,
  t,
  setEditTransactionData,
  setAttachmentToView,
  setIsNotesModalOpen,
  handleUpdateNote,
  editingNoteId,
  setEditingNoteId,
  editingNoteText,
  setEditingNoteText,
  onPayInstallment,
  onSettleInstallmentGroup,
  navigateToTransaction,
}: any) => {
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [ledgerPreset, setLedgerPreset] = useState<'all' | PeriodPreset>('all');
  const [noteText, setNoteText] = useState('');
  const [inviteOpen, setInviteOpen] = useState(false);

  // Hooks precisam rodar sempre, na mesma ordem — o early return fica
  // depois deles (react-hooks/rules-of-hooks); por isso o acesso a
  // selectedCustomer aqui dentro é feito com optional chaining.
  const filteredTransactions = useMemo(() => {
    let list = transactions.filter((tx: Transaction) => tx.customerId === selectedCustomer?.id && !tx.deletedAt);
    if (ledgerPreset === 'custom') {
      if (startDate) {
        const start = new Date(startDate).setHours(0, 0, 0, 0);
        list = list.filter((tx) => tx.timestamp >= start);
      }
      if (endDate) {
        const end = new Date(endDate).setHours(23, 59, 59, 999);
        list = list.filter((tx) => tx.timestamp <= end);
      }
    } else if (ledgerPreset !== 'all') {
      const range = periodRange(ledgerPreset, Date.now());
      list = list.filter((tx) => tx.timestamp >= range.from && tx.timestamp <= range.to);
    }
    return list.sort((a: Transaction, b: Transaction) => b.timestamp - a.timestamp);
  }, [transactions, selectedCustomer?.id, startDate, endDate, ledgerPreset]);

  const installmentGroups = useMemo((): InstallmentGroup[] => {
    const installmentTxs = transactions.filter(
      (tx: Transaction) =>
        tx.customerId === selectedCustomer?.id && tx.installmentGroupId && tx.type === 'DEBT',
    );
    const groups: Record<string, Transaction[]> = {};
    installmentTxs.forEach((tx: Transaction) => {
      const gid = tx.installmentGroupId!;
      if (!groups[gid]) groups[gid] = [];
      groups[gid].push(tx);
    });
    return Object.entries(groups).map(([groupId, txs]) => {
      const sorted = [...txs].sort(
        (a, b) => (a.installmentNumber ?? 0) - (b.installmentNumber ?? 0),
      );
      const first = sorted[0];
      const baseDescription = first.description.replace(/ — Parcela \d+\/\d+$/, '');
      const summary = summarizeInstallmentGroup(
        sorted,
        transactions.filter((t: Transaction) => t.customerId === selectedCustomer?.id),
      );
      return {
        groupId,
        baseDescription,
        totalInstallments: first.totalInstallments ?? sorted.length,
        installmentValue: first.amount,
        totalAmount: summary.totalAmount,
        totalPaid: summary.totalPaid,
        remaining: summary.remaining,
        paidTransactionIds: summary.paidTransactionIds,
        remainingByTransactionId: summary.remainingByTransactionId,
        interestRate: first.interestRate,
        firstDate: first.timestamp,
        installments: sorted,
      };
    });
  }, [transactions, selectedCustomer?.id]);

  const paidDebtIds = useMemo(() => {
    const paid = new Set(installmentGroups.flatMap((group) => [...group.paidTransactionIds]));
    for (const debt of transactions) {
      if (
        debt.customerId !== selectedCustomer?.id ||
        debt.type !== 'DEBT' ||
        (debt.status !== 'CONFIRMED' && debt.status !== 'PENDING') ||
        debt.deletedAt
      ) continue;
      const directPaidCents = transactions
        .filter(
          (payment) =>
            payment.customerId === selectedCustomer?.id &&
            payment.type === 'PAYMENT' &&
            (payment.status === 'CONFIRMED' || payment.status === 'PENDING') &&
            !payment.deletedAt &&
            payment.appliesToTransactionId === debt.id,
        )
        .reduce((sum, payment) => sum + Math.round(payment.amount * 100), 0);
      if (directPaidCents >= Math.round(debt.amount * 100)) paid.add(debt.id);
    }
    return paid;
  }, [installmentGroups, transactions, selectedCustomer?.id]);

  if (!selectedCustomer) return null;

  const handleAddNote = () => {
    if (noteText.trim()) {
      setCustomers((prev: Customer[]) =>
        prev.map((c) =>
          c.id === selectedCustomer.id
            ? {
                ...c,
                notes: [
                  ...(c.notes || []),
                  { id: generateId(), text: noteText.trim(), createdAt: Date.now() },
                ],
              }
            : c,
        ),
      );
      setNoteText('');
    }
  };

  const handlePrintStatement = () => {
    const typeLabel = (type: string) => {
      if (type === 'DEBT') return { label: 'Débito', color: 'var(--fp-debt)', sign: '+' };
      if (type === 'PAYMENT') return { label: 'Pagamento', color: 'var(--fp-received)', sign: '-' };
      if (type === 'ABATIMENTO') return { label: 'Abatimento', color: '#7C3AED', sign: '-' };
      if (type === 'REFUND') return { label: 'Devolução', color: '#2563EB', sign: '+' };
      return { label: type, color: '#334155', sign: '' };
    };
    const items = filteredTransactions
      .map((tx: Transaction) => {
        const { label, color, sign } = typeLabel(tx.type);
        return `<tr>
        <td style="padding:10px 14px;border-bottom:1px solid #f1f5f9;font-size:13px;color:#64748b">${formatBrDate(tx.timestamp)}</td>
        <td style="padding:10px 14px;border-bottom:1px solid #f1f5f9;font-size:13px;color:#0f172a;font-weight:600">${esc(tx.description)}</td>
        <td style="padding:10px 14px;border-bottom:1px solid #f1f5f9;font-size:11px;font-weight:700;text-align:center"><span style="background:color-mix(in srgb, ${color} 10%, transparent);color:${color};padding:2px 8px;border-radius:99px">${label}</span></td>
        <td style="padding:10px 14px;border-bottom:1px solid #f1f5f9;font-size:14px;font-weight:800;text-align:right;color:${color}">${sign}${formatCurrency(tx.amount)}</td>
      </tr>`;
      })
      .join('');
    const balanceSummary = (selectedCustomer.isCounterpart ? counterpartBalanceDirection : balanceDirection)(selectedCustomer.rawBalance, formatCurrency);
    const saldoColor = balanceSummary.color;
    const filterInfo =
      startDate || endDate
        ? `<p style="font-size:12px;color:#64748b;margin:4px 0 0">Período: ${startDate ? formatBrDate(startDate) : 'Início'} até ${endDate ? formatBrDate(endDate) : 'Hoje'}</p>`
        : '';
    const html = `<!DOCTYPE html><html lang="pt-BR">
<head><meta charset="utf-8"><title>Extrato — ${esc(selectedCustomer.name)}</title>
<style>
  :root { --fp-debt: #C62828; --fp-received: #187A3F; }
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; background: #fff; color: #0f172a; padding: 40px; }
  .logo { font-size: 20px; font-weight: 900; color: #2B2F77; margin-bottom: 28px; }
  .logo span { color: #94a3b8; font-weight: 400; font-size: 13px; margin-left: 10px; }
  .header { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 28px; padding-bottom: 20px; border-bottom: 2px solid #e2e8f0; }
  .customer-name { font-size: 22px; font-weight: 900; }
  .customer-phone { font-size: 13px; color: #64748b; margin-top: 4px; }
  .balance-box { text-align: right; }
  .balance-label { font-size: 12px; font-weight: 800; letter-spacing: 0.1em; text-transform: uppercase; color: #94a3b8; }
  .balance-value { font-size: 28px; font-weight: 900; color: ${saldoColor}; }
  table { width: 100%; border-collapse: collapse; }
  th { padding: 10px 14px; text-align: left; font-size: 12px; font-weight: 800; letter-spacing: 0.08em; text-transform: uppercase; color: #94a3b8; border-bottom: 2px solid #e2e8f0; }
  th:last-child { text-align: right; }
  @media print { body { padding: 20px; } }
</style></head>
<body>
<div class="logo">Fiado Pro <span>Extrato</span></div>
<div class="header">
  <div><div class="customer-name">${esc(selectedCustomer.name)}</div><div class="customer-phone">${esc(selectedCustomer.phone || '')}</div>${filterInfo}</div>
  <div class="balance-box"><div class="balance-label">Saldo atual</div><div class="balance-value">${formatCurrency(Math.abs(selectedCustomer.rawBalance))}</div><div style="font-size:12px;color:${saldoColor};font-weight:700;margin-top:2px">${balanceSummary.text}</div></div>
</div>
<table><thead><tr><th>Data</th><th>Descrição</th><th>Tipo</th><th style="text-align:right">Valor</th></tr></thead>
<tbody>${items}</tbody></table>
<p style="margin-top:24px;font-size:11px;color:#94a3b8;text-align:center">Gerado em ${formatBrDateTime(new Date())} via FiadoPro</p>
<script>window.onload = function(){ window.print(); }</script>
</body></html>`;
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const win = window.open(url, '_blank');
    if (!win) {
      showToast('Permita pop-ups para abrir a impressão do extrato.');
    }
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  };

  const handleDeleteTransaction = async (id: string) => {
    if (await confirmDialog(t.confirmDelete, 'Excluir')) {
      setTransactions((prev: Transaction[]) => prev.filter((tx) => tx.id !== id));
    }
  };

  return (
    <div className="fp-flow" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <PageHeader
        title={selectedCustomer.name}
        onBack={() => setActiveView(AppView.CUSTOMERS)}
        actions={!selectedCustomer.isCounterpart ? (
          <>
            <button
              className="fp-invite-trigger"
              type="button"
              aria-label="Convidar para acessar esta relação"
              title="Convidar para acessar esta relação"
              onClick={() => setInviteOpen(true)}
            >
              <Share2 size={18} strokeWidth={1.5} />
            </button>
            <button type="button" aria-label="Editar" onClick={() => setIsEditCustomerModalOpen()}>
              <Edit3 size={18} strokeWidth={1.5} />
            </button>
            {!selectedCustomer.linkedUserId && <button
              type="button"
              aria-label="Excluir"
              onClick={async () => {
                if (await confirmDialog(t.confirmDelete, 'Excluir')) deleteCustomer(selectedCustomer.id);
              }}
            >
              <Trash2 size={18} strokeWidth={1.5} />
            </button>}
          </>
        ) : undefined}
      />
      <CustomerIdentity
        name={selectedCustomer.name}
        phone={selectedCustomer.phone}
        balanceText={(selectedCustomer.isCounterpart ? counterpartBalanceDirection : balanceDirection)(selectedCustomer.rawBalance, formatCurrency).text}
        balanceColor={(selectedCustomer.isCounterpart ? counterpartBalanceDirection : balanceDirection)(selectedCustomer.rawBalance, formatCurrency).color}
        balanceLabel={selectedCustomer.isCounterpart ? 'Saldo da relação' : 'Dívida atual'}
        showScore={!selectedCustomer.isCounterpart}
        score={selectedCustomer.isCounterpart ? 0 : calculateScore(selectedCustomer, transactions)}
        scoreLabel={selectedCustomer.isCounterpart ? '' : getScoreCategory(calculateScore(selectedCustomer, transactions)).label}
        trusted={selectedCustomer.isCounterpart ? false : selectedCustomer.trusted}
        onToggleTrusted={!selectedCustomer.isCounterpart ? () => {
          if (selectedCustomer.isCounterpart) return;
          setCustomers((prev: Customer[]) =>
            prev.map((c) => (c.id === selectedCustomer.id ? { ...c, trusted: !c.trusted } : c)),
          );
        } : undefined}
      />
      {inviteOpen && !selectedCustomer.isCounterpart && (
        <CustomerInvitePanel customer={selectedCustomer} onClose={() => setInviteOpen(false)} />
      )}
      {selectedCustomer.isActive === false ? (
        <p role="status" className="fp-customer-inactive-notice">Cliente inativo. Reative-o para registrar novos lançamentos.</p>
      ) : selectedCustomer.counterpartClosed ? (
        <p style={{ margin: 0, fontSize: 13, color: 'var(--fp-warn-text)' }}>conta encerrada</p>
      ) : selectedCustomer.isCounterpart ? (
        <div className="fp-shortcuts fp-detail-actions">
          <button type="button" className="fp-quick" onClick={() => { setTransactionType('PAYMENT'); setEditTransactionData(null); setIsTransactionModalOpen(true); }} aria-label="Registrar pagamento" title="Registrar pagamento">
            <span className="fp-quick-pill fp-quick-pill--paid"><ArrowUpRight size={22} strokeWidth={1.5} color="#fff" /></span>
            <span className="fp-quick-label">Registrar pagamento</span>
          </button>
        </div>
      ) : (
        <div className="fp-shortcuts fp-detail-actions">
          <button type="button" className="fp-quick" onClick={() => { setTransactionType('DEBT'); setEditTransactionData(null); setIsTransactionModalOpen(true); }} aria-label="Me devem" title="Me devem">
            <span className="fp-quick-pill fp-quick-pill--debt"><ArrowUpRight size={22} strokeWidth={1.5} color="#fff" /></span>
            <span className="fp-quick-label">Me devem</span>
          </button>
          <button type="button" className="fp-quick" onClick={() => { setTransactionType('PAYMENT'); setEditTransactionData(null); setIsTransactionModalOpen(true); }} aria-label="Recebi" title="Recebi">
            <span className="fp-quick-pill fp-quick-pill--paid"><ArrowDownLeft size={22} strokeWidth={1.5} color="#fff" /></span>
            <span className="fp-quick-label">Recebi</span>
          </button>
          <button type="button" className="fp-quick" onClick={() => { setTransactionType('ABATIMENTO'); setEditTransactionData(null); setIsTransactionModalOpen(true); }}>
            <span className="fp-quick-pill"><RefreshCcw size={22} strokeWidth={1.5} color="#fff" /></span>
            <span className="fp-quick-label">Dinheiro a devolver</span>
          </button>
          <button type="button" className="fp-quick" onClick={() => { setTransactionType('REFUND'); setEditTransactionData(null); setIsTransactionModalOpen(true); }}>
            <span className="fp-quick-pill"><Undo2 size={22} strokeWidth={1.5} color="#fff" /></span>
            <span className="fp-quick-label">Devolução</span>
          </button>
        </div>
      )}

        {selectedCustomer && !selectedCustomer.isCounterpart && !selectedCustomer.counterpartClosed && (
          <CreditBalanceNotice
            rawBalance={selectedCustomer.rawBalance}
            formatCurrency={formatCurrency}
          />
        )}

          <div className="fp-customer-detail-layout grid grid-cols-1 lg:grid-cols-3 gap-8 relative z-10">
            <div className="fp-customer-hero">
              <div className="fp-person-avatar">{selectedCustomer.name.trim().charAt(0).toUpperCase()}</div>
              <div><strong>{selectedCustomer.name}</strong>{selectedCustomer.email ? <span>{selectedCustomer.email}</span> : null}</div>
              {selectedCustomer.counterpartClosed ? <span className="fp-customer-closed">Conta encerrada</span> : null}
            </div>
          <div className="lg:col-span-2 space-y-8">
            <div className="fp-card-head">
              <h2>Extrato</h2>
              <button type="button" onClick={handlePrintStatement}>Baixar PDF</button>
            </div>
            <div className="fp-chips">
                {(
                  [
                    { id: 'all', label: 'Tudo' },
                    { id: '7', label: '7 dias' },
                    { id: '30', label: '30 dias' },
                    { id: 'month', label: 'Este mês' },
                    { id: 'lastMonth', label: 'Mês passado' },
                    { id: 'custom', label: 'Personalizado' },
                  ] as const
                ).map((item) => (
                  <Chip
                    key={item.id}
                    label={item.label}
                    selected={ledgerPreset === item.id}
                    onClick={() => setLedgerPreset(item.id)}
                  />
                ))}
                {ledgerPreset === 'custom' ? (
                  <div className="flex items-center gap-2 flex-wrap">
                    <BrDateField value={startDate} onChange={setStartDate} ariaLabel={t.startDate} />
                    <BrDateField value={endDate} onChange={setEndDate} ariaLabel={t.endDate} />
                  </div>
                ) : null}
                {(startDate || endDate) && (
                  <button
                    onClick={() => {
                      setStartDate('');
                      setEndDate('');
                    }}
            className="text-xs font-semibold text-slate-700 uppercase hover:underline"
                  >
                    Limpar filtro
                  </button>
                )}
              </div>
            {filteredTransactions.length > 0 && (
              <p className="text-xs text-slate-400 font-bold">
                Mostrando {filteredTransactions.length} transaç
                {filteredTransactions.length === 1 ? 'ão' : 'ões'}
              </p>
            )}
            <div className="space-y-3">
              {filteredTransactions.length === 0 ? (
                <div className="py-20 text-center">
                  <div className="bg-slate-50 w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4">
                    <History className="w-8 h-8 text-slate-200" />
                  </div>
                  {transactions.some((tx: Transaction) => tx.customerId !== selectedCustomer.id) &&
                  !transactions.some((tx: Transaction) => tx.customerId === selectedCustomer.id) ? (
                    <p className="text-slate-500 font-bold px-4">
                      Nenhuma transação registrada para este cliente ainda. Clique em &quot;Me
                      devem&quot; ou &quot;Recebi&quot; para começar.
                    </p>
                  ) : (
                    <p className="text-slate-400 font-bold italic">{t.noTransactions}</p>
                  )}
                </div>
              ) : (
                filteredTransactions.map((tx: Transaction, index: number) => {
                  const overdue = isOverdueDebt(tx, selectedCustomer.rawBalance);
                  const day = formatBrDate(tx.timestamp);
                  const previousDay = index > 0 ? formatBrDate(filteredTransactions[index - 1].timestamp) : '';
                  return (
                    <div key={tx.id}>
                    {day !== previousDay ? <p className="fp-day">{day}</p> : null}
                    <div className="fp-list-row fp-ledger">
                      <div className="flex items-center gap-5">
                        <IconCircle
                          icon={
                            tx.type === 'DEBT'
                              ? ArrowUpRight
                              : tx.type === 'ABATIMENTO'
                                ? RefreshCcw
                                : tx.type === 'REFUND'
                                  ? Undo2
                                  : ArrowDownLeft
                          }
                        />
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <button type="button" className="fp-ledger-detail-link" onClick={() => navigateToTransaction(tx.id)}>
                              <LedgerTitle text={tx.description || 'Lançamento'} />
                            </button>
                            {paidDebtIds.has(tx.id) ? <span className="fp-badge fp-badge-success">Pago</span> : null}
                            {!paidDebtIds.has(tx.id) &&
                            (tx.status === 'CONFIRMED' || tx.status === 'PENDING') &&
                            overdue ? <span className="fp-chip danger">Vencido</span> : null}
                            {tx.status !== 'CONFIRMED' && !paidDebtIds.has(tx.id) && (
                              <span
                                className={`fp-status-pill ${tx.status === 'PENDING' ? 'pending' : 'danger'}`}
                              >
                                {tx.status === 'PENDING'
                                  ? 'Pendente'
                                  : tx.status === 'CANCELLED'
                                    ? 'Cancelado'
                                    : 'Rejeitado'}
                              </span>
                            )}
                            {selectedCustomer.counterpartClosed && tx.status === 'PENDING' && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  void cancelTransaction(tx.id).then((ok: boolean) => {
                                    if (ok)
                                      setTransactions((prev: Transaction[]) =>
                                        prev.map((p: Transaction) =>
                                          p.id === tx.id ? { ...p, status: 'CANCELLED' } : p,
                                        ),
                                      );
                                  });
                                }}
                                className="fp-status-pill neutral"
                              >
                                Cancelar
                              </button>
                            )}
                            {tx.status === 'REJECTED' && (
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  void resendTransaction(tx.id).then((ok: boolean) => {
                                    if (ok)
                                      setTransactions((prev: Transaction[]) =>
                                        prev.map((p: Transaction) =>
                                          p.id === tx.id ? { ...p, status: 'PENDING' as const } : p,
                                        ),
                                      );
                                  });
                                }}
                                className="fp-status-pill neutral"
                                title="Reenviar para aprovação"
                              >
                                Reenviar
                              </button>
                            )}
                          </div>
                          <p className="fp-ledger-when">{formatBrDateTime(tx.timestamp)}</p>
                          {ledgerDueText(overdue, tx.dueDate) ? (
                            <p className="fp-ledger-when">{ledgerDueText(overdue, tx.dueDate)}</p>
                          ) : null}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 sm:gap-4">
                        {tx.attachment &&
                          /^data:(image\/(jpeg|png|gif|webp)|application\/pdf);base64,/.test(
                            tx.attachment.data,
                          ) && (
                            <button
                              type="button"
                              onClick={(e) => { e.stopPropagation(); setAttachmentToView(tx.attachment || null); }}
                              className="min-w-11 min-h-11 inline-flex items-center justify-center text-slate-500 hover:text-slate-900 transition-colors"
                              title={`Ver comprovante: ${tx.attachment.name}`}
                              aria-label={`Ver comprovante: ${tx.attachment.name}`}
                            >
                              <Receipt className="w-6 h-6" />
                            </button>
                          )}
                        <p
                          className="text-lg whitespace-nowrap"
                          style={{
                            fontWeight: 600,
                            color:
                              tx.type === 'PAYMENT' || tx.type === 'ABATIMENTO' ? '#1F7A4D' : '#B3261E',
                          }}
                        >
                          {balanceSign(tx.type) < 0 ? '−' : '+'}
                          {formatCurrency(tx.amount)}
                        </p>
                        {!selectedCustomer.isCounterpart && <div className="flex">
                          <button
                            onClick={() => {
                              setEditTransactionData(tx);
                              setTransactionType(tx.type);
                              setIsTransactionModalOpen(true);
                            }}
                            className="p-2 text-slate-400 hover:text-slate-900 transition-colors"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => handleDeleteTransaction(tx.id)}
                            className="p-2 text-slate-400 hover:text-red-600 transition-colors"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>}
                      </div>
                    </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          <div className="space-y-8">
            {!selectedCustomer.isCounterpart && <div className="fp-card" style={{ padding: 16 }}>
              <h3>
                <Sparkles size={16} strokeWidth={1.5} /> {t.aiAnalysis}
              </h3>
              <p style={{ margin: '0 0 12px', fontSize: 13, color: 'var(--fp-muted)' }}>
                {t.proFeatureTitle}
              </p>
              {!isPro && canShowCheckout() && (
                <button
                  type="button"
                  onClick={setIsUpgradeModalOpen}
                  className="fp-btn fp-btn-secondary"
                >
                  Conhecer o Pro
                </button>
              )}
              {isPro && (
                <button
                  type="button"
                  onClick={handleGetAdvice}
                  disabled={isAILoading}
                  className="fp-btn fp-btn-secondary"
                >
                  {isAILoading ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Sparkles size={16} strokeWidth={1.5} />
                  )}
                  {t.aiAnalysis}
                </button>
              )}
              {aiAdvice && (
                <p style={{ marginTop: 12, fontSize: 13, whiteSpace: 'pre-wrap', color: 'var(--fp-text)' }}>
                  {aiAdvice}
                </p>
              )}
            </div>}

            <div className="fp-card" style={{ padding: 16 }}>
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setIsNotesModalOpen(true)}
                  className="flex items-center gap-3"
                  style={{ background: 'none', border: 0, padding: 0, color: 'inherit' }}
                >
                  <h3>
                    <FileText size={16} strokeWidth={1.5} /> {t.customerNotes}
                  </h3>
                </button>
                <button
                  onClick={() => setIsNotesModalOpen(true)}
                  className="p-2 bg-slate-100 text-slate-700 rounded-xl hover:bg-slate-200 transition-all"
                >
                  <History className="w-4 h-4" />
                </button>
              </div>

              {!selectedCustomer.isCounterpart && <div className="mb-4">
                <div className="relative">
                  <textarea
                    value={noteText}
                    onChange={(e) => setNoteText(e.target.value)}
                    placeholder={t.anyDetails}
                    className="w-full px-5 py-4 bg-slate-50 border-none rounded-2xl outline-none focus:ring-2 focus:ring-slate-500 h-24 resize-none"
                    style={{ fontSize: 13, fontWeight: 400 }}
                  />
                  <button
                    onClick={handleAddNote}
                    disabled={!noteText.trim()}
                    className="absolute bottom-3 right-3 p-2 bg-slate-900 text-white rounded-xl disabled:opacity-50 transition-all"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>
              </div>}

              <div className="space-y-3">
                {(selectedCustomer.notes || []).length === 0 ? (
                  <div className="py-8 text-center">
                    <p className="fp-help">{t.noNotes}</p>
                  </div>
                ) : (
                  selectedCustomer.notes
                    .slice(-3)
                    .reverse()
                    .map((note: CustomerNote) => (
                      <div
                        key={note.id}
                        className="p-5 bg-slate-50 rounded-2xl border border-slate-100 relative group"
                      >
                        {editingNoteId === note.id ? (
                          <div className="space-y-3">
                            <textarea
                              value={editingNoteText}
                              onChange={(e) => setEditingNoteText(e.target.value)}
                              className="w-full p-3 bg-white border border-slate-300 rounded-xl font-semibold text-sm outline-none h-20 resize-none"
                              autoFocus
                            />
                            <div className="flex justify-end gap-2">
                              <button
                                onClick={() => setEditingNoteId(null)}
                                className="px-3 py-2 text-xs font-semibold text-slate-600"
                              >
                                Cancelar
                              </button>
                              <button
                                onClick={() => handleUpdateNote(note.id)}
                                className="px-3 py-2 bg-slate-900 text-white rounded-full text-xs font-semibold"
                              >
                                Salvar
                              </button>
                            </div>
                          </div>
                        ) : (
                          <>
                            <p style={{ margin: 0, fontSize: 13, fontWeight: 400, lineHeight: 1.4, paddingRight: 112 }}>
                              {note.text}
                            </p>
                            <p className="fp-help">{formatBrDateTime(note.createdAt)}</p>
                            <div className="absolute top-4 right-4 flex gap-1">
                              <button
                                type="button"
                                aria-label="Editar nota"
                                onClick={() => {
                                  setEditingNoteId(note.id);
                                  setEditingNoteText(note.text);
                                }}
                                className="p-3 min-w-[44px] min-h-[44px] flex items-center justify-center text-slate-500 hover:text-slate-900 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-600 focus-visible:ring-offset-2"
                              >
                                <Edit3 className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                aria-label="Excluir nota"
                                onClick={async () => {
                                  if (await confirmDialog(t.confirmDelete, 'Excluir'))
                                    setCustomers((prev: Customer[]) =>
                                      prev.map((c) =>
                                        c.id === selectedCustomer.id
                                          ? {
                                              ...c,
                                              notes: (c.notes || []).filter(
                                                (n) => n.id !== note.id,
                                              ),
                                            }
                                          : c,
                                      ),
                                    );
                                }}
                                className="p-3 min-w-[44px] min-h-[44px] flex items-center justify-center text-slate-500 hover:text-red-500 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-600 focus-visible:ring-offset-2"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </>
                        )}
                      </div>
                    ))
                )}
                {(selectedCustomer.notes || []).length > 3 && (
                  <button
                    onClick={() => setIsNotesModalOpen(true)}
                    className="fp-help"
                    style={{ background: 'none', border: 0, width: '100%', cursor: 'pointer' }}
                  >
                    {t.viewAllNotes}
                  </button>
                )}
              </div>
            </div>

            {!selectedCustomer.isCounterpart && <div className="fp-card" style={{ padding: 16 }}>
              <h3>
                <Phone size={16} strokeWidth={1.5} /> {t.notifyCustomer}
              </h3>
              <p style={{ margin: '0 0 12px', fontSize: 13, color: 'var(--fp-muted)' }}>
                Envie um lembrete gentil com o resumo atualizado da conta diretamente para o
                WhatsApp.
              </p>
              <button
                type="button"
                onClick={() => handleShareWhatsApp('GENTLE')}
                className="fp-btn fp-btn-primary fp-btn-block"
              >
                <Share2 size={18} strokeWidth={1.5} />
                {t.sendSummary}
              </button>
            </div>}
          </div>
        </div>

        {/* Installment / Loan Management Panel */}
        {installmentGroups.length > 0 && (
          <div className="mt-8 space-y-4 animate-in fade-in duration-500">
            <h3 className="text-xl font-bold text-slate-800 flex items-center gap-3">
              <svg
                xmlns="http://www.w3.org/2000/svg"
                width="24"
                height="24"
                viewBox="0 0 24 24"
                fill="none"
                stroke="var(--fp-navy)"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
                <line x1="16" y1="2" x2="16" y2="6" />
                <line x1="8" y1="2" x2="8" y2="6" />
                <line x1="3" y1="10" x2="21" y2="10" />
              </svg>
              {t.installmentsSection || 'Empréstimos e Parcelas'}
              <span className="text-sm font-bold text-slate-400 bg-slate-100 px-2 py-0.5 rounded-full">
                {installmentGroups.length}
              </span>
            </h3>
            {installmentGroups.map((group) => (
              <InstallmentGroupCard
                key={group.groupId}
                group={group}
                formatCurrency={formatCurrency}
                t={t}
                customerRawBalance={selectedCustomer.rawBalance}
                onPayInstallment={(tx: Transaction) =>
                  onPayInstallment && onPayInstallment(tx, group)
                }
                onSettleInstallmentGroup={() =>
                  onSettleInstallmentGroup && onSettleInstallmentGroup(group)
                }
              />
            ))}
          </div>
        )}
    </div>
  );
};

const ToPayView: React.FC<{
  customers: CustomerWithBalance[];
  formatCurrency: (amount: number) => string;
  navigateToCustomer: (id: string) => void;
  t: Translation;
  setTransactions: React.Dispatch<React.SetStateAction<Transaction[]>>;
}> = ({ customers, formatCurrency, navigateToCustomer, t, setTransactions }) => {
  const debtsToPay = customers.filter((c) => c.rawBalance < 0);

  if (debtsToPay.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center h-full py-20 text-slate-400">
        <CheckCircle2 className="w-24 h-24 mb-6" />
        <p className="text-xl font-semibold">{t.noDebtsToPay}</p>
        <p className="text-sm text-slate-500 mt-2">{t.allGoodHere}</p>
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-in fade-in duration-500">
      <h2 className="text-3xl font-bold text-slate-900 mb-6">{t.toPay}</h2>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {debtsToPay.map((c) => (
          <div
            key={c.id}
            className="bg-white p-8 rounded-t42xl border border-slate-200 hover:border-slate-300 transition-all group"
          >
            <div className="flex items-center gap-5 mb-8">
              <div className="w-16 h-16 bg-slate-50 rounded-2xl flex items-center justify-center text-[var(--fp-navy)] font-bold text-2xl group-hover:bg-[var(--fp-navy)] group-hover:text-white transition-all shadow-sm">
                {c.name.charAt(0)}
              </div>
              <div>
                <h3 className="text-lg font-bold text-slate-900 group-hover:text-[var(--fp-navy)] transition-colors">
                  {c.name}
                </h3>
                <p className="text-xs text-slate-600 font-bold">{c.phone ? formatPhoneDisplay(c.phone) : ''}</p>
              </div>
            </div>
            <div className="pt-6 border-t border-slate-50 mb-6">
              <p className="text-xs text-slate-400 font-bold uppercase tracking-[0.2em] mb-1">
                {t.youOwe}
              </p>
              <p className="text-2xl font-bold text-emerald-600">
                {formatCurrency(Math.abs(c.rawBalance))}
              </p>
            </div>
            <div className="flex gap-2 flex-wrap">
              <button
                onClick={async () => {
                  if (
                    await confirmDialog(
                      `Registrar devolução de ${formatCurrency(Math.abs(c.rawBalance))} para ${c.name}?`,
                      'Registrar devolução',
                    )
                  ) {
                    setTransactions((prev) => [
                      ...prev,
                      {
                        id: generateId(),
                        customerId: c.id,
                        amount: Math.abs(c.rawBalance),
                        type: 'DEBT' as TransactionType,
                        description: 'Devolução em dinheiro',
                        timestamp: Date.now(),
                        status: 'CONFIRMED' as const,
                      },
                    ]);
                  }
                }}
                className="flex-1 min-h-11 px-3 py-2 bg-green-800 text-white rounded-xl font-bold text-xs hover:bg-green-900 transition-all active:scale-95"
              >
                Devolver
              </button>
              <button
                onClick={() => navigateToCustomer(c.id)}
                className="flex-1 min-h-11 px-3 py-2 bg-slate-700 text-white rounded-xl font-bold text-xs hover:bg-slate-800 transition-all active:scale-95"
              >
                Ver Extrato
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

// --- AuditLogView: histórico de todas as alterações ---
const AuditLogView = ({ auditLog, t }: { auditLog: AuditEntry[]; t: Translation }) => {
  const sorted = [...auditLog].sort((a, b) => b.timestamp - a.timestamp);

  if (sorted.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center h-full py-20 text-slate-400">
        <ClipboardList className="w-24 h-24 mb-6" />
        <p className="text-xl font-semibold">{t.noAuditEntries}</p>
      </div>
    );
  }

  const actionColors: Record<string, string> = {
    CREATE: 'bg-emerald-100 text-emerald-700',
    UPDATE: 'bg-blue-100 text-blue-700',
    DELETE: 'bg-red-100 text-red-700',
    PAYMENT_CONFIRM: 'bg-emerald-100 text-emerald-700',
    PAYMENT_REJECT: 'bg-red-100 text-red-700',
    SPLIT_CONFIRMED: 'bg-slate-100 text-[var(--fp-navy)]',
  };

  return (
    <div className="space-y-4 animate-in fade-in duration-500">
      <h2 className="text-3xl font-bold text-slate-900 mb-6 flex items-center gap-3">
        <ClipboardList className="w-8 h-8 text-[var(--fp-navy)]" /> {t.auditLog}
      </h2>
      <div className="space-y-3">
        {sorted.map((entry) => (
          <div
            key={entry.id}
            className="bg-white p-6 rounded-t42lg border border-slate-100 flex items-center justify-between gap-4"
          >
            <div className="flex items-center gap-4">
              <span
                className={`px-3 py-1 rounded-xl text-xs font-bold uppercase tracking-widest ${actionColors[entry.action] || 'bg-slate-100 text-slate-600'}`}
              >
                {entry.action}
              </span>
              <div>
                <p className="font-bold text-slate-800 text-sm">{entry.description}</p>
                <p className="text-xs text-slate-400 mt-1">
                  {t.editedBy}: <span className="font-bold text-slate-600">{entry.userName}</span>
                </p>
              </div>
            </div>
            <p className="text-xs text-slate-400 font-bold whitespace-nowrap">
              {formatBrDateTime(entry.timestamp)}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
};

const calcInstallment = (principal: number, ratePercent: number, n: number): number => {
  if (n <= 1) return principal;
  if (ratePercent === 0) return principal / n;
  const r = ratePercent / 100;
  return (principal * (r * Math.pow(1 + r, n))) / (Math.pow(1 + r, n) - 1);
};

const App: React.FC = () => {
  const navigate = useNavigate();
  const [language, setLanguage] = useState<Language>('pt-BR');
  const [user, setUser] = useState<User | null>(null);
  const [activeView, setActiveViewState] = useState<AppView>(AppView.DASHBOARD);
  const [selectedTransactionId, setSelectedTransactionId] = useState<string | null>(null);
  const profileLeaveGuard = useRef<(next: AppView) => boolean>(() => true);
  const setActiveView = useCallback((next: AppView) => {
    if (activeView === AppView.PROFILE && next !== AppView.PROFILE && !profileLeaveGuard.current(next)) return;
    setActiveViewState(next);
  }, [activeView]);
  const registerProfileLeaveGuard = useCallback((guard: (next: AppView) => boolean) => {
    profileLeaveGuard.current = guard;
  }, []);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [events, setEventsState] = useState<BillEvent[]>([]);
  const [debts, setDebts] = useState<Debt[]>([]);
  const [auditLog, setAuditLog] = useState<AuditEntry[]>([]);
  const [isPro, setIsPro] = useState(false);
  const [plan, setPlan] = useState<SubscriptionPlan>(PLANS.FREE);
  const [ownerExpenses, setOwnerExpenses] = useState<OwnerExpense[]>([]);
  const [credentials, setCredentials] = useState<UserCredentials | null>(null);
  const [loginMode, setLoginMode] = useState<'login' | 'register' | 'forgot' | 'reset'>('login');
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginName, setLoginName] = useState('');
  const [loginPhone, setLoginPhone] = useState('');
  const [loginError, setLoginError] = useState('');
  const [recoverAccount, setRecoverAccount] = useState<null | {
    channel: 'login' | 'google' | 'register';
    idToken?: string;
  }>(null);
  const [customerFormWarning, setCustomerFormWarning] = useState('');
  const [duplicateCustomer, setDuplicateCustomer] = useState<{
    id: string;
    message: string;
  } | null>(null);
  const [planLimitReason, setPlanLimitReason] = useState<string | null>(null);
  const [savingCustomer, setSavingCustomer] = useState(false);
  const [savingTransaction, setSavingTransaction] = useState(false);
  const [savingEvent, setSavingEvent] = useState(false);
  const [eventsLoading, setEventsLoading] = useState(false);
  const eventsRef = useRef<BillEvent[]>([]);
  const eventWritesRef = useRef<Promise<unknown>[]>([]);
  const eventsWriterRef = useRef<(event: BillEvent, isNew?: boolean) => Promise<void>>();
  const eventWriteByIdRef = useRef(new Map<string, Promise<unknown>>());
  const invalidNewEventIdsRef = useRef(new Set<string>());
  const eventsUserRef = useRef<string | null>(null);
  const sessionVersionRef = useRef(0);
  const suppressEventWritesRef = useRef(false);
  const sessionVersionForCallbacks = sessionVersionRef.current;
  const setEvents = useCallback<React.Dispatch<React.SetStateAction<BillEvent[]>>>((action) => {
    if (user && (
      sessionVersionForCallbacks !== sessionVersionRef.current ||
      user.id !== eventsUserRef.current
    )) return;
    const sessionVersion = sessionVersionRef.current;
    setEventsState((current) => {
      if (sessionVersion !== sessionVersionRef.current) return current;
      const next = typeof action === 'function' ? action(current) : action;
      eventsRef.current = next;
      if (!suppressEventWritesRef.current && user && user.id === eventsUserRef.current) {
        next.forEach((event) => {
          const old = current.find((item) => item.id === event.id);
          if (!old || JSON.stringify(old) !== JSON.stringify(event)) {
            const previous = eventWriteByIdRef.current.get(event.id) ?? Promise.resolve();
            const write = previous.then(() => {
              if (sessionVersion !== sessionVersionRef.current) return;
              const writer = eventsWriterRef.current;
              if (writer) return writer(event, !old);
              if (user && sessionVersion === sessionVersionRef.current) savePendingEvents(user.id, [...readPendingEvents(user.id).filter((item) => item.id !== event.id), event]);
            });
            eventWriteByIdRef.current.set(event.id, write);
            eventWritesRef.current.push(write);
          }
        });
      }
      return next;
    });
  }, [sessionVersionForCallbacks, user]);
  const savingCustomerRef = useRef(false);
  const savingTransactionRef = useRef(false);
  const savingEventRef = useRef(false);
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotSent, setForgotSent] = useState(false);
  const [resetToken, setResetToken] = useState('');
  const [resetNewPassword, setResetNewPassword] = useState('');
  const [resetConfirm, setResetConfirm] = useState('');
  const [isAuthLoading, setIsAuthLoading] = useState(true);
  const googleBtnRef = useRef<HTMLDivElement>(null);
  const [isQuickAddOpen, setIsQuickAddOpen] = useState(false);
  const [quickAddSearch, setQuickAddSearch] = useState('');
  const quickAddSearchInput = useRef<HTMLInputElement>(null);
  const [quickAddStep, setQuickAddStep] = useState<1 | 2>(1);
  const [quickAddType, setQuickAddType] = useState<'DEBT' | 'PAYMENT'>('DEBT');
  const [pendingTransactionAfterCreate, setPendingTransactionAfterCreate] = useState(false);
  const [pendingNewCustomerName, setPendingNewCustomerName] = useState('');
  const [isOffline, setIsOffline] = useState(false);
  const [isInstallment, setIsInstallment] = useState(false);
  const [installmentCount, setInstallmentCount] = useState(2);
  const [hasInterest, setHasInterest] = useState(false);
  const [installmentInterestRate, setInstallmentInterestRate] = useState(2.5);
  const [currentAmountValue, setCurrentAmountValue] = useState<number | null>(null);
  const [draftDescription, setDraftDescription] = useState('');
  const [amountError, setAmountError] = useState('');
  const [descriptionError, setDescriptionError] = useState('');
  const [customerNameError, setCustomerNameError] = useState('');
  const [eventNameError, setEventNameError] = useState('');
  const [selectedCustomerId, setSelectedCustomerId] = useState<string | null>(null);
  const pendingQuickTransactionOpen = useRef(false);
  const [selectedEventId, setSelectedEventId] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [isCustomerModalOpen, setIsCustomerModalOpen] = useState(false);
  const [isEditCustomerModalOpen, setIsEditCustomerModalOpen] = useState(false);
  const [isTransactionModalOpen, setIsTransactionModalOpen] = useState(false);
  const [dueDateInput, setDueDateInput] = useState('');
  const [isEventModalOpen, setIsEventModalOpen] = useState(false);

  const [catalog, setCatalog] = useState<{
    prices?: { free?: number; pro?: number } | null;
    adPolicy?: string | null;
  } | null>(null);
  const [isNotesModalOpen, setIsNotesModalOpen] = useState(false);
  const [noteFilterDate, setNoteFilterDate] = useState('');
  const [transactionType, setTransactionType] = useState<TransactionType>('DEBT');
  const [isAILoading, setIsAILoading] = useState(false);
  const [attachmentToView, setAttachmentToView] = useState<AttachmentFile | null>(null);
  const [aiAdvice, setAIAdvice] = useState<string | null>(null);
  const [aiAdviceError, setAIAdviceError] = useState<string | null>(null);
  const [editTransactionData, setEditTransactionData] = useState<Transaction | null>(null);
  const [installmentPreFill, setInstallmentPreFill] = useState<{
    amount: number;
    description: string;
    installmentGroupId: string;
    installmentNumber: number;
    appliesToTransactionId?: string;
    settlement?: boolean;
  } | null>(null);
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [editingNoteText, setEditingNoteText] = useState('');
  const [consentAccepted, setConsentAccepted] = useState(false);
  const t = translations[language];

  // ===== Sincronização com o servidor (fonte de verdade quando logado) =====
  const [inboxCount, setInboxCount] = useState(0);
  const syncBootstrapped = useRef(false);
  /** Evita schedulePush com cache velho antes do pull/epoch reset terminar. */
  const [syncReady, setSyncReady] = useState(false);

  /** Limpa dados de negócio em memória + localStorage; mantém idioma / hide values. */
  const clearBusinessState = useCallback((options?: { clearEpoch?: boolean }) => {
    setCustomers([]);
    setTransactions([]);
    eventsRef.current = [];
    setEventsState([]);
    setDebts([]);
    setAuditLog([]);
    setOwnerExpenses([]);
    setInboxCount(0);
    setCredentials(null);
    clearBusinessLocalCache(options);
  }, []);

  useEffect(() => { eventsRef.current = events; }, [events]);
  useEffect(() => { eventsUserRef.current = user?.id ?? null; }, [user]);

  /** Login / sessão: se o cache for de outro usuário, descarta antes do sync. */
  const applySessionUser = useCallback(
    (next: User) => {
      clearLogoutIntent();
      sessionVersionRef.current += 1;
      if (isStoredUserMismatch({ id: next.id, email: next.email })) {
        const previousUserId = readStoredUserIdentity()?.id;
        if (previousUserId && eventsRef.current.length) {
          const pending = new Map(readPendingEvents(previousUserId).map((event) => [event.id, event]));
          eventsRef.current.forEach((event) => pending.set(event.id, event));
          savePendingEvents(previousUserId, [...pending.values()]);
        }
        eventsUserRef.current = next.id;
        suppressEventWritesRef.current = true;
        clearBusinessState({ clearEpoch: true });
        suppressEventWritesRef.current = false;
        resetSyncState();
      }
      eventsUserRef.current = next.id;
      setUser(next);
    },
    [clearBusinessState],
  );

  const handleLogout = useCallback(async () => {
    sessionVersionRef.current += 1;
    eventsUserRef.current = null;
    markLogoutIntent();
    clearPendingEvents();
    resetSyncState();
    clearBusinessState({ clearEpoch: true });
    setSyncReady(false);
    setUser(null);
    setActiveViewState(AppView.DASHBOARD);
    navigate('/', { replace: true });
    setIsAuthLoading(true);
    await logoutSession();
    setIsAuthLoading(false);
  }, [clearBusinessState, navigate, user]);

  const persistEvent = useCallback(async (event: BillEvent, isNew = false) => {
    if (!user || eventsUserRef.current !== user.id) return;
    const sessionVersion = sessionVersionRef.current;
    if (!isValidBillEvent(event)) {
      if (isNew) invalidNewEventIdsRef.current.add(event.id);
      if (sessionVersion === sessionVersionRef.current) savePendingEvents(user.id, readPendingEvents(user.id).filter((item) => item.id !== event.id));
      return;
    }
    try {
      const createNewEvent = shouldCreateEvent(event.id, isNew, invalidNewEventIdsRef.current);
      const saved = createNewEvent ? await createEvent(event) : await updateEvent(event);
      if (sessionVersion !== sessionVersionRef.current) return;
      invalidNewEventIdsRef.current.delete(event.id);
      setEventsState((current) => current.map((item) => item.id === event.id ? saved.event : item));
      eventsRef.current = eventsRef.current.map((item) => item.id === event.id ? saved.event : item);
    } catch (error) {
      if (sessionVersion !== sessionVersionRef.current) return;
      if (isDefinitiveEventError(error)) {
        if (sessionVersion === sessionVersionRef.current) savePendingEvents(user.id, readPendingEvents(user.id).filter((item) => item.id !== event.id));
        return;
      }
      if (sessionVersion === sessionVersionRef.current) savePendingEvents(user.id, [...readPendingEvents(user.id).filter((item) => item.id !== event.id), event]);
      showToast('Não foi possível salvar o evento. Tente de novo.');
    }
  }, [user]);
  eventsWriterRef.current = persistEvent;
  useEffect(() => { eventsWriterRef.current = persistEvent; }, [persistEvent]);

  const removeEvent = useCallback(async (event: BillEvent) => {
    setEvents((current) => current.filter((item) => item.id !== event.id));
    if (!user) return;
    try {
      await deleteEvent(event.id);
    } catch {
      setEvents((current) => current.some((item) => item.id === event.id) ? current : [...current, event]);
      showToast('Não foi possível salvar o evento. Tente de novo.');
    }
  }, [user]);

  const refreshInbox = useCallback(async (mayApply: () => boolean = () => true) => {
    const items = await fetchInbox();
    if (mayApply()) setInboxCount(items.filter((item) => !item.is_read).length);
  }, []);

  const refreshSyncedInbox = useCallback(async () => {
    if (!user || eventsUserRef.current !== user.id) return;
    const sessionVersion = sessionVersionRef.current;
    const result = await bootstrapSync(
      customers,
      transactions,
      () => sessionVersion === sessionVersionRef.current,
    );
    if (sessionVersion !== sessionVersionRef.current) return;
    if (result.online) {
      setCustomers(result.customers);
      setTransactions(result.transactions);
    }
    await refreshInbox(() => sessionVersion === sessionVersionRef.current);
  }, [customers, refreshInbox, transactions, user]);

  useEffect(() => {
    const sessionVersion = sessionVersionRef.current;
    if (!user) {
      syncBootstrapped.current = false;
      setSyncReady(false);
      return;
    }
    if (syncBootstrapped.current) return;
    syncBootstrapped.current = true;
    setSyncReady(false);
    void bootstrapSync(
      customers,
      transactions,
      () => sessionVersion === sessionVersionRef.current,
    ).then(async (result) => {
      if (sessionVersion !== sessionVersionRef.current) return;
      if (result.cacheReset) {
        // Epoch novo já está no localStorage — não apagar de novo.
        suppressEventWritesRef.current = true;
        clearBusinessState({ clearEpoch: false });
        suppressEventWritesRef.current = false;
      }
      if (result.online) {
        setCustomers(result.customers);
        setTransactions(result.transactions);
        setEventsLoading(true);
        try {
          const loadedEvents = await loadUserEvents(
            user.id,
            events,
            () => sessionVersion === sessionVersionRef.current,
          );
          if (sessionVersion !== sessionVersionRef.current) return;
          suppressEventWritesRef.current = true;
          setEvents(loadedEvents);
          suppressEventWritesRef.current = false;
        } catch {
          const pendingEvents = readPendingEvents(user.id);
          const merged = new Map(events.map((item) => [item.id, item]));
          pendingEvents.forEach((item) => merged.set(item.id, item));
          setEvents([...merged.values()]);
          suppressEventWritesRef.current = false;
        } finally {
          setEventsLoading(false);
        }
      }
      if (sessionVersion !== sessionVersionRef.current) return;
      setSyncReady(true);
      void refreshInbox(() => sessionVersion === sessionVersionRef.current);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  useEffect(() => {
    const billingReturn = new URLSearchParams(window.location.search).get('billing');
    if (user && (billingReturn === 'success' || billingReturn === 'cancelled' || billingReturn === 'manage')) {
      setActiveView(AppView.SUBSCRIPTIONS);
    }
  }, [user, setActiveView]);

  useEffect(() => {
    if (!user) {
      setCatalog(null);
      return;
    }
    let cancelled = false;
    fetch(`${API_URL}/billing/status`, {
      credentials: 'include',
      headers: { 'X-Fiado-Platform': canShowCheckout() ? 'web' : 'android' },
    })
      .then((response) => response.json())
      .then((data) => {
        if (cancelled || !data?.success) return;
        const adPolicy = typeof data.adPolicy === 'string' ? data.adPolicy : null;
        const prices =
          canShowCheckout() && data.prices && typeof data.prices === 'object' ? data.prices : null;
        setCatalog({ prices, adPolicy });
        const serverPlan = typeof data.plan === 'string' ? data.plan : 'FREE';
        const template =
          serverPlan === 'ENTERPRISE'
            ? PLANS.ENTERPRISE
            : serverPlan === 'PRO' || serverPlan === 'ADMIN'
              ? PLANS.PRO
              : PLANS.FREE;
        setPlan({
          ...template,
          monthlyPrice: template.type === 'FREE' ? 0 : null,
          hasAds: showsFullscreenAd(adPolicy),
        });
        setIsPro(serverPlan === 'PRO' || serverPlan === 'ENTERPRISE' || serverPlan === 'ADMIN');
      })
      .catch(() => {
        /* Sem o preço na resposta, o plano aparece sem número. */
      });
    return () => {
      cancelled = true;
    };
  }, [user]);

  useEffect(() => {
    if (!user || !syncReady) return;
    const pushLatest = () => schedulePush(
      true,
      customers,
      transactions,
      (patches) => {
        setTransactions((prev) =>
          prev.map((tx) => {
            const patch = patches.find((p) => p.id === tx.id);
            return patch ? { ...tx, status: patch.status } : tx;
          }),
        );
      },
      async (txId) => {
        const tx = transactions.find((item) => item.id === txId);
        if (!tx || tx.creditConfirmed) return;
        const customer = customers.find((item) => item.id === tx.customerId);
        const others = transactions.filter(
          (item) =>
            item.customerId === tx.customerId && item.status === 'CONFIRMED' && !item.deletedAt && item.id !== tx.id,
        );
        const balance = computeRawBalance(others);
        const owed = Math.max(0, balance);
        const extra = Math.max(0, Math.round((tx.amount - owed) * 100) / 100);
        const confirmed = await confirmDialog(
          `${customer?.name ?? 'Este cliente'} devia ${formatCurrency(owed)}. Os ${formatCurrency(extra)} a mais vão ficar como crédito (você vai dever). Confirmar?`,
          'Confirmar crédito',
        );
        if (!confirmed) {
          showToast('O pagamento continua neste aparelho até você confirmar o crédito.');
          return;
        }
        setTransactions((prev) =>
          prev.map((item) => (item.id === txId ? { ...item, creditConfirmed: true } : item)),
        );
      },
      (notice) => setDuplicateCustomer(notice),
      (patches) => {
        const balances = new Map<string, number>(patches.map((patch) => [patch.id, patch.balance]));
        setCustomers((previous) => previous.map((customer) =>
          balances.has(customer.id) ? { ...customer, serverBalance: balances.get(customer.id) } : customer,
        ));
      },
      (notice) => {
        setTransactions((previous) =>
          notice.transaction
            ? previous.map((transaction) =>
                transaction.id === notice.id ? notice.transaction! : transaction,
              )
            : previous.filter((transaction) => transaction.id !== notice.id),
        );
        showToast(notice.message);
      },
    );
    pushLatest();
    window.addEventListener('online', pushLatest);
    return () => window.removeEventListener('online', pushLatest);
  }, [user, syncReady, customers, transactions]);

  const handleUpdateNote = (noteId: string) => {
    if (editingNoteText.trim() && selectedCustomerId) {
      setCustomers((prev: Customer[]) =>
        prev.map((c) =>
          c.id === selectedCustomerId
            ? {
                ...c,
                notes: (c.notes || []).map((n) =>
                  n.id === noteId ? { ...n, text: editingNoteText.trim() } : n,
                ),
              }
            : c,
        ),
      );
      setEditingNoteId(null);
      setEditingNoteText('');
    }
  };

  const navigateToCustomer = (id: string) => {
    setSelectedCustomerId(id);
    setActiveView(AppView.CUSTOMER_DETAIL);
    setAIAdvice(null);
  };

  const navigateToTransaction = (id: string) => {
    setSelectedTransactionId(id);
    setActiveView(AppView.TRANSACTION_DETAIL);
  };

  const openQuickTransactionForCustomer = (customerId: string, type: 'DEBT' | 'PAYMENT') => {
    setSelectedCustomerId(customerId);
    setTransactionType(type);
    setEditTransactionData(null);
    setInstallmentInterestRate(user?.defaultInterestRate ?? 2.5);
    pendingQuickTransactionOpen.current = true;
    setActiveView(AppView.CUSTOMER_DETAIL);
    window.setTimeout(() => setIsTransactionModalOpen(true), 0);
  };

  const formatCurrency = useCallback(
    (val: number) =>
      `R$ ${val.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
    [],
  );

  useEffect(() => {
    if (isQuickAddOpen && quickAddStep === 2) quickAddSearchInput.current?.focus();
  }, [isQuickAddOpen, quickAddStep]);

  useEffect(() => {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored) {
      try {
        const data = JSON.parse(stored);
        setCustomers(data.customers || []);
        setTransactions(data.transactions || []);
        setEvents(data.events || []);
        if (data.language) setLanguage(data.language);
        if (data.isPro !== undefined) setIsPro(data.isPro);
        if (data.debts) setDebts(data.debts);
        if (data.auditLog) setAuditLog(data.auditLog);
        if (
          data.plan?.type === 'FREE' ||
          data.plan?.type === 'PRO' ||
          data.plan?.type === 'ENTERPRISE'
        ) {
          const storedType = data.plan.type as PlanType;
          const expired =
            typeof data.plan.expiresAt === 'number' && data.plan.expiresAt < Date.now();
          if (expired) {
            setPlan(PLANS.FREE);
            setIsPro(false);
          } else {
            setPlan({
              ...PLANS[storedType],
              expiresAt: data.plan.expiresAt,
              monthlyPrice: storedType === 'FREE' ? 0 : null,
              hasAds: false,
            });
          }
        }
        if (data.ownerExpenses) setOwnerExpenses(data.ownerExpenses);
        if (data.credentials) setCredentials(data.credentials);
      } catch (e) {
        console.warn(
          '[Fiado PRO] Dados corrompidos no localStorage — iniciando com estado limpo.',
          e,
        );
      }
    }
    // Validar sessao via httpOnly cookie
    fetchCurrentSession()
      .then((sessionUser) => {
        if (sessionUser && !hasLogoutIntent()) {
          applySessionUser(mapAuthUser(sessionUser));
        }
      })
      .finally(() => setIsAuthLoading(false));

    const initCapacitor = async () => {
      try {
        await SplashScreen.hide();
      } catch {}
      try {
        await StatusBar.setStyle({ style: Style.Light });
        const statusBarColor = getComputedStyle(document.documentElement)
          .getPropertyValue('--fp-canvas')
          .trim();
        await StatusBar.setBackgroundColor({ color: statusBarColor });
      } catch {}
      try {
        const status = await Network.getStatus();
        setIsOffline(!status.connected);
        await Network.addListener('networkStatusChange', (s) => setIsOffline(!s.connected));
      } catch {}
      try {
        await CapacitorApp.addListener('appUrlOpen', (event) => {
          try {
            const url = new URL(event.url);
            const token = url.searchParams.get('reset_token');
            if (token) setResetToken(token);
          } catch {}
        });
        await CapacitorApp.addListener('backButton', ({ canGoBack }) => {
          if (!canGoBack) CapacitorApp.exitApp();
        });
      } catch {}
      try {
        await Keyboard.addListener('keyboardWillShow', () =>
          document.body.classList.add('keyboard-open'),
        );
        await Keyboard.addListener('keyboardWillHide', () =>
          document.body.classList.remove('keyboard-open'),
        );
      } catch {}
      try {
        const result = await PushNotifications.requestPermissions();
        if (result.receive === 'granted') await PushNotifications.register();
        await PushNotifications.addListener('registration', (_token) => {
          // TODO Sprint 4: enviar token FCM para o backend
        });
        await PushNotifications.addListener('pushNotificationReceived', (_notification) => {
          // TODO Sprint 4: exibir notificacao em foreground
        });
      } catch {}
    };
    initCapacitor().catch(() => {});
  }, []);

  useEffect(() => {
    persistCache(STORAGE_KEY, {
        customers,
        transactions,
        events,
        language,
        isPro,
        user,
        debts,
        auditLog,
        plan,
        ownerExpenses,
        credentials,
      }, (key, value) => localStorage.setItem(key, value));
  }, [
    customers,
    transactions,
    events,
    language,
    isPro,
    user,
    debts,
    auditLog,
    plan,
    ownerExpenses,
    credentials,
  ]);

  // Fechar todos os modais ao navegar entre views
  useEffect(() => {
    const keepQuickTransaction = pendingQuickTransactionOpen.current;
    pendingQuickTransactionOpen.current = false;
    if (!keepQuickTransaction) setIsTransactionModalOpen(false);
    setIsCustomerModalOpen(false);
    setIsEditCustomerModalOpen(false);
    setIsQuickAddOpen(false);
    setIsEventModalOpen(false);
    setInstallmentPreFill(null);
  }, [activeView]);

  useEffect(() => {
    if (!isTransactionModalOpen) {
      setDueDateInput('');
      setAmountError('');
      setDescriptionError('');
      setCurrentAmountValue(null);
      setDraftDescription('');
      return;
    }
    setAmountError('');
    setDescriptionError('');
    if (editTransactionData) {
      setCurrentAmountValue(editTransactionData.amount > 0 ? editTransactionData.amount : null);
      setDraftDescription(editTransactionData.description ?? '');
      setDueDateInput(
        editTransactionData.dueDate ? timestampToIsoDate(editTransactionData.dueDate) : '',
      );
      return;
    }
    if (installmentPreFill) {
      setCurrentAmountValue(installmentPreFill.amount > 0 ? installmentPreFill.amount : null);
      setDraftDescription(installmentPreFill.description ?? '');
      setDueDateInput('');
      return;
    }
    setCurrentAmountValue(null);
    setDraftDescription('');
    setDueDateInput('');
  }, [isTransactionModalOpen, editTransactionData, installmentPreFill]);

  const customersWithBalance: CustomerWithBalance[] = useMemo(() => {
    const rows = customers.map((c) => {
      const customerTransactions = transactions.filter(
        (tData) =>
          tData.customerId === c.id &&
          (tData.status === 'CONFIRMED' || tData.status === 'PENDING') &&
          !tData.deletedAt,
      );
      // DEBT e REFUND aumentam. PAYMENT e ABATIMENTO diminuem.
      const rawBalance = c.serverBalance ?? computeRawBalance(customerTransactions);

      const lastActivity =
        customerTransactions.length > 0
          ? Math.max(...customerTransactions.map((t) => t.timestamp))
          : c.createdAt;
      const displayBalance = rawBalance < 0 && c.overpaymentStrategy === 'PROFIT' ? 0 : rawBalance;
      return {
        ...c,
        balance: displayBalance,
        rawBalance: rawBalance,
        lastActivity,
        isOverdue: false,
        score: c.isCounterpart ? undefined : calculateScore(c, transactions),
      };
    });
    const overdueIds = new Set(summarizeOverdue(transactions, rows).customerIds);
    return rows.map((c) => ({ ...c, isOverdue: overdueIds.has(c.id) }));
  }, [customers, transactions]);

  const merchantCustomersWithBalance = useMemo(
    () => customersWithBalance.filter((customer) => !customer.isCounterpart && customer.isActive !== false),
    [customersWithBalance],
  );
  const merchantCustomerIds = useMemo(
    () => new Set(merchantCustomersWithBalance.map((customer) => customer.id)),
    [merchantCustomersWithBalance],
  );
  const merchantTransactions = useMemo(
    () => transactions.filter((transaction) => merchantCustomerIds.has(transaction.customerId)),
    [transactions, merchantCustomerIds],
  );
  const customerListRows = useMemo(
    () => customersWithBalance.map((customer) => customer.isCounterpart
      ? { ...customer, rawBalance: -customer.rawBalance, balance: -customer.balance }
      : customer),
    [customersWithBalance],
  );

  const canAddCustomer = () => customers.filter((customer) => !customer.isCounterpart && customer.isActive !== false).length < plan.maxCustomers;

  const showPlanLimit = (kind: 'clientes' | 'eventos' | 'participantes', max: number) => {
    if (!Number.isFinite(max)) return;
    const planName = plan.type === 'FREE' ? 'Grátis' : plan.type === 'PRO' ? 'Pro' : 'Enterprise';
    const kindLabel = kind === 'clientes' ? 'clientes' : kind;
    const message = `Você atingiu o limite de ${max} ${kindLabel} do plano ${planName}`;
    if (!canShowCheckout()) {
      showToast(message);
      return;
    }
    setPlanLimitReason(message);
    setActiveView(AppView.SUBSCRIPTIONS);
  };

  const limitCountFromServer = (message: string, fallback: number) => {
    const found = message.match(/\d+/);
    if (!found) return fallback;
    const value = Number(found[0]);
    return Number.isFinite(value) ? value : fallback;
  };

  const openExistingCustomer = (id: string) => {
    setDuplicateCustomer(null);
    setCustomerFormWarning('');
    setIsCustomerModalOpen(false);
    setIsEditCustomerModalOpen(false);
    setPendingTransactionAfterCreate(false);
    setPendingNewCustomerName('');
    navigateToCustomer(id);
  };

  const stats = useMemo(() => {
    const totalReceivable = merchantCustomersWithBalance.reduce(
      (acc, c) => acc + (c.balance > 0 ? c.balance : 0),
      0,
    );
    // Mudança Crítica: Contar como devedor ativo qualquer pessoa com saldo positivo no extrato
    const activeDebtors = merchantCustomersWithBalance.filter((c) => c.rawBalance > 0).length;
    const overdueSummary = summarizeOverdue(merchantTransactions, merchantCustomersWithBalance);
    const totalOverdue = overdueSummary.amount;
    const totalFuture = Math.max(0, totalReceivable - totalOverdue);
    const totalPaid = merchantTransactions
      .filter((t) => t.type === 'PAYMENT' && t.status === 'CONFIRMED' && !t.deletedAt)
      .reduce((acc, t) => acc + t.amount, 0);

    const recentTransactions = merchantTransactions
      .filter((t) => t.status === 'CONFIRMED' && !t.deletedAt)
      .sort((a, b) => b.timestamp - a.timestamp)
      .slice(0, 5)
      .map((t) => ({
        ...t,
        customerName: customers.find((c) => c.id === t.customerId && !c.isCounterpart)?.name || 'Unknown',
      }));

    const evolutionData = Array.from({ length: 14 }, (_, i) => {
      const d = new Date();
      d.setDate(d.getDate() - (13 - i));
      const point = cumulativeThrough(merchantTransactions, d.getTime());
      return {
        date: formatBrDate(d),
        Offered: point.Offered,
        Received: point.Received,
      };
    });

    return {
      totalReceivable,
      totalFuture,
      activeDebtors,
      totalOverdue,
      overdueCustomerCount: overdueSummary.customerIds.length,
      totalPaid,
      recentTransactions,
      evolutionData,
      defaultRate: totalReceivable > 0 ? (totalOverdue / totalReceivable) * 100 : 0,
    };
  }, [merchantCustomersWithBalance, merchantTransactions, customers]);

  const handleShareWhatsApp = (_mode: string) => {
    const selected = customersWithBalance.find((c) => c.id === selectedCustomerId);
    if (!selected) return;

    const confirmedTx = transactions.filter(
      (t) => t.customerId === selected.id && t.status === 'CONFIRMED' && !t.deletedAt,
    );
    // Usar rawBalance já calculado no useMemo — evita divergência de lógica
    const balance = selected.rawBalance;

    // Get last 3 debt transactions
    const recentDebts = confirmedTx
      .filter((t) => t.type === 'DEBT')
      .sort((a, b) => b.timestamp - a.timestamp)
      .slice(0, 3);

    const creditorName = user?.name || 'seu credor';
    const totalDebt = confirmedTx
      .filter((t) => t.type === 'DEBT')
      .reduce((a, b) => a + b.amount, 0);
    const totalPaid = confirmedTx
      .filter((t) => t.type === 'PAYMENT' || t.type === 'ABATIMENTO')
      .reduce((a, b) => a + b.amount, 0);

    const text = buildChargeMessage({
      customerName: selected.name,
      creditorName,
      balance,
      totalDebt,
      totalPaid,
      recentDebts,
      pixKey: user?.pixKey,
      formatCurrency,
    });

    window.open(buildWhatsAppUrl(selected.phone, text), '_blank');
  };

  const handleGetAdvice = async () => {
    const selected = customersWithBalance.find((c) => c.id === selectedCustomerId);
    if (!selected) return;
    setIsAILoading(true);
    setAIAdvice(null);
    try {
      const advice = await getFinancialAdvice(selected, transactions, language);
      setAIAdvice(advice || null);
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Não foi possível consultar a IA. Tente novamente.');
    } finally {
      setIsAILoading(false);
    }
  };

  const addAuditEntry = (
    action: AuditEntry['action'],
    entity: AuditEntry['entity'],
    entityId: string,
    description: string,
  ) => {
    if (!user) return;
    setAuditLog((prev) => [
      ...prev,
      {
        id: generateId(),
        timestamp: Date.now(),
        userId: user.id,
        userName: user.name,
        action,
        entity,
        entityId,
        description,
      },
    ]);
  };

  const handleExportData = () => {
    const data = { customers, transactions, events, debts, auditLog };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `fiado-pro-backup-${new Date().toISOString().split('T')[0]}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDeleteAccount = async (confirmation: string): Promise<string | null> => {
    try {
      const message = await requestAccountDeletion(`${API_URL}/users/me`, confirmation);
      if (message) return message;
      setCustomers([]);
      setTransactions([]);
      setEvents([]);
      setDebts([]);
      setAuditLog([]);
      setOwnerExpenses([]);
      setPlan(PLANS.FREE);
      setCredentials(null);
      localStorage.removeItem(STORAGE_KEY);
      setUser(null);
      return null;
    } catch {
      return 'Erro de conexão. Tente novamente.';
    }
  };

  const handleDeleteAccountNow = async (payload: {
    confirmationWord: string;
    password?: string;
  }): Promise<string | null> => {
    try {
      const message = await requestImmediateAccountDeletion(`${API_URL}/users/me`, payload);
      if (message) return message;
      setCustomers([]);
      setTransactions([]);
      setEvents([]);
      setDebts([]);
      setAuditLog([]);
      setOwnerExpenses([]);
      setPlan(PLANS.FREE);
      setCredentials(null);
      localStorage.removeItem(STORAGE_KEY);
      setUser(null);
      return null;
    } catch {
      return 'Erro de conexão. Tente novamente.';
    }
  };

  const handleImportData = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const data = JSON.parse(ev.target?.result as string);
        const validTypes = new Set(['DEBT', 'PAYMENT', 'REFUND', 'ABATIMENTO']);
        const validStatus = new Set(['CONFIRMED', 'PENDING', 'REJECTED', 'CANCELLED']);

        // Validate customers
        if (data.customers && Array.isArray(data.customers)) {
          const valid = data.customers.every(
            (c: any) =>
              typeof c.id === 'string' && typeof c.name === 'string' && typeof c.phone === 'string',
          );
          if (valid) setCustomers(data.customers);
        }

        // Validate transactions — sanitize attachment data URIs
        if (data.transactions && Array.isArray(data.transactions)) {
          const valid = data.transactions.every(
            (t: any) =>
              typeof t.id === 'string' &&
              isFinite(t.amount) &&
              t.amount >= 0 &&
              validTypes.has(t.type) &&
              validStatus.has(t.status),
          );
          if (valid) {
            const sanitized = data.transactions.map((t: any) => {
              if (t.deletedAt) return { ...t, deletedAt: undefined };
              if (t.attachment?.data) {
                const ok = /^data:(image\/(jpeg|png|gif|webp)|application\/pdf);base64,/.test(
                  t.attachment.data,
                );
                if (!ok) return { ...t, attachment: undefined };
              }
              return t;
            });
            setTransactions(sanitized);
          }
        }

        if (data.events && Array.isArray(data.events)) {
          setEvents(data.events);
          if (user && user.id === eventsUserRef.current) {
            const sessionVersion = sessionVersionRef.current;
            void migrateUserEvents(user.id, data.events, () => sessionVersion === sessionVersionRef.current);
          }
        }
        if (data.debts && Array.isArray(data.debts)) setDebts(data.debts);
        if (data.auditLog && Array.isArray(data.auditLog)) setAuditLog(data.auditLog);
        showToast(t.importSuccess);
      } catch {
        showToast(t.importError);
      }
    };
    reader.readAsText(file);
    if (e.target) e.target.value = '';
  };

  const addTransaction = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (savingTransactionRef.current) return;
    const form = e.currentTarget;
    const formData = captureTransactionFormData(form);
    if (!selectedCustomerId) return;
    const amount = currentAmountValue ?? 0;
    const desc = draftDescription.trim();
    const nextAmountError = amountFieldMessage(currentAmountValue);
    const nextDescriptionError = descriptionFieldMessage(draftDescription);
    setAmountError(nextAmountError);
    setDescriptionError(nextDescriptionError);
    if (nextAmountError || nextDescriptionError) return;
    if (
      installmentPreFill?.settlement &&
      Math.round(amount * 100) !== Math.round(installmentPreFill.amount * 100)
    ) {
      setAmountError('Para quitar o empréstimo, informe o saldo total restante.');
      return;
    }
    savingTransactionRef.current = true;
    try {
    if ((transactionType === 'REFUND' || transactionType === 'ABATIMENTO') && selectedCustomerId) {
      const customer = customersWithBalance.find((c) => c.id === selectedCustomerId);
      if (customer) {
        const base = balanceBeforeEdit(customer.rawBalance, editTransactionData);
        const prompt = pastZeroPrompt({
          type: transactionType,
          name: customer.name,
          balance: base,
          amount,
          formatCurrency,
        });
        if (prompt && !(await confirmDialog(prompt, 'Continuar'))) return;
      }
    }
    if (installmentPreFill?.settlement) {
      const customer = customersWithBalance.find((item) => item.id === selectedCustomerId);
      const confirmed = await confirmDialog(
        `Confirmar a quitação do empréstimo de ${customer?.name ?? 'este cliente'} por ${formatCurrency(amount)}? Todas as parcelas em aberto deste empréstimo serão consideradas pagas.`,
        'Confirmar quitação',
      );
      if (!confirmed) return;
    }
      let creditConfirmed = false;
      if (transactionType === 'PAYMENT') {
        const customer = customersWithBalance.find((c) => c.id === selectedCustomerId);
        if (customer) {
          const base = balanceBeforeEdit(customer.rawBalance, editTransactionData);
          const owedCents = Math.max(0, Math.round(base * 100));
          const amountCents = Math.round(amount * 100);
          if (owedCents - amountCents < 0) {
            const extra = (amountCents - owedCents) / 100;
            const owed = owedCents / 100;
            const confirmed = await confirmDialog(
              `${customer.name} devia ${formatCurrency(owed)}. Os ${formatCurrency(extra)} a mais vão ficar como crédito dele (você vai dever a ele). Confirmar?`,
              'Confirmar crédito',
            );
            if (!confirmed) return;
            creditConfirmed = true;
          }
        }
      }
      setSavingTransaction(true);
      const method = formData.get('paymentMethod') as PaymentMethod;
      const dueDate = dueDateInput;
      const eventId = formData.get('eventId') as string;
      const attachmentFile = formData.get('attachment') as File;
      const attachmentFile2 = formData.get('attachment_file') as File;
      const finalAttachmentFile =
        attachmentFile && attachmentFile.size > 0
          ? attachmentFile
          : attachmentFile2 && attachmentFile2.size > 0
            ? attachmentFile2
            : null;

      let attachment: { data: string; mimeType: string; name: string } | undefined = undefined;
      if (finalAttachmentFile && finalAttachmentFile.size > 0) {
        const allowedAttachmentTypes = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
        if (!allowedAttachmentTypes.includes(finalAttachmentFile.type)) {
          showToast(finalAttachmentFile.name.toLowerCase().endsWith('.heic') || ['image/heic', 'image/heif'].includes(finalAttachmentFile.type)
            ? 'Formato HEIC não aceito. Converta para JPG ou PNG.'
            : 'Formato não aceito. Use JPG, PNG, WebP ou PDF.');
          setSavingTransaction(false);
          savingTransactionRef.current = false;
          return;
        }
        const readFile = (file: File): Promise<string> =>
          new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = (e) => resolve(e.target?.result as string);
            reader.onerror = reject;
            reader.readAsDataURL(file);
          });
        try {
          const dataUrl = await readFile(finalAttachmentFile);
          attachment = {
            data: dataUrl,
            mimeType: finalAttachmentFile.type,
            name: finalAttachmentFile.name,
          };
        } catch {
          showToast('Não foi possível ler o anexo. Tente escolher o arquivo novamente.');
          setSavingTransaction(false);
          savingTransactionRef.current = false;
          return;
        }
      }

      if (editTransactionData) {
        setTransactions((prev) =>
          prev.map((tx) =>
            tx.id === editTransactionData.id
              ? {
                  ...tx,
                  amount,
                  description: desc,
                  paymentMethod: method,
                  type: transactionType,
                  dueDate: brDateInputToTimestamp(dueDate),
                  eventId: eventId || undefined,
                  ...(attachment ? { attachment } : {}),
                  ...(creditConfirmed ? { creditConfirmed: true } : {}),
                }
              : tx,
          ),
        );
        addAuditEntry(
          'UPDATE',
          'TRANSACTION',
          editTransactionData.id,
          `${user?.name} editou: ${desc} — R$ ${amount}`,
        );
        setEditTransactionData(null);
      } else {
        if (isInstallment && transactionType === 'DEBT') {
          const groupId = generateId();
          const principal = amount;
          const rate = hasInterest ? installmentInterestRate : 0;
          const installmentValue =
            Math.round(calcInstallment(principal, rate, installmentCount) * 100) / 100;
          const baseDueDate = brDateInputToTimestamp(dueDate) ?? Date.now() + 30 * 86400000;

          const installments: Transaction[] = Array.from({ length: installmentCount }, (_, i) => ({
            id: generateId(),
            customerId: selectedCustomerId,
            ownerUserId: user?.id,
            amount: installmentValue,
            type: 'DEBT' as TransactionType,
            description: `${desc} — Parcela ${i + 1}/${installmentCount}`,
            timestamp: Date.now() + i,
            dueDate: baseDueDate + i * 30 * 86400000,
            status: 'CONFIRMED' as const,
            eventId: eventId || undefined,
            installmentNumber: i + 1,
            totalInstallments: installmentCount,
            installmentGroupId: groupId,
            interestRate: hasInterest ? installmentInterestRate : undefined,
            ...(i === 0 && attachment ? { attachment } : {}),
          }));

          setTransactions((prev) => [...prev, ...installments]);
          addAuditEntry(
            'CREATE',
            'TRANSACTION',
            groupId,
            `${user?.name} lançou ${installmentCount} parcelas: ${desc}`,
          );
          setIsInstallment(false);
          setInstallmentCount(2);
          setHasInterest(false);
          setCurrentAmountValue(null);
        } else {
          const newId = generateId();
          setTransactions((prev) => [
            ...prev,
            {
              id: newId,
              customerId: selectedCustomerId,
              ownerUserId: user?.id,
              amount,
              type: transactionType,
              description: desc,
              timestamp: Date.now(),
              paymentMethod: method,
              dueDate: brDateInputToTimestamp(dueDate),
              status: 'CONFIRMED',
              eventId: eventId || undefined,
              ...(creditConfirmed ? { creditConfirmed: true } : {}),
              ...(attachment ? { attachment } : {}),
              ...(installmentPreFill
                ? {
                    installmentGroupId: installmentPreFill.installmentGroupId,
                    installmentNumber: installmentPreFill.installmentNumber,
                    appliesToTransactionId: installmentPreFill.appliesToTransactionId,
                    isInstallmentSettlement: installmentPreFill.settlement,
                  }
                : {}),
            },
          ]);
          addAuditEntry(
            'CREATE',
            'TRANSACTION',
            newId,
            `${user?.name} criou: ${desc} — R$ ${amount}`,
          );
        }
      }
      if (!editTransactionData) {
        if (transactionType === 'DEBT') hapticMedium().catch(() => {});
        else if (transactionType === 'PAYMENT') hapticSuccess().catch(() => {});
      }
      showToast('Lançamento salvo.');
      setIsTransactionModalOpen(false);
      setCurrentAmountValue(null);
      setInstallmentPreFill(null);
    } catch (error) {
      showToast(error instanceof Error ? `Não foi possível salvar: ${error.message}` : 'Não foi possível salvar o lançamento. Tente novamente.');
    } finally {
      savingTransactionRef.current = false;
      setSavingTransaction(false);
    }
  };

  const handleGoogleCallback = async (idToken: string, reactivate = false) => {
    setLoginError('');
    try {
      const res = await fetch(`${API_URL}/auth/google`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ id_token: idToken, ...(reactivate ? { reactivate: true } : {}) }),
      });
      const data = await res.json();
      if (data?.error?.code === 'ACCOUNT_CLOSED') {
        setRecoverAccount({ channel: 'google', idToken });
        return;
      }
      if (data?.error?.code === 'LEGAL_HOLD') {
        setRecoverAccount(null);
        setLoginError(data.error.message);
        return;
      }
      if (!res.ok || !data.success)
        throw new Error(data.error?.message || data.message || 'Falha no login com Google');
      setRecoverAccount(null);
      skipFullscreenThisSession();
      applySessionUser(mapAuthUser(data.user));
      setActiveView(AppView.DASHBOARD);
    } catch (err: any) {
      setLoginError(err.message || 'Erro ao entrar com Google. Tente novamente.');
    }
  };

  const handleEmailLogin = async (email: string, password: string, reactivate = false) => {
    if (!email || !password) {
      setLoginError('Preencha e-mail e senha.');
      return;
    }
    setLoginError('');
    try {
      const res = await fetch(`${API_URL}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ email, password, ...(reactivate ? { reactivate: true } : {}) }),
      });
      const data = await res.json();
      if (data?.error?.code === 'ACCOUNT_CLOSED') {
        setRecoverAccount({ channel: 'login' });
        return;
      }
      if (data?.error?.code === 'LEGAL_HOLD') {
        setRecoverAccount(null);
        setLoginError(data.error.message);
        return;
      }
      if (!res.ok || !data.success)
        throw new Error(data.error?.message || data.message || 'E-mail ou senha incorretos');
      setRecoverAccount(null);
      skipFullscreenThisSession();
      applySessionUser(mapAuthUser(data.user));
      setLoginError('');
    } catch (err: any) {
      setLoginError(err.message || 'Erro ao fazer login. Tente novamente.');
    }
  };

  const handleRegister = async (
    name: string,
    email: string,
    password: string,
    phone: string,
    reactivate = false,
  ) => {
    if (!name || !email || !password || !phone) {
      setLoginError('Preencha todos os campos.');
      return;
    }
    if (password.length < 8) {
      setLoginError('Senha deve ter ao menos 8 caracteres.');
      return;
    }
    setLoginError('');
    try {
      const res = await fetch(`${API_URL}/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          full_name: name.trim(),
          phone: phone.trim(),
          email,
          password,
          consent: true,
          ...(reactivate ? { reactivate: true } : {}),
        }),
      });
      const data = await res.json();
      if (data?.error?.code === 'ACCOUNT_CLOSED') {
        setRecoverAccount({ channel: 'register' });
        return;
      }
      if (data?.error?.code === 'LEGAL_HOLD') {
        setRecoverAccount(null);
        setLoginError(data.error.message);
        return;
      }
      if (!res.ok || !data.success)
        throw new Error(data.error?.message || data.message || 'Erro ao criar conta');
      setRecoverAccount(null);
      skipFullscreenThisSession();
      applySessionUser(mapAuthUser(data.user, phone));
      setLoginError('');
    } catch (err: any) {
      setLoginError(err.message || 'Erro ao criar conta. Tente novamente.');
    }
  };

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const token = params.get('reset_token');
    if (token) {
      setResetToken(token);
      setLoginMode('reset');
      window.history.replaceState({}, '', window.location.pathname);
    }
  }, []);

  const handleForgotPassword = async () => {
    if (!forgotEmail) {
      setLoginError('Digite seu e-mail.');
      return;
    }
    setLoginError('');
    try {
      await fetch(`${API_URL}/auth/forgot-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: forgotEmail }),
      });
      setForgotSent(true);
    } catch {
      setLoginError('Erro ao enviar. Tente novamente.');
    }
  };

  const handleResetPassword = async () => {
    if (!resetNewPassword || !resetConfirm) {
      setLoginError('Preencha os dois campos.');
      return;
    }
    if (resetNewPassword !== resetConfirm) {
      setLoginError('As senhas nao coincidem.');
      return;
    }
    if (resetNewPassword.length < 8) {
      setLoginError('A senha deve ter ao menos 8 caracteres.');
      return;
    }
    setLoginError('');
    try {
      const res = await fetch(`${API_URL}/auth/reset-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ token: resetToken, password: resetNewPassword }),
      });
      const data = await res.json();
      if (!res.ok || !data.success)
        throw new Error(data.error?.message || data.message || 'Token invalido ou expirado.');
      skipFullscreenThisSession();
      applySessionUser(mapAuthUser(data.user));
    } catch (err: any) {
      setLoginError((err as any).message || 'Erro ao redefinir senha.');
    }
  };

  // Inicializar Google Identity Services quando login estiver visivel
  useEffect(() => {
    if (user || isAuthLoading) return;
    const tryInit = () => {
      const g = (window as any).google;
      if (!g?.accounts?.id) {
        setTimeout(tryInit, 200);
        return;
      }
      g.accounts.id.initialize({
        client_id: GOOGLE_CLIENT_ID,
        callback: (resp: any) => handleGoogleCallback(resp.credential),
        auto_select: false,
        cancel_on_tap_outside: true,
      });
      if (googleBtnRef.current) {
        g.accounts.id.renderButton(googleBtnRef.current, {
          theme: 'outline',
          size: 'large',
          width: googleBtnRef.current.offsetWidth || 340,
          text: 'signin_with',
          shape: 'rectangular',
          logo_alignment: 'left',
        });
      }
    };
    tryInit();
  }, [user, isAuthLoading, loginMode]);

  const sessionGateState = getSessionGateState(isAuthLoading, user);
  if (sessionGateState === 'loading') {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <Loader2 className="w-10 h-10 text-[var(--fp-navy)] animate-spin" />
      </div>
    );
  }

  if (sessionGateState === 'login') {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div className="bg-white w-full max-w-md p-10 rounded-t42xl shadow-2xl text-center space-y-6 animate-in fade-in zoom-in">
          <Wallet className="w-10 h-10 mx-auto text-[var(--fp-navy)] mb-2" aria-hidden="true" />
          <div>
            <h1 className="text-3xl font-bold text-slate-900">{t.loginTitle}</h1>
            <p className="text-slate-500 font-medium mt-2">
              {loginMode === 'login' ? 'Acesse sua conta' : 'Crie sua conta'}
            </p>
          </div>

          {recoverAccount && (
            <AccountClosedConfirm
              onConfirm={() => {
                if (recoverAccount.channel === 'login') {
                  void handleEmailLogin(loginEmail, loginPassword, true);
                } else if (recoverAccount.channel === 'google' && recoverAccount.idToken) {
                  void handleGoogleCallback(recoverAccount.idToken, true);
                } else {
                  void handleRegister(loginName, loginEmail, loginPassword, loginPhone, true);
                }
              }}
              onCancel={() => setRecoverAccount(null)}
            />
          )}

          {loginMode === 'login' && (
            <div className="space-y-4">
              <div ref={googleBtnRef} className="w-full flex justify-center min-h-[44px]" />
              <div className="flex items-center gap-4 py-1">
                <div className="flex-1 h-px bg-slate-100"></div>
                <span className="text-xs font-bold text-slate-600 uppercase">ou</span>
                <div className="flex-1 h-px bg-slate-100"></div>
              </div>
              <div className="space-y-3 text-left">
                <label className="block text-sm font-bold text-slate-700">
                  E-mail
                  <input
                  type="email"
                  placeholder="E-mail"
                  value={loginEmail}
                  onChange={(e) => setLoginEmail(e.target.value)}
                  className="fp-auth-input w-full px-5 py-3 bg-white rounded-xl border border-[var(--fp-border)] font-bold"
                  />
                </label>
                <label className="block text-sm font-bold text-slate-700">
                  Senha
                  <input
                  type="password"
                  placeholder="Senha"
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  className="fp-auth-input w-full px-5 py-3 bg-white rounded-xl border border-[var(--fp-border)] font-bold"
                  />
                </label>
                {loginError && <p role="alert" className="text-red-500 text-sm font-bold">{loginError}</p>}
                <button
                  onClick={() => handleEmailLogin(loginEmail, loginPassword)}
                  className="w-full py-4 bg-[var(--fp-navy)] text-white rounded-2xl font-bold shadow-xl"
                >
                  Entrar
                </button>
                <button
                  onClick={() => {
                    setLoginMode('forgot');
                    setLoginError('');
                    setForgotSent(false);
                  }}
                  className="w-full text-center text-slate-600 text-sm font-bold hover:underline"
                >
                  Esqueceu a senha?
                </button>
              </div>
              <button
                onClick={() => {
                  setLoginMode('register');
                  setLoginError('');
                }}
                className="text-[var(--fp-navy)] text-sm font-bold hover:underline"
              >
                Criar conta →
              </button>
            </div>
          )}
          {loginMode === 'register' && (
            <div className="space-y-3 text-left">
              <label className="block text-sm font-bold text-slate-700">
                Seu nome
                <input
                type="text"
                placeholder="Seu nome"
                value={loginName}
                onChange={(e) => setLoginName(e.target.value)}
                className="fp-auth-input w-full px-5 py-3 bg-white rounded-xl border border-[var(--fp-border)] font-bold"
                />
              </label>
              <label className="block text-sm font-bold text-slate-700">
                E-mail
                <input
                type="email"
                placeholder="E-mail"
                value={loginEmail}
                onChange={(e) => setLoginEmail(e.target.value)}
                className="fp-auth-input w-full px-5 py-3 bg-white rounded-xl border border-[var(--fp-border)] font-bold"
                />
              </label>
              <label className="block text-sm font-bold text-slate-700">
                Telefone com DDD
                <input
                id="register-phone"
                type="tel"
                placeholder="Telefone com DDD"
                value={loginPhone}
                onChange={(e) => setLoginPhone(e.target.value)}
                className="fp-auth-input w-full px-5 py-3 bg-white rounded-xl border border-[var(--fp-border)] font-bold"
                />
              </label>
              <label className="block text-sm font-bold text-slate-700">
                Senha
                <input
                type="password"
                placeholder="Senha (min. 8 caracteres)"
                value={loginPassword}
                onChange={(e) => setLoginPassword(e.target.value)}
                className="fp-auth-input w-full px-5 py-3 bg-white rounded-xl border border-[var(--fp-border)] font-bold"
                />
              </label>
              {loginError && <p role="alert" className="text-red-500 text-sm font-bold">{loginError}</p>}
              <label
                style={{
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: 8,
                  fontSize: 13,
                  color: '#64748b',
                }}
              >
                <input
                  type="checkbox"
                  checked={consentAccepted}
                  onChange={(e) => setConsentAccepted(e.target.checked)}
                  style={{ marginTop: 2 }}
                />
                <span>
                  Li e aceito a{' '}
                  <a href="/privacidade" target="_blank" style={{ color: 'var(--fp-navy)' }}>
                    Política de Privacidade
                  </a>{' '}
                  e os{' '}
                  <a href="/termos" target="_blank" style={{ color: 'var(--fp-navy)' }}>
                    Termos de Uso
                  </a>
                </span>
              </label>
              <button
                onClick={() => handleRegister(loginName, loginEmail, loginPassword, loginPhone)}
                disabled={!consentAccepted}
                className="w-full py-4 bg-[var(--fp-navy)] text-white rounded-2xl font-bold shadow-xl disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Criar Conta
              </button>
              <button
                onClick={() => {
                  setLoginMode('login');
                  setLoginError('');
                  setConsentAccepted(false);
                }}
                className="w-full text-center text-slate-400 text-sm font-bold hover:underline"
              >
                ← Voltar para login
              </button>
            </div>
          )}
          {loginMode === 'forgot' && (
            <div className="space-y-4 text-left">
              {forgotSent ? (
                <div className="text-center py-4">
                  <p className="text-green-600 font-bold text-base">E-mail enviado!</p>
                  <p className="text-slate-500 text-sm mt-2">
                    Verifique sua caixa de entrada e clique no link para redefinir sua senha.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  <p className="text-slate-500 text-sm">
                    Digite seu e-mail e enviaremos um link para redefinir sua senha.
                  </p>
                  <label className="block text-sm font-bold text-slate-700">
                    E-mail
                    <input
                    type="email"
                    placeholder="E-mail"
                    value={forgotEmail}
                    onChange={(e) => setForgotEmail(e.target.value)}
                  className="fp-auth-input w-full px-5 py-3 bg-white rounded-xl border border-[var(--fp-border)] font-bold"
                    />
                  </label>
                  {loginError && <p role="alert" className="text-red-500 text-sm font-bold">{loginError}</p>}
                  <button
                    onClick={handleForgotPassword}
                    className="w-full py-4 bg-[var(--fp-navy)] text-white rounded-2xl font-bold shadow-xl"
                  >
                    Enviar link
                  </button>
                </div>
              )}
              <button
                onClick={() => {
                  setLoginMode('login');
                  setLoginError('');
                }}
                className="w-full text-center text-slate-600 text-sm font-bold hover:underline"
              >
                ← Voltar para login
              </button>
            </div>
          )}
          {loginMode === 'reset' && (
            <div className="space-y-3 text-left">
              <p className="text-slate-500 text-sm">Digite sua nova senha.</p>
              <label className="block text-sm font-bold text-slate-700">
                Nova senha (mín. 8 caracteres)
                <input
                type="password"
                placeholder="Nova senha (min. 8 caracteres)"
                value={resetNewPassword}
                onChange={(e) => setResetNewPassword(e.target.value)}
                  className="fp-auth-input w-full px-5 py-3 bg-white rounded-xl border border-[var(--fp-border)] font-bold"
                />
              </label>
              <label className="block text-sm font-bold text-slate-700">
                Confirmar nova senha
                <input
                type="password"
                placeholder="Confirmar nova senha"
                value={resetConfirm}
                onChange={(e) => setResetConfirm(e.target.value)}
                className="w-full px-5 py-3 bg-slate-50 rounded-xl border-none font-bold"
                />
              </label>
              {loginError && <p role="alert" className="text-red-500 text-sm font-bold">{loginError}</p>}
              <button
                onClick={handleResetPassword}
                className="w-full py-4 bg-[var(--fp-navy)] text-white rounded-2xl font-bold shadow-xl"
              >
                Redefinir senha
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }

  const selectedCustomer = customersWithBalance.find((c) => c.id === selectedCustomerId);
  const selectedTransaction = transactions.find((tx) => tx.id === selectedTransactionId);

  return (
    <div className="fp-app-frame flex flex-col overflow-hidden">
      {showsFullscreenAd(catalog?.adPolicy) && (
        <AdBanner
          onUpgrade={() => {
            if (canShowCheckout()) {
              setPlanLimitReason(null);
              setActiveView(AppView.SUBSCRIPTIONS);
            }
          }}
          t={t}
        />
      )}
      {isOffline && (
        <div
          style={{
            background: '#ef4444',
            color: '#fff',
            textAlign: 'center',
            paddingTop: 'calc(8px + env(safe-area-inset-top))',
            paddingRight: 'max(8px, env(safe-area-inset-right))',
            paddingBottom: 8,
            paddingLeft: 'max(8px, env(safe-area-inset-left))',
            fontSize: 13,
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            zIndex: 9999,
          }}
        >
          Sem conexão com a internet. Algumas funções podem não funcionar.
        </div>
      )}
      <div className="flex-1 min-h-0">
        <Layout
          activeView={activeView}
          setActiveView={setActiveView}
          onQuickAdd={
            showQuickActions(activeView)
              ? () => {
                  setQuickAddStep(1);
                  setQuickAddSearch('');
                  setIsQuickAddOpen(true);
                }
              : undefined
          }
          quickAddBlocked={
            isQuickAddOpen || isTransactionModalOpen || isCustomerModalOpen || isEditCustomerModalOpen
          }
          language={language}
          setLanguage={setLanguage}
          isPro={plan.hasAI}
          onUpgrade={() => {
            if (canShowCheckout()) {
              setPlanLimitReason(null);
              setActiveView(AppView.SUBSCRIPTIONS);
            }
          }}
          user={user}
          onLogout={handleLogout}
          refundsCount={
            merchantCustomersWithBalance.filter(
              (c) => c.rawBalance < 0 && c.overpaymentStrategy === 'RETURN',
            ).length
          }
          ownerExpensesCount={ownerExpenses.filter((e) => !e.isPaid).length}
          isAdmin={user?.role === 'admin'}
        >
          {activeView === AppView.TRANSACTION_DETAIL && selectedTransaction && (
            <TransactionDetailView
              transaction={selectedTransaction}
              customer={customers.find((item) => item.id === selectedTransaction.customerId)}
              user={user}
              formatCurrency={formatCurrency}
              onBack={() => setActiveView(AppView.CUSTOMER_DETAIL)}
              onEdit={() => {
                setEditTransactionData(selectedTransaction);
                setTransactionType(selectedTransaction.type);
                setIsTransactionModalOpen(true);
                setActiveView(AppView.CUSTOMER_DETAIL);
              }}
              canCancel={
                selectedTransaction.ownerUserId === user?.id ||
                customers.find((item) => item.id === selectedTransaction.customerId)?.counterpartClosed === true
              }
              onCancel={async () => {
                if (await cancelTransaction(selectedTransaction.id)) {
                  setTransactions((prev) => prev.map((tx) => tx.id === selectedTransaction.id ? { ...tx, status: 'CANCELLED' } : tx));
                } else {
                  showToast('Não foi possível cancelar este lançamento. Ele pode já ter sido atualizado.');
                }
              }}
            />
          )}
        <CompleteSignupGate
          open={needsPhoneCompletion(user)}
          onSaved={(phone) => {
            setUser((current) => (current ? { ...current, phone } : current));
          }}
        />

          {activeView === AppView.DASHBOARD && (
            <DashboardView
              stats={stats}
              formatCurrency={formatCurrency}
              navigateToCustomer={navigateToCustomer}
              setActiveView={setActiveView}
          notificationCount={inboxCount}
              onNotifications={() => {
                setActiveView(AppView.NOTIFICATIONS);
              }}
              isPro={isPro}
              adPlan={
                user?.role === 'admin'
                  ? 'admin'
                  : plan.type === 'PRO'
                    ? 'pro'
                    : plan.type === 'ENTERPRISE'
                      ? 'enterprise'
                      : 'free'
              }
              flowOpen={
                isQuickAddOpen
                || isCustomerModalOpen
                || isEditCustomerModalOpen
                || isTransactionModalOpen

              }
              t={t}
              userName={user?.name}
              customersWithBalance={merchantCustomersWithBalance}
              onNewDebt={() => {
                setQuickAddType('DEBT');
                setQuickAddStep(2);
                setQuickAddSearch('');
                setIsQuickAddOpen(true);
              }}
              onReceive={() => {
                setQuickAddType('PAYMENT');
                setQuickAddStep(2);
                setQuickAddSearch('');
                setIsQuickAddOpen(true);
              }}
              onNewCustomer={() => setIsCustomerModalOpen(true)}
              transactions={merchantTransactions}
              onOpenCustomer={navigateToCustomer}
              canUpgrade={canShowCheckout()}
              onUpgrade={() => {
                if (canShowCheckout()) setActiveView(AppView.SUBSCRIPTIONS);
              }}
              language={language}
              onLanguage={() => setLanguage(language === 'pt-BR' ? 'en' : 'pt-BR')}
            />
          )}
          {activeView === AppView.CUSTOMERS && (
            <CustomersListView
              customers={customerListRows}
              search={searchTerm}
              onSearch={setSearchTerm}
              onOpen={navigateToCustomer}
              onNew={() => setIsCustomerModalOpen(true)}
              formatCurrency={formatCurrency}
              planLimit={plan.maxCustomers}
              onToggleActive={async (customer) => {
                const isActive = customer.isActive === false;
                const result = await updateCustomerActiveStatus(customer.id, isActive);
                if (result.error) {
                  showToast(result.error);
                  return;
                }
                setCustomers((previous) => previous.map((item) => item.id === customer.id ? { ...item, isActive } : item));
                showToast(isActive ? 'Cliente reativado.' : 'Cliente inativado. O histórico foi preservado.');
              }}
            />
          )}
          {(activeView === AppView.CUSTOMER_DETAIL || (isTransactionModalOpen && pendingQuickTransactionOpen.current)) && (
            <CustomerDetailView
              selectedCustomer={selectedCustomer}
              navigateToTransaction={navigateToTransaction}
              transactions={transactions}
              setTransactions={setTransactions}
              setActiveView={setActiveView}
              setTransactionType={setTransactionType}
              setIsTransactionModalOpen={(v: boolean) => {
                if (v) setInstallmentInterestRate(user?.defaultInterestRate ?? 2.5);
                setIsTransactionModalOpen(v);
              }}
              handleGetAdvice={handleGetAdvice}
              isAILoading={isAILoading}
              aiAdvice={aiAdvice}
              setAttachmentToView={setAttachmentToView}
              isPro={isPro}
              setIsUpgradeModalOpen={() => {
                if (canShowCheckout()) {
                  setPlanLimitReason(null);
                  setActiveView(AppView.SUBSCRIPTIONS);
                }
              }}
              handleShareWhatsApp={handleShareWhatsApp}
              deleteCustomer={(id: string) => {
                setCustomers((prev) => prev.filter((c) => c.id !== id));
                setActiveView(AppView.CUSTOMERS);
              }}
              setIsEditCustomerModalOpen={() => setIsEditCustomerModalOpen(true)}
              setCustomers={setCustomers}
              formatCurrency={formatCurrency}
              language={language}
              t={t}
              events={events}
              setEditTransactionData={setEditTransactionData}
              setIsNotesModalOpen={setIsNotesModalOpen}
              handleUpdateNote={handleUpdateNote}
              editingNoteId={editingNoteId}
              setEditingNoteId={setEditingNoteId}
              editingNoteText={editingNoteText}
              setEditingNoteText={setEditingNoteText}
              onPayInstallment={(tx: Transaction, group: InstallmentGroup) => {
                setInstallmentPreFill({
                  amount: group.remainingByTransactionId.get(tx.id) ?? tx.amount,
                  description: `Pagamento Parcela ${tx.installmentNumber}/${tx.totalInstallments} - ${group.baseDescription}`,
                  installmentGroupId: group.groupId,
                  installmentNumber: tx.installmentNumber!,
                  appliesToTransactionId: tx.id,
                });
                setTransactionType('PAYMENT');
                setEditTransactionData(null);
                setInstallmentInterestRate(user?.defaultInterestRate ?? 2.5);
                setIsTransactionModalOpen(true);
              }}
              onSettleInstallmentGroup={(group: InstallmentGroup) => {
                setInstallmentPreFill({
                  amount: group.remaining,
                  description: `Quitação do empréstimo - ${group.baseDescription}`,
                  installmentGroupId: group.groupId,
                  installmentNumber: group.totalInstallments,
                  settlement: true,
                });
                setTransactionType('PAYMENT');
                setEditTransactionData(null);
                setInstallmentInterestRate(user?.defaultInterestRate ?? 2.5);
                setIsTransactionModalOpen(true);
              }}
            />
          )}
          {activeView === AppView.SPLIT_BILL && (
            <SplitBillView
              events={events}
              removeEvent={removeEvent}
              eventsLoading={eventsLoading}
              setIsEventModalOpen={(open: boolean) => {
                if (open && Number.isFinite(plan.maxEvents) && events.length >= plan.maxEvents) {
                  showPlanLimit('eventos', plan.maxEvents);
                  return;
                }
                setIsEventModalOpen(open);
              }}
              setSelectedEventId={setSelectedEventId}
              setActiveView={setActiveView}
              formatCurrency={formatCurrency}
              t={t}
              setTransactions={setTransactions}
              setDebts={setDebts}
              eventLimit={plan.maxEvents}
            />
          )}
          {activeView === AppView.EVENT_DETAIL && (
            <EventDetailView
              selectedEventId={selectedEventId}
              events={events}
              setEvents={setEvents}
              removeEvent={removeEvent}
              setActiveView={setActiveView}
              customers={customers}
              setCustomers={setCustomers}
              transactions={transactions}
              setTransactions={setTransactions}
              debts={debts}
              setDebts={setDebts}
              setOwnerExpenses={setOwnerExpenses}
              formatCurrency={formatCurrency}
              t={t}
              user={user}
              addAuditEntry={addAuditEntry}
              maxParticipantsPerEvent={plan.maxParticipantsPerEvent}
              onParticipantsLimit={() =>
                showPlanLimit('participantes', plan.maxParticipantsPerEvent)
              }
            />
          )}
          {activeView === AppView.RECEIVABLES_LIST && (
            <ReceivablesListView
              receivables={merchantCustomersWithBalance
                .filter((c) => c.rawBalance > 0)
                .sort((a, b) => b.rawBalance - a.rawBalance)}
              formatCurrency={formatCurrency}
              navigateToCustomer={navigateToCustomer}
              t={t}
            />
          )}
          {activeView === AppView.RECEIVED_LIST && (
            <ReceivedPaymentsListView
              rows={sumConfirmedPaymentsByCustomer(merchantTransactions).flatMap((row) => {
                const customer = merchantCustomersWithBalance.find((c) => c.id === row.customerId)
                  || customers.find((c) => c.id === row.customerId && !c.isCounterpart);
                if (!customer) return [];
                return [{
                  id: customer.id,
                  name: customer.name,
                  phone: customer.phone,
                  totalReceived: row.total,
                }];
              })}
              formatCurrency={formatCurrency}
              navigateToCustomer={navigateToCustomer}
            />
          )}
          {activeView === AppView.OVERDUE_LIST && (
            <OverdueCustomersListView
              rows={(() => {
                const now = Date.now();
                const summary = summarizeOverdue(merchantTransactions, merchantCustomersWithBalance, now);
                return merchantCustomersWithBalance
                  .filter((c) => summary.customers.some((item) => item.customerId === c.id))
                  .sort((a, b) => (summary.customers.find((item) => item.customerId === b.id)?.amount ?? 0) - (summary.customers.find((item) => item.customerId === a.id)?.amount ?? 0))
                  .map((c) => ({
                    id: c.id,
                    name: c.name,
                    balance: summary.customers.find((item) => item.customerId === c.id)?.amount ?? 0,
                    count: summary.customers.find((item) => item.customerId === c.id)?.count ?? 0,
                    transactions: (summary.customers.find((item) => item.customerId === c.id)?.transactions ?? [])
                      .flatMap((overdueTx) => {
                        const tx = merchantTransactions.find((item) => item.id === overdueTx.id);
                        if (!tx) return [];
                        return [{ id: tx.id, description: tx.description, amount: overdueTx.amount, dueDate: tx.dueDate,
                          daysOverdue: Math.max(1, Math.floor((now - (tx.dueDate ?? now)) / 86400000)) }];
                      }),
                  }));
              })()}
              total={stats.totalOverdue}
              formatCurrency={formatCurrency}
              navigateToCustomer={navigateToCustomer}
              navigateToTransaction={(customerId, transactionId) => {
                setSelectedCustomerId(customerId);
                navigateToTransaction(transactionId);
              }}
            />
          )}
          {activeView === AppView.DEBTORS_LIST && (
            <DebtorsListView
              debts={debts}
              setDebts={setDebts}
              customers={customers.filter((customer) => !customer.isCounterpart)}
              events={events}
              formatCurrency={formatCurrency}
              navigateToCustomer={navigateToCustomer}
              t={t}
              setTransactions={setTransactions}
            />
          )}

          {activeView === AppView.TO_PAY && (
            <ToPayView
              customers={merchantCustomersWithBalance}
              formatCurrency={formatCurrency}
              navigateToCustomer={navigateToCustomer}
              t={t}
              setTransactions={setTransactions}
            />
          )}
          {activeView === AppView.NOTIFICATIONS && (
            <InboxAprovacoes
              formatCurrency={formatCurrency}
              language={language}
              onChanged={() => { void refreshSyncedInbox(); }}
            />
          )}
          {activeView === AppView.INBOX && (
            <InboxAprovacoes
              formatCurrency={formatCurrency}
              language={language}
              onChanged={() => {
                void refreshSyncedInbox();
              }}
            />
          )}
          {activeView === AppView.MY_DEBTS && <MinhasDividas formatCurrency={formatCurrency} />}
          {activeView === AppView.AUDIT_LOG && <AuditLogView auditLog={auditLog} t={t} />}
          {activeView === AppView.INSIGHTS && (
            <div className="space-y-6 animate-in fade-in duration-200">
              <div className="bg-[var(--fp-navy)] text-white p-10 rounded-t42xl shadow-xl">
                <h2 className="text-3xl font-bold mb-4 flex items-center gap-3">
                  <Sparkles className="w-8 h-8 text-amber-400" /> {t.insights}
                </h2>
                <p className="text-slate-200 text-lg mb-8 leading-relaxed">
                  {t.aiBusinessDescription}
                </p>
                <p className="text-sm text-slate-100 mb-5">Veja sinais do seu movimento e ideias para organizar as cobranças.</p>
                <p className="text-sm text-slate-100 mb-5" role="note">Esta análise usa inteligência artificial e pode estar sujeita aos limites do seu plano. Não há cobrança adicional iniciada por esta tela.</p>
                <button
                  onClick={async () => {
                    setIsAILoading(true);
                    setAIAdvice(null);
                    setAIAdviceError(null);
                    try {
                      const adv = await getGeneralBusinessAdvice(
                        stats.totalReceivable,
                        stats.activeDebtors,
                        language,
                      );
                      setAIAdvice(adv);
                    } catch (error) {
                      setAIAdviceError(error instanceof Error ? error.message : 'A análise está indisponível ou atingiu um limite. Tente novamente mais tarde.');
                    } finally {
                      setIsAILoading(false);
                    }
                  }}
                  disabled={isAILoading}
                  className="bg-[var(--fp-navy)] hover:bg-white text-white hover:text-[var(--fp-navy)] px-8 py-4 rounded-2xl font-bold transition-all flex items-center gap-3"
                >
                  {isAILoading ? (
                    <Loader2 className="w-5 h-5 animate-spin" />
                  ) : (
                    <Sparkles className="w-5 h-5" />
                  )}
                  {t.generateTips}
                </button>
                {aiAdviceError && <p className="mt-4 text-sm text-amber-100" role="alert">{aiAdviceError}</p>}
                {aiAdvice && (
                  <div className="mt-10 p-8 bg-white/5 rounded-3xl backdrop-blur-sm border border-white/10 whitespace-pre-wrap leading-loose text-slate-50">
                    {aiAdvice}
                  </div>
                )}
              </div>
            </div>
          )}

          {activeView === AppView.PROFILE && user && (
            <MinhaConta
              user={user}
              setUser={(nextUser) => setUser(nextUser)}
              onExport={handleExportData}
              onImport={handleImportData}
              onAuditLog={() => setActiveView(AppView.AUDIT_LOG)}
              onDeleteAccount={handleDeleteAccount}
              onDeleteAccountNow={handleDeleteAccountNow}
              onPlan={() => setActiveView(AppView.SUBSCRIPTIONS)}
              planName={plan.type === 'PRO' ? 'Pro' : plan.type === 'ENTERPRISE' ? 'Enterprise' : 'Gratuito'}
              onRegisterLeaveGuard={registerProfileLeaveGuard}
              onForceNavigate={setActiveViewState}
            />
          )}

          {activeView === AppView.MY_EXPENSES && (
            <MyExpensesView
              ownerExpenses={ownerExpenses}
              setOwnerExpenses={setOwnerExpenses}
              formatCurrency={formatCurrency}
              t={t}
            />
          )}
          {activeView === AppView.CUSTOMER_MANAGEMENT && (
            <CustomerManagementView
              customersWithBalance={merchantCustomersWithBalance}
              transactions={merchantTransactions}
              navigateToCustomer={navigateToCustomer}
              formatCurrency={formatCurrency}
              t={t}
            />
          )}
          {activeView === AppView.SUBSCRIPTIONS && <UpgradePlano notice={planLimitReason} />}
          {activeView === AppView.HELP && <HelpView />}
          {activeView === AppView.STATEMENT && (
            <StatementView
              transactions={merchantTransactions}
              customers={customers.filter((customer) => !customer.isCounterpart)}
              formatCurrency={formatCurrency}
            />
          )}
          {activeView === AppView.MENU && (
            <MenuView
              isAdmin={user?.role === 'admin'}
              isPro={plan.hasAI}
              onOpen={setActiveView}
              onSubscriptions={() => setActiveView(AppView.SUBSCRIPTIONS)}
              onLogout={handleLogout}
            />
          )}
          {activeView === AppView.ADMIN && user && adminPanelFor(user.role) && (
            <AdminPanel currentUserId={user.id} />
          )}
        </Layout>
        {isQuickAddOpen && (
          <FullScreenModal
            initialFocusRef={quickAddSearchInput}
            onClose={() => { setIsQuickAddOpen(false); setQuickAddSearch(''); setQuickAddStep(1); }}
          >
            <div
              className="fp-page-slide"
              style={{
                position: 'fixed',
                top: 0,
                right: 0,
                bottom: 76,
                left: 0,
                zIndex: 29,
                background: 'var(--fp-bg)',
                display: 'flex',
                flexDirection: 'column',
              }}
            >
              <PageHeader
                title={
                  quickAddStep === 1
                    ? 'Acesso rápido'
                    : quickAddType === 'DEBT'
                      ? 'Me devem — selecione o cliente'
                      : 'Recebi — selecione o cliente'
                }
                onBack={() => {
                  if (quickAddStep === 2) {
                    setQuickAddStep(1);
                  } else {
                    setIsQuickAddOpen(false);
                    setQuickAddSearch('');
                    setQuickAddStep(1);
                  }
                }}
              />
              {/* Content */}
              <div style={{ flex: 1, overflowY: 'auto' }}>
                <div style={{ maxWidth: 520, margin: '0 auto', padding: '24px 16px' }}>
                  {quickAddStep === 1 ? (
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
                      {[
                        {
                          type: 'DEBT' as const,
                          icon: <ArrowUpRight size={22} strokeWidth={1.5} color="#fff" />,
                          label: 'Me devem',
                          sub: 'Registrar fiado',
                          pillClass: 'fp-quick-pill fp-quick-pill--debt',
                        },
                        {
                          type: 'PAYMENT' as const,
                          icon: <ArrowDownLeft size={22} strokeWidth={1.5} color="#fff" />,
                          label: 'Recebi',
                          sub: 'Registrar recebimento',
                          pillClass: 'fp-quick-pill fp-quick-pill--paid',
                        },
                      ].map((btn) => (
                        <button
                          key={btn.type}
                          type="button"
                          aria-label={btn.label}
                          title={btn.label}
                          onClick={() => {
                            setQuickAddType(btn.type);
                            setQuickAddStep(2);
                          }}
                          style={{
                            display: 'flex',
                            flexDirection: 'column',
                            alignItems: 'center',
                            gap: 12,
                            padding: '28px 16px',
                            background: '#fff',
                            border: '2px solid #E2E8F0',
                            borderRadius: 24,
                            cursor: 'pointer',
                            color: 'inherit',
                            transition: 'transform 150ms',
                          }}
                          onMouseEnter={(e) => (e.currentTarget.style.transform = 'scale(0.97)')}
                          onMouseLeave={(e) => (e.currentTarget.style.transform = 'none')}
                        >
                          <span className={btn.pillClass}>{btn.icon}</span>
                          <div>
                            <p style={{ fontWeight: 900, fontSize: 15, margin: 0 }}>{btn.label}</p>
                            <p style={{ fontSize: 12, color: '#6B7280', margin: '2px 0 0' }}>
                              {btn.sub}
                            </p>
                          </div>
                        </button>
                      ))}
                    </div>
                  ) : (
                    <div>
                      <div style={{ position: 'relative', marginBottom: 16 }}>
                        <Search
                          style={{
                            position: 'absolute',
                            left: 14,
                            top: '50%',
                            transform: 'translateY(-50%)',
                            width: 18,
                            height: 18,
                            color: 'var(--fp-text-muted)',
                          }}
                        />
                        <input
                          ref={quickAddSearchInput}
                          type="text"
                          placeholder="Buscar cliente pelo nome..."
                          value={quickAddSearch}
                          onChange={(e) => setQuickAddSearch(e.target.value)}
                          style={{
                            width: '100%',
                            paddingLeft: 44,
                            paddingRight: 16,
                            paddingTop: 14,
                            paddingBottom: 14,
                            background: 'white',
                            border: '1.5px solid #E2E8F0',
                            borderRadius: 14,
                            fontSize: 15,
                            fontWeight: 600,
                            outline: 'none',
                            boxSizing: 'border-box',
                          }}
                          className="fp-quick-search"
                        />
                      </div>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                        {customers
                          .filter(
                            (c) =>
                              !c.isCounterpart &&
                              (!quickAddSearch.trim() || matchesCustomerSearch(c, quickAddSearch)),
                          )
                          .slice(0, 12)
                          .map((c) => (
                            <button
                              key={c.id}
                              onClick={() => {
                                setIsQuickAddOpen(false);
                                setQuickAddSearch('');
                                setQuickAddStep(1);
                                if (c.counterpartClosed) {
                                  showToast(`${c.name} encerrou a conta. Não é possível criar um lançamento.`);
                                  return;
                                }
                                openQuickTransactionForCustomer(c.id, quickAddType);
                              }}
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: 14,
                                padding: '14px 16px',
                                background: 'white',
                                border: '1px solid #EAEAE5',
                                borderRadius: 16,
                                cursor: 'pointer',
                                textAlign: 'left',
                                transition: 'all 150ms',
                              }}
                              onMouseEnter={(e) => {
                                (e.currentTarget as HTMLButtonElement).style.borderColor =
                                  '#C7D2FE';
                                (e.currentTarget as HTMLButtonElement).style.boxShadow =
                                  '0 2px 8px rgba(43,47,119,0.1)';
                              }}
                              onMouseLeave={(e) => {
                                (e.currentTarget as HTMLButtonElement).style.borderColor =
                                  '#F1F5F9';
                                (e.currentTarget as HTMLButtonElement).style.boxShadow = 'none';
                              }}
                            >
                              <div
                                style={{
                                  width: 44,
                                  height: 44,
                                  borderRadius: 14,
                                  background: '#ECEDF7',
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  fontWeight: 600,
                                  fontSize: 15,
                                  color: '#2B2F77',
                                  flexShrink: 0,
                                }}
                              >
                                {c.name.charAt(0).toUpperCase()}
                              </div>
                              <div style={{ flex: 1 }}>
                                <p
                                  style={{
                                    fontWeight: 600,
                                    fontSize: 15,
                                    color: '#1A1A1A',
                                    margin: 0,
                                  }}
                                >
                                  {c.name}
                                </p>
                                <p style={{ fontSize: 13, color: '#5C5C5C', margin: '2px 0 0' }}>
                                  {c.counterpartClosed
                                    ? 'conta encerrada'
                                    : c.phone ? formatPhoneDisplay(c.phone) : 'Sem telefone'}
                                </p>
                              </div>
                              <ChevronRight
                                style={{ width: 16, height: 16, color: '#CBD5E1', flexShrink: 0 }}
                              />
                            </button>
                          ))}
                        {quickAddSearch.trim() &&
                          customers.filter((c) =>
                            !c.isCounterpart && matchesCustomerSearch(c, quickAddSearch),
                          ).length === 0 && (
                            <button
                              onClick={() => {
                                setPendingNewCustomerName(quickAddSearch);
                                setPendingTransactionAfterCreate(true);
                                setIsQuickAddOpen(false);
                                setQuickAddSearch('');
                                setQuickAddStep(1);
                                setIsCustomerModalOpen(true);
                              }}
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: 14,
                                padding: '14px 16px',
                                background: 'var(--fp-navy-soft)',
                                border: '2px dashed var(--fp-border)',
                                borderRadius: 16,
                                cursor: 'pointer',
                                textAlign: 'left',
                              }}
                            >
                              <div
                                style={{
                                  width: 44,
                                  height: 44,
                                  borderRadius: 14,
                                  background: 'var(--fp-navy)',
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  flexShrink: 0,
                                }}
                              >
                                <UserPlus style={{ width: 20, height: 20, color: 'white' }} />
                              </div>
                              <div>
                                <p style={{ fontWeight: 800, color: 'var(--fp-navy)', margin: 0 }}>
                                  Cadastrar &quot;{quickAddSearch}&quot;
                                </p>
                                <p style={{ fontSize: 12, color: 'var(--fp-navy)', margin: '2px 0 0' }}>
                                  Novo cliente
                                </p>
                              </div>
                            </button>
                          )}
                        {!quickAddSearch.trim() && customers.length === 0 && (
                          <div style={{ textAlign: 'center', padding: '40px 0', color: 'var(--fp-text-muted)' }}>
                            <Users style={{ width: 40, height: 40, margin: '0 auto 8px' }} />
                            <p style={{ fontWeight: 700 }}>Nenhum cliente cadastrado ainda</p>
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </FullScreenModal>
        )}

        {isNotesModalOpen && selectedCustomer && (
          <FullScreenModal onClose={() => setIsNotesModalOpen(false)}>
            <div
              className="fp-page-slide"
              style={{
                position: 'fixed',
                inset: 0,
                zIndex: 200,
                background: '#F8FAFC',
                display: 'flex',
                flexDirection: 'column',
              }}
            >
              {/* Header */}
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
                  background: '#2B2F77',
                }}
              >
                <button
                  onClick={() => setIsNotesModalOpen(false)}
                  style={{
                    width: 38,
                    height: 38,
                    borderRadius: 12,
                    background: 'rgba(255,255,255,0.15)',
                    border: 'none',
                    cursor: 'pointer',
                    color: 'white',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  <ArrowLeft style={{ width: 20, height: 20 }} />
                </button>
                <div style={{ flex: 1 }}>
                  <p
                    style={{
                      fontSize: 17,
                      fontWeight: 900,
                      color: 'white',
                      margin: 0,
                      lineHeight: 1.2,
                    }}
                  >
                    {t.notesHistory}
                  </p>
                  <p style={{ fontSize: 12, color: 'rgba(255,255,255,0.6)', margin: 0 }}>
                    {selectedCustomer.name}
                  </p>
                </div>
              </div>
              <div style={{ flex: 1, overflowY: 'auto' }}>
                <div style={{ maxWidth: 520, margin: '0 auto', padding: '24px 16px' }}>
                  {/* Filter */}
                  <div style={{ display: 'flex', gap: 12, marginBottom: 20, alignItems: 'center' }}>
                    <div style={{ flex: 1, position: 'relative' }}>
                      <Filter
                        style={{
                          position: 'absolute',
                          left: 14,
                          top: '50%',
                          transform: 'translateY(-50%)',
                          width: 16,
                          height: 16,
                          color: 'var(--fp-text-muted)',
                        }}
                      />
                      <BrDateField
                        ariaLabel="Filtrar anotações por data"
                        value={noteFilterDate}
                        onChange={setNoteFilterDate}
                        style={{
                          width: '100%',
                          paddingLeft: 40,
                          paddingRight: 16,
                          paddingTop: 12,
                          paddingBottom: 12,
                          background: 'white',
                          border: '1.5px solid #E2E8F0',
                          borderRadius: 12,
                          fontWeight: 700,
                          outline: 'none',
                          boxSizing: 'border-box',
                        }}
                      />
                    </div>
                    {noteFilterDate && (
                      <button
                        onClick={() => setNoteFilterDate('')}
                        style={{
                          padding: '8px 16px',
                          fontSize: 12,
                          fontWeight: 900,
                          color: 'var(--fp-navy)',
                          background: 'var(--fp-navy-soft)',
                          border: 'none',
                          borderRadius: 10,
                          cursor: 'pointer',
                          textTransform: 'uppercase',
                        }}
                      >
                        Limpar
                      </button>
                    )}
                  </div>
                  {/* Notes list */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                    {(selectedCustomer.notes || [])
                      .filter(
                        (n) =>
                          !noteFilterDate ||
                          formatBrDate(n.createdAt) === formatBrDate(noteFilterDate),
                      )
                      .slice()
                      .reverse()
                      .map((note: CustomerNote) => (
                        <div
                          key={note.id}
                          style={{
                            background: 'white',
                            borderRadius: 16,
                            border: '1px solid #E2E8F0',
                            padding: '20px 20px 16px',
                            position: 'relative',
                          }}
                        >
                          {editingNoteId === note.id ? (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                              <textarea
                                value={editingNoteText}
                                onChange={(e) => setEditingNoteText(e.target.value)}
                                autoFocus
                                style={{
                                  width: '100%',
                                  padding: 14,
                                  background: '#F8FAFC',
                                  border: '1.5px solid var(--fp-navy)',
                                  borderRadius: 12,
                                  fontWeight: 700,
                                  fontSize: 14,
                                  outline: 'none',
                                  minHeight: 80,
                                  resize: 'none',
                                  boxSizing: 'border-box',
                                }}
                              />
                              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
                                <button
                                  onClick={() => setEditingNoteId(null)}
                                  style={{
                                    padding: '8px 16px',
                                    fontSize: 12,
                                    fontWeight: 900,
                                    color: 'var(--fp-text-muted)',
                                    background: 'none',
                                    border: 'none',
                                    cursor: 'pointer',
                                    textTransform: 'uppercase',
                                  }}
                                >
                                  Cancelar
                                </button>
                                <button
                                  onClick={() => handleUpdateNote(note.id)}
                                  style={{
                                    padding: '8px 16px',
                                    fontSize: 12,
                                    fontWeight: 900,
                                    color: 'white',
                                    background: 'var(--fp-navy)',
                                    border: 'none',
                                    borderRadius: 10,
                                    cursor: 'pointer',
                                    textTransform: 'uppercase',
                                  }}
                                >
                                  Salvar
                                </button>
                              </div>
                            </div>
                          ) : (
                            <>
                              <p
                                style={{
                                  color: '#334155',
                                  fontWeight: 700,
                                  lineHeight: 1.6,
                                  whiteSpace: 'pre-wrap',
                                  paddingRight: 56,
                                  margin: 0,
                                }}
                              >
                                {note.text}
                              </p>
                              <p
                                style={{
                                  fontSize: 12,
                                  color: 'var(--fp-text-muted)',
                                  marginTop: 10,
                                  fontWeight: 800,
                                  textTransform: 'uppercase',
                                  letterSpacing: '0.08em',
                                  marginBottom: 0,
                                }}
                              >
                                {formatBrDateTime(note.createdAt)}
                              </p>
                              <div
                                style={{
                                  position: 'absolute',
                                  top: 16,
                                  right: 16,
                                  display: 'flex',
                                  gap: 4,
                                }}
                              >
                                <button
                                  onClick={() => {
                                    setEditingNoteId(note.id);
                                    setEditingNoteText(note.text);
                                  }}
                                  style={{
                                    padding: 8,
                                    background: '#F1F5F9',
                                    border: 'none',
                                    borderRadius: 8,
                                    cursor: 'pointer',
                                    color: 'var(--fp-navy)',
                                    display: 'flex',
                                  }}
                                >
                                  <Edit3 style={{ width: 14, height: 14 }} />
                                </button>
                                <button
                                  onClick={async () => {
                                    if (await confirmDialog(t.confirmDelete, 'Excluir'))
                                      setCustomers((prev) =>
                                        prev.map((c) =>
                                          c.id === selectedCustomer.id
                                            ? {
                                                ...c,
                                                notes: (c.notes || []).filter(
                                                  (n) => n.id !== note.id,
                                                ),
                                              }
                                            : c,
                                        ),
                                      );
                                  }}
                                  style={{
                                    padding: 8,
                                    background: '#FEF2F2',
                                    border: 'none',
                                    borderRadius: 8,
                                    cursor: 'pointer',
                                    color: '#EF4444',
                                    display: 'flex',
                                  }}
                                >
                                  <Trash2 style={{ width: 14, height: 14 }} />
                                </button>
                              </div>
                            </>
                          )}
                        </div>
                      ))}
                    {(selectedCustomer.notes || []).length === 0 && (
                      <div
                        style={{
                          padding: '60px 0',
                          textAlign: 'center',
                          color: 'var(--fp-text-muted)',
                          fontStyle: 'italic',
                        }}
                      >
                        Nenhuma nota encontrada.
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </FullScreenModal>
        )}

        {(isCustomerModalOpen || isEditCustomerModalOpen) && (
          <FullScreenModal onClose={() => { setDuplicateCustomer(null); setCustomerFormWarning(''); setIsCustomerModalOpen(false); setIsEditCustomerModalOpen(false); setPendingTransactionAfterCreate(false); setPendingNewCustomerName(''); }}>
            <div
              className="fp-page-slide fp-customer-form-page"
              style={{
                position: 'fixed',
                inset: 0,
                zIndex: 200,
                background: '#F8FAFC',
                display: 'flex',
                flexDirection: 'column',
              }}
            >
              <PageHeader
                title={isEditCustomerModalOpen ? t.editCustomer : t.addNewCustomer}
                onBack={() => {
                  setDuplicateCustomer(null);
                  setCustomerFormWarning('');
                  setIsCustomerModalOpen(false);
                  setIsEditCustomerModalOpen(false);
                  setPendingTransactionAfterCreate(false);
                  setPendingNewCustomerName('');
                }}
              />
              <div className="fp-customer-form-scroll">
                <div className="fp-customer-form-content">
                  <form
                    noValidate
                    onSubmit={async (e) => {
                      e.preventDefault();
                      if (savingCustomerRef.current) return;
                      const fd = new FormData(e.currentTarget);
                      const name = String(fd.get('name') ?? '').trim();
                      const nameError = validateCustomerName(name);
                      if (nameError) {
                        setCustomerNameError(nameError);
                        return;
                      }
                      setCustomerNameError('');
                      savingCustomerRef.current = true;
                      setSavingCustomer(true);
                      try {
                        setCustomerFormWarning('');
                        const typedPhone = (fd.get('phone') as string).trim();
                        const typedDigits = typedPhone.replace(/\D/g, '');
                        const previousPhone =
                          (isEditCustomerModalOpen
                            ? customers.find((c) => c.id === selectedCustomerId)?.phone
                            : '') || '';
                        const phone =
                          previousPhone.replace(/\D/g, '') === typedDigits ? previousPhone : typedDigits;
                        const cData = {
                          name,
                          phone,
                          email: fd.get('email') as string,
                          pixKey: fd.get('pixKey') as string,
                        };
                        const phoneDigits = (cData.phone || '').replace(/\D/g, '');
                        const phoneError = customerPhoneError(phoneDigits);
                        if (phoneError) {
                          showToast(t.phoneInvalid || phoneError);
                          return;
                        }
                        const ignoreId = isEditCustomerModalOpen ? selectedCustomerId : null;
                        const normalizedPhone = normalizeCustomerPhone(cData.phone);
                        const phoneOwner = normalizedPhone
                          ? customers.find(
                              (c) =>
                                c.id !== ignoreId &&
                                normalizeCustomerPhone(c.phone) === normalizedPhone,
                            )
                          : undefined;
                        if (!isEditCustomerModalOpen && !canAddCustomer() && !phoneOwner) {
                          showPlanLimit('clientes', plan.maxCustomers);
                          return;
                        }
                        if (phoneOwner) {
                          setDuplicateCustomer({
                            id: phoneOwner.id,
                            message: `Já existe ${phoneOwner.name} com esse número`,
                          });
                          return;
                        }
                        setDuplicateCustomer(null);
                        const sameName = customers.find(
                          (c) =>
                            c.id !== ignoreId &&
                            c.name.trim().toLowerCase() === cData.name.trim().toLowerCase(),
                        );
                        if (sameName) {
                          showToast(`Já existe ${sameName.name} com esse nome. O cadastro segue.`);
                        }
                        const editing = isEditCustomerModalOpen;
                        const existing = editing
                          ? customers.find((c) => c.id === selectedCustomerId)
                          : undefined;
                        const draftId = editing ? selectedCustomerId || '' : generateId();
                        const draft = {
                          ...(existing ?? {
                            notes: [],
                            createdAt: Date.now(),
                            overpaymentStrategy: 'PROFIT' as const,
                          }),
                          ...cData,
                          id: draftId,
                        };
                        if (user && draftId) {
                          const saved = await saveCustomerToServer(
                            draft,
                            editing && Boolean(existing),
                          );
                          if (saved && saved !== 'offline') {
                            if (
                              saved.message === 'Esse telefone é o seu.' ||
                              saved.message === 'Esse e-mail é o seu.'
                            ) {
                              setCustomerFormWarning(saved.message);
                              return;
                            }
                            if (saved.code === 'PLAN_LIMIT') {
                              showPlanLimit(
                                'clientes',
                                limitCountFromServer(saved.message, plan.maxCustomers),
                              );
                              return;
                            }
                            if (saved.code === 'DUPLICATE_PHONE' && saved.existingCustomerId) {
                              setDuplicateCustomer({
                                id: saved.existingCustomerId,
                                message: saved.message,
                              });
                              return;
                            }
                            if (saved.link_notice) {
                              setCustomerFormWarning(saved.link_notice);
                            } else if (saved.message) {
                              showToast(saved.message);
                              return;
                            }
                          }
                        }
                        if (isEditCustomerModalOpen) {
                          setCustomers((prev) =>
                            prev.map((c) => (c.id === selectedCustomerId ? { ...c, ...cData } : c)),
                          );
                          addAuditEntry(
                            'UPDATE',
                            'CUSTOMER',
                            selectedCustomerId || '',
                            `${user?.name} editou cliente: ${cData.name}`,
                          );
                        } else {
                          const newId = draftId;
                          setCustomers((prev) => [
                            ...prev,
                            {
                              id: newId,
                              ...cData,
                              notes: [],
                              createdAt: draft.createdAt,
                              overpaymentStrategy: 'PROFIT',
                            },
                          ]);
                          addAuditEntry(
                            'CREATE',
                            'CUSTOMER',
                            newId,
                            `${user?.name} cadastrou cliente: ${cData.name}`,
                          );
                          if (pendingTransactionAfterCreate) {
                            openQuickTransactionForCustomer(newId, quickAddType);
                            setPendingTransactionAfterCreate(false);
                            setPendingNewCustomerName('');
                          }
                        }
                        setIsCustomerModalOpen(false);
                        setIsEditCustomerModalOpen(false);
                      } finally {
                        savingCustomerRef.current = false;
                        setSavingCustomer(false);
                      }
                    }}
                    className="fp-customer-form"
                  >
                    {[
                      {
                        title: 'Dados do cliente',
                        fields: [
                          {
                            label: t.fullName,
                            name: 'name',
                            type: 'text',
                            defaultValue: isEditCustomerModalOpen
                              ? customers.find((c) => c.id === selectedCustomerId)?.name
                              : pendingTransactionAfterCreate
                                ? pendingNewCustomerName
                                : '',
                            placeholder: 'Nome completo',
                            autoFocus: true,
                            help: 'Como você chama este cliente.',
                          },
                          {
                            label: t.phoneNumber,
                            name: 'phone',
                            type: 'tel',
                            defaultValue: isEditCustomerModalOpen
                              ? formatPhoneDisplay(customers.find((c) => c.id === selectedCustomerId)?.phone)
                              : '',
                            placeholder: '(00) 00000-0000',
                            autoFocus: false,
                            help: 'Com DDD, para não perder o cadastro.',
                          },
                        ],
                      },
                      {
                        title: 'Contato e Pix',
                        fields: [
                          {
                            label: t.email,
                            name: 'email',
                            type: 'email',
                            defaultValue: isEditCustomerModalOpen
                              ? customers.find((c) => c.id === selectedCustomerId)?.email
                              : '',
                            placeholder: 'email@exemplo.com',
                            autoFocus: false,
                            help: 'Opcional.',
                          },
                          {
                            label: t.pixKeyLabel,
                            name: 'pixKey',
                            type: 'text',
                            defaultValue: isEditCustomerModalOpen
                              ? customers.find((c) => c.id === selectedCustomerId)?.pixKey
                              : '',
                            placeholder: t.pixKeyPlaceholder,
                            autoFocus: false,
                            help: 'Opcional.',
                          },
                        ],
                      },
                    ].map((section) => (
                      <div key={section.title} className="fp-form-card">
                        <h2>{section.title}</h2>
                        {section.fields.map((field) => (
                          <label key={field.name} className="fp-field">
                            {field.label}
                            <input
                              name={field.name}
                              aria-label={field.label}
                              onInput={() => {
                                if (field.name === 'name') setCustomerNameError('');
                              }}
                              type={field.type}
                              defaultValue={field.defaultValue || ''}
                              placeholder={field.placeholder}
                              autoFocus={field.autoFocus}
                            />
                            <small>{field.help}</small>
                            {field.name === 'name' && customerNameError ? (
                              <p role="alert" style={{ color: '#DC2626', fontWeight: 700, marginTop: 8 }}>
                                {customerNameError}
                              </p>
                            ) : null}
                          </label>
                        ))}
                      </div>
                    ))}
                    {customerFormWarning && (
                      <p
                        role="alert"
                        style={{ color: '#b45309', fontWeight: 700, marginBottom: 12 }}
                      >
                        {customerFormWarning}
                      </p>
                    )}
                    {duplicateCustomer && (
                      <DuplicateCustomerNotice
                        message={duplicateCustomer.message}
                        onOpen={() => openExistingCustomer(duplicateCustomer.id)}
                      />
                    )}
                    <div className="fp-save-dock fp-customer-form-dock">
                    <SaveButton
                      saving={savingCustomer}
                      label={isEditCustomerModalOpen ? 'Salvar alterações' : 'Salvar'}
                      style={{
                        width: '100%',
                        padding: '16px',
                        borderRadius: 16,
                        border: 'none',
                        cursor: savingCustomer ? 'not-allowed' : 'pointer',
                        fontWeight: 600,
                        fontSize: 15,
                        color: 'white',
                        background: 'var(--fp-navy)',
                        boxShadow: 'none',
                        marginTop: 8,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 8,
                        opacity: savingCustomer ? 0.7 : 1,
                      }}
                    />
                    </div>
                  </form>
                </div>
              </div>
            </div>
          </FullScreenModal>
        )}

        {isTransactionModalOpen && (
          <FullScreenModal onClose={() => { setIsTransactionModalOpen(false); setInstallmentPreFill(null); }}>
            <div
              className="fp-page-slide"
              style={{
                position: 'fixed',
                inset: 0,
                zIndex: 200,
                background: '#F8FAFC',
                display: 'flex',
                flexDirection: 'column',
              }}
            >
              <PageHeader
                title={
                  editTransactionData
                    ? 'Editar lançamento'
                    : transactionType === 'DEBT'
                      ? 'Me devem'
                      : transactionType === 'PAYMENT'
                        ? 'Recebi'
                        : transactionType === 'ABATIMENTO'
                          ? 'Dinheiro a devolver'
                          : transactionType === 'REFUND'
                            ? 'Devolução'
                            : t.addPayment
                }
                subtitle={selectedCustomer?.name || ''}
                onBack={() => {
                  setIsTransactionModalOpen(false);
                  setInstallmentPreFill(null);
                }}
              />
              <div style={{ flex: 1, overflowY: 'auto' }}>
                <div style={{ maxWidth: 520, margin: '0 auto', padding: '24px 16px' }}>
                  {selectedCustomer && (
                    <CurrentBalanceBanner
                      rawBalance={selectedCustomer.rawBalance}
                      formatCurrency={formatCurrency}
                    />
                  )}
                  <form noValidate onSubmit={addTransaction} className="fp-entry space-y-6">
                    {installmentPreFill && (
                      <div className="flex items-center gap-3 p-4 bg-slate-100 rounded-2xl border border-slate-200">
                        <svg
                          xmlns="http://www.w3.org/2000/svg"
                          width="20"
                          height="20"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="var(--fp-navy)"
                          strokeWidth="2.5"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        >
                          <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
                          <line x1="16" y1="2" x2="16" y2="6" />
                          <line x1="8" y1="2" x2="8" y2="6" />
                          <line x1="3" y1="10" x2="21" y2="10" />
                        </svg>
                        <p className="text-sm font-semibold text-slate-700">
                          {installmentPreFill.settlement
                            ? 'Quitação do empréstimo pré-preenchida com o saldo restante'
                            : `Pagamento de parcela ${installmentPreFill.installmentNumber} pré-preenchido`}
                        </p>
                      </div>
                    )}
                    <div className="fp-form-card">
                      <h2>Valor e descrição</h2>
                      <label className="fp-label">
                        {t.amount} (R$)
                      </label>
                      <CurrencyInput
                        aria-label={t.amount}
                        value={currentAmountValue}
                        autoFocus
                        onChange={(next) => {
                          setCurrentAmountValue(next);
                          if (amountError) setAmountError('');
                        }}
                        className="w-full px-5 py-4 bg-white border border-[#EAEAE5] rounded-xl text-base font-medium focus:outline-none focus:border-[#1B2450]"
                      />
                      {amountError ? (
                        <p role="alert" className="text-sm font-bold text-red-600 mt-2">
                          {amountError}
                        </p>
                      ) : null}
                      {transactionType === 'PAYMENT' &&
                        selectedCustomer &&
                        selectedCustomer.rawBalance > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              const valor = Math.round(selectedCustomer.rawBalance * 100) / 100;
                              setCurrentAmountValue(valor);
                              setAmountError('');
                            }}
                            className="mt-3 w-full min-h-12 py-3 rounded-full font-semibold text-base text-white"
                            style={{ background: 'var(--fp-navy)' }}
                          >
                            Quitar
                          </button>
                        )}
                      {selectedCustomer && (
                        <WholeBalanceButton
                          type={transactionType}
                          rawBalance={balanceBeforeEdit(
                            selectedCustomer.rawBalance,
                            editTransactionData,
                          )}
                          onFill={(valor) => {
                            setCurrentAmountValue(valor);
                            setAmountError('');
                          }}
                        />
                      )}
                    <div>
                      <label className="fp-label">
                        {t.description}
                      </label>
                      <input
                        aria-label={t.description}
                        name="description"
                        value={draftDescription}
                        onChange={(e) => {
                          setDraftDescription(e.target.value);
                          if (descriptionError) setDescriptionError('');
                        }}
                        className="w-full px-5 py-4 bg-white border-2 border-[#CCD2E9] rounded-t42md font-bold focus:outline-none focus:border-[#1B2450]"
                      />
                      {descriptionError ? (
                        <p role="alert" className="text-sm font-bold text-red-600 mt-2">
                          {descriptionError}
                        </p>
                      ) : null}
                      {transactionType === 'ABATIMENTO' && (
                          <p className="text-xs text-slate-600 font-bold mt-1">
                          Ex: Recebido em mercadoria, serviço prestado, troca, etc.
                        </p>
                      )}
                    </div>
                    </div>
                    <div className="fp-form-card">
                      <h2>Vencimento e evento</h2>
                      <label className="fp-label">
                        {t.relatedEvent}
                      </label>
                      <select
                        name="eventId"
                        defaultValue={editTransactionData?.eventId || ''}
                        className="w-full px-5 py-3 bg-white border-2 border-[#CCD2E9] rounded-t42md font-bold focus:outline-none focus:border-[#1B2450]"
                      >
                        <option value="">Nenhum evento</option>
                        {/* Alteração crítica: Mostrar TODOS os eventos para permitir vínculo retroativo */}
                        {events.map((ev) => (
                          <option key={ev.id} value={ev.id}>
                            {ev.name} ({formatBrDate(ev.date)})
                          </option>
                        ))}
                      </select>
                    {transactionType === 'DEBT' ? (
                      <div>
                        <label className="fp-label">
                          {t.dueDate}
                        </label>
                        <BrDateField
                          ariaLabel={t.dueDate}
                          value={dueDateInput}
                          onChange={setDueDateInput}
                          className="w-full px-5 py-3 bg-white border-2 border-[#CCD2E9] rounded-t42md font-bold focus:outline-none focus:border-[#1B2450]"
                        />
                      </div>
                    ) : (
                      <div>
                        <label className="fp-label">
                          {t.paymentMethod}
                        </label>
                        <select
                          name="paymentMethod"
                          className="w-full px-5 py-3 bg-white border-2 border-[#CCD2E9] rounded-t42md font-bold focus:outline-none focus:border-[#1B2450]"
                        >
                          <option value="PIX">Pix</option>
                          <option value="CREDIT_CARD">Cartão Crédito</option>
                          <option value="DEBIT_CARD">Cartão Débito</option>
                          <option value="COMPENSATION">{t.compensation}</option>
                        </select>
                      </div>
                    )}
                    </div>
                    <div className="fp-form-card">
                      <h2>Comprovante</h2>
                      <label className="fp-label">
                        Comprovante (opcional)
                      </label>
                      <div className="grid grid-cols-2 gap-3">
                        <label className="fp-file-btn">
                          <Camera className="w-4 h-4" />
                          <span>Tirar foto</span>
                          <input
                            type="file"
                            accept="image/jpeg,image/png,image/webp,application/pdf,.heic,.heif"
                            capture="environment"
                            name="attachment"
                            className="hidden"
                          />
                        </label>
                        <label className="fp-file-btn">
                          <Upload className="w-4 h-4" />
                          <span>Escolher arquivo</span>
                          <input
                            type="file"
                            accept="image/jpeg,image/png,image/webp,application/pdf,.heic,.heif"
                            name="attachment_file"
                            className="hidden"
                          />
                        </label>
                      </div>
                    </div>
                    {transactionType === 'DEBT' && !editTransactionData && (
                      <div className="fp-form-card">
                        <h2>Parcelamento</h2>
                        <Switch
                          checked={isInstallment}
                          onChange={setIsInstallment}
                          label="Compra parcelada"
                        />
                        {isInstallment && (
                          <div className="space-y-3">
                            <div className="flex items-center gap-3">
                              <div className="flex-1">
                                <label className="fp-label">
                                  Parcelas
                                </label>
                                <select
                                  value={installmentCount}
                                  onChange={(e) => setInstallmentCount(parseInt(e.target.value))}
                                  className="w-full px-4 py-3 bg-white rounded-xl border-none font-bold text-lg"
                                >
                                  {Array.from({ length: 24 }, (_, i) => i + 2).map((n) => (
                                    <option key={n} value={n}>
                                      {n}x
                                    </option>
                                  ))}
                                </select>
                              </div>
                              <div className="flex-1">
                                <label className="fp-label">
                                  Valor/parcela
                                </label>
                                <p className="px-4 py-3 bg-white rounded-xl font-bold text-lg text-slate-800">
                                  {currentAmountValue != null && currentAmountValue > 0 ? (
                                    formatCurrency(
                                      Math.round(
                                        calcInstallment(
                                          currentAmountValue,
                                          hasInterest ? installmentInterestRate : 0,
                                          installmentCount,
                                        ) * 100,
                                      ) / 100,
                                    )
                                  ) : (
                                    <span className="text-slate-300 text-base font-bold">
                                      Informe o valor
                                    </span>
                                  )}
                                </p>
                              </div>
                            </div>
                            {currentAmountValue != null &&
                              currentAmountValue > 0 &&
                              (() => {
                                const installmentVal =
                                  Math.round(
                                    calcInstallment(
                                      currentAmountValue,
                                      hasInterest ? installmentInterestRate : 0,
                                      installmentCount,
                                    ) * 100,
                                  ) / 100;
                                const total =
                                  Math.round(installmentVal * installmentCount * 100) / 100;
                                const interest =
                                  Math.round((total - currentAmountValue) * 100) / 100;
                                return (
                                  <div className="flex items-center justify-between px-2 py-2 bg-white/60 rounded-xl text-xs font-bold text-slate-500">
                                    <span>
                                      Total:{' '}
                                      <span className="text-slate-800">
                                        {formatCurrency(total)}
                                      </span>
                                    </span>
                                    {hasInterest && interest > 0 && (
                                      <span className="text-amber-600">
                                        Juros: +{formatCurrency(interest)}
                                      </span>
                                    )}
                                  </div>
                                );
                              })()}
                            <Switch
                              checked={hasInterest}
                              onChange={setHasInterest}
                              label="Cobrar juros compostos"
                            />
                            {hasInterest && (
                              <div className="flex items-center gap-3">
                                <div className="flex-1">
                                  <label className="fp-label">
                                    Taxa % ao mês
                                  </label>
                                  <input
                                    type="number"
                                    step="0.1"
                                    min="0"
                                    max="100"
                                    value={installmentInterestRate}
                                    onChange={(e) =>
                                      setInstallmentInterestRate(parseFloat(e.target.value) || 0)
                                    }
                                    className="w-full px-4 py-3 bg-white rounded-xl border-none font-bold"
                                  />
                                </div>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    )}
                    <div className="fp-save-dock">
                    <SaveButton
                      saving={savingTransaction}
                      label={editTransactionData ? 'Salvar alterações' : t.confirmTransaction}
                      aria-label={savingTransaction ? 'Aguarde enquanto o lançamento é enviado' : undefined}
                      style={{
                        width: '100%',
                        padding: '16px',
                        borderRadius: 14,
                        border: 'none',
                        cursor: savingTransaction ? 'not-allowed' : 'pointer',
                        fontWeight: 600,
                        fontSize: 15,
                        color: 'white',
                        background: '#2B2F77',
                        boxShadow: 'none',
                        marginTop: 8,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 8,
                        opacity: savingTransaction ? 0.7 : 1,
                      }}
                    />
                    </div>
                  </form>
                </div>
              </div>
            </div>
          </FullScreenModal>
        )}

        {isEventModalOpen && (
          <FullScreenModal onClose={() => setIsEventModalOpen(false)}>
            <div
              className="fp-page-slide"
              style={{
                position: 'fixed',
                inset: 0,
                zIndex: 200,
                background: '#F8FAFC',
                display: 'flex',
                flexDirection: 'column',
              }}
            >
              <PageHeader title={t.newEvent} onBack={() => setIsEventModalOpen(false)} />
              <div style={{ flex: 1, overflowY: 'auto' }}>
                <div style={{ maxWidth: 520, margin: '0 auto', padding: '24px 16px' }}>
                  <form
                    noValidate
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (savingEventRef.current) return;
                      const fd = new FormData(e.currentTarget);
                      const eventName = String(fd.get('name') ?? '').trim();
                      const eventDate = String(fd.get('eventDate') ?? '');
                      if (!eventName) {
                        setEventNameError('Informe o nome do evento');
                        return;
                      }
                      setEventNameError('');
                      const parsedDate = eventDate ? new Date(`${eventDate}T12:00:00-03:00`).getTime() : Date.now();
                      savingEventRef.current = true;
                      setSavingEvent(true);
                      try {
                        if (Number.isFinite(plan.maxEvents) && events.length >= plan.maxEvents) {
                          showPlanLimit('eventos', plan.maxEvents);
                          return;
                        }
                        const event: BillEvent = {
                          id: generateId(),
                          name: eventName,
                          date: Number.isFinite(parsedDate) ? parsedDate : Date.now(),
                          items: [],
                          participants: [
                            {
                              id: generateId(),
                              name: user?.name || 'Eu',
                              itemIds: [],
                              isOwner: true,
                            },
                          ],
                          isCompleted: false,
                          ownerParticipating: true,
                          splitDirty: false,
                        };
                        setEvents((prev) => [...prev, event]);
                        setSelectedEventId(event.id);
                        setIsEventModalOpen(false);
                        setActiveView(AppView.EVENT_DETAIL);
                      } finally {
                        savingEventRef.current = false;
                        setSavingEvent(false);
                      }
                    }}
                  >
                    <div className="fp-form-card">
                      <h2>Dados do evento</h2>
                      <label className="fp-field">
                        {t.eventName}
                        <input
                          name="name"
                          aria-label={t.eventName}
                          placeholder="Ex: Churrasco no final de semana"
                          onInput={() => setEventNameError('')}
                          autoFocus
                        />
                      </label>
                      <label className="fp-field">
                        {t.eventDate}
                        <input name="eventDate" type="date" aria-label={t.eventDate} />
                      </label>
                    </div>
                    {eventNameError ? (
                      <p
                        role="alert"
                        style={{
                          color: '#DC2626',
                          fontWeight: 700,
                          marginTop: -12,
                          marginBottom: 16,
                        }}
                      >
                        {eventNameError}
                      </p>
                    ) : null}
                    <div className="fp-save-dock">
                    <SaveButton
                      saving={savingEvent}
                      label="Criar evento"
                      style={{
                        width: '100%',
                        padding: '16px',
                        borderRadius: 16,
                        border: 'none',
                        cursor: savingEvent ? 'not-allowed' : 'pointer',
                        fontWeight: 600,
                        fontSize: 15,
                        color: 'white',
                        background: '#2B2F77',
                        boxShadow: 'none',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 8,
                        opacity: savingEvent ? 0.7 : 1,
                      }}
                    />
                    </div>
                  </form>
                </div>
              </div>
            </div>
          </FullScreenModal>
        )}
      </div>
      <AttachmentViewer attachment={attachmentToView} onClose={() => setAttachmentToView(null)} />
    </div>
  );
};

export default App;
