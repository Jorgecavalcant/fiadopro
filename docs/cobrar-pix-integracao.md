# Cobrança Pix: contrato para interface

## Configuração em Minha conta

`getPixSettings()` e `savePixSettings(settings)` em `frontend/src/services/pix.ts` chamam `GET` e `PUT /api/users/me/pix` com cookie de sessão. `PixSettings` é `{ type: 'CPF' | 'CNPJ' | 'PHONE' | 'EMAIL' | 'RANDOM', key: string, receiverName: string, receiverCity: string }`. GET retorna `null` se não houver cadastro completo, inclusive quando só existe uma chave legada; PUT retorna os dados normalizados. Não preencher automaticamente o tipo da chave legada. PUT valida os cinco tipos, nome até 25 caracteres e cidade até 15, ambos normalizados para ASCII maiúsculo. Erro HTTP resulta em exceção; mostrar erro ao usuário, sem registrar valores sensíveis em logs. Uma alteração da chave no perfil legado invalida a configuração tipada quando o valor muda.

## Cobrança

`buildPixPayload({ settings, amountCents, txid })` em `frontend/src/utils/pix.ts` devolve o texto BR Code completo. `amountCents` é inteiro positivo em centavos; `txid` tem 1 a 25 caracteres alfanuméricos ou `***` (sem conciliação). Gere um txid estável e único por cobrança se desejar conciliar; a função não armazena cobranças. Use o texto integral como conteúdo do QR gerado **localmente** por um codificador QR escolhido na UI, e também como Pix copia e cola. Não enviar a chave ou payload a serviço externo de QR. `buildPixWhatsAppMessage(customerName, payload)` retorna o texto para compartilhar; codifique o texto no link WhatsApp existente. A disponibilidade do QR não significa que houve pagamento, nem confirma a titularidade da chave.

## Registro manual

Depois de o lojista verificar o recebimento fora do app, `createManualPixPayment({ id, customerId, amountCents, timestamp, linked, appliesToTransactionId?, creditConfirmed? })` produz um `Transaction` com `type: PAYMENT` e `paymentMethod: PIX`. Passe-o ao mesmo estado/fila de lançamentos e `pushLocalChanges` usados pelo aplicativo; não faça gravação direta no banco. `id` deve ser UUID novo estável e `timestamp` em milissegundos; `linked` indica cliente vinculado. Respeite as confirmações de crédito a maior e referências de parcela existentes. O servidor decide autorização, saldo e aprovação; o lançamento de cliente vinculado pode ficar pendente. A função não altera estado nem persiste sozinha: a UI deverá conectá-la ao fluxo já existente, inclusive tratamento de falha e atualização de estado.

## Banco

`backend/migrations/028_pix_receiving.sql` acrescenta três colunas opcionais em `users`; a chave fica na coluna legada `pix_key`. Reversão: aplicar `backend/migrations/down/028_pix_receiving.sql` e reconciliar o registro em `schema_migrations` conforme procedimento do ambiente. A reversão remove os novos dados de tipo/nome/cidade; faça backup antes. A chave legada não é removida. A aplicação espera a migration antes de usar os novos endpoints ou os fluxos de exclusão de conta. Upgrade e downgrade foram verificados apenas em PGlite isolado; falta validar em staging PostgreSQL antes de produção.

Referência: [Manual de Padrões para Iniciação do Pix do Banco Central](https://bcb.gov.br/content/estabilidadefinanceira/pix/Regulamento_Pix/II_ManualdePadroesparaIniciacaodoPix.pdf).
