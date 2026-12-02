// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Event as HappyDOMEvent, Window as HappyDOMWindow } from 'happy-dom';
import { mountInstallPrompt, registerServiceWorkerFor } from './index';

const cleanups: Array<() => void> = [];
let browserWindow: HappyDOMWindow;

afterEach(() => {
  cleanups.splice(0).forEach((cleanup) => cleanup());
  browserWindow?.localStorage.clear();
  browserWindow?.close();
  vi.restoreAllMocks();
});

function setBrowser({
  userAgent = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Version/17.0 Mobile/15E148 Safari/604.1',
  standalone = false,
  protocol = 'https:',
  hostname = 'www.fiadopro.com.br',
}: { userAgent?: string; standalone?: boolean; protocol?: string; hostname?: string } = {}) {
  browserWindow = new HappyDOMWindow({ url: `${protocol}//${hostname}/` });
  Object.defineProperty(browserWindow.navigator, 'userAgent', {
    configurable: true,
    value: userAgent,
  });
  Object.defineProperty(browserWindow.navigator, 'platform', {
    configurable: true,
    value: /iPhone|Android/.test(userAgent) ? 'iPhone' : 'MacIntel',
  });
  Object.defineProperty(browserWindow.navigator, 'maxTouchPoints', {
    configurable: true,
    value: 0,
  });
  Object.defineProperty(browserWindow, 'matchMedia', {
    configurable: true,
    value: vi.fn().mockReturnValue({ matches: standalone }),
  });
}

function dispatchInstallPrompt({ reject = false }: { reject?: boolean } = {}) {
  let prompted = 0;
  const event = new HappyDOMEvent('beforeinstallprompt', { cancelable: true }) as HappyDOMEvent & {
    prompt: () => Promise<void>;
    userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
  };
  event.prompt = vi.fn(async () => {
    prompted += 1;
    if (reject) throw new Error('Prompt unavailable');
  });
  event.userChoice = Promise.resolve({ outcome: 'accepted', platform: 'web' });
  browserWindow.dispatchEvent(event);
  return { event, prompted: () => prompted };
}

