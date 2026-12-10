import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import {
  BookOpen,
  CalendarDays,
  CheckSquare,
  ClipboardCheck,
  MessageSquare,
  Settings,
  Bell,
  X,
  Loader2,
} from 'lucide-react';
import { auth } from './firebase';
import type {
  ChatMessage,
  ImportResult,
  Language,
  ParsedTopicDraft,
  PracticeQuiz,
  StudyMaterial,
  StudyProfile,
  SyllabusTopic,
  TabId,
  ThemeMode,
  TopicLesson,
} from './types';
import {
  createChatMessage,
  createPracticeQuiz,
  createStudyMaterial,
  createTopicsBatch,
  deleteTopicDoc,
  ensureUserProfile,
  fetchAllTopics,
  fetchChatMessages,
  fetchPracticeQuizzes,
  fetchStudyMaterials,
  getCachedTopicLesson,
  logFocusMetrics,
  rescheduleTopicsBatch,
  saveCachedTopicLesson,
  submitPracticeQuiz,
  toggleTopicCompletion,
  toggleTopicNeedsRevision,
  updateProfilePreferences,
  updateProfileSchedule,
  updateProfileStreak,
  updateTopicContent,
} from './services/firestoreService';
import {
  addDays,
  buildStudyCalendar,
  computeAutoRevisionDays,
  evaluateCoverage,
  getDaysRemaining,
  getTodayDateKey,
  schedulePendingTopics,
} from './utils/scheduler';
import { t } from './utils/i18n';
import { MAX_UPLOAD_BYTES, MAX_UPLOAD_MB, safeFetchJson } from './utils/api';
import { UGC_NET_PAPER1_SAMPLE_TOPICS } from './utils/ugcNetSamples';
import {
  buildTodayReminderPayload,
  deliverBrowserNotification,
  formatIntervalLabel,
  getCurrentReminderSlot,
  playReminderChime,
} from './utils/reminders';
import { AuthGate } from './components/AuthGate';
import { TodayView } from './components/TodayView';
import { SyllabusView } from './components/SyllabusView';
import { CalendarView } from './components/CalendarView';
import { PracticeView } from './components/PracticeView';
import { ChatView } from './components/ChatView';
import { SetupModal } from './components/SetupModal';
import { TopicLessonModal } from './components/TopicLessonModal';
import { PWAInstallButton } from './components/PWAInstallButton';
import { OfflineIndicator } from './components/OfflineIndicator';

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [verifiedTick, setVerifiedTick] = useState(0);

  const [profile, setProfile] = useState<StudyProfile | null>(null);
  const [topics, setTopics] = useState<SyllabusTopic[]>([]);
  const [materials, setMaterials] = useState<StudyMaterial[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [quizzes, setQuizzes] = useState<PracticeQuiz[]>([]);
  const [loadingData, setLoadingData] = useState(true);

  const [activeTab, setActiveTab] = useState<TabId>('today');
  const [selectedDate, setSelectedDate] = useState<string>(getTodayDateKey());
  const [setupOpen, setSetupOpen] = useState(false);
  const [redistributing, setRedistributing] = useState(false);
  const [chatDraft, setChatDraft] = useState('');
  const [toast, setToast] = useState<{ text: string; tone: 'info' | 'error' } | null>(null);
  const [reminderAlert, setReminderAlert] = useState<{
    title: string;
    body: string;
    pendingCount: number;
  } | null>(null);
  const [snoozedUntilMs, setSnoozedUntilMs] = useState<number>(0);

  // Interactive Topic Teacher modal state
  const [teachingTopicId, setTeachingTopicId] = useState<string | null>(null);
  const [activeLesson, setActiveLesson] = useState<TopicLesson | null>(null);
  const [lessonLoading, setLessonLoading] = useState(false);
  const [lessonError, setLessonError] = useState('');

  const lang: Language = profile?.language ?? 'en';
  const theme: ThemeMode = profile?.theme ?? 'light';

  const showToast = useCallback((text: string, tone: 'info' | 'error' = 'info') => {
    setToast({ text, tone });
    window.setTimeout(() => {
      setToast((prev) => (prev?.text === text ? null : prev));
    }, 4000);
  }, []);

  // Sync Tailwind dark mode class on <html>
  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
  }, [theme]);

  // Subscribe to Firebase Authentication state
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
      if (!firebaseUser) {
        setProfile(null);
        setTopics([]);
        setMaterials([]);
        setMessages([]);
        setQuizzes([]);
        setLoadingData(false);
        setSetupOpen(false);
        setTeachingTopicId(null);
      }
    });
    return () => unsub();
  }, []);

  const handleVerifiedRefresh = useCallback(async () => {
    if (!auth.currentUser) return;
    await auth.currentUser.reload();
    await auth.currentUser.getIdToken(true);
    setUser(auth.currentUser);
    setVerifiedTick((prev) => prev + 1);
  }, []);

  const handleSignOut = useCallback(async () => {
    setSetupOpen(false);
    await signOut(auth);
  }, []);

  // Load authenticated user's private workspace from Firestore
  useEffect(() => {
    if (!authReady || !user || !user.emailVerified) return;

    let cancelled = false;
    setLoadingData(true);

    (async () => {
      try {
        const fallbackName =
          user.displayName || user.email?.split('@')[0] || 'UGC NET Aspirant';
        const prof = await ensureUserProfile(user.uid, fallbackName);
        const [loadedTopics, loadedMaterials, loadedMessages, loadedQuizzes] = await Promise.all([
          fetchAllTopics(user.uid),
          fetchStudyMaterials(user.uid),
          fetchChatMessages(user.uid),
          fetchPracticeQuizzes(user.uid),
        ]);
        if (cancelled) return;
        setProfile(prof);
        setTopics(loadedTopics);
        setMaterials(loadedMaterials);
        setMessages(loadedMessages);
        setQuizzes(loadedQuizzes);
      } catch (err: any) {
        if (!cancelled) {
          showToast(err?.message || 'Failed to load your study data.', 'error');
        }
      } finally {
        if (!cancelled) setLoadingData(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [authReady, user?.uid, user?.emailVerified, verifiedTick, showToast]);

  // Hourly & customizable study reminder watcher (notifies while today's tasks remain pending)
  useEffect(() => {
    if (!user || !profile?.reminderEnabled) return;

    const triggerReminderCheck = () => {
      const now = new Date();
      if (snoozedUntilMs && now.getTime() < snoozedUntilMs) return;

      const todayKey = getTodayDateKey();
      const startTime = profile.reminderTime || '08:00';
      const endTime = profile.reminderEndTime || '22:00';
      const intervalMins =
        typeof profile.reminderIntervalMinutes === 'number'
          ? profile.reminderIntervalMinutes
          : 60;

      const slot = getCurrentReminderSlot(startTime, endTime, intervalMins, now);
      if (!slot) return;

      const payload = buildTodayReminderPayload(profile, topics, false);
      // Stay quiet automatically once all of today's tasks are finished
      if (payload.pendingCount === 0) return;

      const storageKey = `ugcnet_reminded_${user.uid}_${todayKey}_${slot.slotKey}`;
      if (localStorage.getItem(storageKey)) return;

      localStorage.setItem(storageKey, '1');
      setReminderAlert({
        title: payload.title,
        body: payload.body,
        pendingCount: payload.pendingCount,
      });
      playReminderChime();
      void deliverBrowserNotification(
        payload.title,
        payload.body,
        `ugcnet-reminder-${todayKey}-${slot.slotKey}`
      );
    };

    triggerReminderCheck();
    const interval = window.setInterval(triggerReminderCheck, 20000);
    return () => window.clearInterval(interval);
  }, [
    user,
    profile?.reminderEnabled,
    profile?.reminderTime,
    profile?.reminderEndTime,
    profile?.reminderIntervalMinutes,
    profile?.language,
    topics,
    snoozedUntilMs,
  ]);

  const handleTestReminder = useCallback(async () => {
    if (!profile) return;
    const payload = buildTodayReminderPayload(profile, topics, true);
    setReminderAlert({
      title: payload.title,
      body: payload.body,
      pendingCount: payload.pendingCount,
    });
    playReminderChime();
    const sentNative = await deliverBrowserNotification(
      payload.title,
      payload.body,
      `ugcnet-test-${Date.now()}`
    );
    showToast(
      sentNative
        ? lang === 'hi'
          ? 'टेस्ट नोटिफिकेशन भेज दिया गया!'
          : 'Test notification sent!'
        : lang === 'hi'
          ? 'इन-ऐप रिमाइंडर अलर्ट सक्रिय है।'
          : 'In-app study reminder preview triggered.'
    );
  }, [profile, topics, lang, showToast]);

  const handleSnoozeReminder = useCallback(() => {
    setReminderAlert(null);
    const resumeAt = Date.now() + 15 * 60 * 1000;
    setSnoozedUntilMs(resumeAt);
    showToast(
      lang === 'hi'
        ? 'रिमाइंडर 15 मिनट के लिए स्नूज़ किया गया।'
        : 'Reminder snoozed for 15 minutes.'
    );
    window.setTimeout(() => {
      if (!profile) return;
      const payload = buildTodayReminderPayload(profile, topics, false);
      if (payload.pendingCount > 0) {
        setReminderAlert({
          title: payload.title,
          body: payload.body,
          pendingCount: payload.pendingCount,
        });
        playReminderChime();
        void deliverBrowserNotification(
          payload.title,
          payload.body,
          `ugcnet-snooze-${Date.now()}`
        );
      }
    }, 15 * 60 * 1000);
  }, [lang, profile, topics, showToast]);

  const calendar = useMemo(() => {
    if (!profile) return [];
    return buildStudyCalendar(profile, topics);
  }, [profile, topics]);

  const coverage = useMemo(() => {
    if (!profile) {
      return {
        allCovered: false,
        totalTopics: 0,
        completedTopics: 0,
        scheduledPendingTopics: 0,
        unscheduledCount: 0,
        studyDaysAvailable: 0,
        revisionDaysReserved: 0,
        dailyAvgMinutes: 0,
        targetDailyMinutes: 240,
      };
    }
    return evaluateCoverage(topics, profile);
  }, [profile, topics]);

  // Rebalance all pending topics across remaining study days & persist to Firestore
  const rebalanceTopics = useCallback(
    async (currentProfile: StudyProfile, currentTopics: SyllabusTopic[]) => {
      if (!user) return currentTopics;
      const { updatedTopics, changedTopicIds } = schedulePendingTopics(
        currentTopics,
        currentProfile
      );
      if (changedTopicIds.length > 0) {
        const changedSet = new Set(changedTopicIds);
        const batchUpdates = updatedTopics
          .filter((tp) => changedSet.has(tp.id))
          .map((tp) => ({
            id: tp.id,
            scheduledDate: tp.scheduledDate,
            orderIndex: tp.orderIndex,
          }));
        await rescheduleTopicsBatch(user.uid, batchUpdates);
      }
      setTopics(updatedTopics);
      return updatedTopics;
    },
    [user]
  );

  // Add newly parsed topics without losing existing progress & schedule across remaining days
  const appendDraftTopics = useCallback(
    async (
      drafts: ParsedTopicDraft[],
      sourceLabel: string,
      activeProfile: StudyProfile,
      currentTopics: SyllabusTopic[]
    ): Promise<SyllabusTopic[]> => {
      if (!user || drafts.length === 0) return currentTopics;

      // Avoid exact title duplicates
      const existingLower = new Set(currentTopics.map((tp) => tp.title.trim().toLowerCase()));
      const uniqueDrafts = drafts.filter(
        (d) => !existingLower.has(d.title.trim().toLowerCase())
      );
      if (uniqueDrafts.length === 0) return currentTopics;

      const baseOrder = currentTopics.length;
      const toCreate: Omit<SyllabusTopic, 'id'>[] = uniqueDrafts.map((d, i) => ({
        userId: user.uid,
        paper: d.paper,
        unit: d.unit,
        title: d.title,
        subtopics: d.subtopics,
        weightage: d.weightage,
        difficulty: d.difficulty,
        estimatedMinutes: d.estimatedMinutes,
        summary: d.summary,
        keyPoints: d.keyPoints,
        notes: d.notes,
        sourceLabel,
        scheduledDate: getTodayDateKey(),
        completed: false,
        completedAt: '',
        needsRevision: false,
        orderIndex: baseOrder + i,
      }));

      const created = await createTopicsBatch(user.uid, toCreate);
      const merged = [...currentTopics, ...created];
      return await rebalanceTopics(activeProfile, merged);
    },
    [user, rebalanceTopics]
  );

  // Import syllabus / study material via backend AI parser and map to daily tasks
  const handleImportMaterial = async (text: string, file: File | null): Promise<ImportResult> => {
    if (!user || !profile) {
      throw new Error('Study profile is still loading.');
    }
    if (file && file.size > MAX_UPLOAD_BYTES) {
      throw new Error(
        lang === 'hi'
          ? `फ़ाइल बहुत बड़ी है (अधिकतम ${MAX_UPLOAD_MB} MB)। कृपया छोटी फ़ाइल अपलोड करें या टेक्स्ट पेस्ट करें।`
          : `The selected file is too large (max ${MAX_UPLOAD_MB} MB). Please compress it or paste the syllabus text directly.`
      );
    }
    const formData = new FormData();
    if (text.trim()) formData.append('text', text.trim());
    if (file) formData.append('file', file);
    formData.append('examPattern', profile.examPatternSummary || '');
    formData.append('language', profile.language);
    formData.append('existingTitles', JSON.stringify(topics.map((tp) => tp.title)));

    const data = await safeFetchJson(
      '/api/syllabus/parse',
      {
        method: 'POST',
        body: formData,
      },
      'Could not analyze uploaded material.'
    );

    let nextProfile = profile;
    if (data.detectedExamPattern && data.detectedExamPattern.trim()) {
      const mergedPattern =
        profile.examPatternSummary && !profile.examPatternSummary.includes(data.detectedExamPattern)
          ? `${profile.examPatternSummary}\n${data.detectedExamPattern}`.slice(0, 3900)
          : data.detectedExamPattern.slice(0, 3900);
      await updateProfileSchedule(user.uid, { examPatternSummary: mergedPattern });
      nextProfile = { ...profile, examPatternSummary: mergedPattern };
      setProfile(nextProfile);
    }

    const drafts: ParsedTopicDraft[] = Array.isArray(data.topics) ? data.topics : [];
    const updatedTopics = await appendDraftTopics(
      drafts,
      data.sourceLabel || 'Imported material',
      nextProfile,
      topics
    );

    const addedCount = Math.max(0, updatedTopics.length - topics.length);
    const todayKey = getTodayDateKey();
    const todayTaskCount = updatedTopics.filter(
      (tp) => tp.scheduledDate === todayKey && !tp.completed
    ).length;

    const fileName = file ? file.name : text.trim().slice(0, 60) || 'Pasted Syllabus';
    const mat = await createStudyMaterial(user.uid, {
      title: fileName,
      fileType: data.fileType || 'text',
      contentExcerpt: data.materialExcerpt || text.slice(0, 8000),
      topicsAddedCount: addedCount,
    });
    setMaterials((prev) => [mat, ...prev]);
    setSelectedDate(todayKey);

    const understandingSummary =
      typeof data.understandingSummary === 'string' && data.understandingSummary.trim()
        ? data.understandingSummary.trim()
        : lang === 'hi'
        ? `${fileName} से ${addedCount} दैनिक अध्ययन कार्य बनाए गए।`
        : `Analyzed ${fileName} and scheduled ${addedCount} study task(s) across your remaining days.`;

    showToast(
      lang === 'hi'
        ? `${addedCount} विषय जोड़े गए (${todayTaskCount} आज के कार्य तैयार हैं)।`
        : `Created ${addedCount} daily task(s) from ${fileName} (${todayTaskCount} ready for today).`
    );

    return {
      fileName,
      understandingSummary,
      addedCount,
      todayTaskCount,
      totalTasks: updatedTopics.length,
    };
  };

  // Upload a file directly inside Chat Assistant, understand it, and post today's generated tasks in chat
  const handleUploadFileInChat = async (file: File, extraNote: string) => {
    if (!user || !profile) return;
    const userMsgText = extraNote.trim()
      ? `${lang === 'hi' ? 'फ़ाइल अपलोड की गई' : 'Uploaded file'}: ${file.name}\n${extraNote.trim()}`
      : `${lang === 'hi' ? 'फ़ाइल अपलोड की गई' : 'Uploaded file'}: ${file.name}`;

    const savedUserMsg = await createChatMessage(user.uid, 'user', userMsgText, '');
    setMessages((prev) => [...prev, savedUserMsg]);

    const result = await handleImportMaterial(extraNote, file);
    const todayKey = getTodayDateKey();
    const latestTopics = await fetchAllTopics(user.uid);
    const todaysList = latestTopics
      .filter((tp) => tp.scheduledDate === todayKey)
      .slice(0, 6);

    const taskLines =
      todaysList.length > 0
        ? todaysList
            .map((tp, idx) => `${idx + 1}. ${tp.title} (${tp.estimatedMinutes} min · ${tp.unit})`)
            .join('\n')
        : '';

    const assistantReply =
      lang === 'hi'
        ? `${result.understandingSummary}\n\nआज के लिए निर्धारित दैनिक कार्य (${result.todayTaskCount}):\n${taskLines || 'आपके शेष दिनों में सभी कार्य व्यवस्थित कर दिए गए हैं।'}`
        : `${result.understandingSummary}\n\nToday's daily tasks (${result.todayTaskCount}):\n${taskLines || 'All tasks have been mapped across your remaining study days.'}`;

    const actionSummary =
      lang === 'hi'
        ? `${result.fileName} से +${result.addedCount} कार्य जोड़े गए`
        : `Added +${result.addedCount} daily task(s) from ${result.fileName}`;

    const savedAiMsg = await createChatMessage(user.uid, 'assistant', assistantReply, actionSummary);
    setMessages((prev) => [...prev, savedAiMsg]);
  };

  // Load standard NTA UGC NET Paper 1 Syllabus
  const handleLoadSamplePaper1 = async () => {
    if (!user || !profile) return;
    const beforeCount = topics.length;
    const updated = await appendDraftTopics(
      UGC_NET_PAPER1_SAMPLE_TOPICS,
      'Official NTA UGC NET Paper 1 Syllabus',
      profile,
      topics
    );
    const added = updated.length - beforeCount;
    if (added > 0) {
      const mat = await createStudyMaterial(user.uid, {
        title: 'NTA UGC NET Paper 1 (All 10 Units)',
        fileType: 'text',
        contentExcerpt:
          'Standard 10-Unit UGC NET Paper 1 syllabus: Teaching Aptitude, Research Aptitude, Comprehension, Communication, Mathematical Reasoning, Logical Reasoning, Data Interpretation, ICT, People Development & Environment, Higher Education System.',
        topicsAddedCount: added,
      });
      setMaterials((prev) => [mat, ...prev]);
      showToast(
        lang === 'hi'
          ? `पेपर 1 के सभी ${added} विषय आपके शेड्यूल में जोड़ दिए गए।`
          : `Added all ${added} UGC NET Paper 1 topics across your remaining days.`
      );
    } else {
      showToast(
        lang === 'hi'
          ? 'पेपर 1 के सभी विषय पहले से सिलेबस में मौजूद हैं।'
          : 'UGC NET Paper 1 topics are already in your syllabus.'
      );
    }
  };

  // Toggle topic completion & maintain daily study streak
  const handleToggleComplete = async (topic: SyllabusTopic) => {
    if (!user || !profile) return;
    const nextDone = !topic.completed;
    const todayKey = getTodayDateKey();

    setTopics((prev) =>
      prev.map((tp) =>
        tp.id === topic.id
          ? { ...tp, completed: nextDone, completedAt: nextDone ? todayKey : '' }
          : tp
      )
    );
    await toggleTopicCompletion(user.uid, topic.id, nextDone);

    if (nextDone && profile.lastStudyDate !== todayKey) {
      const yesterday = addDays(todayKey, -1);
      const nextStreak =
        profile.lastStudyDate === yesterday ? profile.streakCount + 1 : 1;
      setProfile((prev) =>
        prev ? { ...prev, streakCount: nextStreak, lastStudyDate: todayKey } : prev
      );
      await updateProfileStreak(user.uid, nextStreak, todayKey);
    }
  };

  const handleToggleRevision = async (topic: SyllabusTopic) => {
    if (!user) return;
    const nextRev = !topic.needsRevision;
    setTopics((prev) =>
      prev.map((tp) => (tp.id === topic.id ? { ...tp, needsRevision: nextRev } : tp))
    );
    await toggleTopicNeedsRevision(user.uid, topic.id, nextRev);
  };

  const handleSaveNotes = async (topicId: string, notes: string) => {
    if (!user) return;
    setTopics((prev) => prev.map((tp) => (tp.id === topicId ? { ...tp, notes } : tp)));
    await updateTopicContent(user.uid, topicId, { notes });
    showToast(lang === 'hi' ? 'नोट्स सहेजे गए।' : 'Notes saved.');
  };

  const handleEnrichTopic = async (topic: SyllabusTopic) => {
    if (!user || !profile) return;
    let data: any;
    try {
      data = await safeFetchJson(
        '/api/topics/enrich',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            topic,
            examPattern: profile.examPatternSummary,
            language: profile.language,
          }),
        },
        'Could not generate notes.'
      );
    } catch (err: any) {
      showToast(err?.message || 'Could not generate notes.', 'error');
      return;
    }

    const updates = {
      summary: data.summary || topic.summary,
      keyPoints: Array.isArray(data.keyPoints) && data.keyPoints.length ? data.keyPoints : topic.keyPoints,
      notes: data.notes || topic.notes,
    };
    setTopics((prev) => prev.map((tp) => (tp.id === topic.id ? { ...tp, ...updates } : tp)));
    await updateTopicContent(user.uid, topic.id, updates);
    showToast(lang === 'hi' ? 'विस्तृत नोट्स अपडेट किए गए।' : 'Study notes & key points generated.');
  };

  const handleDeleteTopic = async (topicId: string) => {
    if (!user) return;
    setTopics((prev) => prev.filter((tp) => tp.id !== topicId));
    await deleteTopicDoc(user.uid, topicId);
  };

  const handleRedistribute = async () => {
    if (!user || !profile) return;
    setRedistributing(true);
    try {
      await rebalanceTopics(profile, topics);
      showToast(
        lang === 'hi'
          ? 'सभी लंबित विषय बचे हुए दिनों में संतुलित कर दिए गए।'
          : 'Pending topics redistributed evenly across your remaining study days.'
      );
    } finally {
      setRedistributing(false);
    }
  };

  // Save Setup & Rebalance Plan
  const handleSaveSetup = async (updates: {
    examName: string;
    examDate: string;
    dailyHours: number;
    offDays: number[];
    revisionDays: number;
    examPatternSummary: string;
  }) => {
    if (!user || !profile) return;
    await updateProfileSchedule(user.uid, updates);
    const nextProfile: StudyProfile = { ...profile, ...updates };
    setProfile(nextProfile);
    if (topics.length > 0) {
      await rebalanceTopics(nextProfile, topics);
    }
    showToast(
      lang === 'hi'
        ? 'सेटअप सहेजा गया और दैनिक प्लान अपडेट हो गया।'
        : 'Setup saved and study plan rebalanced.'
    );
  };

  const handleUpdatePrefs = async (updates: {
    language?: Language;
    theme?: ThemeMode;
    reminderEnabled?: boolean;
    reminderTime?: string;
    reminderEndTime?: string;
    reminderIntervalMinutes?: number;
  }) => {
    if (!user || !profile) return;
    setProfile((prev) => (prev ? { ...prev, ...updates } : prev));
    await updateProfilePreferences(user.uid, updates);
  };

  const handleLogFocusMetrics = useCallback(
    async (deltaFocusMinutes: number, deltaDistractions: number, deltaSessions = 0) => {
      if (!user) return;
      const updated = await logFocusMetrics(
        user.uid,
        getTodayDateKey(),
        deltaFocusMinutes,
        deltaDistractions,
        deltaSessions
      );
      setProfile(updated);
      if (deltaFocusMinutes > 0) {
        showToast(
          lang === 'hi'
            ? `${deltaFocusMinutes} मिनट का फ़ोकस सत्र सहेजा गया।`
            : `Logged ${deltaFocusMinutes}m focus session.`
        );
      }
    },
    [user, lang, showToast]
  );

  // Generate UGC NET Daily MCQ or Weekly Mock Test
  const handleGenerateQuiz = async (quizType: 'daily' | 'weekly_mock'): Promise<PracticeQuiz> => {
    if (!user || !profile) throw new Error('Study profile is still loading.');
    const todayKey = getTodayDateKey();

    let targetTopics: SyllabusTopic[] = [];
    if (quizType === 'daily') {
      const todayList = topics.filter((tp) => tp.scheduledDate === todayKey);
      const completedRecent = topics.filter((tp) => tp.completed).slice(-6);
      targetTopics = todayList.length > 0 ? todayList : completedRecent.length > 0 ? completedRecent : topics.slice(0, 6);
    } else {
      const weak = topics.filter((tp) => tp.needsRevision);
      const studied = topics.filter((tp) => tp.completed);
      targetTopics = [...weak, ...studied, ...topics].slice(0, 18);
    }

    const data = await safeFetchJson(
      '/api/practice/generate',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          quizType,
          topics: targetTopics,
          examPattern: profile.examPatternSummary,
          language: profile.language,
          questionCount: quizType === 'weekly_mock' ? 15 : 8,
        }),
      },
      'Failed to generate UGC NET practice questions.'
    );

    const created = await createPracticeQuiz(user.uid, {
      title: data.title,
      quizType,
      dateKey: todayKey,
      durationMinutes: data.durationMinutes || (quizType === 'weekly_mock' ? 25 : 12),
      totalQuestions: data.questions.length,
      score: 0,
      status: 'in_progress',
      questions: data.questions,
    });
    setQuizzes((prev) => [created, ...prev]);
    return created;
  };

  const handleSubmitQuiz = async (
    quizId: string,
    questions: PracticeQuiz['questions'],
    score: number
  ) => {
    if (!user) return;
    await submitPracticeQuiz(user.uid, quizId, questions, score);
    setQuizzes((prev) =>
      prev.map((q) => (q.id === quizId ? { ...q, questions, score, status: 'completed' } : q))
    );
  };

  // Context-Aware AI Chat Assistant (with live plan/pattern/syllabus/note mutations!)
  const handleSendChatMessage = async (text: string) => {
    if (!user || !profile) return;

    const savedUserMsg = await createChatMessage(user.uid, 'user', text, '');
    const nextHistory = [...messages, savedUserMsg];
    setMessages(nextHistory);

    const data = await safeFetchJson(
      '/api/chat',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: text,
          history: nextHistory.slice(-10),
          profile,
          topics,
          materials,
          language: profile.language,
        }),
      },
      'Assistant request failed.'
    );

    let nextProfile = profile;
    let nextTopics = topics;
    const actionsPerformed: string[] = [];

    // 1. Update Exam Pattern memory if shared in chat
    if (data.updatedExamPattern && data.updatedExamPattern.trim()) {
      await updateProfileSchedule(user.uid, { examPatternSummary: data.updatedExamPattern.trim() });
      nextProfile = { ...nextProfile, examPatternSummary: data.updatedExamPattern.trim() };
      setProfile(nextProfile);
      actionsPerformed.push(lang === 'hi' ? 'परीक्षा पैटर्न अपडेट किया गया' : 'Exam pattern saved');
    }

    // 2. Apply schedule updates (dailyHours / examDate / redistribute)
    let needsRebalance = false;
    if (data.scheduleUpdates) {
      const schedPatch: Partial<StudyProfile> = {};
      if (
        typeof data.scheduleUpdates.dailyHours === 'number' &&
        data.scheduleUpdates.dailyHours >= 0.5 &&
        data.scheduleUpdates.dailyHours <= 18
      ) {
        schedPatch.dailyHours = data.scheduleUpdates.dailyHours;
        needsRebalance = true;
      }
      if (
        typeof data.scheduleUpdates.examDate === 'string' &&
        /^\d{4}-\d{2}-\d{2}$/.test(data.scheduleUpdates.examDate)
      ) {
        schedPatch.examDate = data.scheduleUpdates.examDate;
        const rem = getDaysRemaining(data.scheduleUpdates.examDate);
        schedPatch.revisionDays = computeAutoRevisionDays(rem);
        needsRebalance = true;
      }
      if (data.scheduleUpdates.redistribute) {
        needsRebalance = true;
      }
      if (Object.keys(schedPatch).length > 0) {
        await updateProfileSchedule(user.uid, schedPatch);
        nextProfile = { ...nextProfile, ...schedPatch };
        setProfile(nextProfile);
        actionsPerformed.push(lang === 'hi' ? 'शेड्यूल सेटिंग अपडेट की गई' : 'Schedule updated');
      }
    }

    // 3. Append any new syllabus topics shared via chat without losing progress
    if (Array.isArray(data.newTopics) && data.newTopics.length > 0) {
      const before = nextTopics.length;
      nextTopics = await appendDraftTopics(
        data.newTopics,
        'Added via Study Assistant Chat',
        nextProfile,
        nextTopics
      );
      const added = nextTopics.length - before;
      if (added > 0) {
        const mat = await createStudyMaterial(user.uid, {
          title: `Chat Material (${getTodayDateKey()})`,
          fileType: 'chat',
          contentExcerpt: text.slice(0, 8000),
          topicsAddedCount: added,
        });
        setMaterials((prev) => [mat, ...prev]);
        actionsPerformed.push(
          lang === 'hi' ? `${added} नए विषय जोड़े गए` : `Added ${added} topic(s) to plan`
        );
        needsRebalance = false; // already rebalanced in appendDraftTopics
      }
    }

    // 4. Attach extra study notes to existing matching topics
    if (Array.isArray(data.topicNoteUpdates) && data.topicNoteUpdates.length > 0) {
      for (const upd of data.topicNoteUpdates) {
        const target = nextTopics.find((tp) =>
          tp.title.toLowerCase().includes(String(upd.topicTitle || '').toLowerCase())
        );
        if (target && upd.extraNotes) {
          const mergedNotes = [target.notes, upd.extraNotes].filter(Boolean).join('\n\n').slice(0, 7900);
          await updateTopicContent(user.uid, target.id, { notes: mergedNotes });
          nextTopics = nextTopics.map((tp) =>
            tp.id === target.id ? { ...tp, notes: mergedNotes } : tp
          );
          setTopics(nextTopics);
        }
      }
      actionsPerformed.push(lang === 'hi' ? 'विषय नोट्स अपडेट किए गए' : 'Topic notes updated');
    }

    if (needsRebalance && nextTopics.length > 0) {
      await rebalanceTopics(nextProfile, nextTopics);
      actionsPerformed.push(lang === 'hi' ? 'प्लान पुनर्वितरित किया गया' : 'Plan rebalanced');
    }

    const actionSummary =
      data.actionSummary?.trim() || actionsPerformed.join(' · ');

    const savedAiMsg = await createChatMessage(
      user.uid,
      'assistant',
      data.reply,
      actionSummary
    );
    setMessages((prev) => [...prev, savedAiMsg]);
  };

  const handleAskTutorForTopic = (topic: SyllabusTopic) => {
    const prompt =
      lang === 'hi'
        ? `कृपया UGC NET परीक्षा के लिए "${topic.title}" (${topic.unit}) को मुख्य बिंदुओं, उदाहरणों और संभावित प्रश्नों के साथ समझाएं।`
        : `Please explain "${topic.title}" (${topic.unit}) for UGC NET with key exam points, examples, and common PYQ traps.`;
    setChatDraft(prompt);
    setActiveTab('chat');
  };

  // Open Interactive Guided Classroom grounded in uploaded/given material for a topic
  const handleTeachTopic = useCallback(
    async (topic: SyllabusTopic, forceRegenerate = false) => {
      if (!user || !profile) return;
      setTeachingTopicId(topic.id);
      setLessonError('');

      if (!forceRegenerate) {
        const cached = getCachedTopicLesson(topic.id, profile.language, user.uid);
        if (cached) {
          setActiveLesson(cached);
          setLessonLoading(false);
          return;
        }
      }

      setActiveLesson(null);
      setLessonLoading(true);
      try {
        const lesson = await safeFetchJson<TopicLesson>(
          '/api/topics/teach',
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              topic,
              materials,
              examPattern: profile.examPatternSummary,
              language: profile.language,
            }),
          },
          'Could not prepare the guided lesson right now.'
        );
        saveCachedTopicLesson(lesson, user.uid);
        setActiveLesson(lesson);
      } catch (err: any) {
        setLessonError(err?.message || 'Could not prepare the guided lesson right now.');
      } finally {
        setLessonLoading(false);
      }
    },
    [user, profile, materials]
  );

  const teachingTopic = useMemo(
    () => (teachingTopicId ? topics.find((tp) => tp.id === teachingTopicId) || null : null),
    [teachingTopicId, topics]
  );

  const handleAskLessonDoubt = async (question: string): Promise<string> => {
    if (!teachingTopic || !profile) {
      throw new Error('Lesson is not active.');
    }
    const lessonSummary = activeLesson
      ? `${activeLesson.simpleIntroduction}\n${activeLesson.sections
          .map((s) => `${s.heading}: ${s.explanation.slice(0, 350)}`)
          .join('\n')}`
      : '';
    const data = await safeFetchJson<{ answer: string }>(
      '/api/topics/teach/doubt',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          topic: teachingTopic,
          lessonSummary,
          materials,
          question,
          language: profile.language,
        }),
      },
      'Could not answer your doubt right now.'
    );
    return data.answer;
  };

  const navItems: Array<{ id: TabId; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'today', label: t(lang, 'navToday'), icon: CheckSquare },
    { id: 'syllabus', label: t(lang, 'navSyllabus'), icon: BookOpen },
    { id: 'calendar', label: t(lang, 'navCalendar'), icon: CalendarDays },
    { id: 'practice', label: t(lang, 'navPractice'), icon: ClipboardCheck },
    { id: 'chat', label: t(lang, 'navChat'), icon: MessageSquare },
  ];

  // Auth Readiness Gate
  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col items-center justify-center gap-3 text-slate-500 dark:text-slate-400">
        <Loader2 className="w-7 h-7 animate-spin text-indigo-600 dark:text-indigo-400" />
        <p className="text-sm">Checking your account...</p>
      </div>
    );
  }

  if (!user) {
    return <AuthGate />;
  }

  if (!user.emailVerified) {
    return <AuthGate unverifiedUser={user} onVerifiedRefresh={handleVerifiedRefresh} />;
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 pb-20 md:pb-10">
      {/* Top Bar Contract: Exactly 3 Zones (Brand Wordmark — 5 Single-Line Nav Links — 1 Primary Action) */}
      <header className="sticky top-0 z-30 h-14 md:h-16 bg-white/90 dark:bg-slate-900/90 backdrop-blur-md border-b border-slate-200 dark:border-slate-800">
        <div className="max-w-7xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-8">
          {/* Zone 1: Single-element Brand Wordmark */}
          <button
            type="button"
            onClick={() => setActiveTab('today')}
            className="text-base sm:text-lg font-bold font-display tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0"
          >
            {t(lang, 'appName')}
          </button>

          {/* Zone 2: 5 clean single-line text nav links (desktop) */}
          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-7 text-sm font-medium"
          >
            {navItems.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`py-1 whitespace-nowrap shrink-0 transition-colors border-b-2 ${
                    active
                      ? 'border-indigo-600 dark:border-indigo-400 text-indigo-600 dark:text-indigo-400 font-semibold'
                      : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Install App (auto-hides once installed) + Setup */}
          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton lang={lang} variant="header" />
            <button
              type="button"
              onClick={() => setSetupOpen(true)}
              className="min-h-[40px] inline-flex items-center gap-2 px-3.5 sm:px-4 py-2 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold hover:opacity-90 transition-opacity whitespace-nowrap shrink-0"
            >
              <Settings className="w-3.5 h-3.5" />
              <span>{t(lang, 'setupButton')}</span>
            </button>
          </div>
        </div>
      </header>

      {/* In-App Hourly / Custom Study Reminder Banner */}
      {reminderAlert && profile && (
        <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-4">
          <div className="bg-indigo-600 text-white rounded-2xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-sm">
            <div className="flex items-start sm:items-center gap-2.5 text-sm font-medium min-w-0">
              <Bell className="w-4 h-4 shrink-0 mt-0.5 sm:mt-0" />
              <div className="min-w-0">
                <span className="font-semibold">{reminderAlert.title}: </span>
                <span>{reminderAlert.body}</span>
                <span className="ml-2 text-xs text-indigo-100 whitespace-nowrap">
                  ({formatIntervalLabel(profile.reminderIntervalMinutes ?? 60, lang)})
                </span>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
              <button
                type="button"
                onClick={() => {
                  setSelectedDate(getTodayDateKey());
                  setActiveTab('today');
                  setReminderAlert(null);
                }}
                className="min-h-[34px] px-3 py-1 rounded-lg bg-white text-indigo-700 text-xs font-semibold hover:bg-indigo-50 transition-colors whitespace-nowrap"
              >
                {lang === 'hi' ? 'आज के कार्य खोलें' : "Open Today's Plan"}
              </button>
              <button
                type="button"
                onClick={handleSnoozeReminder}
                className="min-h-[34px] px-2.5 py-1 rounded-lg bg-white/15 text-white text-xs font-semibold hover:bg-white/25 transition-colors whitespace-nowrap"
              >
                {lang === 'hi' ? '15 मि स्नूज़' : 'Snooze 15m'}
              </button>
              <button
                type="button"
                onClick={() => setReminderAlert(null)}
                className="p-1.5 rounded-lg hover:bg-white/15 shrink-0"
                aria-label="Dismiss reminder"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Toast Feedback */}
      {toast && (
        <div className="fixed top-16 right-4 z-40 max-w-sm">
          <div
            className={`rounded-xl px-4 py-3 text-xs font-medium shadow-lg border ${
              toast.tone === 'error'
                ? 'bg-rose-600 text-white border-rose-700'
                : 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 border-slate-800 dark:border-slate-200'
            }`}
          >
            {toast.text}
          </div>
        </div>
      )}

      {/* Main Content Container */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-5 sm:py-6">
        {loadingData || !profile ? (
          <div className="py-20 flex flex-col items-center justify-center gap-3 text-slate-500 dark:text-slate-400">
            <Loader2 className="w-7 h-7 animate-spin text-indigo-600 dark:text-indigo-400" />
            <p className="text-sm">
              {lang === 'hi' ? 'आपकी अध्ययन योजना लोड हो रही है...' : 'Loading your UGC NET study plan...'}
            </p>
          </div>
        ) : activeTab === 'today' ? (
          <TodayView
            profile={profile}
            topics={topics}
            calendar={calendar}
            coverage={coverage}
            selectedDate={selectedDate}
            onSelectDate={setSelectedDate}
            onToggleComplete={handleToggleComplete}
            onToggleRevision={handleToggleRevision}
            onSaveNotes={handleSaveNotes}
            onEnrichTopic={handleEnrichTopic}
            onTeachTopic={(tp) => handleTeachTopic(tp, false)}
            onAskTutor={handleAskTutorForTopic}
            onRedistribute={handleRedistribute}
            redistributing={redistributing}
            onUploadFile={handleImportMaterial}
            onLoadSamplePaper1={handleLoadSamplePaper1}
            onGoToSyllabus={() => setActiveTab('syllabus')}
            onPracticeToday={() => setActiveTab('practice')}
            onLogFocusMetrics={handleLogFocusMetrics}
          />
        ) : activeTab === 'syllabus' ? (
          <SyllabusView
            profile={profile}
            topics={topics}
            materials={materials}
            coverage={coverage}
            onImportMaterial={handleImportMaterial}
            onLoadSamplePaper1={handleLoadSamplePaper1}
            onRebalanceAll={handleRedistribute}
            onToggleComplete={handleToggleComplete}
            onToggleRevision={handleToggleRevision}
            onSaveNotes={handleSaveNotes}
            onEnrichTopic={handleEnrichTopic}
            onTeachTopic={(tp) => handleTeachTopic(tp, false)}
            onAskTutor={handleAskTutorForTopic}
            onDeleteTopic={handleDeleteTopic}
            onOpenSetup={() => setSetupOpen(true)}
            onViewToday={() => {
              setSelectedDate(getTodayDateKey());
              setActiveTab('today');
            }}
          />
        ) : activeTab === 'calendar' ? (
          <CalendarView
            profile={profile}
            topics={topics}
            calendar={calendar}
            onJumpToDate={(date) => {
              setSelectedDate(date);
              setActiveTab('today');
            }}
            onToggleRevision={handleToggleRevision}
            onAskTutor={handleAskTutorForTopic}
          />
        ) : activeTab === 'practice' ? (
          <PracticeView
            profile={profile}
            topics={topics}
            quizzes={quizzes}
            onGenerateQuiz={handleGenerateQuiz}
            onSubmitQuiz={handleSubmitQuiz}
          />
        ) : (
          <ChatView
            profile={profile}
            messages={messages}
            pendingDraft={chatDraft}
            onClearDraft={() => setChatDraft('')}
            onSendMessage={handleSendChatMessage}
            onUploadFile={handleUploadFileInChat}
            onViewToday={() => {
              setSelectedDate(getTodayDateKey());
              setActiveTab('today');
            }}
          />
        )}
      </main>

      {/* Mobile Fixed Bottom Tab Bar (Thumb-Zone Navigation, 5 Destinations) */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-30 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 pb-safe"
      >
        <div className="grid grid-cols-5 h-16 items-center">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`min-h-[48px] flex flex-col items-center justify-center gap-0.5 transition-colors ${
                  active
                    ? 'text-indigo-600 dark:text-indigo-400'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="text-[10px] font-medium tracking-tight truncate max-w-[64px]">
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Setup, Preferences & Reminders Modal */}
      {setupOpen && profile && (
        <SetupModal
          profile={profile}
          userEmail={user.email || ''}
          onClose={() => setSetupOpen(false)}
          onSaveSetup={handleSaveSetup}
          onUpdatePrefs={handleUpdatePrefs}
          onTestReminder={handleTestReminder}
          onSignOut={handleSignOut}
        />
      )}

      {/* Interactive Topic Teacher Modal grounded in uploaded/given material */}
      {teachingTopic && profile && (
        <TopicLessonModal
          topic={teachingTopic}
          lang={profile.language}
          lesson={activeLesson}
          loading={lessonLoading}
          error={lessonError}
          onClose={() => setTeachingTopicId(null)}
          onRegenerate={() => handleTeachTopic(teachingTopic, true)}
          onAskDoubt={handleAskLessonDoubt}
          onToggleComplete={handleToggleComplete}
          onToggleRevision={handleToggleRevision}
        />
      )}
      {/* Offline Connectivity Indicator */}
      <OfflineIndicator lang={lang} />
    </div>
  );
}
