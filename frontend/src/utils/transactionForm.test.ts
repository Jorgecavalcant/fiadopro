/** @vitest-environment happy-dom */
import { describe, expect, it, vi } from 'vitest';
import { captureTransactionFormData } from './transactionForm';

describe('confirmação de devolução acima do saldo', () => {
  it('preserva os campos antes do diálogo e envia a devolução após confirmar', async () => {
    const form = document.createElement('form');
    form.innerHTML = '<input name="type" value="REFUND"><input name="amount" value="60"><input name="description" value="Devolução maior que o saldo">';
    const formData = captureTransactionFormData(form);
    let currentTarget: HTMLFormElement | null = form;
    const confirmDialog = async () => {
      await Promise.resolve();
      currentTarget = null;
      return true;
    };
    const postTransaction = vi.fn(async (data: FormData) => ({
      status: 201,
      body: Object.fromEntries(data.entries()),
    }));

    expect(await confirmDialog()).toBe(true);
    expect(currentTarget).toBeNull();
    const response = await postTransaction(formData);
    expect(postTransaction).toHaveBeenCalledOnce();
    expect(response).toEqual({
      status: 201,
      body: { type: 'REFUND', amount: '60', description: 'Devolução maior que o saldo' },
    });
  });
});
