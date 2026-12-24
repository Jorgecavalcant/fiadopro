import React, { useCallback, useEffect, useState } from 'react';
import {
  Users,
  Bot,
  BarChart3,
  CreditCard,
  ClipboardList,
  Archive,
  Gift,
  Megaphone,
  ListOrdered,
  Search,
  KeyRound,
  ShieldCheck,
  ShieldOff,
  Loader2,
  AlertCircle,
} from 'lucide-react';
import { adminFetch } from './adminApi';
import { formatBrDate } from '../utils/formatBr';
import { confirmDialog } from '../utils/confirmDialog';
import { showToast } from '../utils/toast';
import { AdminAuditTab } from './AdminAuditTab';
import { AdminBlockDialog } from './AdminBlockDialog';
import { useDialogFocus } from '../hooks/useDialogFocus';
import { AdminClosedTab } from './AdminClosedTab';
import { AdminGrantsTab } from './AdminGrantsTab';
import { AdminOverviewTab } from './AdminOverviewTab';
import { AdminTransactionsTab } from './AdminTransactionsTab';
import { MarketingTab } from './marketing/MarketingTab';
import './marketing/marketing.css';
import './admin-panel.css';
import { BLOCK_REASON_LABEL } from './adminLabels';
import AdminAIConfig from './AdminAIConfig';

/* ============================================================
 * Tipos (espelham o envelope { success, ... } do backend /api/admin/*)
 * ============================================================ */
type AdminTab =
  | 'users'
  | 'closed'
  | 'overview'
  | 'transactions'
  | 'subscriptions'
  | 'audit'
  | 'grants'
  | 'marketing'
  | 'ai';
type AdminGroup = 'accounts' | 'operations' | 'settings';

const ADMIN_GROUPS: {
  id: AdminGroup;
  label: string;
  tabs: { id: AdminTab; label: string; icon: React.FC<{ className?: string }> }[];
}[] = [
  {
    id: 'accounts',
    label: 'Contas',
    tabs: [
      { id: 'users', label: 'Usuários', icon: Users },
      { id: 'closed', label: 'Contas encerradas', icon: Archive },
    ],
  },
  {
    id: 'operations',
    label: 'Operação',
    tabs: [
      { id: 'overview', label: 'Visão geral', icon: BarChart3 },
      { id: 'transactions', label: 'Lançamentos', icon: ListOrdered },
      { id: 'subscriptions', label: 'Assinaturas', icon: CreditCard },
      { id: 'audit', label: 'Histórico de ações', icon: ClipboardList },
      { id: 'grants', label: 'Planos e benefícios', icon: Gift },
    ],
  },
  {
    id: 'settings',
    label: 'Configurações',
    tabs: [
      { id: 'marketing', label: 'Marketing', icon: Megaphone },
      { id: 'ai', label: 'IA', icon: Bot },
    ],
  },
];

function getSavedAdminTab(): AdminTab {
  try {
    const value = window.sessionStorage.getItem('fp-admin-section') as AdminTab | null;
    if (value && ADMIN_GROUPS.some((group) => group.tabs.some((item) => item.id === value)))
      return value;
  } catch {
    /* Storage indisponível: inicia em Usuários. */
  }
  return 'users';
}

interface AdminUser {
  id: string;
  email: string | null;
  full_name: string | null;
  phone: string | null;
  avatar_url: string | null;
  role: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
  block_reason?: string | null;
  block_note?: string | null;
  legal_hold?: boolean;
  blocked_at?: string | null;
  plan?: string;
}

