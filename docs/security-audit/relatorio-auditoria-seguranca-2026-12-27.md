# Relatório de Auditoria de Segurança — Fiado Pro

**Rodada:** 27/12/2026 · **Rodada anterior:** 06/09/2026
**Escopo:** código da `origin/main` em `28f4850`, incorporado nesta branch pelo merge `39dfc58`, mais as correções locais descritas abaixo.

## Nota metodológica e cobertura

Stack observada: TypeScript, Express, PostgreSQL via `pg`, autenticação JWT em cookie, React/Vite, Docker Compose e GitHub Actions. Foram examinados o middleware de autenticação, rotas de debts/customers/transactions/inbox/users/admin/adminSponsors/billing/customerInvites/events/sponsors/AI, migrações recentes, configuração de deploy, e-mail, documentação de credenciais, frontend para sinks HTML e configuração de CI. O isolamento é feito por filtros SQL com `user_id`/`owner_user_id` e por middleware; o schema não usa RLS. A checagem de rotas foi sistemática nos handlers listados, embora não constitua pentest dinâmico nem inspeção do host/Google Cloud. Foram apenas registrados achados comprováveis no checkout; ausência de achado novo significa que a leitura direcionada não confirmou outro defeito, não uma garantia de segurança.

## Resumo executivo

Achados acionáveis remanescentes: **2 médios** (segredo Google no histórico; CPF em texto claro), **0 altos**, **0 críticos**. O antigo risco de senha em documentação foi corrigido nesta rodada. O achado de escape em e-mail também foi corrigido. Não foi confirmado achado novo independente.

## Pontos fortes verificados

- `backend/src/routes/debts.ts`: PATCH, DELETE e pagamentos filtram a dívida pelo usuário na própria operação; o PATCH tem teste de posse.
- `backend/src/routes/admin.ts` e `adminSponsors.ts`: `router.use(requireAuth, requireAdmin)` protege os handlers administrativos no servidor. O middleware reconsulta o papel no banco.
- `backend/src/utils/jwt.ts`: startup rejeita JWT_SECRET ausente ou menor que 32 caracteres; não há fallback público.
- `docker-compose.yml`: PostgreSQL publicado apenas em `127.0.0.1:5434`.
- SQL parametrizado e schemas Zod nos handlers revisados; não foram observados sinks perigosos `dangerouslySetInnerHTML`, `eval` ou `new Function` em código de produção do frontend.
- Stripe webhook usa validação de assinatura; convites usam token e rotas autenticadas conforme handlers revisados.
- Exclusão de conta remove CPF/Pix, conforme `backend/src/services/accountPurge.ts`; isso não resolve retenção normal de CPF em texto claro.

## Status dos achados de 06/09/2026

| ID | Status em 27/12/2026 | Evidência / observação |
|---|---|---|
| 1.1 — UPDATE de dívida sem filtro de dono | Resolvido antes desta rodada | `backend/src/routes/debts.ts:134`: `WHERE id = $1 AND user_id = $N`; teste em `backend/src/routes/debts.test.ts`. Mudança está na main incorporada (não atribuí PR específico sem rastreamento confiável). |
| 4.1 — chave Google no histórico Git | Ainda pendente (mitigação depende de rotação) | O histórico alcançável ainda contém o commit `8419b8d`; o HEAD atual contém placeholders. Rotação/revogação deve ser confirmada no Google Cloud. Nenhuma chave é reproduzida aqui. Histórico não foi reescrito. |
| 4.2 — senha de banco em documentação | Parcialmente resolvido | Linha de comando em `docs/FIADOPRO_LOG_002_BACKEND_SETUP_20260325.md` foi trocada por placeholder nesta rodada. O segredo pode continuar no histórico; validade/uso real não pode ser confirmado sem ambiente externo. |
| 4.3 — marcadores de conflito nos exemplos | Resolvido antes desta rodada | Não há marcadores nos `.env.example` atuais. |
| 4.4 — fallback hardcoded de JWT | Resolvido antes desta rodada | `backend/src/utils/jwt.ts:4-12` falha no startup se segredo inválido. |
| 4.5 — porta Postgres exposta | Resolvido antes desta rodada | `docker-compose.yml:29` limita o bind a loopback. |
| 4.6 — Google Client ID público | Não se aplica como vulnerabilidade | Identificador OAuth público por desenho; segredo de cliente fica no backend. |
| LGPD-1 — CPF em texto claro | Ainda pendente | Schema e fluxos atuais ainda armazenam CPF no banco sem criptografia de coluna. Decisão de arquitetura e migração ficam para Jorge. |
| 5.1 — nome sem escape em e-mail | Resolvido nesta rodada | `backend/src/services/email.ts`: nome escapado antes da interpolação no HTML. |

## Achados detalhados e ações

### Categoria 1 — Isolamento de dados

Nenhum achado atual confirmado. Rotas próprias revisadas usam filtro de dono/contraparte nas consultas e mutações. A arquitetura não usa RLS; portanto, a manutenção dos filtros em cada query continua essencial.

### Categoria 2 — Permissão definida no navegador

Nenhum achado atual confirmado. Gates administrativos do frontend têm middleware equivalente no backend (`requireAuth` + `requireAdmin`). A checagem foi cruzada com rotas administrativas e de patrocinadores; autorização permanece no servidor.

### Categoria 3 — IDOR

