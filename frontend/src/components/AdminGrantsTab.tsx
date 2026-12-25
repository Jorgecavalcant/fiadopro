import React, { useCallback, useEffect, useState } from 'react';
import { formatBrDateTime } from '../utils/formatBr';
import { adminFetch } from './adminApi';

type GrantKind = 'cortesia' | 'trial' | 'cupom';
type GrantPlan = 'PRO' | 'ENTERPRISE';
type Audience = 'all' | 'selected';
type GrantAction = 'grant' | 'promotion';
interface GrantUserOption {
  id: string;
  full_name: string | null;
  email: string | null;
  phone: string | null;
}

interface ListedGrant {
  id: string;
  name: string;
  plan: string;
  source: string;
  expiresAt: string | null;
}

interface ListedPromotion {
  id: string;
  plan: string;
  source: string;
  audience: string;
  expiresAt: string;
  userCount: number;
}

const SOURCE_LABEL: Record<string, string> = {
  cortesia: 'Cortesia',
  trial: 'Teste grátis',
  cupom: 'Cupom',
  promocao: 'Promoção',
};

const PLAN_LABEL: Record<string, string> = {
  PRO: 'Pro',
  ENTERPRISE: 'Enterprise',
};

function formatWhen(value: string | null) {
  if (!value) return 'Sem prazo';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return formatBrDateTime(date);
}

function toIso(value: string) {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString();
}

