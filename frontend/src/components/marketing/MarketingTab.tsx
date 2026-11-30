import { useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { Button } from '../ui/Button';
import { MarketingFlow } from './MarketingFlow';
import { MarketingOverview } from './MarketingOverview';
import { MarketingResults } from './MarketingResults';
import type { BoardRow } from './sponsorApi';
import './marketing.css';
import './wizard.css';

export function MarketingTab() {
  const [sponsorId, setSponsorId] = useState<string | null>(null);
  const [contractId, setContractId] = useState<string | null>(null);
  const [view, setView] = useState<'list' | 'flow' | 'results'>('list');

  function openFlow(row: BoardRow) {
    setSponsorId(row.sponsor_id);
    setContractId(row.contract_id);
    setView('flow');
  }

  function openResults(row: BoardRow) {
    if (!row.contract_id) return;
    setContractId(row.contract_id);
    setView('results');
  }

  return (
    <div className="fp-mkt">
      {view !== 'list' ? (
        <div className="fp-mkt-detail-head">
          <Button variant="secondary" onClick={() => setView('list')}>
            <ArrowLeft size={16} aria-hidden="true" /> Voltar às campanhas
          </Button>
          <h3>{view === 'results' ? 'Resultados da campanha' : 'Cadastro e contrato'}</h3>
        </div>
      ) : null}
      {view === 'list' ? (
        <MarketingOverview
          onOpen={openFlow}
          onCreate={() => {
            setSponsorId(null);
            setContractId(null);
            setView('flow');
          }}
          onResults={openResults}
        />
      ) : null}
      {view === 'flow' ? (
        <MarketingFlow
          sponsorId={sponsorId}
          contractId={contractId}
          onClose={() => setView('list')}
          onOpen={(nextSponsor, nextContract) => {
            setSponsorId(nextSponsor);
            setContractId(nextContract);
          }}
        />
      ) : null}
      {view === 'results' && contractId ? (
        <MarketingResults initialContractId={contractId} />
      ) : null}
    </div>
  );
}