interface UsersMeta {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

/* ============================================================
 * Cliente HTTP mínimo — sempre credentials:'include' (cookie httpOnly)
 * ============================================================ */
/* ============================================================
 * Componente raiz
 * ============================================================ */
const AdminPanel: React.FC<{ currentUserId?: string }> = ({ currentUserId }) => {
  const [tab, setTab] = useState<AdminTab>(getSavedAdminTab);
  const group =
    ADMIN_GROUPS.find((item) => item.tabs.some((entry) => entry.id === tab)) ?? ADMIN_GROUPS[0];
  const sectionLabel = group.tabs.find((item) => item.id === tab)?.label ?? 'Usuários';

  useEffect(() => {
    try {
      window.sessionStorage.setItem('fp-admin-section', tab);
    } catch {
      /* Sem persistência neste navegador. */
    }
  }, [tab]);

  const handleTabKeyDown = (event: React.KeyboardEvent<HTMLDivElement>, ids: string[]) => {
    const current = ids.indexOf((event.target as HTMLElement).id);
    if (current < 0) return;
    let next = current;
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') next = (current + 1) % ids.length;
    else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp')
      next = (current - 1 + ids.length) % ids.length;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = ids.length - 1;
    else return;
    event.preventDefault();
    document.getElementById(ids[next])?.focus();
    document.getElementById(ids[next])?.click();
  };

  return (
    <div className="fp-admin-panel space-y-6">
      <div>
        <p className="fp-admin-eyebrow">Painel administrativo</p>
        <h2 className="fp-admin-title">{sectionLabel}</h2>
        <p className="fp-admin-sub">Contas, pagamentos e ferramentas do negócio.</p>
      </div>

      <div
        className="fp-admin-groups"
        role="tablist"
        aria-label="Grupos administrativos"
        onKeyDown={(event) =>
          handleTabKeyDown(
            event,
            ADMIN_GROUPS.map((item) => `admin-group-${item.id}`),
          )
        }
      >
        {ADMIN_GROUPS.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={group.id === item.id}
            id={`admin-group-${item.id}`}
            aria-controls="admin-group-panel"
            tabIndex={group.id === item.id ? 0 : -1}
            onClick={() =>
              setTab((current) =>
                item.tabs.some((entry) => entry.id === current) ? current : item.tabs[0].id,
              )
            }
            className={`fp-admin-group${group.id === item.id ? ' on' : ''}`}
          >
            {item.label}
          </button>
        ))}
      </div>

      <div id="admin-group-panel" role="tabpanel" aria-labelledby={`admin-group-${group.id}`}>
        <div
          id="admin-section-tabs"
          className="fp-admin-tabs"
          role="tablist"
          aria-label={`${group.label}: seções`}
          onKeyDown={(event) =>
            handleTabKeyDown(
              event,
              group.tabs.map((item) => `admin-tab-${item.id}`),
            )
          }
        >
          {group.tabs.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={tab === id}
              aria-controls={tab === id ? `admin-tabpanel-${tab}` : undefined}
              id={`admin-tab-${id}`}
              tabIndex={tab === id ? 0 : -1}
              onClick={() => setTab(id)}
              className={`fp-admin-tab${tab === id ? ' on' : ''}`}
            >
              <Icon aria-hidden="true" />
              {label}
            </button>
          ))}
        </div>

        <div
          id={`admin-tabpanel-${tab}`}
          role="tabpanel"
          aria-labelledby={`admin-tab-${tab}`}
          tabIndex={0}
        >
          {tab === 'users' && <UsersTab currentUserId={currentUserId} />}
          {tab === 'overview' && <AdminOverviewTab />}
          {tab === 'grants' && <AdminGrantsTab />}
          {tab === 'marketing' && <MarketingTab />}
          {tab === 'transactions' && <AdminTransactionsTab />}
          {tab === 'subscriptions' && <AdminSubscriptionsTab />}
          {tab === 'audit' && <AdminAuditTab />}
          {tab === 'closed' && <AdminClosedTab />}
          {tab === 'ai' && <AdminAIConfig />}
        </div>
      </div>
    </div>
  );
};

/* ============================================================
 * Helpers de UI compartilhados
 * ============================================================ */
const LoadingBlock: React.FC = () => (
  <div className="flex items-center justify-center gap-2 text-slate-400 font-semibold py-16">
    <Loader2 className="w-5 h-5 animate-spin" /> Carregando...
  </div>
);

