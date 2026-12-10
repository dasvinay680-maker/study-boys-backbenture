import React from 'react';
import { Bell, CheckCheck, X } from 'lucide-react';
import { useStudent } from '../context/StudentContext';
import { ALL_ANSWER_LANGUAGES, ALL_BOARDS, ALL_CLASSES, StudyModuleId } from '../types';
import { UI_COPY } from '../utils/i18n';

export const QuickSwitcherModal: React.FC<{ open: boolean; onClose: () => void }> = ({ open, onClose }) => {
  const { state, updateProfile } = useStudent();
  const t = UI_COPY[state.profile.uiLanguage];

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#0C1A3E]/50 backdrop-blur-sm p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={t.quickSwitcherTitle}
    >
      <div className="w-full max-w-lg rounded-t-[28px] sm:rounded-[28px] bg-white p-6 shadow-2xl max-h-[88vh] overflow-y-auto">
        <div className="w-10 h-1.5 bg-slate-200 rounded-full mx-auto mb-4 sm:hidden" />
        <div className="flex items-center justify-between mb-5">
          <div>
            <h2 className="text-lg font-extrabold text-[#0C1A3E]">{t.quickSwitcherTitle}</h2>
            <p className="text-xs text-slate-500">All 13 AI modules adapt instantly to your choices</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="min-w-[40px] min-h-[40px] rounded-full bg-slate-100 flex items-center justify-center text-slate-600 hover:bg-slate-200"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Class 1-12 */}
        <div className="mb-5">
          <label className="block text-xs font-bold text-slate-600 mb-2">{t.classLabel}</label>
          <div className="grid grid-cols-4 gap-2">
            {ALL_CLASSES.map((cls) => {
              const active = state.profile.studentClass === cls;
              return (
                <button
                  key={cls}
                  type="button"
                  onClick={() => updateProfile({ studentClass: cls })}
                  className={`py-2.5 px-2 rounded-2xl text-xs font-bold transition-all min-h-[42px] ${
                    active
                      ? 'bg-[#1E62FF] text-white shadow-md shadow-[#1E62FF]/25'
                      : 'bg-[#F4F8FF] text-[#0C1A3E] hover:bg-[#E6F0FF]'
                  }`}
                >
                  {cls}
                </button>
              );
            })}
          </div>
        </div>

        {/* Board */}
        <div className="mb-5">
          <label className="block text-xs font-bold text-slate-600 mb-2">{t.boardLabel}</label>
          <div className="grid grid-cols-3 gap-2">
            {ALL_BOARDS.map((b) => {
              const active = state.profile.board === b;
              return (
                <button
                  key={b}
                  type="button"
                  onClick={() => updateProfile({ board: b })}
                  className={`py-2.5 px-3 rounded-2xl text-xs font-bold transition-all min-h-[42px] ${
                    active
                      ? 'bg-[#1E62FF] text-white shadow-md shadow-[#1E62FF]/25'
                      : 'bg-[#F4F8FF] text-[#0C1A3E] hover:bg-[#E6F0FF]'
                  }`}
                >
                  {b}
                </button>
              );
            })}
          </div>
        </div>

        {/* AI Answer Language */}
        <div className="mb-5">
          <label className="block text-xs font-bold text-slate-600 mb-2">{t.answerLanguageLabel}</label>
          <div className="grid grid-cols-3 gap-2">
            {ALL_ANSWER_LANGUAGES.map((lang) => {
              const active = state.profile.answerLanguage === lang;
              return (
                <button
                  key={lang}
                  type="button"
                  onClick={() => updateProfile({ answerLanguage: lang })}
                  className={`py-2.5 px-3 rounded-2xl text-xs font-bold transition-all min-h-[42px] ${
                    active
                      ? 'bg-[#1E62FF] text-white shadow-md shadow-[#1E62FF]/25'
                      : 'bg-[#F4F8FF] text-[#0C1A3E] hover:bg-[#E6F0FF]'
                  }`}
                >
                  {lang === 'Hindi' ? 'हिंदी (Hindi)' : lang}
                </button>
              );
            })}
          </div>
        </div>

        {/* App UI Language */}
        <div className="mb-6">
          <label className="block text-xs font-bold text-slate-600 mb-2">{t.uiLanguageLabel}</label>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => updateProfile({ uiLanguage: 'en' })}
              className={`py-2.5 px-3 rounded-2xl text-xs font-bold transition-all min-h-[42px] ${
                state.profile.uiLanguage === 'en'
                  ? 'bg-[#0C1A3E] text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              English UI
            </button>
            <button
              type="button"
              onClick={() => updateProfile({ uiLanguage: 'hi' })}
              className={`py-2.5 px-3 rounded-2xl text-xs font-bold transition-all min-h-[42px] ${
                state.profile.uiLanguage === 'hi'
                  ? 'bg-[#0C1A3E] text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              हिंदी इंटरफ़ेस
            </button>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-[#1E62FF] to-[#0044E5] text-white font-bold text-sm shadow-lg shadow-[#1E62FF]/25 hover:opacity-95 active:scale-[0.99] transition-all"
        >
          {t.done}
        </button>
      </div>
    </div>
  );
};

export const NotificationsDrawer: React.FC<{
  open: boolean;
  onClose: () => void;
  onOpenModule: (mod: StudyModuleId) => void;
}> = ({ open, onClose, onOpenModule }) => {
  const { state, markNotificationsRead } = useStudent();
  const t = UI_COPY[state.profile.uiLanguage];

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#0C1A3E]/50 backdrop-blur-sm p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={t.notifications}
    >
      <div className="w-full max-w-md rounded-t-[28px] sm:rounded-[28px] bg-white p-6 shadow-2xl max-h-[82vh] flex flex-col">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <Bell className="w-5 h-5 text-[#1E62FF]" />
            <h2 className="text-lg font-extrabold text-[#0C1A3E]">{t.notifications}</h2>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={markNotificationsRead}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#EEF4FF] text-[#1E62FF] text-xs font-bold hover:bg-[#DCE8FF]"
            >
              <CheckCheck className="w-3.5 h-3.5" />
              <span>{t.markAllRead}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close notifications"
              className="min-w-[38px] min-h-[38px] rounded-full bg-slate-100 flex items-center justify-center text-slate-600"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="space-y-2.5 overflow-y-auto flex-1">
          {state.notifications.length === 0 ? (
            <p className="text-sm text-slate-500 text-center py-8">{t.noNotifications}</p>
          ) : (
            state.notifications.map((n) => (
              <button
                key={n.id}
                type="button"
                onClick={() => {
                  markNotificationsRead();
                  onClose();
                  if (n.targetModule) onOpenModule(n.targetModule);
                }}
                className={`w-full text-left p-3.5 rounded-2xl border transition-colors ${
                  n.read
                    ? 'bg-slate-50 border-slate-100 text-slate-600'
                    : 'bg-[#F4F8FF] border-[#CFE0FF] text-[#0C1A3E]'
                }`}
              >
                <p className="text-sm font-bold">{n.title}</p>
                <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">{n.body}</p>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
