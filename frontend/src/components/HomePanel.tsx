import { useState } from 'react';
import { usePrefersReducedMotion } from '../utils/usePrefersReducedMotion';
import { useDesktopLayout } from '../utils/useDesktopLayout';
import './home.css';
import { AppHeader } from './AppHeader';
import { AlertTriangle, ArrowDownLeft, ArrowRight, ChevronRight, Clock, Eye, EyeOff, Plus, Search, SquareSplitHorizontal, Undo2, UserPlus } from 'lucide-react';
import { HomeFull, HomeStrip, useHomeAds, type AdPlan } from './HomeAds';
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { activeDebtorLabel } from '../utils/ledgerPeriod';
import type { AttentionItem } from '../utils/attention';
import { AiAsk } from './AiAsk';
import { IconCircle } from './ui/IconCircle';
import { QuickAction } from './ui/QuickAction';

const HIDE_KEY = 'fiado_pro_hide_values';

type Point = { date: string; Offered: number; Received: number };

function ActivePoint({ cx, cy, index, value, payload, color, formatCurrency, count, upper, scaleMax, plotHeight }: {
  cx?: number; cy?: number; index?: number; value?: number; payload?: Point;
  color: string; formatCurrency: (value: number) => string; count: number; upper: boolean;
  scaleMax: number; plotHeight: number;
}) {
  if (cx == null || cy == null || value == null || !payload) return <g />;
  const verticalGap = Math.abs(payload.Offered - payload.Received) / scaleMax * plotHeight;
  const close = verticalGap < 20;
  const anchor = (index ?? 0) < 2 ? 'start' : (index ?? 0) >= count - 2 ? 'end' : 'middle';
  return <g className="fp-chart-active-point">
    <circle cx={cx} cy={cy} r={4} fill={color} />
    <text x={cx} y={cy - (close && upper ? 25 : 9)} textAnchor={anchor} fill={color}>{formatCurrency(value)}</text>
  </g>;
}

function Chart({
  data,
  daily,
  formatCurrency,
}: {
  data: Point[];
  daily: Point[];
  formatCurrency: (value: number) => string;
}) {
  const reducedMotion = usePrefersReducedMotion();
  const desktop = useDesktopLayout();
  const scaleMax = Math.max(1, ...data.flatMap((point) => [point.Offered, point.Received]));
  const plotHeight = 180 - 40 - 10;
  const [tooltipTrigger, setTooltipTrigger] = useState<'hover' | 'click'>(() =>
    typeof window !== 'undefined' && window.matchMedia?.('(hover: none)').matches ? 'click' : 'hover',
  );
  return (
    <>
      <p className="fp-legend fp-chart-legend">
        <span className="fp-chart-debt">Me devem</span>
        <span className="fp-chart-received">Recebi</span>
        <span>Por semana</span>
      </p>
      {data.length > 0 ? (
        <div
          className="fp-chart"
          role="region"
          aria-label="Evolução semanal dos lançamentos e recebimentos"
          onPointerDownCapture={(event) => setTooltipTrigger(event.pointerType === 'mouse' ? 'hover' : 'click')}
          onPointerMoveCapture={(event) => {
            if (event.pointerType === 'mouse') setTooltipTrigger('hover');
          }}
        >
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={data} margin={{ top: 40, right: 8, bottom: 10, left: 8 }} accessibilityLayer>
              <CartesianGrid vertical={false} stroke="var(--fp-line)" strokeDasharray="3 3" />
              <XAxis dataKey="date" hide />
              <YAxis hide domain={[0, scaleMax]} />
              <Tooltip
                trigger={tooltipTrigger}
                isAnimationActive={!reducedMotion}
                cursor={{ stroke: 'var(--fp-muted)', strokeDasharray: '4 4' }}
                content={({ active, payload }) => {
                  const point: Point | undefined = payload?.[0]?.payload;
                  if (!active || !point) return null;
                  return (
                    <div className="fp-chart-tooltip">{point.date}</div>
                  );
                }}
              />
              <Line type="monotoneX" dataKey="Offered" name="Me devem" stroke="var(--fp-debt)" strokeWidth={2.5} dot={data.length === 1} activeDot={(props) => <ActivePoint {...props} color="var(--fp-debt)" formatCurrency={formatCurrency} count={data.length} upper={props.payload.Offered >= props.payload.Received} scaleMax={scaleMax} plotHeight={plotHeight} />} isAnimationActive={!reducedMotion && !desktop} animationDuration={500} />
              <Line type="monotoneX" dataKey="Received" name="Recebi" stroke="var(--fp-received)" strokeWidth={2.5} dot={data.length === 1} activeDot={(props) => <ActivePoint {...props} color="var(--fp-received)" formatCurrency={formatCurrency} count={data.length} upper={props.payload.Received > props.payload.Offered} scaleMax={scaleMax} plotHeight={plotHeight} />} isAnimationActive={!reducedMotion && !desktop} animationDuration={500} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      ) : <p className="fp-legend">Sem lançamentos para exibir.</p>}
      <details>
        <summary className="fp-text-link">Ver valores por dia</summary>
        <table className="fp-table">
          <thead><tr><th>Data</th><th>Me devem</th><th>Recebi</th></tr></thead>
          <tbody>{daily.map((point) => <tr key={point.date}><td>{point.date}</td><td>{formatCurrency(point.Offered)}</td><td>{formatCurrency(point.Received)}</td></tr>)}</tbody>
        </table>
      </details>
    </>
  );
}

