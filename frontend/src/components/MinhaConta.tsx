import { RegistrationFields, emptyRegistration, registrationErrors, focusRegistrationError } from './RegistrationFields';
import { useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import { ArrowRight, ClipboardList, Download, ShieldAlert, Wallet } from 'lucide-react';
import type { User } from '../types';
import { AppView } from '../types';
import { formatBrazilPhone, isValidBrazilPhone, isValidPixKey, profileFieldChanged, type ProfileDraft } from './profileValidation';
import { updateProfile } from '../services/syncService';
import { getPixSettings, savePixSettings } from '../services/pix';
import type { PixKeyType, PixSettings } from '../utils/pix';
import { AppDialog } from './ui/AppDialog';
import { Button } from './ui/Button';
import { RegistrationBack, RegistrationCard, RegistrationDock, RegistrationHeading } from './ui/RegistrationLayout';
import DeleteAccountPanels from './DeleteAccountPanels';
import './minha-conta.css';

export function MinhaConta({
  user, setUser, onExport, onImport, onAuditLog, onDeleteAccount, onDeleteAccountNow, onPlan, planName, onRegisterLeaveGuard, onForceNavigate,
}: {
  user: User;
  setUser: (user: User) => void;
  onExport: () => void;
  onImport: (event: ChangeEvent<HTMLInputElement>) => void;
  onAuditLog: () => void;
  onDeleteAccount: (confirmation: string) => Promise<string | null>;
  onDeleteAccountNow: (payload: { confirmationWord: string; password?: string }) => Promise<string | null>;
  onPlan: () => void;
  planName: string;
  onRegisterLeaveGuard: (guard: (next: AppView) => boolean) => void;
  onForceNavigate: (next: AppView) => void;
}) {
  const original = useMemo<ProfileDraft>(() => ({
    name: user.name || '', phone: user.phone || '', address: user.address || '', pixKey: user.pixKey || '',
    defaultInterestRate: Number(user.defaultInterestRate || 0),
  }), [user]);
  const [draft, setDraft] = useState<ProfileDraft>(original);
  const [registrationData, setRegistrationData] = useState(user.registrationData ?? emptyRegistration());
  const [registrationFieldErrors, setRegistrationFieldErrors] = useState<import('./RegistrationFields').RegistrationErrors>({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [savedAt, setSavedAt] = useState<Date | null>(null);
  const [pixSettings, setPixSettings] = useState<PixSettings>({ type: 'EMAIL', key: '', receiverName: user.name || '', receiverCity: '' });
  const [pixLoading, setPixLoading] = useState(true);
  const [pixSaving, setPixSaving] = useState(false);
  const [pixError, setPixError] = useState('');
  const [pixSaved, setPixSaved] = useState(false);
  const [leaveTo, setLeaveTo] = useState<(() => void) | null>(null);
  const dirty = profileFieldChanged(original, draft) || JSON.stringify(registrationData) !== JSON.stringify(user.registrationData ?? emptyRegistration());
  const phoneInvalid = !isValidBrazilPhone(draft.phone);
  const pixInvalid = !isValidPixKey(draft.pixKey);
  const interest = Number(draft.defaultInterestRate);
  const editDraft = (next: ProfileDraft) => {
    setDraft(next);
    setSavedAt(null);
    setError('');
  };

  useEffect(() => {
    let active = true;
    getPixSettings().then((settings) => {
      if (!active || !settings) return;
      setPixSettings(settings);
      setDraft((current) => ({ ...current, pixKey: settings.key }));
    }).catch((cause) => {
      if (active) setPixError(cause instanceof Error ? cause.message : 'Não foi possível carregar sua chave Pix.');
    }).finally(() => { if (active) setPixLoading(false); });
    return () => { active = false; };
  }, []);

  const savePix = async () => {
    setPixError(''); setPixSaved(false);
    if (!pixSettings.key.trim()) return setPixError('Informe uma chave Pix.');
    if (pixSettings.receiverName.trim().length < 2 || !pixSettings.receiverCity.trim()) return setPixError('Informe o nome e a cidade do recebedor.');
    setPixSaving(true);
    try {
      const result = await savePixSettings(pixSettings);
      if (!result) throw new Error('Não foi possível salvar a chave Pix. Tente novamente.');
      setPixSettings(result);
      setDraft((current) => ({ ...current, pixKey: result.key }));
      setUser({ ...user, pixKey: result.key });
      setPixSaved(true);
    } catch (cause) {
      setPixError(cause instanceof Error ? cause.message : 'Não foi possível validar ou salvar a chave Pix.');
    } finally { setPixSaving(false); }
  };

  useEffect(() => {
    if (dirty) {
      setSavedAt(null);
      setError('');
    }
  }, [dirty]);

  useEffect(() => {
    const guard = (event: BeforeUnloadEvent) => {
      if (!dirty) return;
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', guard);
    return () => window.removeEventListener('beforeunload', guard);
  }, [dirty]);

  useEffect(() => {
    onRegisterLeaveGuard((next) => {
      if (dirty) {
        setLeaveTo(() => () => onForceNavigate(next));
        return false;
      }
      return true;
    });
    return () => onRegisterLeaveGuard(() => true);
  }, [dirty, onForceNavigate, onRegisterLeaveGuard]);

  const requestLeave = (callback: () => void) => {
    if (dirty) setLeaveTo(() => callback);
    else callback();
  };

  const save = async (event?: FormEvent<HTMLFormElement>) => {
    event?.preventDefault();
    setError('');
    const fieldErrors = registrationErrors(registrationData);
    setRegistrationFieldErrors(fieldErrors);
    if (Object.keys(fieldErrors).length) { focusRegistrationError(event?.currentTarget ?? null, fieldErrors); return; }
    if (draft.name.trim().length < 2) return setError('Informe um nome com pelo menos 2 caracteres.');
    if (phoneInvalid) return setError('Confira o DDD e o formato do telefone com 11 dígitos.');
    if (pixInvalid) return setError('Confira sua chave Pix. Ela deve ter ao menos 3 caracteres e não pode conter espaços.');
    if (!Number.isFinite(interest) || interest < 0 || interest > 20) return setError('A taxa deve estar entre 0% e 20% ao mês.');
    setSaving(true);
    try {
      const synced = await updateProfile({
        registration_data: registrationData,
        full_name: draft.name.trim(), phone: draft.phone?.replace(/\D/g, '') || null,
        address: draft.address?.trim() || null,
        default_interest_rate: interest,
      });
      if (!synced) throw new Error('Não foi possível salvar no servidor. Verifique sua conexão e tente novamente.');
      const updated: User = { ...user, ...draft, registrationData, name: draft.name.trim(), phone: draft.phone?.replace(/\D/g, ''), address: draft.address?.trim(), pixKey: draft.pixKey?.trim(), defaultInterestRate: interest };
      setUser(updated);
      setDraft({ ...draft, phone: formatBrazilPhone(draft.phone || '') });
      setSavedAt(new Date());
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Não foi possível salvar as alterações. Tente novamente.');
    } finally {
      setSaving(false);
    }
  };

  const nameField = (
    <label className="fp-registration-field">Nome completo
      <input autoComplete="name" value={draft.name} onChange={e => editDraft({ ...draft, name: e.target.value })} />
    </label>
  );
  const emailField = (
    <label className="fp-registration-field">E-mail
      <input value={user.email} readOnly aria-describedby="email-help" />
      <small id="email-help">Para alterar o e-mail, fale com o suporte pelo menu Ajuda.</small>
    </label>
  );
  const phoneField = () => (
    <label className="fp-registration-field">Telefone
      <input inputMode="tel" autoComplete="tel-national" value={formatBrazilPhone(draft.phone || '')}
        onChange={e => editDraft({ ...draft, phone: formatBrazilPhone(e.target.value) })}
        placeholder="(00) 00000-0000" aria-invalid={phoneInvalid || undefined} aria-describedby="phone-help" />
      <small id="phone-help" className={phoneInvalid ? 'fp-registration-error' : undefined}>
        Informe o DDD e os 9 dígitos do celular.
      </small>
    </label>
  );
  const pixField = () => <div className="fp-pix-settings">
    <p>Cadastre uma vez para gerar cobranças com valor preenchido. Use uma chave da sua própria conta bancária.</p>
    <label className="fp-registration-field">Tipo de chave
      <select value={pixSettings.type} onChange={(event) => setPixSettings({ ...pixSettings, type: event.target.value as PixKeyType })}>
        <option value="EMAIL">E-mail</option><option value="CPF">CPF</option><option value="CNPJ">CNPJ</option><option value="PHONE">Telefone</option><option value="RANDOM">Chave aleatória</option>
      </select>
    </label>
    <label className="fp-registration-field">Chave Pix
      <input value={pixSettings.key} onChange={(event) => setPixSettings({ ...pixSettings, key: event.target.value })} placeholder="Digite sua chave Pix" maxLength={140} />
    </label>
    <label className="fp-registration-field">Nome do recebedor
      <input value={pixSettings.receiverName} onChange={(event) => setPixSettings({ ...pixSettings, receiverName: event.target.value })} maxLength={25} autoComplete="name" />
    </label>
    <label className="fp-registration-field">Cidade do recebedor
      <input value={pixSettings.receiverCity} onChange={(event) => setPixSettings({ ...pixSettings, receiverCity: event.target.value })} maxLength={15} autoComplete="address-level2" />
    </label>
    {pixLoading && <small role="status">Carregando configuração Pix…</small>}
    {pixError && <p className="fp-registration-notice" data-tone="error" role="alert">{pixError}</p>}
    {pixSaved && <p className="fp-registration-notice" data-tone="ok" role="status">Chave Pix salva. A validação do tipo foi concluída.</p>}
    <Button type="button" variant="secondary" disabled={pixLoading || pixSaving} onClick={() => void savePix()}>{pixSaving ? 'Salvando…' : 'Salvar chave Pix'}</Button>
  </div>;

  return (
    <div className="fp-registration fp-account" aria-labelledby="account-title">
      <RegistrationBack label="Mais" onBack={() => requestLeave(() => onForceNavigate(AppView.MENU))} />
      <form noValidate onSubmit={save} className="fp-registration-form">
        <div className="fp-registration-scroll">
          <RegistrationHeading id="account-title" title="Minha conta" subtitle="Dados, recebimentos e preferências." />
          <div className="fp-registration-width fp-registration-stack">
            <RegistrationFields
              value={registrationData} onChange={setRegistrationData} errors={registrationFieldErrors} account
              personalName={nameField}
              personalDetails={<>{emailField}{phoneField()}
                <label className="fp-registration-field">Endereço
                  <input autoComplete="street-address" value={draft.address || ''}
                    onChange={e => editDraft({ ...draft, address: e.target.value })} placeholder="Rua, número, bairro e cidade" />
                </label>
              </>}
            />
            {error && <p className="fp-registration-notice" data-tone="error" role="alert">{error}</p>}
            {savedAt && <p className="fp-registration-notice" data-tone="ok" role="status">
              Salvo · {savedAt.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}
            </p>}
            {registrationData.personType === 'PJ' ? (
              <>
                <RegistrationCard title="Dados da conta">{nameField}{emailField}{phoneField()}</RegistrationCard>
                <RegistrationCard title="Recebimentos" icon={<Wallet size={19} strokeWidth={1.5} aria-hidden="true" />}>
                  {pixField()}
                </RegistrationCard>
              </>
            ) : (
              <RegistrationCard title="Recebimentos" icon={<Wallet size={19} strokeWidth={1.5} aria-hidden="true" />}>
                {pixField()}
              </RegistrationCard>
            )}
            <RegistrationCard title="Preferências">
              <label className="fp-registration-field">Juros padrão (% ao mês)
                <div className="fp-account__suffix">
                  <input type="number" min="0" max="20" step="0.1" value={draft.defaultInterestRate ?? 0}
                    onChange={e => editDraft({ ...draft, defaultInterestRate: e.target.value === '' ? 0 : Number(e.target.value) })}
                    aria-describedby="interest-help" />
                  <span aria-hidden="true">%</span>
                </div>
                <small id="interest-help">Informe um valor entre 0 e 20. A taxa pode ser ajustada em cada lançamento.</small>
              </label>
            </RegistrationCard>
            <RegistrationCard title={planName}>
              <p>Veja os recursos disponíveis e compare os planos.</p>
              <Button variant="secondary" onClick={() => requestLeave(onPlan)}>Ver meu plano <ArrowRight size={16} aria-hidden="true" /></Button>
            </RegistrationCard>
            <RegistrationCard title="Seus dados" icon={<Download size={19} strokeWidth={1.5} aria-hidden="true" />}>
              <div className="fp-account__actions">
                <Button variant="secondary" onClick={onExport}>Exportar dados</Button>
                <label className="fp-btn fp-btn-secondary fp-account__file">Importar dados
                  <input type="file" accept=".json,application/json" onChange={onImport} />
                </label>
                <Button variant="secondary" onClick={() => requestLeave(onAuditLog)}>
                  <ClipboardList size={16} aria-hidden="true" /> Histórico de alterações
                </Button>
              </div>
            </RegistrationCard>
            <RegistrationCard title="Área de risco" icon={<ShieldAlert size={19} strokeWidth={1.5} aria-hidden="true" />}>
              <DeleteAccountPanels googleOnly={user.hasPassword === false} onDelete={onDeleteAccount} onDeleteNow={onDeleteAccountNow} />
            </RegistrationCard>
          </div>
        </div>
        <RegistrationDock>
          <Button type="submit" variant="primary"
            disabled={!dirty || saving || phoneInvalid || pixInvalid || !Number.isFinite(interest) || interest < 0 || interest > 20}>
            {saving ? 'Salvando…' : 'Salvar alterações'}
          </Button>
        </RegistrationDock>
      </form>
      {leaveTo && <div className="fp-account__leave">
        <AppDialog title="Sair sem salvar?" confirmLabel="Sair sem salvar" cancelLabel="Continuar editando"
          onCancel={() => setLeaveTo(null)} onConfirm={() => { const go = leaveTo; setLeaveTo(null); go(); }}>
          Você perderá as alterações feitas nesta tela.
        </AppDialog>
      </div>}
    </div>
  );
}
