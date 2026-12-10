import React, { useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { formatAcademicMarkdown } from '../utils/formatMarkdown';
import { BookMarked, Cloud, CloudOff, Download, LogOut, Search, Sparkles, Trash2, Volume2 } from 'lucide-react';
import { useStudent } from '../context/StudentContext';
import { ALL_ANSWER_LANGUAGES, ALL_BOARDS, ALL_CLASSES, SavedNote } from '../types';
import { downloadFormattedPdf, speakText } from '../utils/pdfExport';
import { PWAInstallButton } from './PWAInstallButton';

const AVATAR_IMG = '/src/assets/images/student_profile_avatar_1796882279077.jpg';

export const ProfileScreen: React.FC = () => {
  const {
    state,
    user,
    syncStatus,
    syncError,
    updateProfile,
    removeSavedNote,
    signInWithGoogle,
    signOutCloud,
  } = useStudent();

  const [selectedNote, setSelectedNote] = useState<SavedNote | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [smartMatches, setSmartMatches] = useState<Record<string, number> | null>(null);
  const [searching, setSearching] = useState(false);

  const runSmartSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim() || state.notes.length === 0) {
      setSmartMatches(null);
      return;
    }
    setSearching(true);
    try {
      const res = await fetch('/api/semantic-search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: searchQuery.trim(),
          items: state.notes.map((n) => ({
            id: n.id,
            text: `${n.title} ${n.subject} ${n.chapter} ${n.content.slice(0, 600)}`,
          })),
        }),
      });
      const data = await res.json();
      if (res.ok && Array.isArray(data.matches)) {
        const map: Record<string, number> = {};
        data.matches.forEach((m: { id: string; score: number }) => {
          map[m.id] = m.score;
        });
        setSmartMatches(map);
      }
    } catch {
      setSmartMatches(null);
    } finally {
      setSearching(false);
    }
  };

  const displayedNotes = [...state.notes]
    .filter((n) => {
      if (smartMatches) return true;
      const q = searchQuery.trim().toLowerCase();
      if (!q) return true;
      return (
        n.title.toLowerCase().includes(q) ||
        n.subject.toLowerCase().includes(q) ||
        n.content.toLowerCase().includes(q)
      );
    })
    .sort((a, b) => {
      if (smartMatches) {
        return (smartMatches[b.id] ?? 0) - (smartMatches[a.id] ?? 0);
      }
      return 0;
    });

  return (
    <div className="pb-24 lg:pb-10 px-4 lg:px-8 pt-5 max-w-6xl mx-auto space-y-5">
      {/* Profile Header Card */}
      <div className="rounded-[26px] bg-white p-5 sm:p-6 student-card-shadow border border-[#E8F0FF] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <img
            src={AVATAR_IMG}
            alt="Student Profile Avatar"
            referrerPolicy="no-referrer"
            className="w-16 h-16 rounded-full object-cover ring-4 ring-[#DCEBFF]"
          />
          <div>
            <input
              type="text"
              value={state.profile.displayName}
              onChange={(e) => updateProfile({ displayName: e.target.value.slice(0, 40) })}
              aria-label="Student First Name"
              className="text-xl font-extrabold text-[#0C1A3E] bg-transparent border-b border-transparent focus:border-[#1E62FF] focus:outline-none max-w-[200px]"
            />
            <p className="text-xs font-semibold text-[#1E62FF] mt-0.5">
              {state.profile.studentClass} · {state.profile.board} · {state.profile.answerLanguage}
            </p>
          </div>
        </div>

        <div className="w-full sm:w-auto flex flex-col sm:flex-row gap-2">
          <PWAInstallButton compact />
          {user ? (
            <button
              type="button"
              onClick={signOutCloud}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-2xl bg-slate-100 text-slate-700 text-xs font-bold hover:bg-slate-200 min-h-[40px]"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign Out</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={signInWithGoogle}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-2xl bg-[#1E62FF] text-white text-xs font-bold hover:bg-[#0044E5] min-h-[40px] shadow-xs"
            >
              <Cloud className="w-3.5 h-3.5" />
              <span>Sync with Google (Free)</span>
            </button>
          )}
        </div>
      </div>

      {/* Cloud Sync Banner */}
      <div className="rounded-[20px] bg-[#F4F8FF] border border-[#DCE7FF] px-4 py-3 flex items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-2 text-slate-700 font-medium">
          {user && syncStatus === 'synced' ? (
            <>
              <Cloud className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>Cloud Sync Active via Firebase Firestore (Free Spark Plan).</span>
            </>
          ) : (
            <>
              <CloudOff className="w-4 h-4 text-[#1E62FF] shrink-0" />
              <span>
                {syncError || 'Saved automatically on this device. Sign in with Google anytime to sync across devices.'}
              </span>
            </>
          )}
        </div>
      </div>

      {/* Preferences Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Class 1-12 Selector */}
        <div className="rounded-[24px] bg-white p-5 student-card-shadow border border-[#E8F0FF] space-y-3">
          <h2 className="text-base font-extrabold text-[#0C1A3E]">Select Your Class (1–12)</h2>
          <div className="grid grid-cols-4 gap-2">
            {ALL_CLASSES.map((cls) => (
              <button
                key={cls}
                type="button"
                onClick={() => updateProfile({ studentClass: cls })}
                className={`py-2.5 rounded-2xl text-xs font-bold min-h-[40px] transition-all ${
                  state.profile.studentClass === cls
                    ? 'bg-[#1E62FF] text-white shadow-sm'
                    : 'bg-[#F4F8FF] text-[#0C1A3E] hover:bg-[#E5EEFF]'
                }`}
              >
                {cls}
              </button>
            ))}
          </div>
        </div>

        {/* Board, Answer Language & Bilingual UI Toggle */}
        <div className="rounded-[24px] bg-white p-5 student-card-shadow border border-[#E8F0FF] space-y-4">
          <div>
            <h2 className="text-sm font-extrabold text-[#0C1A3E] mb-2">Education Board</h2>
            <div className="grid grid-cols-3 gap-2">
              {ALL_BOARDS.map((b) => (
                <button
                  key={b}
                  type="button"
                  onClick={() => updateProfile({ board: b })}
                  className={`py-2.5 rounded-2xl text-xs font-bold min-h-[40px] ${
                    state.profile.board === b ? 'bg-[#1E62FF] text-white' : 'bg-[#F4F8FF] text-[#0C1A3E]'
                  }`}
                >
                  {b}
                </button>
              ))}
            </div>
          </div>

          <div>
            <h2 className="text-sm font-extrabold text-[#0C1A3E] mb-2">AI Explanation Language</h2>
            <div className="grid grid-cols-3 gap-2">
              {ALL_ANSWER_LANGUAGES.map((lang) => (
                <button
                  key={lang}
                  type="button"
                  onClick={() => updateProfile({ answerLanguage: lang })}
                  className={`py-2.5 rounded-2xl text-xs font-bold min-h-[40px] ${
                    state.profile.answerLanguage === lang ? 'bg-[#1E62FF] text-white' : 'bg-[#F4F8FF] text-[#0C1A3E]'
                  }`}
                >
                  {lang === 'Hindi' ? 'हिंदी' : lang}
                </button>
              ))}
            </div>
          </div>

          <div>
            <h2 className="text-sm font-extrabold text-[#0C1A3E] mb-2">App Interface Language (Bilingual UI)</h2>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => updateProfile({ uiLanguage: 'en' })}
                className={`py-2.5 rounded-2xl text-xs font-bold min-h-[40px] ${
                  state.profile.uiLanguage === 'en' ? 'bg-[#0C1A3E] text-white' : 'bg-slate-100 text-slate-700'
                }`}
              >
                English Interface
              </button>
              <button
                type="button"
                onClick={() => updateProfile({ uiLanguage: 'hi' })}
                className={`py-2.5 rounded-2xl text-xs font-bold min-h-[40px] ${
                  state.profile.uiLanguage === 'hi' ? 'bg-[#0C1A3E] text-white' : 'bg-slate-100 text-slate-700'
                }`}
              >
                हिंदी इंटरफ़ेस
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Saved Notes Library with Smart Semantic Search (gemini-embedding-2) */}
      <div className="rounded-[26px] bg-white p-5 sm:p-6 student-card-shadow border border-[#E8F0FF] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-extrabold text-[#0C1A3E] flex items-center gap-2">
            <BookMarked className="w-5 h-5 text-[#7C3AED]" />
            <span>Saved Notes Library ({state.notes.length})</span>
          </h2>

          {state.notes.length > 0 && (
            <form onSubmit={runSmartSearch} className="flex items-center gap-2 w-full sm:w-auto">
              <div className="relative flex-1 sm:w-64">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    if (!e.target.value.trim()) setSmartMatches(null);
                  }}
                  placeholder="Smart search saved notes..."
                  aria-label="Search saved notes"
                  className="w-full pl-9 pr-3 py-2 rounded-xl bg-[#F4F8FF] border border-[#DCE7FF] text-xs text-[#0C1A3E]"
                />
              </div>
              <button
                type="submit"
                disabled={searching}
                className="px-3 py-2 rounded-xl bg-[#7C3AED] text-white text-xs font-bold inline-flex items-center gap-1 whitespace-nowrap min-h-[36px]"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>{searching ? 'Matching...' : 'AI Match'}</span>
              </button>
            </form>
          )}
        </div>

        {state.notes.length === 0 ? (
          <p className="text-sm text-slate-500 py-6 text-center">
            No saved notes yet. Tap <strong>Save to Library</strong> on any Notes, Math, Science, or Chat answer!
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {displayedNotes.map((note) => (
              <div
                key={note.id}
                className="rounded-2xl bg-[#F8FAFF] border border-[#E4EEFF] p-4 flex flex-col justify-between gap-2.5"
              >
                <button
                  type="button"
                  onClick={() => setSelectedNote(note)}
                  className="text-left"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-extrabold text-[#0C1A3E] line-clamp-1">{note.title}</h3>
                    {smartMatches && typeof smartMatches[note.id] === 'number' && (
                      <span className="text-[11px] font-extrabold text-[#7C3AED] tabular-nums shrink-0">
                        {smartMatches[note.id]}% match
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {note.subject} · {note.studentClass} · {note.language}
                  </p>
                  <p className="text-xs text-slate-600 mt-1.5 line-clamp-2">{note.content.replace(/[#*]/g, '')}</p>
                </button>

                <div className="flex items-center justify-between pt-2 border-t border-slate-200/70">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        downloadFormattedPdf({
                          title: note.title,
                          subtitle: `${note.studentClass} · ${note.subject}`,
                          bodyText: note.content,
                        })
                      }
                      aria-label={`Download PDF for ${note.title}`}
                      className="p-2 rounded-xl bg-white text-purple-700 hover:bg-purple-50"
                    >
                      <Download className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => speakText(note.content, note.language)}
                      aria-label={`Read aloud ${note.title}`}
                      className="p-2 rounded-xl bg-white text-amber-700 hover:bg-amber-50"
                    >
                      <Volume2 className="w-4 h-4" />
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => removeSavedNote(note.id)}
                    aria-label={`Delete note ${note.title}`}
                    className="p-2 rounded-xl bg-white text-slate-400 hover:text-rose-600"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Note Preview Modal */}
      {selectedNote && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0C1A3E]/50 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
          aria-label={selectedNote.title}
        >
          <div className="w-full max-w-2xl max-h-[85vh] rounded-[28px] bg-white p-6 shadow-2xl flex flex-col">
            <div className="flex items-start justify-between gap-3 mb-3">
              <div>
                <h3 className="text-lg font-extrabold text-[#0C1A3E]">{selectedNote.title}</h3>
                <p className="text-xs text-slate-500">
                  {selectedNote.subject} · {selectedNote.studentClass} · {selectedNote.language}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedNote(null)}
                className="px-3.5 py-2 rounded-xl bg-slate-100 text-xs font-bold text-slate-700"
              >
                Close
              </button>
            </div>
            <div className="overflow-y-auto flex-1 student-prose text-sm pr-1">
              <ReactMarkdown remarkPlugins={[remarkGfm]}>{formatAcademicMarkdown(selectedNote.content)}</ReactMarkdown>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
