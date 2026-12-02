import { useEffect, useRef, useState } from 'react';
import { isValidCnpj } from '../utils/documents';
export type CompanyLookup = { razaoSocial: string; nomeFantasia: string; endereco: { cep: string; rua: string; numero: string; complemento: string; bairro: string; cidade: string; uf: string }; cnae: string; atividade: string; socios: { nome: string }[] };
export type CnpjLookupState = 'idle' | 'loading' | 'filled' | 'not_found' | 'error' | 'manual';
const API_URL = import.meta.env.VITE_API_URL || 'https://www.fiadopro.com.br/api';
export function useCnpjLookup(cnpj: string) {
  const active = useRef<AbortController | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<CnpjLookupState>('idle');
  const [company, setCompany] = useState<CompanyLookup | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    active.current = controller;
    let current = true;
    setCompany(null);
    if (!isValidCnpj(cnpj)) { setState('idle'); return () => { current = false; controller.abort(); }; }
    if (/[A-Za-z]/.test(cnpj)) { setState('manual'); return () => { current = false; controller.abort(); }; }
    setState('loading');
    void fetch(`${API_URL}/cnpj-lookup`, { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ cnpj: cnpj.replace(/\D/g, '') }), signal: controller.signal })
      .then(async response => { if (!current || controller.signal.aborted) return; if (response.status === 404) { setState('not_found'); return; } if (!response.ok) { setState('error'); return; } const data = await response.json(); if (current && !controller.signal.aborted) { setCompany(data.company); setState('filled'); } })
      .catch(() => { if (current && !controller.signal.aborted) setState('error'); });
    return () => { current = false; controller.abort(); };
  }, [cnpj, attempt]);
  return { state, company, retry: () => setAttempt(n => n + 1), useManual: () => { active.current?.abort(); setCompany(null); setState('manual'); } };
}
