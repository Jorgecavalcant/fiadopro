-- Configuração Pix opcional por usuário; a chave legada permanece intacta.
ALTER TABLE users ADD COLUMN pix_key_type varchar(10), ADD COLUMN pix_receiver_name varchar(25), ADD COLUMN pix_receiver_city varchar(15);
