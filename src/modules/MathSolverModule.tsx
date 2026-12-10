import React, { useState } from 'react';
import { Calculator, Sparkles } from 'lucide-react';
import { useStudent } from '../context/StudentContext';
import { ErrorBanner, ModuleShell, ResponseActionBar, SkeletonLoader } from '../components/ModuleShell';

const MATH_CATEGORIES = [
  'Arithmetic',
  'Fractions',
  'Algebra',
  'Geometry',
  'Trigonometry',
  'Statistics',
  'Word Problems',
];

interface MathSolution {
  givenInfo: string;
  formulaUsed: string;
  stepByStep: string[];
  finalAnswer: string;
  simpleExplanation: string;
}

export const MathSolverModule: React.FC<{
  onBack: () => void;
  onOpenQuickSwitcher: () => void;
}> = ({ onBack, onOpenQuickSwitcher }) => {
  const { state, logActivity } = useStudent();
  const [category, setCategory] = useState('Algebra');
  const [problem, setProblem] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [solution, setSolution] = useState<MathSolution | null>(null);

  const solveMath = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!problem.trim()) {
      setError('Please enter a math problem or word problem first.');
      return;
    }
    setLoading(true);
    setError(null);
    setSolution(null);
    try {
      const res = await fetch('/api/math', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          studentClass: state.profile.studentClass,
          board: state.profile.board,
          category,
          problem: problem.trim(),
          language: state.profile.answerLanguage,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not solve math problem.');
      setSolution(data as MathSolution);
      logActivity('Math Solver', 'Mathematics', `Solved ${category} problem`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Math solver failed.');
    } finally {
      setLoading(false);
    }
  };

  const toPlainText = (s: MathSolution) =>
    [
      `Problem: ${problem}`,
      `\n1) Given Information:\n${s.givenInfo}`,
      `\n2) Formula Used:\n${s.formulaUsed}`,
      `\n3) Step-by-Step Calculation:\n${s.stepByStep.map((st, i) => `Step ${i + 1}: ${st}`).join('\n')}`,
      `\n4) Final Answer:\n${s.finalAnswer}`,
      `\n5) Simple Explanation:\n${s.simpleExplanation}`,
    ].join('\n');

  return (
    <ModuleShell
      title="AI Mathematics Solver"
      subtitle="Step-by-step teaching format built to help you master the method"
      onBack={onBack}
      onOpenQuickSwitcher={onOpenQuickSwitcher}
    >
      <div className="space-y-5">
        <form
          onSubmit={solveMath}
          className="rounded-[26px] bg-gradient-to-br from-[#E4EEFF] to-[#F7FAFF] p-5 border border-[#C9DCFF] student-card-shadow space-y-4"
        >
          <div className="flex flex-wrap gap-1.5">
            {MATH_CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`px-3.5 py-2 rounded-2xl text-xs font-bold transition-all min-h-[38px] ${
                  category === cat
                    ? 'bg-[#1E62FF] text-white shadow-sm'
                    : 'bg-white text-slate-700 border border-[#D4E3FF] hover:bg-[#EEF4FF]'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          <div>
            <label htmlFor="math-input" className="block text-xs font-bold text-[#0C1A3E] mb-1.5">
              Type your {category} question
            </label>
            <textarea
              id="math-input"
              rows={3}
              value={problem}
              onChange={(e) => setProblem(e.target.value)}
              placeholder="e.g., Find the roots of 2x² - 7x + 3 = 0, or A train travels 180 km in 3 hours..."
              className="w-full p-4 rounded-2xl bg-white border border-[#CFE0FF] text-sm text-[#0C1A3E] focus:outline-none focus:ring-2 focus:ring-[#1E62FF]/30"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full sm:w-auto px-6 py-3 rounded-2xl bg-gradient-to-r from-[#1E62FF] to-[#0044E5] text-white font-bold text-sm shadow-md inline-flex items-center justify-center gap-2 min-h-[46px] disabled:opacity-50"
          >
            <Calculator className="w-4 h-4" />
            <span>{loading ? 'Solving Step-by-Step...' : 'Solve & Teach Me'}</span>
          </button>
        </form>

        {loading && <SkeletonLoader label="Working through formulas and step-by-step calculations..." />}
        {error && <ErrorBanner message={error} onRetry={() => solveMath()} />}

        {solution && (
          <div className="rounded-[26px] bg-white p-5 sm:p-6 student-card-shadow border border-[#E8F0FF] space-y-4">
            <div className="rounded-2xl bg-[#F4F8FF] p-4 border border-[#E1ECFF]">
              <h2 className="text-xs font-extrabold text-[#1E62FF] mb-1">1. Given Information</h2>
              <p className="text-sm text-[#0C1A3E] leading-relaxed">{solution.givenInfo}</p>
            </div>

            <div className="rounded-2xl bg-[#F9F5FF] p-4 border border-purple-100">
              <h2 className="text-xs font-extrabold text-purple-700 mb-1">2. Formula Used</h2>
              <p className="text-sm font-mono font-semibold text-purple-950">{solution.formulaUsed}</p>
            </div>

            <div className="rounded-2xl bg-white p-4 border border-slate-200">
              <h2 className="text-xs font-extrabold text-[#0C1A3E] mb-2.5">3. Step-by-Step Calculation</h2>
              <ol className="space-y-2.5">
                {solution.stepByStep.map((st, idx) => (
                  <li key={idx} className="flex items-start gap-2.5 text-sm text-slate-800">
                    <span className="w-6 h-6 rounded-full bg-[#EEF4FF] text-[#1E62FF] font-extrabold text-xs flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
                      {idx + 1}
                    </span>
                    <span className="leading-relaxed">{st}</span>
                  </li>
                ))}
              </ol>
            </div>

            <div className="rounded-2xl bg-emerald-50 p-4 border border-emerald-200">
              <h2 className="text-xs font-extrabold text-emerald-700 mb-1">4. Final Answer</h2>
              <p className="text-base font-extrabold text-emerald-950 font-mono">{solution.finalAnswer}</p>
            </div>

            <div className="rounded-2xl bg-amber-50 p-4 border border-amber-200">
              <h2 className="text-xs font-extrabold text-amber-800 mb-1 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5" />
                <span>5. Simple Explanation (Why this method works)</span>
              </h2>
              <p className="text-sm text-amber-950 leading-relaxed">{solution.simpleExplanation}</p>
            </div>

            <ResponseActionBar
              textToCopy={toPlainText(solution)}
              savePayload={{
                title: `Math (${category}): ${problem.slice(0, 48)}`,
                subject: 'Mathematics',
                chapter: category,
                sourceModule: 'Math Solver',
                content: toPlainText(solution),
              }}
              pdfPayload={{
                title: `Mathematics Solution — ${category}`,
                subtitle: `${state.profile.studentClass} · ${state.profile.board}`,
                bodyText: toPlainText(solution),
              }}
            />
          </div>
        )}
      </div>
    </ModuleShell>
  );
};
