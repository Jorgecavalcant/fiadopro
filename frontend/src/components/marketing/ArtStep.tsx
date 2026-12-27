import { useEffect, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { Button } from '../ui/Button';
import { pageLinkProblem } from './party';
import {
  SPONSOR_FULL_PX,
  SPONSOR_STRIP_PX,
  SponsorFullscreen,
  SponsorStrip,
} from './SponsorCreative';
import { sponsorFetch, uploadArt, type Creative } from './sponsorApi';
import { artDimensions, artLabel, validateArtFile, type ArtSlot } from './artValidation';
import { linkProblem } from './sponsorLink';

const API_URL = import.meta.env.VITE_API_URL || 'https://www.fiadopro.com.br/api';
const SLOTS: ArtSlot[] = ['faixa', 'tela_cheia'];
type ArtState = {
  file: File | null;
  preview: string;
  imageUrl: string;
  size: string;
  ratioMismatch: boolean;
  ratioConfirmed: boolean;
  error: string;
  existingCreative?: Creative;
};
const emptyArt = (): ArtState => ({
  file: null,
  preview: '',
  imageUrl: '',
  size: '',
  ratioMismatch: false,
  ratioConfirmed: false,
  error: '',
});
const DIMENSIONS = { faixa: SPONSOR_STRIP_PX, tela_cheia: SPONSOR_FULL_PX };

function mediaUrl(creative: Creative): string {
  if (creative.media_url.startsWith('/api/'))
    return `${API_URL.replace(/\/api$/, '')}${creative.media_url}`;
  return creative.media_url;
}

function measureArtImage(url: string, slot: ArtSlot): Promise<ReturnType<typeof artDimensions>> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(artDimensions(image.naturalWidth, image.naturalHeight, slot));
    image.onerror = () => reject(new Error(`${artLabel(slot)}: não consegui abrir a imagem.`));
    image.src = url;
  });
}

