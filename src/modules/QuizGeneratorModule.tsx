import React, { useEffect, useState } from 'react';
import { Award, CheckCircle2, RotateCcw, Sparkles, XCircle } from 'lucide-react';
import { useStudent } from '../context/StudentContext';
import { QuizQuestion, SUBJECT_LIST } from '../types';
import { gradeQuizSubmission } from '../utils/progress';
import { ErrorBanner, ModuleShell, SkeletonLoader } from '../components/ModuleShell';

export const QuizGeneratorModule: React.FC<{
  prefill?: { subject: string; chapter: string } | null;
  onConsumedPrefill?: () => void;
  onBack: () => void;
  onOpenQuickSwitcher: () => void;
}> = ({ prefill, onConsumedPrefill, onBack, onOpenQuickSwitcher }) => {
  const { state, recordQuizAttempt } = useStudent();
  const [subject, setSubject] = useState(prefill?.subject || 'Science');
  const [chapter, setChapter] = useState(prefill?.chapter || '');
  const [questionType, setQuestionType] = useState<'MCQs' | 'True/False' | 'Fill in the Blanks'>('MCQs');
  const [difficulty, setDifficulty] = useState<'Easy' | 'Medium' | 'Hard'>('Medium');
  const [count, setCount] = useState(5);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [quizTitle, setQuizTitle] = useState('');
  const [questions, setQuestions] = useState<QuizQuestion[]>([]);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [submitted, setSubmitted] = useState(false);
  const [graded, setGraded] = useState<ReturnType<typeof gradeQuizSubmission> | null>(null);

  useEffect(() => {
    if (prefill) {
      setSubject(prefill.subject);
      setChapter(prefill.chapter);
      onConsumedPrefill?.();
    }
  }, [prefill, onConsumedPrefill]);

  const generateQuiz = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!chapter.trim()) {
      setError('Please enter a Chapter Name to create your quiz.');
      return;
    }
    setLoading(true);
    setError(null);
    setQuestions([]);
    setAnswers({});
    setSubmitted(false);
    setGraded(null);

    try {
      const res = await fetch('/api/quiz', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          studentClass: state.profile.studentClass,
          board: state.profile.board,
          subject,
          chapter: chapter.trim(),
          questionType,
          difficulty,
          count,
          language: state.profile.answerLanguage,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not generate quiz.');
      setQuizTitle(data.title || `${subject}: ${chapter}`);
      setQuestions(Array.isArray(data.questions) ? data.questions : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Quiz generation failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmitQuiz = () => {
    if (questions.length === 0 || submitted) return;
    const evaluation = gradeQuizSubmission(questions, answers);
    setGraded(evaluation);
    setSubmitted(true);
    recordQuizAttempt({
      subject,
      chapter: chapter.trim() || quizTitle,
      difficulty,
      questionType,
      score: evaluation.score,
      total: evaluation.total,
      percentage: evaluation.percentage,
      weakTopics: evaluation.weakTopics,
    });
  };

  const answeredCount = Object.values(answers).filter((v) => v.trim().length > 0).length;

  return (
    <ModuleShell
      title="AI Quiz Generator"
      subtitle="Answers stay hidden until you submit · Updates your real progress"
      onBack={onBack}
      onOpenQuickSwitcher={onOpenQuickSwitcher}
    >
      <div className="space-y-5">
        <form
          onSubmit={generateQuiz}
          className="rounded-[26px] bg-gradient-to-br from-[#DCFCE7] to-[#F3FFF7] p-5 border border-[#B2F0CA] student-card-shadow space-y-4"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="quiz-subject" className="block text-xs font-bold text-emerald-900 mb-1.5">
                Subject
              </label>
              <select
                id="quiz-subject"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-2xl bg-white border border-emerald-200 text-sm font-semibold text-[#0C1A3E]"
              >
                {SUBJECT_LIST.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="quiz-chapter" className="block text-xs font-bold text-emerald-900 mb-1.5">
                Chapter Name
              </label>
              <input
                id="quiz-chapter"
                type="text"
                value={chapter}
                onChange={(e) => setChapter(e.target.value)}
                placeholder="e.g., Acids, Bases and Salts"
                className="w-full px-4 py-2.5 rounded-2xl bg-white border border-emerald-200 text-sm text-[#0C1A3E]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <span className="block text-xs font-bold text-emerald-900 mb-1.5">Question Type</span>
              <div className="flex flex-wrap gap-1.5">
                {(['MCQs', 'True/False', 'Fill in the Blanks'] as const).map((qt) => (
                  <button
                    key={qt}
                    type="button"
                    onClick={() => setQuestionType(qt)}
                    className={`px-3 py-2 rounded-xl text-xs font-bold transition-all ${
                      questionType === qt ? 'bg-[#059669] text-white' : 'bg-white text-slate-700 border border-emerald-200'
                    }`}
                  >
                    {qt}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <span className="block text-xs font-bold text-emerald-900 mb-1.5">Difficulty</span>
              <div className="flex gap-1.5">
                {(['Easy', 'Medium', 'Hard'] as const).map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setDifficulty(d)}
                    className={`flex-1 py-2 rounded-xl text-xs font-bold transition-all ${
                      difficulty === d ? 'bg-[#059669] text-white' : 'bg-white text-slate-700 border border-emerald-200'
                    }`}
                  >
                    {d}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label htmlFor="quiz-count" className="block text-xs font-bold text-emerald-900 mb-1.5">
                Questions: <span className="tabular-nums">{count}</span>
              </label>
              <input
                id="quiz-count"
                type="range"
                min={3}
                max={10}
                value={count}
                onChange={(e) => setCount(Number(e.target.value))}
                className="w-full accent-[#059669] mt-1.5"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full sm:w-auto px-6 py-3 rounded-2xl bg-gradient-to-r from-[#059669] to-[#047857] text-white font-bold text-sm shadow-md inline-flex items-center justify-center gap-2 min-h-[46px] disabled:opacity-50"
          >
            <Sparkles className="w-4 h-4" />
            <span>{loading ? 'Building Quiz...' : 'Start Interactive Quiz'}</span>
          </button>
        </form>

        {loading && <SkeletonLoader label="Preparing fresh questions for your class..." />}
        {error && <ErrorBanner message={error} onRetry={() => generateQuiz()} />}

        {/* Score Banner after submission */}
        {submitted && graded && (
          <div className="rounded-[24px] bg-gradient-to-r from-[#1E62FF] to-[#0044E5] text-white p-5 flex flex-wrap items-center justify-between gap-4 student-hero-shadow">
            <div className="flex items-center gap-3.5">
              <div className="w-12 h-12 rounded-2xl bg-white/15 flex items-center justify-center">
                <Award className="w-7 h-7 text-amber-300" />
              </div>
              <div>
                <p className="text-xs font-semibold text-white/80">Quiz Score Saved to Progress</p>
                <h2 className="text-2xl font-extrabold tabular-nums">
                  {graded.score} / {graded.total} ({graded.percentage}%)
                </h2>
              </div>
            </div>
            <button
              type="button"
              onClick={() => generateQuiz()}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-2xl bg-white text-[#1E62FF] text-xs font-extrabold hover:bg-blue-50"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Practice Again</span>
            </button>
          </div>
        )}

        {/* Interactive Questions (Answers strictly hidden until submitted!) */}
        {questions.length > 0 && (
          <div className="space-y-4">
            <div className="flex items-center justify-between px-1">
              <h2 className="text-base font-extrabold text-[#0C1A3E]">{quizTitle}</h2>
              <span className="text-xs font-bold text-slate-500 tabular-nums">
                Answered {answeredCount}/{questions.length}
              </span>
            </div>

            {questions.map((q, idx) => {
              const evalRow = graded?.results.find((r) => r.questionId === q.id);
              return (
                <div
                  key={q.id}
                  className={`rounded-[22px] bg-white p-5 student-card-shadow border ${
                    submitted
                      ? evalRow?.isCorrect
                        ? 'border-emerald-300'
                        : 'border-rose-300'
                      : 'border-[#E8F0FF]'
                  }`}
                >
                  <p className="text-sm sm:text-base font-bold text-[#0C1A3E]">
                    <span className="text-[#1E62FF] mr-1.5">Q{idx + 1}.</span>
                    {q.question}
                  </p>

                  {q.options && q.options.length > 0 ? (
                    <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {q.options.map((opt) => {
                        const selected = answers[q.id] === opt;
                        const isRightOpt = submitted && opt.trim().toLowerCase() === q.correctAnswer.trim().toLowerCase();
                        const isWrongSelected = submitted && selected && !isRightOpt;

                        return (
                          <button
                            key={opt}
                            type="button"
                            disabled={submitted}
                            onClick={() => setAnswers((prev) => ({ ...prev, [q.id]: opt }))}
                            className={`text-left px-4 py-3 rounded-2xl text-sm font-semibold border transition-all min-h-[46px] ${
                              isRightOpt
                                ? 'bg-emerald-50 border-emerald-500 text-emerald-900'
                                : isWrongSelected
                                ? 'bg-rose-50 border-rose-500 text-rose-900'
                                : selected
                                ? 'bg-[#EEF4FF] border-[#1E62FF] text-[#1E62FF]'
                                : 'bg-slate-50 border-slate-200 text-[#0C1A3E] hover:bg-[#F4F8FF]'
                            }`}
                          >
                            {opt}
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="mt-3">
                      <input
                        type="text"
                        disabled={submitted}
                        value={answers[q.id] || ''}
                        onChange={(e) => setAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))}
                        placeholder="Type your answer..."
                        aria-label={`Answer for Question ${idx + 1}`}
                        className="w-full px-4 py-3 rounded-2xl bg-[#F4F8FF] border border-[#DCE7FF] text-sm font-medium text-[#0C1A3E]"
                      />
                    </div>
                  )}

                  {/* Strictly shown ONLY after submission */}
                  {submitted && evalRow && (
                    <div
                      className={`mt-3.5 rounded-2xl p-3.5 text-xs sm:text-sm ${
                        evalRow.isCorrect ? 'bg-emerald-50 text-emerald-900' : 'bg-rose-50 text-rose-900'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 font-extrabold">
                        {evalRow.isCorrect ? (
                          <>
                            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                            <span>Correct!</span>
                          </>
                        ) : (
                          <>
                            <XCircle className="w-4 h-4 text-rose-600" />
                            <span>Correct Answer: {q.correctAnswer}</span>
                          </>
                        )}
                      </div>
                      <p className="mt-1.5 text-slate-700 leading-relaxed">{q.explanation}</p>
                    </div>
                  )}
                </div>
              );
            })}

            {!submitted && (
              <button
                type="button"
                onClick={handleSubmitQuiz}
                className="w-full py-4 rounded-2xl bg-gradient-to-r from-[#1E62FF] to-[#0044E5] text-white font-extrabold text-sm shadow-lg hover:opacity-95 active:scale-[0.99] transition-all"
              >
                Submit Quiz & Check Score
              </button>
            )}
          </div>
        )}
      </div>
    </ModuleShell>
  );
};