const AdminSubscriptionsTab: React.FC = () => {
  const [items, setItems] = useState<
    {
      account: string | null;
      plan: string;
      status: string;
      periodStart: string | null;
      periodEnd: string | null;
      origin: string;
    }[]
  >([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  useEffect(() => {
    let cancelled = false;
    adminFetch<{ subscriptions: typeof items }>('/subscriptions')
      .then((result) => {
        if (!cancelled) setItems(result.subscriptions ?? []);
      })
      .catch(() => {
        if (!cancelled)
          setError(
            'Não foi possível atualizar os dados de cobrança. Exibimos o último estado sincronizado disponível.',
          );
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);
  const date = (value: string | null) => {
    if (!value) return '—';
    const calendarDate = /^(\d{4}-\d{2}-\d{2})(?:$|T)/.exec(value)?.[1] ?? value;
    return formatBrDate(calendarDate);
  };
  return (
    <section className="fp-card">
      <div className="fp-card-header">
        <h2>Assinaturas e pagamentos</h2>
        <p>Assinaturas Stripe representam cobranças; uma cortesia pode conceder um plano sem assinatura paga.</p>
        <span>Somente leitura</span>
      </div>
      {error && (
        <div className="fp-error" role="alert">
          {error}
        </div>
      )}
      <div className="fp-table-container">
        <table className="fp-table">
          <thead>
            <tr>
              <th>Conta</th>
              <th>Plano</th>
              <th>Status</th>
              <th>Período atual</th>
              <th>Origem</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={5} className="fp-table-loading">
                  Carregando assinaturas…
                </td>
              </tr>
            ) : items.length === 0 ? (
              <tr>
                <td colSpan={5} className="fp-table-empty">
                  Nenhuma assinatura encontrada.
                </td>
              </tr>
            ) : (
              items.map((item, index) => (
                <tr key={`${item.account}-${index}`}>
                  <td>{item.account || '—'}</td>
                  <td>{item.plan}</td>
                  <td>{item.status}</td>
                  <td>
                    {date(item.periodStart)} – {date(item.periodEnd)}
                  </td>
                  <td>{item.origin}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
};

const ErrorBanner: React.FC<{ message: string }> = ({ message }) => (
  <div
    role="alert"
    className="flex items-center gap-2 bg-red-50 text-red-700 font-semibold text-sm rounded-2xl px-4 py-3"
  >
    <AlertCircle className="w-4 h-4 shrink-0" /> {message}
  </div>
);

/* ============================================================
 * Aba: Usuários
 * ============================================================ */
const UsersTab: React.FC<{ currentUserId?: string }> = ({ currentUserId }) => {
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [meta, setMeta] = useState<UsersMeta | null>(null);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [editingUser, setEditingUser] = useState<AdminUser | null>(null);
  const editDialogRef = React.useRef<HTMLDivElement>(null);
  const editTriggerRef = React.useRef<HTMLElement | null>(null);
  const [accessUser, setAccessUser] = useState<AdminUser | null>(null);
  const accessTriggerRef = React.useRef<HTMLButtonElement | null>(null);
  const [revealedUsers, setRevealedUsers] = useState<Record<string, AdminUser>>({});
  const [editForm, setEditForm] = useState({ full_name: '', phone: '' });
  const [savingId, setSavingId] = useState<string | null>(null);
  useDialogFocus(editDialogRef, () => setEditingUser(null), Boolean(editingUser), undefined, editTriggerRef);

  const limit = 20;

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams({ page: String(page), limit: String(limit) });
      if (search) params.set('search', search);
      const data = await adminFetch<{ users: AdminUser[]; meta: UsersMeta }>(
        `/users?${params.toString()}`,
      );
      setUsers(data.users);
      setMeta(data.meta);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao carregar usuários');
    } finally {
      setLoading(false);
    }
  }, [page, search]);

  useEffect(() => {
    load();
  }, [load]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
    setSearch(searchInput.trim());
  };

  const confirmAccess = async (input: { reason: string; note: string }) => {
    if (!accessUser) return;
    const blocking = accessUser.is_active;
    setSavingId(accessUser.id);
    try {
      const data = await adminFetch<{ user: AdminUser }>(`/users/${accessUser.id}`, {
        method: 'PATCH',
        body: JSON.stringify(
          blocking
            ? { is_active: false, block_reason: input.reason, block_note: input.note || undefined }
            : { is_active: true, unblock_note: input.note },
        ),
      });
      setUsers((prev) => prev.map((u) => (u.id === accessUser.id ? data.user : u)));
      setAccessUser(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao atualizar usuário');
    } finally {
      setSavingId(null);
    }
  };

  const loadFullUser = async (user: AdminUser) => {
    const data = await adminFetch<{ user: AdminUser }>(`/users/${user.id}`);
    return data.user;
  };

  const openEdit = async (user: AdminUser) => {
    setSavingId(user.id);
    try {
      const fullUser = await loadFullUser(user);
      setEditingUser(fullUser);
      setEditForm({ full_name: fullUser.full_name || '', phone: fullUser.phone || '' });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao carregar usuário');
    } finally {
      setSavingId(null);
    }
  };

  const saveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;
    setSavingId(editingUser.id);
    try {
      const data = await adminFetch<{ user: AdminUser }>(`/users/${editingUser.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ full_name: editForm.full_name, phone: editForm.phone || null }),
      });
      setUsers((prev) => prev.map((u) => (u.id === editingUser.id ? data.user : u)));
      setEditingUser(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao salvar usuário');
    } finally {
      setSavingId(null);
    }
  };

  const resetPassword = async (user: AdminUser) => {
    setSavingId(user.id);
    let fullUser: AdminUser;
    try {
      fullUser = await loadFullUser(user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao carregar usuário');
      setSavingId(null);
      return;
    }
    setSavingId(null);
    if (
      !(await confirmDialog(
        `Enviar e-mail de redefinição de senha para ${fullUser.email}?`,
        'Enviar e-mail',
      ))
    )
      return;
    setSavingId(user.id);
    try {
      await adminFetch(`/users/${user.id}/reset-password`, { method: 'POST' });
      void showToast('E-mail de redefinição enviado.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao solicitar redefinição de senha');
    } finally {
      setSavingId(null);
    }
  };

  return (
    <div className="space-y-4">
      <form onSubmit={handleSearchSubmit} className="fp-admin-search">
        <div className="relative flex-1">
          <Search className="w-4 h-4 absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            aria-label="Buscar usuário por nome ou contato"
            placeholder="Buscar usuário"
            className="fp-input pl-10"
          />
        </div>
        <button type="submit" className="fp-btn fp-btn-primary">
          Buscar
        </button>
      </form>

      {error && <ErrorBanner message={error} />}

      <section className="fp-card fp-admin-users" aria-label="Lista de usuários">
        {loading ? (
          <LoadingBlock />
        ) : (
          <>
            <div className="fp-admin-users-heading">
              <strong>Usuários</strong>
              <span>{meta?.total ?? users.length} contas</span>
            </div>
            <div className="fp-admin-user-list">
              {users.map((u) => {
                const visible = revealedUsers[u.id];
                const name = u.full_name || 'Usuário';
                const initials = name
                  .split(/\s+/)
                  .filter(Boolean)
                  .slice(0, 2)
                  .map((part) => part[0])
                  .join('')
                  .toLocaleUpperCase('pt-BR');
                return (
                  <article className="fp-admin-user" key={u.id}>
                    <span className="fp-admin-avatar" aria-hidden="true">
                      {initials || 'U'}
                    </span>
                    <div className="fp-admin-user-main">
                      <div className="fp-admin-user-title">
                        <strong>{name}</strong>
                        <span className={`fp-admin-status${u.is_active ? ' is-active' : ''}`}>
                          {u.is_active ? 'Ativo' : 'Bloqueado'}
                        </span>
                      </div>
                      <p className="fp-admin-contact">
                        {visible
                          ? [visible.email, visible.phone].filter(Boolean).join(' · ') ||
                            'Sem contato cadastrado'
                          : [u.email, u.phone].filter(Boolean).join(' · ') ||
                            'Contato não informado'}
                      </p>
                      <p className="fp-admin-user-meta">
                        {u.role === 'admin' ? 'Administrador' : 'Comerciante'} · Plano efetivo{' '}
                        {u.plan || 'Free'}
                        {u.legal_hold || u.block_reason
                          ? ` · ${u.legal_hold ? 'Ordem judicial' : BLOCK_REASON_LABEL[u.block_reason || ''] || 'Bloqueio'}`
                          : ''}
                      </p>
                      <div className="fp-admin-user-actions">
                        <button
                          type="button"
                          className="fp-admin-text-action"
                          disabled={savingId === u.id}
                          onClick={async () => {
                            if (visible) {
                              setRevealedUsers((current) => {
                                const next = { ...current };
                                delete next[u.id];
                                return next;
                              });
                              return;
                            }
                            setSavingId(u.id);
                            try {
                              const fullUser = await loadFullUser(u);
                              setRevealedUsers((current) => ({ ...current, [u.id]: fullUser }));
                            } catch (err) {
                              setError(
                                err instanceof Error ? err.message : 'Erro ao carregar contato',
                              );
                            } finally {
                              setSavingId(null);
                            }
                          }}
                        >
                          {savingId === u.id
                            ? 'Carregando…'
                            : visible
                              ? 'Ocultar contato'
                              : 'Mostrar contato'}
                        </button>
                        <button
                          type="button"
                          className="fp-admin-text-action"
                          onClick={(event) => { editTriggerRef.current = event.currentTarget; void openEdit(u); }}
                          disabled={savingId === u.id}
                        >
                          Editar
                        </button>
                        {currentUserId === u.id && u.is_active ? (
                          <button
                            type="button"
                            aria-label="Bloquear a própria conta"
                            title="Você não pode bloquear a sua própria conta"
                            disabled
                            className="fp-admin-action fp-admin-icon-action p-2 rounded-xl text-slate-300 cursor-not-allowed"
                          >
                            <ShieldOff className="w-4 h-4" />
                            <span className="fp-admin-action-label">Não pode bloquear</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            aria-label={u.is_active ? 'Bloquear acesso' : 'Desbloquear acesso'}
                            title={u.is_active ? 'Desativar' : 'Ativar'}
                            onClick={async (event) => {
                              accessTriggerRef.current = event.currentTarget;
                              setSavingId(u.id);
                              try {
                                setAccessUser(await loadFullUser(u));
                              } catch (err) {
                                setError(
                                  err instanceof Error ? err.message : 'Erro ao carregar usuário',
                                );
                              } finally {
                                setSavingId(null);
                              }
                            }}
                            disabled={savingId === u.id}
                            className={`fp-admin-action fp-admin-icon-action p-2 rounded-xl disabled:opacity-50${u.is_active ? ' fp-admin-action-danger' : ''}`}
                          >
                            {u.is_active ? (
                              <ShieldOff className="w-4 h-4" />
                            ) : (
                              <ShieldCheck className="w-4 h-4" />
                            )}
                            <span className="fp-admin-action-label">
                              {u.is_active ? 'Bloquear' : 'Desbloquear'}
                            </span>
                          </button>
                        )}
                        <button
                          type="button"
                          title="Redefinir senha"
                          aria-label="Redefinir senha"
                          onClick={() => resetPassword(u)}
                          disabled={savingId === u.id}
                          className="fp-admin-action fp-admin-icon-action p-2 rounded-xl text-slate-500 hover:bg-slate-100 disabled:opacity-50"
                        >
                          <KeyRound className="w-4 h-4" />
                          <span className="fp-admin-action-label">Redefinir senha</span>
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
              {users.length === 0 && <p className="fp-admin-empty">Nenhum usuário encontrado.</p>}
            </div>
          </>
        )}
      </section>

      {meta && meta.totalPages > 1 && (
        <div className="flex items-center justify-between text-sm font-semibold text-slate-500">
          <span>
            {meta.total} usuário(s) — página {meta.page} de {meta.totalPages}
          </span>
          <div className="flex gap-2">
            <button
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page <= 1}
              className="fp-btn fp-btn-ghost disabled:opacity-40"
            >
              Anterior
            </button>
            <button
              onClick={() => setPage((p) => Math.min(meta.totalPages, p + 1))}
              disabled={page >= meta.totalPages}
              className="fp-btn fp-btn-ghost disabled:opacity-40"
            >
              Próxima
            </button>
          </div>
        </div>
      )}

      {accessUser && (
        <AdminBlockDialog
          returnFocusRef={accessTriggerRef}
          userName={accessUser.full_name || accessUser.email || 'Usuário'}
          blocking={accessUser.is_active}
          saving={savingId === accessUser.id}
          onClose={() => setAccessUser(null)}
          onConfirm={confirmAccess}
        />
      )}

      {editingUser && (
        <div
          className="fp-overlay flex items-center justify-center p-4"
          onClick={() => setEditingUser(null)}
        >
          <div ref={editDialogRef} className="fp-modal w-full max-w-md p-8" role="dialog" aria-modal="true" aria-labelledby="admin-edit-user-title" tabIndex={-1} onClick={(e) => e.stopPropagation()}>
            <h3 id="admin-edit-user-title" className="text-lg font-semibold text-slate-900 mb-6">Editar usuário</h3>
            <form onSubmit={saveEdit} className="space-y-4">
              <div className="space-y-1">
                <label className="fp-admin-label" htmlFor="admin-edit-full-name">Nome completo</label>
                <input
                  id="admin-edit-full-name"
                  value={editForm.full_name}
                  onChange={(e) => setEditForm((f) => ({ ...f, full_name: e.target.value }))}
                  className="fp-input"
                  minLength={2}
                  maxLength={100}
                  required
                />
              </div>
              <div className="space-y-1">
                <label className="fp-admin-label" htmlFor="admin-edit-phone">Telefone</label>
                <input
                  id="admin-edit-phone"
                  value={editForm.phone}
                  onChange={(e) => setEditForm((f) => ({ ...f, phone: e.target.value }))}
                  className="fp-input"
                  maxLength={20}
                />
              </div>
              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingUser(null)}
                  className="fp-btn fp-btn-ghost flex-1"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingId === editingUser.id}
                  className="fp-btn fp-btn-primary flex-1 disabled:opacity-60"
                >
                  {savingId === editingUser.id ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> Salvando...
                    </>
                  ) : (
                    'Salvar'
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminPanel;
