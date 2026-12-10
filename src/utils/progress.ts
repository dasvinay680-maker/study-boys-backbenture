import type { FlashcardDeck, QuizAttempt, QuizQuestion, SavedNote, StudyActivity, StudyPlanTask } from '../types';

/**
 * Calculates real overall study progress percentage (0 to 100).
 * Guaranteed to start at 0% for brand-new users with zero fake stats.
 */
export function calculateOverallProgress(params: {
  quizzes: QuizAttempt[];
  planner: StudyPlanTask[];
  notes: SavedNote[];
  flashcards: FlashcardDeck[];
}): number {
  const { quizzes, planner, notes, flashcards } = params;
  const hasAnyData =
    quizzes.length > 0 || planner.length > 0 || notes.length > 0 || flashcards.length > 0;
  if (!hasAnyData) return 0;

  // Component 1: Planner completion (up to 40 points)
  const completedTasks = planner.filter((t) => t.completed).length;
  const plannerScore =
    planner.length > 0 ? Math.round((completedTasks / planner.length) * 40) : 0;

  // Component 2: Quiz mastery (up to 30 points — average score scaled by activity)
  const avgQuizPct = calculateAverageQuizScore(quizzes);
  const quizWeight = Math.min(quizzes.length / 3, 1);
  const quizScore = quizzes.length > 0 ? Math.round((avgQuizPct / 100) * 30 * Math.max(0.5, quizWeight)) : 0;

  // Component 3: Saved notes & revision library (up to 15 points, 5 notes = full 15)
  const notesScore = Math.min(notes.length * 3, 15);

  // Component 4: Flashcards mastered (up to 15 points)
  const totalCards = flashcards.reduce((acc, d) => acc + d.totalCards, 0);
  const masteredCards = flashcards.reduce((acc, d) => acc + d.masteredCount, 0);
  const flashcardScore = totalCards > 0 ? Math.round((masteredCards / totalCards) * 15) : 0;

  return Math.min(100, Math.max(0, plannerScore + quizScore + notesScore + flashcardScore));
}

export function calculateAverageQuizScore(quizzes: QuizAttempt[]): number {
  if (quizzes.length === 0) return 0;
  const sum = quizzes.reduce((acc, q) => acc + q.percentage, 0);
  return Math.round(sum / quizzes.length);
}

export function gradeQuizSubmission(
  questions: QuizQuestion[],
  answers: Record<string, string>
): {
  score: number;
  total: number;
  percentage: number;
  weakTopics: string[];
  results: Array<{ questionId: string; isCorrect: boolean; userAnswer: string; correctAnswer: string }>;
} {
  let score = 0;
  const weakSet = new Set<string>();
  const results = questions.map((q) => {
    const rawUser = (answers[q.id] ?? '').trim();
    const rawCorrect = q.correctAnswer.trim();
    const isCorrect = rawUser.toLowerCase() === rawCorrect.toLowerCase();
    if (isCorrect) {
      score += 1;
    } else if (q.topic) {
      weakSet.add(q.topic.slice(0, 100));
    }
    return {
      questionId: q.id,
      isCorrect,
      userAnswer: rawUser,
      correctAnswer: rawCorrect,
    };
  });

  const total = Math.max(questions.length, 1);
  const percentage = Math.round((score / total) * 100);
  return {
    score,
    total: questions.length,
    percentage,
    weakTopics: Array.from(weakSet).slice(0, 10),
    results,
  };
}

export function extractSubjectsStudied(params: {
  quizzes: QuizAttempt[];
  notes: SavedNote[];
  planner: StudyPlanTask[];
  activities: StudyActivity[];
}): string[] {
  const set = new Set<string>();
  params.quizzes.forEach((q) => q.subject && set.add(q.subject));
  params.notes.forEach((n) => n.subject && set.add(n.subject));
  params.planner.forEach((p) => p.subject && set.add(p.subject));
  params.activities.forEach((a) => a.subject && a.subject !== 'General' && set.add(a.subject));
  return Array.from(set);
}

export function getDaysUntilExam(examDate: string, now = new Date()): number | null {
  if (!examDate) return null;
  const target = new Date(`${examDate}T00:00:00`);
  if (Number.isNaN(target.getTime())) return null;
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const diffMs = target.getTime() - startOfToday.getTime();
  return Math.ceil(diffMs / (1000 * 60 * 60 * 24));
}

export function getMotivationalMessage(progressPct: number, uiLang: 'en' | 'hi'): string {
  if (uiLang === 'hi') {
    if (progressPct === 0) return 'आज अपना पहला चैप्टर या क्विज़ शुरू करें!';
    if (progressPct < 30) return 'बढ़िया शुरुआत! रोज़ थोड़ा अभ्यास जारी रखें।';
    if (progressPct < 70) return 'बहुत अच्छा! आप सही दिशा में आगे बढ़ रहे हैं।';
    return 'शानदार प्रदर्शन! परीक्षा की तैयारी ज़बरदस्त है।';
  }
  if (progressPct === 0) return 'Start a quiz, note, or goal to build progress!';
  if (progressPct < 30) return 'Great start! Keep learning a little every day.';
  if (progressPct < 70) return "Keep going! You're building real momentum.";
  return "Awesome work! You're exam-ready and shining!";
}

export function computeCosineSimilarity(a: number[], b: number[]): number {
  if (!a.length || a.length !== b.length) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom === 0 ? 0 : dot / denom;
}
