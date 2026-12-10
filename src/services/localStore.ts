import type {
  ChatMessage,
  Language,
  PracticeQuiz,
  StudyMaterial,
  StudyProfile,
  SyllabusTopic,
  TopicLesson,
} from '../types';
import { addDays, computeAutoRevisionDays, getTodayDateKey } from '../utils/scheduler';
import { DEFAULT_UGC_NET_PATTERN } from '../utils/ugcNetSamples';

const KEYS = {
  profile: 'ugcnet_planner_profile_v1',
  topics: 'ugcnet_planner_topics_v1',
  materials: 'ugcnet_planner_materials_v1',
  messages: 'ugcnet_planner_messages_v1',
  quizzes: 'ugcnet_planner_quizzes_v1',
  lessons: 'ugcnet_planner_lessons_v1',
};

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (err) {
    console.warn('localStorage write failed:', err);
  }
}

function makeId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export function createDefaultProfile(userId: string, displayName: string): StudyProfile {
  const today = getTodayDateKey();
  const defaultDays = 30;
  return {
    userId,
    displayName: displayName || 'UGC NET Aspirant',
    examName: 'UGC NET Paper 1 + Paper 2',
    examDate: addDays(today, defaultDays),
    startDate: today,
    dailyHours: 4,
    offDays: [],
    revisionDays: computeAutoRevisionDays(defaultDays),
    examPatternSummary: DEFAULT_UGC_NET_PATTERN,
    language: 'en',
    theme: 'light',
    reminderEnabled: false,
    reminderTime: '08:00',
    reminderEndTime: '22:00',
    reminderIntervalMinutes: 60,
    streakCount: 0,
    lastStudyDate: '',
    focusSessionDurationTotal: 0,
    distractionCountTotal: 0,
    focusDailyLogs: {},
  };
}

export async function ensureUserProfile(
  userId: string,
  displayName: string
): Promise<StudyProfile> {
  const existing = readJson<StudyProfile | null>(KEYS.profile, null);
  if (existing) {
    return {
      ...createDefaultProfile(userId, displayName),
      ...existing,
      focusSessionDurationTotal: Number(existing.focusSessionDurationTotal) || 0,
      distractionCountTotal: Number(existing.distractionCountTotal) || 0,
      focusDailyLogs: existing.focusDailyLogs && typeof existing.focusDailyLogs === 'object'
        ? existing.focusDailyLogs
        : {},
      userId,
    };
  }
  const fresh = createDefaultProfile(userId, displayName);
  writeJson(KEYS.profile, fresh);
  return fresh;
}

export async function updateProfileSchedule(
  userId: string,
  updates: Partial<
    Pick<
      StudyProfile,
      'examName' | 'examDate' | 'startDate' | 'dailyHours' | 'offDays' | 'revisionDays' | 'examPatternSummary'
    >
  >
): Promise<void> {
  const current = await ensureUserProfile(userId, 'UGC NET Aspirant');
  writeJson(KEYS.profile, { ...current, ...updates });
}

export async function updateProfilePreferences(
  userId: string,
  updates: Partial<
    Pick<
      StudyProfile,
      | 'displayName'
      | 'language'
      | 'theme'
      | 'reminderEnabled'
      | 'reminderTime'
      | 'reminderEndTime'
      | 'reminderIntervalMinutes'
    >
  >
): Promise<void> {
  const current = await ensureUserProfile(userId, 'UGC NET Aspirant');
  writeJson(KEYS.profile, { ...current, ...updates });
}

export async function updateProfileStreak(
  userId: string,
  streakCount: number,
  lastStudyDate: string
): Promise<void> {
  const current = await ensureUserProfile(userId, 'UGC NET Aspirant');
  writeJson(KEYS.profile, { ...current, streakCount, lastStudyDate });
}

export async function logFocusMetrics(
  userId: string,
  dateKey: string,
  deltaFocusMinutes: number,
  deltaDistractions: number,
  deltaSessions = 0
): Promise<StudyProfile> {
  const current = await ensureUserProfile(userId, 'UGC NET Aspirant');
  const prevLogs = { ...(current.focusDailyLogs || {}) };
  const existingDay = prevLogs[dateKey] || {
    date: dateKey,
    focusMinutes: 0,
    distractionCount: 0,
    sessionsCount: 0,
  };

  const nextDay = {
    date: dateKey,
    focusMinutes: Math.max(0, Math.round(existingDay.focusMinutes + deltaFocusMinutes)),
    distractionCount: Math.max(0, Math.round(existingDay.distractionCount + deltaDistractions)),
    sessionsCount: Math.max(0, Math.round(existingDay.sessionsCount + deltaSessions)),
  };

  prevLogs[dateKey] = nextDay;

  const focusSessionDurationTotal = Object.values(prevLogs).reduce(
    (sum, item) => sum + (Number(item.focusMinutes) || 0),
    0
  );
  const distractionCountTotal = Object.values(prevLogs).reduce(
    (sum, item) => sum + (Number(item.distractionCount) || 0),
    0
  );

  const updated: StudyProfile = {
    ...current,
    focusDailyLogs: prevLogs,
    focusSessionDurationTotal,
    distractionCountTotal,
  };
  writeJson(KEYS.profile, updated);
  return updated;
}

export async function fetchAllTopics(_userId: string): Promise<SyllabusTopic[]> {
  return readJson<SyllabusTopic[]>(KEYS.topics, []).sort((a, b) => a.orderIndex - b.orderIndex);
}

