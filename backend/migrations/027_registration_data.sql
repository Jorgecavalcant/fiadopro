-- Dados opcionais para preservar cadastros anteriores e outros fluxos.
ALTER TABLE customers ADD COLUMN registration_data jsonb;
ALTER TABLE users ADD COLUMN registration_data jsonb;
