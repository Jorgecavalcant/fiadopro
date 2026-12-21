import { useState } from 'react';
import type { RegistrationData } from '../types';
import { RegistrationFields, type RegistrationErrors } from './RegistrationFields';
import { RegistrationCard } from './ui/RegistrationLayout';

export function CustomerRegistrationFields({
  value, onChange, errors, cpfRequired = false, defaultName, defaultPhone, defaultEmail, defaultPix,
  nameLabel, nameError, clearNameError,
}: {
  value: RegistrationData;
  onChange: (value: RegistrationData) => void;
  errors: RegistrationErrors;
  cpfRequired?: boolean;
  defaultName?: string;
  defaultPhone?: string;
  defaultEmail?: string;
  defaultPix?: string;
  nameLabel: string;
  nameError: string;
  clearNameError: () => void;
}) {
  const [name, setName] = useState(defaultName ?? '');
  const nameField = (
    <label className="fp-registration-field">
      {value.personType === 'PF' ? nameLabel : 'Nome do cliente'}
      <input name="name" type="text" autoComplete="off" placeholder="Nome do cliente" value={name}
        aria-required="true" aria-invalid={!!nameError || undefined} aria-describedby={nameError ? 'customer-name-error' : undefined}
        onChange={e => { setName(e.target.value); clearNameError(); }} />
      {nameError && <small id="customer-name-error" className="fp-registration-error" role="alert">{nameError}</small>}
    </label>
  );

  return (
    <>
      <RegistrationFields value={value} onChange={onChange} errors={errors} cpfRequired={cpfRequired} personalName={nameField} />
      <RegistrationCard title="Contato">
        {value.personType === 'PJ' && nameField}
        <label className="fp-registration-field">Telefone com DDD (opcional)
          <input name="phone" type="tel" autoComplete="off" defaultValue={defaultPhone} placeholder="(00) 00000-0000" />
        </label>
        <label className="fp-registration-field">E-mail (opcional)
          <input name="email" type="email" autoComplete="off" defaultValue={defaultEmail} placeholder="nome@exemplo.com" />
        </label>
        <label className="fp-registration-field">Chave Pix (opcional)
          <input name="pixKey" type="text" autoComplete="off" defaultValue={defaultPix} placeholder="Telefone, CPF, e-mail ou chave aleatória" />
        </label>
      </RegistrationCard>
    </>
  );
}
