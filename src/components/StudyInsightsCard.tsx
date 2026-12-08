import React, { useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  Target,
  TrendingUp,
  CheckCircle2,
  AlertCircle,
  GraduationCap,
  Sparkles,
  Timer,
  Play,
  Pause,
  Square,
  BellOff,
} from 'lucide-react';
import type { Language, StudyProfile, SyllabusTopic } from '../types';
import { DAY_NAMES, t } from '../utils/i18n';
import { addDays, formatReadableDate, getTodayDateKey, parseDateKey } from '../utils/scheduler';

interface StudyInsightsCardProps {
  profile: StudyProfile;
  topics: SyllabusTopic[];
  onSelectDate: (date: string) => void;
  onTeachTopic: (topic: SyllabusTopic) => void;
  onPracticeToday: () => void;
  onLogFocusMetrics: (
    deltaFocusMinutes: number,
    deltaDistractions: number,
    deltaSessions?: number
  ) => Promise<void>;
}

interface DayPerformancePoint {
  date: string;
  dayOfWeek: number;
  dayNumber: number;
  isToday: boolean;
  isOff: boolean;
  targetMinutes: number;
  completedMinutes: number;
  plannedMinutes: number;
  completedCount: number;
}

function formatHours(minutes: number): string {
  const hrs = minutes / 60;
  return hrs === 0 ? '0h' : hrs < 10 ? `${hrs.toFixed(1)}h` : `${Math.round(hrs)}h`;
}

