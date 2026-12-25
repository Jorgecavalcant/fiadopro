import { afterEach, describe, expect, it, vi } from 'vitest';

const { queryMock } = vi.hoisted(() => ({ queryMock: vi.fn() }));
vi.mock('../config/database.js', () => ({ query: queryMock }));

import { loadAdminOverview } from './adminOverview.js';

afterEach(() => {
  queryMock.mockReset();
});

describe('loadAdminOverview MRR decimal', () => {
  it.each(['7', '30'] as const)('preserva preços decimais no preset %s', async (preset) => {
    queryMock.mockImplementation(async (sql: string) => {
      if (sql.includes('FROM subscriptions s')) {
        expect(sql).toContain('$2::numeric');
        expect(sql).toContain('$4::numeric');
        expect(sql).toContain('ELSE 0::numeric');
        expect(sql).toContain('0::numeric)::float8 AS mrr');
        return { rows: [{ mrr: 17.96 + 27.96, active_subscribers: 2 }] };
      }
      return { rows: [{ total: 0 }] };
    });
    const result = await loadAdminOverview({ preset }, new Date('2026-04-30T12:00:00Z'));
    const billing = queryMock.mock.calls.find(([sql]) => String(sql).includes('FROM subscriptions s'));
    expect(billing?.[1]?.[1]).toBe(17.96);
    expect(billing?.[1]?.[3]).toBe(27.96);
    expect(result.mrr).toBe(45.92);
  });
});
