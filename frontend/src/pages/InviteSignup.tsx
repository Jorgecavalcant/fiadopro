import { useEffect, useRef, useState } from 'react';
import type { Dispatch, SetStateAction } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Check, TriangleAlert, Home, Users, List, MoreHorizontal } from 'lucide-react';
import '../components/CustomerInvite.css';

const API_URL = import.meta.env.VITE_API_URL || 'https://www.fiadopro.com.br/api';
const GOOGLE_CLIENT_ID = '488168583801-r8pvtmis98qq12bonh2h1pkrp0rmt2v5.apps.googleusercontent.com';
type InviteState = {
  status: 'loading' | 'valid' | 'expired' | 'used' | 'invalid' | 'success';
  message?: string;
  recipientSummary?: string;
  expiresAt?: string;
};

interface GoogleIdApi {
  initialize(options: {
    client_id: string;
    callback: (response: { credential: string }) => void;
  }): void;
  prompt(): void;
}
declare global {
  interface Window {
    google?: { accounts: { id: GoogleIdApi } };
  }
}

async function consumeInvite(
  token: string,
  idToken: string,
  setState: Dispatch<SetStateAction<InviteState>>,
  setError: Dispatch<SetStateAction<string>>,
) {
  setError('');
  try {
    const response = await fetch(`${API_URL}/public/invites/${encodeURIComponent(token)}/consume`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idToken, consent: true }),
    });
    const data = await response.json();
    if (!response.ok) {
      if (response.status === 410) setState({ status: 'expired', message: data.error?.message });
      else if (response.status === 409 && data.error?.code === 'INVITE_ALREADY_USED')
        setState({ status: 'used', message: data.error?.message });
      else setError(data.error?.message || 'Não foi possível concluir o cadastro.');
      return;
    }
    setState({ status: 'success' });
    window.setTimeout(() => {
      window.location.assign('/');
    }, 1800);
  } catch {
    setError('Não foi possível concluir o cadastro. Tente novamente.');
  }
}