export function HomePanel({
  showHeader = true,
  userName,
  initial,
  formatCurrency,
  receivable,
  receivedTotal = 0,
  overdue,
  activeDebtors,
  onNewDebt,
  onReceive,
  onSplit,
  onNewCustomer,
  onReceivable,
  onReceived,
  onOverdue,
  onStatement,
  onOpenCustomer,
  onSeeAll,
  onAvatar,
  onLanguage,
  notificationCount,
  onNotifications,
  language = 'pt-BR',
  isPro = false,
  adPlan,
  flowOpen = false,
  canUpgrade = false,
  onUpgrade,
  attention = [],
  monthLabel = '',
  launched = 0,
  received = 0,
  stillToReceive = 0,
  evolution = [],
  dailyEvolution = [],
}: {
  showHeader?: boolean;
  userName?: string;
  initial?: string;
  formatCurrency: (value: number) => string;
  receivable: number;
  /** Soma de PAYMENT confirmados (não é saldo a devolver). */
  receivedTotal?: number;
  overdue: number;
  overdueCustomers?: number;
  activeDebtors: number;
  onNewDebt: () => void;
  onReceive: () => void;
  onSplit: () => void;
  onNewCustomer: () => void;
  onReceivable?: () => void;
  onReceived?: () => void;
  onOverdue?: () => void;
  onStatement?: () => void;
  onOpenCustomer?: (id: string) => void;
  onSeeAll?: () => void;
  onAvatar?: () => void;
  onLanguage?: () => void;
  notificationCount?: number;
  onNotifications?: () => void;
  language?: 'pt-BR' | 'en';
  isPro?: boolean;
  adPlan?: AdPlan;
  flowOpen?: boolean;
  canUpgrade?: boolean;
  onUpgrade?: () => void;
  attention?: AttentionItem[];
  monthLabel?: string;
  launched?: number;
  received?: number;
  stillToReceive?: number;
  evolution?: Point[];
  dailyEvolution?: Point[];
}) {
  const [hidden, setHidden] = useState(() => {
    try {
      return localStorage.getItem(HIDE_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [asking, setAsking] = useState(false);
  const ads = useHomeAds(adPlan ?? (isPro ? 'pro' : 'free'), flowOpen);
  const money = (value: number) => (hidden ? '••••' : formatCurrency(value));
  const first = userName?.trim().split(/\s+/)[0] || 'olá';
  const balance = money(receivable);
  const currencyPrefix = balance.match(/^[^\d]+(?=\d)/)?.[0] ?? '';

  const toggle = () => {
    setHidden((current) => {
      const next = !current;
      try {
        localStorage.setItem(HIDE_KEY, next ? '1' : '0');
      } catch {
        /* o aparelho pode bloquear o armazenamento */
      }
      return next;
    });
  };

  const iconFor = (kind: AttentionItem['kind']) => {
    if (kind === 'overdue') return AlertTriangle;
    if (kind === 'dueSoon') return Clock;
    return Undo2;
  };

  return (
    <div className="fp-home">
      {showHeader && (
        <AppHeader
          initial={initial || first}
          language={language}
          notificationCount={notificationCount}
          onAvatar={onAvatar}
          onLanguage={onLanguage}
          onNotifications={onNotifications}
        />
      )}

      <div className={`fp-home-top${attention.length === 0 ? ' solo' : ''}`}>
        <div className="fp-home-left">
          <h1 className="fp-home-greeting">Olá, {first}</h1>
          <div className="fp-balance-grid">
            <button
              type="button"
              className="fp-eye"
              onClick={toggle}
              aria-label={hidden ? 'Mostrar valores' : 'Esconder valores'}
            >
              {hidden ? <EyeOff size={20} strokeWidth={1.5} /> : <Eye size={20} strokeWidth={1.5} />}
            </button>
            <button
              type="button"
              className="fp-balance-tile fp-home-total"
              onClick={onReceivable}
            >
              <span className="fp-home-balance-label">Me devem <ChevronRight size={14} strokeWidth={1.5} /></span>
              <strong className="fp-amt-debt">
                {currencyPrefix && <span className="fp-home-currency">{currencyPrefix}</span>}
                {balance.slice(currencyPrefix.length)}
              </strong>
              <span className="fp-debtors">{hidden ? '••••' : activeDebtorLabel(activeDebtors)}</span>
            </button>
            <button
              type="button"
              className="fp-balance-tile fp-home-received"
              onClick={onReceived}
            >
              <span className="fp-home-balance-label">Recebi <ChevronRight size={14} strokeWidth={1.5} /></span>
              <strong className="fp-amt-paid">{money(receivedTotal)}</strong>
            </button>
            <button
              type="button"
              className="fp-balance-tile"
              onClick={onOverdue}
            >
              <span className="fp-home-balance-label">Em atraso <ChevronRight size={14} strokeWidth={1.5} /></span>
              <strong className="danger">{money(overdue)}</strong>
            </button>
          </div>
          <div className="fp-shortcut-card">
            <div className="fp-shortcuts">
              <QuickAction icon={Plus} label="Me devem" tone="debt" onClick={onNewDebt} />
              <QuickAction icon={ArrowDownLeft} label="Recebi" tone="paid" onClick={onReceive} />
              <QuickAction icon={SquareSplitHorizontal} label="Dividir conta" onClick={onSplit} />
              <QuickAction icon={UserPlus} label="Novo cliente" onClick={onNewCustomer} />
            </div>
          </div>
          {asking ? (
            <AiAsk isPro={isPro} canUpgrade={canUpgrade} onUpgrade={onUpgrade ?? (() => undefined)} />
          ) : (
            <button type="button" className="fp-ask-line" onClick={() => setAsking(true)}>
              <Search size={17} strokeWidth={1.5} />
              <span>Pergunte à IA sobre suas contas</span>
              <ArrowRight size={16} strokeWidth={1.5} />
            </button>
          )}
        </div>

        {attention.length > 0 ? (
          <article className="fp-attention">
            <div className="fp-card-head">
              <h2>Precisa da sua atenção</h2>
              <button type="button" className="min-h-[44px] px-2" onClick={onSeeAll}>
                Ver tudo
              </button>
            </div>
            <div className="fp-home-attention-list">
              {attention.slice(0, 3).map((item) => (
                <button key={item.customerId} type="button" className="fp-attention-row" onClick={() => onOpenCustomer?.(item.customerId)}>
                  <IconCircle icon={iconFor(item.kind)} tone={item.kind === 'overdue' ? 'danger' : item.kind === 'dueSoon' ? 'warn' : 'ok'} />
                  <span className="fp-list-grow">
                    <strong>{item.name}</strong>
                    <span>{item.reason}</span>
                  </span>
                  <span className={`fp-list-amt ${item.kind === 'overdue' ? 'danger' : item.kind === 'refund' ? 'in' : ''}`}>{money(item.amount)}</span>
                  <ChevronRight size={16} strokeWidth={1.5} className="fp-chev" />
                </button>
              ))}
            </div>
          </article>
        ) : null}
      </div>

      {ads.creative ? (
        <div className="fp-sponsor-slot desk">
          <HomeStrip creative={ads.creative} quiet={ads.quiet} onHide={ads.hideStrip} />
        </div>
      ) : null}

      <div className="fp-home-bottom">
        <article className="fp-card fp-month">
          <div className="fp-card-head">
            <h2>
              <span className="fp-only-desk">Resumo de </span>
              {monthLabel}
            </h2>
            <button type="button" className="min-h-[44px] px-2" onClick={onStatement}>
              Ver extrato
            </button>
          </div>
          <div className="fp-month-nums">
            <div>
              <p>Falta receber</p>
              <strong>{money(stillToReceive)}</strong>
            </div>
            <div>
              <p>Recebi no mês</p>
              <strong className="fp-amt-paid">{money(received)}</strong>
            </div>
          </div>
          {!hidden && (
            <div className="fp-chart-mobile">
              <Chart data={evolution} daily={dailyEvolution} formatCurrency={formatCurrency} />
            </div>
          )}
          <div className="fp-month-fill">
            <div className="fp-month-nums">
              <div>
                <p>Me devem no mês</p>
                <strong className="fp-amt-debt">{money(launched)}</strong>
              </div>
              <div>
                <p>Em atraso</p>
                <strong className="danger">{money(overdue)}</strong>
              </div>
              <div>
                <p>Devedores</p>
                <strong>{hidden ? '••••' : activeDebtorLabel(activeDebtors)}</strong>
              </div>
            </div>
            {!hidden && (
              <div>
                <p className="fp-legend">Recebi sobre Me devem</p>
                <div className="fp-progress" role="img" aria-label="Recebi sobre Me devem">
                  <span
                    style={{
                      width: `${launched > 0 ? Math.min(100, (received / launched) * 100) : 0}%`,
                    }}
                  />
                </div>
              </div>
            )}
          </div>
        </article>
        {!hidden && (
          <article className="fp-card fp-chart-desk">
            <div className="fp-card-head">
              <h2>Evolução</h2>
            </div>
            <Chart data={evolution} daily={dailyEvolution} formatCurrency={formatCurrency} />
          </article>
        )}
      </div>

      {ads.creative ? (
        <div className="fp-sponsor-slot mob">
          <HomeStrip creative={ads.creative} quiet={ads.quiet} onHide={ads.hideStrip} />
        </div>
      ) : null}
      {ads.full ? <HomeFull creative={ads.full} onClose={ads.dismissFull} onHide={ads.hideFull} /> : null}
    </div>
  );
}
