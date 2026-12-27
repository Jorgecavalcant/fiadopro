import { Router } from 'express';
import { createHash } from 'node:crypto';
import { requireAuth, AuthRequest } from '../middleware/auth.js';
import { validCnpj } from '../domain/registrationData.js';

const router = Router();
const cache = new Map<string, { expires: number; value: CompanyLookup }>();
const limits = new Map<string, { until: number; count: number }>();
type CompanyLookup = { razaoSocial: string; nomeFantasia: string; endereco: { cep: string; rua: string; numero: string; complemento: string; bairro: string; cidade: string; uf: string }; cnae: string; atividade: string; socios: { nome: string }[] };
const str = (v: unknown): string => typeof v === 'string' || typeof v === 'number' ? String(v).slice(0, 255) : '';
const record = (value: unknown): Record<string, unknown> => value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
function normalize(data: Record<string, unknown>, fallback: boolean): CompanyLookup {
  const atividade = fallback && Array.isArray(data.atividade_principal) ? record(data.atividade_principal[0]) : {};
  const socios = fallback ? data.qsa : data.qsa;
  return {
    razaoSocial: str(fallback ? data.nome : data.razao_social), nomeFantasia: str(fallback ? data.fantasia : data.nome_fantasia),
    endereco: { cep: str(data.cep), rua: str(data.logradouro), numero: str(data.numero), complemento: str(data.complemento), bairro: str(data.bairro), cidade: str(data.municipio), uf: str(data.uf) },
    cnae: str(fallback ? atividade?.code : data.cnae_fiscal), atividade: str(fallback ? atividade?.text : data.cnae_fiscal_descricao),
    socios: Array.isArray(socios) ? socios.slice(0, 30).map((value: unknown) => { const s = record(value); return { nome: str(fallback ? s.nome : s.nome_socio) }; }).filter((s: { nome: string }) => s.nome) : [],
  };
}
function normalizeCnpja(data: Record<string, unknown>): CompanyLookup {
  const address = record(data.address);
  const activity = record(data.primaryActivity);
  const company = record(data.company);
  const members = company.partners;
  return { razaoSocial: str(company.legalName), nomeFantasia: str(data.tradeName),
    endereco: { cep: str(address.postalCode), rua: str(address.street), numero: str(address.number), complemento: str(address.details), bairro: str(address.district), cidade: str(address.city), uf: str(address.state) },
    cnae: str(activity.code ?? activity.id), atividade: str(activity.description ?? activity.text ?? activity.label), socios: Array.isArray(members) ? members.slice(0, 30).map((value: unknown) => { const m = record(value); return { nome: str(record(m.person).legalName ?? m.name) }; }).filter((m: { nome: string }) => m.nome) : [] };
}
// Public provider quota is shared by all users within this process.
const providerLast = new Map<string, number>();
router.post('/', requireAuth, async (req: AuthRequest, res) => {
  res.set('Cache-Control', 'no-store');
  const now = Date.now();
  for (const [key, entry] of limits) if (entry.until <= now) limits.delete(key);
  const user = req.user!.sub;
  if (!limits.has(user) && limits.size >= 10000) return res.status(429).json({ error: 'Limite temporário de consultas.' });
  const limit = limits.get(user) ?? { until: now + 60_000, count: 0 };
  limits.set(user, limit);
  if (++limit.count > 20) return res.status(429).json({ error: 'Limite temporário de consultas.' });
  let cnpj: string;
  try {
    if (typeof req.body?.cnpj !== 'string' || !validCnpj(req.body.cnpj)) throw new Error();
    cnpj = req.body.cnpj.toUpperCase().replace(/[./-]/g, '');
  } catch { return res.status(400).json({ error: 'Confira o CNPJ.' }); }
  const key = createHash('sha256').update(cnpj).digest('hex');
  for (const [k, entry] of cache) if (entry.expires <= now) cache.delete(k);
  const hit = cache.get(key);
  if (hit) return res.json({ company: hit.value });
  let notFound = 0;
  let attempted = 0;
  const providers = [
    { name: 'brasil', url: `https://brasilapi.com.br/api/cnpj/v1/${cnpj}`, interval: 250, kind: 'brasil' },
    { name: 'cnpja', url: `https://api.cnpja.com/v2/establishments/${cnpj}`, interval: 60_000, kind: 'cnpja' },
    ...(/^\d+$/.test(cnpj) ? [{ name: 'receita', url: `https://www.receitaws.com.br/v1/cnpj/${cnpj}`, interval: 20_000, kind: 'receita' }] : []),
  ];
  for (const provider of providers) {
    const time = Date.now();
    if (time - (providerLast.get(provider.name) ?? 0) < provider.interval) continue;
    providerLast.set(provider.name, time);
    attempted++;
    try {
      const response = await fetch(provider.url, { signal: AbortSignal.timeout(5000), redirect: 'error' });
      if (response.status === 404) { notFound++; continue; }
      if (!response.ok) continue;
      const data = await response.json() as Record<string, unknown>;
      if (data.status === 'ERROR') { notFound++; continue; }
      const company = provider.kind === 'cnpja' ? normalizeCnpja(data) : normalize(data, provider.kind === 'receita');
      if (!company.razaoSocial) continue;
      if (cache.size >= 100) cache.delete(cache.keys().next().value!);
      cache.set(key, { value: company, expires: Date.now() + 5 * 60_000 });
      return res.json({ company });
    } catch { /* Nunca registrar dados de terceiros. */ }
  }
  const missing = attempted > 0 && attempted === providers.length && notFound === attempted;
  return res.status(missing ? 404 : 503).json({ error: missing ? 'Empresa não encontrada.' : 'Consulta indisponível. Preencha manualmente.' });
});
export default router;
