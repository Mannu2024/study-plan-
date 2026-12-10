export type Language = 'en' | 'hi';
export type ThemeMode = 'light' | 'dark';
export type Difficulty = 'easy' | 'medium' | 'hard';
export type TabId = 'today' | 'syllabus' | 'calendar' | 'practice' | 'chat';

export interface FocusDailyLog {
  date: string; // YYYY-MM-DD
  focusMinutes: number;
  distractionCount: number;
  sessionsCount: number;
}

export interface StudyProfile {
  userId: string;
  displayName: string;
  examName: string;
  examDate: string; // YYYY-MM-DD
  startDate: string; // YYYY-MM-DD
  dailyHours: number;
  offDays: number[]; // 0 = Sun, ..., 6 = Sat
  revisionDays: number;
  examPatternSummary: string;
  language: Language;
  theme: ThemeMode;
  reminderEnabled: boolean;
  reminderTime: string; // HH:MM (start time)
  reminderEndTime: string; // HH:MM (end time / quiet hours start)
  reminderIntervalMinutes: number; // 0 = once daily, 60 = every 1 hr, etc.
  streakCount: number;
  lastStudyDate: string; // YYYY-MM-DD or ""
  focusSessionDurationTotal: number; // total focus minutes logged
  distractionCountTotal: number; // total distractions logged
  focusDailyLogs: Record<string, FocusDailyLog>; // keyed by YYYY-MM-DD
}

export interface SyllabusTopic {
  id: string;
  userId: string;
  paper: string;
  unit: string;
  title: string;
  subtopics: string[];
  weightage: number; // 1-10
  difficulty: Difficulty;
  estimatedMinutes: number;
  summary: string;
  keyPoints: string[];
  notes: string;
  sourceLabel: string;
  scheduledDate: string; // YYYY-MM-DD or ""
  completed: boolean;
  completedAt: string;
  needsRevision: boolean;
  orderIndex: number;
}

export interface ParsedTopicDraft {
  paper: string;
  unit: string;
  title: string;
  subtopics: string[];
  weightage: number;
  difficulty: Difficulty;
  estimatedMinutes: number;
  summary: string;
  keyPoints: string[];
  notes: string;
}

export interface StudyMaterial {
  id: string;
  userId: string;
  title: string;
  fileType: 'text' | 'pdf' | 'docx' | 'image' | 'chat';
  contentExcerpt: string;
  topicsAddedCount: number;
  createdAt?: any;
}

export interface ChatMessage {
  id: string;
  userId: string;
  role: 'user' | 'assistant';
  content: string;
  actionSummary: string;
  createdAt?: any;
}

export interface QuizQuestion {
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  topicTitle: string;
  selectedIndex: number;
}

export interface PracticeQuiz {
  id: string;
  userId: string;
  title: string;
  quizType: 'daily' | 'weekly_mock';
  dateKey: string;
  durationMinutes: number;
  totalQuestions: number;
  score: number;
  status: 'in_progress' | 'completed';
  questions: QuizQuestion[];
  createdAt?: any;
}

export type DayType = 'study' | 'revision' | 'mock' | 'off' | 'exam';

export interface CalendarDayInfo {
  date: string; // YYYY-MM-DD
  dayOfWeek: number;
  type: DayType;
  topics: SyllabusTopic[];
  totalMinutes: number;
  completedCount: number;
  isPast: boolean;
  isToday: boolean;
}

export interface ImportResult {
  fileName: string;
  understandingSummary: string;
  addedCount: number;
  todayTaskCount: number;
  totalTasks: number;
}

export interface LessonSection {
  heading: string;
  explanation: string;
  example: string;
  memoryTip: string;
}

export interface LessonQuickCheck {
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface TopicLesson {
  topicId: string;
  language: Language;
  lessonTitle: string;
  sourceGroundedNote: string;
  simpleIntroduction: string;
  sections: LessonSection[];
  examTraps: string[];
  quickCheck: LessonQuickCheck[];
  generatedAt: number;
}

export interface WeightageTierSummary {
  tier: 'high' | 'medium' | 'core';
  topicCount: number;
  weightageSharePct: number;
  allocatedMinutes: number;
}

export interface UnitScheduleSummary {
  paper: string;
  unit: string;
  topicCount: number;
  completedCount: number;
  avgWeightage: number;
  allocatedMinutes: number;
  startDate: string;
  endDate: string;
}

