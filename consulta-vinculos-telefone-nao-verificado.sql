-- Somente leitura: conta vínculos atuais por telefone sem verificação registrada.
-- Retorna um único total agregado e não expõe identificadores ou dados pessoais.
SELECT COUNT(*)::bigint AS total_vinculos_telefone_nao_verificado
  FROM customers c
  JOIN users u ON u.id = c.linked_user_id
 WHERE c.deleted_at IS NULL
   AND u.deleted_at IS NULL
   AND u.phone_verified_at IS NULL
   AND fn_norm_phone(c.phone) = fn_norm_phone(u.phone)
   AND fn_norm_phone(c.phone) <> '';
