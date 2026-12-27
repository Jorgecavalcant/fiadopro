-- Convites de uso único para vincular um cliente a uma conta nova.
-- A migração é aditiva: não altera os clientes nem os vínculos existentes.
CREATE TABLE IF NOT EXISTS customer_invites (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id uuid NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  inviter_user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  recipient_type text NOT NULL CHECK (recipient_type IN ('email', 'phone')),
  recipient_summary text NOT NULL,
  recipient_contact_digest text NOT NULL,
  token_hash text NOT NULL UNIQUE,
  expires_at timestamptz NOT NULL,
  used_at timestamptz,
  used_by_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'used', 'revoked')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS customer_invites_customer_status_idx
  ON customer_invites (customer_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS customer_invites_inviter_created_idx
  ON customer_invites (inviter_user_id, created_at DESC);
