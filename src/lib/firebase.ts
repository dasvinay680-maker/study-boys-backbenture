import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import type {
  FlashcardDeck,
  QuizAttempt,
  SavedNote,
  StudentClass,
  StudentProfile,
  StudyActivity,
  StudyGroup,
  StudyGroupMember,
  StudyGroupPost,
  StudyPlanTask,
} from '../types';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
const googleProvider = new GoogleAuthProvider();

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

// Startup connectivity verification (per Firebase skill requirements)
export async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

export async function signInWithGooglePopup() {
  return signInWithPopup(auth, googleProvider);
}

export async function signOutFirebase() {
  return signOut(auth);
}

// Sanitize document ID to match ^[a-zA-Z0-9_\-]+$ (max 128 chars)
export function toSafeDocId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
  return cleaned || `doc_${Date.now()}`;
}

export async function ensureUserProfileDoc(uid: string, profile: StudentProfile) {
  const path = `users/${uid}`;
  try {
    const ref = doc(db, 'users', uid);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        uid,
        displayName: (profile.displayName || 'Student').slice(0, 80),
        studentClass: profile.studentClass,
        board: profile.board,
        answerLanguage: profile.answerLanguage,
        uiLanguage: profile.uiLanguage,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        displayName: (profile.displayName || 'Student').slice(0, 80),
        studentClass: profile.studentClass,
        board: profile.board,
        answerLanguage: profile.answerLanguage,
        uiLanguage: profile.uiLanguage,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function loadCloudStudentData(uid: string): Promise<{
  profile: StudentProfile | null;
  notes: SavedNote[];
  quizzes: QuizAttempt[];
  planner: StudyPlanTask[];
  flashcards: FlashcardDeck[];
  activities: StudyActivity[];
}> {
  let profile: StudentProfile | null = null;
  try {
    const profSnap = await getDoc(doc(db, 'users', uid));
    if (profSnap.exists()) {
      const d = profSnap.data();
      profile = {
        displayName: d.displayName || 'Student',
        studentClass: d.studentClass || 'Class 8',
        board: d.board || 'CBSE',
        answerLanguage: d.answerLanguage || 'English',
        uiLanguage: d.uiLanguage || 'en',
      };
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `users/${uid}`);
  }

  const readSub = async <T>(sub: string, mapper: (id: string, d: Record<string, unknown>) => T): Promise<T[]> => {
    const subPath = `users/${uid}/${sub}`;
    try {
      const q = query(
        collection(db, 'users', uid, sub),
        where('ownerId', '==', uid),
        orderBy('createdAt', 'desc'),
        limit(40)
      );
      const snap = await getDocs(q);
      return snap.docs.map((docSnap) => mapper(docSnap.id, docSnap.data() as Record<string, unknown>));
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, subPath);
    }
  };

  const toIso = (v: unknown): string => {
    if (v && typeof v === 'object' && 'toDate' in v && typeof (v as { toDate: () => Date }).toDate === 'function') {
      return (v as { toDate: () => Date }).toDate().toISOString();
    }
    return typeof v === 'string' ? v : new Date().toISOString();
  };

  const [notes, quizzes, planner, flashcards, activities] = await Promise.all([
    readSub<SavedNote>('notes', (id, d) => ({
      id,
      title: String(d.title || ''),
      subject: String(d.subject || ''),
      chapter: String(d.chapter || ''),
      studentClass: (d.studentClass as SavedNote['studentClass']) || 'Class 8',
      language: (d.language as SavedNote['language']) || 'English',
      sourceModule: String(d.sourceModule || 'notes'),
      content: String(d.content || ''),
      createdAt: toIso(d.createdAt),
    })),
    readSub<QuizAttempt>('quizzes', (id, d) => ({
      id,
      subject: String(d.subject || ''),
      chapter: String(d.chapter || ''),
      difficulty: (d.difficulty as QuizAttempt['difficulty']) || 'Medium',
      questionType: String(d.questionType || 'MCQs'),
      score: Number(d.score || 0),
      total: Number(d.total || 1),
      percentage: Number(d.percentage || 0),
      weakTopics: Array.isArray(d.weakTopics) ? (d.weakTopics as string[]) : [],
      createdAt: toIso(d.createdAt),
    })),
    readSub<StudyPlanTask>('planner', (id, d) => ({
      id,
      subject: String(d.subject || ''),
      chapter: String(d.chapter || ''),
      goal: String(d.goal || ''),
      examDate: String(d.examDate || ''),
      completed: Boolean(d.completed),
      createdAt: toIso(d.createdAt),
      updatedAt: toIso(d.updatedAt),
    })),
    readSub<FlashcardDeck>('flashcards', (id, d) => ({
      id,
      title: String(d.title || ''),
      subject: String(d.subject || ''),
      totalCards: Number(d.totalCards || 1),
      masteredCount: Number(d.masteredCount || 0),
      cards: Array.isArray(d.cards) ? (d.cards as FlashcardDeck['cards']) : [],
      createdAt: toIso(d.createdAt),
      updatedAt: toIso(d.updatedAt),
    })),
    readSub<StudyActivity>('activities', (id, d) => ({
      id,
      module: String(d.module || ''),
      subject: String(d.subject || ''),
      summary: String(d.summary || ''),
      createdAt: toIso(d.createdAt),
    })),
  ]);

  return { profile, notes, quizzes, planner, flashcards, activities };
}

export async function saveCloudNote(uid: string, note: SavedNote) {
  const id = toSafeDocId(note.id);
  const path = `users/${uid}/notes/${id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'notes', id), {
      ownerId: uid,
      title: note.title.slice(0, 180) || 'Study Note',
      subject: note.subject.slice(0, 64) || 'General',
      chapter: note.chapter.slice(0, 120),
      studentClass: note.studentClass,
      language: note.language,
      sourceModule: note.sourceModule.slice(0, 40) || 'notes',
      content: note.content.slice(0, 25000) || 'Empty note',
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function deleteCloudNote(uid: string, noteId: string) {
  const id = toSafeDocId(noteId);
  const path = `users/${uid}/notes/${id}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'notes', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function saveCloudQuiz(uid: string, quiz: QuizAttempt) {
  const id = toSafeDocId(quiz.id);
  const path = `users/${uid}/quizzes/${id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'quizzes', id), {
      ownerId: uid,
      subject: quiz.subject.slice(0, 64) || 'General',
      chapter: quiz.chapter.slice(0, 120) || 'Chapter',
      difficulty: quiz.difficulty,
      questionType: quiz.questionType.slice(0, 32) || 'MCQs',
      score: Math.min(50, Math.max(0, Math.round(quiz.score))),
      total: Math.min(50, Math.max(1, Math.round(quiz.total))),
      percentage: Math.min(100, Math.max(0, Math.round(quiz.percentage))),
      weakTopics: quiz.weakTopics.slice(0, 10).map((t) => String(t).slice(0, 120)),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function saveCloudPlannerTask(uid: string, task: StudyPlanTask) {
  const id = toSafeDocId(task.id);
  const path = `users/${uid}/planner/${id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'planner', id), {
      ownerId: uid,
      subject: task.subject.slice(0, 64) || 'General',
      chapter: task.chapter.slice(0, 140) || 'Chapter',
      goal: task.goal.slice(0, 240),
      examDate: task.examDate.slice(0, 32),
      completed: Boolean(task.completed),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function toggleCloudPlannerTask(uid: string, taskId: string, completed: boolean) {
  const id = toSafeDocId(taskId);
  const path = `users/${uid}/planner/${id}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'planner', id), {
      completed: Boolean(completed),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteCloudPlannerTask(uid: string, taskId: string) {
  const id = toSafeDocId(taskId);
  const path = `users/${uid}/planner/${id}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'planner', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function saveCloudFlashcardDeck(uid: string, deck: FlashcardDeck) {
  const id = toSafeDocId(deck.id);
  const path = `users/${uid}/flashcards/${id}`;
  try {
    const safeCards = deck.cards.slice(0, 50);
    await setDoc(doc(db, 'users', uid, 'flashcards', id), {
      ownerId: uid,
      title: deck.title.slice(0, 140) || 'Flashcard Deck',
      subject: deck.subject.slice(0, 64) || 'General',
      totalCards: Math.max(1, safeCards.length),
      masteredCount: Math.min(safeCards.length, Math.max(0, deck.masteredCount)),
      cards: safeCards,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateCloudFlashcardDeck(uid: string, deck: FlashcardDeck) {
  const id = toSafeDocId(deck.id);
  const path = `users/${uid}/flashcards/${id}`;
  try {
    const safeCards = deck.cards.slice(0, 50);
    await updateDoc(doc(db, 'users', uid, 'flashcards', id), {
      masteredCount: Math.min(safeCards.length, Math.max(0, deck.masteredCount)),
      cards: safeCards,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function saveCloudActivity(uid: string, activity: StudyActivity) {
  const id = toSafeDocId(activity.id);
  const path = `users/${uid}/activities/${id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'activities', id), {
      ownerId: uid,
      module: activity.module.slice(0, 48) || 'study',
      subject: activity.subject.slice(0, 64) || 'General',
      summary: activity.summary.slice(0, 240) || 'Studied topic',
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

// =====================================================================
// COLLABORATIVE STUDY GROUPS (100% Free Spark Plan, Zero Cloud Storage)
// =====================================================================

function timestampToIso(v: unknown): string {
  if (v && typeof v === 'object' && 'toDate' in v && typeof (v as { toDate: () => Date }).toDate === 'function') {
    return (v as { toDate: () => Date }).toDate().toISOString();
  }
  return typeof v === 'string' ? v : new Date().toISOString();
}

export async function loadCloudUserGroups(uid: string): Promise<StudyGroup[]> {
  const path = `users/${uid}/groupMemberships`;
  try {
    const q = query(
      collection(db, 'users', uid, 'groupMemberships'),
      where('ownerId', '==', uid),
      orderBy('joinedAt', 'desc'),
      limit(25)
    );
    const snap = await getDocs(q);
    return snap.docs.map((docSnap) => {
      const d = docSnap.data();
      const joinedIso = timestampToIso(d.joinedAt);
      return {
        id: String(d.groupId || docSnap.id),
        name: String(d.groupName || 'Study Group'),
        studentClass: (d.studentClass as StudentClass) || 'Class 8',
        inviteCode: String(d.inviteCode || ''),
        creatorId: d.role === 'creator' ? uid : '',
        creatorName: '',
        role: d.role === 'creator' ? 'creator' : 'member',
        createdAt: joinedIso,
        updatedAt: joinedIso,
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function createCloudStudyGroup(
  uid: string,
  displayName: string,
  group: { id: string; name: string; studentClass: StudentClass; inviteCode: string }
): Promise<StudyGroup> {
  const groupId = toSafeDocId(group.id);
  const safeName = group.name.trim().slice(0, 80) || 'Class Study Group';
  const safeAuthor = (displayName || 'Student').trim().slice(0, 80);
  const inviteCode = group.inviteCode.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
  const path = `studyGroups/${groupId}`;

  try {
    const batch = writeBatch(db);

    batch.set(doc(db, 'studyGroups', groupId), {
      groupId,
      name: safeName,
      studentClass: group.studentClass,
      inviteCode,
      creatorId: uid,
      creatorName: safeAuthor,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'studyGroups', groupId, 'members', uid), {
      groupId,
      uid,
      displayName: safeAuthor,
      role: 'creator',
      joinedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'groupInvites', inviteCode), {
      inviteCode,
      groupId,
      groupName: safeName,
      studentClass: group.studentClass,
      creatorId: uid,
      createdAt: serverTimestamp(),
    });

    batch.set(doc(db, 'users', uid, 'groupMemberships', groupId), {
      ownerId: uid,
      groupId,
      groupName: safeName,
      studentClass: group.studentClass,
      inviteCode,
      role: 'creator',
      joinedAt: serverTimestamp(),
    });

    await batch.commit();

    const now = new Date().toISOString();
    return {
      id: groupId,
      name: safeName,
      studentClass: group.studentClass,
      inviteCode,
      creatorId: uid,
      creatorName: safeAuthor,
      role: 'creator',
      createdAt: now,
      updatedAt: now,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function joinCloudStudyGroupByCode(
  uid: string,
  displayName: string,
  inviteCodeRaw: string
): Promise<StudyGroup | null> {
  const inviteCode = inviteCodeRaw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
  if (inviteCode.length !== 6) return null;

  const invitePath = `groupInvites/${inviteCode}`;
  try {
    const inviteSnap = await getDoc(doc(db, 'groupInvites', inviteCode));
    if (!inviteSnap.exists()) return null;

    const inv = inviteSnap.data();
    const groupId = toSafeDocId(String(inv.groupId || ''));
    const groupName = String(inv.groupName || 'Study Group').slice(0, 80);
    const studentClass = (inv.studentClass as StudentClass) || 'Class 8';
    const safeAuthor = (displayName || 'Student').trim().slice(0, 80);
    const isCreator = inv.creatorId === uid;

    const batch = writeBatch(db);
    if (!isCreator) {
      batch.set(doc(db, 'studyGroups', groupId, 'members', uid), {
        groupId,
        uid,
        displayName: safeAuthor,
        role: 'member',
        joinedAt: serverTimestamp(),
      });
    }
    batch.set(doc(db, 'users', uid, 'groupMemberships', groupId), {
      ownerId: uid,
      groupId,
      groupName,
      studentClass,
      inviteCode,
      role: isCreator ? 'creator' : 'member',
      joinedAt: serverTimestamp(),
    });

    await batch.commit();

    const now = new Date().toISOString();
    return {
      id: groupId,
      name: groupName,
      studentClass,
      inviteCode,
      creatorId: String(inv.creatorId || ''),
      creatorName: '',
      role: isCreator ? 'creator' : 'member',
      createdAt: now,
      updatedAt: now,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, invitePath);
  }
}

export function subscribeCloudGroupPosts(
  groupId: string,
  onPosts: (posts: StudyGroupPost[]) => void,
  onError?: (err: Error) => void
): () => void {
  const safeGroupId = toSafeDocId(groupId);
  const q = query(
    collection(db, 'studyGroups', safeGroupId, 'posts'),
    where('groupId', '==', safeGroupId),
    orderBy('createdAt', 'desc'),
    limit(150)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list: StudyGroupPost[] = snap.docs.map((docSnap) => {
        const d = docSnap.data();
        return {
          id: docSnap.id,
          groupId: String(d.groupId || safeGroupId),
          authorId: String(d.authorId || ''),
          authorName: String(d.authorName || 'Classmate'),
          date: String(d.date || ''),
          subject: String(d.subject || 'General'),
          chapter: String(d.chapter || 'Class Update'),
          entryType: (d.entryType as StudyGroupPost['entryType']) || 'Classwork Notes',
          title: String(d.title || ''),
          content: String(d.content || ''),
          photoDataUrl: String(d.photoDataUrl || ''),
          isExamImportant: Boolean(d.isExamImportant),
          starCount: Number(d.starCount || 0),
          createdAt: timestampToIso(d.createdAt),
          updatedAt: timestampToIso(d.updatedAt),
        };
      });
      onPosts(list);
    },
    (err) => {
      if (onError) onError(err);
    }
  );
}

export function subscribeCloudGroupMembers(
  groupId: string,
  onMembers: (members: StudyGroupMember[]) => void
): () => void {
  const safeGroupId = toSafeDocId(groupId);
  const q = query(
    collection(db, 'studyGroups', safeGroupId, 'members'),
    where('groupId', '==', safeGroupId),
    limit(60)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list: StudyGroupMember[] = snap.docs.map((docSnap) => {
        const d = docSnap.data();
        return {
          uid: String(d.uid || docSnap.id),
          displayName: String(d.displayName || 'Student'),
          role: d.role === 'creator' ? 'creator' : 'member',
          joinedAt: timestampToIso(d.joinedAt),
        };
      });
      onMembers(list);
    },
    () => {
      // Non-fatal fallback
    }
  );
}

export async function createCloudGroupPost(uid: string, post: StudyGroupPost) {
  const groupId = toSafeDocId(post.groupId);
  const postId = toSafeDocId(post.id);
  const path = `studyGroups/${groupId}/posts/${postId}`;
  try {
    await setDoc(doc(db, 'studyGroups', groupId, 'posts', postId), {
      groupId,
      authorId: uid,
      authorName: (post.authorName || 'Student').slice(0, 80),
      date: post.date.slice(0, 10),
      subject: post.subject.slice(0, 64) || 'General',
      chapter: post.chapter.slice(0, 140) || 'Class Update',
      entryType: post.entryType,
      title: post.title.slice(0, 180) || 'Class Update',
      content: post.content.slice(0, 15000) || 'Shared class note',
      photoDataUrl: post.photoDataUrl.slice(0, 210000),
      isExamImportant: Boolean(post.isExamImportant),
      starCount: Math.min(500, Math.max(0, Math.round(post.starCount))),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function toggleCloudGroupPostImportant(
  groupIdRaw: string,
  postIdRaw: string,
  isExamImportant: boolean,
  starCount: number
) {
  const groupId = toSafeDocId(groupIdRaw);
  const postId = toSafeDocId(postIdRaw);
  const path = `studyGroups/${groupId}/posts/${postId}`;
  try {
    await updateDoc(doc(db, 'studyGroups', groupId, 'posts', postId), {
      isExamImportant: Boolean(isExamImportant),
      starCount: Math.min(500, Math.max(0, Math.round(starCount))),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteCloudGroupPost(groupIdRaw: string, postIdRaw: string) {
  const groupId = toSafeDocId(groupIdRaw);
  const postId = toSafeDocId(postIdRaw);
  const path = `studyGroups/${groupId}/posts/${postId}`;
  try {
    await deleteDoc(doc(db, 'studyGroups', groupId, 'posts', postId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function leaveCloudStudyGroup(uid: string, groupIdRaw: string) {
  const groupId = toSafeDocId(groupIdRaw);
  const path = `users/${uid}/groupMemberships/${groupId}`;
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'users', uid, 'groupMemberships', groupId));
    batch.delete(doc(db, 'studyGroups', groupId, 'members', uid));
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}
