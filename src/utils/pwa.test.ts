import test from 'node:test';
import assert from 'node:assert/strict';
import {
  APK_COMING_SOON_MESSAGE,
  APK_DOWNLOAD_URL,
  getInstallPlatform,
  isStandaloneMode,
  isValidApkResponse,
  shouldShowInstallBanner,
} from './pwa';

test('isStandaloneMode detects display-mode standalone and iOS navigator.standalone', () => {
  assert.equal(isStandaloneMode({ displayModeStandalone: true }), true);
  assert.equal(isStandaloneMode({ displayModeStandalone: false, navigatorStandalone: true }), true);
  assert.equal(isStandaloneMode({ displayModeStandalone: false, navigatorStandalone: false }), false);
  assert.equal(isStandaloneMode({ displayModeStandalone: false }), false);
});

test('shouldShowInstallBanner hides when installed or dismissed', () => {
  assert.equal(shouldShowInstallBanner({ isInstalled: false, isDismissed: false }), true);
  assert.equal(shouldShowInstallBanner({ isInstalled: true, isDismissed: false }), false);
  assert.equal(shouldShowInstallBanner({ isInstalled: false, isDismissed: true }), false);
  assert.equal(shouldShowInstallBanner({ isInstalled: true, isDismissed: true }), false);
});

test('getInstallPlatform classifies android, ios, and desktop user agents', () => {
  assert.equal(
    getInstallPlatform('Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/126.0 Mobile Safari/537.36'),
    'android',
  );
  assert.equal(
    getInstallPlatform('Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1'),
    'ios',
  );
  assert.equal(
    getInstallPlatform('Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/126.0.0.0 Safari/537.36'),
    'desktop',
  );
});

test('isValidApkResponse rejects 404s and HTML/JSON fallbacks while accepting APK binaries', () => {
  assert.equal(
    isValidApkResponse({ ok: true, status: 200, contentType: 'application/vnd.android.package-archive' }),
    true,
  );
  assert.equal(
    isValidApkResponse({ ok: true, status: 200, contentType: 'application/octet-stream' }),
    true,
  );
  assert.equal(
    isValidApkResponse({ ok: true, status: 200, contentType: 'text/html; charset=utf-8' }),
    false,
  );
  assert.equal(
    isValidApkResponse({ ok: true, status: 200, contentType: 'application/json' }),
    false,
  );
  assert.equal(
    isValidApkResponse({ ok: false, status: 404, contentType: 'application/json' }),
    false,
  );
});

test('APK constants match requested path and fallback copy', () => {
  assert.equal(APK_DOWNLOAD_URL, '/downloads/Student-AI.apk');
  assert.equal(
    APK_COMING_SOON_MESSAGE,
    "Direct APK coming soon! Tap 'Install App' to install right now on your phone",
  );
});
