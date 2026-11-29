import React, { useEffect, useMemo } from 'react';
import { Download, X } from 'lucide-react';

export interface AttachmentFile {
  data: string;
  mimeType: string;
  name: string;
}

export const AttachmentViewer: React.FC<{ attachment: AttachmentFile | null; onClose: () => void }> = ({ attachment, onClose }) => {
  const blobUrl = useMemo(() => {
    if (!attachment || !attachment.mimeType.includes('pdf')) return null;
    try {
      const base64 = attachment.data.split(',').pop() || '';
      const binary = atob(base64);
      const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
      return URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
    } catch {
      return null;
    }
  }, [attachment]);

  useEffect(() => () => { if (blobUrl) URL.revokeObjectURL(blobUrl); }, [blobUrl]);
  if (!attachment) return null;
  const image = attachment.mimeType.startsWith('image/');
  const source = image ? attachment.data : blobUrl;

  return <div className="fixed inset-0 z-[110] bg-black/80 p-3 sm:p-6 flex items-center justify-center" role="dialog" aria-modal="true" aria-label={`Anexo: ${attachment.name}`} onClick={onClose}>
    <div className="bg-white rounded-2xl w-full max-w-5xl max-h-full overflow-hidden flex flex-col" onClick={(event) => event.stopPropagation()}>
      <div className="flex items-center justify-between gap-3 p-3 border-b">
        <span className="font-semibold truncate min-w-0">{attachment.name}</span>
        <div className="flex items-center gap-2 shrink-0">
          <a href={source || attachment.data} download={attachment.name} className="inline-flex items-center justify-center gap-2 min-h-11 px-3 rounded-lg bg-indigo-700 text-white" aria-label="Baixar anexo"><Download size={24} /> <span className="hidden sm:inline">Baixar</span></a>
          <button type="button" onClick={onClose} className="min-w-11 min-h-11 inline-flex items-center justify-center rounded-lg" aria-label="Fechar anexo"><X size={24} /></button>
        </div>
      </div>
      <div className="flex-1 min-h-0 overflow-auto bg-slate-100 flex items-center justify-center p-2">
        {image && source ? <img src={source} alt={attachment.name} className="max-w-full max-h-[75vh] object-contain" /> : blobUrl ? <iframe title={attachment.name} src={blobUrl} className="w-full h-[75vh] border-0" /> : <p role="alert" className="text-red-700 p-6">Não foi possível abrir este anexo. Use Baixar para salvá-lo.</p>}
      </div>
    </div>
  </div>;
};
