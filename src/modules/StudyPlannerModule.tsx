import React, { useState } from 'react';
import { CalendarCheck, CheckCircle2, Clock, Plus, Sparkles, Trash2 } from 'lucide-react';
import { useStudent } from '../context/StudentContext';
import { SUBJECT_LIST } from '../types';
import { getDaysUntilExam } from '../utils/progress';
import { ErrorBanner, ModuleShell, SkeletonLoader } from '../components/ModuleShell';

interface ScheduleRow {
  dayLabel: string;
  subject: string;
  chapter: string;
  duration: string;
  tip: string;
}

export const StudyPlannerModule: React.FC<{
  onBack?: () => void;
  onOpenQuickSwitcher?: () => void;
  embedded?: boolean;
}> = ({ onBack, onOpenQuickSwitcher, embedded = false }) => {
  const { state, addPlannerTask, togglePlannerTask, removePlannerTask } = useStudent();
  const [subject, setSubject] = useState('Mathematics');
  const [chapter, setChapter] = useState('');
  const [goal, setGoal] = useState('');
  const [examDate, setExamDate] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const [schedLoading, setSchedLoading] = useState(false);
  const [schedError, setSchedError] = useState<string | null>(null);
  const [schedule, setSchedule] = useState<{ summary: string; schedule: ScheduleRow[] } | null>(null);

  const handleAddTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!chapter.trim()) {
      setFormError('Please enter a chapter or topic name.');
      return;
    }
    setFormError(null);
    addPlannerTask({
      subject,
      chapter: chapter.trim(),
      goal: goal.trim() || 'Revise concepts & solve practice questions',
      examDate,
    });
    setChapter('');
    setGoal('');
    setExamDate('');
  };

  const generateSchedule = async () => {
    if (state.planner.length === 0) {
      setSchedError('Add at least one chapter goal first so AI can build your schedule.');
      return;
    }
    setSchedLoading(true);
    setSchedError(null);
    try {
      const res = await fetch('/api/study-schedule', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tasks: state.planner.map((t) => ({
            subject: t.subject,
            chapter: t.chapter,
            goal: t.goal,
            examDate: t.examDate,
            completed: t.completed,
          })),
          studentClass: state.profile.studentClass,
          board: state.profile.board,
          language: state.profile.answerLanguage,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not generate revision schedule.');
      setSchedule(data);
    } catch (err) {
      setSchedError(err instanceof Error ? err.message : 'Schedule generation failed.');
    } finally {
      setSchedLoading(false);
    }
  };

  const completedCount = state.planner.filter((t) => t.completed).length;

  const content = (
    <div className="space-y-5">
      <form
        onSubmit={handleAddTask}
        className="rounded-[26px] bg-gradient-to-br from-[#F3E8FF] to-white p-5 border border-purple-200 student-card-shadow space-y-3.5"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label htmlFor="plan-subject" className="block text-xs font-bold text-purple-900 mb-1">
              Subject
            </label>
            <select
              id="plan-subject"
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
            <label htmlFor="plan-exam-date" className="block text-xs font-bold text-purple-900 mb-1">
              Upcoming Exam Date (Optional)
            </label>
            <input
              id="plan-exam-date"
              type="date"
              value={examDate}
              onChange={(e) => setExamDate(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-2xl bg-white border border-purple-200 text-sm text-[#0C1A3E]"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label htmlFor="plan-chapter" className="block text-xs font-bold text-purple-900 mb-1">
              Chapter / Topic
            </label>
            <input
              id="plan-chapter"
              type="text"
              value={chapter}
              onChange={(e) => setChapter(e.target.value)}
              placeholder="e.g., Triangles & Congruence"
              className="w-full px-4 py-2.5 rounded-2xl bg-white border border-purple-200 text-sm text-[#0C1A3E]"
            />
          </div>
          <div>
            <label htmlFor="plan-goal" className="block text-xs font-bold text-purple-900 mb-1">
              Study Goal
            </label>
            <input
              id="plan-goal"
              type="text"
              value={goal}
              onChange={(e) => setGoal(e.target.value)}
              placeholder="e.g., Complete NCERT exercise & 1 quiz"
              className="w-full px-4 py-2.5 rounded-2xl bg-white border border-purple-200 text-sm text-[#0C1A3E]"
            />
          </div>
        </div>

        {formError && <p className="text-xs font-bold text-rose-600">{formError}</p>}

        <div className="flex flex-wrap gap-2.5">
          <button
            type="submit"
            className="flex-1 sm:flex-none px-5 py-3 rounded-2xl bg-[#7C3AED] text-white font-bold text-sm inline-flex items-center justify-center gap-1.5 shadow-md hover:bg-purple-700 min-h-[46px]"
          >
            <Plus className="w-4 h-4" />
            <span>Add Study Goal</span>
          </button>

          <button
            type="button"
            onClick={generateSchedule}
            disabled={schedLoading || state.planner.length === 0}
            className="flex-1 sm:flex-none px-5 py-3 rounded-2xl bg-white border border-purple-200 text-purple-800 font-bold text-sm inline-flex items-center justify-center gap-1.5 hover:bg-purple-50 disabled:opacity-45 min-h-[46px]"
          >
            <Sparkles className="w-4 h-4" />
            <span>{schedLoading ? 'Creating Plan...' : 'Generate AI Timetable'}</span>
          </button>
        </div>
      </form>

      {/* Task List */}
      <div className="rounded-[24px] bg-white p-5 student-card-shadow border border-[#E8F0FF] space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-extrabold text-[#0C1A3E]">Your Study Chapters & Goals</h2>
          <span className="text-xs font-bold text-slate-500 tabular-nums">
            {completedCount}/{state.planner.length} completed
          </span>
        </div>

        {state.planner.length === 0 ? (
          <div className="text-center py-8">
            <CalendarCheck className="w-10 h-10 text-purple-300 mx-auto mb-2" />
            <p className="text-sm font-bold text-[#0C1A3E]">No study goals added yet</p>
            <p className="text-xs text-slate-500 mt-1">
              Add your upcoming chapters and exam dates above. Checking off chapters updates your real Progress!
            </p>
          </div>
        ) : (
          <ul className="space-y-2.5">
            {state.planner.map((task) => {
              const daysLeft = getDaysUntilExam(task.examDate);
              return (
                <li
                  key={task.id}
                  className={`rounded-2xl p-3.5 border flex items-start justify-between gap-3 transition-colors ${
                    task.completed ? 'bg-emerald-50/70 border-emerald-200' : 'bg-[#F8FAFF] border-[#E4EEFF]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => togglePlannerTask(task.id)}
                    aria-label={task.completed ? `Mark '${task.chapter}' incomplete` : `Mark '${task.chapter}' completed`}
                    className="flex items-start gap-3 text-left flex-1 min-w-0"
                  >
                    <span
                      className={`mt-0.5 w-6 h-6 rounded-full flex items-center justify-center shrink-0 border-2 transition-colors ${
                        task.completed
                          ? 'bg-emerald-500 border-emerald-500 text-white'
                          : 'border-slate-300 bg-white'
                      }`}
                    >
                      {task.completed && <CheckCircle2 className="w-4 h-4" />}
                    </span>
                    <div className="min-w-0">
                      <p
                        className={`text-sm font-bold ${
                          task.completed ? 'line-through text-slate-500' : 'text-[#0C1A3E]'
                        }`}
                      >
                        {task.chapter}
                      </p>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {task.subject} · {task.goal}
                      </p>
                      {daysLeft !== null && (
                        <p
                          className={`text-xs font-bold mt-1 inline-flex items-center gap-1 ${
                            daysLeft <= 3 ? 'text-rose-600' : 'text-[#1E62FF]'
                          }`}
                        >
                          <Clock className="w-3.5 h-3.5" />
                          <span>
                            {daysLeft < 0
                              ? `Exam was ${Math.abs(daysLeft)}d ago`
                              : daysLeft === 0
                              ? 'Exam is Today!'
                              : `${daysLeft} days left (${task.examDate})`}
                          </span>
                        </p>
                      )}
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => removePlannerTask(task.id)}
                    aria-label={`Delete '${task.chapter}'`}
                    className="min-w-[36px] min-h-[36px] rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 flex items-center justify-center shrink-0"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {schedLoading && <SkeletonLoader label="Building your smart revision timetable..." />}
      {schedError && <ErrorBanner message={schedError} onRetry={generateSchedule} />}

      {schedule && (
        <div className="rounded-[24px] bg-white p-5 student-card-shadow border border-purple-100 space-y-3">
          <h3 className="text-base font-extrabold text-[#0C1A3E]">Smart AI Revision Schedule</h3>
          <p className="text-xs text-slate-600">{schedule.summary}</p>
          <div className="space-y-2.5">
            {schedule.schedule.map((row, idx) => (
              <div key={idx} className="rounded-2xl bg-[#F9F6FF] p-3.5 border border-purple-100">
                <div className="flex items-center justify-between text-xs font-extrabold text-purple-800">
                  <span>{row.dayLabel} · {row.subject}</span>
                  <span>{row.duration}</span>
                </div>
                <p className="text-sm font-bold text-[#0C1A3E] mt-1">{row.chapter}</p>
                <p className="text-xs text-slate-600 mt-0.5">{row.tip}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );

  if (embedded) return content;

  return (
    <ModuleShell
      title="Smart Study Planner"
      subtitle="Exam countdowns, chapter tracker & AI revision schedule"
      onBack={onBack || (() => {})}
      onOpenQuickSwitcher={onOpenQuickSwitcher || (() => {})}
    >
      {content}
    </ModuleShell>
  );
};
