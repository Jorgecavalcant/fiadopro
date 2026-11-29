-- Reversão manual: não restaura modelos descontinuados.
ALTER TABLE ai_config DROP COLUMN IF EXISTS chat_fallbacks, DROP COLUMN IF EXISTS vision_fallbacks;
