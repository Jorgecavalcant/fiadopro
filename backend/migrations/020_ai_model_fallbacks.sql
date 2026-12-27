-- Define modelos gratuitos atuais e permite configurar reservas sem alterar escolhas existentes.
ALTER TABLE ai_config
  ADD COLUMN IF NOT EXISTS chat_fallbacks TEXT[] NOT NULL DEFAULT ARRAY['google/gemma-4-31b-it:free'],
  ADD COLUMN IF NOT EXISTS vision_fallbacks TEXT[] NOT NULL DEFAULT ARRAY['nvidia/nemotron-3.5-super-vl:free'];

UPDATE ai_config
SET chat_model = CASE WHEN chat_model = 'meta-llama/llama-3.3-70b-instruct:free' THEN 'nvidia/nemotron-3-ultra-550b-a55b:free' ELSE chat_model END,
    vision_model = CASE WHEN vision_model = 'qwen/qwen-2.5-vl-72b-instruct:free' THEN 'google/gemma-4-31b-it:free' ELSE vision_model END;
