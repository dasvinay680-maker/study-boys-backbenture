import React, { useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { BookOpen, Sparkles } from 'lucide-react';
import { useStudent } from '../context/StudentContext';
import { ErrorBanner, ModuleShell, ResponseActionBar, SkeletonLoader } from '../components/ModuleShell';

const ENGLISH_MODES = [
  'Grammar',
  'Vocabulary',
  'Sentence Formation',
  'Tenses',
  'Translation',
  'Reading Comprehension',
  'Writing Practice',
  'Spelling & Grammar Correction',
] as const;

interface EnglishResponse {
  lessonMarkdown: string;
  glossary: Array<{ word: string; hindiMeaning: string; usageExample: string }>;
}

export const EnglishTeacherModule: React.FC<{
  onBack: () => void;
  onOpenQuickSwitcher: () => void;
}> = ({ onBack, onOpenQuickSwitcher }) => {
  const { state, logActivity } = useStudent();
  const [mode, setMode] = useState<(typeof ENGLISH_MODES)[number]>('Grammar');
  const [prompt, setPrompt] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<EnglishResponse | null>(null);

  const runEnglishTeacher = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!prompt.trim()) {
      setError('Please enter a topic, sentence, or writing request first.');
      return;
    }
    setLoading(true);
    setError(null);
    setResult(null);
    try {
      const res = await fetch('/api/english', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          studentClass: state.profile.studentClass,
          board: state.profile.board,
          mode,
          prompt: prompt.trim(),
          language: state.profile.answerLanguage,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not generate English lesson.');
      setResult(data as EnglishResponse);
      logActivity('English Teacher', 'English', `${mode}: ${prompt.trim().slice(0, 80)}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'English Teacher failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <ModuleShell
      title="AI English Teacher"
      subtitle="Every lesson includes difficult words with simple Hindi meanings"
      onBack={onBack}
      onOpenQuickSwitcher={onOpenQuickSwitcher}
    >
      <div className="space-y-5">
        <form
          onSubmit={runEnglishTeacher}
          className="rounded-[26px] bg-gradient-to-br from-[#E2F3FF] to-[#F5FBFF] p-5 border border-sky-200 student-card-shadow space-y-4"
        >
          <div className="flex flex-wrap gap-1.5">
            {ENGLISH_MODES.map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMode(m)}
                className={`px-3 py-2 rounded-xl text-xs font-bold transition-all min-h-[38px] ${
                  mode === m
                    ? 'bg-[#0284C7] text-white shadow-xs'
                    : 'bg-white text-slate-700 border border-sky-200 hover:bg-sky-50'
                }`}
              >
                {m}
              </button>
            ))}
          </div>

          <div>
            <label htmlFor="english-prompt" className="block text-xs font-bold text-sky-950 mb-1.5">
              Enter your {mode} topic, sentence, or draft
            </label>
            <textarea
              id="english-prompt"
              rows={3}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder={
                mode === 'Writing Practice'
                  ? 'e.g., Write a formal letter to the Principal requesting 2 days leave...'
                  : mode === 'Spelling & Grammar Correction'
                  ? 'Paste your English sentences here to check grammar & spelling...'
                  : `e.g., Explain Present Perfect Tense with daily examples...`
              }
              className="w-full p-4 rounded-2xl bg-white border border-sky-200 text-sm text-[#0C1A3E]"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full sm:w-auto px-6 py-3 rounded-2xl bg-gradient-to-r from-[#0284C7] to-[#1E62FF] text-white font-bold text-sm shadow-md inline-flex items-center justify-center gap-2 min-h-[46px] disabled:opacity-50"
          >
            <Sparkles className="w-4 h-4" />
            <span>{loading ? 'Preparing Lesson...' : 'Learn with AI English Teacher'}</span>
          </button>
        </form>

        {loading && <SkeletonLoader label="Preparing English explanation & Hindi word meanings..." />}
        {error && <ErrorBanner message={error} onRetry={() => runEnglishTeacher()} />}

        {result && (
          <div className="space-y-4">
            <div className="rounded-[26px] bg-white p-5 sm:p-6 student-card-shadow border border-[#E8F0FF]">
              <div className="student-prose text-sm">
                <ReactMarkdown remarkPlugins={[remarkGfm]}>{result.lessonMarkdown}</ReactMarkdown>
              </div>
              <ResponseActionBar
                textToCopy={result.lessonMarkdown}
                savePayload={{
                  title: `English (${mode}): ${prompt.slice(0, 48)}`,
                  subject: 'English',
                  chapter: mode,
                  sourceModule: 'English Teacher',
                  content: `${result.lessonMarkdown}\n\n**Key Vocabulary (Hindi Meanings):**\n${result.glossary
                    .map((g) => `- **${g.word}** (${g.hindiMeaning}): ${g.usageExample}`)
                    .join('\n')}`,
                }}
              />
            </div>

            {result.glossary && result.glossary.length > 0 && (
              <div className="rounded-[24px] bg-[#FFF8EB] border border-amber-200 p-5">
                <h2 className="text-sm font-extrabold text-amber-900 mb-3 flex items-center gap-2">
                  <BookOpen className="w-4 h-4 text-amber-700" />
                  <span>Difficult Words & Simple Hindi Meanings</span>
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {result.glossary.map((g, idx) => (
                    <div key={idx} className="rounded-2xl bg-white p-3.5 border border-amber-100">
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="text-sm font-extrabold text-[#0C1A3E]">{g.word}</span>
                        <span className="text-sm font-bold text-[#1E62FF]">{g.hindiMeaning}</span>
                      </div>
                      <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">{g.usageExample}</p>
                    </div>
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
