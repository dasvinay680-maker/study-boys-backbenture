import React, { useState } from 'react';
import { BookOpen, Sparkles } from 'lucide-react';
import { useStudent } from '../context/StudentContext';
import { ALL_ANSWER_LANGUAGES, ALL_CLASSES, SUBJECT_LIST } from '../types';
import { ErrorBanner, ModuleShell, ResponseActionBar, SkeletonLoader } from '../components/ModuleShell';

interface StructuredNotes {
  title: string;
  summary: string;
  definitions: Array<{ term: string; meaning: string }>;
  shortQA: Array<{ question: string; answer: string }>;
  longQA: Array<{ question: string; answer: string }>;
  examQuestions: string[];
  revisionBullets: string[];
}

export const NotesMakerModule: React.FC<{
  onBack: () => void;
  onOpenQuickSwitcher: () => void;
}> = ({ onBack, onOpenQuickSwitcher }) => {
  const { state, logActivity } = useStudent();
  const [selectedClass, setSelectedClass] = useState(state.profile.studentClass);
  const [subject, setSubject] = useState('Science');
  const [chapter, setChapter] = useState('');
  const [language, setLanguage] = useState(state.profile.answerLanguage);
  const [length, setLength] = useState<'short' | 'detailed'>('detailed');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notes, setNotes] = useState<StructuredNotes | null>(null);

  const generateNotes = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!chapter.trim()) {
      setError('Please enter a Chapter Name (e.g., Light – Reflection and Refraction).');
      return;
    }
    setLoading(true);
    setError(null);
    setNotes(null);
    try {
      const res = await fetch('/api/notes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          studentClass: selectedClass,
          board: state.profile.board,
          subject,
          chapter: chapter.trim(),
          language,
          length,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not generate notes.');
      setNotes(data as StructuredNotes);
      logActivity('AI Notes Maker', subject, `Generated ${length} notes for ${chapter.trim()}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate notes.');
    } finally {
      setLoading(false);
    }
  };

  const formatNotesPlain = (n: StructuredNotes) => {
    const lines: string[] = [
      `# ${n.title}`,
      `\n## Chapter Summary\n${n.summary}`,
      `\n## Important Definitions\n${n.definitions.map((d) => `- **${d.term}**: ${d.meaning}`).join('\n')}`,
      `\n## Short Q&A\n${n.shortQA.map((q, i) => `${i + 1}. Q: ${q.question}\n   A: ${q.answer}`).join('\n')}`,
      `\n## Long Q&A\n${n.longQA.map((q, i) => `${i + 1}. Q: ${q.question}\n   A: ${q.answer}`).join('\n')}`,
      `\n## Important Exam Questions\n${n.examQuestions.map((q, i) => `${i + 1}. ${q}`).join('\n')}`,
      `\n## Quick Revision Bullets\n${n.revisionBullets.map((b) => `- ${b}`).join('\n')}`,
    ];
    return lines.join('\n');
  };

  return (
    <ModuleShell
      title="AI Notes Maker"
      subtitle="Structured CBSE & State Board chapter notes with PDF export"
      onBack={onBack}
      onOpenQuickSwitcher={onOpenQuickSwitcher}
    >
      <div className="space-y-5">
        <form
          onSubmit={generateNotes}
          className="rounded-[26px] bg-gradient-to-br from-[#F4EBFF] to-[#FBF8FF] p-5 border border-[#DFC8FF] student-card-shadow space-y-4"
        >
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label htmlFor="notes-class" className="block text-xs font-bold text-purple-900 mb-1.5">
                Class
              </label>
              <select
                id="notes-class"
                value={selectedClass}
                onChange={(e) => setSelectedClass(e.target.value as typeof selectedClass)}
                className="w-full px-3.5 py-2.5 rounded-2xl bg-white border border-purple-200 text-sm font-semibold text-[#0C1A3E]"
              >
                {ALL_CLASSES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="notes-subject" className="block text-xs font-bold text-purple-900 mb-1.5">
                Subject
              </label>
              <select
                id="notes-subject"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-2xl bg-white border border-purple-200 text-sm font-semibold text-[#0C1A3E]"
              >
                {SUBJECT_LIST.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="notes-lang" className="block text-xs font-bold text-purple-900 mb-1.5">
                Notes Language
              </label>
              <select
                id="notes-lang"
                value={language}
                onChange={(e) => setLanguage(e.target.value as typeof language)}
                className="w-full px-3.5 py-2.5 rounded-2xl bg-white border border-purple-200 text-sm font-semibold text-[#0C1A3E]"
              >
                {ALL_ANSWER_LANGUAGES.map((l) => (
                  <option key={l} value={l}>{l}</option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="notes-chapter" className="block text-xs font-bold text-purple-900 mb-1.5">
              Chapter Name
            </label>
            <input
              id="notes-chapter"
              type="text"
              value={chapter}
              onChange={(e) => setChapter(e.target.value)}
              placeholder="e.g., Force and Laws of Motion, French Revolution, Fractions..."
              className="w-full px-4 py-3 rounded-2xl bg-white border border-purple-200 text-sm text-[#0C1A3E] focus:outline-none focus:ring-2 focus:ring-purple-400"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex bg-white p-1 rounded-2xl border border-purple-200">
              <button
                type="button"
                onClick={() => setLength('short')}
                className={`px-4 py-2 rounded-xl text-xs font-bold transition-all ${
                  length === 'short' ? 'bg-[#7C3AED] text-white shadow-xs' : 'text-slate-600'
                }`}
              >
                Short Notes
              </button>
              <button
                type="button"
                onClick={() => setLength('detailed')}
                className={`px-4 py-2 rounded-xl text-xs font-bold transition-all ${
                  length === 'detailed' ? 'bg-[#7C3AED] text-white shadow-xs' : 'text-slate-600'
                }`}
              >
                Detailed Notes
              </button>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="flex-1 sm:flex-none px-6 py-3 rounded-2xl bg-gradient-to-r from-[#7C3AED] to-[#5B21B6] text-white font-bold text-sm shadow-md hover:opacity-95 disabled:opacity-50 inline-flex items-center justify-center gap-2 min-h-[46px]"
            >
              <Sparkles className="w-4 h-4" />
              <span>{loading ? 'Generating Notes...' : 'Generate Chapter Notes'}</span>
            </button>
          </div>
        </form>

        {loading && <SkeletonLoader label="Preparing your 6-section exam study notes..." />}
        {error && <ErrorBanner message={error} onRetry={() => generateNotes()} />}

        {notes && (
          <article className="rounded-[26px] bg-white p-5 sm:p-6 student-card-shadow border border-[#E8F0FF] space-y-6">
            <div className="flex items-start gap-3">
              <div className="w-11 h-11 rounded-2xl bg-[#EFE2FF] text-[#7C3AED] flex items-center justify-center shrink-0">
                <BookOpen className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-xl font-extrabold text-[#0C1A3E]">{notes.title}</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  {selectedClass} · {subject} · {language} · {length === 'short' ? 'Short Notes' : 'Detailed Notes'}
                </p>
              </div>
            </div>

            <section>
              <h3 className="text-sm font-extrabold text-[#7C3AED] mb-2">1. Chapter Summary</h3>
              <p className="text-sm text-slate-700 leading-relaxed">{notes.summary}</p>
            </section>

            <section>
              <h3 className="text-sm font-extrabold text-[#7C3AED] mb-2">2. Important Definitions</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {notes.definitions.map((d, i) => (
                  <div key={i} className="rounded-2xl bg-[#F9F6FF] border border-purple-100 p-3.5">
                    <p className="text-sm font-bold text-[#0C1A3E]">{d.term}</p>
                    <p className="text-xs text-slate-600 mt-1 leading-relaxed">{d.meaning}</p>
                  </div>
                ))}
              </div>
            </section>

            <section>
              <h3 className="text-sm font-extrabold text-[#7C3AED] mb-2">3. Short Q&A</h3>
              <div className="space-y-2.5">
                {notes.shortQA.map((item, i) => (
                  <div key={i} className="rounded-2xl bg-slate-50 p-3.5">
                    <p className="text-sm font-bold text-[#0C1A3E]">Q{i + 1}. {item.question}</p>
                    <p className="text-sm text-slate-700 mt-1 leading-relaxed">{item.answer}</p>
                  </div>
                ))}
              </div>
            </section>

            <section>
              <h3 className="text-sm font-extrabold text-[#7C3AED] mb-2">4. Long Q&A</h3>
              <div className="space-y-3">
                {notes.longQA.map((item, i) => (
                  <div key={i} className="rounded-2xl bg-[#F4F8FF] p-4 border border-[#E2ECFF]">
                    <p className="text-sm font-bold text-[#0C1A3E]">Q{i + 1}. {item.question}</p>
                    <p className="text-sm text-slate-700 mt-1.5 leading-relaxed whitespace-pre-line">{item.answer}</p>
                  </div>
                ))}
              </div>
            </section>

            <section>
              <h3 className="text-sm font-extrabold text-[#7C3AED] mb-2">5. Important Exam Questions</h3>
              <ol className="list-decimal ml-5 space-y-1.5 text-sm text-slate-700">
                {notes.examQuestions.map((q, i) => (
                  <li key={i}>{q}</li>
                ))}
              </ol>
            </section>

            <section>
              <h3 className="text-sm font-extrabold text-[#7C3AED] mb-2">6. Quick Revision Bullets</h3>
              <ul className="list-disc ml-5 space-y-1.5 text-sm text-slate-700">
                {notes.revisionBullets.map((b, i) => (
                  <li key={i}>{b}</li>
                ))}
              </ul>
            </section>

            <ResponseActionBar
              textToCopy={formatNotesPlain(notes)}
              savePayload={{
                title: notes.title,
                subject,
                chapter: chapter.trim(),
                sourceModule: 'AI Notes Maker',
                content: formatNotesPlain(notes),
              }}
              pdfPayload={{
                title: notes.title,
                subtitle: `${selectedClass} (${state.profile.board}) · ${subject} · ${language}`,
                bodyText: formatNotesPlain(notes),
              }}
            />
          </article>
        )}
      </div>
    </ModuleShell>
  );
};
