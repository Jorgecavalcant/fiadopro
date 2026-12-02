import { beforeEach, describe, expect, it, vi } from 'vitest';
import { clearStoredAuthArtifacts, fetchCurrentSession, getSessionGateState, LOGOUT_INTENT_KEY, logoutSession, markLogoutIntent } from './authSession';

function makeStorage(initial: Record<string, string> = {}) {
  const values = new Map(Object.entries(initial));
  return {
    get length() { return values.size; },
    key: (index: number) => [...values.keys()][index] ?? null,
    clear: () => { values.clear(); },
    removeItem: (key: string) => { values.delete(key); },
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { values.set(key, value); },
  } as Storage;
}

describe('auth session lifecycle', () => {
  let local: Storage;
  let session: Storage;

  beforeEach(() => {
    local = makeStorage({ fiado_token: 'legacy-token', auth_session: 'legacy-session', jwt: 'legacy-jwt', language: 'pt-BR' });
    session = makeStorage({ session_token: 'legacy-token', 'fp-admin-section': 'audit' });
    vi.stubGlobal('window', { localStorage: local, sessionStorage: session });
  });

  it('removes stored credentials from localStorage and sessionStorage', () => {
    clearStoredAuthArtifacts();

    expect(local.getItem('fiado_token')).toBeNull();
    expect(local.getItem('auth_session')).toBeNull();
    expect(local.getItem('jwt')).toBeNull();
    expect(session.getItem('session_token')).toBeNull();
    expect(local.getItem('language')).toBe('pt-BR');
    expect(session.getItem('fp-admin-section')).toBeNull();
  });

  it('expires the server cookie and a reload no longer restores the protected session', async () => {
    let cookieActive = true;
    const fetcher = vi.fn(async (input: RequestInfo | URL) => {
      if (String(input).endsWith('/auth/logout')) {
        cookieActive = false;
        return { ok: true, json: async () => ({ success: true }) } as Response;
      }
      return cookieActive
        ? { ok: true, json: async () => ({ success: true, user: { id: 'user-1' } }) } as Response
        : { ok: false, json: async () => ({ success: false }) } as Response;
    });

    await logoutSession(fetcher as typeof fetch);
    const sessionAfterReload = await fetchCurrentSession(fetcher as typeof fetch);

    expect(fetcher).toHaveBeenCalledWith(expect.stringMatching(/\/auth\/logout$/), expect.objectContaining({
      method: 'POST', credentials: 'include',
    }));
    expect(sessionAfterReload).toBeNull();
    expect(getSessionGateState(false, sessionAfterReload)).toBe('login');
  });

  it('clears local credentials even when the server cannot be reached', async () => {
    await logoutSession(vi.fn().mockRejectedValue(new Error('offline')) as typeof fetch);

    expect(local.getItem('fiado_token')).toBeNull();
    expect(session.getItem('session_token')).toBeNull();
    expect(local.getItem(LOGOUT_INTENT_KEY)).toBe('1');
  });

  it('does not restore a cookie session after an offline logout when the app reloads', async () => {
    await logoutSession(vi.fn().mockRejectedValue(new Error('offline')) as typeof fetch);
    const retryLogout = vi.fn(async () => ({ ok: true, json: async () => ({ success: true }) }) as Response);

    const sessionAfterReload = await fetchCurrentSession(retryLogout as typeof fetch);

    expect(sessionAfterReload).toBeNull();
    expect(retryLogout).toHaveBeenCalledTimes(1);
    expect(local.getItem(LOGOUT_INTENT_KEY)).toBeNull();
  });

  it('prefers a logout intent that arrives while auth/me is still pending', async () => {
    let resolveAuth: ((value: Response) => void) | undefined;
    const fetcher = vi.fn((input: RequestInfo | URL) => {
      if (String(input).endsWith('/auth/me')) {
        return new Promise<Response>((resolve) => { resolveAuth = resolve; });
      }
      return Promise.resolve({ ok: true, json: async () => ({ success: true }) } as Response);
    });

    const restoring = fetchCurrentSession(fetcher as typeof fetch);
    await Promise.resolve();
    markLogoutIntent();
    resolveAuth?.({ ok: true, json: async () => ({ success: true, user: { id: 'stale-user' } }) } as Response);

    await expect(restoring).resolves.toBeNull();
    expect(fetcher).toHaveBeenCalledTimes(2);
    expect(String(fetcher.mock.calls[1][0])).toMatch(/\/auth\/logout$/);
  });
});
