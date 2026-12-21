# Reversão da baixa vinculada

A migration 030 altera apenas a função de proteção e pode ser revertida pelo arquivo `down/030_allocation_guard_retry.sql`. Sua reversão devolve o comportamento anterior de espera pela trava, inclusive o risco anterior de deadlock.

A reversão 029 remove os vínculos e a seleção salva. Antes dela, pare as gravações da aplicação e faça backup verificável do banco. Ainda com as gravações paradas, exporte as duas consultas abaixo para arquivos CSV separados, usando `\copy` do `psql` conectado ao banco correto. Guarde os arquivos em local restrito e criptografado, conforme a política de backup. Os arquivos contêm identificadores de lançamentos e valores e não devem ser publicados no PR.

```sql
\copy (SELECT payment_id, debt_id, amount FROM payment_allocations ORDER BY payment_id, debt_id) TO 'payment_allocations.csv' WITH (FORMAT csv, HEADER true)
\copy (SELECT id, selected_debt_ids FROM transactions WHERE selected_debt_ids IS NOT NULL ORDER BY id) TO 'selected_debt_ids.csv' WITH (FORMAT csv, HEADER true)
```

Confira a quantidade de linhas e a legibilidade dos dois arquivos contra as consultas de origem e teste a restauração em banco isolado. Só depois reverta primeiro a 030 e depois a 029. Para restaurar, reaplique a 029 e a 030 e importe os arquivos em tabelas temporárias; confira se os lançamentos ainda existem, restaure `selected_debt_ids` por ID e insira os vínculos após checar duplicatas e integridade. Nunca sobrescreva dados novos sem reconciliá-los. Essa escolha evita criar uma tabela permanente de dados pessoais durante uma reversão e exige uma exportação verificada antes da operação.