export function ArtStep({
  contractId,
  saving,
  onSaving,
  onBack,
  onSaved,
}: {
  contractId: string;
  saving: boolean;
  onSaving: (value: boolean) => void;
  onBack: () => void;
  onSaved: () => void;
}) {
  const [slots, setSlots] = useState<ArtSlot[]>(['faixa']);
  const [arts, setArts] = useState<Record<ArtSlot, ArtState>>({
    faixa: emptyArt(),
    tela_cheia: emptyArt(),
  });
  const [savedSlots, setSavedSlots] = useState<ArtSlot[]>([]);
  const [link, setLink] = useState('');
  const [alt, setAlt] = useState('');
  const [metadataDirty, setMetadataDirty] = useState(false);
  const [zoom, setZoom] = useState(1.1);
  const [x, setX] = useState(50);
  const [y, setY] = useState(50);
  const [error, setError] = useState('');
  const [linkHint, setLinkHint] = useState('');

  useEffect(() => {
    let live = true;
    sponsorFetch<{ contract: { slots?: string[]; creatives: Creative[] } }>(
      `/contracts/${contractId}`,
    )
      .then((data) => {
        if (!live) return;
        const contractSlots = SLOTS.filter((slot) =>
          (data.contract.slots || ['faixa']).includes(slot),
        );
        setSlots(contractSlots.length ? contractSlots : ['faixa']);
        const creatives = data.contract.creatives || [];
        setSavedSlots(
          creatives
            .map((creative) => creative.slot)
            .filter((slot): slot is ArtSlot => SLOTS.includes(slot as ArtSlot)),
        );
        const first = creatives[0];
        if (first) {
          setLink(first.link_destino);
          setAlt(first.texto_alt);
          if (first.zoom) setZoom(first.zoom);
          if (first.enquadramento_x != null) setX(first.enquadramento_x);
          if (first.enquadramento_y != null) setY(first.enquadramento_y);
        }
        for (const creative of creatives) {
          if (SLOTS.includes(creative.slot as ArtSlot)) {
            const slot = creative.slot as ArtSlot;
            const url = mediaUrl(creative);
            void measureArtImage(url, slot)
              .then((dimensions) => {
                setArts((current) => ({
                  ...current,
                  [slot]:
                    current[slot].preview === url
                      ? { ...current[slot], ...dimensions, ratioConfirmed: false }
                      : current[slot],
                }));
              })
              .catch(() => undefined);
          }
        }
        setArts((current) => {
          const next = { ...current };
          for (const creative of creatives) {
            if (!SLOTS.includes(creative.slot as ArtSlot)) continue;
            const slot = creative.slot as ArtSlot;
            next[slot] = { ...next[slot], preview: mediaUrl(creative), existingCreative: creative };
          }
          return next;
        });
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [contractId]);

  function setArt(slot: ArtSlot, update: (current: ArtState) => ArtState) {
    setArts((current) => ({ ...current, [slot]: update(current[slot]) }));
  }

  function choose(slot: ArtSlot, next: File | null) {
    if (!next) return;
    const problem = validateArtFile(next, slot);
    if (problem) {
      setArt(slot, (current) => ({ ...current, file: null, error: problem }));
      return;
    }
    const url = URL.createObjectURL(next);
    setArt(slot, (current) => ({
      ...current,
      file: next,
      preview: url,
      imageUrl: '',
      size: '',
      ratioMismatch: false,
      ratioConfirmed: false,
      error: '',
    }));
    void measureArtImage(url, slot)
      .then((dimensions) => {
        setArt(slot, (current) =>
          current.preview === url ? { ...current, ...dimensions, ratioConfirmed: false } : current,
        );
      })
      .catch((err: unknown) => {
        const message =
          err instanceof Error ? err.message : `${artLabel(slot)}: não consegui abrir a imagem.`;
        setArt(slot, (current) =>
          current.preview === url ? { ...current, error: message } : current,
        );
      });
  }

  function drag(event: ReactPointerEvent) {
    const startX = event.clientX;
    const startY = event.clientY;
    const originX = x;
    const originY = y;
    function move(next: PointerEvent) {
      setMetadataDirty(true);
      setX(Math.min(100, Math.max(0, originX + (next.clientX - startX) / 3)));
      setY(Math.min(100, Math.max(0, originY + (next.clientY - startY) / 3)));
    }
    function up() {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    }
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  }

  async function save() {
    const linkError = pageLinkProblem(link) || linkProblem(link);
    setLinkHint(linkError);
    if (!alt.trim()) {
      setError('Informe o texto alternativo para as artes.');
      document.getElementById('art-alt')?.focus();
      return;
    }
    if (linkError) {
      setError(linkError);
      document.getElementById('art-link')?.focus();
      return;
    }
    const invalid = slots.find((slot) => arts[slot].error);
    if (invalid) {
      setError(`Corrija o envio de ${artLabel(invalid)} antes de continuar.`);
      document.getElementById(`art-file-${invalid}`)?.focus();
      return;
    }
    const unconfirmedRatio = slots.find(
      (slot) => arts[slot].ratioMismatch && !arts[slot].ratioConfirmed,
    );
    if (unconfirmedRatio) {
      setError(
        `${artLabel(unconfirmedRatio)}: confirme a diferença de proporção ou escolha outra imagem.`,
      );
      document.getElementById(`art-ratio-${unconfirmedRatio}`)?.focus();
      return;
    }
    const missing = slots.find((slot) => !arts[slot].file && !arts[slot].preview);
    if (missing) {
      const message = `${artLabel(missing)}: envie uma arte para este espaço contratado.`;
      setArt(missing, (current) => ({ ...current, error: message }));
      setError('Envie uma arte para cada espaço selecionado no contrato.');
      document.getElementById(`art-file-${missing}`)?.focus();
      return;
    }
    onSaving(true);
    setError('');
    let currentSlot: ArtSlot | null = null;
    try {
      for (const slot of slots) {
        const art = arts[slot];
        const shouldUpdate = Boolean(
          art.file || art.imageUrl || (art.existingCreative && metadataDirty),
        );
        if (!shouldUpdate) continue;
        currentSlot = slot;
        if (art.file || art.imageUrl || (art.existingCreative && metadataDirty))
          try {
            const dimensions = await measureArtImage(art.preview, slot);
            setArt(slot, (current) => ({ ...current, ...dimensions }));
            if (dimensions.ratioMismatch && !art.ratioConfirmed) {
              setError(
                `${artLabel(slot)}: confirme a diferença de proporção ou escolha outra imagem.`,
              );
              return;
            }
          } catch (measureError) {
            const message =
              measureError instanceof Error
                ? measureError.message
                : `${artLabel(slot)}: não consegui verificar a imagem.`;
            setArt(slot, (current) => ({ ...current, error: message }));
            setError(message);
            return;
          }
        const saveCreative = (media_url: string) =>
          sponsorFetch(
            art.existingCreative
              ? `/creatives/${art.existingCreative.id}`
              : `/contracts/${contractId}/creatives`,
            {
              method: art.existingCreative ? 'PATCH' : 'POST',
              body: JSON.stringify({
                tipo: 'imagem',
                slot,
                media_url,
                link_destino: link,
                titulo: alt.trim().slice(0, 80),
                texto_alt: alt.trim(),
                zoom,
                x,
                y,
              }),
            },
          );
        if (art.file) {
          const body = new FormData();
          body.set('arquivo', art.file);
          body.set('slot', slot);
          body.set('link_destino', link);
          body.set('texto_alt', alt.trim());
          body.set('zoom', String(zoom));
          body.set('x', String(x));
          body.set('y', String(y));
          const saved = await uploadArt(contractId, body);
          const url = `${API_URL.replace(/\/api$/, '')}${saved.media_url}`;
          setArt(slot, (current) => ({ ...current, file: null, imageUrl: '', preview: url }));
        } else if (art.imageUrl) {
          await saveCreative(art.imageUrl);
          setArt(slot, (current) => ({ ...current, imageUrl: '', preview: art.imageUrl }));
        } else if (art.existingCreative) {
          await saveCreative(art.existingCreative.media_url);
        }
        setSavedSlots((current) => (current.includes(slot) ? current : [...current, slot]));
      }
      onSaved();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Não consegui salvar as artes.';
      const failedSlot = currentSlot;
      if (failedSlot)
        setArt(failedSlot, (current) => ({
          ...current,
          error: `${artLabel(failedSlot)}: ${message}`,
        }));
      setError(message);
    } finally {
      onSaving(false);
    }
  }

  const frame = { zoom, x, y };
  return (
    <div className="fp-live">
      <form
        className="fp-flow-card fp-art-form"
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        <div className="fp-flow-head">
          <div>
            <h3>Envie cada arte separadamente</h3>
            <p className="fp-mkt-note">
              Os envios são independentes. Preencha cada espaço selecionado no contrato.
            </p>
          </div>
        </div>
        <div className="fp-art-slots">
          {SLOTS.map((slot) => {
            const recommended = DIMENSIONS[slot];
            const included = slots.includes(slot);
            const done =
              savedSlots.includes(slot) || Boolean(arts[slot].file || arts[slot].imageUrl);
            return (
              <section
                className={`fp-art-slot ${included ? '' : 'is-optional'}`}
                key={slot}
                aria-labelledby={`art-title-${slot}`}
              >
                <div className="fp-art-slot-head">
                  <h4 id={`art-title-${slot}`}>{artLabel(slot)}</h4>
                  <span className="fp-art-requirement">
                    {included
                      ? savedSlots.includes(slot)
                        ? 'Enviada'
                        : 'Obrigatória pelo contrato'
                      : 'Não contratado · opcional'}
                  </span>
                </div>
                <p className="fp-art-spec">
                  Recomendado: {recommended.width} × {recommended.height} px ·{' '}
                  <span className="fp-art-ratio">
                    proporção {(recommended.width / recommended.height).toFixed(2)}:1
                  </span>
                </p>
                {included ? (
                  <>
                    <label
                      className="fp-art-drop"
                      htmlFor={`art-file-${slot}`}
                      onDragOver={(event) => event.preventDefault()}
                      onDrop={(event) => {
                        event.preventDefault();
                        choose(slot, event.dataTransfer.files?.[0] || null);
                      }}
                    >
                      <input
                        id={`art-file-${slot}`}
                        aria-label={`${artLabel(slot)}: escolher arquivo`}
                        aria-describedby={`art-help-${slot}`}
                        type="file"
                        accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                        onChange={(event) => choose(slot, event.target.files?.[0] || null)}
                      />
                      <span>
                        {arts[slot].file?.name ||
                          (arts[slot].preview
                            ? 'Arte pronta. Escolha outro arquivo para substituir.'
                            : 'Arraste a arte aqui ou escolha um arquivo')}
                      </span>
                    </label>
                    <label className="fp-art-url">
                      ou cole o link direto da imagem
                      <input
                        aria-label={`${artLabel(slot)}: link da imagem`}
                        aria-describedby={`art-link-help-${slot}`}
                        type="text"
                        inputMode="url"
                        placeholder="https://site.com/imagem.jpg"
                        value={arts[slot].imageUrl}
                        onChange={(event) => {
                          const value = event.target.value.trim();
                          const problem = value
                            ? pageLinkProblem(value) || linkProblem(value)
                            : null;
                          if (problem) {
                            setArt(slot, (current) => ({
                              ...current,
                              imageUrl: value,
                              error: `${artLabel(slot)}: ${problem}`,
                            }));
                          } else {
                            setArt(slot, (current) => ({
                              ...current,
                              file: null,
                              imageUrl: value,
                              preview: value,
                              size: '',
                              ratioMismatch: false,
                              ratioConfirmed: false,
                              error: '',
                            }));
                          }
                        }}
                      />
                    </label>
                  </>
                ) : (
                  <p className="fp-art-optional-copy">
                    Este espaço não está no contrato atual; não precisa enviar uma arte.
                  </p>
                )}
                <p className="fp-art-help" id={`art-help-${slot}`}>
                  Ao enviar arquivo: JPG, PNG ou WebP · até 2 MB · até 4000 px por lado.
                </p>
                {included ? (
                  <p className="fp-art-help" id={`art-link-help-${slot}`}>
                    No link direto: use HTTPS. A proporção é conferida quando a imagem carrega.
                  </p>
                ) : null}
                {arts[slot].size ? <p className="fp-art-size">{arts[slot].size}</p> : null}
                {arts[slot].ratioMismatch ? (
                  <label className="fp-art-confirm">
                    <input
                      id={`art-ratio-${slot}`}
                      type="checkbox"
                      checked={arts[slot].ratioConfirmed}
                      onChange={(event) =>
                        setArt(slot, (current) => ({
                          ...current,
                          ratioConfirmed: event.target.checked,
                        }))
                      }
                    />
                    A proporção difere da recomendada; confirmo que esta arte é para este espaço e
                    aceito o corte na prévia.
                  </label>
                ) : null}
                {arts[slot].error ? (
                  <p className="fp-field-error" role="alert">
                    {arts[slot].error}
                  </p>
                ) : null}
                {done && !arts[slot].error ? (
                  <p className="fp-art-status" role="status">
                    Arte pronta para salvar.
                  </p>
                ) : null}
              </section>
            );
          })}
        </div>
        <label className="fp-art-zoom">
          Enquadramento · {Math.round(zoom * 100)}%
          <input
            aria-label="Zoom"
            type="range"
            min="100"
            max="160"
            value={Math.round(zoom * 100)}
            onChange={(event) => {
              setZoom(Number(event.target.value) / 100);
              setMetadataDirty(true);
            }}
          />
        </label>
        <label>
          Link de destino
          <input
            id="art-link"
            aria-label="Link de destino"
            value={link}
            onChange={(event) => {
              setLink(event.target.value);
              setMetadataDirty(true);
              setLinkHint(pageLinkProblem(event.target.value) || '');
            }}
          />
        </label>
        <p className="fp-mkt-note">O mesmo link vale para as artes selecionadas.</p>
        {linkHint ? (
          <p className="fp-field-error" role="alert">
            {linkHint}
          </p>
        ) : null}
        <label>
          Texto alternativo
          <input
            id="art-alt"
            aria-label="Texto alternativo"
            value={alt}
            onChange={(event) => {
              setAlt(event.target.value);
              setMetadataDirty(true);
            }}
          />
        </label>
        {error ? (
          <p className="fp-field-error" role="alert">
            {error}
          </p>
        ) : null}
        <div className="fp-flow-actions">
          <Button type="button" variant="secondary" onClick={onBack}>
            Voltar
          </Button>
          <Button type="submit" disabled={saving}>
            {saving ? 'Salvando…' : 'Salvar artes e continuar'}
          </Button>
        </div>
      </form>
      <aside className="fp-art-preview">
        <h3>Prévia das artes</h3>
        <p className="fp-mkt-note">
          Arraste a imagem para ajustar o enquadramento. O ajuste vale para as duas prévias.
        </p>
        <div className="fp-phone" onPointerDown={drag}>
          <p>Olá</p>
          <SponsorStrip
            tipo="imagem"
            mediaUrl={arts.faixa.preview}
            alt={alt}
            href={link || 'https://exemplo.test'}
            frame={frame}
          />
          <p>Prévia da faixa</p>
        </div>
        <div className="fp-art-full-preview">
          <SponsorFullscreen
            tipo="imagem"
            mediaUrl={arts.tela_cheia.preview}
            alt={alt}
            href={link || 'https://exemplo.test'}
            frame={frame}
          />
          <p className="fp-mkt-note">Prévia da tela cheia (Free)</p>
        </div>
      </aside>
    </div>
  );
}
