import React, { useEffect, useState } from 'react';
import { Bot, Loader2, Save } from 'lucide-react';
import './admin-ai-config.css';
import { apiUrl } from '../services/api';

interface AiConfigState {
  chat_model: string;
  vision_model: string;
  enabled: boolean;
  chat_fallbacks: string[];
  vision_fallbacks: string[];
}

interface ApiErrorBody {
  error?: { code?: string; message?: string };
}

async function requestJson<T>(method: 'GET' | 'PUT', body?: unknown): Promise<T> {
  const response = await fetch(apiUrl('/admin/ai-config'), {
    method,
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });

  if (!response.ok) {
    const errorBody = (await response.json().catch(() => null)) as ApiErrorBody | null;
    throw new Error(
      errorBody?.error?.message || 'Não foi possível falar com o servidor. Tente novamente.',
    );
  }

  return response.json() as Promise<T>;
}

const AdminAIConfig: React.FC = () => {
  const [config, setConfig] = useState<AiConfigState | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const result = await requestJson<{ success: boolean; config: AiConfigState }>('GET');
        if (!cancelled) setConfig(result.config);
      } catch (err) {
        if (!cancelled)
          setError(err instanceof Error ? err.message : 'Erro ao carregar configuração.');
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const updateConfig = <K extends keyof AiConfigState>(key: K, value: AiConfigState[K]) => {
    if (!config) return;
    setConfig({ ...config, [key]: value });
    setSaved(false);
    setError(null);
  };

  const handleSave = async () => {
    if (!config) return;
    setIsSaving(true);
    setSaved(false);
    setError(null);
    try {
      const result = await requestJson<{ success: boolean; config: AiConfigState }>('PUT', {
        chatModel: config.chat_model.trim(),
        visionModel: config.vision_model.trim(),
        enabled: config.enabled,
        chatFallbacks: config.chat_fallbacks,
        visionFallbacks: config.vision_fallbacks,
      });
      setConfig(result.config);
      setSaved(true);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Erro ao salvar configuração. Tente novamente.',
      );
    } finally {
      setIsSaving(false);
    }
  };

  if (isLoading) {
    return (
      <div className="fp-ai-config-status" role="status">
        <Loader2 aria-hidden="true" className="fp-ai-config-spinner" />
        Carregando configuração de IA...
      </div>
    );
  }

  if (!config) {
    return (
      <div className="fp-ai-config-message is-error" role="alert">
        {error || 'Não foi possível carregar a configuração de IA.'}
      </div>
    );
  }

  return (
    <section className="fp-ai-config" aria-labelledby="fp-ai-config-title">
      <header className="fp-ai-config__header">
        <span className="fp-ai-config__icon" aria-hidden="true">
          <Bot />
        </span>
        <div>
          <h2 id="fp-ai-config-title">Configuração da IA</h2>
          <p>Escolha os modelos usados nas funções de IA do Fiado Pro.</p>
        </div>
      </header>

      <div className="fp-ai-config__fields">
        <div className="fp-ai-config__field">
          <label htmlFor="fp-ai-chat-model">Análise e dicas de negócio</label>
          <p id="fp-ai-chat-help">Analisa o histórico de clientes e sugere ações para o negócio.</p>
          <input
            id="fp-ai-chat-model"
            aria-describedby="fp-ai-chat-help"
            autoComplete="off"
            spellCheck={false}
            value={config.chat_model}
            onChange={(event) => updateConfig('chat_model', event.target.value)}
          />
        </div>

        <div className="fp-ai-config__field">
          <label htmlFor="fp-ai-vision-model">Leitura de documentos e imagens</label>
          <p id="fp-ai-vision-help">Lê recibos e notas para preencher os dados do lançamento.</p>
          <input
            id="fp-ai-vision-model"
            aria-describedby="fp-ai-vision-help"
            autoComplete="off"
            spellCheck={false}
            value={config.vision_model}
            onChange={(event) => updateConfig('vision_model', event.target.value)}
          />
        </div>

        <div className="fp-ai-config__field">
          <label htmlFor="fp-ai-chat-fallbacks">Modelos reserva para análise (um por linha)</label>
          <p id="fp-ai-chat-fallback-help">Usados se o modelo principal estiver indisponível.</p>
          <textarea
            id="fp-ai-chat-fallbacks"
            aria-describedby="fp-ai-chat-fallback-help"
            rows={2}
            value={config.chat_fallbacks.join('\n')}
            onChange={(event) =>
              updateConfig(
                'chat_fallbacks',
                event.target.value
                  .split('\n')
                  .map((value) => value.trim())
                  .filter(Boolean),
              )
            }
          />
        </div>

        <div className="fp-ai-config__field">
          <label htmlFor="fp-ai-vision-fallbacks">
            Modelos reserva para leitura (um por linha)
          </label>
          <p id="fp-ai-vision-fallback-help">Usados se o modelo principal estiver indisponível.</p>
          <textarea
            id="fp-ai-vision-fallbacks"
            aria-describedby="fp-ai-vision-fallback-help"
            rows={2}
            value={config.vision_fallbacks.join('\n')}
            onChange={(event) =>
              updateConfig(
                'vision_fallbacks',
                event.target.value
                  .split('\n')
                  .map((value) => value.trim())
                  .filter(Boolean),
              )
            }
          />
        </div>
      </div>

      <label className="fp-ai-config__toggle">
        <input
          type="checkbox"
          checked={config.enabled}
          onChange={(event) => updateConfig('enabled', event.target.checked)}
        />
        <span>Ativar recursos de IA</span>
      </label>

      <div className="fp-ai-config__actions">
        <div className="fp-ai-config__feedback" aria-live="polite" aria-atomic="true">
          {error && (
            <p className="fp-ai-config-message is-error" role="alert">
              {error}
            </p>
          )}
          {saved && !error && (
            <p className="fp-ai-config-message is-success">Configuração salva.</p>
          )}
        </div>
        <button
          className="fp-ai-config__save"
          type="button"
          onClick={handleSave}
          disabled={isSaving}
        >
          {isSaving ? (
            <Loader2 aria-hidden="true" className="fp-ai-config-spinner" />
          ) : (
            <Save aria-hidden="true" />
          )}
          {isSaving ? 'Salvando…' : 'Salvar configuração'}
        </button>
      </div>
    </section>
  );
};

export default AdminAIConfig;
