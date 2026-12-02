import { RegistrationFields, emptyRegistration, registrationErrors, focusRegistrationError } from './RegistrationFields';
import { useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import { ArrowRight, ClipboardList, Download, Percent, ShieldAlert, UserRound, Wallet } from 'lucide-react';
import type { User } from '../types';
import { AppView } from '../types';
import { formatBrazilPhone, isValidBrazilPhone, isValidPixKey, pixType, profileFieldChanged, type ProfileDraft } from './profileValidation';
import { updateProfile } from '../services/syncService';
import { AppDialog } from './ui/AppDialog';
import { Button } from './ui/Button';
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
    const legacyBlank = !user.registrationData && registrationData.personType === 'PF' && !registrationData.cpf;
    const fieldErrors = legacyBlank ? {} : registrationErrors(registrationData);
    setRegistrationFieldErrors(fieldErrors);
    if (Object.keys(fieldErrors).length) { focusRegistrationError(event?.currentTarget ?? null, fieldErrors); return; }
    if (draft.name.trim().length < 2) return setError('Informe um nome com pelo menos 2 caracteres.');
    if (phoneInvalid) return setError('Confira o DDD e o formato do telefone com 11 dígitos.');
    if (pixInvalid) return setError('Confira sua chave Pix. Ela deve ter ao menos 3 caracteres e não pode conter espaços.');
    if (!Number.isFinite(interest) || interest < 0 || interest > 20) return setError('A taxa deve estar entre 0% e 20% ao mês.');
    setSaving(true);
    try {
      const synced = await updateProfile({
        registration_data: legacyBlank ? undefined : registrationData,
        full_name: draft.name.trim(), phone: draft.phone?.replace(/\D/g, '') || null,
        address: draft.address?.trim() || null, pix_key: draft.pixKey?.trim() || null,
        default_interest_rate: interest,
      });
      if (!synced) throw new Error('Não foi possível salvar no servidor. Verifique sua conexão e tente novamente.');
      const updated: User = { ...user, ...draft, registrationData: legacyBlank ? undefined : registrationData, name: draft.name.trim(), phone: draft.phone?.replace(/\D/g, ''), address: draft.address?.trim(), pixKey: draft.pixKey?.trim(), defaultInterestRate: interest };
      setUser(updated);
      setDraft({ ...draft, phone: formatBrazilPhone(draft.phone || '') });
      setSavedAt(new Date());
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Não foi possível salvar as alterações. Tente novamente.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fp-account" aria-labelledby="account-title">
      <header className="fp-view-intro">
        <h1 id="account-title" className="fp-view-title">Minha conta</h1>
        <p className="fp-view-lead">Dados, recebimentos e preferências.</p>
      </header>
      {error && <div className="fp-account__error" role="alert" aria-live="assertive">{error}</div>}
      {savedAt && <p className="fp-account__saved" role="status" aria-live="polite">Salvo · {savedAt.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}</p>}
      <form noValidate onSubmit={save}>
        <div className="fp-account__grid">
          <section className="fp-account__section">
            <div className="fp-account__section-title"><span><UserRound size={18} /></span><div><h2>Dados pessoais</h2><p>Como podemos identificar e contatar você.</p></div></div>
            <RegistrationFields value={registrationData} onChange={setRegistrationData} errors={registrationFieldErrors} account />
            <label className="fp-account__field">Nome completo<input autoComplete="name" value={draft.name} onChange={(e) => editDraft({ ...draft, name: e.target.value })} /></label>
            <label className="fp-account__field">E-mail<input value={user.email} readOnly aria-describedby="email-help" /><small id="email-help">Para alterar seu e-mail, fale com o suporte pelo menu Ajuda.</small></label>
            <label className="fp-account__field">Telefone<input inputMode="tel" autoComplete="tel-national" value={draft.phone || ''} onChange={(e) => editDraft({ ...draft, phone: formatBrazilPhone(e.target.value) })} placeholder="(11) 91234-5678" aria-invalid={phoneInvalid} aria-describedby="phone-help" /><small id="phone-help">DDD e celular com 11 dígitos. Ex.: (11) 91234-5678.</small></label>
            <label className="fp-account__field">Endereço<input autoComplete="street-address" value={draft.address || ''} onChange={(e) => editDraft({ ...draft, address: e.target.value })} placeholder="Rua, número, bairro e cidade" /></label>
          </section>
          <div className="fp-account__stack">
            <section className="fp-account__section">
              <div className="fp-account__section-title"><span><Wallet size={18} /></span><div><h2>Recebimentos</h2><p>Compartilhe sua chave para facilitar pagamentos.</p></div></div>
              <label className="fp-account__field">Chave Pix<input value={draft.pixKey || ''} onChange={(e) => editDraft({ ...draft, pixKey: e.target.value })} placeholder="CPF, telefone, e-mail ou chave aleatória" maxLength={140} aria-invalid={pixInvalid} /></label>
              <p className="fp-account__helper">{draft.pixKey ? `Tipo identificado: ${pixType(draft.pixKey)}.` : 'A chave Pix será exibida para seus clientes quando você compartilhar uma cobrança.'}</p>
            </section>
            <section className="fp-account__section">
              <div className="fp-account__section-title"><span aria-hidden="true"><Percent size={18} /></span><div><h2>Preferências</h2><p>Use a taxa padrão nos novos lançamentos.</p></div></div>
              <label className="fp-account__field">Juros padrão (% ao mês)<div className="fp-account__suffix"><input type="number" min="0" max="20" step="0.1" value={draft.defaultInterestRate ?? 0} onChange={(e) => editDraft({ ...draft, defaultInterestRate: e.target.value === '' ? 0 : Number(e.target.value) })} aria-describedby="interest-help" /><span>%</span></div><small id="interest-help">Informe um valor entre 0 e 20. A taxa pode ser ajustada em cada lançamento.</small></label>
            </section>
            <section className="fp-account__section fp-account__plan">
              <div><p className="fp-account__eyebrow">Plano atual</p><h2>{planName}</h2><p>Veja os recursos disponíveis e compare os planos.</p></div>
              <Button type="button" variant="secondary" onClick={() => requestLeave(onPlan)}>Ver meu plano <ArrowRight size={16} /></Button>
            </section>
          </div>
          <section className="fp-account__section fp-account__data">
            <div className="fp-account__section-title"><span><Download size={18} /></span><div><h2>Seus dados</h2><p>Tenha uma cópia dos seus dados ou importe um arquivo salvo.</p></div></div>
            <div className="fp-account__actions"><Button type="button" variant="secondary" onClick={onExport}>Exportar dados</Button><label className="fp-btn fp-btn-secondary fp-account__file">Importar dados<input type="file" accept=".json,application/json" onChange={onImport} /></label><Button type="button" variant="secondary" onClick={() => requestLeave(onAuditLog)}><ClipboardList size={16} /> Histórico de alterações</Button></div>
          </section>
          <section className="fp-account__section fp-account__danger">
            <div className="fp-account__section-title"><span><ShieldAlert size={18} /></span><div><h2>Área de risco</h2><p>Encerrar a conta e excluir dados associados.</p></div></div>
            <DeleteAccountPanels googleOnly={user.hasPassword === false} onDelete={onDeleteAccount} onDeleteNow={onDeleteAccountNow} />
          </section>
        </div>
        {dirty && <div className="fp-account__savebar"><div className="fp-account__savebar-inner"><span>Você tem alterações não salvas.</span><Button type="submit" variant="primary" disabled={saving || phoneInvalid || pixInvalid || !Number.isFinite(interest) || interest < 0 || interest > 20}>{saving ? 'Salvando…' : 'Salvar alterações'}</Button></div></div>}
      </form>
      {leaveTo && <AppDialog title="Sair sem salvar?" confirmLabel="Sair sem salvar" cancelLabel="Continuar editando" onCancel={() => setLeaveTo(null)} onConfirm={() => { const go = leaveTo; setLeaveTo(null); go(); }}>As alterações que você fez serão perdidas.</AppDialog>}
    </div>
  );
}
