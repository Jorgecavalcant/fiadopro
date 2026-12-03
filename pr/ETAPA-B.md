# Etapa B — baixa vinculada

STATUS: OK

PR: https://github.com/Jorgecavalcant/fiadopro/pull/133
Branch: `fix/baixa-vinculada`, criada a partir de `origin/main` atualizada.

- Exclusão definitiva remove vínculos antes dos lançamentos na mesma transação, com teste em PGlite e dados fictícios.
- Pagamentos abaixo, iguais e acima da soma selecionada são distribuídos por vencimento, em centavos. A sobra exige confirmação e aparece no histórico como crédito não vinculado; o saldo exibido é o saldo líquido. A confirmação também foi testada na sincronização offline.
- Escritas relevantes bloqueiam o cliente antes dos lançamentos. A migration 030 impede que a proteção da dívida espere por um cliente já bloqueado e permite repetir a operação em caso de conflito. Teste realizado em PostgreSQL local isolado, incluindo reversão e reaplicação da 030.
- Atrasos desconsideram dívidas quitadas por vínculo. Os valores nas mensagens de auditoria usam formato monetário brasileiro.
- O procedimento de exportação e restauração para reversão da 029 está em `docs/operacao/reversao-baixa-vinculada.md`; a 030 tem arquivo de reversão próprio.
- Verificações: lint, testes do backend e frontend, build, typecheck de ambos e E2E da baixa vinculada em 390 e 1440 pixels passaram. Os novos testes direcionados de confirmação offline e resposta recuperável também passaram.
- `codex review --base origin/main`: sem regressões acionáveis; houve avisos de cache do ambiente durante a revisão.

Nenhuma alteração foi feita em banco de produção, e o PR não foi integrado.
