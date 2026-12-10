import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import {
  auth,
  deleteCloudNote,
  deleteCloudPlannerTask,
  ensureUserProfileDoc,
  loadCloudStudentData,
  saveCloudActivity,
  saveCloudFlashcardDeck,
  saveCloudNote,
  saveCloudPlannerTask,
  saveCloudQuiz,
  signInWithGooglePopup,
  signOutFirebase,
  testConnection,
  toggleCloudPlannerTask,
  updateCloudFlashcardDeck,
} from '../lib/firebase';
import type {
  AppNotification,
  FlashcardDeck,
  QuizAttempt,
  SavedNote,
  StudentDataState,
  StudentProfile,
  StudyActivity,
  StudyPlanTask,
} from '../types';
import { calculateOverallProgress } from '../utils/progress';

const STORAGE_KEY = 'student_ai_data_v1';

const DEFAULT_STATE: StudentDataState = {
  profile: {
    displayName: 'Student',
    studentClass: 'Class 8',
    board: 'CBSE',
    answerLanguage: 'English',
    uiLanguage: 'en',
  },
  notes: [],
  quizzes: [],
  planner: [],
  flashcards: [],
  activities: [],
  notifications: [
    {
      id: 'welcome_tip_1',
      title: 'Welcome to Student AI!',
      body: 'Tap your avatar anytime to pick Class 1–12 & English, Hindi, or Hinglish.',
      createdAt: new Date().toISOString(),
      read: false,
      targetModule: 'chat',
    },
  ],
};

function loadLocalState(): StudentDataState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_STATE;
    const parsed = JSON.parse(raw) as Partial<StudentDataState>;
    return {
      profile: { ...DEFAULT_STATE.profile, ...(parsed.profile || {}) },
      notes: Array.isArray(parsed.notes) ? parsed.notes : [],
      quizzes: Array.isArray(parsed.quizzes) ? parsed.quizzes : [],
      planner: Array.isArray(parsed.planner) ? parsed.planner : [],
      flashcards: Array.isArray(parsed.flashcards) ? parsed.flashcards : [],
      activities: Array.isArray(parsed.activities) ? parsed.activities : [],
      notifications: Array.isArray(parsed.notifications) ? parsed.notifications : DEFAULT_STATE.notifications,
    };
  } catch {
    return DEFAULT_STATE;
  }
}

interface StudentContextValue {
  state: StudentDataState;
  overallProgress: number;
  unreadCount: number;
  user: User | null;
  authReady: boolean;
  syncStatus: 'local' | 'syncing' | 'synced' | 'error';
  syncError: string | null;
  updateProfile: (patch: Partial<StudentProfile>) => void;
  addSavedNote: (note: Omit<SavedNote, 'id' | 'createdAt'>) => SavedNote;
  removeSavedNote: (noteId: string) => void;
  recordQuizAttempt: (attempt: Omit<QuizAttempt, 'id' | 'createdAt'>) => QuizAttempt;
  addPlannerTask: (task: Omit<StudyPlanTask, 'id' | 'completed' | 'createdAt' | 'updatedAt'>) => StudyPlanTask;
  togglePlannerTask: (taskId: string) => void;
  removePlannerTask: (taskId: string) => void;
  saveFlashcardDeck: (deck: Omit<FlashcardDeck, 'id' | 'createdAt' | 'updatedAt'>) => FlashcardDeck;
  updateFlashcardDeck: (deck: FlashcardDeck) => void;
  logActivity: (module: string, subject: string, summary: string) => void;
  markNotificationsRead: () => void;
  signInWithGoogle: () => Promise<void>;
  signOutCloud: () => Promise<void>;
}

const StudentContext = createContext<StudentContextValue | null>(null);

