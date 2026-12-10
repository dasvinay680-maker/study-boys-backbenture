import React, { useState } from 'react';
import { Download, MoreVertical, Share, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import {
  APK_COMING_SOON_MESSAGE,
  APK_DOWNLOAD_URL,
  readBannerDismissed,
  saveBannerDismissed,
  shouldShowInstallBanner,
} from '../utils/pwa';
import { GraduationCap3D } from './BrandIcons';

export const InstallGuideModal: React.FC<{
  open: boolean;
  isIOS: boolean;
  onClose: () => void;
}> = ({ open, isIOS, onClose }) => {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0C1A3E]/55 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-label="How to Install Student AI App"
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm rounded-[26px] bg-white p-6 shadow-2xl border border-[#DCE7FF]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 mb-4">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-[#EEF4FF] flex items-center justify-center shrink-0">
              <GraduationCap3D className="w-7 h-7" />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-[#0C1A3E] leading-tight">
                Install Student <span className="text-[#1E62FF]">AI</span>
              </h3>
              <p className="text-xs font-medium text-slate-500">Quick 2-step setup · 100% Free</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close install guide"
            className="min-w-[38px] min-h-[38px] rounded-full flex items-center justify-center text-slate-500 hover:bg-slate-100 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {isIOS ? (
          <ol className="space-y-3">
            <li className="flex items-start gap-3 rounded-2xl bg-[#F4F8FF] p-3.5 border border-[#DCE7FF]">
              <span className="w-6 h-6 rounded-full bg-[#1E62FF] text-white text-xs font-extrabold flex items-center justify-center shrink-0 mt-0.5">
                1
              </span>
              <p className="text-sm text-[#0C1A3E] leading-snug">
                Tap the <strong className="inline-flex items-center gap-1 text-[#1E62FF]"><Share className="w-3.5 h-3.5" /> Share</strong> button in Safari&apos;s toolbar.
              </p>
            </li>
            <li className="flex items-start gap-3 rounded-2xl bg-[#F4F8FF] p-3.5 border border-[#DCE7FF]">
              <span className="w-6 h-6 rounded-full bg-[#1E62FF] text-white text-xs font-extrabold flex items-center justify-center shrink-0 mt-0.5">
                2
              </span>
              <p className="text-sm text-[#0C1A3E] leading-snug">
                Scroll down and tap <strong>Add to Home Screen</strong> → <strong>Add</strong>.
              </p>
            </li>
          </ol>
        ) : (
          <ol className="space-y-3">
            <li className="flex items-start gap-3 rounded-2xl bg-[#F4F8FF] p-3.5 border border-[#DCE7FF]">
              <span className="w-6 h-6 rounded-full bg-[#1E62FF] text-white text-xs font-extrabold flex items-center justify-center shrink-0 mt-0.5">
                1
              </span>
              <p className="text-sm text-[#0C1A3E] leading-snug">
                Tap{' '}
                <strong className="inline-flex items-center gap-0.5 text-[#1E62FF]">
                  Browser Menu (<MoreVertical className="w-3.5 h-3.5 inline" />⋮)
                </strong>{' '}
                at the top corner of your browser.
              </p>
            </li>
            <li className="flex items-start gap-3 rounded-2xl bg-[#F4F8FF] p-3.5 border border-[#DCE7FF]">
              <span className="w-6 h-6 rounded-full bg-[#1E62FF] text-white text-xs font-extrabold flex items-center justify-center shrink-0 mt-0.5">
                2
              </span>
              <p className="text-sm text-[#0C1A3E] leading-snug">
                Tap <strong>Install App</strong> or <strong>Add to Home Screen</strong> to launch Student AI fullscreen.
              </p>
            </li>
          </ol>
        )}

        <button
          type="button"
          onClick={onClose}
          className="mt-5 w-full rounded-2xl bg-gradient-to-r from-[#1E62FF] to-[#0044E5] py-3 text-sm font-bold text-white shadow-md hover:opacity-95 active:scale-[0.99] transition-all"
        >
          Got it
        </button>
      </div>
    </div>
  );
};

