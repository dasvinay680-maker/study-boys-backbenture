export type StudentClass =
  | 'Class 1' | 'Class 2' | 'Class 3' | 'Class 4' | 'Class 5' | 'Class 6'
  | 'Class 7' | 'Class 8' | 'Class 9' | 'Class 10' | 'Class 11' | 'Class 12';

export type BoardType = 'CBSE' | 'State Board' | 'ICSE';
export type AnswerLanguage = 'English' | 'Hindi' | 'Hinglish';
export type UILanguage = 'en' | 'hi';

export type MainTab = 'home' | 'chat' | 'study' | 'progress' | 'profile';

export type StudyModuleId =
  | 'chat'
  | 'homework'
  | 'notes'
  | 'quiz'
  | 'math'
  | 'science'
  | 'english'
  | 'translator'
  | 'pdf'
  | 'voice'
  | 'progress'
  | 'planner'
  | 'flashcards'
  | 'study-group';

export interface StudentProfile {
  displayName: string;
  studentClass: StudentClass;
  board: BoardType;
  answerLanguage: AnswerLanguage;
  uiLanguage: UILanguage;
}

export interface SavedNote {
  id: string;
  title: string;
  subject: string;
  chapter: string;
  studentClass: StudentClass;
  language: AnswerLanguage;
  sourceModule: string;
  content: string;
  createdAt: string;
}

export interface QuizQuestion {
  id: string;
  question: string;
  options: string[];
  correctAnswer: string;
  explanation: string;
  topic: string;
}

export interface QuizAttempt {
  id: string;
  subject: string;
  chapter: string;
  difficulty: 'Easy' | 'Medium' | 'Hard';
  questionType: string;
  score: number;
  total: number;
  percentage: number;
  weakTopics: string[];
  createdAt: string;
}

export interface StudyPlanTask {
  id: string;
  subject: string;
  chapter: string;
  goal: string;
  examDate: string;
  completed: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface FlashcardItem {
  id: string;
  front: string;
  back: string;
  hint: string;
  status: 'unseen' | 'got_it' | 'revise';
}

export interface FlashcardDeck {
  id: string;
  title: string;
  subject: string;
  totalCards: number;
  masteredCount: number;
  cards: FlashcardItem[];
  createdAt: string;
  updatedAt: string;
}

export interface StudyActivity {
  id: string;
  module: string;
  subject: string;
  summary: string;
  createdAt: string;
}

export interface AppNotification {
  id: string;
  title: string;
  body: string;
  createdAt: string;
  read: boolean;
  targetModule?: StudyModuleId;
}

export interface StudentDataState {
  profile: StudentProfile;
  notes: SavedNote[];
  quizzes: QuizAttempt[];
  planner: StudyPlanTask[];
  flashcards: FlashcardDeck[];
  activities: StudyActivity[];
  notifications: AppNotification[];
}

export const ALL_CLASSES: StudentClass[] = [
  'Class 1', 'Class 2', 'Class 3', 'Class 4', 'Class 5', 'Class 6',
  'Class 7', 'Class 8', 'Class 9', 'Class 10', 'Class 11', 'Class 12',
];

export const ALL_BOARDS: BoardType[] = ['CBSE', 'State Board', 'ICSE'];
export const ALL_ANSWER_LANGUAGES: AnswerLanguage[] = ['English', 'Hindi', 'Hinglish'];

export const SUBJECT_LIST = [
  'Mathematics',
  'Science',
  'Physics',
  'Chemistry',
  'Biology',
  'English',
  'Hindi',
  'Social Science',
  'Computer Science',
];

export type StudyGroupEntryType =
  | 'Classwork Notes'
  | 'Question-Answer'
  | 'Homework'
  | 'Board/Notebook Photo'
  | 'Important for Exam';

export const STUDY_GROUP_ENTRY_TYPES: StudyGroupEntryType[] = [
  'Classwork Notes',
  'Question-Answer',
  'Homework',
  'Board/Notebook Photo',
  'Important for Exam',
];

export interface StudyGroup {
  id: string;
  name: string;
  studentClass: StudentClass;
  inviteCode: string;
  creatorId: string;
  creatorName: string;
  role: 'creator' | 'member';
  createdAt: string;
  updatedAt: string;
}

export interface StudyGroupMember {
  uid: string;
  displayName: string;
  role: 'creator' | 'member';
  joinedAt: string;
}

export interface StudyGroupPost {
  id: string;
  groupId: string;
  authorId: string;
  authorName: string;
  date: string; // YYYY-MM-DD
  subject: string;
  chapter: string;
  entryType: StudyGroupEntryType;
  title: string;
  content: string;
  photoDataUrl: string;
  isExamImportant: boolean;
  starCount: number;
  createdAt: string;
  updatedAt: string;
}
