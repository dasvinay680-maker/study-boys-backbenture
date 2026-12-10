import React, { useState } from 'react';
import { CheckCircle2, ChevronLeft, ChevronRight, Layers, RotateCw, Shuffle, Sparkles } from 'lucide-react';
import { useStudent } from '../context/StudentContext';
import { FlashcardDeck, FlashcardItem, SUBJECT_LIST } from '../types';
import { ErrorBanner, ModuleShell, SkeletonLoader } from '../components/ModuleShell';

export const FlashcardMakerModule: React.FC<{
  onBack: () => void;
  onOpenQuickSwitcher: () => void;
}> = ({ onBack, onOpenQuickSwitcher }) => {
  const { state, saveFlashcardDeck, updateFlashcardDeck } = useStudent();
  const [sourceType, setSourceType] = useState<'chapter' | 'notes' | 'questions'>('chapter');
  const [subject, setSubject] = useState('Science');
  const [inputText, setInputText] = useState('');
  const [selectedNoteId, setSelectedNoteId] = useState('');
  const [count, setCount] = useState(8);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [activeDeck, setActiveDeck] = useState<FlashcardDeck | null>(state.flashcards[0] || null);
  const [revisionOnly, setRevisionOnly] = useState(false);
  const [cardIdx, setCardIdx] = useState(0);
  const [flipped, setFlipped] = useState(false);

  const generateDeck = async (e?: React.FormEvent) => {
    e?.preventDefault();
    let payloadText = inputText.trim();
    if (sourceType === 'notes') {
      const picked = state.notes.find((n) => n.id === selectedNoteId);
      if (!picked) {
        setError('Please select one of your saved notes first (or switch to Chapter Name).');
        return;
      }
      payloadText = `${picked.title}\n${picked.content}`;
    }
    if (!payloadText) {
      setError('Please enter a chapter name or paste study material to generate flashcards.');
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/flashcards', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sourceType,
          subject,
          inputText: payloadText,
          count,
          studentClass: state.profile.studentClass,
          board: state.profile.board,
          language: state.profile.answerLanguage,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not generate flashcards.');

      const cards: FlashcardItem[] = (data.cards || []).map(
        (c: { id?: string; front: string; back: string; hint?: string }, idx: number) => ({
          id: c.id || `fc_${idx + 1}`,
          front: c.front,
          back: c.back,
          hint: c.hint || '',
          status: 'unseen',
        })
      );

      if (cards.length === 0) throw new Error('No flashcards were generated. Try a more specific topic.');

      const saved = saveFlashcardDeck({
        title: data.title || `${subject} Flashcards`,
        subject,
        totalCards: cards.length,
        masteredCount: 0,
        cards,
      });
      setActiveDeck(saved);
      setRevisionOnly(false);
      setCardIdx(0);
      setFlipped(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Flashcard generation failed.');
    } finally {
      setLoading(false);
    }
  };

  const visibleCards = activeDeck
    ? revisionOnly
      ? activeDeck.cards.filter((c) => c.status === 'revise')
      : activeDeck.cards
    : [];
  const safeIdx = visibleCards.length > 0 ? Math.min(cardIdx, visibleCards.length - 1) : 0;
  const currentCard = visibleCards[safeIdx];

  const markCardStatus = (status: 'got_it' | 'revise') => {
    if (!activeDeck || !currentCard) return;
    const updatedCards = activeDeck.cards.map((c) =>
      c.id === currentCard.id ? { ...c, status } : c
    );
    const masteredCount = updatedCards.filter((c) => c.status === 'got_it').length;
    const nextDeck: FlashcardDeck = { ...activeDeck, cards: updatedCards, masteredCount };
    setActiveDeck(nextDeck);
    updateFlashcardDeck(nextDeck);
    setFlipped(false);
    if (safeIdx < visibleCards.length - 1) {
      setCardIdx(safeIdx + 1);
    }
  };

  const shuffleDeck = () => {
    if (!activeDeck) return;
    const shuffled = [...activeDeck.cards].sort(() => Math.random() - 0.5);
    const nextDeck = { ...activeDeck, cards: shuffled };
    setActiveDeck(nextDeck);
    setCardIdx(0);
    setFlipped(false);
  };

  return (
    <ModuleShell
      title="AI Flashcard Maker"
      subtitle="3D flip cards · Got It / Need Revision mastery mode"
      onBack={onBack}
      onOpenQuickSwitcher={onOpenQuickSwitcher}
    >
      <div className="space-y-5">
        {/* Generator Card */}
        <form
          onSubmit={generateDeck}
          className="rounded-[26px] bg-gradient-to-br from-[#FFF6D8] to-white p-5 border border-amber-200 student-card-shadow space-y-4"
        >
          <div className="flex flex-wrap gap-1.5">
            {([
              { id: 'chapter', label: 'From Chapter Name' },
              { id: 'notes', label: 'From Saved Notes' },
              { id: 'questions', label: 'From My Text / PDF Notes' },
            ] as const).map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setSourceType(s.id)}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold min-h-[38px] ${
                  sourceType === s.id
                    ? 'bg-amber-500 text-white'
                    : 'bg-white text-slate-700 border border-amber-200'
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="fc-subject" className="block text-xs font-bold text-amber-950 mb-1">
                Subject
              </label>
              <select
                id="fc-subject"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-2xl bg-white border border-amber-200 text-sm font-semibold text-[#0C1A3E]"
              >
                {SUBJECT_LIST.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="fc-count" className="block text-xs font-bold text-amber-950 mb-1">
                Number of Cards: <span className="tabular-nums">{count}</span>
              </label>
              <input
                id="fc-count"
                type="range"
                min={4}
                max={12}
                value={count}
                onChange={(e) => setCount(Number(e.target.value))}
                className="w-full accent-amber-500 mt-2"
              />
            </div>
          </div>

          {sourceType === 'notes' ? (
            <div>
              <label htmlFor="fc-note-pick" className="block text-xs font-bold text-amber-950 mb-1">
                Choose a Saved Note
              </label>
              {state.notes.length === 0 ? (
                <p className="text-xs text-slate-600 bg-white p-3 rounded-2xl border border-amber-100">
                  You have no saved notes yet. Generate notes in AI Notes Maker first, or switch to Chapter Name!
                </p>
              ) : (
                <select
                  id="fc-note-pick"
                  value={selectedNoteId}
                  onChange={(e) => setSelectedNoteId(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-2xl bg-white border border-amber-200 text-sm text-[#0C1A3E]"
                >
                  <option value="">-- Select saved note --</option>
                  {state.notes.map((n) => (
                    <option key={n.id} value={n.id}>{n.title}</option>
                  ))}
                </select>
              )}
            </div>
          ) : (
            <div>
              <label htmlFor="fc-text" className="block text-xs font-bold text-amber-950 mb-1">
                {sourceType === 'chapter' ? 'Chapter Name' : 'Paste Questions or Notes'}
              </label>
              <textarea
                id="fc-text"
                rows={sourceType === 'chapter' ? 2 : 4}
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                placeholder={
                  sourceType === 'chapter'
                    ? 'e.g., Electricity, Metals and Non-Metals, Mughal Empire'
                    : 'Paste your notes, PDF text, or practice questions here...'
                }
                className="w-full p-3.5 rounded-2xl bg-white border border-amber-200 text-sm text-[#0C1A3E]"
              />
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full sm:w-auto px-6 py-3 rounded-2xl bg-gradient-to-r from-[#1E62FF] to-[#0044E5] text-white font-bold text-sm shadow-md inline-flex items-center justify-center gap-2 min-h-[46px] disabled:opacity-50"
          >
            <Sparkles className="w-4 h-4" />
            <span>{loading ? 'Creating Flashcards...' : 'Generate Flashcard Deck'}</span>
          </button>
        </form>

        {loading && <SkeletonLoader label="Creating interactive 3D Q&A flashcards..." />}
        {error && <ErrorBanner message={error} onRetry={() => generateDeck()} />}

        {/* Active Deck Interactive 3D Viewer */}
        {activeDeck && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 px-1">
              <div>
                <h2 className="text-base font-extrabold text-[#0C1A3E]">{activeDeck.title}</h2>
                <p className="text-xs text-slate-500 tabular-nums">
                  Mastered {activeDeck.masteredCount} of {activeDeck.totalCards} cards
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={shuffleDeck}
                  className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-white border border-[#DCE7FF] text-xs font-bold text-[#0C1A3E]"
                >
                  <Shuffle className="w-3.5 h-3.5" />
                  <span>Shuffle</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setRevisionOnly((v) => !v);
                    setCardIdx(0);
                    setFlipped(false);
                  }}
                  className={`px-3 py-2 rounded-xl text-xs font-bold ${
                    revisionOnly
                      ? 'bg-amber-500 text-white'
                      : 'bg-white border border-[#DCE7FF] text-slate-700'
                  }`}
                >
                  {revisionOnly ? 'Showing Revision Only' : 'Revision Mode'}
                </button>
              </div>
            </div>

            {visibleCards.length === 0 ? (
              <div className="rounded-[24px] bg-white p-8 text-center student-card-shadow border border-[#E8F0FF]">
                <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto mb-2" />
                <p className="text-sm font-bold text-[#0C1A3E]">No cards left in Revision Mode!</p>
                <button
                  type="button"
                  onClick={() => setRevisionOnly(false)}
                  className="mt-3 px-4 py-2 rounded-xl bg-[#1E62FF] text-white text-xs font-bold"
                >
                  Show All Cards
                </button>
              </div>
            ) : (
              <>
                <div className="flashcard-perspective max-w-xl mx-auto">
                  <button
                    type="button"
                    onClick={() => setFlipped((f) => !f)}
                    aria-label="Flip flashcard"
                    className="w-full h-64 sm:h-72 text-left relative focus:outline-none"
                  >
                    <div className={`flashcard-inner w-full h-full relative ${flipped ? 'is-flipped' : ''}`}>
                      {/* Front */}
                      <div className="flashcard-face absolute inset-0 rounded-[28px] bg-gradient-to-br from-[#1E62FF] to-[#0044E5] text-white p-6 student-hero-shadow flex flex-col justify-between">
                        <div className="flex items-center justify-between text-xs font-bold text-white/80">
                          <span>Question {safeIdx + 1} / {visibleCards.length}</span>
                          <span className="inline-flex items-center gap-1">
                            <RotateCw className="w-3.5 h-3.5" /> Tap to flip
                          </span>
                        </div>
                        <p className="text-lg sm:text-xl font-extrabold leading-snug text-center">
                          {currentCard.front}
                        </p>
                        <p className="text-xs text-white/75 text-center">
                          {currentCard.hint ? `Hint: ${currentCard.hint}` : 'Think of the answer, then tap!'}
                        </p>
                      </div>

                      {/* Back */}
                      <div className="flashcard-face flashcard-back absolute inset-0 rounded-[28px] bg-white text-[#0C1A3E] p-6 student-card-shadow border-2 border-[#BFD6FF] flex flex-col justify-between">
                        <div className="flex items-center justify-between text-xs font-bold text-[#1E62FF]">
                          <span>Answer</span>
                          <span>Tap to flip back</span>
                        </div>
                        <p className="text-base sm:text-lg font-bold leading-relaxed text-center">
                          {currentCard.back}
                        </p>
                        <p className="text-xs text-slate-400 text-center">Mark mastery below</p>
                      </div>
                    </div>
                  </button>
                </div>

                {/* Mastery & Navigation Controls */}
                <div className="max-w-xl mx-auto flex flex-wrap items-center justify-between gap-2.5">
                  <button
                    type="button"
                    disabled={safeIdx === 0}
                    onClick={() => {
                      setCardIdx((i) => Math.max(0, i - 1));
                      setFlipped(false);
                    }}
                    aria-label="Previous flashcard"
                    className="min-w-[44px] min-h-[44px] rounded-2xl bg-white border border-[#DCE7FF] flex items-center justify-center disabled:opacity-40"
                  >
                    <ChevronLeft className="w-5 h-5" />
                  </button>

                  <div className="flex items-center gap-2 flex-1 justify-center">
                    <button
                      type="button"
                      onClick={() => markCardStatus('revise')}
                      className="flex-1 max-w-[160px] py-3 px-4 rounded-2xl bg-amber-100 text-amber-900 font-extrabold text-xs sm:text-sm hover:bg-amber-200 min-h-[44px]"
                    >
                      Need Revision
                    </button>
                    <button
                      type="button"
                      onClick={() => markCardStatus('got_it')}
                      className="flex-1 max-w-[160px] py-3 px-4 rounded-2xl bg-emerald-600 text-white font-extrabold text-xs sm:text-sm hover:bg-emerald-700 min-h-[44px]"
                    >
                      Got It!
                    </button>
                  </div>

                  <button
                    type="button"
                    disabled={safeIdx >= visibleCards.length - 1}
                    onClick={() => {
                      setCardIdx((i) => Math.min(visibleCards.length - 1, i + 1));
                      setFlipped(false);
                    }}
                    aria-label="Next flashcard"
                    className="min-w-[44px] min-h-[44px] rounded-2xl bg-white border border-[#DCE7FF] flex items-center justify-center disabled:opacity-40"
                  >
                    <ChevronRight className="w-5 h-5" />
                  </button>
                </div>
              </>
            )}

            {/* Saved Decks Strip */}
            {state.flashcards.length > 1 && (
              <div className="pt-2">
                <p className="text-xs font-bold text-slate-500 mb-2">Your Saved Decks</p>
                <div className="flex gap-2 overflow-x-auto no-scrollbar">
                  {state.flashcards.map((d) => (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => {
                        setActiveDeck(d);
                        setCardIdx(0);
                        setFlipped(false);
                        setRevisionOnly(false);
                      }}
                      className={`px-3.5 py-2 rounded-2xl text-xs font-bold whitespace-nowrap border ${
                        activeDeck.id === d.id
                          ? 'bg-[#1E62FF] text-white border-[#1E62FF]'
                          : 'bg-white text-slate-700 border-[#DCE7FF]'
                      }`}
                    >
                      <Layers className="w-3.5 h-3.5 inline mr-1" />
                      {d.title} ({d.masteredCount}/{d.totalCards})
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </ModuleShell>
  );
};
