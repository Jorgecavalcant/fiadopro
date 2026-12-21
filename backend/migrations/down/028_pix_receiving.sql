-- Destrutivo para os novos dados: faça backup antes da reversão.
ALTER TABLE users DROP COLUMN pix_key_type, DROP COLUMN pix_receiver_name, DROP COLUMN pix_receiver_city;
