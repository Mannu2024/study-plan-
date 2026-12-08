import type { CalendarDayInfo, DayType, StudyProfile, SyllabusTopic } from '../types';

export function formatDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getTodayDateKey(): string {
  return formatDateKey(new Date());
}

export function parseDateKey(dateKey: string): Date {
  const [y, m, d] = dateKey.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1, 12, 0, 0);
}

export function addDays(dateKey: string, days: number): string {
  const dt = parseDateKey(dateKey);
  dt.setDate(dt.getDate() + days);
  return formatDateKey(dt);
}

export function diffDays(fromKey: string, toKey: string): number {
  const a = parseDateKey(fromKey);
  const b = parseDateKey(toKey);
  return Math.round((b.getTime() - a.getTime()) / (1000 * 60 * 60 * 24));
}

export function getDaysRemaining(examDate: string, todayKey = getTodayDateKey()): number {
  return Math.max(0, diffDays(todayKey, examDate));
}

/**
 * Automatically reserve 5 to 7 days for final revision & mock tests,
 * scaling gracefully when fewer than 12 days remain.
 */
export function computeAutoRevisionDays(daysRemaining: number): number {
  if (daysRemaining >= 35) return 7;
  if (daysRemaining >= 22) return 6;
  if (daysRemaining >= 12) return 5;
  if (daysRemaining >= 6) return Math.max(2, Math.floor(daysRemaining * 0.35));
  if (daysRemaining >= 2) return 1;
  return 0;
}

export interface CoverageReport {
  allCovered: boolean;
  totalTopics: number;
  completedTopics: number;
  scheduledPendingTopics: number;
  unscheduledCount: number;
  studyDaysAvailable: number;
  revisionDaysReserved: number;
  dailyAvgMinutes: number;
  targetDailyMinutes: number;
}

/**
 * Build day-by-day calendar metadata from start date (or today) through exam date.
 */
export function buildStudyCalendar(
  profile: StudyProfile,
  topics: SyllabusTopic[],
  todayKey = getTodayDateKey()
): CalendarDayInfo[] {
  const offSet = new Set(profile.offDays || []);
  const start = profile.startDate && profile.startDate < todayKey ? profile.startDate : todayKey;
  const exam = profile.examDate >= todayKey ? profile.examDate : todayKey;
  const totalSpan = Math.min(180, Math.max(0, diffDays(start, exam)));

  const allDates: string[] = [];
  for (let i = 0; i <= totalSpan; i++) {
    allDates.push(addDays(start, i));
  }

  // Identify non-off days strictly before examDate for revision reservation
  const activeBeforeExam = allDates.filter((d) => d < exam && !offSet.has(parseDateKey(d).getDay()));
  const futureActiveBeforeExam = activeBeforeExam.filter((d) => d >= todayKey);
  const revCount = Math.min(
    Math.max(0, profile.revisionDays),
    Math.max(0, futureActiveBeforeExam.length - 1)
  );
  const revisionDateSet = new Set(
    revCount > 0 ? futureActiveBeforeExam.slice(futureActiveBeforeExam.length - revCount) : []
  );

  // Every 7th future study day (outside revision block) is highlighted as a weekly mock check-in
  const studyOnlyFuture = futureActiveBeforeExam.filter((d) => !revisionDateSet.has(d));
  const weeklyMockSet = new Set<string>();
  studyOnlyFuture.forEach((d, idx) => {
    if ((idx + 1) % 7 === 0) {
      weeklyMockSet.add(d);
    }
  });

  // Group topics by scheduledDate
  const topicsByDate = new Map<string, SyllabusTopic[]>();
  for (const topic of topics) {
    if (!topic.scheduledDate) continue;
    const list = topicsByDate.get(topic.scheduledDate) || [];
    list.push(topic);
    topicsByDate.set(topic.scheduledDate, list);
  }

  return allDates.map((date) => {
    const dow = parseDateKey(date).getDay();
    let type: DayType = 'study';
    if (date === exam) {
      type = 'exam';
    } else if (offSet.has(dow)) {
      type = 'off';
    } else if (revisionDateSet.has(date)) {
      type = 'revision';
    } else if (weeklyMockSet.has(date)) {
      type = 'mock';
    }

    const dayTopics = (topicsByDate.get(date) || []).sort((a, b) => a.orderIndex - b.orderIndex);
    const totalMinutes = dayTopics.reduce((sum, t) => sum + (t.estimatedMinutes || 0), 0);
    const completedCount = dayTopics.filter((t) => t.completed).length;

    return {
      date,
      dayOfWeek: dow,
      type,
      topics: dayTopics,
      totalMinutes,
      completedCount,
      isPast: date < todayKey,
      isToday: date === todayKey,
    };
  });
}