export const AdminGrantsTab: React.FC = () => {
  const [grants, setGrants] = useState<ListedGrant[]>([]);
  const [promotions, setPromotions] = useState<ListedPromotion[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [confirmation, setConfirmation] = useState('');
  const [action, setAction] = useState<GrantAction | null>(null);

  const [accountQuery, setAccountQuery] = useState('');
  const [accountResults, setAccountResults] = useState<GrantUserOption[]>([]);
  const [selectedAccount, setSelectedAccount] = useState<GrantUserOption | null>(null);
  const [selectedPromoAccounts, setSelectedPromoAccounts] = useState<GrantUserOption[]>([]);
  const [searchingAccounts, setSearchingAccounts] = useState(false);
  const [kind, setKind] = useState<GrantKind>('cortesia');
  const [plan, setPlan] = useState<GrantPlan>('PRO');
  const [expiresAt, setExpiresAt] = useState('');
  const [note, setNote] = useState('');

  const [promoPlan, setPromoPlan] = useState<GrantPlan>('PRO');
  const [audience, setAudience] = useState<Audience>('all');
  const [promoExpires, setPromoExpires] = useState('');
  const [promoNote, setPromoNote] = useState('');
  const [promoSource, setPromoSource] = useState<'promocao' | 'cupom'>('promocao');
  const promoExpiryValid = Boolean(
    toIso(promoExpires) && new Date(promoExpires).getTime() > Date.now(),
  );
  const grantExpiryValid =
    kind !== 'cupom' || Boolean(toIso(expiresAt) && new Date(expiresAt).getTime() > Date.now());
  const grantReady = Boolean(selectedAccount && note.trim().length >= 8 && grantExpiryValid);
  const promoReady = Boolean(
    promoNote.trim().length >= 8 &&
    promoExpiryValid &&
    (audience === 'all' || selectedPromoAccounts.length > 0),
  );

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await adminFetch<{ grants: ListedGrant[]; promotions: ListedPromotion[] }>(
        '/grants',
      );
      setGrants(data.grants);
      setPromotions(data.promotions);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao carregar as concessões');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const searchAccounts = async (event: React.FormEvent) => {
    event.preventDefault();
    const query = accountQuery.trim();
    if (query.length < 2) {
      setError('Digite pelo menos 2 caracteres do nome da conta.');
      setAccountResults([]);
      return;
    }
    setSearchingAccounts(true);
    setError('');
    try {
      const result = await adminFetch<{ users: GrantUserOption[] }>(
        `/users?search=${encodeURIComponent(query)}&page=1&limit=8`,
      );
      setAccountResults(result.users ?? []);
      setSelectedAccount(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível buscar as contas.');
    } finally {
      setSearchingAccounts(false);
    }
  };

  const grant = async (event: React.FormEvent) => {
    event.preventDefault();
    if (saving) return;
    if (!selectedAccount) {
      setError('Busque e selecione uma conta antes de conceder.');
      return;
    }
    setSaving(true);
    setError('');
    setConfirmation('');
    const grantedPlan = kind === 'trial' ? 'PRO' : plan;
    try {
      const result = await adminFetch<{
        grant: { plan: string | null; expiresAt: string | null };
      }>('/grants', {
        method: 'POST',
        body: JSON.stringify({
          userId: selectedAccount.id,
          kind,
          plan: kind === 'trial' ? undefined : plan,
          expiresAt: kind === 'trial' ? undefined : toIso(expiresAt),
          note: note.trim(),
        }),
      });
      setNote('');
      setExpiresAt('');
      setConfirmation(
        `A conta selecionada fica ${result.grant.plan ?? grantedPlan} até ${formatWhen(result.grant.expiresAt)}.`,
      );
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível conceder o plano');
    } finally {
      setSaving(false);
    }
  };

  const promote = async (event: React.FormEvent) => {
    event.preventDefault();
    if (saving) return;
    if (!promoReady) {
      setError(
        audience === 'selected' && selectedPromoAccounts.length === 0
          ? 'Busque e selecione ao menos uma conta para a promoção.'
          : 'Preencha a observação e informe um prazo futuro para continuar.',
      );
      return;
    }
    setSaving(true);
    setError('');
    const when = toIso(promoExpires);
    if (!when) {
      setSaving(false);
      setError('Informe um prazo futuro.');
      return;
    }
    try {
      await adminFetch('/promotions', {
        method: 'POST',
        body: JSON.stringify({
          plan: promoPlan,
          expiresAt: when,
          audience,
          userIds:
            audience === 'selected'
              ? selectedPromoAccounts.map((account) => account.id)
              : undefined,
          note: promoNote.trim(),
          source: promoSource,
        }),
      });
      setPromoNote('');
      setPromoExpires('');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível criar a promoção');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fp-admin-grants">
      <p className="fp-admin-help">
        Cortesia, teste, cupom e promoção ficam nesta seção. Contatos aparecem protegidos na busca.
      </p>
      {error && (
        <p role="alert" className="fp-admin-error">
          {error}
        </p>
      )}
      {confirmation && (
        <p role="status" className="fp-admin-confirmation">
          {confirmation}
        </p>
      )}

      <section className="fp-card fp-admin-action-chooser" aria-labelledby="grant-action-heading">
        <div>
          <h3 id="grant-action-heading">Escolha a ação</h3>
          <p>Uma ação por vez. Confira os detalhes antes de confirmar.</p>
        </div>
        <div className="fp-admin-action-options">
          <button
            type="button"
            className={action === 'grant' ? 'on' : ''}
            aria-pressed={action === 'grant'}
            onClick={() => {
              setAction('grant');
              setError('');
            }}
          >
            Conceder plano<span>Uma conta específica, sem criar assinatura Stripe</span>
          </button>
          <button
            type="button"
            className={action === 'promotion' ? 'on' : ''}
            aria-pressed={action === 'promotion'}
            onClick={() => {
              setAction('promotion');
              setError('');
            }}
          >
            Criar promoção<span>Uma lista ou toda a base</span>
          </button>
        </div>
      </section>

      {action ? (
        <section className="fp-admin-account-picker">
          <div>
            <h3>Buscar conta</h3>
            <p>Encontre a pessoa pelo nome. O contato fica oculto nesta lista.</p>
          </div>
          <form className="fp-admin-search" onSubmit={(event) => void searchAccounts(event)}>
            <label className="fp-admin-label" htmlFor="grant-account-search">
              Nome da conta
            </label>
            <input
              id="grant-account-search"
              className="fp-input"
              value={accountQuery}
              onChange={(event) => setAccountQuery(event.target.value)}
              placeholder="Digite um nome"
              autoComplete="off"
            />
            <button type="submit" className="fp-btn fp-btn-ghost" disabled={searchingAccounts}>
              {searchingAccounts ? 'Buscando…' : 'Buscar conta'}
            </button>
          </form>
          {accountResults.length > 0 && (
            <ul className="fp-admin-account-results" aria-label="Resultados da busca">
              {accountResults.map((account) => (
                <li key={account.id}>
                  <span className="fp-admin-avatar" aria-hidden="true">
                    {(account.full_name || 'U')
                      .split(/\s+/)
                      .slice(0, 2)
                      .map((part) => part[0])
                      .join('')
                      .toLocaleUpperCase('pt-BR')}
                  </span>
                  <span>
                    <strong>{account.full_name || 'Conta sem nome'}</strong>
                    <small>
                      {[account.email, account.phone].filter(Boolean).join(' · ') ||
                        'Contato protegido'}
                    </small>
                  </span>
                  <button
                    type="button"
                    className="fp-admin-text-action"
                    aria-pressed={
                      action === 'grant'
                        ? selectedAccount?.id === account.id
                        : selectedPromoAccounts.some((item) => item.id === account.id)
                    }
                    onClick={() => {
                      if (action === 'grant') {
                        setSelectedAccount(account);
                      } else {
                        setSelectedPromoAccounts((current) =>
                          current.some((item) => item.id === account.id)
                            ? current.filter((item) => item.id !== account.id)
                            : [...current, account],
                        );
                      }
                    }}
                  >
                    {action === 'grant'
                      ? selectedAccount?.id === account.id
                        ? 'Selecionada'
                        : 'Selecionar conta'
                      : selectedPromoAccounts.some((item) => item.id === account.id)
                        ? 'Remover da lista'
                        : 'Adicionar à lista'}
                  </button>
                </li>
              ))}
            </ul>
          )}
          {accountResults.length === 0 && accountQuery.length >= 2 && !searchingAccounts && (
            <p className="fp-admin-empty">Nenhuma conta encontrada.</p>
          )}
        </section>
      ) : null}

      {action === 'grant' ? (
        <form
          className="fp-card fp-admin-grant-form p-5 space-y-4"
          onSubmit={(event) => void grant(event)}
        >
          <h3 className="text-lg font-semibold text-slate-900">Conceder plano</h3>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1">
              <label className="fp-admin-label" htmlFor="grant-kind">
                Tipo
              </label>
              <select
                id="grant-kind"
                value={kind}
                onChange={(event) => setKind(event.target.value as GrantKind)}
                className="fp-input"
              >
                <option value="cortesia">Cortesia</option>
                <option value="trial">Teste grátis</option>
                <option value="cupom">Cupom</option>
              </select>
            </div>
            <div className="space-y-1">
              <label className="fp-admin-label" htmlFor="grant-plan">
                Plano
              </label>
              <select
                id="grant-plan"
                value={plan}
                onChange={(event) => setPlan(event.target.value as GrantPlan)}
                className="fp-input"
                disabled={kind === 'trial'}
              >
                <option value="PRO">Pro</option>
                <option value="ENTERPRISE">Enterprise</option>
              </select>
            </div>
            <div className="space-y-1 sm:col-span-2">
              <label className="fp-admin-label" htmlFor="grant-until">
                Prazo
              </label>
              <input
                id="grant-until"
                type="datetime-local"
                value={expiresAt}
                onChange={(event) => setExpiresAt(event.target.value)}
                className="fp-input"
                disabled={kind === 'trial'}
                required={kind === 'cupom'}
              />
              <p className="text-xs text-slate-500">
                {kind === 'trial'
                  ? 'O teste dura 14 dias e só pode ser usado uma vez. O prazo é calculado no servidor.'
                  : kind === 'cortesia'
                    ? 'Em branco, a cortesia vale até alguém limpar.'
                    : 'O cupom precisa de um prazo futuro.'}
              </p>
            </div>
            <div className="space-y-1 sm:col-span-2">
              <label className="fp-admin-label" htmlFor="grant-note">
                Observação
              </label>
              <textarea
                id="grant-note"
                value={note}
                onChange={(event) => setNote(event.target.value)}
                className="fp-input min-h-24"
                maxLength={500}
                required
                placeholder="Por que esta conta recebe o plano"
              />
              <p className="text-xs text-amber-700">
                Não cole CPF, senha, e-mail ou chave Pix nesta observação.
              </p>
            </div>
          </div>
          <div className="fp-admin-summary" aria-live="polite">
            <strong>Confira antes de conceder</strong>
            <span>Conta: {selectedAccount?.full_name || 'Selecione uma conta'}</span>
            <span>Plano: {kind === 'trial' ? 'Pro — teste de 14 dias' : PLAN_LABEL[plan]}</span>
            <span>
              Validade:{' '}
              {kind === 'trial'
                ? '14 dias após confirmar'
                : expiresAt
                  ? formatWhen(toIso(expiresAt) || expiresAt)
                  : kind === 'cortesia'
                    ? 'Sem prazo'
                    : 'Informe um prazo futuro'}
            </span>
            <span>Tipo: {kind === 'trial' ? 'Teste grátis' : SOURCE_LABEL[kind]}</span>
          </div>
          <button
            type="submit"
            disabled={saving || !grantReady}
            className="fp-btn fp-btn-primary disabled:opacity-40"
          >
            Conceder
          </button>
        </form>
      ) : null}

      {action === 'promotion' ? (
        <form
          className="fp-card fp-admin-grant-form p-5 space-y-4"
          onSubmit={(event) => void promote(event)}
        >
          <h3 className="text-lg font-semibold text-slate-900">Promoção</h3>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1">
              <label className="fp-admin-label" htmlFor="promo-plan">
                Plano
              </label>
              <select
                id="promo-plan"
                value={promoPlan}
                onChange={(event) => setPromoPlan(event.target.value as GrantPlan)}
                className="fp-input"
              >
                <option value="PRO">Pro</option>
                <option value="ENTERPRISE">Enterprise</option>
              </select>
            </div>
            <div className="space-y-1">
              <label className="fp-admin-label" htmlFor="promo-audience">
                Audiência
              </label>
              <select
                id="promo-audience"
                value={audience}
                onChange={(event) => setAudience(event.target.value as Audience)}
                className="fp-input"
              >
                <option value="all">Base inteira</option>
                <option value="selected">Lista</option>
              </select>
            </div>
            {audience === 'selected' && (
              <div className="space-y-1 sm:col-span-2">
                <p className="fp-admin-help">
                  A promoção será aplicada às contas adicionadas na busca acima.
                </p>
                {selectedPromoAccounts.length > 0 && (
                  <ul
                    className="fp-admin-selected-list"
                    aria-label="Contas selecionadas para a promoção"
                  >
                    {selectedPromoAccounts.map((account) => (
                      <li key={account.id}>
                        <span>{account.full_name || 'Conta sem nome'}</span>
                        <button
                          type="button"
                          className="fp-admin-text-action"
                          aria-label={`Remover ${account.full_name || 'conta'} da lista`}
                          onClick={() =>
                            setSelectedPromoAccounts((current) =>
                              current.filter((item) => item.id !== account.id),
                            )
                          }
                        >
                          Remover
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
            <div className="space-y-1">
              <label className="fp-admin-label" htmlFor="promo-until">
                Prazo
              </label>
              <input
                id="promo-until"
                type="datetime-local"
                value={promoExpires}
                onChange={(event) => setPromoExpires(event.target.value)}
                className="fp-input"
                required
              />
            </div>
            <div className="space-y-1">
              <label className="fp-admin-label" htmlFor="promo-source">
                Origem
              </label>
              <select
                id="promo-source"
                value={promoSource}
                onChange={(event) => setPromoSource(event.target.value as 'promocao' | 'cupom')}
                className="fp-input"
              >
                <option value="promocao">Promoção</option>
                <option value="cupom">Cupom</option>
              </select>
            </div>
            <div className="space-y-1 sm:col-span-2">
              <label className="fp-admin-label" htmlFor="promo-note">
                Observação
              </label>
              <textarea
                id="promo-note"
                value={promoNote}
                onChange={(event) => setPromoNote(event.target.value)}
                className="fp-input min-h-24"
                maxLength={500}
                required
                placeholder="Por que esta promoção existe"
              />
              <p className="text-xs text-amber-700">
                Não cole CPF, senha, e-mail ou chave Pix nesta observação.
              </p>
            </div>
          </div>
          <div className="fp-admin-summary" aria-live="polite">
            <strong>Resumo da promoção</strong>
            <span>
              Contas:{' '}
              {audience === 'all'
                ? 'Base inteira'
                : selectedPromoAccounts.length
                  ? selectedPromoAccounts
                      .map((account) => account.full_name || 'Conta sem nome')
                      .join(', ')
                  : 'Selecione ao menos uma conta'}
            </span>
            <span>Plano: {PLAN_LABEL[promoPlan]}</span>
            <span>
              Validade:{' '}
              {promoExpires && promoExpiryValid
                ? formatWhen(toIso(promoExpires) || promoExpires)
                : 'Informe um prazo futuro'}
            </span>
            <span>Tipo: {SOURCE_LABEL[promoSource]}</span>
          </div>
          <button
            type="submit"
            disabled={saving || !promoReady}
            className="fp-btn fp-btn-primary disabled:opacity-40"
          >
            Criar promoção
          </button>
        </form>
      ) : null}

      <section className="fp-admin-history">
        {loading ? (
          <p className="text-slate-400 font-semibold py-16 text-center">Carregando...</p>
        ) : (
          <div className="space-y-6">
            <div>
              <h3 className="px-4 pt-4 text-sm font-semibold text-slate-900">
                Concessões vigentes
              </h3>
              <table className="fp-table">
                <thead className="hidden sm:table-header-group">
                  <tr>
                    <th>Nome</th>
                    <th>Plano</th>
                    <th>Origem</th>
                    <th>Validade</th>
                  </tr>
                </thead>
                <tbody>
                  {grants.map((item) => (
                    <tr key={item.id} className="block border-b border-slate-100 sm:table-row">
                      <td className="block font-bold text-slate-800 sm:table-cell">{item.name}</td>
                      <td className="block sm:table-cell">{PLAN_LABEL[item.plan] || item.plan}</td>
                      <td className="block sm:table-cell">
                        {SOURCE_LABEL[item.source] || item.source}
                      </td>
                      <td className="block sm:table-cell">{formatWhen(item.expiresAt)}</td>
                    </tr>
                  ))}
                  {grants.length === 0 && (
                    <tr>
                      <td colSpan={4} className="text-center text-slate-400 py-10">
                        Nenhuma concessão vigente.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            <div>
              <h3 className="px-4 text-sm font-semibold text-slate-900">Promoções vigentes</h3>
              <table className="fp-table">
                <thead className="hidden sm:table-header-group">
                  <tr>
                    <th>Plano</th>
                    <th>Origem</th>
                    <th>Audiência</th>
                    <th>Contas</th>
                    <th>Validade</th>
                  </tr>
                </thead>
                <tbody>
                  {promotions.map((item) => (
                    <tr key={item.id} className="block border-b border-slate-100 sm:table-row">
                      <td className="block font-bold text-slate-800 sm:table-cell">
                        {PLAN_LABEL[item.plan] || item.plan}
                      </td>
                      <td className="block sm:table-cell">
                        {SOURCE_LABEL[item.source] || item.source}
                      </td>
                      <td className="block sm:table-cell">
                        {item.audience === 'all' ? 'Base inteira' : 'Lista'}
                      </td>
                      <td className="block sm:table-cell">{item.userCount}</td>
                      <td className="block sm:table-cell">{formatWhen(item.expiresAt)}</td>
                    </tr>
                  ))}
                  {promotions.length === 0 && (
                    <tr>
                      <td colSpan={5} className="text-center text-slate-400 py-10">
                        Nenhuma promoção vigente.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>
    </div>
  );
};
