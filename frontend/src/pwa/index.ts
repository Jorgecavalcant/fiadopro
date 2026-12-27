import './installPrompt.css';

const DISMISSED_KEY = 'fiado-pro-install-prompt-dismissed';

type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
};

type CapacitorWindow = Window & { Capacitor?: { isNativePlatform?: () => boolean; getPlatform?: () => string } };

function isCapacitor(win: Window): boolean {
  const capacitor = (win as CapacitorWindow).Capacitor;
  const native = capacitor
    ? (capacitor.isNativePlatform?.() ?? capacitor.getPlatform?.() !== 'web')
    : false;
  return Boolean(native) || win.location.protocol === 'capacitor:';
}

export function canRegisterServiceWorker(
  win: Window,
  nav: Navigator,
  isProduction: boolean,
): boolean {
  return (
    isProduction &&
    !isCapacitor(win) &&
    win.location.protocol === 'https:' &&
    (win.location.hostname === 'fiadopro.com.br' ||
      win.location.hostname === 'www.fiadopro.com.br') &&
    'serviceWorker' in nav
  );
}

export function registerServiceWorkerFor(win: Window, nav: Navigator, isProduction: boolean): void {
  if (!canRegisterServiceWorker(win, nav, isProduction)) return;
  const serviceWorker = nav.serviceWorker;
  // Só recarrega em atualização (já havia controller). Na 1ª visita o claim não deve dar reload.
  const hadController = Boolean(serviceWorker.controller);
  let refreshing = false;
  serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController || refreshing) return;
    refreshing = true;
    win.location.reload();
  });
  void serviceWorker.register('/sw.js', { scope: '/' }).catch((error: unknown) => {
    console.warn('Não foi possível ativar o modo offline do Fiado Pro.', error);
  });
}

export function registerServiceWorker(): void {
  registerServiceWorkerFor(window, navigator, import.meta.env.PROD);
}

function isStandalone(win: Window): boolean {
  const mediaStandalone = win.matchMedia?.('(display-mode: standalone)').matches ?? false;
  const iosStandalone = Boolean((win.navigator as Navigator & { standalone?: boolean }).standalone);
  return mediaStandalone || iosStandalone;
}

/** Installed PWA and native shells open the app, including older installs starting at /. */
export function isAppLaunch(win: Window): boolean {
  return isCapacitor(win) || isStandalone(win);
}

function installPlatform(win: Window): 'ios' | 'android' | null {
  const ua = win.navigator.userAgent;
  const isIosDevice =
    /iPhone|iPad|iPod/i.test(ua) ||
    (win.navigator.platform === 'MacIntel' && win.navigator.maxTouchPoints > 1);
  const isIosSafari =
    isIosDevice && /AppleWebKit/i.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS/i.test(ua);
  if (isIosSafari) return 'ios';
  if (/Android/i.test(ua)) return 'android';
  return null;
}

export function mountInstallPrompt(win: Window = window, doc: Document = document): () => void {
  if (isCapacitor(win) || isStandalone(win)) return () => {};
  const platform = installPlatform(win);
  if (!platform) return () => {};

  try {
    if (win.localStorage.getItem(DISMISSED_KEY) === '1') return () => {};
  } catch {
    // Storage may be unavailable or full; the prompt remains usable for this visit.
  }

  let deferredPrompt: InstallPromptEvent | null = null;
  let banner: HTMLElement | null = null;

  const dismiss = () => {
    try {
      win.localStorage.setItem(DISMISSED_KEY, '1');
    } catch {
      // Quota or privacy settings must not prevent the banner from closing.
    }
    banner?.remove();
    banner = null;
  };

  const show = () => {
    if (banner || isStandalone(win) || isCapacitor(win)) return;
    banner = doc.createElement('aside');
    banner.className = 'fp-install-prompt';
    banner.setAttribute('role', 'region');
    banner.setAttribute('aria-label', 'Adicionar Fiado Pro à tela de início');

    const copy = doc.createElement('div');
    copy.className = 'fp-install-prompt__copy';
    const title = doc.createElement('p');
    title.className = 'fp-install-prompt__title';
    title.textContent = 'Adicionar à Tela de Início';
    const text = doc.createElement('p');
    text.className = 'fp-install-prompt__text';
    text.textContent =
      platform === 'ios'
        ? 'No Safari, toque em Compartilhar e depois em Adicionar à Tela de Início.'
        : 'Instale o Fiado Pro para abrir direto pela tela de início.';
    copy.append(title, text);

    const actions = doc.createElement('div');
    actions.className = 'fp-install-prompt__actions';
    if (platform === 'android') {
      const install = doc.createElement('button');
      install.className = 'fp-install-prompt__install';
      install.type = 'button';
      install.textContent = 'Instalar';
      install.addEventListener('click', async () => {
        if (!deferredPrompt) return;
        try {
          await deferredPrompt.prompt();
          const choice = await deferredPrompt.userChoice;
          deferredPrompt = null;
          if (choice.outcome === 'accepted') dismiss();
          else {
            banner?.remove();
            banner = null;
          }
        } catch {
          deferredPrompt = null;
          text.textContent = 'A instalação não abriu. Recarregue a página para tentar novamente.';
          install.remove();
        }
      });
      actions.append(install);
    }
    const close = doc.createElement('button');
    close.type = 'button';
    close.textContent = 'Agora não';
    close.setAttribute('aria-label', 'Agora não, fechar aviso de instalação');
    close.addEventListener('click', dismiss);
    actions.append(close);
    banner.append(copy, actions);
    doc.body.append(banner);
  };

  const onBeforeInstallPrompt = (event: Event) => {
    if (platform !== 'android') return;
    event.preventDefault();
    deferredPrompt = event as InstallPromptEvent;
    show();
  };

  if (platform === 'ios') show();
  win.addEventListener('beforeinstallprompt', onBeforeInstallPrompt);
  return () => {
    win.removeEventListener('beforeinstallprompt', onBeforeInstallPrompt);
    banner?.remove();
  };
}