/**
 * Computes effective priority weight of a topic combining exam weightage (1–10)
 * and difficulty multiplier.
 */
function getTopicWeightScore(topic: SyllabusTopic): number {
  const wt = Math.min(10, Math.max(1, Number(topic.weightage) || 5));
  const diffFactor = topic.difficulty === 'hard' ? 1.3 : topic.difficulty === 'medium' ? 1.0 : 0.75;
  return wt * diffFactor;
}

/**
 * Distributes ALL pending topics across available study days from today until
 * the start of the reserved revision block according to:
 *  1) Topic weightage (1–10) & difficulty (high-weightage topics get proportionally
 *     more study time and earlier placement so they get revised more before the exam)
 *  2) Remaining active study days & daily study hours (fills all study days evenly
 *     without cramming early days or leaving topics unscheduled)
 * Completed topics keep their original dates so progress is never lost.
 */
export function schedulePendingTopics(
  topics: SyllabusTopic[],
  profile: StudyProfile,
  todayKey = getTodayDateKey()
): { updatedTopics: SyllabusTopic[]; changedTopicIds: string[]; coverage: CoverageReport } {
  const calendar = buildStudyCalendar(profile, [], todayKey);

  // Active study days from today onwards (excluding off days, exam day, and reserved revision block)
  let studyDays = calendar
    .filter((d) => !d.isPast && (d.type === 'study' || d.type === 'mock'))
    .map((d) => d.date);

  // Fallback: if exam is very close and no study days remain before revision, use revision days (and finally today)
  if (studyDays.length === 0) {
    studyDays = calendar.filter((d) => !d.isPast && d.type === 'revision').map((d) => d.date);
  }
  if (studyDays.length === 0) {
    studyDays = [todayKey];
  }

  const completedTopics = topics.filter((t) => t.completed);
  const pendingTopics = topics.filter((t) => !t.completed);

  if (pendingTopics.length === 0) {
    const coverage = evaluateCoverage(completedTopics, profile, todayKey);
    return { updatedTopics: completedTopics, changedTopicIds: [], coverage };
  }

  // Group priority by average/max unit weightage so highest-weightage units are taught first
  const unitScoreSum = new Map<string, number>();
  const unitCount = new Map<string, number>();
  const unitMaxWt = new Map<string, number>();

  for (const tp of pendingTopics) {
    const key = `${tp.paper}::${tp.unit}`;
    const score = getTopicWeightScore(tp);
    unitScoreSum.set(key, (unitScoreSum.get(key) || 0) + score);
    unitCount.set(key, (unitCount.get(key) || 0) + 1);
    unitMaxWt.set(key, Math.max(unitMaxWt.get(key) || 0, tp.weightage || 5));
  }

  const getUnitPriority = (key: string) => {
    const avg = (unitScoreSum.get(key) || 0) / Math.max(1, unitCount.get(key) || 1);
    const maxWt = unitMaxWt.get(key) || 5;
    return avg * 0.7 + maxWt * 0.3;
  };

  const sortedPending = [...pendingTopics].sort((a, b) => {
    const unitKeyA = `${a.paper}::${a.unit}`;
    const unitKeyB = `${b.paper}::${b.unit}`;
    if (unitKeyA !== unitKeyB) {
      const pDiff = getUnitPriority(unitKeyB) - getUnitPriority(unitKeyA);
      if (Math.abs(pDiff) > 0.15) return pDiff;
      const paperCmp = a.paper.localeCompare(b.paper);
      if (paperCmp !== 0) return paperCmp;
      return a.unit.localeCompare(b.unit);
    }
    if (b.weightage !== a.weightage) return b.weightage - a.weightage;
    const diffRank = { hard: 3, medium: 2, easy: 1 };
    if (diffRank[b.difficulty] !== diffRank[a.difficulty]) {
      return diffRank[b.difficulty] - diffRank[a.difficulty];
    }
    return a.orderIndex - b.orderIndex;
  });

  // Allocate minutes per topic proportionally to weightage & days left towards exam
  const dailyTargetMinutes = Math.max(30, Math.round((profile.dailyHours || 4) * 60));
  const totalAvailableMinutes = studyDays.length * dailyTargetMinutes;
  const totalWeightScore = sortedPending.reduce((sum, tp) => sum + getTopicWeightScore(tp), 0);

  // Target total study minutes: use up to 90% of available window when syllabus is rich,
  // or gently scale around base estimated minutes so each topic stays realistic (20–180 min)
  const rawBaseMinutes = sortedPending.reduce(
    (sum, tp) => sum + Math.max(20, Number(tp.estimatedMinutes) || 45),
    0
  );
  const usableTotalMinutes =
    rawBaseMinutes > totalAvailableMinutes
      ? totalAvailableMinutes
      : Math.min(totalAvailableMinutes * 0.9, Math.max(rawBaseMinutes, totalAvailableMinutes * 0.65));

  const allocatedMinutesList = sortedPending.map((tp) => {
    const weightShare = getTopicWeightScore(tp) / Math.max(1, totalWeightScore);
    const proportionalMins = weightShare * usableTotalMinutes;
    const baseMins = Math.max(20, Number(tp.estimatedMinutes) || 45);
    // Blend 65% weightage-and-days-proportional allocation + 35% intrinsic topic length
    const blended = Math.round((proportionalMins * 0.65 + baseMins * 0.35) / 5) * 5;
    const maxSingleTopic = Math.min(180, Math.max(45, Math.round(dailyTargetMinutes * 0.85)));
    return Math.min(maxSingleTopic, Math.max(20, blended));
  });

  const totalAllocatedMinutes = allocatedMinutesList.reduce((s, m) => s + m, 0);
  const changedIds = new Set<string>();
  const rescheduledPending: SyllabusTopic[] = [];

  // Distribute ordered topics cleanly across ALL available study days using cumulative
  // weightage-adjusted minutes so every day has a balanced load and nothing is crammed or skipped.
  let cumulativeMins = 0;

  sortedPending.forEach((topic, idx) => {
    const mins = allocatedMinutesList[idx];
    let dayIdx: number;

    if (sortedPending.length <= studyDays.length) {
      // More study days than topics: space topics proportionally across the full timeline
      // based on cumulative allocated time (higher-weightage topics get wider spacing for depth)
      const ratio = totalAllocatedMinutes > 0 ? cumulativeMins / totalAllocatedMinutes : idx / sortedPending.length;
      dayIdx = Math.min(studyDays.length - 1, Math.floor(ratio * studyDays.length));
    } else {
      // More topics than study days: fill each day evenly up to the proportional daily target
      const midpoint = cumulativeMins + mins * 0.5;
      const ratio = totalAllocatedMinutes > 0 ? midpoint / totalAllocatedMinutes : idx / sortedPending.length;
      dayIdx = Math.min(studyDays.length - 1, Math.floor(ratio * studyDays.length));
    }

    cumulativeMins += mins;
    const assignedDate = studyDays[dayIdx];

    if (
      topic.scheduledDate !== assignedDate ||
      topic.orderIndex !== idx ||
      topic.estimatedMinutes !== mins
    ) {
      changedIds.add(topic.id);
    }

    rescheduledPending.push({
      ...topic,
      estimatedMinutes: mins,
      scheduledDate: assignedDate,
      orderIndex: idx,
    });
  });

  const updatedTopics = [...completedTopics, ...rescheduledPending];
  const coverage = evaluateCoverage(updatedTopics, profile, todayKey);

  return {
    updatedTopics,
    changedTopicIds: Array.from(changedIds),
    coverage,
  };
}

