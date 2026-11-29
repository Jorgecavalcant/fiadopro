CREATE TABLE IF NOT EXISTS bill_events (
  id UUID PRIMARY KEY,
  owner_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  event_date TIMESTAMPTZ NOT NULL,
  items JSONB NOT NULL DEFAULT '[]'::jsonb,
  participants JSONB NOT NULL DEFAULT '[]'::jsonb,
  is_completed BOOLEAN NOT NULL DEFAULT FALSE,
  owner_participating BOOLEAN NOT NULL DEFAULT TRUE,
  split_dirty BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at TIMESTAMPTZ NULL
);

CREATE INDEX IF NOT EXISTS idx_bill_events_owner_active
  ON bill_events(owner_user_id) WHERE deleted_at IS NULL;

ALTER TABLE transactions ADD COLUMN IF NOT EXISTS event_id UUID NULL;
