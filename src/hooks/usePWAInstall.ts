import { useCallback, useEffect, useState } from 'react';
import {
  APK_DOWNLOAD_URL,
  getInstallPlatform,
  InstallPlatform,
  isStandaloneMode,
  isValidApkResponse,
} from '../utils/pwa';

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

// Module-level shared store so early beforeinstallprompt events (before React mounts)
// are never missed and every install button stays in sync.
let sharedDeferredPrompt: BeforeInstallPromptEvent | null = null;
let sharedIsInstalled = false;
const listeners = new Set<() => void>();
let globalListenersAttached = false;

function notifyListeners() {
  listeners.forEach((fn) => fn());
}

function detectStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  const mediaMatch =
    typeof window.matchMedia === 'function'
      ? window.matchMedia('(display-mode: standalone)').matches
      : false;
  const navStandalone = (window.navigator as unknown as { standalone?: boolean }).standalone === true;
  return isStandaloneMode({
    displayModeStandalone: mediaMatch,
    navigatorStandalone: navStandalone,
  });
}

function ensureGlobalListeners() {
  if (typeof window === 'undefined' || globalListenersAttached) return;
  globalListenersAttached = true;

  sharedIsInstalled = detectStandalone();

  window.addEventListener('beforeinstallprompt', (e: Event) => {
    e.preventDefault();
    sharedDeferredPrompt = e as BeforeInstallPromptEvent;
    notifyListeners();
  });

  window.addEventListener('appinstalled', () => {
    sharedIsInstalled = true;
    sharedDeferredPrompt = null;
    notifyListeners();
  });

  if (typeof window.matchMedia === 'function') {
    const mq = window.matchMedia('(display-mode: standalone)');
    const handleDisplayModeChange = () => {
      sharedIsInstalled = detectStandalone();
      notifyListeners();
    };
    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', handleDisplayModeChange);
    }
  }
}

// Attach immediately at module import time
ensureGlobalListeners();

export function usePWAInstall() {
  const [, setTick] = useState(0);
  const [platform] = useState<InstallPlatform>(() =>
    typeof window !== 'undefined' ? getInstallPlatform(window.navigator.userAgent) : 'desktop',
  );

  useEffect(() => {
    ensureGlobalListeners();
    const bump = () => setTick((n) => n + 1);
    listeners.add(bump);
    bump();
    return () => {
      listeners.delete(bump);
    };
  }, []);

  const install = useCallback(async (): Promise<'accepted' | 'dismissed' | 'unavailable'> => {
    if (!sharedDeferredPrompt) return 'unavailable';
    try {
      await sharedDeferredPrompt.prompt();
      const { outcome } = await sharedDeferredPrompt.userChoice;
      if (outcome === 'accepted') {
        sharedIsInstalled = true;
        sharedDeferredPrompt = null;
        notifyListeners();
        return 'accepted';
      }
      return 'dismissed';
    } catch {
      return 'unavailable';
    }
  }, []);

  const checkApkAvailability = useCallback(async (): Promise<boolean> => {
    try {
      const statusRes = await fetch('/api/apk-status', { cache: 'no-store' });
      if (statusRes.ok) {
        const contentType = statusRes.headers.get('content-type') || '';
        if (contentType.includes('application/json')) {
          const data = (await statusRes.json()) as { available?: boolean };
          return Boolean(data.available);
        }
      }
    } catch {
      // Fall back to direct HEAD check on static hosting
    }
    try {
      const res = await fetch(APK_DOWNLOAD_URL, { method: 'HEAD', cache: 'no-store' });
      return isValidApkResponse({
        ok: res.ok,
        status: res.status,
        contentType: res.headers.get('content-type'),
      });
    } catch {
      return false;
    }
  }, []);

  return {
    isInstallable: !!sharedDeferredPrompt,
    isInstalled: sharedIsInstalled,
    isIOS: platform === 'ios',
    platform,
    install,
    checkApkAvailability,
  };
}

export function useOnlineStatus() {
  const [isOnline, setIsOnline] = useState(typeof navigator !== 'undefined' ? navigator.onLine : true);

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  return isOnline;
}
