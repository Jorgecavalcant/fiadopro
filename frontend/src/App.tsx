import { emptyRegistration, registrationErrors, focusRegistrationError } from './components/RegistrationFields';
import React, { useState, useEffect, useLayoutEffect, useMemo, useCallback, useRef, useReducer } from 'react';
import { Browser } from '@capacitor/browser';
import { Share } from '@capacitor/share';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import LandingPage from './pages/LandingPage';
import { AuthField, AuthLayout } from './components/AuthLayout';
import { Button } from './components/ui/Button';
import { isAppLaunch } from './pwa';
import {
  Plus,
  Search,
  SquareSplitHorizontal,
  ChevronRight,
  ArrowUpRight,
  ArrowDownLeft,
  History,
  Sparkles,
  CheckCircle2,
  Phone,
  Trash2,
  Users,
  TrendingUp,
  Receipt,
  Share2,
  XCircle,
  Edit3,
  FileText,
  Printer,
  CheckCircle,
  Loader2,
  RefreshCcw,
  Upload,
  ClipboardList,
  Camera,
  Undo2,
  QrCode,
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
import FullScreenModal, { closeTopFullscreenModal } from './components/FullScreenModal';
import { showQuickActions } from './utils/quickActions';
import { QuickEntrySheet } from './components/QuickEntrySheet';
import { CustomerRegistrationFields } from './components/CustomerRegistrationFields';
import { RegistrationBack, RegistrationDock, RegistrationHeading } from './components/ui/RegistrationLayout';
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
import PixChargeFlow from './components/PixChargeFlow';
import { remainingDebtCents } from './utils/pixCharge';
import { exportPdf } from './utils/pdfExport';
import { countUnreadNotifications } from './utils/notificationCount';
import { queueManualPixPayment } from './services/manualPixPayment';
import { StatementView } from './components/StatementView';
import { AppDialog } from './components/ui/AppDialog';
import { HomePanel } from './components/HomePanel';
import { CompleteSignupGate, needsPhoneCompletion } from './components/CompleteSignupGate';
import { skipFullscreenThisSession } from './components/HomeAds';
import { CustomerIdentity } from './components/CustomerIdentity';
import CustomerInvitePanel from './components/CustomerInvitePanel';
import { EmptyState } from './components/ui/EmptyState';
import { useDialogFocus } from './hooks/useDialogFocus';
import { PageHeader } from './components/ui/PageHeader';
import { IconCircle } from './components/ui/IconCircle';
import { BalanceSummary } from './components/ui/BalanceSummary';
import { BottomSheet } from './components/ui/BottomSheet';
import { QuickAction } from './components/ui/QuickAction';
import { Chip } from './components/ui/Chip';
import { LedgerTitle } from './components/ui/LedgerTitle';
import { ledgerDueText } from './components/ui/ledgerDue';
import { Switch } from './components/ui/Switch';
import { esc } from './utils/escapeHtml';
import { homeEvolution, periodRange, periodToReceive, sumConfirmed, sumConfirmedPaymentsByCustomer, type PeriodPreset } from './utils/ledgerPeriod';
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
import { Capacitor } from '@capacitor/core';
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
  fetchSentPending,
  resendTransaction,
  cancelTransaction,
  saveCustomerToServer,
  updateCustomerActiveStatus,
  resolveSplitParticipants,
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
  getNewSplitCustomerNames,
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

const brlFormatter = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

function balanceBeforeEdit(rawBalance: number, edited: Transaction | null): number {
  if (!edited || edited.status !== 'CONFIRMED' || edited.deletedAt) return rawBalance;
  const cents = Math.round(rawBalance * 100);
  const amount = Math.round(edited.amount * 100);
  return (cents - balanceSign(edited.type) * amount) / 100;
}

const API_URL = import.meta.env.VITE_API_URL || 'https://www.fiadopro.com.br/api';
// JWT gerenciado via httpOnly cookie
const GOOGLE_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID || '488168583801-r8pvtmis98qq12bonh2h1pkrp0rmt2v5.apps.googleusercontent.com';
const ENABLE_PUSH = import.meta.env.VITE_ENABLE_PUSH === 'true';
let nativeGoogleLoginInitialization: Promise<import('@capgo/capacitor-social-login').SocialLoginPlugin> | null = null;

function initializeNativeGoogleLogin() {
  if (!nativeGoogleLoginInitialization) {
    nativeGoogleLoginInitialization = import('@capgo/capacitor-social-login').then(async ({ SocialLogin }) => {
      await SocialLogin.initialize({
        google: { webClientId: GOOGLE_CLIENT_ID, mode: 'online' },
      });
      return SocialLogin;
    }).catch((error: unknown) => {
      nativeGoogleLoginInitialization = null;
      throw error;
    });
  }
  return nativeGoogleLoginInitialization;
}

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
    <section className="fp-balance-list fp-owner-expenses">
      <header>
        <h1 className="fp-view-title">{t.myExpenses}</h1>
        <p className="fp-view-lead">Acompanhe a sua parte nas contas divididas.</p>
      </header>
      <section className="fp-balance-summary" aria-label="Resumo do período">
        <label htmlFor="expense-period" className="block text-sm opacity-90">Período</label>
        <select className="fp-view-select" id="expense-period" value={period} onChange={(event) => setPeriod(event.target.value as ExpensePeriod)}>
          <option value="month">Este mês</option><option value="previous">Mês anterior</option><option value="custom">Personalizado</option>
        </select>
        {period === 'custom' && <div className="mt-3 flex flex-wrap gap-3"><label>De <input aria-label="Data inicial" type="date" value={customStart} onChange={(event) => setCustomStart(event.target.value)} className="min-h-11 rounded px-2 text-slate-900" /></label><label>Até <input aria-label="Data final" type="date" value={customEnd} onChange={(event) => setCustomEnd(event.target.value)} className="min-h-11 rounded px-2 text-slate-900" /></label></div>}
        <p className="mt-3">Total no período</p><strong>{formatCurrency(periodExpenses.reduce((sum, expense) => sum + Number(expense.amount || 0), 0))}</strong>
      </section>
      {pending.length > 0 && (
        <div className="space-y-3">
          <h2 className="fp-view-section-title">
            {t.ownerExpensePending}
          </h2>
          {pending.map((exp) => (
            <div
              key={exp.id}
              className="fp-card fp-expense-row"
            >
              <div className="flex-1 min-w-0">
                <p className="font-semibold break-words">{exp.description}</p>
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
                  className="mt-2 fp-btn fp-btn-primary"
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
          <h2 className="fp-view-section-title">
            {t.ownerExpensePaid}
          </h2>
          {paid.map((exp) => (
            <div
              key={exp.id}
              className="fp-card fp-expense-row"
            >
              <div className="flex-1 min-w-0">
                <p className="font-semibold break-words">{exp.description}</p>
                <p className="text-xs text-slate-400 font-bold mt-1">
                  {exp.eventName} · {formatBrDate(exp.date)}
                </p>
              </div>
              <div className="text-right shrink-0">
                <p className="font-semibold">{formatCurrency(exp.amount)}</p>
                <p className="text-xs text-green-600 font-bold mt-1">✓ {t.ownerExpensePaid}</p>
              </div>
            </div>
          ))}
        </div>
      )}
      {ownerExpenses.length === 0 && (
        <EmptyState icon={Receipt} text="Nenhuma despesa pessoal registrada." description="Participe de um evento de divisão de conta para ver sua parte aqui." />
      )}
    </section>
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
}: any) => {
  const month = sumConfirmed(transactions || [], periodRange('month', Date.now()));
  const receivedTotal = sumConfirmed(transactions || []).payment;
  const monthName = new Intl.DateTimeFormat('pt-BR', { month: 'long', timeZone: 'America/Sao_Paulo' }).format(new Date());
  const label = monthName.charAt(0).toUpperCase() + monthName.slice(1);

  return (
    <HomePanel
      showHeader={false}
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
      evolution={stats.evolutionData.weekly}
      dailyEvolution={stats.evolutionData.daily}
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
            className="fp-score-dynamic-fill"
            style={{
              width: `${pct}%`,
              height: '100%',
              background: color,
              borderRadius: 99,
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
        <h1 className="fp-view-title">Gestão de clientes</h1>
        <p className="fp-view-lead">Veja saldos, atrasos e pontualidade.</p>
      </header>
      <div className="fp-statement-totals">
        {[
          { label: 'Clientes', value: stats.total },
          { label: 'A receber', value: formatCurrency(stats.totalReceivable) },
          { label: 'Clientes em atraso', value: stats.overdue, tone: 'fp-debt-accent' },
          { label: 'Pontualidade média', value: `${stats.avgScore} / 1.000` },
        ].map(({ label, value, tone }) => (
          <div key={label}>
            <p>{label}</p>
            <strong className={tone}>{value}</strong>
          </div>
        ))}
      </div>
      <div role="tablist" aria-label="Gestão de clientes" className="fp-filter-tabs">
        {tabs.map((tab) => (
          <button key={tab.id} type="button" role="tab" aria-selected={activeTab === tab.id} onClick={() => setActiveTab(tab.id)}>
            {tab.label}{tab.badge !== undefined && tab.badge > 0 ? ` (${tab.badge})` : ''}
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
                      transition: 'background-color 150ms, color 150ms, border-color 150ms, box-shadow 150ms',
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
                        background: 'var(--fp-brand-soft)',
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
                    transition: 'background-color 150ms, color 150ms, border-color 150ms, box-shadow 150ms',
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
              className="bg-white p-8 rounded-t42xl border border-slate-200 hover:border-slate-300 transition-colors cursor-pointer group"
            >
              <div className="flex items-center gap-5 mb-8">
                <div className="w-16 h-16 bg-slate-50 rounded-2xl flex items-center justify-center text-[var(--fp-navy)] font-bold text-2xl group-hover:bg-[var(--fp-navy)] group-hover:text-white transition-colors shadow-sm">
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
                  className="bg-emerald-500 text-white px-6 py-3 rounded-xl font-bold text-sm shadow-lg active:scale-95 transition-colors flex items-center gap-2"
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
  <div className="fp-flow fp-events">
    <header className="fp-view-intro">
      <h1 className="fp-view-title">{t.splitBill}</h1>
      <p className="fp-view-lead">Crie um evento, divida os itens e acompanhe os valores de cada pessoa.</p>
    </header>
    <button type="button" className="fp-btn fp-btn-primary fp-btn-block fp-events-create" onClick={() => setIsEventModalOpen(true)}>
      <Plus size={18} strokeWidth={1.5} aria-hidden="true" /> {t.newEvent}
    </button>

    {eventsLoading && <p role="status" className="fp-view-lead">Carregando eventos...</p>}
    <section aria-label="Seus eventos">
      <div className="fp-card-head">
        <h2 className="fp-section-title">Seus eventos</h2>
        <span>{events.length} de {Number.isFinite(eventLimit) ? eventLimit : 'ilimitado'}</span>
      </div>
      {!events.length ? <EmptyState text="Nenhum evento por aqui" description="Crie um evento para começar a dividir contas." icon={SquareSplitHorizontal} /> : (
        <div className="fp-list">
          {events.map((event: BillEvent) => {
            const total = event.items.reduce((sum, item) => sum + item.price, 0);
            return (
              <div key={event.id} className="fp-customer-row-wrap">
                <button type="button" className="fp-list-row" onClick={() => {
                  setSelectedEventId(event.id);
                  setActiveView(AppView.EVENT_DETAIL);
                }}>
                  <IconCircle icon={SquareSplitHorizontal} />
                  <span className="fp-list-grow">
                    <strong>{event.name}</strong>
                    <span>{formatBrDate(event.date)} · {event.participants.length} {event.participants.length === 1 ? 'participante' : 'participantes'}</span>
                  </span>
                  <span className="fp-customer-row-balance">
                    <strong>{formatCurrency(total)}</strong>
                    <small>{event.isCompleted ? 'Divisão confirmada' : 'Aberto'}</small>
                  </span>
                </button>
                <button type="button" className="fp-customer-status-button" aria-label={`Excluir ${event.name}`} onClick={() => setEventToDelete(event)}>
                  <Trash2 size={17} strokeWidth={1.5} aria-hidden="true" />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </section>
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
  const invoiceDialogRef = useRef<HTMLDivElement>(null);
  const invoiceTriggerRef = useRef<HTMLElement | null>(null);
  useDialogFocus(invoiceDialogRef, () => dispatchInvoiceReview({ type: 'dismiss' }), invoiceReview.isOpen, undefined, invoiceTriggerRef);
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
    const printWindow = Capacitor.isNativePlatform() ? null : window.open('', '_blank');
    if (!Capacitor.isNativePlatform() && !printWindow) {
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
    const content = `<html lang="pt-BR"><head><meta charset="utf-8"><title>${esc(event.name)}</title><style>@page{margin:16mm}*{box-sizing:border-box}body{font-family:"IBM Plex Sans",sans-serif;padding:24px;color:#141820}.brand{color:${getComputedStyle(document.documentElement).getPropertyValue('--fp-brand').trim() || '#094d38'};font-weight:700;letter-spacing:.04em}table{width:100%;border-collapse:collapse;margin-bottom:24px}thead{display:table-header-group}tr{break-inside:avoid;page-break-inside:avoid}th,td{padding:8px;border-bottom:1px solid #d8d9d4;text-align:left;font-size:12px}th{color:#4b5563}.status{font-weight:bold;color:${statusColor}}@media print{body{padding:0}}</style></head><body><div class="brand">FIADO PRO</div><h1>${esc(event.name)} <span class="status">${event.isCompleted ? 'Quitado' : 'Pendente'}</span></h1><p>Data: ${esc(formatBrDate(event.date))} | Total: ${formatCurrency(totalBill)}</p><h3>Itens consumidos</h3><table><thead><tr><th>Item</th><th style="text-align:right">Qtd</th><th style="text-align:right">Valor unitário</th><th style="text-align:right">Total</th></tr></thead><tbody>${itemsList}</tbody></table><h3>Divisão por cliente</h3><table><thead><tr><th>Nome</th><th>Itens</th><th style="text-align:right">Parte</th></tr></thead><tbody>${participantsList}</tbody></table><script>window.onload = () => window.print();</script></body></html>`;
    if (Capacitor.isNativePlatform()) {
      void exportPdf(event.name, [
        { lines: [`Situação: ${event.isCompleted ? 'Quitado' : 'Pendente'}`, `Data: ${formatBrDate(event.date)}`, `Total: ${formatCurrency(totalBill)}`] },
        { heading: 'Itens consumidos', table: { headers: ['Item', 'Qtd.', 'Unitário', 'Total'], rows: event.items.map((item: any) => [item.name, String(getItemQuantity(item)), formatCurrency(getItemUnitPrice(item)), formatCurrency(item.price)]) } },
        { heading: 'Divisão por cliente', table: { headers: ['Nome', 'Itens', 'Parte'], rows: event.participants.map((participant: any) => [participant.name, event.items.filter((item: any) => participant.itemIds.includes(item.id)).map((item: any) => item.name).join(', '), formatCurrency(shares[participant.id] || 0)]) } },
      ]).catch(() => showToast('Não foi possível preparar ou compartilhar o PDF neste aparelho.'));
      return;
    }
    if (!printWindow) return;
    printWindow.document.write(content);
    printWindow.document.close();
  };

  const handleConfirmSplit = () => setConfirmSplit(true);

  const confirmSplitNow = async () => {
    if (confirmSplitInFlight.current) return;
    confirmSplitInFlight.current = true;
    setConfirmSplitBusy(true);
    const finalParticipants = event.participants.map((participant: Participant) => ({
      ...participant,
      name: participant.isOwner
        ? participant.name
        : (participantSearch[participant.id] ?? participant.name).trim().replace(/\s+/g, ' '),
    }));
    if (!hasValidSplitParticipants(finalParticipants)) {
      setConfirmSplit(false);
      confirmSplitInFlight.current = false;
      setConfirmSplitBusy(false);
      showToast('Informe um nome diferente para cada participante.');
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
    const activeCustomers = customers.filter((customer: Customer) => customer.isActive !== false);
    const namesToCreate = getNewSplitCustomerNames(
      finalParticipants,
      activeCustomers.map((customer: Customer) => customer.name),
    );
    const result = namesToCreate.length > 0
      ? await resolveSplitParticipants(namesToCreate, event.id)
      : { customers: [] as Array<{ name: string; customer: Customer }> };
    if (!result.customers) {
      setConfirmSplit(false);
      confirmSplitInFlight.current = false;
      setConfirmSplitBusy(false);
      showToast(result.error || 'Não foi possível salvar os participantes.');
      return;
    }
    const resolvedCustomers = [...customers];
    for (const { customer } of result.customers) {
      if (!resolvedCustomers.some((current: Customer) => current.id === customer.id)) {
        resolvedCustomers.push(customer);
      }
    }
    const newCustomers = resolvedCustomers.filter(
      (customer) => !customers.some((current: Customer) => current.id === customer.id),
    );
    const resolvedEvent = { ...event, participants: finalParticipants };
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
      customers: newCustomers,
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
    setCustomers((previous: Customer[]) => [
      ...previous,
      ...newCustomers.filter((customer) => !previous.some((current) => findSplitCustomerId(customer.name, [current]))),
    ]);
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
    <div className="fp-flow fp-split-flow">
      <PageHeader
        title=""
        backLabel={t.splitBill}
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
      <header className="fp-split-event-meta">
        <h1 className="fp-view-title">{event.name}</h1>
        <p className="fp-view-lead">{formatBrDate(event.date)}</p>
      </header>
      <div className="fp-split-overview">
        <div className="fp-split-overview-total">
          <p>{t.totalBill}</p>
          <strong>{formatCurrency(totalBill)}</strong>
        </div>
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
      </div>
      <div className="fp-split-content">
        <nav className="fp-split-mobile-nav fp-filter-tabs" aria-label="Etapas da divisão">
          {['Itens', 'Participantes', 'Resumo'].map((label, index) => (
            <button key={label} type="button" className={splitStep === index ? 'on' : ''} onClick={() => setSplitStep(index)} aria-current={splitStep === index ? 'step' : undefined}>
              {label}
            </button>
          ))}
        </nav>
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
                {invoicePreview.length > 0 && !invoiceReview.isOpen && <button type="button" className="fp-btn fp-btn-secondary min-h-11" onClick={(event) => { invoiceTriggerRef.current = event.currentTarget; dispatchInvoiceReview({ type: 'open', items: invoicePreview }); }}>{t.continueInvoiceReview} ({invoicePreview.length})</button>}
                {invoiceReview.isOpen && invoicePreview.length > 0 && <div ref={invoiceDialogRef} role="dialog" aria-modal="true" aria-labelledby="invoice-review-title" tabIndex={-1} className="fixed inset-0 z-[100] bg-black/50 p-4 flex items-center justify-center" onClick={() => dispatchInvoiceReview({ type: 'dismiss' })}>
                  <div className="bg-white rounded-2xl p-5 w-full max-w-xl max-h-[85vh] overflow-auto" onClick={(event) => event.stopPropagation()}>
                    <h3 id="invoice-review-title" className="text-lg font-bold mb-1">Revise os itens da nota</h3><p className="text-sm text-slate-600 mb-4">Edite nome e valor antes de adicionar ao evento.</p>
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
                        className="flex-1 px-5 py-3 bg-white border-2 border-[var(--fp-divider)] rounded-t42md font-bold text-sm focus:border-[var(--fp-brand)]"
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
                          className="w-16 px-3 py-2 bg-white border-2 border-[var(--fp-divider)] rounded-t42sm !font-semibold !text-base text-center focus:border-[var(--fp-brand)]"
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
                          className="w-full px-4 py-2 bg-white border-2 border-[var(--fp-divider)] rounded-t42sm !font-semibold !text-base text-right focus:border-[var(--fp-brand)]"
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
                      autoComplete="off"
                      value={addingParticipantSearch}
                      onChange={(e) => setAddingParticipantSearch(e.target.value)}
                      placeholder="Buscar cliente ou digitar nome"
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
                      {addingParticipantSearch.trim() && canSelectSplitParticipant(addingParticipantSearch, event.participants.map((participant: Participant) => participant.name)) && !customers.some((customer: Customer) => findSplitCustomerId(addingParticipantSearch, [customer])) && (
                        <button type="button" className="block min-h-11 w-full px-4 py-2 text-left text-slate-700 hover:bg-slate-50" onClick={() => {
                          const newParticipantId = generateId();
                          const name = addingParticipantSearch.trim().replace(/\s+/g, ' ');
                          updateEventContent((ev: BillEvent) => ({ ...ev, participants: [...ev.participants, { id: newParticipantId, name, itemIds: [] }] }));
                          setAddingParticipantSearch(null);
                          setLastAddedParticipantId(newParticipantId);
                        }}>Adicionar “{addingParticipantSearch.trim()}”</button>
                      )}
                      {!addingParticipantSearch.trim() && customers.length === 0 && <p className="px-4 py-3 text-sm text-slate-600">Digite o nome da pessoa para adicionar.</p>}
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
                              {participantSearch[p.id]?.trim() && !customers.some((c: Customer) => findSplitCustomerId(participantSearch[p.id], [c])) && (
                                <button type="button" className="block min-h-11 w-full px-4 py-2 text-left hover:bg-slate-50" onMouseDown={(e) => e.preventDefault()} onClick={() => {
                                  const name = participantSearch[p.id].trim().replace(/\s+/g, ' ');
                                  setEvents((previous: BillEvent[]) => previous.map((current) => current.id === event.id ? { ...current, participants: current.participants.map((person) => person.id === p.id ? { ...person, name } : person) } : current));
                                  setParticipantSearch((previous) => ({ ...previous, [p.id]: name }));
                                  setParticipantDropdown(null);
                                }}>Usar “{participantSearch[p.id].trim()}”</button>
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
        <div className="fp-split-mobile-footer">
          {splitStep > 0 && <button type="button" className="fp-btn fp-btn-secondary" onClick={() => setSplitStep((step) => step - 1)}>Voltar</button>}
          {splitStep < 2 ? (
            <button type="button" className="fp-btn fp-btn-primary" onClick={() => setSplitStep((step) => step + 1)}>{splitStep === 0 ? 'Ir para participantes' : 'Revisar divisão'}</button>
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
  user,
  onGoPixSettings,
}: any) => {
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [ledgerPreset, setLedgerPreset] = useState<'all' | PeriodPreset>('all');
  const [noteText, setNoteText] = useState('');
  const [inviteOpen, setInviteOpen] = useState(false);
  const [pixDebt, setPixDebt] = useState<Transaction | null>(null);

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
      if (remainingDebtCents(debt, transactions) === 0) paid.add(debt.id);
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
  .logo { font-size: 20px; font-weight: 900; color: ${getComputedStyle(document.documentElement).getPropertyValue('--fp-brand').trim() || '#094d38'}; margin-bottom: 28px; }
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
    if (Capacitor.isNativePlatform()) {
      void exportPdf(`Extrato de ${selectedCustomer.name}`, [{
        lines: [`Telefone: ${selectedCustomer.phone || '—'}`, `Saldo atual: ${formatCurrency(Math.abs(selectedCustomer.rawBalance))}`, balanceSummary.text, filterInfo.replace(/<[^>]*>/g, '')],
        table: { headers: ['Data', 'Descrição', 'Tipo', 'Valor'], rows: filteredTransactions.map((tx) => [formatBrDateTime(tx.timestamp), tx.description || 'Lançamento', ({ DEBT: 'Dívida', PAYMENT: 'Pagamento', REFUND: 'Devolução', ABATIMENTO: 'Abatimento' } as Record<string, string>)[tx.type] ?? tx.type, formatCurrency(tx.amount)]) },
      }]).catch(() => showToast('Não foi possível preparar ou compartilhar o PDF neste aparelho.'));
      return;
    }
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const win = window.open(url, '_blank');
    if (!win) {
      showToast('Permita pop-ups para abrir a impressão do extrato.');
    }
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  };

  const handleDeleteTransaction = async (id: string) => {
    if (transactions.some((payment: Transaction) => payment.type === 'PAYMENT' && ['CONFIRMED', 'PENDING'].includes(payment.status) && !payment.deletedAt && payment.allocations?.some((allocation) => allocation.debtId === id))) {
      showToast('Este lançamento possui pagamentos vinculados ativos. Cancele os pagamentos antes de excluí-lo.');
      return;
    }
    if (await confirmDialog(t.confirmDelete, 'Excluir')) {
      setTransactions((prev: Transaction[]) => prev.filter((tx) => tx.id !== id));
    }
  };

  return (
    <div className="fp-flow fp-customer-detail">
      <PageHeader
        title=""
        backLabel={t.customers}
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
        onOpenSettings={!selectedCustomer.isCounterpart ? setIsEditCustomerModalOpen : undefined}
        phone={selectedCustomer.phone}
        email={selectedCustomer.email}
        balanceText={selectedCustomer.rawBalance === 0
          ? 'Em dia'
          : (selectedCustomer.rawBalance > 0) !== Boolean(selectedCustomer.isCounterpart)
            ? 'Cliente deve a você'
            : 'Você deve ao cliente'}
        balanceAmount={formatCurrency(Math.abs(selectedCustomer.rawBalance))}
        overdue={selectedCustomer.isOverdue}
        balanceLabel={selectedCustomer.isCounterpart ? 'Saldo da relação' : 'Saldo atual'}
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
      >
        {!selectedCustomer.isCounterpart && selectedCustomer.isActive !== false && !selectedCustomer.counterpartClosed && selectedCustomer.rawBalance > 0 && (
          <button type="button" className="fp-btn fp-btn-secondary fp-btn-block" onClick={() => { setTransactionType('PAYMENT'); setEditTransactionData(null); setIsTransactionModalOpen(true); }}>Registrar pagamento</button>
        )}
      </CustomerIdentity>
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
          <QuickAction icon={ArrowUpRight} label="Me devem" tone="debt" onClick={() => { setTransactionType('DEBT'); setEditTransactionData(null); setIsTransactionModalOpen(true); }} />
          <QuickAction icon={ArrowDownLeft} label="Recebi" tone="paid" onClick={() => { setTransactionType('PAYMENT'); setEditTransactionData(null); setIsTransactionModalOpen(true); }} />
          <QuickAction icon={RefreshCcw} label="Abatimento" onClick={() => { setTransactionType('ABATIMENTO'); setEditTransactionData(null); setIsTransactionModalOpen(true); }} />
          <QuickAction icon={Undo2} label="Devolução" onClick={() => { setTransactionType('REFUND'); setEditTransactionData(null); setIsTransactionModalOpen(true); }} />
        </div>
      )}

        {selectedCustomer && !selectedCustomer.isCounterpart && !selectedCustomer.counterpartClosed && (
          <CreditBalanceNotice
            rawBalance={selectedCustomer.rawBalance}
            formatCurrency={formatCurrency}
          />
        )}

          <div className="fp-customer-detail-layout grid gap-8 relative z-10">
          <div className="fp-customer-ledger">
            <div className="fp-card-head">
              <h2>Extrato</h2>
              <button type="button" onClick={handlePrintStatement}>Baixar PDF</button>
            </div>
            <div className="fp-filter-tabs" role="group" aria-label="Período do extrato">
                {(
                  [
                    { id: 'all', label: 'Todos' },
                    { id: 'month', label: 'Este mês' },
                    { id: '7', label: '7 dias' },
                    { id: '30', label: '30 dias' },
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
            </div>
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
                      <div className="fp-ledger-copy">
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
                            {tx.type === 'PAYMENT' && tx.selectedDebtIds?.length && tx.allocations && Math.round(tx.amount * 100) > tx.allocations.reduce((sum, allocation) => sum + Math.round(allocation.amount * 100), 0) ? (
                              <span>Crédito não vinculado: {formatCurrency((Math.round(tx.amount * 100) - tx.allocations.reduce((sum, allocation) => sum + Math.round(allocation.amount * 100), 0)) / 100)}</span>
                            ) : null}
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
                          className="fp-detail-amount"
                          style={{
                            fontWeight: 600,
                            color:
                              tx.type === 'PAYMENT' || tx.type === 'ABATIMENTO' ? 'var(--fp-action-paid)' : 'var(--fp-action-debt)',
                          }}
                        >
                          {balanceSign(tx.type) < 0 ? '−' : '+'}
                          {formatCurrency(tx.amount)}
                        </p>
                        {!selectedCustomer.isCounterpart && <div className="fp-ledger-actions">
                          {tx.type === 'DEBT' && (tx.status === 'CONFIRMED' || tx.status === 'PENDING') && !paidDebtIds.has(tx.id) && selectedCustomer.isActive !== false && !selectedCustomer.counterpartClosed && user && remainingDebtCents(tx, transactions) > 0 && (
                            <button type="button" className="fp-pix-charge-trigger" onClick={() => setPixDebt(tx)}>
                              <QrCode size={15} aria-hidden="true" /> Cobrar via Pix
                            </button>
                          )}
                          <button
                            type="button"
                            aria-label="Editar lançamento"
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
                            type="button"
                            aria-label="Excluir lançamento"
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
                  onClick={(event) => {
                    event.currentTarget.focus({ preventScroll: true });
                    setIsNotesModalOpen(true);
                  }}
                  className="flex items-center gap-3"
                  style={{ background: 'none', border: 0, padding: 0, color: 'inherit' }}
                >
                  <h3>
                    <FileText size={16} strokeWidth={1.5} /> {t.customerNotes}
                  </h3>
                </button>
                <button
                  onClick={(event) => {
                    event.currentTarget.focus({ preventScroll: true });
                    setIsNotesModalOpen(true);
                  }}
                  aria-label="Ver histórico de notas" className="min-h-[44px] min-w-[44px] p-2 bg-slate-100 text-slate-700 rounded-xl hover:bg-slate-200 transition-colors"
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
                    aria-label="Adicionar nota"
                    className="absolute bottom-3 right-3 min-h-[44px] min-w-[44px] p-2 bg-slate-900 text-white rounded-xl disabled:opacity-50 transition-colors"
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
                    onClick={(event) => {
                      event.currentTarget.focus({ preventScroll: true });
                      setIsNotesModalOpen(true);
                    }}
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
      {pixDebt && user && selectedCustomer && <PixChargeFlow
        user={user}
        customer={selectedCustomer}
        debt={pixDebt}
        transactions={transactions}
        onClose={() => setPixDebt(null)}
        onGoAccount={() => { setPixDebt(null); onGoPixSettings(); }}
        onReceive={(id, cents, debt, confirmExtra) => {
          if (transactions.some((transaction: Transaction) => transaction.id === id)) return null;
          const result = queueManualPixPayment({
            id, timestamp: Date.now(), customer: selectedCustomer, amountCents: cents,
            transactions, ownerUserId: user.id, appliesToTransactionId: debt.id,
            installment: debt.installmentGroupId ? { groupId: debt.installmentGroupId, transactionId: debt.id } : undefined,
            creditConfirmed: confirmExtra,
            setTransactions,
          });
          if (result.kind === 'queued') return null;
          if (result.kind === 'credit_confirmation_required') return 'credit_confirmation_required';
          if (result.kind === 'settlement_confirmation_required') return 'Confirme a quitação do empréstimo antes de registrar.';
          return result.message;
        }}
      />}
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

  return (
    <section className="fp-balance-list">
      <header>
        <h1 className="fp-view-title">{t.toPay}</h1>
        <p className="fp-view-lead">Valores de clientes que ainda precisam ser devolvidos.</p>
      </header>
      <BalanceSummary label="Total a devolver" amount={formatCurrency(debtsToPay.reduce((total, customer) => total + Math.abs(customer.rawBalance), 0))} />
      {!debtsToPay.length && <EmptyState text={t.noDebtsToPay} />}
      <div className="fp-list">
        {debtsToPay.map((c) => (
          <article className="fp-return-row" key={c.id}>
            <div className="fp-list-row">
              <IconCircle icon={ArrowDownLeft} />
              <div className="fp-list-grow">
                <strong>{c.name}</strong>
                <span>{c.phone ? formatPhoneDisplay(c.phone) : 'Saldo a devolver'}</span>
              </div>
              <strong className="fp-list-amt">{formatCurrency(Math.abs(c.rawBalance))}</strong>
            </div>
            <div className="fp-return-actions">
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
                className="fp-btn fp-btn-primary"
              >
                Devolver
              </button>
              <button
                onClick={() => navigateToCustomer(c.id)}
                className="fp-btn fp-btn-secondary"
              >
                Ver Extrato
              </button>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
};

// --- AuditLogView: histórico de todas as alterações ---
const AuditLogView = ({ auditLog, t }: { auditLog: AuditEntry[]; t: Translation }) => {
  const sorted = [...auditLog].sort((a, b) => b.timestamp - a.timestamp);

  return (
    <section className="fp-balance-list">
      <header>
        <h1 className="fp-view-title">{t.auditLog}</h1>
        <p className="fp-view-lead">Mudanças registradas na sua conta.</p>
      </header>
      {sorted.length === 0 ? (
        <EmptyState text={t.noAuditEntries} icon={ClipboardList} />
      ) : (
        <div className="fp-list fp-audit-list">
          {sorted.map((entry, index) => {
            const day = formatBrDate(entry.timestamp);
            const previousDay = index > 0 ? formatBrDate(sorted[index - 1].timestamp) : '';
            return (
              <div key={entry.id}>
                {day !== previousDay && <h2 className="fp-view-section-title">{day}</h2>}
                <div className="fp-list-row">
                  <IconCircle icon={ClipboardList} />
                  <span className="fp-list-grow">
                    <strong>{entry.description}</strong>
                    <span>{t.editedBy} {entry.userName} · {formatBrDateTime(entry.timestamp).split(' ')[1] ?? ''}</span>
                    <span>{entry.action}</span>
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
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
  const location = useLocation();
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
  const [loginMode, setLoginMode] = useState<'login' | 'register' | 'forgot' | 'reset'>(() => location.pathname === '/cadastro' ? 'register' : 'login');
  useEffect(() => {
    if (location.pathname === '/cadastro') setLoginMode('register');
    else if (location.pathname === '/entrar') setLoginMode((mode) => mode === 'register' ? 'login' : mode);
  }, [location.pathname]);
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
  const [registrationData, setRegistrationData] = useState<import('./types').RegistrationData>(emptyRegistration);
  const [registrationFieldErrors, setRegistrationFieldErrors] = useState<import('./components/RegistrationFields').RegistrationErrors>({});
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
  const requireCleanSyncRef = useRef(false);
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
  const [quickAddStep, setQuickAddStep] = useState<1 | 2>(1);
  const [quickAddType, setQuickAddType] = useState<'DEBT' | 'PAYMENT'>('DEBT');
  const [pendingTransactionAfterCreate, setPendingTransactionAfterCreate] = useState(false);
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
  const [isCustomerSettingsOpen, setIsCustomerSettingsOpen] = useState(false);
  useLayoutEffect(() => {
    if (isCustomerModalOpen || isEditCustomerModalOpen) {
      setRegistrationData((isEditCustomerModalOpen ? customers.find(c => c.id === selectedCustomerId)?.registrationData : undefined) ?? emptyRegistration());
      setRegistrationFieldErrors({});
      setCustomerNameError('');
    }
  }, [isCustomerModalOpen, isEditCustomerModalOpen, selectedCustomerId]);

  const [isTransactionModalOpen, setIsTransactionModalOpen] = useState(false);
  const [selectedDebtIds, setSelectedDebtIds] = useState<string[]>([]);
  const [debtPaymentPrefill, setDebtPaymentPrefill] = useState<{ amount: number; description: string } | null>(null);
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
      // Sessões duplicadas para a mesma pessoa não devem invalidar um pull em andamento.
      if (eventsUserRef.current === next.id && !isStoredUserMismatch({ id: next.id, email: next.email })) {
        setUser(next);
        return;
      }
      sessionVersionRef.current += 1;
      const storedIdentity = readStoredUserIdentity();
      const needsCleanSync = isStoredUserMismatch({ id: next.id, email: next.email }) || eventsUserRef.current !== null || !storedIdentity?.id;
      if (needsCleanSync) {
        requireCleanSyncRef.current = true;
        // A session boundary invalidates all local queues; never carry unsent
        // data across a login or account switch.
        clearPendingEvents();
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
    requireCleanSyncRef.current = true;
    markLogoutIntent();
    clearPendingEvents();
    resetSyncState();
    clearBusinessState({ clearEpoch: true });
    setSyncReady(false);
    setUser(null);
    setActiveViewState(AppView.DASHBOARD);
    navigate('/entrar', { replace: true });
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
    const [items, sent] = await Promise.all([fetchInbox(), fetchSentPending()]);
    if (mayApply()) setInboxCount(countUnreadNotifications(items, sent));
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
    const allowLegacyImport = !requireCleanSyncRef.current;
    requireCleanSyncRef.current = false;
    void bootstrapSync(
      customers,
      transactions,
      () => sessionVersion === sessionVersionRef.current,
      { allowLegacyImport },
    ).then(async (result) => {
      if (sessionVersion !== sessionVersionRef.current) return;
      if (result.cacheReset) {
        // Epoch novo já está no localStorage — não apagar de novo.
        clearPendingEvents();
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
            return patch ? { ...tx, status: patch.status, ...(patch.allocations ? { allocations: patch.allocations } : {}), ...(patch.synced ? { pixPendingSync: undefined, allocationPendingSync: undefined } : {}) } : tx;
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
          tx.selectedDebtIds?.length
            ? `O saldo dos lançamentos selecionados mudou. A parte não vinculada deste pagamento reduzirá o saldo total de ${customer?.name ?? 'este cliente'}. Confirmar o crédito?`
            : `${customer?.name ?? 'Este cliente'} devia ${formatCurrency(owed)}. Os ${formatCurrency(extra)} a mais vão ficar como crédito (você vai dever). Confirmar?`,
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
            ? previous.some((transaction) => transaction.id === notice.id)
              ? previous.map((transaction) => transaction.id === notice.id ? notice.transaction! : transaction)
              : [...previous, notice.transaction]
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
    (val: number) => brlFormatter.format(val).replace(/\u00a0/g, ' '),
    [],
  );

  useEffect(() => {
    const stored = hasLogoutIntent() ? null : localStorage.getItem(STORAGE_KEY);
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
        } else {
          sessionVersionRef.current += 1;
          eventsUserRef.current = null;
          clearPendingEvents();
          resetSyncState();
          suppressEventWritesRef.current = true;
          clearBusinessState({ clearEpoch: true });
          suppressEventWritesRef.current = false;
        }
      })
      .finally(() => setIsAuthLoading(false));

    const initCapacitor = async () => {
      try {
        await SplashScreen.hide();
      } catch {}
      try {
        await StatusBar.setStyle({ style: Style.Dark });
        await StatusBar.setBackgroundColor({ color: '#094d38' });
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
          if (document.body.classList.contains('keyboard-open')) {
            void Keyboard.hide().catch(() => {});
            return;
          }
          if (closeTopFullscreenModal()) return;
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
      if (ENABLE_PUSH && Capacitor.getPlatform() === 'android') {
        try {
          const result = await PushNotifications.requestPermissions();
          if (result.receive === 'granted') await PushNotifications.register();
          await PushNotifications.addListener('registration', (_token) => {
            // TODO Sprint 4: enviar token FCM para o backend
          });
          await PushNotifications.addListener('pushNotificationReceived', (_notification) => {
            // TODO Sprint 4: exibir notificacao em foreground
          });
        } catch (error) {
          console.warn('[push] Não foi possível inicializar notificações:', error);
        }
      }
    };
    initCapacitor().catch(() => {});
  }, [applySessionUser, clearBusinessState]);

  useEffect(() => {
    if (!user && !isAuthLoading) return;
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
    isAuthLoading,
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
      setSelectedDebtIds([]);
      setDebtPaymentPrefill(null);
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
    if (debtPaymentPrefill) {
      setCurrentAmountValue(debtPaymentPrefill.amount);
      setDraftDescription(debtPaymentPrefill.description);
      setDueDateInput('');
      return;
    }
    setCurrentAmountValue(null);
    setDraftDescription('');
    setDueDateInput('');
  }, [isTransactionModalOpen, editTransactionData, installmentPreFill, debtPaymentPrefill]);

  const openRelatedDebts = useMemo(() => !isTransactionModalOpen || transactionType !== 'PAYMENT' || installmentPreFill ? [] : transactions
    .filter((tx) => tx.customerId === selectedCustomerId && tx.type === 'DEBT' && ['CONFIRMED', 'PENDING'].includes(tx.status) && !tx.deletedAt)
    .map((tx) => ({ tx, cents: remainingDebtCents(tx, transactions) }))
    .filter((item) => item.cents > 0)
    .sort((a, b) => (a.tx.dueDate ?? Infinity) - (b.tx.dueDate ?? Infinity) || a.tx.timestamp - b.tx.timestamp || a.tx.id.localeCompare(b.tx.id)), [transactions, selectedCustomerId, isTransactionModalOpen, transactionType, installmentPreFill]);

  const customersWithBalance: CustomerWithBalance[] = useMemo(() => {
    const rows = customers.map((c) => {
      const customerTransactions = transactions.filter(
        (tData) =>
          tData.customerId === c.id &&
          (tData.status === 'CONFIRMED' || tData.status === 'PENDING') &&
          !tData.deletedAt,
      );
      // DEBT e REFUND aumentam. PAYMENT e ABATIMENTO diminuem.
      const pendingLinkedCents = customerTransactions.filter((tx) => tx.type === 'PAYMENT' && tx.allocationPendingSync).reduce((sum, tx) => sum + Math.round(tx.amount * 100), 0);
      const rawBalance = c.serverBalance === undefined ? computeRawBalance(customerTransactions) : (Math.round(c.serverBalance * 100) - pendingLinkedCents) / 100;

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

    const evolutionData = homeEvolution(merchantTransactions, Date.now());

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

    const whatsappUrl = buildWhatsAppUrl(selected.phone, text);
    if (Capacitor.isNativePlatform()) void Share.share({ title: `Cobrança para ${selected.name}`, text, url: whatsappUrl, dialogTitle: 'Compartilhar cobrança' }).catch(() => Browser.open({ url: whatsappUrl }));
    else window.open(whatsappUrl, '_blank');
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
          const selectedCents = openRelatedDebts.filter(({ tx }) => selectedDebtIds.includes(tx.id)).reduce((sum, item) => sum + item.cents, 0);
          const selectedSurplus = selectedDebtIds.length ? Math.max(0, amountCents - selectedCents) : 0;
          if (owedCents - amountCents < 0 || selectedSurplus > 0) {
            const extra = (selectedSurplus > 0 ? selectedSurplus : amountCents - owedCents) / 100;
            const owed = selectedSurplus > 0 ? selectedCents / 100 : owedCents / 100;
            const confirmed = await confirmDialog(
              selectedSurplus > 0
                ? `Os lançamentos selecionados somam ${formatCurrency(owed)}. Os ${formatCurrency(extra)} restantes serão crédito não vinculado e reduzirão o saldo total de ${customer.name}. Confirmar?`
                : `${customer.name} devia ${formatCurrency(owed)}. Os ${formatCurrency(extra)} a mais vão ficar como crédito dele (você vai dever a ele). Confirmar?`,
              'Confirmar crédito',
            );
            if (!confirmed) return;
            creditConfirmed = true;
          }
        }
      }
      setSavingTransaction(true);
      const method = (formData.get('paymentMethod') as PaymentMethod | null) ?? undefined;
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
          `${user?.name} editou: ${desc} — ${formatCurrency(amount)}`,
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
          let remainingPaymentCents = Math.round(amount * 100);
          const allocations = openRelatedDebts.filter(({ tx }) => selectedDebtIds.includes(tx.id))
            .flatMap(({ tx, cents }) => {
              const allocated = Math.min(remainingPaymentCents, cents);
              remainingPaymentCents -= allocated;
              return allocated > 0 ? [{ debtId: tx.id, amount: allocated / 100 }] : [];
            });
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
              ...(selectedDebtIds.length ? { selectedDebtIds, allocations, allocationPendingSync: true } : {}),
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
            `${user?.name} criou: ${desc} — ${formatCurrency(amount)}`,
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
        setLoginError('Não foi possível entrar com o Google. Entre em contato com o suporte para continuar.');
        return;
      }
      if (!res.ok || !data.success) throw new Error('Falha no login com Google');
      setRecoverAccount(null);
      skipFullscreenThisSession();
      applySessionUser(mapAuthUser(data.user));
      setActiveView(AppView.DASHBOARD);
    } catch (error) {
      console.error('Falha ao concluir o login com Google:', error);
      setLoginError('Não foi possível entrar com o Google. Tente novamente ou entre com e-mail e senha.');
    }
  };

  const handleNativeGoogleLogin = async () => {
    setLoginError('');
    try {
      const SocialLogin = await initializeNativeGoogleLogin();
      const response = await SocialLogin.login({
        provider: 'google',
        options: { style: 'standard', filterByAuthorizedAccounts: false, autoSelectEnabled: false },
      });
      const idToken = response.result.responseType === 'online' ? response.result.idToken : null;
      if (!idToken) throw new Error('O Google não retornou um token de identificação.');
      await handleGoogleCallback(idToken);
    } catch (error) {
      const err = error as { code?: string; message?: string };
      if (err.code !== 'USER_CANCELLED') {
        console.error('Falha no login nativo com Google:', error);
        setLoginError('Não foi possível entrar com o Google. Tente novamente ou entre com e-mail e senha.');
      }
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
    const params = new URLSearchParams(location.search);
    const token = params.get('reset_token');
    if (token) {
      setResetToken(token);
      setLoginMode('reset');
      navigate(`/entrar${location.hash}`, { replace: true });
    }
  }, [location.search, location.hash, navigate]);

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
    const container = googleBtnRef.current;
    if (user || isAuthLoading || !container || Capacitor.getPlatform() === 'android') return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const tryInit = () => {
      const g = (window as any).google;
      if (!g?.accounts?.id) {
        timer = setTimeout(tryInit, 200);
        return;
      }
      g.accounts.id.initialize({
        client_id: GOOGLE_CLIENT_ID,
        callback: (resp: any) => handleGoogleCallback(resp.credential),
        auto_select: false,
        cancel_on_tap_outside: true,
      });
      container.replaceChildren();
      g.accounts.id.renderButton(container, {
        theme: 'outline',
        size: 'large',
        width: Math.min(container.offsetWidth || 340, 400),
        text: 'signin_with',
        shape: 'rectangular',
        logo_alignment: 'left',
      });
    };
    tryInit();
    return () => clearTimeout(timer);
  }, [user, isAuthLoading, loginMode, location.pathname]);

  const sessionGateState = getSessionGateState(isAuthLoading, user);
  if (sessionGateState === 'loading') {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <Loader2 className="w-10 h-10 text-[var(--fp-navy)] animate-spin" />
      </div>
    );
  }

  if (location.pathname === '/login') {
    return <Navigate to={`/entrar${location.search}${location.hash}`} replace />;
  }
  if (location.pathname === '/') {
    if (user) return <Navigate to={`/app${location.search}${location.hash}`} replace />;
    if (isAppLaunch(window) || new URLSearchParams(location.search).has('reset_token') || new URLSearchParams(location.search).has('billing') || loginMode === 'reset') {
      return <Navigate to={`/entrar${location.search}${location.hash}`} replace />;
    }
    return <LandingPage />;
  }

  if (sessionGateState === 'login') {
    const authCopy = {
      login: ['Entrar', 'Acesse sua conta para acompanhar seus fiados.'],
      register: ['Crie sua conta', 'Preencha seus dados para começar.'],
      forgot: ['Recupere sua senha', 'Informe seu e-mail para receber o link de redefinição.'],
      reset: ['Redefinir senha', 'Digite sua nova senha.'],
    } as const;
    const [title, description] = authCopy[loginMode];
    const errorMessage = loginError ? <p role="alert" className="fp-auth-error">{loginError}</p> : null;

    const returnToLogin = () => {
      setLoginMode('login');
      setLoginError('');
      if (loginMode === 'register') {
        setConsentAccepted(false);
        navigate('/entrar');
      }
    };

    return (
      <AuthLayout
        title={title}
        description={description}
        onBack={loginMode === 'login' || loginMode === 'reset' ? undefined : returnToLogin}
      >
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
          <>
            {Capacitor.getPlatform() === 'android' ? (
              <button type="button" className="fp-auth-google-native" onClick={() => void handleNativeGoogleLogin()}>
                Fazer Login com o Google
              </button>
            ) : (
              <div ref={googleBtnRef} className="fp-auth-google" />
            )}
            <div className="fp-auth-divider">ou</div>
            <form
              className="fp-auth-form"
              noValidate
              onSubmit={(event) => {
                event.preventDefault();
                void handleEmailLogin(loginEmail, loginPassword);
              }}
            >
              <AuthField
                label="E-mail"
                type="email"
                autoComplete="email"
                placeholder="voce@exemplo.com"
                value={loginEmail}
                onChange={(event) => setLoginEmail(event.target.value)}
              />
              <AuthField
                label="Senha"
                type="password"
                autoComplete="current-password"
                placeholder="Sua senha"
                value={loginPassword}
                onChange={(event) => setLoginPassword(event.target.value)}
              />
              {errorMessage}
              <Button type="submit" block>Entrar</Button>
              <button
                type="button"
                className="fp-text-link fp-auth-help"
                onClick={() => {
                  setLoginMode('forgot');
                  setLoginError('');
                  setForgotSent(false);
                }}
              >
                Esqueceu a senha?
              </button>
            </form>
            <p className="fp-auth-footer">
              Primeira vez aqui?{' '}
              <Link className="fp-text-link" to="/cadastro" onClick={() => setLoginError('')}>
                Criar conta
              </Link>
            </p>
          </>
        )}

        {loginMode === 'register' && (
          <form
            className="fp-auth-form"
            noValidate
            onSubmit={(event) => {
              event.preventDefault();
              void handleRegister(loginName, loginEmail, loginPassword, loginPhone);
            }}
          >
            <AuthField
              label="Nome completo"
              type="text"
              autoComplete="name"
              placeholder="Seu nome"
              value={loginName}
              onChange={(event) => setLoginName(event.target.value)}
            />
            <AuthField
              label="E-mail"
              type="email"
              autoComplete="email"
              placeholder="voce@exemplo.com"
              value={loginEmail}
              onChange={(event) => setLoginEmail(event.target.value)}
            />
            <AuthField
              id="register-phone"
              label="Telefone com DDD"
              type="tel"
              autoComplete="tel-national"
              placeholder="(00) 00000-0000"
              value={loginPhone}
              onChange={(event) => setLoginPhone(event.target.value)}
            />
            <AuthField
              label="Senha"
              type="password"
              autoComplete="new-password"
              placeholder="Pelo menos 8 caracteres"
              value={loginPassword}
              onChange={(event) => setLoginPassword(event.target.value)}
            />
            {errorMessage}
            <div className="fp-auth-consent">
              <label>
                <input
                  type="checkbox"
                  checked={consentAccepted}
                  onChange={(event) => setConsentAccepted(event.target.checked)}
                />
                <span>Li e aceito os termos e a política de privacidade.</span>
              </label>
              <div className="fp-auth-consent-links">
                <a className="fp-text-link" href="/termos" target="_blank" rel="noopener">Termos de Uso</a>
                <a className="fp-text-link" href="/privacidade" target="_blank" rel="noopener">Política de Privacidade</a>
              </div>
            </div>
            <Button type="submit" block disabled={!consentAccepted}>Criar conta</Button>
          </form>
        )}

        {loginMode === 'forgot' && (
          forgotSent ? (
            <div className="fp-auth-status" role="status">
              <strong>E-mail enviado!</strong>
              <p>Verifique sua caixa de entrada e clique no link para redefinir sua senha.</p>
            </div>
          ) : (
            <form
              className="fp-auth-form"
              noValidate
              onSubmit={(event) => {
                event.preventDefault();
                void handleForgotPassword();
              }}
            >
              <AuthField
                label="E-mail"
                type="email"
                autoComplete="email"
                placeholder="voce@exemplo.com"
                value={forgotEmail}
                onChange={(event) => setForgotEmail(event.target.value)}
              />
              {errorMessage}
              <Button type="submit" block>Enviar link</Button>
            </form>
          )
        )}

        {loginMode === 'reset' && (
          <form
            className="fp-auth-form"
            noValidate
            onSubmit={(event) => {
              event.preventDefault();
              void handleResetPassword();
            }}
          >
            <AuthField
              label="Nova senha (mín. 8 caracteres)"
              type="password"
              autoComplete="new-password"
              placeholder="Pelo menos 8 caracteres"
              value={resetNewPassword}
              onChange={(event) => setResetNewPassword(event.target.value)}
            />
            <AuthField
              label="Confirmar nova senha"
              type="password"
              autoComplete="new-password"
              placeholder="Confirmar nova senha"
              value={resetConfirm}
              onChange={(event) => setResetConfirm(event.target.value)}
            />
            {errorMessage}
            <Button type="submit" block>Redefinir senha</Button>
          </form>
        )}
      </AuthLayout>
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
          onQuickAdd={() => {
            setQuickAddStep(1);
            setQuickAddSearch('');
            setIsQuickAddOpen(true);
          }}
          quickAddOpen={isQuickAddOpen}
          notificationCount={inboxCount}
          quickAddBlocked={
            !showQuickActions(activeView) || isQuickAddOpen || isTransactionModalOpen || isCustomerModalOpen || isEditCustomerModalOpen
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
              onReceive={selectedTransaction.type === 'DEBT' && selectedTransaction.ownerUserId === user?.id && customers.find((item) => item.id === selectedTransaction.customerId)?.isActive !== false && remainingDebtCents(selectedTransaction, transactions) > 0 ? () => {
                setSelectedCustomerId(selectedTransaction.customerId);
                setSelectedDebtIds([selectedTransaction.id]);
                setDebtPaymentPrefill({ amount: remainingDebtCents(selectedTransaction, transactions) / 100, description: `Pagamento referente à baixa do lançamento ${selectedTransaction.description || selectedTransaction.id}` });
                setTransactionType('PAYMENT');
                setEditTransactionData(null);
                pendingQuickTransactionOpen.current = true;
                setIsTransactionModalOpen(true);
                setActiveView(AppView.CUSTOMER_DETAIL);
              } : undefined}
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
            />
          )}
          {activeView === AppView.CUSTOMERS && (
            <CustomersListView
              title={t.customers}
              customers={customerListRows}
              search={searchTerm}
              onSearch={setSearchTerm}
              onOpen={navigateToCustomer}
              onNew={() => setIsCustomerModalOpen(true)}
              formatCurrency={formatCurrency}
              planLimit={plan.maxCustomers}
            />
          )}
          {(activeView === AppView.CUSTOMER_DETAIL || (isTransactionModalOpen && pendingQuickTransactionOpen.current)) && (
            <CustomerDetailView
              selectedCustomer={selectedCustomer}
              user={user}
              onGoPixSettings={() => setActiveView(AppView.PROFILE)}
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
              setIsEditCustomerModalOpen={() => setIsCustomerSettingsOpen(true)}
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
            <section className="fp-balance-list">
              <header>
                <h1 className="fp-view-title">{t.insights}</h1>
                <p className="fp-view-lead">Veja sinais do seu movimento e ideias para organizar as cobranças.</p>
              </header>
              <div className="fp-balance-summary fp-insight-panel">
                <h2 className="fp-view-section-title"><Sparkles size={22} strokeWidth={1.5} aria-hidden="true" /> Análise do movimento</h2>
                <p className="fp-view-lead">{t.aiBusinessDescription}</p>
                <p className="fp-view-lead" role="note">A análise usa IA e segue os limites do seu plano. Não há cobrança adicional iniciada por esta tela.</p>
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
                  className="fp-btn fp-btn-primary fp-btn-block"
                >
                  {isAILoading ? (
                    <Loader2 className="w-5 h-5 animate-spin" />
                  ) : (
                    <Sparkles className="w-5 h-5" />
                  )}
                  {t.generateTips}
                </button>
                {aiAdviceError && <p className="mt-4 text-sm text-red-800" role="alert">{aiAdviceError}</p>}
                {aiAdvice && (
                  <div className="fp-card p-4 whitespace-pre-wrap break-words">
                    {aiAdvice}
                  </div>
                )}
              </div>
            </section>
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
              title={t.statement}
              transactions={merchantTransactions}
              customers={customers.filter((customer) => !customer.isCounterpart)}
              formatCurrency={formatCurrency}
            />
          )}
          {activeView === AppView.MENU && (
            <MenuView
              title={language === 'pt-BR' ? 'Mais' : t.menu}
              user={user ?? undefined}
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
          <QuickEntrySheet
            step={quickAddStep}
            type={quickAddType}
            search={quickAddSearch}
            customers={customersWithBalance
              .filter((customer) =>
                !customer.isCounterpart &&
                (!quickAddSearch.trim() || matchesCustomerSearch(customer, quickAddSearch)),
              )}
            formatCurrency={formatCurrency}
            onType={(type) => {
              setQuickAddType(type);
              setQuickAddStep(2);
            }}
            onBack={() => setQuickAddStep(1)}
            onSearch={setQuickAddSearch}
            onCustomer={(customer) => {
              setIsQuickAddOpen(false);
              setQuickAddSearch('');
              setQuickAddStep(1);
              if (customer.counterpartClosed) {
                showToast(`${customer.name} encerrou a conta. Não é possível criar um lançamento.`);
                return;
              }
              openQuickTransactionForCustomer(customer.id, quickAddType);
            }}
            onNew={() => {
              setPendingTransactionAfterCreate(true);
              setIsQuickAddOpen(false);
              setQuickAddSearch('');
              setQuickAddStep(1);
              setIsCustomerModalOpen(true);
            }}
            onClose={() => {
              setIsQuickAddOpen(false);
              setQuickAddSearch('');
              setQuickAddStep(1);
            }}
          />
        )}

        {isCustomerSettingsOpen && selectedCustomer && !selectedCustomer.isCounterpart && (
          <BottomSheet title="Dados e configurações" subtitle={selectedCustomer.name} onClose={() => setIsCustomerSettingsOpen(false)}>
            <div className="fp-registration-stack">
              <p>Telefone: {selectedCustomer.phone ? formatPhoneDisplay(selectedCustomer.phone) : 'Não informado'}</p>
              <p>E-mail: {selectedCustomer.email || 'Não informado'}</p>
              <button type="button" className="fp-btn fp-btn-primary fp-btn-block" onClick={() => { setIsCustomerSettingsOpen(false); setIsEditCustomerModalOpen(true); }}>Editar dados cadastrais</button>
              <button type="button" className="fp-btn fp-btn-secondary fp-btn-block" onClick={async () => {
                const isActive = selectedCustomer.isActive === false;
                if (!(await confirmDialog(`${isActive ? 'Reativar' : 'Inativar'} ${selectedCustomer.name}?`, isActive ? 'Reativar' : 'Inativar'))) return;
                const result = await updateCustomerActiveStatus(selectedCustomer.id, isActive);
                if (result.error) { showToast(result.error); return; }
                setCustomers((previous) => previous.map((item) => item.id === selectedCustomer.id ? { ...item, isActive } : item));
                showToast(isActive ? 'Cliente reativado.' : 'Cliente inativado. O histórico foi preservado.');
              }}>{selectedCustomer.isActive === false ? 'Reativar cliente' : 'Inativar cliente'}</button>
            </div>
          </BottomSheet>
        )}

        {isNotesModalOpen && selectedCustomer && (
          <BottomSheet title={t.notesHistory} subtitle={selectedCustomer.name} onClose={() => setIsNotesModalOpen(false)}>
            <label className="fp-field fp-sheet-date">
              Filtrar pela data
              <BrDateField ariaLabel="Filtrar anotações por data" value={noteFilterDate} onChange={setNoteFilterDate} />
            </label>
            {noteFilterDate && <button type="button" className="fp-text-link" onClick={() => setNoteFilterDate('')}>Limpar</button>}
            <div className="fp-note-list">
              {(selectedCustomer.notes || [])
                .filter((note) => !noteFilterDate || formatBrDate(note.createdAt) === formatBrDate(noteFilterDate))
                .slice()
                .reverse()
                .map((note: CustomerNote) => (
                  <article key={note.id} className="fp-note-card">
                    {editingNoteId === note.id ? (
                      <>
                        <textarea aria-label="Editar nota" className="fp-input w-full" value={editingNoteText} onChange={(event) => setEditingNoteText(event.target.value)} autoFocus />
                        <div className="fp-note-actions">
                          <button type="button" className="fp-btn fp-btn-secondary" onClick={() => setEditingNoteId(null)}>Cancelar</button>
                          <button type="button" className="fp-btn fp-btn-primary" onClick={() => handleUpdateNote(note.id)}>Salvar</button>
                        </div>
                      </>
                    ) : (
                      <>
                        <time>{formatBrDateTime(note.createdAt)}</time>
                        <p>{note.text}</p>
                        <div className="fp-note-actions">
                          <button type="button" className="fp-note-icon" aria-label="Editar nota" onClick={() => {
                            setEditingNoteId(note.id);
                            setEditingNoteText(note.text);
                          }}><Edit3 size={18} strokeWidth={1.5} aria-hidden="true" /></button>
                          <button type="button" className="fp-note-icon" aria-label="Excluir nota" onClick={async () => {
                            if (await confirmDialog(t.confirmDelete, 'Excluir')) {
                              setCustomers((prev) => prev.map((customer) =>
                                customer.id === selectedCustomer.id
                                  ? { ...customer, notes: (customer.notes || []).filter((item) => item.id !== note.id) }
                                  : customer,
                              ));
                            }
                          }}><Trash2 size={18} strokeWidth={1.5} aria-hidden="true" /></button>
                        </div>
                      </>
                    )}
                  </article>
                ))}
            </div>
            {(selectedCustomer.notes || []).length === 0 && <EmptyState text="Nenhuma nota encontrada." />}
          </BottomSheet>
        )}

        {(isCustomerModalOpen || isEditCustomerModalOpen) && (
          <FullScreenModal onClose={() => { setDuplicateCustomer(null); setCustomerFormWarning(''); setIsCustomerModalOpen(false); setIsEditCustomerModalOpen(false); setPendingTransactionAfterCreate(false); }}>
            <div className="fp-registration" role="dialog" aria-modal="true" aria-labelledby="customer-registration-title">
              <RegistrationBack label={(isEditCustomerModalOpen && customers.find(c => c.id === selectedCustomerId)?.name) || t.customers}
                onBack={() => { setDuplicateCustomer(null); setCustomerFormWarning(''); setIsCustomerModalOpen(false); setIsEditCustomerModalOpen(false); setPendingTransactionAfterCreate(false); }} />
              <form
                    noValidate autoComplete="off"
                    onSubmit={async (e) => {
                      e.preventDefault();
                      if (savingCustomerRef.current) return;
                      const fd = new FormData(e.currentTarget);
                      const name = String(fd.get('name') ?? '').trim();
                      const nameError = validateCustomerName(name);
                      if (nameError) {
                        setCustomerNameError(nameError);
                        e.currentTarget.querySelector<HTMLInputElement>('[name="name"]')?.focus();
                        return;
                      }
                      setCustomerNameError('');
                      const fieldErrors = registrationErrors(registrationData);
                      setRegistrationFieldErrors(fieldErrors);
                      if (Object.keys(fieldErrors).length) { focusRegistrationError(e.currentTarget, fieldErrors); return; }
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
                          registrationData,
                          name,
                          phone,
                          email: fd.get('email') as string,
                          pixKey: fd.get('pixKey') as string,
                        };
                        const phoneError = customerPhoneError(typedPhone);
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
                            true,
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
                          }
                        }
                        setIsCustomerModalOpen(false);
                        setIsEditCustomerModalOpen(false);
                      } finally {
                        savingCustomerRef.current = false;
                        setSavingCustomer(false);
                      }
                    }}
                className="fp-registration-form"
              >
                <div className="fp-registration-scroll">
                  <RegistrationHeading id="customer-registration-title"
                    title={isEditCustomerModalOpen ? t.editCustomer : t.addNewCustomer}
                    subtitle="Escolha o tipo de cadastro." />
                  <div className="fp-registration-width fp-registration-stack">
                    <CustomerRegistrationFields
                      value={registrationData} onChange={setRegistrationData} errors={registrationFieldErrors}
                      cpfRequired={false}
                      defaultName={isEditCustomerModalOpen
                        ? customers.find(c => c.id === selectedCustomerId)?.name
                        : undefined}
                      defaultPhone={isEditCustomerModalOpen ? formatPhoneDisplay(customers.find(c => c.id === selectedCustomerId)?.phone) : undefined}
                      defaultEmail={isEditCustomerModalOpen ? customers.find(c => c.id === selectedCustomerId)?.email : undefined}
                      defaultPix={isEditCustomerModalOpen ? customers.find(c => c.id === selectedCustomerId)?.pixKey : undefined}
                      nameLabel={t.fullName} nameError={customerNameError} clearNameError={() => setCustomerNameError('')}
                    />
                    {customerFormWarning && (
                      <p
                        role="alert"
                        className="fp-registration-notice" data-tone="error"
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
                  </div>
                </div>
                <RegistrationDock>
                  <SaveButton className="fp-btn fp-btn-primary" saving={savingCustomer}
                    label={isEditCustomerModalOpen ? 'Salvar alterações' : 'Salvar cliente'} />
                </RegistrationDock>
              </form>
            </div>
          </FullScreenModal>
        )}

        {isTransactionModalOpen && (
          <FullScreenModal variant="form" onClose={() => { setIsTransactionModalOpen(false); setInstallmentPreFill(null); }}>
            <div className="fp-entry-page" data-variant={!editTransactionData ? transactionType : 'edit'}>
              <PageHeader
                title=""
                backLabel="Voltar"
                onBack={() => {
                  setIsTransactionModalOpen(false);
                  setInstallmentPreFill(null);
                }}
              />
              <div className="fp-entry-scroll">
                <header className="fp-entry-heading">
                  <h1 className="fp-view-title">{
                    editTransactionData ? 'Editar lançamento'
                      : transactionType === 'DEBT' ? 'Novo lançamento'
                        : transactionType === 'PAYMENT' ? 'Registrar recebimento'
                          : transactionType === 'ABATIMENTO' ? 'Abatimento'
                            : 'Devolução'
                  }</h1>
                  {!editTransactionData && (transactionType === 'DEBT' || transactionType === 'PAYMENT') && (
                    <p className="fp-view-lead">{transactionType === 'DEBT' ? 'Me devem' : 'Recebi'}</p>
                  )}
                </header>
                <div className="fp-entry-content">
                  {selectedCustomer && (
                    <CurrentBalanceBanner
                      customerName={selectedCustomer.name}
                      rawBalance={selectedCustomer.rawBalance}
                      formatCurrency={formatCurrency}
                    />
                  )}
                  <form id="transaction-entry" noValidate onSubmit={addTransaction} className="fp-entry">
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
                      <div className="fp-money-field">
                        <span aria-hidden="true">R$</span>
                        <CurrencyInput
                          aria-label={t.amount}
                          value={currentAmountValue}
                          showSymbol={false}
                          placeholder="0,00"
                          autoFocus
                          onChange={(next) => {
                            setCurrentAmountValue(next);
                            if (amountError) setAmountError('');
                          }}
                          className="w-full"
                        />
                      </div>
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
                            className="fp-btn fp-btn-secondary fp-btn-block"
                          >
                            Quitar saldo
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
                        className="w-full px-5 py-4 bg-white border-2 border-[var(--fp-divider)] rounded-t42md font-bold focus:border-[var(--fp-brand)]"
                      />
                      {descriptionError ? (
                        <p role="alert" className="text-sm font-bold text-red-600 mt-2">
                          {descriptionError}
                        </p>
                      ) : null}
                      {transactionType === 'ABATIMENTO' && (
                          <p className="text-xs text-slate-600 font-bold mt-1">
                          O abatimento reduz o saldo sem registrar entrada de dinheiro.
                        </p>
                      )}
                    </div>
                    </div>
                    <div className="fp-form-card">
                      <h2>{transactionType === 'DEBT' ? 'Vencimento e evento' : 'Evento e pagamento'}</h2>
                      {transactionType === 'PAYMENT' && !editTransactionData && !installmentPreFill && selectedCustomer?.isActive !== false && (
                        <fieldset>
                          <legend className="fp-label">Lançamentos relacionados</legend>
                          <p className="fp-view-lead">Selecionar é opcional. O valor será distribuído entre os escolhidos, começando pelo vencimento mais antigo.</p>
                          {openRelatedDebts.length === 0 && <p>Nenhum lançamento em aberto.</p>}
                          {openRelatedDebts.map(({ tx, cents }) => (
                              <label key={tx.id} className="flex items-start gap-3 py-2">
                                <input type="checkbox" checked={selectedDebtIds.includes(tx.id)} onChange={(event) => setSelectedDebtIds((previous) => event.target.checked ? [...previous, tx.id] : previous.filter((id) => id !== tx.id))} />
                                <span>{tx.description || 'Lançamento'} · {formatBrDate(tx.timestamp)} · Vencimento: {tx.dueDate ? formatBrDate(tx.dueDate) : 'sem vencimento'} · Em aberto: {formatCurrency(cents / 100)}</span>
                              </label>
                            ))}
                        </fieldset>
                      )}
                      <label className="fp-label">
                        {t.relatedEvent}
                      </label>
                      <select
                        name="eventId"
                        defaultValue={editTransactionData?.eventId || ''}
                        className="w-full px-5 py-3 bg-white border-2 border-[var(--fp-divider)] rounded-t42md font-bold focus:border-[var(--fp-brand)]"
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
                          className="w-full px-5 py-3 bg-white border-2 border-[var(--fp-divider)] rounded-t42md font-bold focus:border-[var(--fp-brand)]"
                        />
                      </div>
                    ) : transactionType !== 'ABATIMENTO' ? (
                      <div>
                        <label className="fp-label">
                          {t.paymentMethod}
                        </label>
                        <select
                          name="paymentMethod"
                          className="w-full px-5 py-3 bg-white border-2 border-[var(--fp-divider)] rounded-t42md font-bold focus:border-[var(--fp-brand)]"
                        >
                          <option value="PIX">Pix</option>
                          <option value="CREDIT_CARD">Cartão Crédito</option>
                          <option value="DEBIT_CARD">Cartão Débito</option>
                          <option value="COMPENSATION">{t.compensation}</option>
                        </select>
                      </div>
                    ) : null}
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
                            <p>As parcelas vencem a cada 30 dias. A primeira vence na data informada ou, se estiver vazia, em 30 dias.</p>
                            {currentAmountValue != null && currentAmountValue > 0 && (
                              <ul aria-label="Prévia das parcelas" className="space-y-1">
                                {Array.from({ length: installmentCount }, (_, i) => {
                                  const first = brDateInputToTimestamp(dueDateInput) ?? Date.now() + 30 * 86400000;
                                  const value = Math.round(calcInstallment(currentAmountValue, hasInterest ? installmentInterestRate : 0, installmentCount) * 100) / 100;
                                  return <li key={i}>{i + 1}/{installmentCount} · {formatBrDate(first + i * 30 * 86400000)} · {formatCurrency(value)}</li>;
                                })}
                              </ul>
                            )}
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
                  </form>
                </div>
              </div>
              <footer className="fp-entry-dock">
                <SaveButton
                  form="transaction-entry"
                  className="fp-btn fp-btn-primary fp-btn-block"
                  saving={savingTransaction}
                  label={editTransactionData ? 'Salvar alterações' : t.confirmTransaction}
                  aria-label={savingTransaction ? 'Aguarde enquanto o lançamento é enviado' : undefined}
                />
              </footer>
            </div>
          </FullScreenModal>
        )}

        {isEventModalOpen && (
          <FullScreenModal variant="form" label={t.newEvent} onClose={() => setIsEventModalOpen(false)}>
            <div className="fp-entry-page">
              <PageHeader title="" backLabel={t.splitBill} onBack={() => setIsEventModalOpen(false)} />
              <div className="fp-entry-scroll">
                <header className="fp-entry-heading">
                  <h1 className="fp-view-title">{t.newEvent}</h1>
                  <p className="fp-view-lead">Dê um nome à conta que você quer dividir.</p>
                </header>
                <div className="fp-entry-content">
                  <form id="event-entry" className="fp-entry"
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
                  </form>
                </div>
              </div>
              <footer className="fp-entry-dock">
                <SaveButton form="event-entry" className="fp-btn fp-btn-primary fp-btn-block" saving={savingEvent} label="Criar evento" />
              </footer>
            </div>
          </FullScreenModal>
        )}
      </div>
      <AttachmentViewer attachment={attachmentToView} onClose={() => setAttachmentToView(null)} />
    </div>
  );
};

export default App;
