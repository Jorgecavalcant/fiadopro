import { useEffect, useId, useRef, type InputHTMLAttributes, type ReactNode } from 'react';
import { CircleAlert, CircleCheckBig, LoaderCircle, Search, UserRound } from 'lucide-react';
import { Button } from './ui/Button';
import { RegistrationCard } from './ui/RegistrationLayout';
import type { RegistrationData } from '../types';
import { useCnpjLookup } from '../hooks/useCnpjLookup';
import { isValidCnpj, isValidCpf, maskCpf } from '../utils/documents';

export const emptyRegistration = (): RegistrationData => ({ personType: 'PF', cpf: '' });
const emptyCompany = (): RegistrationData => ({ personType: 'PJ', cnpj: '', razaoSocial: '', nomeFantasia: '', cnae: '', atividade: '', endereco: { cep: '', rua: '', numero: '', complemento: '', bairro: '', cidade: '', uf: '' }, socio: { nome: '', cpf: '' } });
export type RegistrationErrors = Record<string, string>;
export function registrationErrors(data: RegistrationData): RegistrationErrors {
  const errors: RegistrationErrors = {};
  if (data.personType === 'PF') {
    if (data.cpf.trim() && !isValidCpf(data.cpf)) errors.cpf = 'Confira o CPF.';
    return errors;
  }
  if (!isValidCnpj(data.cnpj)) errors.cnpj = 'Confira o CNPJ.';
  if (!data.razaoSocial.trim()) errors.razaoSocial = 'Informe a razão social.';
  for (const key of ['cep','rua','numero','complemento','bairro','cidade','uf'] as const) {
    const v = data.endereco[key];
    if (!v.trim() || (key === 'cep' && !/^\d{5}-?\d{3}$/.test(v)) || (key === 'uf' && !/^[a-z]{2}$/i.test(v))) errors[`endereco.${key}`] = 'Confira este campo.';
  }
  if (!data.socio.nome.trim()) errors['socio.nome'] = 'Informe o nome do sócio.';
  if (!isValidCpf(data.socio.cpf)) errors['socio.cpf'] = 'Confira o CPF do sócio.';
  if (data.socio.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.socio.email)) errors['socio.email'] = 'Confira o e-mail.';
  return errors;
}
export function registrationError(data: RegistrationData): string | null { return Object.values(registrationErrors(data))[0] ?? null; }
export function focusRegistrationError(form: HTMLFormElement | null, errors: RegistrationErrors) {
  const fields = form?.querySelectorAll<HTMLElement>('[data-registration-field]');
  const first = Array.from(fields ?? []).find(field => Object.prototype.hasOwnProperty.call(errors, field.dataset.registrationField ?? ''));
  first?.focus();
}
export function RegistrationFields({
  value, onChange, errors = {}, account = false, cpfRequired = false, personalName, personalDetails,
}: {
  value: RegistrationData;
  onChange: (value: RegistrationData) => void;
  errors?: RegistrationErrors;
  account?: boolean;
  cpfRequired?: boolean;
  personalName: ReactNode;
  personalDetails?: ReactNode;
}) {
  const picker = useId();
  const initialCnpj = useRef(value.personType === 'PJ' ? value.cnpj : '');
  const userEditedCnpj = useRef(false);
  // Edição: o pai pode hidratar o CNPJ depois do mount; só consulta se o usuário mudou o campo.
  useEffect(() => {
    if (!userEditedCnpj.current && value.personType === 'PJ') {
      initialCnpj.current = value.cnpj;
    }
  }, [value.personType, value.personType === 'PJ' ? value.cnpj : '']);
  const lookup = useCnpjLookup(
    value.personType === 'PJ' && userEditedCnpj.current && value.cnpj !== initialCnpj.current
      ? value.cnpj
      : '',
  );
  useEffect(() => {
    if (lookup.company && value.personType === 'PJ' && userEditedCnpj.current && value.cnpj !== initialCnpj.current) {
      const company = lookup.company;
      onChange({ ...value, razaoSocial: company.razaoSocial, nomeFantasia: company.nomeFantasia, cnae: company.cnae, atividade: company.atividade, endereco: company.endereco, socio: { ...value.socio, nome: company.socios[0]?.nome || value.socio.nome }, outrosSocios: company.socios.slice(1).map(s => s.nome) });
    }
  // Apply each lookup result once, preserving manual edits and contacts.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lookup.company]);
  const company = value.personType === 'PJ' ? value : null;
  const isTyping = company && company.cnpj.replace(/[^A-Z0-9]/gi, '').length < 14;
  const status = {
    idle: isTyping ? { icon: Search, text: 'Continue digitando. O CNPJ tem 14 posições.', tone: 'neutral' } : null,
    loading: { icon: LoaderCircle, text: 'Buscando dados da empresa…', tone: 'busy' },
    filled: { icon: CircleCheckBig, text: 'Dados encontrados. Confira antes de salvar.', tone: 'ok' },
    not_found: { icon: CircleAlert, text: 'CNPJ não encontrado. Preencha os dados manualmente.', tone: 'error' },
    error: { icon: CircleAlert, text: 'A consulta falhou. Tente de novo ou preencha os dados manualmente.', tone: 'error' },
    manual: { icon: Search, text: 'Preencha os dados da empresa manualmente.', tone: 'neutral' },
  }[lookup.state];

  const addressField = (key: keyof NonNullable<typeof company>['endereco'], label: string, placeholder: string, help?: string) =>
    company && <RegistrationInput field={`endereco.${key}`} error={errors[`endereco.${key}`]} label={label} required
      placeholder={placeholder} help={help} inputMode={key === 'cep' ? 'numeric' : undefined}
      value={company.endereco[key]} onChange={event => onChange({ ...company, endereco: { ...company.endereco, [key]: event.target.value } })} />;

  return (
    <>
      <fieldset className="fp-registration-picker">
        <legend className="sr-only">Tipo de cadastro</legend>
        <label><input type="radio" name={picker} checked={!company} onChange={() => { userEditedCnpj.current = false; initialCnpj.current = ''; onChange(emptyRegistration()); }} /><span>Pessoa física (CPF)</span></label>
        <label><input type="radio" name={picker} checked={!!company} onChange={() => { userEditedCnpj.current = false; initialCnpj.current = ''; onChange(emptyCompany()); }} /><span>Pessoa jurídica (CNPJ)</span></label>
      </fieldset>
      {value.personType === 'PF' ? (
        <RegistrationCard title="Dados pessoais" icon={account ? <UserRound size={19} strokeWidth={1.5} aria-hidden="true" /> : undefined}>
          {personalName}
          <CpfInput hidden={account} field="cpf" error={errors.cpf} label={cpfRequired ? "CPF" : "CPF (opcional)"} required={cpfRequired} value={value.cpf} onChange={cpf => onChange({ ...value, cpf })} />
          {personalDetails}
        </RegistrationCard>
      ) : (
        <>
          <RegistrationCard title="Dados da empresa">
            <RegistrationInput field="cnpj" error={errors.cnpj} label="CNPJ" required
              autoCapitalize="characters" spellCheck={false} autoComplete="off" placeholder="00.000.000/0000-00"
              value={formatCnpj(value.cnpj)}
              onChange={e => {
                userEditedCnpj.current = true;
                onChange({ ...emptyCompany() as typeof value, cnpj: formatCnpj(e.target.value), socio: { ...value.socio } });
              }} />
            <div role="status">
              {status && <p className="fp-registration-notice" data-tone={status.tone}>
                <status.icon size={16} strokeWidth={1.5} className={lookup.state === 'loading' ? 'animate-spin' : undefined} aria-hidden="true" />
                {status.text}
              </p>}
            </div>
            {(lookup.state === 'error' || lookup.state === 'loading') && (
              <div className="fp-registration-lookup-actions">
                {lookup.state === 'error'
                  ? <Button variant="secondary" onClick={lookup.retry}>Tentar novamente</Button>
                  : <Button variant="secondary" onClick={lookup.useManual}>Preencher manualmente</Button>}
              </div>
            )}
            <RegistrationInput field="razaoSocial" error={errors.razaoSocial} label="Razão social" required
              autoComplete={account ? "organization" : "off"} placeholder="Nome registrado da empresa" value={value.razaoSocial}
              onChange={e => onChange({ ...value, razaoSocial: e.target.value })} />
            <RegistrationInput label="Nome fantasia (opcional)" placeholder="Como a empresa é conhecida"
              value={value.nomeFantasia} onChange={e => onChange({ ...value, nomeFantasia: e.target.value })} />
            <div className="fp-registration-activity">
              <RegistrationInput label="CNAE" placeholder="Código" value={value.cnae}
                onChange={e => onChange({ ...value, cnae: e.target.value })} />
              <RegistrationInput label="Atividade principal" placeholder="Descrição da atividade" value={value.atividade}
                onChange={e => onChange({ ...value, atividade: e.target.value })} />
            </div>
          </RegistrationCard>
          <RegistrationCard title="Dados do sócio">
            <RegistrationInput field="socio.nome" label="Nome do sócio" required error={errors['socio.nome']}
              placeholder="Nome completo" value={value.socio.nome} onChange={e => onChange({ ...value, socio: { ...value.socio, nome: e.target.value } })} />
            <CpfInput hidden={account} field="socio.cpf" error={errors['socio.cpf']} label="CPF do sócio" required
              value={value.socio.cpf} onChange={cpf => onChange({ ...value, socio: { ...value.socio, cpf } })} />
            {account && <RegistrationInput field="socio.email" label="E-mail do sócio (opcional)" error={errors['socio.email']}
              type="email" placeholder="nome@exemplo.com" value={value.socio.email ?? ''}
              onChange={e => onChange({ ...value, socio: { ...value.socio, email: e.target.value } })} />}
            <label className="fp-registration-field">Outros sócios (opcional)
              <textarea placeholder="Informe um nome por linha" value={(value.outrosSocios ?? []).join('\n')}
                onChange={e => onChange({ ...value, outrosSocios: e.target.value.split('\n').slice(0, 29) })} />
            </label>
          </RegistrationCard>
          <RegistrationCard title="Endereço da empresa">
            {addressField('cep', 'CEP', '00000-000')}
            {addressField('rua', 'Rua', 'Nome da rua')}
            <div className="fp-registration-row">
              {addressField('numero', 'Número', 'Ex.: 42 ou S/N')}
              {addressField('complemento', 'Complemento', 'Apto, sala', 'Se não houver, digite “Sem complemento”.')}
            </div>
            {addressField('bairro', 'Bairro', 'Nome do bairro')}
            <div className="fp-registration-row">
              {addressField('cidade', 'Cidade', 'Nome da cidade')}
              {addressField('uf', 'UF', 'Ex.: SP')}
            </div>
          </RegistrationCard>
        </>
      )}
    </>
  );
}

function formatCnpj(value: string) {
  const document = value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 14);
  return document.replace(/^(.{2})(?=.)/, '$1.').replace(/^(.{6})(?=.)/, '$1.')
    .replace(/^(.{10})(?=.)/, '$1/').replace(/^(.{15})(?=.)/, '$1-');
}

function RegistrationInput({
  label, field, error, help, required, ...input
}: InputHTMLAttributes<HTMLInputElement> & { label: string; field?: string; error?: string; help?: string }) {
  const id = useId();
  // Asterisco/aria só na UI — sem HTML required, para o browser não bloquear CPF opcional.
  return (
    <label className="fp-registration-field">
      <span>{label}{required && <span className="fp-registration-required" aria-hidden="true"> *</span>}</span>
      <input {...input} required={undefined} data-registration-field={field} aria-required={required || undefined}
        aria-invalid={!!error || undefined} aria-describedby={error ? `${id}-error` : help ? `${id}-help` : undefined} />
      {help && <small id={`${id}-help`}>{help}</small>}
      {error && <small className="fp-registration-error" id={`${id}-error`} role="alert">{error}</small>}
    </label>
  );
}

function CpfInput({ label, value, onChange, field, error, required, hidden }: {
  label: string; value: string; onChange: (value: string) => void; field: string; error?: string; required?: boolean; hidden?: boolean;
}) {
  return <RegistrationInput field={field} error={error} label={label} required={required} type={hidden ? "password" : "text"}
    autoComplete="off" inputMode="numeric" value={maskCpf(value)} placeholder="000.000.000-00"
    onChange={e => onChange(maskCpf(e.target.value))} />;
}
