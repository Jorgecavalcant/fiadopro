import { useEffect, useRef } from 'react';
import type { RegistrationData } from '../types';
import { useCnpjLookup } from '../hooks/useCnpjLookup';
import { isValidCnpj, isValidCpf, maskCpf, redactCpf } from '../utils/documents';

export const emptyRegistration = (): RegistrationData => ({ personType: 'PF', cpf: '' });
const emptyCompany = (): RegistrationData => ({ personType: 'PJ', cnpj: '', razaoSocial: '', nomeFantasia: '', cnae: '', atividade: '', endereco: { cep: '', rua: '', numero: '', complemento: '', bairro: '', cidade: '', uf: '' }, socio: { nome: '', cpf: '' } });
export type RegistrationErrors = Record<string, string>;
export function registrationErrors(data: RegistrationData): RegistrationErrors {
  const errors: RegistrationErrors = {};
  if (data.personType === 'PF') { if (!isValidCpf(data.cpf)) errors.cpf = 'Confira o CPF.'; return errors; }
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
  const first = Object.keys(errors)[0];
  if (first) form?.querySelector<HTMLElement>(`[data-registration-field="${first}"]`)?.focus();
}
export function RegistrationFields({ value, onChange, errors = {}, account = false }: { value: RegistrationData; onChange: (value: RegistrationData) => void; errors?: RegistrationErrors; account?: boolean }) {
  const initialCnpj = useRef(value.personType === 'PJ' ? value.cnpj : '');
  const lookup = useCnpjLookup(value.personType === 'PJ' && value.cnpj !== initialCnpj.current ? value.cnpj : '');
  useEffect(() => {
    if (lookup.company && value.personType === 'PJ' && value.cnpj !== initialCnpj.current) {
      const company = lookup.company;
      onChange({ ...value, razaoSocial: company.razaoSocial, nomeFantasia: company.nomeFantasia, cnae: company.cnae, atividade: company.atividade, endereco: company.endereco, socio: { ...value.socio, nome: company.socios[0]?.nome || value.socio.nome }, outrosSocios: company.socios.slice(1).map(s => s.nome) });
    }
  // Apply each lookup result once, preserving manual edits and contacts.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lookup.company]);
  return <section><label>Tipo de pessoa <select value={value.personType} onChange={e => onChange(e.target.value === 'PF' ? emptyRegistration() : emptyCompany())}><option value="PF">Pessoa física</option><option value="PJ">Pessoa jurídica</option></select></label>
    {value.personType === 'PF' ? <CpfInput field="cpf" error={errors.cpf} label="CPF" value={value.cpf} onChange={cpf => onChange({ ...value, cpf })} /> : <>
      <label>CNPJ<input data-registration-field="cnpj" aria-invalid={!!errors.cnpj} value={value.cnpj} onChange={e => onChange({ ...emptyCompany() as Extract<RegistrationData, { personType: 'PJ' }>, cnpj: e.target.value.toUpperCase(), socio: { ...value.socio } })} /></label>
      <p role="status">{lookup.state === 'loading' ? 'Buscando empresa…' : lookup.state === 'not_found' ? 'Empresa não encontrada.' : lookup.state === 'error' ? 'Consulta indisponível.' : lookup.state === 'filled' ? 'Dados encontrados; confira e edite.' : lookup.state === 'manual' ? 'Preenchimento manual.' : ''}</p>
      <button type="button" onClick={lookup.useManual}>Preencher manualmente</button><button type="button" onClick={lookup.retry}>Tentar novamente</button>
      {(['razaoSocial','nomeFantasia','cnae','atividade'] as const).map(key => <label key={key}>{({ razaoSocial: 'Razão social', nomeFantasia: 'Nome fantasia', cnae: 'CNAE', atividade: 'Atividade' })[key]}<input data-registration-field={key} aria-invalid={!!errors[key]} value={value[key]} onChange={e => onChange({ ...value, [key]: e.target.value })} /></label>)}
      {(['cep','rua','numero','complemento','bairro','cidade','uf'] as const).map(key => <label key={key}>{({ cep: 'CEP', rua: 'Rua', numero: 'Número', complemento: 'Complemento', bairro: 'Bairro', cidade: 'Cidade', uf: 'UF' })[key]}<input data-registration-field={`endereco.${key}`} aria-invalid={!!errors[`endereco.${key}`]} value={value.endereco[key]} onChange={e => onChange({ ...value, endereco: { ...value.endereco, [key]: e.target.value } })} /></label>)}
      <label>Nome do sócio<input data-registration-field="socio.nome" aria-invalid={!!errors["socio.nome"]} value={value.socio.nome} onChange={e => onChange({ ...value, socio: { ...value.socio, nome: e.target.value } })} /></label>
      <CpfInput field="socio.cpf" error={errors["socio.cpf"]} label="CPF do sócio" value={value.socio.cpf} onChange={cpf => onChange({ ...value, socio: { ...value.socio, cpf } })} />
      <label>Outros sócios (um por linha)<textarea value={(value.outrosSocios ?? []).join('\n')} onChange={e => onChange({ ...value, outrosSocios: e.target.value.split('\n').slice(0, 29) })} /></label>
      {account && <label>E-mail do sócio<input type="email" data-registration-field="socio.email" aria-invalid={!!errors['socio.email']} value={value.socio.email ?? ''} onChange={e => onChange({ ...value, socio: { ...value.socio, email: e.target.value } })} /></label>}
    </>}
    {Object.entries(errors).map(([key, message]) => <p role="alert" key={key}>{message}</p>)}
  </section>;
}
function CpfInput({ label, value, onChange, field, error }: { label: string; value: string; onChange: (value: string) => void; field: string; error?: string }) {
  return <label>{label}<input data-registration-field={field} aria-invalid={!!error} type="password" autoComplete="off" inputMode="numeric" value={maskCpf(value)} placeholder={redactCpf(value)} onChange={e => onChange(maskCpf(e.target.value))} /></label>;
}
