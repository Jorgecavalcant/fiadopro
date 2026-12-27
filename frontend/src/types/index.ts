export type RegistrationData =
  | { personType: 'PF'; cpf: string }
  | { personType: 'PJ'; cnpj: string; razaoSocial: string; nomeFantasia: string; cnae: string; atividade: string; endereco: { cep: string; rua: string; numero: string; complemento: string; bairro: string; cidade: string; uf: string }; socio: { nome: string; cpf: string; email?: string }; outrosSocios?: string[] };

export type TransactionType = 'DEBT' | 'PAYMENT' | 'REFUND' | 'ABATIMENTO';
export type TransactionStatus = 'CONFIRMED' | 'PENDING' | 'REJECTED' | 'CANCELLED';
export type Language = 'en' | 'pt-BR';
export type OverpaymentStrategy = 'PROFIT' | 'RETURN';
export type PaymentMethod = 'PIX' | 'CREDIT_CARD' | 'DEBIT_CARD' | 'COMPENSATION';
export type PlanType = 'FREE' | 'PRO' | 'ENTERPRISE';

export interface SubscriptionPlan {
  type: PlanType;
  maxCustomers: number;
  maxEvents: number;
  maxParticipantsPerEvent: number;
  hasAI: boolean;
  hasAds: boolean;
  /** null = sem preço (Enterprise e Android). O Pro no site recebe o número da API. */
  monthlyPrice: number | null;
  expiresAt?: number;
}

export interface OwnerExpense {
  id: string;
  eventId: string;
  eventName: string;
  amount: number;
  description: string;
  date: number;
  isPaid: boolean;
  paidAt?: number;
  paymentMethod?: PaymentMethod;
}

export interface Donation {
  id: string;
  associationName: string;
  amount: number;
  date: number;
  receiptUrl?: string;
}

export interface UserCredentials {
  passwordHash: string;
  salt?: string; // per-user random salt (PBKDF2); absent = legacy SHA-256
  userId?: string; // stable identity across logins
}

export interface User {
  registrationData?: RegistrationData;
  id: string;
  name: string;
  email: string;
  avatar?: string;
  phone?: string;
  address?: string;
  pixKey?: string;
  defaultInterestRate?: number;
  /** Preenchido pelo backend (/api/auth/me). Nunca decidir autorização só com isto no frontend. */
  role?: 'user' | 'admin';
  /** False só quando o backend confirma que a conta não tem senha. */
  hasPassword?: boolean;
}

export interface CustomerNote {
  id: string;
  text: string;
  createdAt: number;
}

export interface TransactionAttachment {
  data: string;
  mimeType: string;
  name: string;
}

export interface Transaction {
  id: string;
  customerId: string;
  amount: number;
  type: TransactionType;
  description: string;
  timestamp: number;
  dueDate?: number;
  paymentMethod?: PaymentMethod;
  eventId?: string;
  attachment?: TransactionAttachment;
  status: TransactionStatus;
  deletedAt?: number | null;
  fromUserId?: string;
  installmentNumber?: number;
  totalInstallments?: number;
  installmentGroupId?: string;
  appliesToTransactionId?: string;
  selectedDebtIds?: string[];
  allocations?: Array<{ debtId: string; amount: number }>;
  allocationPendingSync?: boolean;
  /** Metadado local/de sync que identifica quitação integral de um grupo. */
  isInstallmentSettlement?: boolean;
  interestRate?: number;
  /** O lojista confirmou que este pagamento a maior vira crédito. Não vai para o banco. */
  creditConfirmed?: boolean;
  /** Pagamento Pix local aguardando aceite do servidor. */
  pixPendingSync?: boolean;
  createdByUserId?: string;
  ownerUserId?: string;
}

export interface Customer {
  registrationData?: RegistrationData;
  id: string;
  /** Cliente pausado pelo lojista; é diferente da exclusão lógica. */
  isActive?: boolean;
  linkedUserId?: string | null;
  name: string;
  phone: string;
  email?: string;
  notes?: CustomerNote[];
  createdAt: number;
  overpaymentStrategy?: OverpaymentStrategy;
  pixKey?: string;
  score?: number;
  trusted?: boolean;
  donations?: Donation[];
  /** Vínculo com conta encerrada: consulta segue, lançamento novo não. */
  counterpartClosed?: boolean;
  /** Relação compartilhada em que o usuário atual é a contraparte. */
  isCounterpart?: boolean;
  /** Saldo confirmado + pendente agregado no servidor; ausente em dados offline antigos. */
  serverBalance?: number;
}

