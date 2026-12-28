import { clearAllUserLocalData } from './localBusinessCache';

const API_URL = import.meta.env.VITE_API_URL || 'https://www.fiadopro.com.br/api';
export const LOGOUT_INTENT_KEY = 'fiado_logout_pending';

export function getSessionGateState(
  isLoading: boolean,
  user: unknown,
): 'loading' | 'login' | 'protected' {
  if (isLoading) return 'loading';
  return user ? 'protected' : 'login';
}

export function clearLogoutIntent(): void {
  try { window.localStorage.removeItem(LOGOUT_INTENT_KEY); } catch { /* unavailable */ }
}

export function markLogoutIntent(): void {
  try { window.localStorage.setItem(LOGOUT_INTENT_KEY, '1'); } catch { /* unavailable */ }
}

export function hasLogoutIntent(): boolean {
  try { return window.localStorage.getItem(LOGOUT_INTENT_KEY) === '1'; } catch { return false; }
}

/** Removes any legacy client-side credentials; the current JWT is an httpOnly cookie. */
export function clearStoredAuthArtifacts(): void {
  try {
    const localStorage = window.localStorage;
    const authKeys = Array.from({ length: localStorage.length }, (_, index) => localStorage.key(index))
      .filter((key): key is string => key !== null && /auth|token|session|jwt/i.test(key));
    authKeys.forEach((key) => localStorage.removeItem(key));
  } catch {
    // Storage can be unavailable in restricted browser contexts.
  }
  try { window.sessionStorage.clear(); } catch { /* unavailable */ }
  clearAllUserLocalData();
}

/** Calls the server to expire the httpOnly cookie, then removes legacy storage credentials. */
export async function logoutSession(fetcher: typeof fetch = fetch): Promise<void> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);
  try {
    markLogoutIntent();
    const response = await fetcher(`${API_URL}/auth/logout`, {
      method: 'POST',
      credentials: 'include',
      signal: controller.signal,
    });
    if (response.ok) clearLogoutIntent();
  } catch {
    // Client cleanup still runs when the device is offline.
  } finally {
    clearTimeout(timeout);
    clearStoredAuthArtifacts();
  }
}

/** A fresh app load is authenticated only when the server accepts its cookie. */
export async function fetchCurrentSession(fetcher: typeof fetch = fetch): Promise<unknown | null> {
  if (hasLogoutIntent()) {
    await logoutSession(fetcher);
    return null;
  }
  try {
    const response = await fetcher(`${API_URL}/auth/me`, { credentials: 'include' });
    if (!response.ok) return null;
    const data = await response.json();
    if (hasLogoutIntent()) {
      await logoutSession(fetcher);
      return null;
    }
    return data?.success && data?.user ? data.user : null;
  } catch {
    return null;
  }
}
