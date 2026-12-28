# Migração do Fiado Pro para uma VPS

1. Instale Docker/Compose e clone a branch/release do Fiado Pro. Gere o frontend (`pnpm --filter fiado-pro-frontend build`) para criar `dist/`.
2. Crie `.env` a partir de `.env.example`, preencha os segredos com valores novos/seguros e ajuste domínio e portas. Mantenha `DB_USER=fiado_app` e defina `DB_PASSWORD` (administração) e `DB_APP_PASSWORD` (runtime) separadamente. Proteja o arquivo: `chmod 600 .env`.
3. Para levar os dados, copie o dump `.sql.gz` para `backups/` e execute `./scripts/restore-db.sh ./backups/arquivo.sql.gz`; confirme digitando `RESTAURAR`. Para começar zerado, execute `docker compose up -d --build`. O serviço `migrate` aplica migrations pendentes automaticamente antes da API.
4. Aponte o DNS do domínio para o IP da VPS. Configure Caddy para encaminhar o domínio à porta `${WEB_PORT:-10003}` e `/api` à porta `${API_PORT:-10004}`; banco e API ficam publicados apenas em `127.0.0.1`.
5. Valide `https://SEU_DOMINIO/api/health` e a página inicial. Faça um dump manual com `./scripts/backup-db.sh`.

O e-mail definido em `ADMIN_EMAIL` só recebe `admin` quando a conta correspondente existir, estiver ativa e não estiver excluída. Entre pelo Google OAuth configurado para esse e-mail; não são criadas contas fictícias.
