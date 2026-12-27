/** Capture os campos enquanto o formulário ainda está no contexto do evento React. */
export function captureTransactionFormData(form: HTMLFormElement): FormData {
  return new FormData(form);
}
