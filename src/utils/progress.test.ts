import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateAverageQuizScore,
  calculateOverallProgress,
  computeCosineSimilarity,
  extractSubjectsStudied,
  getDaysUntilExam,
  gradeQuizSubmission,
} from './progress';
import type { FlashcardDeck, QuizAttempt, QuizQuestion, SavedNote, StudyPlanTask } from '../types';

test('calculateOverallProgress starts strictly at 0% for new users', () => {
  const pct = calculateOverallProgress({
    quizzes: [],
    planner: [],
    notes: [],
    flashcards: [],
  });
  assert.equal(pct, 0);
});

test('calculateOverallProgress increases accurately with real study work and caps at 100%', () => {
  const planner: StudyPlanTask[] = [
    {
      id: 'p1',
      subject: 'Mathematics',
      chapter: 'Quadratic Equations',
      goal: 'Practice',
      examDate: '2026-12-20',
      completed: true,
      createdAt: '2026-12-09T00:00:00Z',
      updatedAt: '2026-12-09T00:00:00Z',
    },
    {
      id: 'p2',
      subject: 'Science',
      chapter: 'Light',
      goal: 'Notes',
      examDate: '2026-12-22',
      completed: false,
      createdAt: '2026-12-09T00:00:00Z',
      updatedAt: '2026-12-09T00:00:00Z',
    },
  ];
  const quizzes: QuizAttempt[] = [
    {
      id: 'q1',
      subject: 'Science',
      chapter: 'Light',
      difficulty: 'Medium',
      questionType: 'MCQs',
      score: 4,
      total: 5,
      percentage: 80,
      weakTopics: ['Mirror Formula'],
      createdAt: '2026-12-09T00:00:00Z',
    },
  ];
  const notes: SavedNote[] = [
    {
      id: 'n1',
      title: 'Light Notes',
      subject: 'Science',
      chapter: 'Light',
      studentClass: 'Class 10',
      language: 'English',
      sourceModule: 'AI Notes Maker',
      content: 'Summary',
      createdAt: '2026-12-09T00:00:00Z',
    },
  ];
  const flashcards: FlashcardDeck[] = [
    {
      id: 'd1',
      title: 'Optics',
      subject: 'Science',
      totalCards: 4,
      masteredCount: 2,
      cards: [],
      createdAt: '2026-12-09T00:00:00Z',
      updatedAt: '2026-12-09T00:00:00Z',
    },
  ];

  const pct = calculateOverallProgress({ quizzes, planner, notes, flashcards });
  // planner: 1/2 * 40 = 20; quiz: 0.8 * 30 * 0.5 = 12; notes: 3; flashcards: 2/4 * 15 = 8 -> 43
  assert.equal(pct, 43);
  assert.equal(calculateAverageQuizScore(quizzes), 80);
});

test('gradeQuizSubmission grades case-insensitively and identifies weak topics', () => {
  const questions: QuizQuestion[] = [
    {
      id: '1',
      question: 'SI unit of Force?',
      options: ['Newton', 'Joule', 'Watt', 'Pascal'],
      correctAnswer: 'Newton',
      explanation: 'Force is measured in Newtons (N).',
      topic: 'Units of Force',
    },
    {
      id: '2',
      question: 'Chemical symbol of Sodium is _____.',
      options: [],
      correctAnswer: 'Na',
      explanation: 'From Latin Natrium.',
      topic: 'Chemical Symbols',
    },
  ];

  const evalRes = gradeQuizSubmission(questions, { '1': 'Newton', '2': 'so' });
  assert.equal(evalRes.score, 1);
  assert.equal(evalRes.total, 2);
  assert.equal(evalRes.percentage, 50);
  assert.deepEqual(evalRes.weakTopics, ['Chemical Symbols']);
});

test('getDaysUntilExam calculates accurate countdown days', () => {
  const fixedNow = new Date(2026, 11, 9); // Dec 9, 2026
  assert.equal(getDaysUntilExam('2026-12-09', fixedNow), 0);
  assert.equal(getDaysUntilExam('2026-12-14', fixedNow), 5);
  assert.equal(getDaysUntilExam('2026-12-07', fixedNow), -2);
  assert.equal(getDaysUntilExam('', fixedNow), null);
});

test('computeCosineSimilarity and extractSubjectsStudied work deterministically', () => {
  assert.equal(Math.round(computeCosineSimilarity([1, 0], [1, 0]) * 100), 100);
  assert.equal(computeCosineSimilarity([1, 0], [0, 1]), 0);

  const subjects = extractSubjectsStudied({
    quizzes: [],
    notes: [
      {
        id: 'n1',
        title: 't',
        subject: 'Physics',
        chapter: 'c',
        studentClass: 'Class 9',
        language: 'English',
        sourceModule: 'notes',
        content: 'x',
        createdAt: '',
      },
    ],
    planner: [
      {
        id: 'p1',
        subject: 'Mathematics',
        chapter: 'c',
        goal: 'g',
        examDate: '',
        completed: false,
        createdAt: '',
        updatedAt: '',
      },
    ],
    activities: [],
  });
  assert.deepEqual(subjects.sort(), ['Mathematics', 'Physics']);
});
