/** @vitest-environment happy-dom */
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { User } from '../types';
import { AppView } from '../types';
import { updateProfile } from '../services/syncService';
import { getPixSettings, savePixSettings } from '../services/pix';
import { formatBrazilPhone, isValidBrazilPhone } from './profileValidation';
import { MinhaConta } from './MinhaConta';

// Consume happy-dom’s rejected finished promise when an animation is cancelled during unmount.
const cancelAnimation = Animation.prototype.cancel;
Animation.prototype.cancel = function () { this.finished.catch(() => undefined); cancelAnimation.call(this); };

vi.mock('../services/syncService', () => ({ updateProfile: vi.fn() }));
vi.mock('../services/pix', () => ({ getPixSettings: vi.fn().mockResolvedValue(null), savePixSettings: vi.fn() }));
let root: Root | undefined;
let leaveGuard: (next: AppView) => boolean = () => true;
const forceNavigate = vi.fn();
const baseUser: User = { id: 'u1', name: 'João da Silva', email: 'joao@example.com', phone: '11912345678', address: 'Rua A', pixKey: 'joao@example.com', defaultInterestRate: 2.5, registrationData: { personType: 'PF', cpf: '529.982.247-25' } };

function setValue(input: HTMLInputElement, value: string) {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(input, value);
  input.dispatchEvent(new Event('input', { bubbles: true }));
  input.dispatchEvent(new Event('change', { bubbles: true }));
}

async function mount(user = baseUser) {
  const host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  const setUser = vi.fn();
  await act(async () => root?.render(<MinhaConta user={user} setUser={setUser} onExport={() => undefined} onImport={() => undefined} onAuditLog={() => undefined} onDeleteAccount={async () => null} onDeleteAccountNow={async () => null} onPlan={() => undefined} planName="Gratuito" onRegisterLeaveGuard={(guard) => { leaveGuard = guard; }} onForceNavigate={forceNavigate} />));
  return { setUser, requestNavigation: (next: AppView) => leaveGuard(next) };
}

afterEach(() => { root?.unmount(); root = undefined; document.body.innerHTML = ''; vi.clearAllMocks(); leaveGuard = () => true; });