Nenhum achado atual confirmado na leitura dos handlers de rota registrados. Operações por ID de dívida, cliente, transação, evento e convite conferem dono, contraparte ou privilégio administrativo de acordo com o recurso.

### Categoria 4 — Chaves expostas

**4.1 — Médio — Histórico Git conserva chave Google antiga.** O HEAD contém placeholders, mas o commit `8419b8d` permanece alcançável. Um clone/histórico pode expor a credencial antiga. Ação: confirmar revogação/rotação no Google Cloud. Expurgo Git é decisão separada de Jorge e não foi feito.

**4.2 — Corrigido nesta rodada — credencial em documentação atual.** `docs/FIADOPRO_LOG_002_BACKEND_SETUP_20260325.md` agora usa placeholder. O histórico permanece intacto; confirmar se a credencial foi usada fora do repositório e rotacionar se necessário.

**LGPD-1 — Médio — CPF em texto claro.** CPF é persistido em dados de usuário/cadastro e documentos de patrocinador. A exclusão de conta o apaga, mas o armazenamento regular não é criptografado. Não implementado por exigir decisão de uso, chaveamento e migração.

### Categoria 5 — Inputs sem tratamento (XSS)

**5.1 — Corrigido nesta rodada — nome em template de e-mail.** `backend/src/services/email.ts` escapa `& < > " '` antes de inserir o nome no HTML. Isso remove a injeção de markup no e-mail de exclusão.

## Correções aplicadas nesta rodada

- `backend/src/services/email.ts`: escape de HTML no nome do destinatário do e-mail de exclusão.
- `docs/FIADOPRO_LOG_002_BACKEND_SETUP_20260325.md`: substituição de senha literal por placeholder seguro.

## Recomendações priorizadas

1. **P1 — Jorge:** confirmar e revogar/rotacionar a chave Google antiga; confirmar se a senha citada na documentação foi usada e rotacioná-la quando aplicável. Nenhuma rotação foi executada.
2. **P2 — Jorge:** decidir proteção de CPF em repouso, retenção e estratégia de chave antes de uma migration.
3. **P3 — Jorge:** avaliar expurgo coordenado do histórico Git para credenciais antigas; requer decisão explícita e coordenação de clones.
4. **P3:** manter teste de regressão para escape do template de e-mail e filtros de posse por ID.

## Issues para o GitHub

### --- ISSUE 1 ---
**Título:** [Segurança] Confirmar revogação da chave Google exposta no histórico Git
**Labels sugeridas:** `security`, `medium`

**Problema:** credencial Google antiga permanece no histórico alcançável do repositório, embora o HEAD atual use placeholders.
**Por que é explorável:** clones e commits antigos preservam blobs históricos acessíveis a quem lê o repositório.
**Evidência:** histórico do arquivo `docs/FIADOPRO_LOG_002_BACKEND_SETUP_20260325.md`, commit `8419b8d` (valor omitido).
**Impacto:** uso indevido de API/cota/custos se a chave ainda estiver ativa.
**Sugestão:** confirmar revogação ou rotacionar no Google Cloud; registrar decisão sobre eventual expurgo coordenado do histórico.
**Critérios de aceite:** [ ] chave antiga revogada/rotacionada; [ ] decisão de expurgo documentada; [ ] nenhuma credencial real adicionada ao repositório.
### --- FIM ISSUE 1 ---

### --- ISSUE 2 ---
**Título:** [Segurança] Definir proteção de CPF em repouso
**Labels sugeridas:** `security`, `medium`

**Problema:** CPF é armazenado sem criptografia de coluna no banco.
**Por que é explorável:** acesso indevido ao banco ou a um dump expõe identificadores pessoais.
**Evidência:** schema e fluxos de cadastro em `backend/src/routes/users.ts` e migrações de registro; purge remove CPF ao encerrar conta, mas não protege registros ativos.
**Impacto:** exposição de dado pessoal e risco de fraude/descumprimento de obrigações de proteção.
**Sugestão:** decidir minimização/necessidade, controle de acesso, gestão de chaves e plano de migração antes de implementar criptografia.
**Critérios de aceite:** [ ] decisão de retenção aprovada; [ ] desenho de chave e recuperação revisado; [ ] migração e testes de leitura/escrita definidos; [ ] logs e exports não revelam CPF sem necessidade.
### --- FIM ISSUE 2 ---

## Limites

Auditoria estática do repositório. Não houve acesso à VPS, produção, Google Cloud nem teste dinâmico externo. O bundle foi compilado, mas não houve inspeção manual dos artefatos gerados.

## Validação local

- `pnpm -r --workspace-concurrency=1 lint`: passou, com 77 avisos existentes no frontend e nenhum erro.
- `pnpm -r --workspace-concurrency=1 build`: passou; Vite reportou bundle principal acima de 500 kB.
- Suíte backend: 64 arquivos / 427 testes passaram; teste novo isolado de escape passou (total posterior: 428).
- Suíte frontend: 74 arquivos / 373 testes passaram.
- A primeira execução concorrente de `pnpm -r test` teve colisão de porta local (`EADDRINUSE`) e timeout; execução serial subsequente passou.
- PDF gerado em A4 com gráfico de rosca e barras. Ferramentas de rasterização/PDF não estão instaladas neste ambiente, então não foi possível gerar prévias rasterizadas para inspeção visual.
