import type { Application } from 'express';

export function parseTrustedProxyHops(value: string | undefined): number | null {
  if (!value || !/^\d+$/.test(value)) return null;
  const hops = Number(value);
  return Number.isSafeInteger(hops) && hops > 0 && hops <= 2 ? hops : null;
}

export function configureTrustedProxy(
  app: Pick<Application, 'set'>,
  value = process.env.TRUST_PROXY_HOPS,
): number | null {
  const hops = parseTrustedProxyHops(value);
  if (hops !== null) app.set('trust proxy', hops);
  return hops;
}