export default function InviteSignup() {
  const { token = '' } = useParams();
  const [state, setState] = useState<InviteState>({ status: 'loading' });
  const googleButton = useRef<HTMLButtonElement>(null);
  const consentRef = useRef(false);
  const [consented, setConsented] = useState(false);
  const [googleReady, setGoogleReady] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let alive = true;
    fetch(`${API_URL}/public/invites/${encodeURIComponent(token)}`, { credentials: 'omit' })
      .then(async (response) => {
        const data = await response.json();
        if (!alive) return;
        if (response.ok) setState({ status: 'valid', ...data });
        else if (response.status === 410)
          setState({ status: 'expired', message: data.error?.message });
        else if (response.status === 409)
          setState({ status: 'used', message: data.error?.message });
        else setState({ status: 'invalid', message: data.error?.message });
      })
      .catch(() => {
        if (alive)
          setState({
            status: 'invalid',
            message: 'Não foi possível verificar o convite. Tente novamente.',
          });
      });
    return () => {
      alive = false;
    };
  }, [token]);

  useEffect(() => {
    const button = googleButton.current;
    if (state.status !== 'valid' || !button) return;
    const render = () => {
      if (!window.google) return;
      window.google.accounts.id.initialize({
        client_id: GOOGLE_CLIENT_ID,
        callback: (response) => {
          if (!consentRef.current) {
            setError('Aceite os termos e a política de privacidade para continuar.');
            return;
          }
          void consumeInvite(token, response.credential, setState, setError);
        },
      });
      setGoogleReady(true);
    };
    if (window.google) render();
    else {
      const script = document.createElement('script');
      script.src = 'https://accounts.google.com/gsi/client';
      script.async = true;
      script.defer = true;
      script.onload = render;
      document.head.appendChild(script);
    }
  }, [state.status, token]);

  const copyLink = <Link to="/">Entrar</Link>;
  return (
    <main className="fp-invite-public">
      <aside className="fp-invite-desktop-side">
        <strong>Fiado Pro</strong>
        <nav aria-label="Navegação principal">
          <Link to="/">Início</Link>
          <Link to="/">Clientes</Link>
          <Link to="/">Extrato</Link>
          <Link to="/">Menu</Link>
        </nav>
      </aside>
      <header className="fp-invite-public-header">
        <strong>Fiado Pro</strong>
      </header>
      <section className="fp-invite-public-card" aria-live="polite">
        {state.status === 'loading' && <p>Verificando convite…</p>}
        {state.status === 'valid' && (
          <>
            <p className="fp-invite-crumb">Convite para o Fiado Pro</p>
            <h1>Crie sua conta e acesse o vínculo</h1>
            <p className="fp-invite-lead">
              Este convite foi feito para {state.recipientSummary}. O cadastro usa uma conta Google
              verificada com o e-mail convidado.
            </p>
            <p className="fp-invite-validity">
              Válido até{' '}
              {state.expiresAt
                ? new Intl.DateTimeFormat('pt-BR', {
                    dateStyle: 'short',
                    timeStyle: 'short',
                  }).format(new Date(state.expiresAt))
                : ''}{' '}
              · Uso único
            </p>
            <label className="fp-invite-consent">
              <input
                type="checkbox"
                checked={consented}
                onChange={(event) => {
                  consentRef.current = event.target.checked;
                  setConsented(event.target.checked);
                  setError('');
                }}
              />
              <span>
                Li e aceito os <Link to="/termos">Termos de Uso</Link> e a{' '}
                <Link to="/privacidade">Política de Privacidade</Link>.
              </span>
            </label>
            <button
              ref={googleButton}
              className="fp-invite-primary fp-invite-google"
              type="button"
              disabled={!googleReady}
              onClick={() => {
                if (!consentRef.current) {
                  setError('Aceite os termos e a política de privacidade para continuar.');
                  return;
                }
                window.google?.accounts.id.prompt();
              }}
            >
              {googleReady ? 'Continuar com Google' : 'Carregando Google…'}
            </button>
            {error && (
              <div className="fp-invite-error" role="alert">
                <p>{error}</p>
                <p>
                  Se você já tem uma conta, <Link to="/">entre no Fiado Pro</Link>.
                </p>
              </div>
            )}
            <p className="fp-invite-callout">
              O vínculo só será criado depois que o e-mail verificado corresponder ao convite.
              Nenhuma mensagem será enviada a você.
            </p>
          </>
        )}
        {(state.status === 'expired' || state.status === 'used' || state.status === 'invalid') && (
          <>
            <div className="fp-invite-warning-icon">
              <TriangleAlert size={22} />
            </div>
            <h1>
              {state.status === 'expired'
                ? 'Este convite expirou'
                : state.status === 'used'
                  ? 'Este convite já foi usado'
                  : 'Convite indisponível'}
            </h1>
            <p className="fp-invite-lead">
              {state.status === 'expired'
                ? 'O prazo de validade terminou.'
                : state.status === 'used'
                  ? 'Este convite não pode ser reutilizado.'
                  : 'Não foi possível validar este convite.'}
            </p>
            <p className="fp-invite-callout">
              Peça um novo convite a quem compartilhou este link. Se você já tem uma conta,{' '}
              {copyLink}.
            </p>
          </>
        )}
        {state.status === 'success' && (
          <>
            <div className="fp-invite-success-icon">
              <Check size={22} />
            </div>
            <h1>Conta criada e vínculo confirmado</h1>
            <p className="fp-invite-lead">Seu acesso à relação compartilhada está pronto.</p>
            <p className="fp-invite-callout">Abrindo o Fiado Pro…</p>
          </>
        )}
      </section>
      <nav className="fp-invite-mobile-nav" aria-label="Navegação principal">
        <span>
          <Home size={19} />
          <small>Início</small>
        </span>
        <span>
          <Users size={19} />
          <small>Clientes</small>
        </span>
        <span>
          <List size={19} />
          <small>Extrato</small>
        </span>
        <span>
          <MoreHorizontal size={19} />
          <small>Menu</small>
        </span>
      </nav>
    </main>
  );
}