describe('PWA', () => {
  it('registers the service worker on production HTTPS and skips Capacitor', () => {
    setBrowser();
    const register = vi.fn().mockResolvedValue(undefined);
    const addEventListener = vi.fn();
    Object.defineProperty(browserWindow.navigator, 'serviceWorker', {
      configurable: true,
      value: { register, addEventListener, controller: null },
    });
    registerServiceWorkerFor(
      browserWindow as unknown as Window,
      browserWindow.navigator as unknown as Navigator,
      true,
    );
    expect(register).toHaveBeenCalledWith('/sw.js', { scope: '/' });
    expect(addEventListener).toHaveBeenCalledWith('controllerchange', expect.any(Function));
    const firstVisitHandler = addEventListener.mock.calls[0][1] as () => void;
    const reload = vi.spyOn(browserWindow.location, 'reload').mockImplementation(() => undefined);
    firstVisitHandler();
    expect(reload).not.toHaveBeenCalled();
    reload.mockRestore();

    Object.defineProperty(browserWindow, 'Capacitor', {
      configurable: true,
      value: { getPlatform: () => 'web', isNativePlatform: () => false },
    });
    register.mockClear();
    registerServiceWorkerFor(
      browserWindow as unknown as Window,
      browserWindow.navigator as unknown as Navigator,
      true,
    );
    expect(register).toHaveBeenCalledWith('/sw.js', { scope: '/' });
    Object.defineProperty(browserWindow, 'Capacitor', {
      configurable: true,
      value: { getPlatform: () => 'ios', isNativePlatform: () => true },
    });
    register.mockClear();
    registerServiceWorkerFor(
      browserWindow as unknown as Window,
      browserWindow.navigator as unknown as Navigator,
      true,
    );
    expect(register).not.toHaveBeenCalled();
    delete (browserWindow as unknown as Window & { Capacitor?: unknown }).Capacitor;

    const development = new HappyDOMWindow({ url: 'http://localhost:5173/' });
    Object.defineProperty(development.navigator, 'serviceWorker', {
      configurable: true,
      value: { register },
    });
    registerServiceWorkerFor(
      development as unknown as Window,
      development.navigator as unknown as Navigator,
      false,
    );
    expect(register).not.toHaveBeenCalled();
    development.close();
  });

  it('reloads only when an existing service worker controller is replaced', () => {
    setBrowser();
    const register = vi.fn().mockResolvedValue(undefined);
    const addEventListener = vi.fn();
    Object.defineProperty(browserWindow.navigator, 'serviceWorker', {
      configurable: true,
      value: { register, addEventListener, controller: {} },
    });
    const reload = vi.spyOn(browserWindow.location, 'reload').mockImplementation(() => undefined);
    registerServiceWorkerFor(
      browserWindow as unknown as Window,
      browserWindow.navigator as unknown as Navigator,
      true,
    );
    const handler = addEventListener.mock.calls[0][1] as () => void;
    handler();
    expect(reload).toHaveBeenCalledTimes(1);
    handler();
    expect(reload).toHaveBeenCalledTimes(1);
    reload.mockRestore();
  });

  it('does not show the prompt in standalone mode', () => {
    setBrowser({ standalone: true });
    cleanups.push(
      mountInstallPrompt(
        browserWindow as unknown as Window,
        browserWindow.document as unknown as Document,
      ),
    );
    expect(browserWindow.document.querySelector('.fp-install-prompt')).toBeNull();
  });

  it('does not show the prompt when iOS reports navigator.standalone', () => {
    setBrowser();
    Object.defineProperty(browserWindow.navigator, 'standalone', {
      configurable: true,
      value: true,
    });
    cleanups.push(
      mountInstallPrompt(
        browserWindow as unknown as Window,
        browserWindow.document as unknown as Document,
      ),
    );
    expect(browserWindow.document.querySelector('.fp-install-prompt')).toBeNull();
  });

  it('shows iOS Safari directions in Portuguese', () => {
    setBrowser();
    cleanups.push(
      mountInstallPrompt(
        browserWindow as unknown as Window,
        browserWindow.document as unknown as Document,
      ),
    );
    expect(browserWindow.document.querySelector('.fp-install-prompt')?.textContent).toContain(
      'No Safari, toque em Compartilhar e depois em Adicionar à Tela de Início.',
    );
  });

  it('uses the Android install prompt when available', async () => {
    setBrowser({
      userAgent:
        'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/120.0.0.0 Mobile Safari/537.36',
    });
    cleanups.push(
      mountInstallPrompt(
        browserWindow as unknown as Window,
        browserWindow.document as unknown as Document,
      ),
    );
    const install = dispatchInstallPrompt();
    expect(install.event.defaultPrevented).toBe(true);
    (
      browserWindow.document.querySelector('.fp-install-prompt__install') as unknown as {
        click: () => void;
      } | null
    )?.click();
    await Promise.resolve();
    await Promise.resolve();
    expect(install.prompted()).toBe(1);
  });

  it('explains how to recover if the Android prompt rejects', async () => {
    setBrowser({
      userAgent:
        'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/120.0.0.0 Mobile Safari/537.36',
    });
    cleanups.push(
      mountInstallPrompt(
        browserWindow as unknown as Window,
        browserWindow.document as unknown as Document,
      ),
    );
    dispatchInstallPrompt({ reject: true });
    const install = browserWindow.document.querySelector('.fp-install-prompt__install');
    (install as unknown as { click: () => void } | null)?.click();
    await Promise.resolve();
    await Promise.resolve();
    expect(install?.isConnected).toBe(false);
    expect(browserWindow.document.querySelector('.fp-install-prompt__text')?.textContent).toBe(
      'A instalação não abriu. Recarregue a página para tentar novamente.',
    );
  });

  it('persists closing the prompt and tolerates storage errors', () => {
    setBrowser();
    cleanups.push(
      mountInstallPrompt(
        browserWindow as unknown as Window,
        browserWindow.document as unknown as Document,
      ),
    );
    (
      browserWindow.document.querySelector('.fp-install-prompt button[aria-label]') as unknown as {
        click: () => void;
      } | null
    )?.click();
    expect(browserWindow.document.querySelector('.fp-install-prompt')).toBeNull();
    expect(browserWindow.localStorage.getItem('fiado-pro-install-prompt-dismissed')).toBe('1');
    cleanups.push(
      mountInstallPrompt(
        browserWindow as unknown as Window,
        browserWindow.document as unknown as Document,
      ),
    );
    expect(browserWindow.document.querySelector('.fp-install-prompt')).toBeNull();

    browserWindow.localStorage.clear();
    vi.spyOn(browserWindow.localStorage, 'setItem').mockImplementation(() => {
      throw new browserWindow.DOMException('Quota', 'QuotaExceededError');
    });
    cleanups.push(
      mountInstallPrompt(
        browserWindow as unknown as Window,
        browserWindow.document as unknown as Document,
      ),
    );
    (
      browserWindow.document.querySelector('.fp-install-prompt button[aria-label]') as unknown as {
        click: () => void;
      } | null
    )?.click();
    expect(browserWindow.document.querySelector('.fp-install-prompt')).toBeNull();
  });
});
