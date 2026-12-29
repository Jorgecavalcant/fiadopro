import { Sparkles } from 'lucide-react';

/** Conversa da IA. Sem endpoint de pergunta livre, o Pro não chama o servidor. */
export function AiAsk({
  isPro,
  canUpgrade,
  onUpgrade,
}: {
  isPro: boolean;
  canUpgrade: boolean;
  onUpgrade: () => void;
}) {
  return (
    <div className="fp-ai">
      {!isPro && (
        <div className="fp-ai-pro">
          <strong>A IA é do plano Pro</strong>
          <p>Ela lê só os dados da sua conta e responde sobre cobranças, atrasos e o que fazer.</p>
          {canUpgrade ? <button type="button" className="fp-btn fp-btn-primary fp-btn-block" onClick={onUpgrade}>Conhecer o Pro</button> : null}
        </div>
      )}
      <div className="fp-ask" aria-disabled="true">
        <Sparkles size={16} strokeWidth={1.5} />
        <span className="fp-ai-unavailable">{isPro ? 'Perguntas à IA indisponíveis no momento.' : 'Perguntas à IA disponíveis no plano Pro.'}</span>
      </div>
    </div>
  );
}
