import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  writeBatch,
  query,
  where,
  limit,
  serverTimestamp,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import type {
  ChatMessage,
  FocusDailyLog,
  PracticeQuiz,
  StudyMaterial,
  StudyProfile,
  SyllabusTopic,
  TopicLesson,
} from '../types';
import { addDays, computeAutoRevisionDays, getTodayDateKey } from '../utils/scheduler';
import { DEFAULT_UGC_NET_PATTERN } from '../utils/ugcNetSamples';

function sanitizeId(raw?: string): string {
  const base = (raw || `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 9)}`)
    .replace(/[^a-zA-Z0-9_\-]/g, '_')
    .slice(0, 100);
  return base || `id_${Date.now().toString(36)}`;
}

function clampString(val: unknown, max: number, fallback = ''): string {
  const s = typeof val === 'string' ? val : fallback;
  return s.slice(0, max);
}

function clampStringList(val: unknown, maxItems: number, maxItemLen = 280): string[] {
  if (!Array.isArray(val)) return [];
  return val
    .map((x) => String(x || '').trim().slice(0, maxItemLen))
    .filter(Boolean)
    .slice(0, maxItems);
}

export function createDefaultProfile(userId: string, displayName: string): StudyProfile {
  const today = getTodayDateKey();
  const defaultDays = 30;
  return {
    userId,
    displayName: clampString(displayName || 'UGC NET Aspirant', 120),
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
  const path = `users/${userId}`;
  try {
    const ref = doc(db, 'users', userId);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const data = snap.data() as Partial<StudyProfile>;
      const defaults = createDefaultProfile(userId, displayName);
      return {
        ...defaults,
        ...data,
        userId,
        reminderEndTime:
          typeof data.reminderEndTime === 'string' && /^\d{2}:\d{2}$/.test(data.reminderEndTime)
            ? data.reminderEndTime
            : '22:00',
        reminderIntervalMinutes:
          typeof data.reminderIntervalMinutes === 'number' &&
          Number.isFinite(data.reminderIntervalMinutes)
            ? Math.min(720, Math.max(0, Math.round(data.reminderIntervalMinutes)))
            : 60,
        focusSessionDurationTotal: Number(data.focusSessionDurationTotal) || 0,
        distractionCountTotal: Number(data.distractionCountTotal) || 0,
        focusDailyLogs:
          data.focusDailyLogs && typeof data.focusDailyLogs === 'object'
            ? data.focusDailyLogs
            : {},
      };
    }

    const fresh = createDefaultProfile(userId, displayName);
    await setDoc(ref, {
      ...fresh,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return fresh;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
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
  const path = `users/${userId}`;
  try {
    const payload: Record<string, any> = { updatedAt: serverTimestamp() };
    if (updates.examName !== undefined) payload.examName = clampString(updates.examName, 160) || 'UGC NET';
    if (updates.examDate !== undefined) payload.examDate = clampString(updates.examDate, 20);
    if (updates.startDate !== undefined) payload.startDate = clampString(updates.startDate, 20);
    if (updates.dailyHours !== undefined)
      payload.dailyHours = Math.min(18, Math.max(0.5, Number(updates.dailyHours) || 4));
    if (updates.offDays !== undefined)
      payload.offDays = Array.from(new Set(updates.offDays.filter((d) => d >= 0 && d <= 6))).slice(0, 6);
    if (updates.revisionDays !== undefined)
      payload.revisionDays = Math.min(14, Math.max(0, Math.round(Number(updates.revisionDays) || 0)));
    if (updates.examPatternSummary !== undefined)
      payload.examPatternSummary = clampString(updates.examPatternSummary, 4000);

    await updateDoc(doc(db, 'users', userId), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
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
  const path = `users/${userId}`;
  try {
    const payload: Record<string, any> = { updatedAt: serverTimestamp() };
    if (updates.displayName !== undefined) payload.displayName = clampString(updates.displayName, 120);
    if (updates.language !== undefined) payload.language = updates.language === 'hi' ? 'hi' : 'en';
    if (updates.theme !== undefined) payload.theme = updates.theme === 'dark' ? 'dark' : 'light';
    if (updates.reminderEnabled !== undefined) payload.reminderEnabled = Boolean(updates.reminderEnabled);
    if (updates.reminderTime !== undefined) {
      const rt = clampString(updates.reminderTime, 10);
      payload.reminderTime = /^\d{2}:\d{2}$/.test(rt) ? rt : '08:00';
    }
    if (updates.reminderEndTime !== undefined) {
      const ret = clampString(updates.reminderEndTime, 10);
      payload.reminderEndTime = /^\d{2}:\d{2}$/.test(ret) ? ret : '22:00';
    }
    if (updates.reminderIntervalMinutes !== undefined) {
      payload.reminderIntervalMinutes = Math.min(
        720,
        Math.max(0, Math.round(Number(updates.reminderIntervalMinutes) || 0))
      );
    }

    await updateDoc(doc(db, 'users', userId), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function updateProfileStreak(
  userId: string,
  streakCount: number,
  lastStudyDate: string
): Promise<void> {
  const path = `users/${userId}`;
  try {
    await updateDoc(doc(db, 'users', userId), {
      streakCount: Math.min(3650, Math.max(0, Math.round(streakCount))),
      lastStudyDate: clampString(lastStudyDate, 20),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function logFocusMetrics(
  userId: string,
  dateKey: string,
  deltaFocusMinutes: number,
  deltaDistractions: number,
  deltaSessions = 0
): Promise<StudyProfile> {
  const path = `users/${userId}`;
  try {
    const safeMinutes = Math.min(1440, Math.max(0, Math.round(deltaFocusMinutes)));
    const safeDistractions = Math.min(200, Math.max(0, Math.round(deltaDistractions)));
    const safeSessions = Math.min(50, Math.max(0, Math.round(deltaSessions)));

    const current = await ensureUserProfile(userId, 'UGC NET Aspirant');
    const prevLogs: Record<string, FocusDailyLog> = { ...(current.focusDailyLogs || {}) };
    const existingDay = prevLogs[dateKey] || {
      date: dateKey,
      focusMinutes: 0,
      distractionCount: 0,
      sessionsCount: 0,
    };

    prevLogs[dateKey] = {
      date: dateKey,
      focusMinutes: Math.min(1440, existingDay.focusMinutes + safeMinutes),
      distractionCount: Math.min(500, existingDay.distractionCount + safeDistractions),
      sessionsCount: Math.min(100, existingDay.sessionsCount + safeSessions),
    };

    // Keep at most the most recent 60 days so focusDailyLogs stays compact (< 90 rule cap)
    const sortedKeys = Object.keys(prevLogs).sort().slice(-60);
    const trimmedLogs: Record<string, FocusDailyLog> = {};
    for (const k of sortedKeys) {
      trimmedLogs[k] = prevLogs[k];
    }

    const nextTotalFocus = Math.min(
      1000000,
      (Number(current.focusSessionDurationTotal) || 0) + safeMinutes
    );
    const nextTotalDistractions = Math.min(
      1000000,
      (Number(current.distractionCountTotal) || 0) + safeDistractions
    );

    await updateDoc(doc(db, 'users', userId), {
      focusSessionDurationTotal: nextTotalFocus,
      distractionCountTotal: nextTotalDistractions,
      focusDailyLogs: trimmedLogs,
      updatedAt: serverTimestamp(),
    });

    return {
      ...current,
      focusSessionDurationTotal: nextTotalFocus,
      distractionCountTotal: nextTotalDistractions,
      focusDailyLogs: trimmedLogs,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

// TOPICS
export async function fetchAllTopics(userId: string): Promise<SyllabusTopic[]> {
  const path = `users/${userId}/topics`;
  try {
    const q = query(
      collection(db, 'users', userId, 'topics'),
      where('userId', '==', userId),
      limit(300)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<SyllabusTopic, 'id'>) }))
      .sort((a, b) => a.orderIndex - b.orderIndex);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function createTopicsBatch(
  userId: string,
  topics: Omit<SyllabusTopic, 'id'>[]
): Promise<SyllabusTopic[]> {
  const path = `users/${userId}/topics`;
  try {
    const created: SyllabusTopic[] = [];
    const chunkSize = 350;

    for (let i = 0; i < topics.length; i += chunkSize) {
      const slice = topics.slice(i, i + chunkSize);
      const batch = writeBatch(db);

      for (const t of slice) {
        const id = sanitizeId(`t_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`);
        const cleanDoc: Omit<SyllabusTopic, 'id'> = {
          userId,
          paper: clampString(t.paper, 60) || 'Paper 1',
          unit: clampString(t.unit, 160) || 'General Unit',
          title: clampString(t.title, 200) || 'Untitled Topic',
          subtopics: clampStringList(t.subtopics, 20, 280),
          weightage: Math.min(10, Math.max(1, Math.round(Number(t.weightage) || 5))),
          difficulty: ['easy', 'medium', 'hard'].includes(t.difficulty) ? t.difficulty : 'medium',
          estimatedMinutes: Math.min(600, Math.max(10, Math.round(Number(t.estimatedMinutes) || 45))),
          summary: clampString(t.summary, 2000),
          keyPoints: clampStringList(t.keyPoints, 12, 280),
          notes: clampString(t.notes, 8000),
          sourceLabel: clampString(t.sourceLabel, 160),
          scheduledDate: clampString(t.scheduledDate, 20),
          completed: Boolean(t.completed),
          completedAt: clampString(t.completedAt, 40),
          needsRevision: Boolean(t.needsRevision),
          orderIndex: Math.min(10000, Math.max(0, Math.round(Number(t.orderIndex) || 0))),
        };

        batch.set(doc(db, 'users', userId, 'topics', id), {
          ...cleanDoc,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        created.push({ id, ...cleanDoc });
      }

      await batch.commit();
    }

    return created;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function rescheduleTopicsBatch(
  userId: string,
  updates: Array<{ id: string; scheduledDate: string; orderIndex: number }>
): Promise<void> {
  if (updates.length === 0) return;
  const path = `users/${userId}/topics`;
  try {
    const chunkSize = 350;
    for (let i = 0; i < updates.length; i += chunkSize) {
      const slice = updates.slice(i, i + chunkSize);
      const batch = writeBatch(db);
      for (const u of slice) {
        batch.update(doc(db, 'users', userId, 'topics', u.id), {
          scheduledDate: clampString(u.scheduledDate, 20),
          orderIndex: Math.min(10000, Math.max(0, Math.round(u.orderIndex))),
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function toggleTopicCompletion(
  userId: string,
  topicId: string,
  completed: boolean
): Promise<void> {
  const path = `users/${userId}/topics/${topicId}`;
  try {
    await updateDoc(doc(db, 'users', userId, 'topics', topicId), {
      completed,
      completedAt: completed ? getTodayDateKey() : '',
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function toggleTopicNeedsRevision(
  userId: string,
  topicId: string,
  needsRevision: boolean
): Promise<void> {
  const path = `users/${userId}/topics/${topicId}`;
  try {
    await updateDoc(doc(db, 'users', userId, 'topics', topicId), {
      needsRevision,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function updateTopicContent(
  userId: string,
  topicId: string,
  updates: Partial<Pick<SyllabusTopic, 'summary' | 'keyPoints' | 'notes'>>
): Promise<void> {
  const path = `users/${userId}/topics/${topicId}`;
  try {
    const payload: Record<string, any> = { updatedAt: serverTimestamp() };
    if (updates.summary !== undefined) payload.summary = clampString(updates.summary, 2000);
    if (updates.keyPoints !== undefined) payload.keyPoints = clampStringList(updates.keyPoints, 12, 280);
    if (updates.notes !== undefined) payload.notes = clampString(updates.notes, 8000);

    await updateDoc(doc(db, 'users', userId, 'topics', topicId), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteTopicDoc(userId: string, topicId: string): Promise<void> {
  const path = `users/${userId}/topics/${topicId}`;
  try {
    await deleteDoc(doc(db, 'users', userId, 'topics', topicId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// STUDY MATERIALS
function getTimestampMs(val: any): number {
  if (!val) return 0;
  if (typeof val.toMillis === 'function') return val.toMillis();
  if (typeof val.seconds === 'number') return val.seconds * 1000;
  return 0;
}

export async function fetchStudyMaterials(userId: string): Promise<StudyMaterial[]> {
  const path = `users/${userId}/materials`;
  try {
    const q = query(
      collection(db, 'users', userId, 'materials'),
      where('userId', '==', userId),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<StudyMaterial, 'id'>) }))
      .sort((a, b) => getTimestampMs(b.createdAt) - getTimestampMs(a.createdAt));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function createStudyMaterial(
  userId: string,
  material: Omit<StudyMaterial, 'id' | 'userId' | 'createdAt'>
): Promise<StudyMaterial> {
  const id = sanitizeId(`mat_${Date.now().toString(36)}`);
  const path = `users/${userId}/materials/${id}`;
  try {
    const payload = {
      userId,
      title: clampString(material.title, 200) || 'Study Material',
      fileType: material.fileType,
      contentExcerpt: clampString(material.contentExcerpt, 12000),
      topicsAddedCount: Math.min(500, Math.max(0, Math.round(material.topicsAddedCount))),
      createdAt: serverTimestamp(),
    };
    await setDoc(doc(db, 'users', userId, 'materials', id), payload);
    return { id, ...payload };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

// CHAT MESSAGES
export async function fetchChatMessages(userId: string): Promise<ChatMessage[]> {
  const path = `users/${userId}/messages`;
  try {
    const q = query(
      collection(db, 'users', userId, 'messages'),
      where('userId', '==', userId),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<ChatMessage, 'id'>) }))
      .sort((a, b) => getTimestampMs(a.createdAt) - getTimestampMs(b.createdAt));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function createChatMessage(
  userId: string,
  role: 'user' | 'assistant',
  content: string,
  actionSummary = ''
): Promise<ChatMessage> {
  const id = sanitizeId(`msg_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`);
  const path = `users/${userId}/messages/${id}`;
  try {
    const payload = {
      userId,
      role,
      content: clampString(content, 12000) || '...',
      actionSummary: clampString(actionSummary, 400),
      createdAt: serverTimestamp(),
    };
    await setDoc(doc(db, 'users', userId, 'messages', id), payload);
    return { id, ...payload };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

// PRACTICE QUIZZES
export async function fetchPracticeQuizzes(userId: string): Promise<PracticeQuiz[]> {
  const path = `users/${userId}/quizzes`;
  try {
    const q = query(
      collection(db, 'users', userId, 'quizzes'),
      where('userId', '==', userId),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<PracticeQuiz, 'id'>) }))
      .sort((a, b) => getTimestampMs(b.createdAt) - getTimestampMs(a.createdAt));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function createPracticeQuiz(
  userId: string,
  quiz: Omit<PracticeQuiz, 'id' | 'userId' | 'createdAt'>
): Promise<PracticeQuiz> {
  const id = sanitizeId(`qz_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`);
  const path = `users/${userId}/quizzes/${id}`;
  try {
    const cleanQuestions = quiz.questions.slice(0, 30).map((q) => ({
      question: clampString(q.question, 950) || 'Question',
      options: q.options.slice(0, 4).map((o) => clampString(o, 300)),
      correctIndex: Math.min(3, Math.max(0, Math.round(q.correctIndex))),
      explanation: clampString(q.explanation, 900),
      topicTitle: clampString(q.topicTitle, 180),
      selectedIndex: Math.round(q.selectedIndex ?? -1),
    }));

    const payload = {
      userId,
      title: clampString(quiz.title, 200) || 'UGC NET Practice Quiz',
      quizType: quiz.quizType,
      dateKey: clampString(quiz.dateKey, 20),
      durationMinutes: Math.min(180, Math.max(5, Math.round(quiz.durationMinutes))),
      totalQuestions: cleanQuestions.length,
      score: Math.min(100, Math.max(0, Math.round(quiz.score))),
      status: quiz.status,
      questions: cleanQuestions,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(doc(db, 'users', userId, 'quizzes', id), payload);
    return { id, ...payload };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function submitPracticeQuiz(
  userId: string,
  quizId: string,
  questions: PracticeQuiz['questions'],
  score: number
): Promise<void> {
  const path = `users/${userId}/quizzes/${quizId}`;
  try {
    await updateDoc(doc(db, 'users', userId, 'quizzes', quizId), {
      questions: questions.slice(0, 30),
      score: Math.min(100, Math.max(0, Math.round(score))),
      status: 'completed',
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

// Per-user cached guided topic lessons in device localStorage (avoids unnecessary Firestore reads/writes)
function readLessonsCache(userId: string): Record<string, TopicLesson> {
  try {
    const raw = localStorage.getItem(`ugcnet_lessons_v1_${userId}`);
    if (!raw) return {};
    return JSON.parse(raw) as Record<string, TopicLesson>;
  } catch {
    return {};
  }
}

export function getCachedTopicLesson(
  topicId: string,
  language: 'en' | 'hi',
  userId = 'default'
): TopicLesson | null {
  const cache = readLessonsCache(userId);
  return cache[`${topicId}_${language}`] || null;
}

export function saveCachedTopicLesson(lesson: TopicLesson, userId = 'default'): void {
  try {
    const cache = readLessonsCache(userId);
    cache[`${lesson.topicId}_${lesson.language}`] = lesson;
    const keys = Object.keys(cache);
    if (keys.length > 40) {
      delete cache[keys[0]];
    }
    localStorage.setItem(`ugcnet_lessons_v1_${userId}`, JSON.stringify(cache));
  } catch {
    // Ignore storage quota errors
  }
}