/**
 * Returns transparent breakdown of how topics & study hours are divided by
 * exam weightage tier (High / Medium / Core) and by Unit across remaining days.
 */
export function getWeightageAllocationSummary(topics: SyllabusTopic[]): {
  tiers: Array<{
    tier: 'high' | 'medium' | 'core';
    topicCount: number;
    weightageSharePct: number;
    allocatedMinutes: number;
  }>;
  units: Array<{
    paper: string;
    unit: string;
    topicCount: number;
    completedCount: number;
    avgWeightage: number;
    allocatedMinutes: number;
    startDate: string;
    endDate: string;
  }>;
} {
  const totalWeight = topics.reduce((sum, tp) => sum + Math.max(1, tp.weightage || 5), 0);

  const tierBuckets: Record<'high' | 'medium' | 'core', { count: number; wtSum: number; mins: number }> = {
    high: { count: 0, wtSum: 0, mins: 0 },
    medium: { count: 0, wtSum: 0, mins: 0 },
    core: { count: 0, wtSum: 0, mins: 0 },
  };

  const unitMap = new Map<
    string,
    {
      paper: string;
      unit: string;
      topicCount: number;
      completedCount: number;
      wtSum: number;
      allocatedMinutes: number;
      startDate: string;
      endDate: string;
    }
  >();

  for (const tp of topics) {
    const wt = Math.max(1, tp.weightage || 5);
    const tier: 'high' | 'medium' | 'core' = wt >= 8 ? 'high' : wt >= 5 ? 'medium' : 'core';
    tierBuckets[tier].count += 1;
    tierBuckets[tier].wtSum += wt;
    tierBuckets[tier].mins += tp.estimatedMinutes || 0;

    const uKey = `${tp.paper}::${tp.unit}`;
    const existing = unitMap.get(uKey);
    if (!existing) {
      unitMap.set(uKey, {
        paper: tp.paper,
        unit: tp.unit,
        topicCount: 1,
        completedCount: tp.completed ? 1 : 0,
        wtSum: wt,
        allocatedMinutes: tp.estimatedMinutes || 0,
        startDate: tp.scheduledDate || '',
        endDate: tp.scheduledDate || '',
      });
    } else {
      existing.topicCount += 1;
      if (tp.completed) existing.completedCount += 1;
      existing.wtSum += wt;
      existing.allocatedMinutes += tp.estimatedMinutes || 0;
      if (tp.scheduledDate) {
        if (!existing.startDate || tp.scheduledDate < existing.startDate) {
          existing.startDate = tp.scheduledDate;
        }
        if (!existing.endDate || tp.scheduledDate > existing.endDate) {
          existing.endDate = tp.scheduledDate;
        }
      }
    }
  }

  const tiers = (['high', 'medium', 'core'] as const).map((tier) => ({
    tier,
    topicCount: tierBuckets[tier].count,
    weightageSharePct: totalWeight > 0 ? Math.round((tierBuckets[tier].wtSum / totalWeight) * 100) : 0,
    allocatedMinutes: tierBuckets[tier].mins,
  }));

  const units = Array.from(unitMap.values())
    .map((u) => ({
      paper: u.paper,
      unit: u.unit,
      topicCount: u.topicCount,
      completedCount: u.completedCount,
      avgWeightage: Number((u.wtSum / Math.max(1, u.topicCount)).toFixed(1)),
      allocatedMinutes: u.allocatedMinutes,
      startDate: u.startDate,
      endDate: u.endDate,
    }))
    .sort((a, b) => b.avgWeightage - a.avgWeightage);

  return { tiers, units };
}

