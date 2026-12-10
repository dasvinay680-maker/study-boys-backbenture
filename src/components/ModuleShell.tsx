import React, { useState } from 'react';
import { ArrowLeft, BookmarkCheck, BookmarkPlus, Check, Copy, Download, RefreshCw, Volume2, VolumeX } from 'lucide-react';
import { useStudent } from '../context/StudentContext';
import { UI_COPY } from '../utils/i18n';
import { downloadFormattedPdf, speakText, stopSpeaking } from '../utils/pdfExport';

interface ModuleShellProps {
  title: string;
  subtitle?: string;
  onBack: () => void;
  onOpenQuickSwitcher: () => void;
  children: React.ReactNode;
}

export const ModuleShell: React.FC<ModuleShellProps> = ({
  title,
  subtitle,
  onBack,
  onOpenQuickSwitcher,
  children,
}) => {
  const { state } = useStudent();
  const t = UI_COPY[state.profile.uiLanguage];

  return (
    <div className="min-h-full pb-24 lg:pb-10">
      {/* Sticky Top App Bar */}
      <header className="sticky top-0 z-30 bg-[#F4F8FF]/92 backdrop-blur-md border-b border-[#DCE7FF]/80 px-4 lg:px-8 py-3">
        <div className="max-w-5xl mx-auto flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={onBack}
              aria-label={t.back}
              className="min-w-[42px] min-h-[42px] rounded-2xl bg-white text-[#0C1A3E] flex items-center justify-center shadow-sm border border-[#E2EBFF] hover:bg-[#EEF4FF] active:scale-95 transition-all shrink-0"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <h1 className="text-base sm:text-lg font-extrabold text-[#0C1A3E] truncate">{title}</h1>
              {subtitle && <p className="text-xs text-slate-500 truncate hidden sm:block">{subtitle}</p>}
            </div>
          </div>

          <button
            type="button"
            onClick={onOpenQuickSwitcher}
            aria-label="Switch Class and Language"
            className="px-3.5 py-2 min-h-[40px] rounded-full bg-white border border-[#D4E3FF] shadow-sm text-xs font-bold text-[#1E62FF] hover:bg-[#EEF4FF] active:scale-95 transition-all whitespace-nowrap shrink-0 flex items-center gap-1.5"
          >
            <span>{state.profile.studentClass}</span>
            <span aria-hidden="true" className="text-slate-300">·</span>
            <span>{state.profile.answerLanguage}</span>
          </button>
        </div>
      </header>

      <div className="max-w-5xl mx-auto px-4 lg:px-8 pt-5">{children}</div>
    </div>
  );
};

export const ResponseActionBar: React.FC<{
  textToCopy: string;
  savePayload?: {
    title: string;
    subject: string;
    chapter: string;
    sourceModule: string;
    content: string;
  };
  pdfPayload?: {
    title: string;
    subtitle: string;
    bodyText: string;
  };
}> = ({ textToCopy, savePayload, pdfPayload }) => {
  const { state, addSavedNote } = useStudent();
  const t = UI_COPY[state.profile.uiLanguage];
  const [copied, setCopied] = useState(false);
  const [saved, setSaved] = useState(false);
  const [speaking, setSpeaking] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(textToCopy);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard blocked
    }
  };

  const handleSave = () => {
    if (!savePayload || saved) return;
    addSavedNote({
      ...savePayload,
      studentClass: state.profile.studentClass,
      language: state.profile.answerLanguage,
    });
    setSaved(true);
  };

  const handleSpeak = () => {
    if (speaking) {
      stopSpeaking();
      setSpeaking(false);
      return;
    }
    setSpeaking(true);
    speakText(textToCopy, state.profile.answerLanguage, () => setSpeaking(false));
  };

  return (
    <div className="mt-4 pt-3 border-t border-slate-100 flex flex-wrap items-center gap-2">
      <button
        type="button"
        onClick={handleCopy}
        className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition-colors whitespace-nowrap"
      >
        {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
        <span>{copied ? t.copied : t.copy}</span>
      </button>

      {savePayload && (
        <button
          type="button"
          onClick={handleSave}
          className={`inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-xl text-xs font-semibold transition-colors whitespace-nowrap ${
            saved
              ? 'bg-emerald-50 text-emerald-700'
              : 'bg-[#EEF4FF] hover:bg-[#DCE8FF] text-[#1E62FF]'
          }`}
        >
          {saved ? <BookmarkCheck className="w-3.5 h-3.5" /> : <BookmarkPlus className="w-3.5 h-3.5" />}
          <span>{saved ? t.saved : t.saveToLibrary}</span>
        </button>
      )}

      {pdfPayload && (
        <button
          type="button"
          onClick={() => downloadFormattedPdf(pdfPayload)}
          className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-xl bg-purple-50 hover:bg-purple-100 text-purple-700 text-xs font-semibold transition-colors whitespace-nowrap"
        >
          <Download className="w-3.5 h-3.5" />
          <span>{t.downloadPdf}</span>
        </button>
      )}

      <button
        type="button"
        onClick={handleSpeak}
        className={`inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-xl text-xs font-semibold transition-colors whitespace-nowrap ${
          speaking ? 'bg-rose-50 text-rose-600' : 'bg-amber-50 hover:bg-amber-100 text-amber-800'
        }`}
      >
        {speaking ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
        <span>{speaking ? t.stopReading : t.readAloud}</span>
      </button>
    </div>
  );
};

export const SkeletonLoader: React.FC<{ label?: string }> = ({ label = 'Your AI teacher is preparing the answer...' }) => (
  <div className="rounded-[24px] bg-white p-5 student-card-shadow animate-pulse space-y-3" role="status" aria-live="polite">
    <div className="flex items-center gap-2 text-xs font-semibold text-[#1E62FF]">
      <span className="inline-block w-2 h-2 rounded-full bg-[#1E62FF] animate-ping" />
      <span>{label}</span>
    </div>
    <div className="h-4 bg-slate-200/80 rounded-lg w-3/4" />
    <div className="h-3.5 bg-slate-200/70 rounded-lg w-full" />
    <div className="h-3.5 bg-slate-200/70 rounded-lg w-5/6" />
    <div className="h-3.5 bg-slate-200/60 rounded-lg w-2/3" />
  </div>
);

export const ErrorBanner: React.FC<{ message: string; onRetry?: () => void }> = ({ message, onRetry }) => {
  const { state } = useStudent();
  const t = UI_COPY[state.profile.uiLanguage];
  return (
    <div
      role="alert"
      className="rounded-[20px] bg-rose-50 border border-rose-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-rose-800"
    >
      <p className="text-sm font-medium">{message}</p>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 min-h-[40px] rounded-xl bg-rose-600 text-white text-xs font-bold hover:bg-rose-700 shrink-0"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>{t.retry}</span>
        </button>
      )}
    </div>
  );
};
