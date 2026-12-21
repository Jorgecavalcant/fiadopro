import { useEffect, useRef, useState, type KeyboardEvent, type MouseEvent } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { motion, useReducedMotion } from 'motion/react';
import { LandingDemo, type DemoTab } from '../landing/LandingDemo';
import { LandingPricing } from '../landing/LandingPricing';
import pixScreen from '../landing/assets/pix.webp';
import '../landing/landing.css';

function LandingBrand() {
  return (
    <a className="brand" href="#inicio" aria-label="Fiado Pro — início">
      <span className="mark" aria-hidden="true">
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M19 7V4H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v3m0 4v3a1 1 0 0 1-1 1H5a2 2 0 0 1-2-2V6" />
          <path d="M21 12h-4a2 2 0 0 0 0 4h4a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1Z" />
        </svg>
      </span>
      Fiado Pro
    </a>
  );
}

export default function LandingPage() {
  const [selected, setSelected] = useState<DemoTab>('clientes');
  const tabRefs = useRef<Partial<Record<DemoTab, HTMLButtonElement>>>({});
  const menuRef = useRef<HTMLDetailsElement>(null);
  const reduceMotion = useReducedMotion();
  const { hash } = useLocation();

  useEffect(() => {
    // A direct link may load before the session check mounts its anchor.
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView();
  }, [hash]);

  function activateDemo(tab: DemoTab) {
    setSelected(tab);
    requestAnimationFrame(() => tabRefs.current[tab]?.focus({ preventScroll: true }));
  }

  function closeMenuOnLink(event: MouseEvent<HTMLDivElement>) {
    if (event.target instanceof Element && event.target.closest('a') && menuRef.current) {
      menuRef.current.open = false;
    }
  }

  function handleMenuKey(event: KeyboardEvent<HTMLDetailsElement>) {
    if (event.key !== 'Escape' || !event.currentTarget.open) return;
    event.currentTarget.open = false;
    event.currentTarget.querySelector('summary')?.focus();
  }

  return (
    <div className="fp-landing" data-testid="landing">
      <a className="skip" href="#top">
        Pular para o conteúdo
      </a>
      <header className="wrap header" id="inicio">
        <LandingBrand />
        <nav className="nav" aria-label="Navegação principal">
          <div className="desktop-links">
            <a href="#como-funciona">Como funciona</a>
            <a href="#recursos">Recursos</a>
            <a href="#precos">Preços</a>
            <a href="#duvidas">Dúvidas</a>
          </div>
          <details className="mobile-menu" ref={menuRef} onKeyDown={handleMenuKey}>
            <summary onClick={(event) => event.currentTarget.focus({ preventScroll: true })}>
              Menu
            </summary>
            <div className="mobile-links" onClick={closeMenuOnLink}>
              <a href="#como-funciona">Como funciona</a>
              <a href="#recursos">Recursos</a>
              <a href="#precos">Preços</a>
              <a href="#duvidas">Dúvidas</a>
            </div>
          </details>
          <Link className="login" to="/entrar">
            Entrar{' '}
            <svg className="direction" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <path
                d="M4 12 12 4m-6 0h6v6"
                stroke="currentColor"
                strokeWidth="1.3"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </Link>
        </nav>
      </header>
      <main id="top" tabIndex={-1}>
        <section className="wrap hero" aria-labelledby="hero-title">
          <div className="hero-copy">
            <h1 id="hero-title">
              Venda fiado. <span>Cobre com clareza.</span>
            </h1>
            <p className="intro">Anote compras, veja quem deve e cobre por Pix ou WhatsApp.</p>
            <div className="actions">
              <a className="button" href="#demo" onClick={() => activateDemo('clientes')}>
                Ver telas do app{' '}
                <svg className="direction" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                  <path
                    d="M4 4l8 8m0-6v6H6"
                    stroke="currentColor"
                    strokeWidth="1.3"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </a>
              <a className="text-link" href="#como-funciona">
                Como funciona
              </a>
            </div>
          </div>
          <LandingDemo selected={selected} onSelect={setSelected} tabRefs={tabRefs} />
        </section>
        <section className="section wrap" id="como-funciona">
          <h2 className="section-title">Do registro à cobrança.</h2>
          <ol className="steps" role="list">
            <li className="step">
              <div className="step-top">
                <span className="icon-disc">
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
                    <circle cx="9" cy="8" r="3" />
                    <path d="M3 20v-2a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v2M16 5a3 3 0 0 1 0 6m4 9v-2a4 4 0 0 0-3-4" />
                  </svg>
                </span>
                <span className="step-num" aria-hidden="true">
                  01
                </span>
              </div>
              <div>
                <h3>Cadastre</h3>
                <p>Adicione o cliente e guarde os dados de contato em um só lugar.</p>
              </div>
            </li>
            <li className="step">
              <div className="step-top">
                <span className="icon-disc">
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
                    <rect x="4" y="3" width="16" height="18" rx="3" />
                    <path d="M8 8h8m-8 4h8m-8 4h4" />
                  </svg>
                </span>
                <span className="step-num" aria-hidden="true">
                  02
                </span>
              </div>
              <div>
                <h3>Registre</h3>
                <p>Anote compras, parcelas e pagamentos para acompanhar cada saldo.</p>
              </div>
            </li>
            <li className="step">
              <div className="step-top">
                <span className="icon-disc">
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
                    <path d="m10 3-7 7a2.8 2.8 0 0 0 0 4l7 7a2.8 2.8 0 0 0 4 0l7-7a2.8 2.8 0 0 0 0-4l-7-7a2.8 2.8 0 0 0-4 0Z" />
                    <path d="M4 8.5h2.5a2 2 0 0 1 1.4.6l3 3a1.6 1.6 0 0 0 2.2 0l3-3a2 2 0 0 1 1.4-.6H20M4 15.5h2.5a2 2 0 0 0 1.4-.6l3-3a1.6 1.6 0 0 1 2.2 0l3 3a2 2 0 0 0 1.4.6H20" />
                  </svg>
                </span>
                <span className="step-num" aria-hidden="true">
                  03
                </span>
              </div>
              <div>
                <h3>Cobre</h3>
                <p>Compartilhe uma cobrança Pix ou envie um lembrete pelo WhatsApp.</p>
              </div>
            </li>
          </ol>
        </section>
        <section className="section wrap features" id="recursos">
          <div className="feature-layout">
            <div className="feature-heading">
              <h2 className="section-title">Da venda ao acerto.</h2>
              <article className="pix-card feature-row">
                <div className="pix-copy">
                  <span className="icon-disc">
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
                      <path d="m10 3-7 7a2.8 2.8 0 0 0 0 4l7 7a2.8 2.8 0 0 0 4 0l7-7a2.8 2.8 0 0 0 0-4l-7-7a2.8 2.8 0 0 0-4 0Z" />
                      <path d="M4 8.5h2.5a2 2 0 0 1 1.4.6l3 3a1.6 1.6 0 0 0 2.2 0l3-3a2 2 0 0 1 1.4-.6H20M4 15.5h2.5a2 2 0 0 0 1.4-.6l3-3a1.6 1.6 0 0 1 2.2 0l3 3a2 2 0 0 0 1.4.6H20" />
                    </svg>
                  </span>
                  <div>
                    <h3>Cobrança por Pix</h3>
                    <p>Gere o QR Code e confirme no app quando receber.</p>
                  </div>
                  <a className="pix-proof" href="#demo" onClick={() => activateDemo('pix')}>
                    Ver cobrança Pix{' '}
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
                      <path d="M5 12h14m-6-6 6 6-6 6" />
                    </svg>
                  </a>
                </div>
                <div className="pix-window" aria-hidden="true">
                  <img
                    src={pixScreen}
                    width={390}
                    height={780}
                    alt=""
                    loading="lazy"
                    decoding="async"
                  />
                </div>
              </article>
            </div>
            <motion.div
              className="feature-list"
              initial={false}
              whileInView={reduceMotion ? undefined : { opacity: [0.7, 1], y: [7, 0] }}
              viewport={{ once: true, amount: 0.15 }}
              transition={{ duration: 0.38, ease: [0.23, 1, 0.32, 1] }}
            >
              <article className="feature-row">
                <span className="icon-disc">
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
                    <rect x="4" y="3" width="16" height="18" rx="3" />
                    <path d="M8 8h8m-8 4h8m-8 4h4" />
                  </svg>
                </span>
                <div>
                  <h3>Fiado e parcelas</h3>
                  <p>Consulte saldos em aberto e registre pagamentos parciais.</p>
                </div>
              </article>
              <article className="feature-row">
                <span className="icon-disc">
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
                    <path d="M20.8 11.5a8.8 8.8 0 0 1-8.8 8.8 9 9 0 0 1-4.2-1L3 21l1.6-4.6a8.8 8.8 0 1 1 16.2-4.9Z" />
                    <path d="M8 11.5h8" />
                  </svg>
                </span>
                <div>
                  <h3>Lembrete no WhatsApp</h3>
                  <p>Envie ao cliente uma mensagem de cobrança pronta para compartilhar.</p>
                </div>
              </article>
              <article className="feature-row">
                <span className="icon-disc">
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
                    <path d="M12 21v-8m0 2-6-6V5m6 10 6-6V5M3 8l3-3 3 3m6 0 3-3 3 3" />
                  </svg>
                </span>
                <div>
                  <h3>Divisão de conta</h3>
                  <p>Divida igualmente ou por consumo e veja quanto cabe a cada pessoa.</p>
                </div>
              </article>
            </motion.div>
          </div>
        </section>
        <section className="section wrap audience" id="para-quem">
          <div>
            <h2 className="section-title">Para quem vende fiado.</h2>
            <p className="section-intro">
              Acompanhe vendas e acertos no balcão ou no trabalho por conta própria.
            </p>
          </div>
          <div className="audience-list">
            <article className="audience-item">
              <span className="icon-disc">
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
                  <path d="M4 11v9h16v-9M3 9l2-5h14l2 5v1a2.5 2.5 0 0 1-4.5 1.5 2.5 2.5 0 0 1-4.5 0 2.5 2.5 0 0 1-4.5 0A2.5 2.5 0 0 1 3 10V9Zm7 11v-5h4v5" />
                </svg>
              </span>
              <h3>Mercadinhos</h3>
              <p>Confira quanto falta receber de cada cliente.</p>
            </article>
            <article className="audience-item">
              <span className="icon-disc">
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
                  <path d="M20 9c0-3.8-3.6-6-8-6S4 5.2 4 9c0 1.5.8 2.7 2 3.4V19a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2v-6.6c1.2-.7 2-1.9 2-3.4Z" />
                  <path d="M9 8h6" />
                </svg>
              </span>
              <h3>Padarias</h3>
              <p>Anote as compras de quem passa todo dia.</p>
            </article>
            <article className="audience-item">
              <span className="icon-disc">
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
                  <circle cx="6" cy="6" r="3" />
                  <circle cx="6" cy="18" r="3" />
                  <path d="M8.2 8.2 21 21M8.2 15.8 21 3" />
                </svg>
              </span>
              <h3>Salões</h3>
              <p>Acompanhe serviços que serão pagos depois.</p>
            </article>
            <article className="audience-item">
              <span className="icon-disc">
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
                  <rect x="3" y="7" width="18" height="13" rx="2" />
                  <path d="M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2m-12 6a22 22 0 0 0 18 0m-9 0v3" />
                </svg>
              </span>
              <h3>Autônomos</h3>
              <p>Organize o que tem a receber por serviço.</p>
            </article>
          </div>
        </section>
        <div className="section wrap information">
          <LandingPricing />
          <section id="duvidas">
            <h2 className="section-title">Dúvidas frequentes.</h2>
            <div className="faq-list">
              <details>
                <summary>
                  O Fiado Pro recebe o pagamento por mim?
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
                    <path d="m6 9 6 6 6-6" />
                  </svg>
                </summary>
                <p>
                  Não. O app ajuda a organizar o saldo e compartilhar os dados de cobrança. O
                  pagamento acontece pelo meio escolhido por você, e a confirmação é manual.
                </p>
              </details>
              <details>
                <summary>
                  Como funciona a cobrança por Pix?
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
                    <path d="m6 9 6 6 6-6" />
                  </svg>
                </summary>
                <p>
                  Gere a cobrança no app e compartilhe o QR ou o Pix copia e cola com o cliente.
                  Após conferir o pagamento, marque “Já recebi”.
                </p>
              </details>
              <details>
                <summary>
                  Posso registrar pagamentos em parcelas?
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
                    <path d="m6 9 6 6 6-6" />
                  </svg>
                </summary>
                <p>
                  Sim. Você pode acompanhar compras e pagamentos parciais para manter o saldo
                  atualizado.
                </p>
              </details>
              <details>
                <summary>
                  Como funciona a divisão de conta?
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
                    <path d="m6 9 6 6 6-6" />
                  </svg>
                </summary>
                <p>
                  Informe o valor e escolha uma divisão igualitária ou por consumo para visualizar
                  quanto cabe a cada pessoa.
                </p>
              </details>
            </div>
          </section>
        </div>
        <section className="section wrap closing">
          <h2 className="section-title">Seu fiado em ordem.</h2>
          <Link className="button" to="/entrar">
            Acessar o Fiado Pro{' '}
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
              <path d="M5 12h14m-6-6 6 6-6 6" />
            </svg>
          </Link>
        </section>
      </main>
      <footer className="footer wrap">
        <div className="footer-inner">
          <LandingBrand />
          <nav className="footer-main" aria-label="Links do rodapé">
            <div className="foot-col">
              <h2>Produto</h2>
              <a href="#como-funciona">Como funciona</a>
              <a href="#recursos">Recursos</a>
              <a href="#precos">Preços</a>
            </div>
            <div className="foot-col">
              <h2>Ajuda</h2>
              <a href="#duvidas">Dúvidas frequentes</a>
              <Link to="/entrar">Entrar no Fiado Pro</Link>
            </div>
            <div className="foot-col">
              <h2>Informações</h2>
              <Link to="/termos">Termos de uso</Link>
              <Link to="/privacidade">Privacidade</Link>
            </div>
          </nav>
        </div>
        <p className="copyright">© 2026 Fiado Pro</p>
      </footer>
    </div>
  );
}