export function evaluateCoverage(
  topics: SyllabusTopic[],
  profile: StudyProfile,
  todayKey = getTodayDateKey()
): CoverageReport {
  const calendar = buildStudyCalendar(profile, topics, todayKey);
  const studyDays = calendar.filter((d) => !d.isPast && (d.type === 'study' || d.type === 'mock'));
  const revisionDays = calendar.filter((d) => !d.isPast && d.type === 'revision');

  const completedTopics = topics.filter((t) => t.completed).length;
  const scheduledPendingTopics = topics.filter(
    (t) => !t.completed && Boolean(t.scheduledDate) && t.scheduledDate <= profile.examDate
  ).length;
  const unscheduledCount = topics.filter(
    (t) => !t.completed && (!t.scheduledDate || t.scheduledDate > profile.examDate)
  ).length;

  const pendingMinutes = topics
    .filter((t) => !t.completed)
    .reduce((sum, t) => sum + (t.estimatedMinutes || 0), 0);

  const studyDaysAvailable = Math.max(1, studyDays.length);
  const dailyAvgMinutes = Math.round(pendingMinutes / studyDaysAvailable);

  return {
    allCovered: topics.length > 0 && unscheduledCount === 0,
    totalTopics: topics.length,
    completedTopics,
    scheduledPendingTopics,
    unscheduledCount,
    studyDaysAvailable: studyDays.length,
    revisionDaysReserved: revisionDays.length,
    dailyAvgMinutes,
    targetDailyMinutes: Math.round((profile.dailyHours || 4) * 60),
  };
}

/**
 * Returns topics from the most recent active study day prior to `selectedDate`
 * for the daily previous-day quick revision prompt.
 */
export function getPreviousDayRevisionTopics(
  topics: SyllabusTopic[],
  selectedDate: string
): { previousDate: string | null; topics: SyllabusTopic[] } {
  const earlierDates = Array.from(
    new Set(
      topics
        .filter((t) => t.scheduledDate && t.scheduledDate < selectedDate)
        .map((t) => t.scheduledDate)
    )
  ).sort((a, b) => b.localeCompare(a));

  if (earlierDates.length === 0) {
    return { previousDate: null, topics: [] };
  }

  const prevDate = earlierDates[0];
  const prevTopics = topics
    .filter((t) => t.scheduledDate === prevDate)
    .sort((a, b) => a.orderIndex - b.orderIndex)
    .slice(0, 5);

  return { previousDate: prevDate, topics: prevTopics };
}

export function getOverduePendingTopics(
  topics: SyllabusTopic[],
  todayKey = getTodayDateKey()
): SyllabusTopic[] {
  return topics.filter(
    (t) => !t.completed && Boolean(t.scheduledDate) && t.scheduledDate < todayKey
  );
}

export function formatReadableDate(dateKey: string, lang: 'en' | 'hi' = 'en'): string {
  if (!dateKey) return '';
  const dt = parseDateKey(dateKey);
  return dt.toLocaleDateString(lang === 'hi' ? 'hi-IN' : 'en-IN', {
    day: 'numeric',
    month: 'short',
    weekday: 'short',
  });
}
