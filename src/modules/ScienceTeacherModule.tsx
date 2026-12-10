import React, { useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { formatAcademicMarkdown } from '../utils/formatMarkdown';
import { Atom, Brain, Dna, FlaskConical, Sparkles } from 'lucide-react';
import { useStudent } from '../context/StudentContext';
import { ErrorBanner, ModuleShell, ResponseActionBar, SkeletonLoader } from '../components/ModuleShell';

type ScienceBranch = 'Physics' | 'Chemistry' | 'Biology';
type ScienceAction = 'explain' | 'formulas' | 'examples' | 'diagram' | 'revision';

const BRANCH_STYLES: Record<
  ScienceBranch,
  { bg: string; border: string; activeBtn: string; icon: React.ReactNode; placeholder: string }
> = {
  Physics: {
    bg: 'from-[#E0EEFF] to-[#F5F9FF]',
    border: 'border-blue-200',
    activeBtn: 'bg-[#1E62FF] text-white',
    icon: <Atom className="w-4 h-4" />,
    placeholder: "e.g., Newton's Laws of Motion, Ohm's Law, Refraction of Light",
  },
  Chemistry: {
    bg: 'from-[#EFE2FF] to-[#FAF5FF]',
    border: 'border-purple-200',
    activeBtn: 'bg-[#7C3AED] text-white',
    icon: <FlaskConical className="w-4 h-4" />,
    placeholder: 'e.g., Chemical Reactions, Periodic Table, Acids & Bases',
  },
  Biology: {
    bg: 'from-[#D4F9E3] to-[#F3FFF8]',
    border: 'border-emerald-200',
    activeBtn: 'bg-[#059669] text-white',
    icon: <Dna className="w-4 h-4" />,
    placeholder: 'e.g., Human Heart, Photosynthesis, Cell Division',
  },
};

const SCIENCE_ACTIONS: Array<{ id: ScienceAction; label: string }> = [
  { id: 'explain', label: 'Simple Concept' },
  { id: 'formulas', label: 'Formulas & Units' },
  { id: 'examples', label: 'Real-Life Examples' },
  { id: 'diagram', label: 'Diagram Guide' },
  { id: 'revision', label: 'Quick Revision' },
];

export const ScienceTeacherModule: React.FC<{
  onLaunchQuiz: (subject: string, chapter: string) => void;
  onBack: () => void;
  onOpenQuickSwitcher: () => void;
}> = ({ onLaunchQuiz, onBack, onOpenQuickSwitcher }) => {
  const { state, logActivity } = useStudent();
  const [branch, setBranch] = useState<ScienceBranch>('Physics');
  const [action, setAction] = useState<ScienceAction>('explain');
  const [topic, setTopic] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [content, setContent] = useState<string | null>(null);

  const style = BRANCH_STYLES[branch];

  const runScienceTeacher = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!topic.trim()) {
      setError(`Please enter a ${branch} topic or chapter first.`);
      return;
    }
    setLoading(true);
    setError(null);
    setContent(null);
    try {
      const res = await fetch('/api/science', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          studentClass: state.profile.studentClass,
          board: state.profile.board,
          branch,
          topic: topic.trim(),
          action,
          language: state.profile.answerLanguage,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not load science lesson.');
      setContent(data.content);
      logActivity('Science Teacher', branch, `Studied ${topic.trim()} (${action})`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Science Teacher request failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <ModuleShell
      title="AI Science Teacher"
      subtitle="Physics, Chemistry & Biology concepts, diagrams & formulas"
      onBack={onBack}
      onOpenQuickSwitcher={onOpenQuickSwitcher}
    >
      <div className="space-y-5">
        <form
          onSubmit={runScienceTeacher}
          className={`rounded-[26px] bg-gradient-to-br ${style.bg} p-5 border ${style.border} student-card-shadow space-y-4`}
        >
          {/* Color-coded branch tabs */}
          <div className="grid grid-cols-3 gap-2">
            {(['Physics', 'Chemistry', 'Biology'] as ScienceBranch[]).map((b) => (
              <button
                key={b}
                type="button"
                onClick={() => setBranch(b)}
                className={`py-3 px-3 rounded-2xl text-xs sm:text-sm font-extrabold flex items-center justify-center gap-1.5 transition-all min-h-[46px] ${
                  branch === b
                    ? `${BRANCH_STYLES[b].activeBtn} shadow-md`
                    : 'bg-white text-[#0C1A3E] border border-slate-200 hover:bg-slate-50'
                }`}
              >
                {BRANCH_STYLES[b].icon}
                <span>{b}</span>
              </button>
            ))}
          </div>

          <div>
            <label htmlFor="science-topic" className="block text-xs font-bold text-[#0C1A3E] mb-1.5">
              {branch} Topic or Chapter
            </label>
            <input
              id="science-topic"
              type="text"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder={style.placeholder}
              className="w-full px-4 py-3 rounded-2xl bg-white border border-slate-200 text-sm text-[#0C1A3E]"
            />
          </div>

          <div className="flex flex-wrap gap-1.5">
            {SCIENCE_ACTIONS.map((a) => (
              <button
                key={a.id}
                type="button"
                onClick={() => setAction(a.id)}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all min-h-[38px] ${
                  action === a.id
                    ? `${style.activeBtn} shadow-xs`
                    : 'bg-white text-slate-700 border border-slate-200'
                }`}
              >
                {a.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="submit"
              disabled={loading}
              className={`flex-1 sm:flex-none px-6 py-3 rounded-2xl ${style.activeBtn} font-bold text-sm shadow-md inline-flex items-center justify-center gap-2 min-h-[46px] disabled:opacity-50`}
            >
              <Sparkles className="w-4 h-4" />
              <span>{loading ? 'Preparing Lesson...' : `Teach ${branch}`}</span>
            </button>

            <button
              type="button"
              onClick={() => onLaunchQuiz(branch, topic.trim() || `${branch} Basics`)}
              className="px-4 py-3 rounded-2xl bg-white border border-slate-200 text-[#0C1A3E] font-bold text-xs sm:text-sm inline-flex items-center gap-1.5 hover:bg-slate-50 min-h-[46px]"
            >
              <Brain className="w-4 h-4 text-emerald-600" />
              <span>Take Chapter Quiz</span>
            </button>
          </div>
        </form>

        {loading && <SkeletonLoader label={`Your ${branch} teacher is explaining ${topic}...`} />}
        {error && <ErrorBanner message={error} onRetry={() => runScienceTeacher()} />}

        {content && (
          <div className="rounded-[26px] bg-white p-5 sm:p-6 student-card-shadow border border-[#E8F0FF]">
            <div className="student-prose text-sm">
              <ReactMarkdown remarkPlugins={[remarkGfm]}>{formatAcademicMarkdown(content)}</ReactMarkdown>
            </div>
            <ResponseActionBar
              textToCopy={content}
              savePayload={{
                title: `${branch}: ${topic}`,
                subject: branch,
                chapter: topic,
                sourceModule: 'Science Teacher',
                content,
              }}
              pdfPayload={{
                title: `${branch} — ${topic}`,
                subtitle: `${state.profile.studentClass} · ${state.profile.board}`,
                bodyText: content,
              }}
            />
          </div>
        )}
      </div>
    </ModuleShell>
  );
};