export async function createTopicsBatch(
  userId: string,
  topics: Omit<SyllabusTopic, 'id'>[]
): Promise<SyllabusTopic[]> {
  const existing = readJson<SyllabusTopic[]>(KEYS.topics, []);
  const created: SyllabusTopic[] = topics.map((t) => ({
    ...t,
    id: makeId('t'),
    userId,
  }));
  writeJson(KEYS.topics, [...existing, ...created]);
  return created;
}

export async function rescheduleTopicsBatch(
  _userId: string,
  updates: Array<{ id: string; scheduledDate: string; orderIndex: number; estimatedMinutes?: number }>
): Promise<void> {
  const map = new Map(updates.map((u) => [u.id, u]));
  const existing = readJson<SyllabusTopic[]>(KEYS.topics, []);
  const next = existing.map((tp) => {
    const upd = map.get(tp.id);
    if (!upd) return tp;
    return {
      ...tp,
      scheduledDate: upd.scheduledDate,
      orderIndex: upd.orderIndex,
      estimatedMinutes:
        typeof upd.estimatedMinutes === 'number' ? upd.estimatedMinutes : tp.estimatedMinutes,
    };
  });
  writeJson(KEYS.topics, next);
}

export async function toggleTopicCompletion(
  _userId: string,
  topicId: string,
  completed: boolean
): Promise<void> {
  const existing = readJson<SyllabusTopic[]>(KEYS.topics, []);
  const next = existing.map((tp) =>
    tp.id === topicId
      ? { ...tp, completed, completedAt: completed ? getTodayDateKey() : '' }
      : tp
  );
  writeJson(KEYS.topics, next);
}

export async function toggleTopicNeedsRevision(
  _userId: string,
  topicId: string,
  needsRevision: boolean
): Promise<void> {
  const existing = readJson<SyllabusTopic[]>(KEYS.topics, []);
  const next = existing.map((tp) => (tp.id === topicId ? { ...tp, needsRevision } : tp));
  writeJson(KEYS.topics, next);
}

export async function updateTopicContent(
  _userId: string,
  topicId: string,
  updates: Partial<Pick<SyllabusTopic, 'summary' | 'keyPoints' | 'notes'>>
): Promise<void> {
  const existing = readJson<SyllabusTopic[]>(KEYS.topics, []);
  const next = existing.map((tp) => (tp.id === topicId ? { ...tp, ...updates } : tp));
  writeJson(KEYS.topics, next);
}

export async function deleteTopicDoc(_userId: string, topicId: string): Promise<void> {
  const existing = readJson<SyllabusTopic[]>(KEYS.topics, []);
  writeJson(
    KEYS.topics,
    existing.filter((tp) => tp.id !== topicId)
  );
}

export async function fetchStudyMaterials(_userId: string): Promise<StudyMaterial[]> {
  return readJson<StudyMaterial[]>(KEYS.materials, []);
}

export async function createStudyMaterial(
  userId: string,
  material: Omit<StudyMaterial, 'id' | 'userId' | 'createdAt'>
): Promise<StudyMaterial> {
  const existing = readJson<StudyMaterial[]>(KEYS.materials, []);
  const created: StudyMaterial = {
    id: makeId('mat'),
    userId,
    ...material,
    createdAt: Date.now(),
  };
  writeJson(KEYS.materials, [created, ...existing].slice(0, 50));
  return created;
}

export async function fetchChatMessages(_userId: string): Promise<ChatMessage[]> {
  return readJson<ChatMessage[]>(KEYS.messages, []);
}

export async function createChatMessage(
  userId: string,
  role: 'user' | 'assistant',
  content: string,
  actionSummary = ''
): Promise<ChatMessage> {
  const existing = readJson<ChatMessage[]>(KEYS.messages, []);
  const created: ChatMessage = {
    id: makeId('msg'),
    userId,
    role,
    content,
    actionSummary,
    createdAt: Date.now(),
  };
  writeJson(KEYS.messages, [...existing, created].slice(-100));
  return created;
}

export async function fetchPracticeQuizzes(_userId: string): Promise<PracticeQuiz[]> {
  return readJson<PracticeQuiz[]>(KEYS.quizzes, []);
}

export async function createPracticeQuiz(
  userId: string,
  quiz: Omit<PracticeQuiz, 'id' | 'userId' | 'createdAt'>
): Promise<PracticeQuiz> {
  const existing = readJson<PracticeQuiz[]>(KEYS.quizzes, []);
  const created: PracticeQuiz = {
    id: makeId('qz'),
    userId,
    ...quiz,
    createdAt: Date.now(),
  };
  writeJson(KEYS.quizzes, [created, ...existing].slice(0, 50));
  return created;
}

export async function submitPracticeQuiz(
  _userId: string,
  quizId: string,
  questions: PracticeQuiz['questions'],
  score: number
): Promise<void> {
  const existing = readJson<PracticeQuiz[]>(KEYS.quizzes, []);
  const next = existing.map((q) =>
    q.id === quizId ? { ...q, questions, score, status: 'completed' as const } : q
  );
  writeJson(KEYS.quizzes, next);
}

export function getCachedTopicLesson(topicId: string, language: Language): TopicLesson | null {
  const all = readJson<Record<string, TopicLesson>>(KEYS.lessons, {});
  return all[`${topicId}::${language}`] || null;
}

export function saveCachedTopicLesson(lesson: TopicLesson): void {
  const all = readJson<Record<string, TopicLesson>>(KEYS.lessons, {});
  all[`${lesson.topicId}::${lesson.language}`] = lesson;
  // Keep latest 60 cached lessons to respect localStorage space
  const entries = Object.entries(all)
    .sort((a, b) => (b[1].generatedAt || 0) - (a[1].generatedAt || 0))
    .slice(0, 60);
  writeJson(KEYS.lessons, Object.fromEntries(entries));
}

