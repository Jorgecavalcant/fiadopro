import type { KeyboardEvent, MutableRefObject } from 'react';
import clientes from './assets/clientes.webp';
import devem from './assets/devem.webp';
import pix from './assets/pix.webp';

export type DemoTab = 'clientes' | 'devem' | 'pix';

const previewScreens = [
  {
    id: 'clientes',
    label: 'Clientes',
    image: clientes,
    description:
      'Lista de clientes do Fiado Pro, com busca, filtros e R$ 438,00 a receber no exemplo.',
    icon: (
      <>
        <circle cx="9" cy="8" r="3" />
        <path d="M3 20v-2a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v2M16 5a3 3 0 0 1 0 6m4 9v-2a4 4 0 0 0-3-4" />
      </>
    ),
  },
  {
    id: 'devem',
    label: 'Me devem',
    image: devem,
    description: 'Tela Me devem, com o total a receber e a lista de clientes com saldo em aberto.',
    icon: (
      <>
        <rect x="4" y="3" width="16" height="18" rx="3" />
        <path d="M8 8h8m-8 4h8m-8 4h4" />
      </>
    ),
  },
  {
    id: 'pix',
    label: 'Pix',
    image: pix,
    description:
      'Tela de cobrança Pix de R$ 86,00, com QR Code fictício, Pix copia e cola, compartilhamento pelo WhatsApp e confirmação manual.',
    icon: (
      <>
        <path d="m10 3-7 7a2.8 2.8 0 0 0 0 4l7 7a2.8 2.8 0 0 0 4 0l7-7a2.8 2.8 0 0 0 0-4l-7-7a2.8 2.8 0 0 0-4 0Z" />
        <path d="M4 8.5h2.5a2 2 0 0 1 1.4.6l3 3a1.6 1.6 0 0 0 2.2 0l3-3a2 2 0 0 1 1.4-.6H20M4 15.5h2.5a2 2 0 0 0 1.4-.6l3-3a1.6 1.6 0 0 1 2.2 0l3 3a2 2 0 0 0 1.4.6H20" />
      </>
    ),
  },
] as const;

export function LandingDemo({
  selected,
  onSelect,
  tabRefs,
}: {
  selected: DemoTab;
  onSelect: (tab: DemoTab) => void;
  tabRefs: MutableRefObject<Partial<Record<DemoTab, HTMLButtonElement>>>;
}) {
  function handleKey(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const last = previewScreens.length - 1;
    const destinations: Partial<Record<string, number>> = {
      ArrowRight: (index + 1) % previewScreens.length,
      ArrowLeft: (index + last) % previewScreens.length,
      Home: 0,
      End: last,
    };
    const destination = destinations[event.key];
    if (destination === undefined) return;

    event.preventDefault();
    const { id } = previewScreens[destination];
    onSelect(id);
    tabRefs.current[id]?.focus();
  }

  return (
    <figure
      className="hero-art"
      id="demo"
      aria-label="Prévia do Fiado Pro"
      aria-describedby="demo-note"
    >
      <div className="demo-dock" role="tablist" aria-label="Telas do Fiado Pro">
        {previewScreens.map(({ id, label, icon }, index) => (
          <button
            key={id}
            ref={(node) => {
              if (node) tabRefs.current[id] = node;
              else delete tabRefs.current[id];
            }}
            type="button"
            id={`tab-${id}`}
            role="tab"
            aria-controls={`view-${id}`}
            aria-selected={selected === id}
            tabIndex={selected === id ? 0 : -1}
            onClick={() => onSelect(id)}
            onKeyDown={(event) => handleKey(event, index)}
          >
            <svg
              className="icon"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.65"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              {icon}
            </svg>
            {label}
          </button>
        ))}
      </div>
      <div className="phone-stage">
        <div className="phone phone-rear" aria-hidden="true">
          <img
            src={selected === 'devem' ? clientes : devem}
            width={390}
            height={780}
            alt=""
            decoding="async"
          />
        </div>
        <div className="phone phone-front">
          {previewScreens.map(({ id, image, description }) => (
            <div
              key={id}
              id={`view-${id}`}
              role="tabpanel"
              aria-labelledby={`tab-${id}`}
              tabIndex={0}
              hidden={selected !== id}
            >
              <img
                src={image}
                width={390}
                height={780}
                alt={description}
                decoding="async"
                loading={id === 'clientes' || selected === id ? 'eager' : 'lazy'}
                fetchPriority={id === 'clientes' ? 'high' : 'auto'}
              />
            </div>
          ))}
        </div>
      </div>
      <figcaption className="demo-note" id="demo-note">
        Capturas do app com dados fictícios
      </figcaption>
    </figure>
  );
}
