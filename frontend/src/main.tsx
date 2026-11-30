import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import './index.css';
import App from './App';
import PrivacyPolicy from './pages/PrivacyPolicy';
import TermsOfService from './pages/TermsOfService';
import DeleteAccount from './pages/DeleteAccount';
import InviteSignup from './pages/InviteSignup';
import AppErrorBoundary from './components/AppErrorBoundary';
import { mountInstallPrompt, registerServiceWorker } from './pwa';

if (import.meta.env.PROD) {
  registerServiceWorker();
  mountInstallPrompt();
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AppErrorBoundary>
      <BrowserRouter>
        <Routes>
          <Route path="/privacidade" element={<PrivacyPolicy />} />
          <Route path="/termos" element={<TermsOfService />} />
          <Route path="/excluir-conta" element={<DeleteAccount />} />
          <Route path="/convite/:token" element={<InviteSignup />} />
          <Route path="*" element={<App />} />
        </Routes>
      </BrowserRouter>
    </AppErrorBoundary>
  </StrictMode>,
);