describe('MinhaConta', () => {
  it('valida DDD e celular brasileiro', () => {
    expect(formatBrazilPhone('+55 (11) 91234-5678')).toBe('(11) 91234-5678');
    expect(isValidBrazilPhone('(11) 91234-5678')).toBe(true);
    expect(isValidBrazilPhone('(10) 91234-5678')).toBe(false);
    expect(isValidBrazilPhone('(11) 81234-5678')).toBe(false);
  });

  it('não envia telefone inválido', async () => {
    await mount();
    const phone = document.querySelector<HTMLInputElement>('input[autocomplete="tel-national"]')!;
    await act(async () => setValue(phone, '(10) 91234-5678'));
    expect(document.querySelector('button[type="submit"]')?.hasAttribute('disabled')).toBe(true);
    expect(updateProfile).not.toHaveBeenCalled();
  });

  it('mantém a tela e os campos em erro de servidor', async () => {
    vi.mocked(updateProfile).mockResolvedValue(false);
    await mount();
    const name = document.querySelector<HTMLInputElement>('input[autocomplete="name"]')!;
    await act(async () => setValue(name, 'João Novo'));
    await act(async () => document.querySelector('form')?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
    expect(document.body.textContent).toContain('Não foi possível salvar no servidor');
    expect(document.querySelector<HTMLInputElement>('input[autocomplete="name"]')?.value).toBe('João Novo');
    expect(document.querySelector('#account-title')?.textContent).toBe('Minha conta');
  });

  it('salva todos os campos no servidor e confirma sem sair da página', async () => {
    vi.mocked(updateProfile).mockResolvedValue(true);
    const { setUser } = await mount();
    const name = document.querySelector<HTMLInputElement>('input[autocomplete="name"]')!;
    const phone = document.querySelector<HTMLInputElement>('input[autocomplete="tel-national"]')!;
    const address = document.querySelector<HTMLInputElement>('input[autocomplete="street-address"]')!;
    const rate = document.querySelector<HTMLInputElement>('input[type="number"]')!;
    await act(async () => { setValue(name, 'João Novo'); setValue(phone, '(21) 99876-5432'); setValue(address, 'Rua Nova, 10'); setValue(rate, '3.5'); });
    await act(async () => document.querySelector('form')?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
    expect(updateProfile).toHaveBeenCalledWith({ registration_data: { personType: 'PF', cpf: '529.982.247-25' }, full_name: 'João Novo', phone: '21998765432', address: 'Rua Nova, 10', default_interest_rate: 3.5 });
    expect(setUser).toHaveBeenCalledWith(expect.objectContaining({ name: 'João Novo', address: 'Rua Nova, 10', defaultInterestRate: 3.5 }));
    expect(document.body.textContent).toContain('Salvo');
    expect(document.querySelector('#account-title')?.textContent).toBe('Minha conta');
  });

  it('aceita CPF vazio na Minha Conta e rejeita CPF inválido', async () => {
    vi.mocked(updateProfile).mockResolvedValue(true);
    await mount({ ...baseUser, registrationData: { personType: 'PF', cpf: '' } });
    expect(document.body.textContent).toContain('CPF (opcional)');
    const name = document.querySelector<HTMLInputElement>('input[autocomplete="name"]')!;
    await act(async () => setValue(name, 'João Sem Cpf'));
    await act(async () => document.querySelector('form')?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
    expect(updateProfile).toHaveBeenCalledWith(expect.objectContaining({
      registration_data: { personType: 'PF', cpf: '' },
      full_name: 'João Sem Cpf',
    }));

    const cpf = document.querySelector<HTMLInputElement>('[data-registration-field="cpf"]')!;
    await act(async () => setValue(cpf, '111.111.111-11'));
    await act(async () => document.querySelector('form')?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
    expect(document.body.textContent).toContain('Confira o CPF.');
    expect(updateProfile).toHaveBeenCalledTimes(1);
  });

  it('mantém telefone e Pix PJ nos dados do titular da conta', async () => {
    vi.mocked(updateProfile).mockResolvedValue(true);
    await mount({
      ...baseUser,
      registrationData: {
        personType: 'PJ', cnpj: '11222333000181', razaoSocial: 'Empresa Teste', nomeFantasia: '', cnae: '', atividade: '',
        endereco: { cep: '01001000', rua: 'Rua Teste', numero: '1', complemento: 'Sem complemento', bairro: 'Centro', cidade: 'São Paulo', uf: 'SP' },
        socio: { nome: 'Pessoa Teste', cpf: '111.444.777-35' },
      },
    });
    const phone = document.querySelector<HTMLInputElement>('input[autocomplete="tel-national"]')!;
    expect(document.body.textContent).not.toContain('Telefone com DDD (opcional)');
    expect(document.body.textContent).not.toContain('Chave Pix do sócio');
    await act(async () => { setValue(phone, '(21) 99876-5432'); });
    await act(async () => document.querySelector('form')?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
    expect(updateProfile).toHaveBeenCalledWith(expect.objectContaining({ phone: '21998765432' }));
    expect(vi.mocked(updateProfile).mock.calls.at(-1)?.[0]).not.toHaveProperty('pix_key');
  });

  it('valida tipo e salva a chave de recebimento Pix pelo serviço autenticado', async () => {
    vi.mocked(getPixSettings).mockResolvedValue(null);
    vi.mocked(savePixSettings).mockResolvedValue({ type: 'EMAIL', key: 'pix@example.test', receiverName: 'JOAO DA SILVA', receiverCity: 'SAO PAULO' });
    const { setUser } = await mount();
    const fields = [...document.querySelectorAll<HTMLInputElement>('.fp-pix-settings input')];
    await act(async () => {
      setValue(fields[0], 'pix@example.test'); setValue(fields[1], 'JOAO DA SILVA'); setValue(fields[2], 'SAO PAULO');
      document.querySelector<HTMLButtonElement>('.fp-pix-settings button')?.click();
    });
    expect(savePixSettings).toHaveBeenCalledWith({ type: 'EMAIL', key: 'pix@example.test', receiverName: 'JOAO DA SILVA', receiverCity: 'SAO PAULO' });
    expect(setUser).toHaveBeenCalledWith(expect.objectContaining({ pixKey: 'pix@example.test' }));
    expect(document.body.textContent).toContain('Chave Pix salva');
  });

  it('asks before leaving with unsaved changes and navigates after confirmation', async () => {
    const { requestNavigation } = await mount();
    const name = document.querySelector<HTMLInputElement>('input[autocomplete="name"]')!;
    await act(async () => setValue(name, 'João Novo'));
    let allowed = true;
    await act(async () => { allowed = requestNavigation(AppView.DASHBOARD); });
    expect(allowed).toBe(false);
    expect(document.querySelector('[role="alertdialog"]')?.textContent).toContain('Sair sem salvar?');
    await act(async () => document.querySelector<HTMLButtonElement>('[role="alertdialog"] .fp-btn-primary')?.click());
    expect(forceNavigate).toHaveBeenCalledWith(AppView.DASHBOARD);
  });
});