export interface CustomerWithBalance extends Customer {
  balance: number;
  rawBalance: number;
  lastActivity: number;
  isOverdue: boolean;
  score?: number;
}

export interface BillItem {
  id: string;
  name: string;
  /** Derivado de quantity * unitPrice — sempre recalculado quando um dos dois muda.
   * Itens legados (criados antes de quantity/unitPrice existirem) só têm price setado
   * direto; nesse caso quantity/unitPrice ficam undefined e o fallback é quantity=1,
   * unitPrice=price (ver utils/billSplit.ts). */
  price: number;
  quantity?: number;
  unitPrice?: number;
}

export interface Participant {
  id: string;
  name: string;
  itemIds: string[];
  isOwner?: boolean;
}

export interface Debt {
  id: string;
  customerId: string;
  eventId: string;
  amount: number;
  description: string;
  createdAt: number;
  isPaid: boolean;
}

export interface BillEvent {
  id: string;
  name: string;
  date: number;
  items: BillItem[];
  participants: Participant[];
  isCompleted: boolean;
  ownerParticipating: boolean;
  /** true quando o evento já foi confirmado (isCompleted) ao menos uma vez e sofreu
   * uma edição relevante depois (item ou participante) — sinaliza que a divisão
   * precisa ser recalculada e reaplicada via handleConfirmSplit. */
  splitDirty?: boolean;
}

export type AuditAction =
  'CREATE' | 'UPDATE' | 'DELETE' | 'PAYMENT_CONFIRM' | 'PAYMENT_REJECT' | 'SPLIT_CONFIRMED';
export type AuditEntity = 'CUSTOMER' | 'TRANSACTION' | 'EVENT' | 'DEBT';

export interface AuditEntry {
  id: string;
  timestamp: number;
  userId: string;
  userName: string;
  action: AuditAction;
  entity: AuditEntity;
  entityId: string;
  description: string;
}

export interface AppData {
  customers: Customer[];
  transactions: Transaction[];
  events: BillEvent[];
  language?: Language;
  isPro?: boolean;
  user?: User | null;
  debts?: Debt[];
  auditLog?: AuditEntry[];
  plan?: SubscriptionPlan;
  credentials?: UserCredentials;
  ownerExpenses?: OwnerExpense[];
}

export enum AppView {
  DASHBOARD = 'DASHBOARD',
  CUSTOMERS = 'CUSTOMERS',
  CUSTOMER_DETAIL = 'CUSTOMER_DETAIL',
  TRANSACTION_DETAIL = 'TRANSACTION_DETAIL',
  INSIGHTS = 'INSIGHTS',
  SPLIT_BILL = 'SPLIT_BILL',
  EVENT_DETAIL = 'EVENT_DETAIL',
  NOTIFICATIONS = 'NOTIFICATIONS',
  TO_PAY = 'TO_PAY',
  DEBTORS_LIST = 'DEBTORS_LIST',
  RECEIVABLES_LIST = 'RECEIVABLES_LIST',
  RECEIVED_LIST = 'RECEIVED_LIST',
  OVERDUE_LIST = 'OVERDUE_LIST',
  PROFILE = 'PROFILE',
  AUDIT_LOG = 'AUDIT_LOG',
  MY_EXPENSES = 'MY_EXPENSES',
  SCORE_DETAIL = 'SCORE_DETAIL',
  CUSTOMER_MANAGEMENT = 'CUSTOMER_MANAGEMENT',
  HELP = 'HELP',
  INBOX = 'INBOX',
  MY_DEBTS = 'MY_DEBTS',
  ADMIN = 'ADMIN',
  STATEMENT = 'STATEMENT',
  MENU = 'MENU',
  SUBSCRIPTIONS = 'SUBSCRIPTIONS',
}
