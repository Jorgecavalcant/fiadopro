import { query } from '../config/database.js';
import { ApiError } from '../middleware/errorHandler.js';
import { PLAN_LIMITS, Plan, getUserPlan, maxReportMonths } from './plans.js';

export type LimitKind = 'customers' | 'events' | 'participants';

/** Contagem canônica compartilhada pela regra de limite e pelo status do plano. */
export async function countActiveCustomers(
  userId: string,
  runQuery: (sql: string, params?: unknown[]) => Promise<{ rows: Array<{ total: number | string }> }> = query,
): Promise<number> {
  const result = await runQuery(
    `SELECT COUNT(*)::int AS total
       FROM customers
      WHERE owner_user_id = $1 AND deleted_at IS NULL AND is_active = TRUE`,
    [userId],
  );
  return Number(result.rows[0]?.total ?? 0);
}

/** Teto do plano. null significa sem teto. */
export function maxFor(plan: Plan, kind: LimitKind): number | null {
  const limits = PLAN_LIMITS[plan];
  if (kind === 'customers') return limits.maxCustomers;
  if (kind === 'events') return limits.maxEvents;
  return limits.maxParticipantsPerEvent;
}

/** Cabe mais um registro desse tipo nesse plano. */
export function withinLimit(plan: Plan, kind: LimitKind, count: number): boolean {
  const max = maxFor(plan, kind);
  return max === null || count <= max;
}

/** A janela pedida cabe no relatório daquele plano. */
export function reportMonthsAllowed(plan: Plan, months: number): boolean {
  return months <= maxReportMonths(plan);
}

/**
 * Recusa criar clientes acima do teto. Não consulta o provedor de pagamento.
 * adding é quantos clientes novos entram agora.
 */
export async function assertCanAddCustomers(
  userId: string,
  adding: number,
  planOverride?: Plan,
  runQuery: (sql: string, params?: unknown[]) => Promise<{ rows: Array<{ total: number | string }> }> = query,
): Promise<void> {
  if (adding <= 0) return;
  const plan = planOverride ?? await getUserPlan(userId);
  const max = maxFor(plan, 'customers');
  if (max === null) return;

  const total = await countActiveCustomers(userId, runQuery);
  if (total + adding > max) {
    throw new ApiError(403, `Seu plano permite até ${max} clientes.`, 'PLAN_LIMIT');
  }
}