export const TopAppInstallBanner: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install, checkApkAvailability } = usePWAInstall();
  const [dismissed, setDismissed] = useState<boolean>(() => readBannerDismissed());
  const [showGuide, setShowGuide] = useState(false);
  const [apkNotice, setApkNotice] = useState(false);
  const [checkingApk, setCheckingApk] = useState(false);

  if (!shouldShowInstallBanner({ isInstalled, isDismissed: dismissed })) {
    return null;
  }

  const handleInstallClick = async () => {
    setApkNotice(false);
    if (isInstallable) {
      const outcome = await install();
      if (outcome === 'unavailable') {
        setShowGuide(true);
      }
    } else {
      setShowGuide(true);
    }
  };

  const handleApkClick = async (e: React.MouseEvent<HTMLAnchorElement>) => {
    e.preventDefault();
    if (checkingApk) return;
    setCheckingApk(true);
    const available = await checkApkAvailability();
    setCheckingApk(false);

    if (available) {
      const link = document.createElement('a');
      link.href = APK_DOWNLOAD_URL;
      link.download = 'Student-AI.apk';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } else {
      setApkNotice(true);
    }
  };

  const handleDismiss = () => {
    saveBannerDismissed();
    setDismissed(true);
    setApkNotice(false);
  };

  return (
    <>
      <div
        role="region"
        aria-label="Download Student AI App"
        className="w-full bg-gradient-to-r from-[#1E62FF] via-[#1556F5] to-[#0044E5] text-white border-b border-white/15 shadow-sm"
      >
        <div className="max-w-6xl mx-auto px-3 sm:px-4 lg:px-8 py-2">
          <div className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 sm:gap-3">
            {/* Left: Icon + Message */}
            <div className="flex items-center gap-2.5 min-w-0 flex-1">
              <div className="w-8 h-8 rounded-xl bg-white shadow-sm flex items-center justify-center shrink-0">
                <GraduationCap3D className="w-6 h-6" />
              </div>
              <p className="text-xs sm:text-[13px] font-bold leading-snug text-white">
                Get the Student AI Android App for faster study!
              </p>
            </div>

            {/* Right: Primary Install App + Secondary Download APK + Dismiss */}
            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 w-full sm:w-auto justify-end">
              <button
                type="button"
                onClick={handleInstallClick}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-white text-[#1E62FF] hover:bg-[#EEF4FF] active:scale-[0.98] px-3 py-1.5 text-xs font-extrabold shadow-sm transition-all min-h-[34px] whitespace-nowrap"
              >
                <Smartphone className="w-3.5 h-3.5 shrink-0" />
                <span>Install App</span>
              </button>

              <a
                href={APK_DOWNLOAD_URL}
                download="Student-AI.apk"
                onClick={handleApkClick}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-white/15 hover:bg-white/25 border border-white/35 text-white active:scale-[0.98] px-2.5 py-1.5 text-xs font-bold transition-all min-h-[34px] whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5 shrink-0" />
                <span>{checkingApk ? 'Checking...' : 'Download APK'}</span>
              </a>

              <button
                type="button"
                onClick={handleDismiss}
                aria-label="Dismiss install banner"
                className="w-8 h-8 rounded-xl flex items-center justify-center text-white/85 hover:text-white hover:bg-white/15 transition-colors shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Friendly APK Coming Soon Notice */}
          {apkNotice && (
            <div
              role="status"
              className="mt-2 rounded-2xl bg-white text-[#0C1A3E] px-3.5 py-2.5 shadow-md flex flex-wrap items-center justify-between gap-2"
            >
              <p className="text-xs font-semibold text-[#0C1A3E] leading-snug flex-1 min-w-[200px]">
                {APK_COMING_SOON_MESSAGE}
              </p>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={handleInstallClick}
                  className="rounded-xl bg-[#1E62FF] hover:bg-[#0044E5] text-white px-3 py-1.5 text-xs font-bold transition-colors"
                >
                  Install App Now
                </button>
                <button
                  type="button"
                  onClick={() => setApkNotice(false)}
                  aria-label="Close APK notice"
                  className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-500 hover:bg-slate-100"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      <InstallGuideModal open={showGuide} isIOS={isIOS} onClose={() => setShowGuide(false)} />
    </>
  );
};