export const StudentProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [state, setState] = useState<StudentDataState>(() => loadLocalState());
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [syncStatus, setSyncStatus] = useState<'local' | 'syncing' | 'synced' | 'error'>('local');
  const [syncError, setSyncError] = useState<string | null>(null);

  // Persist to localStorage automatically (graceful offline fallback)
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore quota errors
    }
  }, [state]);

  // Run startup Firestore connectivity check and subscribe to Firebase Auth
  useEffect(() => {
    testConnection();
    const unsub = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
      if (!firebaseUser) {
        setSyncStatus('local');
        setSyncError(null);
        return;
      }
      setSyncStatus('syncing');
      setSyncError(null);
      try {
        await ensureUserProfileDoc(firebaseUser.uid, {
          ...state.profile,
          displayName: firebaseUser.displayName?.split(' ')[0] || state.profile.displayName || 'Student',
        });
        const cloud = await loadCloudStudentData(firebaseUser.uid);
        setState((prev) => {
          const mergeById = <T extends { id: string }>(cloudItems: T[], localItems: T[]) => {
            const map = new Map<string, T>();
            localItems.forEach((item) => map.set(item.id, item));
            cloudItems.forEach((item) => map.set(item.id, item));
            return Array.from(map.values());
          };
          return {
            ...prev,
            profile: cloud.profile ? { ...prev.profile, ...cloud.profile } : prev.profile,
            notes: mergeById(cloud.notes, prev.notes),
            quizzes: mergeById(cloud.quizzes, prev.quizzes),
            planner: mergeById(cloud.planner, prev.planner),
            flashcards: mergeById(cloud.flashcards, prev.flashcards),
            activities: mergeById(cloud.activities, prev.activities).slice(0, 40),
          };
        });
        setSyncStatus('synced');
      } catch (err) {
        console.warn('Cloud sync fallback to localStorage:', err);
        setSyncStatus('error');
        setSyncError('Cloud sync paused — your progress is safely saved on this device.');
      }
    });
    return () => unsub();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const overallProgress = useMemo(
    () =>
      calculateOverallProgress({
        quizzes: state.quizzes,
        planner: state.planner,
        notes: state.notes,
        flashcards: state.flashcards,
      }),
    [state.quizzes, state.planner, state.notes, state.flashcards]
  );

  const unreadCount = useMemo(
    () => state.notifications.filter((n) => !n.read).length,
    [state.notifications]
  );

  const pushNotification = useCallback((title: string, body: string, targetModule?: AppNotification['targetModule']) => {
    const notif: AppNotification = {
      id: `notif_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      title,
      body,
      createdAt: new Date().toISOString(),
      read: false,
      targetModule,
    };
    setState((prev) => ({
      ...prev,
      notifications: [notif, ...prev.notifications].slice(0, 15),
    }));
  }, []);

  const logActivity = useCallback(
    (module: string, subject: string, summary: string) => {
      const act: StudyActivity = {
        id: `act_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        module,
        subject: subject || 'General',
        summary: summary.slice(0, 240),
        createdAt: new Date().toISOString(),
      };
      setState((prev) => ({
        ...prev,
        activities: [act, ...prev.activities].slice(0, 40),
      }));
      if (user) {
        saveCloudActivity(user.uid, act).catch(() => {});
      }
    },
    [user]
  );

  const updateProfile = useCallback(
    (patch: Partial<StudentProfile>) => {
      setState((prev) => {
        const nextProfile = { ...prev.profile, ...patch };
        if (user) {
          ensureUserProfileDoc(user.uid, nextProfile).catch(() => {});
        }
        return { ...prev, profile: nextProfile };
      });
    },
    [user]
  );

  const addSavedNote = useCallback(
    (noteInput: Omit<SavedNote, 'id' | 'createdAt'>) => {
      const note: SavedNote = {
        ...noteInput,
        id: `note_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        createdAt: new Date().toISOString(),
      };
      setState((prev) => ({ ...prev, notes: [note, ...prev.notes] }));
      logActivity(note.sourceModule, note.subject, `Saved note: ${note.title}`);
      if (user) {
        saveCloudNote(user.uid, note).catch(() => {});
      }
      return note;
    },
    [logActivity, user]
  );

  const removeSavedNote = useCallback(
    (noteId: string) => {
      setState((prev) => ({ ...prev, notes: prev.notes.filter((n) => n.id !== noteId) }));
      if (user) {
        deleteCloudNote(user.uid, noteId).catch(() => {});
      }
    },
    [user]
  );

  const recordQuizAttempt = useCallback(
    (attemptInput: Omit<QuizAttempt, 'id' | 'createdAt'>) => {
      const attempt: QuizAttempt = {
        ...attemptInput,
        id: `quiz_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        createdAt: new Date().toISOString(),
      };
      setState((prev) => ({ ...prev, quizzes: [attempt, ...prev.quizzes] }));
      logActivity('AI Quiz', attempt.subject, `Scored ${attempt.score}/${attempt.total} (${attempt.percentage}%) in ${attempt.chapter}`);
      pushNotification(
        `Quiz Completed: ${attempt.percentage}%`,
        `You scored ${attempt.score}/${attempt.total} in ${attempt.subject} — ${attempt.chapter}.`,
        'progress'
      );
      if (user) {
        saveCloudQuiz(user.uid, attempt).catch(() => {});
      }
      return attempt;
    },
    [logActivity, pushNotification, user]
  );

  const addPlannerTask = useCallback(
    (taskInput: Omit<StudyPlanTask, 'id' | 'completed' | 'createdAt' | 'updatedAt'>) => {
      const now = new Date().toISOString();
      const task: StudyPlanTask = {
        ...taskInput,
        id: `plan_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        completed: false,
        createdAt: now,
        updatedAt: now,
      };
      setState((prev) => ({ ...prev, planner: [task, ...prev.planner] }));
      logActivity('Study Planner', task.subject, `Added goal: ${task.chapter}`);
      if (user) {
        saveCloudPlannerTask(user.uid, task).catch(() => {});
      }
      return task;
    },
    [logActivity, user]
  );

  const togglePlannerTask = useCallback(
    (taskId: string) => {
      let toggledTarget: StudyPlanTask | null = null;
      setState((prev) => ({
        ...prev,
        planner: prev.planner.map((t) => {
          if (t.id !== taskId) return t;
          const updated = { ...t, completed: !t.completed, updatedAt: new Date().toISOString() };
          toggledTarget = updated;
          return updated;
        }),
      }));
      if (toggledTarget) {
        const target = toggledTarget as StudyPlanTask;
        if (target.completed) {
          logActivity('Study Planner', target.subject, `Completed chapter: ${target.chapter}`);
        }
        if (user) {
          toggleCloudPlannerTask(user.uid, target.id, target.completed).catch(() => {});
        }
      }
    },
    [logActivity, user]
  );

  const removePlannerTask = useCallback(
    (taskId: string) => {
      setState((prev) => ({ ...prev, planner: prev.planner.filter((t) => t.id !== taskId) }));
      if (user) {
        deleteCloudPlannerTask(user.uid, taskId).catch(() => {});
      }
    },
    [user]
  );

  const saveFlashcardDeck = useCallback(
    (deckInput: Omit<FlashcardDeck, 'id' | 'createdAt' | 'updatedAt'>) => {
      const now = new Date().toISOString();
      const deck: FlashcardDeck = {
        ...deckInput,
        id: `deck_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        createdAt: now,
        updatedAt: now,
      };
      setState((prev) => ({ ...prev, flashcards: [deck, ...prev.flashcards] }));
      logActivity('Flashcards', deck.subject, `Created ${deck.totalCards} flashcards for ${deck.title}`);
      if (user) {
        saveCloudFlashcardDeck(user.uid, deck).catch(() => {});
      }
      return deck;
    },
    [logActivity, user]
  );

  const updateFlashcardDeck = useCallback(
    (updatedDeck: FlashcardDeck) => {
      const next = { ...updatedDeck, updatedAt: new Date().toISOString() };
      setState((prev) => ({
        ...prev,
        flashcards: prev.flashcards.map((d) => (d.id === next.id ? next : d)),
      }));
      if (user) {
        updateCloudFlashcardDeck(user.uid, next).catch(() => {});
      }
    },
    [user]
  );

  const markNotificationsRead = useCallback(() => {
    setState((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) => ({ ...n, read: true })),
    }));
  }, []);

  const signInWithGoogle = useCallback(async () => {
    setSyncError(null);
    try {
      await signInWithGooglePopup();
    } catch (err) {
      setSyncError(err instanceof Error ? err.message : 'Google sign-in was cancelled or blocked.');
    }
  }, []);

  const signOutCloud = useCallback(async () => {
    await signOutFirebase();
    setSyncStatus('local');
  }, []);

  return (
    <StudentContext.Provider
      value={{
        state,
        overallProgress,
        unreadCount,
        user,
        authReady,
        syncStatus,
        syncError,
        updateProfile,
        addSavedNote,
        removeSavedNote,
        recordQuizAttempt,
        addPlannerTask,
        togglePlannerTask,
        removePlannerTask,
        saveFlashcardDeck,
        updateFlashcardDeck,
        logActivity,
        markNotificationsRead,
        signInWithGoogle,
        signOutCloud,
      }}
    >
      {children}
    </StudentContext.Provider>
  );
};

export function useStudent() {
  const ctx = useContext(StudentContext);
  if (!ctx) throw new Error('useStudent must be used inside StudentProvider');
  return ctx;
}
