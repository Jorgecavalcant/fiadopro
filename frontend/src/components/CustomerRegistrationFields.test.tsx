/** @vitest-environment happy-dom */
import { describe, expect, it, vi } from 'vitest';
import { createRoot } from 'react-dom/client';
import { act } from 'react';
import { CustomerRegistrationFields } from './CustomerRegistrationFields';
import { emptyRegistration, registrationErrors } from './RegistrationFields';

describe('CustomerRegistrationFields CPF opcional', () => {
  it('mostra CPF opcional sem HTML required e deixa salvar PF sem CPF', async () => {
    const host = document.createElement('div');
    document.body.appendChild(host);
    const root = createRoot(host);
    const onChange = vi.fn();
    await act(async () => {
      root.render(
        <CustomerRegistrationFields
          value={emptyRegistration()}
          onChange={onChange}
          errors={{}}
          cpfRequired={false}
                    nameLabel="Nome completo"
          nameError=""
          clearNameError={() => undefined}
        />,
      );
    });
    const cpf = host.querySelector<HTMLInputElement>('[data-registration-field="cpf"]');
    expect(cpf).not.toBeNull();
    for (const input of host.querySelectorAll<HTMLInputElement>('input:not([type=radio])')) {
      expect(input.value).toBe('');
      expect(input.autocomplete).toBe('off');
    }
    expect(host.textContent).toContain('CPF (opcional)');
    expect(host.textContent).not.toMatch(/CPF \(opcional\).*\*/);
    expect(cpf?.hasAttribute('required')).toBe(false);
    expect(cpf?.getAttribute('aria-required')).toBeNull();
    expect(registrationErrors(emptyRegistration())).toEqual({});
    await act(async () => {
      root.unmount();
    });
    host.remove();
  });
});
