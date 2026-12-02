import { Router } from 'express';
import { createHash } from 'node:crypto';
import { requireAuth, AuthRequest } from '../middleware/auth.js';
import { cnpjDigits } from '../domain/sponsorParty.js';

const router = Router();
const cache = new Map<string, { expires: number; value: CompanyLookup }>();
const limits = new Map<string, { until: number; count: number }>();
type CompanyLookup = { razaoSocial: string; nomeFantasia: string; endereco: { cep: string; rua: string; numero: string; complemento: string; bairro: string; cidade: string; uf: string }; cnae: string; atividade: string; socios: { nome: string }[] };
const str = (v: unknown): string => typeof v === 'string' || typeof v === 'number' ? String(v).slice(0, 255) : '';
function normalize(data: Record<string, any>, fallback: boolean): CompanyLookup {
  const atividade = fallback ? data.atividade_principal?.[0] : undefined;
  const socios = fallback ? data.qsa : data.qsa;
  return {
    razaoSocial: str(fallback ? data.nome : data.razao_social), nomeFantasia: str(fallback ? data.fantasia : data.nome_fantasia),
    endereco: { cep: str(data.cep), rua: str(data.logradouro), numero: str(data.numero), complemento: str(data.complemento), bairro: str(data.bairro), cidade: str(data.municipio), uf: str(data.uf) },
    cnae: str(fallback ? atividade?.code : data.cnae_fiscal), atividade: str(fallback ? atividade?.text : data.cnae_fiscal_descricao),
    socios: Array.isArray(socios) ? socios.slice(0, 30).map((s: Record<string, unknown>) => ({ nome: str(fallback ? s.nome : s.nome_socio) })).filter((s: { nome: string }) => s.nome) : [],
  };
}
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
    if (typeof req.body?.cnpj !== 'string' || !/^(?:\d{14}|\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2})$/.test(req.body.cnpj)) throw new Error();
    cnpj = cnpjDigits(req.body.cnpj);
  } catch { return res.status(400).json({ error: 'Confira o CNPJ.' }); }
  const key = createHash('sha256').update(cnpj).digest('hex');
  for (const [k, entry] of cache) if (entry.expires <= now) cache.delete(k);
  const hit = cache.get(key);
  if (hit) return res.json({ company: hit.value });
  let notFound = 0;
  for (const [url, fallback] of [[`https://brasilapi.com.br/api/cnpj/v1/${cnpj}`, false], [`https://www.receitaws.com.br/v1/cnpj/${cnpj}`, true]] as const) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(5000), redirect: 'error' });
      if (response.status === 404) { notFound++; continue; }
      if (!response.ok) continue;
      const data = await response.json() as Record<string, any>;
      if (data.status === 'ERROR') { notFound++; continue; }
      const company = normalize(data, fallback);
      if (!company.razaoSocial) continue;
      if (cache.size >= 100) cache.delete(cache.keys().next().value!);
      cache.set(key, { value: company, expires: Date.now() + 5 * 60_000 });
      return res.json({ company });
    } catch { /* Tentativa seguinte; nunca registrar dados de terceiros. */ }
  }
  return res.status(notFound === 2 ? 404 : 503).json({ error: notFound === 2 ? 'Empresa não encontrada.' : 'Consulta indisponível. Preencha manualmente.' });
});
export default router;
