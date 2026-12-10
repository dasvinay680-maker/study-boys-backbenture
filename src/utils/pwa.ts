export type InstallPlatform = 'android' | 'ios' | 'desktop';

export const INSTALL_BANNER_DISMISSED_KEY = 'student_ai_install_banner_dismissed_v1';
export const APK_DOWNLOAD_URL = '/downloads/Student-AI.apk';
export const APK_COMING_SOON_MESSAGE =
  "Direct APK coming soon! Tap 'Install App' to install right now on your phone";

export function isStandaloneMode(opts: {
  displayModeStandalone: boolean;
  navigatorStandalone?: boolean;
}): boolean {
  return Boolean(opts.displayModeStandalone || opts.navigatorStandalone === true);
}

export function shouldShowInstallBanner(opts: {
  isInstalled: boolean;
  isDismissed: boolean;
}): boolean {
  return !opts.isInstalled && !opts.isDismissed;
}

export function getInstallPlatform(userAgent: string): InstallPlatform {
  const ua = userAgent.toLowerCase();
  if (/iphone|ipad|ipod/.test(ua)) return 'ios';
  if (/android/.test(ua)) return 'android';
  return 'desktop';
}

export function isValidApkResponse(opts: {
  ok: boolean;
  status: number;
  contentType: string | null;
}): boolean {
  if (!opts.ok || opts.status < 200 || opts.status >= 300) return false;
  const ct = (opts.contentType || '').toLowerCase();
  if (ct.includes('text/html') || ct.includes('application/json') || ct.includes('text/plain')) {
    return false;
  }
  return true;
}

export function readBannerDismissed(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.sessionStorage.getItem(INSTALL_BANNER_DISMISSED_KEY) === '1';
  } catch {
    return false;
  }
}

export function saveBannerDismissed(): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(INSTALL_BANNER_DISMISSED_KEY, '1');
  } catch {
    // Ignore storage failures in restricted webviews
  }
}
