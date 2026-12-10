import React, { useState } from 'react';
import { Award, BookOpen, Brain, CalendarCheck, Sparkles, TrendingUp } from 'lucide-react';
import { useStudent } from '../context/StudentContext';
import { calculateAverageQuizScore, extractSubjectsStudied, getMotivationalMessage } from '../utils/progress';
import { ErrorBanner, SkeletonLoader } from '../components/ModuleShell';
import { RisingChartIllustration, Trophy3D } from '../components/BrandIcons';
import { StudyPlannerModule } from './StudyPlannerModule';

interface RecommendationData {
  headline: string;
  recommendations: Array<{ subject: string; focusTopic: string; actionStep: string }>;
}

export const ProgressTrackerModule: React.FC<{
  onOpenQuiz: () => void;
}> = ({ onOpenQuiz }) => {
  const { state, overallProgress } = useStudent();
  const [subTab, setSubTab] = useState<'overview' | 'planner'>('overview');
  const [recLoading, setRecLoading] = useState(false);
  const [recError, setRecError] = useState<string | null>(null);
  const [recs, setRecs] = useState<RecommendationData | null>(null);

  const avgQuiz = calculateAverageQuizScore(state.quizzes);
  const subjectsStudied = extractSubjectsStudied({
    quizzes: state.quizzes,
    notes: state.notes,
    planner: state.planner,
    activities: state.activities,
  });

  const fetchRecommendations = async () => {
    setRecLoading(true);
    setRecError(null);
    try {
      const res = await fetch('/api/recommendations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          quizzes: state.quizzes,
          tasks: state.planner,
          notesCount: state.notes.length,
          studentClass: state.profile.studentClass,
          board: state.profile.board,
          language: state.profile.answerLanguage,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not generate recommendations.');
      setRecs(data as RecommendationData);
    } catch (err) {
      setRecError(err instanceof Error ? err.message : 'Failed to load recommendations.');
    } finally {
      setRecLoading(false);
    }
  };

  return (
    <div className="pb-24 lg:pb-10 px-4 lg:px-8 pt-5 max-w-6xl mx-auto space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-[#0C1A3E]">Progress & Study Planner</h1>
          <p className="text-sm text-slate-600 mt-0.5">100% real earned study stats synced to your account</p>
        </div>

        <div className="inline-flex bg-white p-1 rounded-2xl border border-[#DCE7FF] shadow-xs">
          <button
            type="button"
            onClick={() => setSubTab('overview')}
            className={`px-4 py-2 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 min-h-[40px] ${
              subTab === 'overview' ? 'bg-[#1E62FF] text-white' : 'text-slate-600'
            }`}
          >
            <TrendingUp className="w-3.5 h-3.5" />
            <span>Progress Tracker</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('planner')}
            className={`px-4 py-2 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 min-h-[40px] ${
              subTab === 'planner' ? 'bg-[#7C3AED] text-white' : 'text-slate-600'
            }`}
          >
            <CalendarCheck className="w-3.5 h-3.5" />
            <span>Study Planner</span>
          </button>
        </div>
      </div>

      {subTab === 'planner' ? (
        <StudyPlannerModule embedded />
      ) : (
        <div className="space-y-5">
          {/* Overall Progress Banner */}
          <div className="rounded-[26px] bg-white p-5 sm:p-6 student-card-shadow border border-[#E8F0FF] flex flex-col sm:flex-row items-center gap-5">
            <Trophy3D className="w-16 h-16 shrink-0" />
            <div className="flex-1 w-full">
              <div className="flex items-baseline justify-between gap-2">
                <h2 className="text-lg font-extrabold text-[#0C1A3E]">Overall Study Progress</h2>
                <span className="text-2xl font-extrabold text-[#1E62FF] tabular-nums">{overallProgress}%</span>
              </div>
              <p className="text-sm text-slate-600 mt-0.5">
                {getMotivationalMessage(overallProgress, state.profile.uiLanguage)}
              </p>
              <div className="mt-3 h-3 rounded-full bg-[#E6EEFF] overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#256EFF] to-[#0044E5] transition-all duration-500"
                  style={{ width: `${overallProgress}%` }}
                />
              </div>
            </div>
            <RisingChartIllustration className="w-20 h-16 shrink-0 hidden sm:block" />
          </div>

          {/* Real Earned KPI Row */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="rounded-[22px] bg-white p-4 student-card-shadow border border-[#E8F0FF]">
              <p className="text-xs font-semibold text-slate-500">Quizzes Completed</p>
              <p className="text-2xl font-extrabold text-[#0C1A3E] mt-1 tabular-nums">{state.quizzes.length}</p>
            </div>
            <div className="rounded-[22px] bg-white p-4 student-card-shadow border border-[#E8F0FF]">
              <p className="text-xs font-semibold text-slate-500">Average Quiz Score</p>
              <p className="text-2xl font-extrabold text-emerald-600 mt-1 tabular-nums">
                {state.quizzes.length > 0 ? `${avgQuiz}%` : '—'}
              </p>
            </div>
            <div className="rounded-[22px] bg-white p-4 student-card-shadow border border-[#E8F0FF]">
              <p className="text-xs font-semibold text-slate-500">Saved Notes</p>
              <p className="text-2xl font-extrabold text-[#7C3AED] mt-1 tabular-nums">{state.notes.length}</p>
            </div>
            <div className="rounded-[22px] bg-white p-4 student-card-shadow border border-[#E8F0FF]">
              <p className="text-xs font-semibold text-slate-500">Chapters Completed</p>
              <p className="text-2xl font-extrabold text-[#1E62FF] mt-1 tabular-nums">
                {state.planner.filter((p) => p.completed).length}/{state.planner.length}
              </p>
            </div>
          </div>

          {/* Subjects Studied + AI Revision Recommendations */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="rounded-[24px] bg-white p-5 student-card-shadow border border-[#E8F0FF] space-y-3">
              <h3 className="text-base font-extrabold text-[#0C1A3E] flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-[#1E62FF]" />
                <span>Subjects Studied</span>
              </h3>
              {subjectsStudied.length === 0 ? (
                <p className="text-sm text-slate-500 py-4">
                  No subjects logged yet. Take a quiz, save chapter notes, or add a planner chapter to track your subjects.
                </p>
              ) : (
                <p className="text-sm font-semibold text-slate-700 leading-relaxed">
                  {subjectsStudied.join(' · ')}
                </p>
              )}

              <div className="pt-2 border-t border-slate-100">
                <h4 className="text-sm font-extrabold text-[#0C1A3E] mb-2">Recent Quiz Scores</h4>
                {state.quizzes.length === 0 ? (
                  <div className="rounded-2xl bg-[#F4F8FF] p-4 text-center">
                    <Brain className="w-7 h-7 text-[#1E62FF] mx-auto mb-1.5" />
                    <p className="text-xs text-slate-600 mb-3">No quizzes taken yet. Test yourself to see scores here!</p>
                    <button
                      type="button"
                      onClick={onOpenQuiz}
                      className="px-4 py-2 rounded-xl bg-[#1E62FF] text-white text-xs font-bold"
                    >
                      Take First Quiz
                    </button>
                  </div>
                ) : (
                  <ul className="space-y-2">
                    {state.quizzes.slice(0, 5).map((q) => (
                      <li key={q.id} className="flex items-center justify-between text-xs sm:text-sm py-2 border-b border-slate-100 last:border-0">
                        <div className="min-w-0 pr-2">
                          <p className="font-bold text-[#0C1A3E] truncate">{q.chapter}</p>
                          <p className="text-xs text-slate-500">{q.subject} · {q.difficulty}</p>
                        </div>
                        <span className="font-extrabold text-[#1E62FF] tabular-nums shrink-0">
                          {q.score}/{q.total} ({q.percentage}%)
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>

            {/* AI Revision Recommendations */}
            <div className="rounded-[24px] bg-white p-5 student-card-shadow border border-[#E8F0FF] space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-base font-extrabold text-[#0C1A3E] flex items-center gap-2">
                  <Award className="w-4 h-4 text-amber-500" />
                  <span>AI Revision Coach</span>
                </h3>
                <button
                  type="button"
                  onClick={fetchRecommendations}
                  disabled={recLoading}
                  className="px-3.5 py-2 rounded-xl bg-[#EEF4FF] text-[#1E62FF] text-xs font-bold inline-flex items-center gap-1.5 hover:bg-[#DCE8FF] min-h-[38px]"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>{recLoading ? 'Analyzing...' : 'Analyze Weak Topics'}</span>
                </button>
              </div>

              {recLoading && <SkeletonLoader label="Analyzing your real quiz & study history..." />}
              {recError && <ErrorBanner message={recError} onRetry={fetchRecommendations} />}

              {recs ? (
                <div className="space-y-2.5">
                  <p className="text-xs font-semibold text-slate-600">{recs.headline}</p>
                  {recs.recommendations.map((r, i) => (
                    <div key={i} className="rounded-2xl bg-[#F4F8FF] p-3.5 border border-[#DCE7FF]">
                      <p className="text-xs font-extrabold text-[#1E62FF]">{r.subject} · {r.focusTopic}</p>
                      <p className="text-xs sm:text-sm text-slate-700 mt-1 leading-relaxed">{r.actionStep}</p>
                    </div>
                  ))}
                </div>
              ) : !recLoading && (
                <p className="text-sm text-slate-500 py-4 leading-relaxed">
                  Tap <strong>Analyze Weak Topics</strong> to get personalized revision guidance based on your real quiz performance and study planner goals.
                </p>
              )}
            </div>
          </div>

          {/* Study Activity Timeline */}
          <div className="rounded-[24px] bg-white p-5 student-card-shadow border border-[#E8F0FF]">
            <h3 className="text-base font-extrabold text-[#0C1A3E] mb-3">Recent Study Activity</h3>
            {state.activities.length === 0 ? (
              <p className="text-sm text-slate-500 py-4">
                Your real study timeline will appear here as you ask doubts, generate notes, solve math problems, or finish quizzes.
              </p>
            ) : (
              <ul className="space-y-2.5">
                {state.activities.slice(0, 10).map((act) => (
                  <li key={act.id} className="flex items-start justify-between gap-3 py-2 border-b border-slate-100 last:border-0">
                    <div>
                      <p className="text-sm font-bold text-[#0C1A3E]">{act.summary}</p>
                      <p className="text-xs text-slate-500">{act.module} · {act.subject}</p>
                    </div>
                    <span className="text-[11px] text-slate-400 shrink-0 tabular-nums">
                      {new Date(act.createdAt).toLocaleDateString()}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
