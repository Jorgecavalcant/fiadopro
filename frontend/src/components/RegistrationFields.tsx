import { useEffect, useRef } from 'react';
import type { RegistrationData } from '../types';
import { useCnpjLookup } from '../hooks/useCnpjLookup';
import { isValidCnpj, isValidCpf, maskCpf, redactCpf } from '../utils/documents';

export const emptyRegistration = (): RegistrationData => ({ personType: 'PF', cpf: '' });
const emptyCompany = (): RegistrationData => ({ personType: 'PJ', cnpj: '', razaoSocial: '', nomeFantasia: '', cnae: '', atividade: '', endereco: { cep: '', rua: '', numero: '', complemento: '', bairro: '', cidade: '', uf: '' }, socio: { nome: '', cpf: '' } });
export function registrationError(data: RegistrationData): string | null {
  if (data.personType === 'PF') return isValidCpf(data.cpf) ? null : 'Confira o CPF.';
  if (!isValidCnpj(data.cnpj)) return 'Confira o CNPJ.';
  if (!data.razaoSocial.trim() || !data.socio.nome.trim() || !isValidCpf(data.socio.cpf)) return 'Informe a razão social, o nome e o CPF válido do sócio.';
  const a = data.endereco;
  if (!/^\d{5}-?\d{3}$/.test(a.cep) || !a.rua.trim() || !a.numero.trim() || !a.complemento.trim() || !a.bairro.trim() || !a.cidade.trim() || !/^[a-z]{2}$/i.test(a.uf)) return 'Preencha o endereço completo, incluindo complemento e UF.';
  return null;
}
export function RegistrationFields({ value, onChange }: { value: RegistrationData; onChange: (value: RegistrationData) => void }) {
  const initialCnpj = useRef(value.personType === 'PJ' ? value.cnpj : '');
  const lookup = useCnpjLookup(value.personType === 'PJ' && value.cnpj !== initialCnpj.current ? value.cnpj : '');
  useEffect(() => {
    if (lookup.company && value.personType === 'PJ' && value.cnpj !== initialCnpj.current) {
      const company = lookup.company;
      onChange({ ...value, razaoSocial: company.razaoSocial, nomeFantasia: company.nomeFantasia, cnae: company.cnae, atividade: company.atividade, endereco: company.endereco, socio: { ...value.socio, nome: company.socios[0]?.nome || value.socio.nome } });
    }
  // Apply each lookup result once, preserving manual edits and contacts.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lookup.company]);
  return <section><label>Tipo de pessoa <select value={value.personType} onChange={e => onChange(e.target.value === 'PF' ? emptyRegistration() : emptyCompany())}><option value="PF">Pessoa física</option><option value="PJ">Pessoa jurídica</option></select></label>
    {value.personType === 'PF' ? <CpfInput label="CPF" value={value.cpf} onChange={cpf => onChange({ ...value, cpf })} /> : <>
      <label>CNPJ<input value={value.cnpj} onChange={e => onChange({ ...emptyCompany() as Extract<RegistrationData, { personType: 'PJ' }>, cnpj: e.target.value.toUpperCase(), socio: { ...value.socio } })} /></label>
      <p role="status">{lookup.state === 'loading' ? 'Buscando empresa…' : lookup.state === 'not_found' ? 'Empresa não encontrada.' : lookup.state === 'error' ? 'Consulta indisponível.' : lookup.state === 'filled' ? 'Dados encontrados; confira e edite.' : lookup.state === 'manual' ? 'Preenchimento manual.' : ''}</p>
      <button type="button" onClick={lookup.useManual}>Preencher manualmente</button><button type="button" onClick={lookup.retry}>Tentar novamente</button>
      {(['razaoSocial','nomeFantasia','cnae','atividade'] as const).map(key => <label key={key}>{({ razaoSocial: 'Razão social', nomeFantasia: 'Nome fantasia', cnae: 'CNAE', atividade: 'Atividade' })[key]}<input value={value[key]} onChange={e => onChange({ ...value, [key]: e.target.value })} /></label>)}
      {(['cep','rua','numero','complemento','bairro','cidade','uf'] as const).map(key => <label key={key}>{({ cep: 'CEP', rua: 'Rua', numero: 'Número', complemento: 'Complemento', bairro: 'Bairro', cidade: 'Cidade', uf: 'UF' })[key]}<input value={value.endereco[key]} onChange={e => onChange({ ...value, endereco: { ...value.endereco, [key]: e.target.value } })} /></label>)}
      <label>Nome do sócio<input value={value.socio.nome} onChange={e => onChange({ ...value, socio: { ...value.socio, nome: e.target.value } })} /></label>
      <CpfInput label="CPF do sócio" value={value.socio.cpf} onChange={cpf => onChange({ ...value, socio: { ...value.socio, cpf } })} />
    </>}
  </section>;
}
function CpfInput({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return <label>{label}<input type="password" autoComplete="off" inputMode="numeric" value={maskCpf(value)} placeholder={redactCpf(value)} onChange={e => onChange(maskCpf(e.target.value))} /></label>;
}