export const StudyInsightsCard: React.FC<StudyInsightsCardProps> = ({
  profile,
  topics,
  onSelectDate,
  onTeachTopic,
  onPracticeToday,
  onLogFocusMetrics,
}) => {
  const lang: Language = profile.language;
  const todayKey = getTodayDateKey();
  const [rangeDays, setRangeDays] = useState<7 | 14>(7);
  const [focusedDate, setFocusedDate] = useState<string>(todayKey);
  const [selectedFocusDate, setSelectedFocusDate] = useState<string>(todayKey);

  // Live focus session stopwatch state
  const [timerRunning, setTimerRunning] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [savingFocus, setSavingFocus] = useState(false);

  useEffect(() => {
    if (!timerRunning) return;
    const id = window.setInterval(() => {
      setElapsedSeconds((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [timerRunning]);

  const handleSaveTimerSession = async () => {
    if (elapsedSeconds <= 0 || savingFocus) return;
    setTimerRunning(false);
    setSavingFocus(true);
    try {
      const loggedMinutes = Math.max(1, Math.round(elapsedSeconds / 60));
      await onLogFocusMetrics(loggedMinutes, 0, 1);
      setElapsedSeconds(0);
      setSelectedFocusDate(todayKey);
    } finally {
      setSavingFocus(false);
    }
  };

  const handleQuickLogFocus = async (mins: number) => {
    if (savingFocus) return;
    setSavingFocus(true);
    try {
      await onLogFocusMetrics(mins, 0, 1);
      setSelectedFocusDate(todayKey);
    } finally {
      setSavingFocus(false);
    }
  };

  const handleLogDistraction = async () => {
    if (savingFocus) return;
    setSavingFocus(true);
    try {
      await onLogFocusMetrics(0, 1, 0);
      setSelectedFocusDate(todayKey);
    } finally {
      setSavingFocus(false);
    }
  };

  const timerClock = `${String(Math.floor(elapsedSeconds / 60)).padStart(2, '0')}:${String(
    elapsedSeconds % 60
  ).padStart(2, '0')}`;

  // Build Last-7-Days Focus Duration & Distraction Count series from StudyProfile
  const focusSeries = useMemo(() => {
    const logs = profile.focusDailyLogs || {};
    const list: Array<{
      date: string;
      dayOfWeek: number;
      dayNumber: number;
      isToday: boolean;
      focusMinutes: number;
      distractionCount: number;
      sessionsCount: number;
    }> = [];

    for (let offset = -6; offset <= 0; offset++) {
      const date = addDays(todayKey, offset);
      const dt = parseDateKey(date);
      const entry = logs[date];
      list.push({
        date,
        dayOfWeek: dt.getDay(),
        dayNumber: dt.getDate(),
        isToday: date === todayKey,
        focusMinutes: entry?.focusMinutes || 0,
        distractionCount: entry?.distractionCount || 0,
        sessionsCount: entry?.sessionsCount || 0,
      });
    }
    return list;
  }, [profile.focusDailyLogs, todayKey]);

  const activeFocusPoint = useMemo(
    () => focusSeries.find((p) => p.date === selectedFocusDate) || focusSeries[focusSeries.length - 1],
    [focusSeries, selectedFocusDate]
  );

  const focusChartMetrics = useMemo(() => {
    const maxFocusVal = Math.max(0, ...focusSeries.map((p) => p.focusMinutes));
    const maxDistVal = Math.max(0, ...focusSeries.map((p) => p.distractionCount));
    const maxFocus = Math.max(60, Math.ceil((maxFocusVal * 1.15) / 30) * 30);
    const maxDistractions = Math.max(5, Math.ceil((maxDistVal * 1.2) / 2) * 2);

    const total7dFocus = focusSeries.reduce((s, p) => s + p.focusMinutes, 0);
    const total7dDistractions = focusSeries.reduce((s, p) => s + p.distractionCount, 0);
    const total7dSessions = focusSeries.reduce((s, p) => s + p.sessionsCount, 0);

    return {
      maxFocus,
      maxDistractions,
      total7dFocus,
      total7dDistractions,
      total7dSessions,
    };
  }, [focusSeries]);

  const dailyTargetMinutes = Math.max(30, Math.round((profile.dailyHours || 4) * 60));

  const points: DayPerformancePoint[] = useMemo(() => {
    const offSet = new Set(profile.offDays || []);
    const result: DayPerformancePoint[] = [];

    for (let offset = -(rangeDays - 1); offset <= 0; offset++) {
      const date = addDays(todayKey, offset);
      const dt = parseDateKey(date);
      const dow = dt.getDay();
      const isOff = offSet.has(dow);

      let completedMinutes = 0;
      let completedCount = 0;
      let plannedMinutes = 0;

      for (const tp of topics) {
        if (tp.scheduledDate === date) {
          plannedMinutes += tp.estimatedMinutes || 0;
        }
        if (tp.completed) {
          const doneDate = tp.completedAt || tp.scheduledDate;
          if (doneDate === date) {
            completedMinutes += tp.estimatedMinutes || 0;
            completedCount += 1;
          }
        }
      }

      result.push({
        date,
        dayOfWeek: dow,
        dayNumber: dt.getDate(),
        isToday: date === todayKey,
        isOff,
        targetMinutes: isOff ? 0 : dailyTargetMinutes,
        completedMinutes,
        plannedMinutes,
        completedCount,
      });
    }

    return result;
  }, [topics, profile.offDays, dailyTargetMinutes, rangeDays, todayKey]);

  const activePoint = useMemo(
    () => points.find((p) => p.date === focusedDate) || points[points.length - 1],
    [points, focusedDate]
  );

  const todayPoint = points[points.length - 1];

  const stats = useMemo(() => {
    const activeDays = points.filter((p) => !p.isOff);
    const totalCompletedMins = points.reduce((s, p) => s + p.completedMinutes, 0);
    const avgActiveMins =
      activeDays.length > 0 ? Math.round(totalCompletedMins / activeDays.length) : 0;
    const targetHitDays = activeDays.filter(
      (p) => p.targetMinutes > 0 && p.completedMinutes >= p.targetMinutes * 0.9
    ).length;

    const maxBarMins = Math.max(
      dailyTargetMinutes,
      ...points.map((p) => Math.max(p.completedMinutes, p.plannedMinutes))
    );
    // Round chart Y ceiling up to a clean multiple of 60 minutes (1 hour)
    const yMaxMinutes = Math.max(120, Math.ceil((maxBarMins * 1.15) / 60) * 60);

    return {
      totalCompletedMins,
      avgActiveMins,
      activeDayCount: activeDays.length,
      targetHitDays,
      yMaxMinutes,
    };
  }, [points, dailyTargetMinutes]);

  // Top pending high-weightage topic for today to offer concrete next-step CTA
  const topPendingToday = useMemo(() => {
    return (
      topics
        .filter((tp) => !tp.completed && tp.scheduledDate === todayKey)
        .sort((a, b) => b.weightage - a.weightage)[0] ||
      topics.filter((tp) => !tp.completed).sort((a, b) => b.weightage - a.weightage)[0] ||
      null
    );
  }, [topics, todayKey]);

  const todayPct =
    todayPoint && todayPoint.targetMinutes > 0
      ? Math.min(100, Math.round((todayPoint.completedMinutes / todayPoint.targetMinutes) * 100))
      : todayPoint && todayPoint.completedMinutes > 0
      ? 100
      : 0;

  // Build actionable, data-driven study feedback
  const feedback = useMemo(() => {
    if (topics.length === 0) {
      return {
        tone: 'neutral' as const,
        headline:
          lang === 'hi'
            ? 'अपने दैनिक प्रदर्शन को ट्रैक करना शुरू करें'
            : 'Start tracking your daily pace',
        body:
          lang === 'hi'
            ? 'सिलेबस या नोट्स अपलोड करें और जैसे-जैसे विषय पूरे करेंगे, यहाँ समय बनाम लक्ष्य ग्राफ अपडेट होगा।'
            : 'Upload your syllabus or load Paper 1 below. As you check off topics, your completed study hours will plot against your daily target here.',
      };
    }

    if (todayPoint.isOff && todayPoint.completedMinutes === 0) {
      return {
        tone: 'positive' as const,
        headline: lang === 'hi' ? 'आज निर्धारित अवकाश दिवस है' : 'Scheduled rest day',
        body:
          lang === 'hi'
            ? `पिछले ${rangeDays} दिनों में आपका औसत ${formatHours(stats.avgActiveMins)}/दिन रहा है। आज हल्का रिवीजन या विश्राम करें।`
            : `Your ${rangeDays}-day average is ${formatHours(stats.avgActiveMins)}/active day. Rest up or do a quick 15-minute recall of weak topics.`,
      };
    }

    const remainingMinsToday = Math.max(0, todayPoint.targetMinutes - todayPoint.completedMinutes);

    if (todayPoint.targetMinutes > 0 && todayPoint.completedMinutes >= todayPoint.targetMinutes) {
      return {
        tone: 'positive' as const,
        headline:
          lang === 'hi'
            ? 'आज का अध्ययन लक्ष्य पूरा हुआ!'
            : 'Daily study target achieved!',
        body:
          lang === 'hi'
            ? `आपने आज ${formatHours(todayPoint.completedMinutes)} पढ़ाई पूरी कर ली है (लक्ष्य ${formatHours(todayPoint.targetMinutes)})। अब आज के विषयों पर UGC NET MCQs हल करके पकड़ मजबूत करें।`
            : `You logged ${formatHours(todayPoint.completedMinutes)} against your ${formatHours(todayPoint.targetMinutes)} target today. Lock in retention with a quick Daily MCQ set.`,
      };
    }

    if (todayPoint.completedMinutes > 0) {
      return {
        tone: 'progress' as const,
        headline:
          lang === 'hi'
            ? `लक्ष्य से ${formatHours(remainingMinsToday)} दूर हैं`
            : `${formatHours(remainingMinsToday)} left to hit today’s goal`,
        body: topPendingToday
          ? lang === 'hi'
            ? `अच्छी शुरुआत (${formatHours(todayPoint.completedMinutes)} पूर्ण)। अगला उच्च-वेटेज विषय "${topPendingToday.title}" (${topPendingToday.weightage}/10) पढ़ें।`
            : `Solid momentum (${formatHours(todayPoint.completedMinutes)} done). Next up: tackle high-weightage "${topPendingToday.title}" (${topPendingToday.weightage}/10, ${topPendingToday.estimatedMinutes}m).`
          : lang === 'hi'
          ? `अच्छी प्रगति! लक्ष्य पूरा करने के लिए बचे हुए लंबित विषय या रिवीजन पूरा करें।`
          : `Good momentum! Finish remaining pending topics or run a quick revision quiz to close today’s gap.`,
      };
    }

    // 0 minutes completed today
    const behindAvg = stats.avgActiveMins < dailyTargetMinutes * 0.65;
    return {
      tone: 'action' as const,
      headline:
        lang === 'hi'
          ? `आज का लक्ष्य: ${formatHours(todayPoint.targetMinutes)} (${todayPoint.plannedMinutes > 0 ? `${formatHours(todayPoint.plannedMinutes)} नियोजित` : 'शुरू करें'})`
          : `Today’s target: ${formatHours(todayPoint.targetMinutes)} — ready to begin`,
      body: topPendingToday
        ? lang === 'hi'
          ? `सबसे अधिक वेटेज वाले विषय "${topPendingToday.title}" (${topPendingToday.estimatedMinutes} मिनट) से शुरुआत करें${behindAvg ? ' ताकि साप्ताहिक औसत लक्ष्य के करीब आ सके।' : '।'}`
          : `Start with your highest-weightage topic "${topPendingToday.title}" (${topPendingToday.estimatedMinutes}m)${behindAvg ? ' to lift your daily average closer to your goal.' : ' to get on the board today.'}`
        : lang === 'hi'
        ? 'आज के विषय पूरे करते ही आपका वास्तविक समय बनाम लक्ष्य यहाँ अपडेट हो जाएगा।'
        : 'Mark your first topic complete today to log your study hours against your daily goal.',
    };
  }, [topics.length, todayPoint, rangeDays, stats.avgActiveMins, dailyTargetMinutes, topPendingToday, lang]);

  const targetLineBottomPct = Math.min(
    96,
    Math.max(4, (dailyTargetMinutes / stats.yMaxMinutes) * 100)
  );
  const yTicks = [stats.yMaxMinutes, Math.round(stats.yMaxMinutes / 2), 0];

  return (
    <section
      aria-label={lang === 'hi' ? 'अध्ययन इनसाइट्स' : 'Study Insights'}
      className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5"
    >
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
            <BarChart3 className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-base font-bold font-display text-slate-900 dark:text-white leading-tight">
              {lang === 'hi' ? 'अध्ययन इनसाइट्स' : 'Study Insights'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {lang === 'hi'
                ? 'दैनिक अध्ययन समय बनाम लक्ष्य घंटे'
                : 'Daily time spent vs. target hours'}
            </p>
          </div>
        </div>

        {/* 7D / 14D Range Toggle + Legend */}
        <div className="flex flex-wrap items-center gap-3">
          <div className="hidden sm:flex items-center gap-3 text-[11px] text-slate-500 dark:text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-xs bg-indigo-600 dark:bg-indigo-400" />
              {lang === 'hi' ? 'पूर्ण समय' : 'Time spent'}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-xs bg-emerald-500 dark:bg-emerald-400" />
              {lang === 'hi' ? 'लक्ष्य पूर्ण' : 'Target met'}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 border-t-2 border-dashed border-amber-500" />
              {lang === 'hi' ? 'लक्ष्य' : 'Target'} ({profile.dailyHours}h)
            </span>
          </div>

          <div className="inline-flex items-center p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800">
            {([7, 14] as const).map((days) => (
              <button
                key={days}
                type="button"
                onClick={() => setRangeDays(days)}
                className={`px-2.5 py-1 rounded-md text-xs font-mono font-semibold transition-colors whitespace-nowrap ${
                  rangeDays === days
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {days}D
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Main 12-Col Body: Chart (8 cols) + Actionable Feedback & Metrics (4 cols) */}
      <div className="mt-4 grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Left: Interactive Bar Chart with Target Reference Line */}
        <div className="lg:col-span-8 flex flex-col justify-between gap-3">
          {/* Selected Bar Inspection Strip */}
          {activePoint && (
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-950/60 border border-slate-100 dark:border-slate-800 rounded-xl px-3.5 py-2">
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
                <span className="font-semibold text-slate-900 dark:text-white">
                  {activePoint.isToday
                    ? lang === 'hi'
                      ? 'आज'
                      : 'Today'
                    : formatReadableDate(activePoint.date, lang)}
                </span>
                <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">·</span>
                <span className="font-mono tabular-nums">
                  {lang === 'hi' ? 'अध्ययन' : 'Spent'}:{' '}
                  <strong className="text-indigo-600 dark:text-indigo-400">
                    {formatHours(activePoint.completedMinutes)}
                  </strong>
                </span>
                <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">·</span>
                <span className="font-mono tabular-nums">
                  {lang === 'hi' ? 'लक्ष्य' : 'Target'}:{' '}
                  <strong>
                    {activePoint.isOff ? (lang === 'hi' ? 'अवकाश' : 'Off') : formatHours(activePoint.targetMinutes)}
                  </strong>
                </span>
                {activePoint.plannedMinutes > 0 && (
                  <>
                    <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">·</span>
                    <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      {lang === 'hi' ? 'नियोजित' : 'Planned'}: {formatHours(activePoint.plannedMinutes)}
                    </span>
                  </>
                )}
              </div>
              <span className="font-mono tabular-nums text-[11px] text-slate-500 dark:text-slate-400">
                {activePoint.completedCount} {t(lang, 'done')}
              </span>
            </div>
          )}

          {/* Chart Canvas */}
          <div className="flex gap-2.5 pt-2">
            {/* Y-Axis Labels */}
            <div className="w-8 h-40 flex flex-col justify-between items-end text-[10px] font-mono tabular-nums text-slate-400 dark:text-slate-500 shrink-0 pb-1">
              {yTicks.map((mins, i) => (
                <span key={i}>{formatHours(mins)}</span>
              ))}
            </div>

            {/* Plot Area */}
            <div className="flex-1 min-w-0">
              <div className="relative h-40 border-b border-slate-200 dark:border-slate-800">
                {/* Horizontal Subtle Grid Lines */}
                <div className="absolute inset-x-0 top-0 border-t border-slate-100 dark:border-slate-800/70 pointer-events-none" />
                <div className="absolute inset-x-0 top-1/2 border-t border-slate-100 dark:border-slate-800/70 pointer-events-none" />

                {/* Daily Target Reference Line */}
                <div
                  className="absolute inset-x-0 border-t-2 border-dashed border-amber-500/80 dark:border-amber-400/75 pointer-events-none z-10 flex justify-end"
                  style={{ bottom: `${targetLineBottomPct}%` }}
                >
                  <span className="-mt-4 bg-white/90 dark:bg-slate-900/90 px-1.5 text-[10px] font-mono font-semibold text-amber-600 dark:text-amber-400">
                    {formatHours(dailyTargetMinutes)}
                  </span>
                </div>

                {/* Day Bars */}
                <div
                  className="relative h-full grid items-end gap-1.5 sm:gap-2 px-0.5"
                  style={{ gridTemplateColumns: `repeat(${points.length}, minmax(0, 1fr))` }}
                >
                  {points.map((pt) => {
                    const spentPct = Math.min(100, (pt.completedMinutes / stats.yMaxMinutes) * 100);
                    const plannedPct = Math.min(100, (pt.plannedMinutes / stats.yMaxMinutes) * 100);
                    const metTarget =
                      !pt.isOff && pt.targetMinutes > 0 && pt.completedMinutes >= pt.targetMinutes;
                    const selected = activePoint?.date === pt.date;

                    return (
                      <button
                        key={pt.date}
                        type="button"
                        onMouseEnter={() => setFocusedDate(pt.date)}
                        onFocus={() => setFocusedDate(pt.date)}
                        onClick={() => {
                          setFocusedDate(pt.date);
                          onSelectDate(pt.date);
                        }}
                        aria-label={`${formatReadableDate(pt.date, lang)}: ${formatHours(pt.completedMinutes)} spent of ${formatHours(pt.targetMinutes)} target`}
                        className={`group relative h-full flex items-end justify-center rounded-t-lg transition-colors focus:outline-none ${
                          selected ? 'bg-indigo-50/70 dark:bg-indigo-950/30' : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                        }`}
                      >
                        <div className="relative w-full max-w-[30px] h-full flex items-end justify-center">
                          {/* Scheduled / Planned Backdrop Bar */}
                          {plannedPct > 0 && (
                            <div
                              className="absolute bottom-0 w-full rounded-t-md bg-slate-200/75 dark:bg-slate-800 transition-all duration-300"
                              style={{ height: `${Math.max(4, plannedPct)}%` }}
                            />
                          )}

                          {/* Actual Time Spent Bar */}
                          {spentPct > 0 ? (
                            <div
                              className={`relative z-[1] w-full rounded-t-md transition-all duration-300 ${
                                metTarget
                                  ? 'bg-emerald-500 dark:bg-emerald-400'
                                  : 'bg-indigo-600 dark:bg-indigo-500'
                              } ${selected ? 'ring-2 ring-offset-1 ring-indigo-500/60 dark:ring-offset-slate-900' : ''}`}
                              style={{ height: `${Math.max(6, spentPct)}%` }}
                            />
                          ) : (
                            <div
                              className={`relative z-[1] w-full h-[3px] rounded-full ${
                                pt.isOff
                                  ? 'bg-slate-200 dark:bg-slate-800'
                                  : 'bg-slate-300/80 dark:bg-slate-700'
                              }`}
                            />
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* X-Axis Day Labels */}
              <div
                className="mt-1.5 grid gap-1.5 sm:gap-2 px-0.5 text-center"
                style={{ gridTemplateColumns: `repeat(${points.length}, minmax(0, 1fr))` }}
              >
                {points.map((pt, idx) => {
                  const showLabel = rangeDays === 7 || idx % 2 === 0 || pt.isToday;
                  return (
                    <span
                      key={pt.date}
                      className={`text-[10px] leading-tight truncate ${
                        pt.isToday
                          ? 'font-bold text-indigo-600 dark:text-indigo-400'
                          : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {showLabel
                        ? rangeDays === 7
                          ? `${DAY_NAMES[lang][pt.dayOfWeek].slice(0, 3)} ${pt.dayNumber}`
                          : `${pt.dayNumber}`
                        : ''}
                    </span>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* Right: Performance Metrics + Actionable Feedback */}
        <div className="lg:col-span-4 flex flex-col justify-between gap-3">
          {/* Today Progress + Compact KPIs */}
          <div className="space-y-3">
            <div className="rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 p-3.5 space-y-2">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5">
                  <Target className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                  {lang === 'hi' ? 'आज का समय बनाम लक्ष्य' : 'Today vs. Target'}
                </span>
                <span className="font-mono font-bold tabular-nums text-slate-900 dark:text-white">
                  {formatHours(todayPoint.completedMinutes)} /{' '}
                  {todayPoint.isOff ? (lang === 'hi' ? 'अवकाश' : 'Off') : formatHours(todayPoint.targetMinutes)}
                </span>
              </div>
              <div className="h-2 w-full bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${
                    todayPct >= 100
                      ? 'bg-emerald-500 dark:bg-emerald-400'
                      : 'bg-indigo-600 dark:bg-indigo-500'
                  }`}
                  style={{ width: `${todayPct}%` }}
                />
              </div>
              <div className="grid grid-cols-2 gap-2 pt-1 text-[11px]">
                <div>
                  <span className="text-slate-500 dark:text-slate-400 block">
                    {lang === 'hi' ? `${rangeDays}-दिन औसत` : `${rangeDays}d Daily Avg`}
                  </span>
                  <span className="font-mono font-bold tabular-nums text-slate-900 dark:text-white">
                    {formatHours(stats.avgActiveMins)}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 dark:text-slate-400 block">
                    {lang === 'hi' ? 'लक्ष्य पूर्ण दिन' : 'Target Hit Days'}
                  </span>
                  <span className="font-mono font-bold tabular-nums text-slate-900 dark:text-white">
                    {stats.targetHitDays}/{stats.activeDayCount}
                  </span>
                </div>
              </div>
            </div>

            {/* Actionable Feedback Card */}
            <div
              className={`rounded-xl border p-3.5 space-y-2 ${
                feedback.tone === 'positive'
                  ? 'border-emerald-200 dark:border-emerald-900/70 bg-emerald-50/60 dark:bg-emerald-950/25'
                  : feedback.tone === 'progress'
                  ? 'border-indigo-200 dark:border-indigo-900/70 bg-indigo-50/60 dark:bg-indigo-950/25'
                  : feedback.tone === 'action'
                  ? 'border-amber-200 dark:border-amber-900/70 bg-amber-50/60 dark:bg-amber-950/25'
                  : 'border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/40'
              }`}
            >
              <div className="flex items-start gap-2">
                {feedback.tone === 'positive' ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                ) : feedback.tone === 'progress' ? (
                  <TrendingUp className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0 mt-0.5" />
                ) : (
                  <AlertCircle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                )}
                <div className="min-w-0 space-y-1">
                  <p className="text-xs font-bold text-slate-900 dark:text-white leading-snug">
                    {feedback.headline}
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    {feedback.body}
                  </p>
                </div>
              </div>

              {feedback.tone === 'positive' && topics.length > 0 ? (
                <button
                  type="button"
                  onClick={onPracticeToday}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline pt-0.5"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>{t(lang, 'generateDailyMcq')}</span>
                </button>
              ) : topPendingToday && (feedback.tone === 'progress' || feedback.tone === 'action') ? (
                <button
                  type="button"
                  onClick={() => onTeachTopic(topPendingToday)}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline pt-0.5"
                >
                  <GraduationCap className="w-3.5 h-3.5" />
                  <span>
                    {lang === 'hi' ? 'अगला विषय शुरू करें' : 'Teach Next Priority Topic'}
                  </span>
                </button>
              ) : null}
            </div>
          </div>
        </div>
      </div>

      {/* Focus Sessions & Distractions — Last 7 Days Line Chart + Live Tracker */}
      <div className="mt-5 pt-5 border-t border-slate-100 dark:border-slate-800 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-slate-100 dark:bg-slate-800 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
              <Timer className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold font-display text-slate-900 dark:text-white leading-tight">
                {lang === 'hi'
                  ? 'फ़ोकस सत्र और विकर्षण (पिछले 7 दिन)'
                  : 'Focus Sessions & Distractions (Last 7 Days)'}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {lang === 'hi'
                  ? 'गहन एकाग्रता अवधि बनाम विकर्षण संख्या का ट्रेंड'
                  : 'Track deep-focus minutes alongside distraction spikes'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500 dark:text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-0.5 rounded-full bg-indigo-600 dark:bg-indigo-400" />
              {lang === 'hi' ? 'फ़ोकस अवधि (मिनट)' : 'Focus Duration (min)'}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 border-t-2 border-dashed border-rose-500 dark:border-rose-400" />
              {lang === 'hi' ? 'विकर्षण संख्या' : 'Distraction Count'}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          {/* Left 8 cols: Dual-Series 7-Day Line Chart */}
          <div className="lg:col-span-8 flex flex-col justify-between gap-2.5">
            {/* Selected Day Readout */}
            {activeFocusPoint && (
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-950/60 border border-slate-100 dark:border-slate-800 rounded-xl px-3.5 py-2">
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
                  <span className="font-semibold text-slate-900 dark:text-white">
                    {activeFocusPoint.isToday
                      ? lang === 'hi'
                        ? 'आज'
                        : 'Today'
                      : formatReadableDate(activeFocusPoint.date, lang)}
                  </span>
                  <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">·</span>
                  <span className="font-mono tabular-nums">
                    {lang === 'hi' ? 'फ़ोकस' : 'Focus'}:{' '}
                    <strong className="text-indigo-600 dark:text-indigo-400">
                      {activeFocusPoint.focusMinutes}m
                    </strong>
                  </span>
                  <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">·</span>
                  <span className="font-mono tabular-nums">
                    {lang === 'hi' ? 'विकर्षण' : 'Distractions'}:{' '}
                    <strong className="text-rose-600 dark:text-rose-400">
                      {activeFocusPoint.distractionCount}
                    </strong>
                  </span>
                </div>
                <span className="font-mono tabular-nums text-[11px] text-slate-500 dark:text-slate-400">
                  {activeFocusPoint.sessionsCount}{' '}
                  {lang === 'hi' ? 'सत्र' : activeFocusPoint.sessionsCount === 1 ? 'session' : 'sessions'}
                </span>
              </div>
            )}

            {/* SVG Line Chart */}
            {(() => {
              const svgW = 560;
              const svgH = 176;
              const padL = 40;
              const padR = 34;
              const padT = 16;
              const padB = 30;
              const plotW = svgW - padL - padR;
              const plotH = svgH - padT - padB;

              const coords = focusSeries.map((pt, idx) => {
                const x = padL + (idx / Math.max(1, focusSeries.length - 1)) * plotW;
                const yFocus =
                  padT + plotH - (pt.focusMinutes / focusChartMetrics.maxFocus) * plotH;
                const yDist =
                  padT + plotH - (pt.distractionCount / focusChartMetrics.maxDistractions) * plotH;
                return { ...pt, x, yFocus, yDist };
              });

              const focusLinePoints = coords.map((c) => `${c.x.toFixed(1)},${c.yFocus.toFixed(1)}`).join(' ');
              const distLinePoints = coords.map((c) => `${c.x.toFixed(1)},${c.yDist.toFixed(1)}`).join(' ');
              const focusAreaPoints = `${padL},${padT + plotH} ${focusLinePoints} ${padL + plotW},${padT + plotH}`;

              return (
                <div className="w-full overflow-hidden">
                  <svg
                    viewBox={`0 0 ${svgW} ${svgH}`}
                    className="w-full h-44 select-none"
                    role="img"
                    aria-label={
                      lang === 'hi'
                        ? 'पिछले 7 दिनों के फ़ोकस सत्र और विकर्षण लाइन चार्ट'
                        : 'Line chart of Focus Sessions duration and Distraction Count for the last 7 days'
                    }
                  >
                    <defs>
                      <linearGradient id="focusAreaGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#4f46e5" stopOpacity="0.22" />
                        <stop offset="100%" stopColor="#4f46e5" stopOpacity="0.01" />
                      </linearGradient>
                    </defs>

                    {/* Horizontal Grid Lines + Dual Y-Axis Labels */}
                    {[0, 0.5, 1].map((frac, idx) => {
                      const y = padT + plotH * (1 - frac);
                      const focusTick = Math.round(focusChartMetrics.maxFocus * frac);
                      const distTick = Math.round(focusChartMetrics.maxDistractions * frac);
                      return (
                        <g key={idx}>
                          <line
                            x1={padL}
                            y1={y}
                            x2={padL + plotW}
                            y2={y}
                            className={
                              frac === 0
                                ? 'stroke-slate-200 dark:stroke-slate-700'
                                : 'stroke-slate-100 dark:stroke-slate-800'
                            }
                            strokeWidth="1"
                          />
                          <text
                            x={padL - 8}
                            y={y + 3}
                            textAnchor="end"
                            className="fill-indigo-600/80 dark:fill-indigo-400/80 text-[10px] font-mono"
                          >
                            {focusTick}m
                          </text>
                          <text
                            x={padL + plotW + 8}
                            y={y + 3}
                            textAnchor="start"
                            className="fill-rose-500/80 dark:fill-rose-400/80 text-[10px] font-mono"
                          >
                            {distTick}
                          </text>
                        </g>
                      );
                    })}

                    {/* Focus Area Fill */}
                    <polygon points={focusAreaPoints} fill="url(#focusAreaGrad)" />

                    {/* Series 1: Focus Duration Line */}
                    <polyline
                      fill="none"
                      points={focusLinePoints}
                      className="stroke-indigo-600 dark:stroke-indigo-400"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />

                    {/* Series 2: Distraction Count Line */}
                    <polyline
                      fill="none"
                      points={distLinePoints}
                      className="stroke-rose-500 dark:stroke-rose-400"
                      strokeWidth="2.2"
                      strokeDasharray="5 4"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />

                    {/* Interactive Nodes & X-Axis Labels */}
                    {coords.map((c) => {
                      const isSelected = activeFocusPoint?.date === c.date;
                      return (
                        <g
                          key={c.date}
                          className="cursor-pointer"
                          onMouseEnter={() => setSelectedFocusDate(c.date)}
                          onClick={() => setSelectedFocusDate(c.date)}
                        >
                          {/* Subtle active vertical guide */}
                          {isSelected && (
                            <line
                              x1={c.x}
                              y1={padT}
                              x2={c.x}
                              y2={padT + plotH}
                              className="stroke-indigo-200 dark:stroke-indigo-900"
                              strokeWidth="1.5"
                            />
                          )}

                          {/* Invisible wider hit column for easy mobile tapping */}
                          <rect
                            x={c.x - 28}
                            y={padT}
                            width={56}
                            height={plotH + padB}
                            fill="transparent"
                          />

                          {/* Focus Node */}
                          <circle
                            cx={c.x}
                            cy={c.yFocus}
                            r={isSelected ? 5 : 3.5}
                            className="fill-white dark:fill-slate-900 stroke-indigo-600 dark:stroke-indigo-400"
                            strokeWidth={isSelected ? 2.5 : 2}
                          />

                          {/* Distraction Node */}
                          <circle
                            cx={c.x}
                            cy={c.yDist}
                            r={isSelected ? 4.5 : 3}
                            className="fill-white dark:fill-slate-900 stroke-rose-500 dark:stroke-rose-400"
                            strokeWidth={isSelected ? 2.5 : 2}
                          />

                          {/* X-Axis Day Label */}
                          <text
                            x={c.x}
                            y={svgH - 8}
                            textAnchor="middle"
                            className={
                              c.isToday
                                ? 'fill-indigo-600 dark:fill-indigo-400 text-[10px] font-bold'
                                : 'fill-slate-500 dark:fill-slate-400 text-[10px]'
                            }
                          >
                            {DAY_NAMES[lang][c.dayOfWeek].slice(0, 3)} {c.dayNumber}
                          </text>
                        </g>
                      );
                    })}
                  </svg>
                </div>
              );
            })()}
          </div>

          {/* Right 4 cols: Live Focus Timer & Distraction Logger */}
          <div className="lg:col-span-4 flex flex-col justify-between gap-3">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 p-3.5 space-y-3">
              {/* Live Stopwatch Row */}
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    {lang === 'hi' ? 'लाइव फ़ोकस सत्र' : 'Live Focus Session'}
                  </p>
                  <p className="text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-0.5">
                    {timerClock}
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setTimerRunning((r) => !r)}
                    className={`min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                      timerRunning
                        ? 'bg-amber-500 text-white hover:bg-amber-600'
                        : 'bg-indigo-600 text-white hover:bg-indigo-700'
                    }`}
                  >
                    {timerRunning ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                    <span>
                      {timerRunning
                        ? lang === 'hi'
                          ? 'रोकें'
                          : 'Pause'
                        : lang === 'hi'
                        ? 'शुरू करें'
                        : 'Start'}
                    </span>
                  </button>
                  {elapsedSeconds > 0 && (
                    <button
                      type="button"
                      onClick={handleSaveTimerSession}
                      disabled={savingFocus}
                      className="min-h-[38px] inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 disabled:opacity-50 whitespace-nowrap"
                      title={lang === 'hi' ? 'सत्र सहेजें' : 'Save focus session'}
                    >
                      <Square className="w-3 h-3" />
                      <span>{lang === 'hi' ? 'सहेजें' : 'Log'}</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Quick Log Buttons (+25m, +45m, +1 Distraction) */}
              <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-slate-200/70 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => handleQuickLogFocus(25)}
                  disabled={savingFocus}
                  className="min-h-[36px] flex-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono font-semibold text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 disabled:opacity-50 whitespace-nowrap"
                >
                  +25m
                </button>
                <button
                  type="button"
                  onClick={() => handleQuickLogFocus(45)}
                  disabled={savingFocus}
                  className="min-h-[36px] flex-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono font-semibold text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 disabled:opacity-50 whitespace-nowrap"
                >
                  +45m
                </button>
                <button
                  type="button"
                  onClick={handleLogDistraction}
                  disabled={savingFocus}
                  className="min-h-[36px] inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg border border-rose-200 dark:border-rose-900/70 bg-rose-50/70 dark:bg-rose-950/30 text-xs font-semibold text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-950/50 disabled:opacity-50 whitespace-nowrap"
                >
                  <BellOff className="w-3.5 h-3.5" />
                  <span>{lang === 'hi' ? '+1 विकर्षण' : '+1 Distraction'}</span>
                </button>
              </div>
            </div>

            {/* 7-Day Focus & Distraction Totals */}
            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <div className="rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 p-3">
                <span className="text-[11px] text-slate-500 dark:text-slate-400 block">
                  {lang === 'hi' ? '7-दिन फ़ोकस' : '7d Focus Time'}
                </span>
                <span className="mt-0.5 block text-sm font-bold font-mono tabular-nums text-indigo-600 dark:text-indigo-400">
                  {focusChartMetrics.total7dFocus}m
                </span>
                <span className="text-[10px] font-mono tabular-nums text-slate-400 dark:text-slate-500">
                  {lang === 'hi' ? 'कुल' : 'All-time'}: {profile.focusSessionDurationTotal || 0}m
                </span>
              </div>
              <div className="rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 p-3">
                <span className="text-[11px] text-slate-500 dark:text-slate-400 block">
                  {lang === 'hi' ? '7-दिन विकर्षण' : '7d Distractions'}
                </span>
                <span className="mt-0.5 block text-sm font-bold font-mono tabular-nums text-rose-600 dark:text-rose-400">
                  {focusChartMetrics.total7dDistractions}
                </span>
                <span className="text-[10px] font-mono tabular-nums text-slate-400 dark:text-slate-500">
                  {lang === 'hi' ? 'कुल' : 'All-time'}: {profile.distractionCountTotal || 0}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
