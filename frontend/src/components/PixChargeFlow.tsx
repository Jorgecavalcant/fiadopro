import { useEffect, useMemo, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { Capacitor } from '@capacitor/core';
import { Browser } from '@capacitor/browser';
import { Share } from '@capacitor/share';
import { ArrowLeft, Check, Copy, ExternalLink, QrCode, ShieldAlert, X } from 'lucide-react';
import type { Customer, Transaction, User } from '../types';
import { getPixSettings } from '../services/pix';
import { buildPixPayload, buildPixWhatsAppMessage, pixTxidFromChargeId, type PixSettings } from '../utils/pix';
import { getStablePixChargeId, remainingDebtCents } from '../utils/pixCharge';
import { encodePixQr, pixQrQuietZonePx } from '../utils/pixQr';
import { buildWhatsAppUrl } from '../utils/credit';
import './pix.css';

const chargeStorageKey = (userId: string, customerId: string, debtId: string, cents: number) =>
  `fiadopro.pix-charge:${userId}:${customerId}:${debtId}:${cents}`;

export default function PixChargeFlow({
  user, customer, debt, transactions, onClose, onGoAccount, onReceive,
}: {
  user: User; customer: Customer; debt: Transaction; transactions: Transaction[];
  onClose: () => void; onGoAccount: () => void; onReceive: (id: string, cents: number, debt: Transaction, confirmExtra: boolean) => string | null;
}) {
  const [settings, setSettings] = useState<PixSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const [checked, setChecked] = useState(false);
  const [confirmExtra, setConfirmExtra] = useState(false);
  const [done, setDone] = useState(false);
  const [confirmStep, setConfirmStep] = useState(false);
  const dialogRef = useRef<HTMLElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const chargeRef = useRef<{ key: string; id: string }>({ key: '', id: '' });
  const reduceMotion = useReducedMotion();
  const cents = remainingDebtCents(debt, transactions);
  const amount = useMemo(() => (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }), [cents]);
  const chargeKey = chargeStorageKey(user.id, customer.id, debt.id, cents);
  const chargeId = useMemo(() => getStablePixChargeId(chargeRef, chargeKey, transactions), [chargeKey, transactions]);
  const txid = useMemo(() => pixTxidFromChargeId(chargeId), [chargeId]);
  const payload = useMemo(() => settings && cents > 0 ? buildPixPayload({ settings, amountCents: cents, txid }) : '', [settings, cents, txid]);
  const matrix = useMemo(() => payload ? encodePixQr(payload) : [], [payload]);

  useEffect(() => {
    let active = true;
    getPixSettings().then((value) => { if (active) setSettings(value); })
      .catch((cause) => { if (active) setError(cause instanceof Error ? cause.message : 'Não foi possível carregar a chave Pix.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    document.body.style.overflow = 'hidden';
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); onCloseRef.current(); return; }
      if (event.key !== 'Tab' || !dialogRef.current) return;
      const focusable = [...dialogRef.current.querySelectorAll<HTMLElement>('button:not(:disabled), a[href], input:not(:disabled), textarea:not(:disabled), select:not(:disabled), [tabindex]:not([tabindex="-1"])')];
      const first = focusable[0]; const last = focusable[focusable.length - 1];
      if (!first || !last) { event.preventDefault(); return; }
      if (event.shiftKey && (document.activeElement === first || !dialogRef.current.contains(document.activeElement))) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && (document.activeElement === last || !dialogRef.current.contains(document.activeElement))) { event.preventDefault(); first.focus(); }
    };
    const focusTimer = window.setTimeout(() => dialogRef.current?.querySelector<HTMLElement>('.fp-pix-close')?.focus(), 0);
    window.addEventListener('keydown', handleKeyDown);
    return () => { window.clearTimeout(focusTimer); document.body.style.overflow = previousOverflow; window.removeEventListener('keydown', handleKeyDown); if (previousFocus?.isConnected) previousFocus.focus(); };
  }, []);

  const retrySettings = async () => {
    setLoading(true); setError('');
    try { setSettings(await getPixSettings()); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Não foi possível carregar sua chave Pix.'); }
    finally { setLoading(false); }
  };

  const copyPayload = async () => {
    try {
      await navigator.clipboard.writeText(payload);
    } catch {
      const input = document.createElement('textarea');
      input.value = payload; input.setAttribute('readonly', ''); input.style.position = 'fixed'; input.style.opacity = '0';
      document.body.append(input); input.select();
      const copiedText = document.execCommand('copy'); input.remove();
      if (!copiedText) { setError('Não foi possível copiar. Selecione e copie o código abaixo.'); return; }
    }
    setCopied(true); window.setTimeout(() => setCopied(false), 1800);
  };

  const receive = () => {
    setError('');
    const result = onReceive(chargeId, cents, debt, confirmExtra);
    if (result === 'credit_confirmation_required' && !confirmExtra) {
      setError('Este valor ultrapassa o saldo geral em aberto. Confirme que verificou o crédito e deseja registrar mesmo assim.');
      return;
    }
    if (result) { setError(result); return; }
    setDone(true);
    try { localStorage.setItem(`${chargeStorageKey(user.id, customer.id, debt.id, cents)}:received`, '1'); } catch { /* the queued transaction remains the source of truth */ }
  };

  const whatsappUrl = buildWhatsAppUrl(customer.phone || '', buildPixWhatsAppMessage(customer.name, payload));

  return <motion.div className="fp-pix-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }} initial={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 12 }} transition={{ duration: reduceMotion ? 0.12 : 0.2, ease: 'easeOut' }}>
    <section ref={dialogRef} className="fp-pix-sheet" role="dialog" aria-modal="true" aria-labelledby="pix-charge-title" tabIndex={-1}>
      <header className="fp-pix-header">{confirmStep && !done ? <button className="fp-pix-back" type="button" onClick={() => { setConfirmStep(false); setError(''); }} aria-label="Voltar à cobrança Pix"><ArrowLeft size={20} /></button> : null}<div><p className="fp-pix-eyebrow">{customer.name}</p><h2 id="pix-charge-title">{done ? 'Recebimento registrado' : confirmStep ? 'Confirme no seu banco' : 'Cobrança Pix'}</h2></div><button className="fp-pix-close" type="button" aria-label="Fechar" onClick={onClose}><X size={20} /></button></header>
      {loading ? <p className="fp-pix-status" role="status">Carregando sua chave Pix…</p> : error && !settings ? <div className="fp-pix-empty"><p className="fp-pix-error" role="alert">{error}</p><button type="button" className="fp-pix-secondary" onClick={() => void retrySettings()}>Tentar novamente</button></div> : !settings ? <div className="fp-pix-empty"><p>Cadastre sua chave Pix para gerar esta cobrança.</p><button type="button" className="fp-pix-primary" onClick={onGoAccount}>Ir para Minha conta</button></div> : done ? <div className="fp-pix-success"><span><Check size={28} /></span><h3>Recebimento registrado</h3><p>O lançamento entrou em <strong>Recebi</strong> com a confirmação manual.</p><button type="button" className="fp-pix-primary" onClick={onClose}>Concluir</button></div> : cents <= 0 ? <p className="fp-pix-status">Esta dívida já está quitada.</p> : confirmStep ? <div className="fp-pix-content fp-pix-confirm">
        <div className="fp-pix-warning"><ShieldAlert size={19} /><p>Confirme somente se o crédito consta no extrato bancário. Comprovantes e mensagens podem ser falsos.</p></div>
        <dl className="fp-pix-details"><div><dt>Cliente</dt><dd>{customer.name}</dd></div><div><dt>Valor</dt><dd>{amount}</dd></div><div><dt>Forma</dt><dd>Pix</dd></div></dl>
        <label className="fp-pix-check"><input type="checkbox" checked={checked} onChange={(event) => setChecked(event.target.checked)} /><span>Conferi o crédito no extrato do meu banco.</span></label>
        {error && <p className="fp-pix-error" role="alert">{error}</p>}
        {error.startsWith('Este valor ultrapassa') && <label className="fp-pix-check"><input type="checkbox" checked={confirmExtra} onChange={(event) => setConfirmExtra(event.target.checked)} /><span>Entendo que o pagamento passa do saldo geral em aberto.</span></label>}
        <button type="button" className="fp-pix-primary fp-pix-receive" disabled={!checked || (error.startsWith('Este valor ultrapassa') && !confirmExtra)} onClick={receive}><Check size={18} />Registrar recebimento</button>
      </div> : <div className="fp-pix-content">
        <div className="fp-pix-summary"><span>Cobrança de {customer.name}</span><strong>{amount}</strong><small>{debt.description || 'Lançamento em aberto'}</small></div>
        <div className="fp-pix-qr-wrap" aria-label="QR Code Pix"><div className="fp-pix-qr" role="img" aria-label={`QR Code Pix para ${amount}`} style={{ gridTemplateColumns: `repeat(${matrix.length}, 1fr)`, padding: `${pixQrQuietZonePx(matrix.length, 144)}px` }}>{matrix.flatMap((row, y) => row.map((dark, x) => <i key={`${y}-${x}`} className={dark ? 'is-dark' : ''} />))}</div></div>
        <p className="fp-pix-receiver">Receba em <strong>{settings.receiverName}</strong> · {settings.receiverCity}</p>
        <p className="fp-pix-payload-label">Pix copia e cola</p><div className="fp-pix-code"><span tabIndex={0} aria-label="Código Pix copia e cola" onFocus={(event) => { const range = document.createRange(); range.selectNodeContents(event.currentTarget); window.getSelection()?.removeAllRanges(); window.getSelection()?.addRange(range); }}>{payload}</span><button type="button" onClick={() => void copyPayload()}><Copy size={16} />{copied ? 'Copiado' : 'Copiar'}</button></div>
        <a className="fp-pix-whatsapp" href={whatsappUrl} target="_blank" rel="noopener noreferrer" onClick={(event) => { if (Capacitor.isNativePlatform()) { event.preventDefault(); void Share.share({ title: 'Cobrança Pix', text: buildPixWhatsAppMessage(customer.name, payload), url: whatsappUrl, dialogTitle: 'Compartilhar cobrança Pix' }).catch(() => Browser.open({ url: whatsappUrl })); } }}><ExternalLink size={17} />Compartilhar pelo WhatsApp</a>
        <button type="button" className="fp-pix-primary" onClick={() => { setChecked(false); setConfirmStep(true); }}><Check size={18} />Já recebi</button>
        <small className="fp-pix-txid"><QrCode size={13} />Identificador {txid}</small>
      </div>}
      <div className="fp-pix-safe-area" aria-hidden="true" />
    </section>
  </motion.div>;
}
