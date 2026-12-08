import React, { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Flame,
  RefreshCw,
  RotateCcw,
  CalendarDays,
  Loader2,
  Sparkles,
  Upload,
  FileUp,
  BookOpen,
  X,
} from 'lucide-react';
import type {
  CalendarDayInfo,
  ImportResult,
  Language,
  StudyProfile,
  SyllabusTopic,
} from '../types';
import { DAY_NAMES, t } from '../utils/i18n';
import {
  CoverageReport,
  formatReadableDate,
  getDaysRemaining,
  getOverduePendingTopics,
  getPreviousDayRevisionTopics,
  getTodayDateKey,
  parseDateKey,
} from '../utils/scheduler';
import { TopicCard } from './TopicCard';
import { StudyInsightsCard } from './StudyInsightsCard';

interface TodayViewProps {
  profile: StudyProfile;
  topics: SyllabusTopic[];
  calendar: CalendarDayInfo[];
  coverage: CoverageReport;
  selectedDate: string;
  onSelectDate: (date: string) => void;
  onToggleComplete: (topic: SyllabusTopic) => void;
  onToggleRevision: (topic: SyllabusTopic) => void;
  onSaveNotes: (topicId: string, notes: string) => Promise<void>;
  onEnrichTopic: (topic: SyllabusTopic) => Promise<void>;
  onTeachTopic: (topic: SyllabusTopic) => void;
  onAskTutor: (topic: SyllabusTopic) => void;
  onRedistribute: () => Promise<void>;
  redistributing: boolean;
  onUploadFile: (text: string, file: File | null) => Promise<ImportResult>;
  onLoadSamplePaper1: () => Promise<void>;
  onGoToSyllabus: () => void;
  onPracticeToday: () => void;
  onLogFocusMetrics: (
    deltaFocusMinutes: number,
    deltaDistractions: number,
    deltaSessions?: number
  ) => Promise<void>;
}

export const TodayView: React.FC<TodayViewProps> = ({
  profile,
  topics,
  calendar,
  coverage,
  selectedDate,
  onSelectDate,
  onToggleComplete,
  onToggleRevision,
  onSaveNotes,
  onEnrichTopic,
  onTeachTopic,
  onAskTutor,
  onRedistribute,
  redistributing,
  onUploadFile,
  onLoadSamplePaper1,
  onGoToSyllabus,
  onPracticeToday,
  onLogFocusMetrics,
}) => {
  const lang: Language = profile.language;
  const todayKey = getTodayDateKey();
  const daysLeft = getDaysRemaining(profile.examDate, todayKey);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadingFileName, setUploadingFileName] = useState('');
  const [dragActive, setDragActive] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const [lastImport, setLastImport] = useState<ImportResult | null>(null);
  const [loadingSample, setLoadingSample] = useState(false);

  const processFile = async (file: File) => {
    setUploadError('');
    setUploading(true);
    setUploadingFileName(file.name);
    try {
      const result = await onUploadFile('', file);
      setLastImport(result);
    } catch (err: any) {
      setUploadError(err?.message || 'Could not read this file. Please try PDF, DOCX, TXT, or an image.');
    } finally {
      setUploading(false);
      setUploadingFileName('');
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) processFile(file);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragActive(false);
    const file = e.dataTransfer.files?.[0];
    if (file) processFile(file);
  };

  const handleSampleClick = async () => {
    setLoadingSample(true);
    setUploadError('');
    try {
      await onLoadSamplePaper1();
    } catch (err: any) {
      setUploadError(err?.message || 'Failed to load sample syllabus.');
    } finally {
      setLoadingSample(false);
    }
  };
  const progressPct =
    coverage.totalTopics > 0
      ? Math.round((coverage.completedTopics / coverage.totalTopics) * 100)
      : 0;

  const overdueTopics = useMemo(() => getOverduePendingTopics(topics, todayKey), [topics, todayKey]);
  const selectedDayInfo = useMemo(
    () => calendar.find((d) => d.date === selectedDate),
    [calendar, selectedDate]
  );

  const dayTopics = useMemo(
    () =>
      topics
        .filter((tp) => tp.scheduledDate === selectedDate)
        .sort((a, b) => a.orderIndex - b.orderIndex),
    [topics, selectedDate]
  );

  const prevRevision = useMemo(
    () => getPreviousDayRevisionTopics(topics, selectedDate),
    [topics, selectedDate]
  );

  const weakTopics = useMemo(() => topics.filter((tp) => tp.needsRevision), [topics]);

  // Build compact horizontal date strip centered around today/selected date (14 days window)
  const dateStrip = useMemo(() => {
    const startIdx = Math.max(
      0,
      calendar.findIndex((d) => d.date >= todayKey) - 2
    );
    return calendar.slice(startIdx, startIdx + 16);
  }, [calendar, todayKey]);

  const totalDayMinutes = dayTopics.reduce((sum, tp) => sum + tp.estimatedMinutes, 0);
  const completedTodayCount = dayTopics.filter((tp) => tp.completed).length;

  return (
    <div className="space-y-6">
      {/* Top KPI Row - Full Width 4-Column Summary */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {daysLeft === 1 ? t(lang, 'dayLeft') : t(lang, 'daysLeft')}
          </p>
          <p className="mt-1.5 text-2xl sm:text-3xl font-bold font-display tabular-nums text-slate-900 dark:text-white">
            {daysLeft}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            {formatReadableDate(profile.examDate, lang)}
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {t(lang, 'overallProgress')}
          </p>
          <p className="mt-1.5 text-2xl sm:text-3xl font-bold font-display tabular-nums text-indigo-600 dark:text-indigo-400">
            {progressPct}%
          </p>
          <div className="mt-2 h-1.5 w-full bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
            <div
              className="h-full bg-indigo-600 dark:bg-indigo-500 rounded-full transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {t(lang, 'streak')}
          </p>
          <div className="mt-1.5 flex items-baseline gap-1.5">
            <span className="text-2xl sm:text-3xl font-bold font-display tabular-nums text-slate-900 dark:text-white">
              {profile.streakCount}
            </span>
            <Flame className="w-5 h-5 text-amber-500 shrink-0" />
          </div>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {coverage.completedTopics}/{coverage.totalTopics} {t(lang, 'topicsCompleted')}
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {lang === 'hi' ? 'सिलेबस कवरेज जांच' : 'Syllabus Coverage'}
          </p>
          <div className="mt-1.5 flex items-center gap-1.5">
            {coverage.allCovered ? (
              <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
            ) : (
              <AlertCircle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0" />
            )}
            <span
              className={`text-sm font-semibold ${
                coverage.allCovered
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : 'text-amber-700 dark:text-amber-400'
              }`}
            >
              {coverage.allCovered ? t(lang, 'coverageAllYes') : t(lang, 'coverageAllNo')}
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {coverage.revisionDaysReserved} {t(lang, 'revisionReserved')}
          </p>
        </div>
      </section>

      {/* Study Insights: Daily Time Spent vs. Target Hours Chart & Actionable Feedback */}
      <StudyInsightsCard
        profile={profile}
        topics={topics}
        onSelectDate={onSelectDate}
        onTeachTopic={onTeachTopic}
        onPracticeToday={onPracticeToday}
        onLogFocusMetrics={onLogFocusMetrics}
      />

      {/* Missed-Day Auto-Redistribution Banner */}
      {overdueTopics.length > 0 && (
        <div className="bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/80 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-semibold text-amber-900 dark:text-amber-200">
                <span className="font-mono tabular-nums">{overdueTopics.length}</span>{' '}
                {t(lang, 'missedDayAlert')}
              </p>
              <p className="text-xs text-amber-800/80 dark:text-amber-300/80 mt-0.5">
                {lang === 'hi'
                  ? 'बचे हुए दिनों में इन्हें संतुलित करके 100% सिलेबस पूरा रखें।'
                  : 'Rebalance them evenly across your remaining study days without losing completed progress.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onRedistribute}
            disabled={redistributing}
            className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-amber-600 text-white text-xs font-semibold hover:bg-amber-700 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
          >
            {redistributing ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <RefreshCw className="w-4 h-4" />
            )}
            <span>{redistributing ? t(lang, 'redistributing') : t(lang, 'redistributeBtn')}</span>
          </button>
        </div>
      )}

      {/* Horizontal Date Scroller */}
      {dateStrip.length > 0 && (
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {dateStrip.map((day) => {
            const dt = parseDateKey(day.date);
            const active = day.date === selectedDate;
            return (
              <button
                key={day.date}
                type="button"
                onClick={() => onSelectDate(day.date)}
                className={`min-h-[58px] min-w-[54px] px-3 py-2 rounded-xl border flex flex-col items-center justify-center transition-colors shrink-0 ${
                  active
                    ? 'bg-indigo-600 border-indigo-600 text-white'
                    : day.type === 'off'
                    ? 'bg-slate-100 dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-400 dark:text-slate-500'
                    : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-indigo-400'
                }`}
              >
                <span className="text-[11px] font-medium">
                  {DAY_NAMES[lang][day.dayOfWeek]}
                </span>
                <span className="text-sm font-bold font-mono tabular-nums mt-0.5">
                  {dt.getDate()}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* Main Content Split: Daily Plan + Sidebar Revision & Weak Topics */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8 space-y-5">
          {/* Day Header */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                <span className="font-mono tabular-nums">
                  {formatReadableDate(selectedDate, lang)}
                </span>
                {selectedDayInfo && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-medium text-indigo-600 dark:text-indigo-400">
                      {selectedDayInfo.type === 'off'
                        ? t(lang, 'offDayLabel')
                        : selectedDayInfo.type === 'revision'
                        ? t(lang, 'revisionDayLabel')
                        : selectedDayInfo.type === 'exam'
                        ? t(lang, 'examDayLabel')
                        : selectedDayInfo.type === 'mock'
                        ? t(lang, 'mockDayLabel')
                        : t(lang, 'studyDayLabel')}
                    </span>
                  </>
                )}
              </div>
              <h2 className="mt-1 text-xl sm:text-2xl font-bold font-display text-slate-900 dark:text-white">
                {selectedDate === todayKey
                  ? t(lang, 'todaysPlan')
                  : formatReadableDate(selectedDate, lang)}
              </h2>
            </div>

            {dayTopics.length > 0 && (
              <div className="flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
                <span className="font-mono tabular-nums">
                  {completedTodayCount}/{dayTopics.length} {t(lang, 'done')}
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">
                  {(totalDayMinutes / 60).toFixed(1)} {t(lang, 'hrs')} / {profile.dailyHours}{' '}
                  {t(lang, 'hrs')}
                </span>
              </div>
            )}
          </div>

          {/* Hidden shared file input for TodayView instant upload */}
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,.docx,.txt,.md,.csv,.json,image/png,image/jpeg,image/webp,image/gif"
            onChange={handleFileChange}
            className="hidden"
            id="today-quick-file-upload"
          />

          {/* Compact Instant File Upload Bar (always accessible when user already has topics) */}
          {topics.length > 0 && (
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragActive(true);
              }}
              onDragLeave={() => setDragActive(false)}
              onDrop={handleDrop}
              className={`rounded-2xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors ${
                dragActive
                  ? 'border-indigo-500 bg-indigo-50/70 dark:bg-indigo-950/40'
                  : 'border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900'
              }`}
            >
              <div className="flex items-start gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                  {uploading ? (
                    <Loader2 className="w-5 h-5 animate-spin" />
                  ) : (
                    <FileUp className="w-5 h-5" />
                  )}
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">
                    {uploading
                      ? lang === 'hi'
                        ? `"${uploadingFileName}" पढ़ा जा रहा है और दैनिक कार्य बनाए जा रहे हैं...`
                        : `Reading "${uploadingFileName}" & creating your daily tasks...`
                      : lang === 'hi'
                      ? 'फ़ाइल अपलोड करें → दैनिक कार्य पाएं'
                      : 'Upload a File → Get Daily Study Tasks'}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {lang === 'hi'
                      ? 'PDF, DOCX, TXT या नोट्स की फोटो यहाँ ड्रॉप करें या चुनें — ऐप इसे समझकर रोज़ के टास्क बना देगा।'
                      : 'Drop or pick a PDF, DOCX, TXT, or photo of your syllabus/notes. The app reads it and adds daily tasks without losing progress.'}
                  </p>
                </div>
              </div>
              <label
                htmlFor="today-quick-file-upload"
                className={`min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  uploading ? 'pointer-events-none opacity-60' : ''
                }`}
              >
                <Upload className="w-4 h-4" />
                <span>{lang === 'hi' ? 'फ़ाइल चुनें' : 'Upload File'}</span>
              </label>
            </div>
          )}

          {/* Upload Error */}
          {uploadError && (
            <div className="rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 px-4 py-3 text-xs text-rose-700 dark:text-rose-300">
              {uploadError}
            </div>
          )}

          {/* AI Understanding Confirmation Banner after file upload */}
          {lastImport && (
            <div className="rounded-2xl border border-emerald-200 dark:border-emerald-800/80 bg-emerald-50/70 dark:bg-emerald-950/30 p-4 flex items-start justify-between gap-3">
              <div className="flex items-start gap-3 min-w-0">
                <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                <div className="space-y-1 min-w-0">
                  <p className="text-xs font-semibold text-emerald-800 dark:text-emerald-300">
                    {lang === 'hi' ? 'फ़ाइल समझ ली गई' : 'File understood'} · {lastImport.fileName}
                  </p>
                  <p className="text-sm text-slate-800 dark:text-slate-200 leading-relaxed">
                    {lastImport.understandingSummary}
                  </p>
                  <p className="text-xs font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                    +{lastImport.addedCount} {lang === 'hi' ? 'नए कार्य' : 'tasks added'} ·{' '}
                    {lastImport.todayTaskCount} {lang === 'hi' ? 'आज के लिए तैयार' : 'scheduled for today'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setLastImport(null)}
                className="p-1 rounded-lg text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 shrink-0"
                aria-label="Dismiss summary"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* Empty Syllabus Onboarding Callout with Direct Drag-and-Drop File Upload */}
          {topics.length === 0 ? (
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragActive(true);
              }}
              onDragLeave={() => setDragActive(false)}
              onDrop={handleDrop}
              className={`rounded-2xl border-2 border-dashed p-7 sm:p-8 text-center space-y-4 transition-colors ${
                dragActive
                  ? 'border-indigo-500 bg-indigo-50/70 dark:bg-indigo-950/40'
                  : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900'
              }`}
            >
              <div className="w-12 h-12 rounded-2xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center mx-auto">
                {uploading ? (
                  <Loader2 className="w-6 h-6 animate-spin" />
                ) : (
                  <FileUp className="w-6 h-6" />
                )}
              </div>
              <div className="max-w-md mx-auto space-y-1.5">
                <h3 className="text-lg font-semibold font-display text-slate-900 dark:text-white">
                  {uploading
                    ? lang === 'hi'
                      ? `"${uploadingFileName}" पढ़ा जा रहा है...`
                      : `Reading "${uploadingFileName}"...`
                    : lang === 'hi'
                    ? 'अपनी सिलेबस या नोट्स फ़ाइल अपलोड करें'
                    : 'Upload your syllabus or notes file to get daily tasks'}
                </h3>
                <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                  {uploading
                    ? lang === 'hi'
                      ? 'ऐप आपकी फ़ाइल को समझ रहा है और आपके बचे हुए दिनों के लिए दैनिक कार्य बना रहा है।'
                      : 'The app is reading your file, breaking it into units & topics, and scheduling 100% of it into daily tasks.'
                    : lang === 'hi'
                    ? 'PDF, DOCX, TXT, या सिलेबस की इमेज अपलोड करें — ऐप इसे समझकर हर दिन के स्पष्ट कार्य तैयार कर देगा।'
                    : 'Upload a PDF, DOCX, TXT, or photo of your UGC NET syllabus or study material. The app will read it and automatically build your daily task list.'}
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                <label
                  htmlFor="today-quick-file-upload"
                  className={`min-h-[46px] inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700 transition-colors cursor-pointer whitespace-nowrap ${
                    uploading ? 'pointer-events-none opacity-60' : ''
                  }`}
                >
                  <Upload className="w-4 h-4" />
                  <span>{lang === 'hi' ? 'फ़ाइल अपलोड करें (PDF / DOCX / इमेज)' : 'Upload File (PDF, DOCX, TXT, Image)'}</span>
                </label>

                <button
                  type="button"
                  onClick={handleSampleClick}
                  disabled={loadingSample || uploading}
                  className="min-h-[46px] inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 transition-colors whitespace-nowrap"
                >
                  {loadingSample ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <BookOpen className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                  )}
                  <span>{t(lang, 'loadSamplePaper1')}</span>
                </button>

                <button
                  type="button"
                  onClick={onGoToSyllabus}
                  className="min-h-[46px] inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline whitespace-nowrap"
                >
                  <span>{lang === 'hi' ? 'या टेक्स्ट पेस्ट करें' : 'Or paste syllabus text'}</span>
                </button>
              </div>
            </div>
          ) : dayTopics.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-2">
              <div className="flex items-center gap-2 text-slate-800 dark:text-slate-200 font-semibold text-base">
                <CalendarDays className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
                <span>
                  {selectedDayInfo?.type === 'off'
                    ? t(lang, 'offDayLabel')
                    : selectedDayInfo?.type === 'revision'
                    ? t(lang, 'revisionDayLabel')
                    : selectedDayInfo?.type === 'exam'
                    ? t(lang, 'examDayLabel')
                    : t(lang, 'noTopicsToday')}
                </span>
              </div>
              <p className="text-sm text-slate-600 dark:text-slate-400">
                {selectedDayInfo?.type === 'revision'
                  ? lang === 'hi'
                    ? 'यह दिन अंतिम रिवीजन और पूर्ण-लंबाई मॉक टेस्ट के लिए आरक्षित है। अपने कमजोर विषयों को दोहराएं और अभ्यास टैब में मॉक टेस्ट दें।'
                    : 'This day is reserved for full revision and UGC NET mock tests. Review weak topics and take a timed mock test in the Practice tab.'
                  : selectedDayInfo?.type === 'off'
                  ? lang === 'hi'
                    ? 'आज आपका अवकाश दिवस है। विश्राम करें या हल्का रिवीजन करें।'
                    : 'Enjoy your scheduled rest day—or do a quick 15-minute recall of weak topics.'
                  : lang === 'hi'
                  ? 'सिलेबस टैब से नए विषय जोड़ें या शेड्यूल संतुलित करें।'
                  : 'Select another date above, or add more syllabus topics in the Syllabus tab.'}
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {dayTopics.map((topic) => (
                <TopicCard
                  key={topic.id}
                  topic={topic}
                  lang={lang}
                  onToggleComplete={onToggleComplete}
                  onToggleRevision={onToggleRevision}
                  onSaveNotes={onSaveNotes}
                  onEnrichTopic={onEnrichTopic}
                  onTeachTopic={onTeachTopic}
                  onAskTutor={onAskTutor}
                />
              ))}

              {/* Practice CTA right after Today's Topics */}
              <div className="pt-2 flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
                <div>
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">
                    {lang === 'hi'
                      ? 'आज पढ़े गए विषयों का तुरंत अभ्यास करें'
                      : 'Test yourself on today’s topics'}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {lang === 'hi'
                      ? 'UGC NET पैटर्न पर आधारित MCQs हल करें।'
                      : 'Generate UGC NET-style Assertion-Reason & conceptual MCQs from today’s list.'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onPracticeToday}
                  className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700 transition-colors whitespace-nowrap shrink-0"
                >
                  <Sparkles className="w-4 h-4" />
                  <span>{t(lang, 'generateDailyMcq')}</span>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Right Column: Previous Day Quick Revision + Weak Topics */}
        <aside className="lg:col-span-4 space-y-5">
          {/* Previous Day's Revision */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3">
            <div className="flex items-center gap-2">
              <RotateCcw className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
              <h3 className="text-sm font-semibold font-display text-slate-900 dark:text-white">
                {t(lang, 'prevDayRevision')}
              </h3>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              {t(lang, 'prevDayRevisionHint')}
            </p>
            {prevRevision.topics.length === 0 ? (
              <p className="text-xs text-slate-400 dark:text-slate-500 pt-1">
                {lang === 'hi'
                  ? 'जब आप पहले दिन के विषय पूरे करेंगे, वे यहाँ त्वरित रिवीजन के लिए दिखेंगे।'
                  : 'Previous study day topics will appear here automatically for daily recall.'}
              </p>
            ) : (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {prevRevision.topics.map((tp) => (
                  <li key={tp.id} className="py-2.5 first:pt-1 last:pb-0 flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-800 dark:text-slate-200 leading-snug">
                        {tp.title}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        {tp.paper} · {tp.unit}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onTeachTopic(tp)}
                      className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline whitespace-nowrap shrink-0 pt-0.5"
                    >
                      {lang === 'hi' ? 'पढ़ें' : 'Teach'}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Weak / Needs Revision Queue */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold font-display text-slate-900 dark:text-white">
                {t(lang, 'weakTopics')}
              </h3>
              <span className="text-xs font-mono tabular-nums text-amber-600 dark:text-amber-400 font-medium">
                {weakTopics.length}
              </span>
            </div>
            {weakTopics.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                {lang === 'hi'
                  ? 'किसी भी कठिन विषय पर "रिवीजन चाहिए" चिह्नित करें ताकि वह यहाँ दिखाई दे।'
                  : 'Flag any tricky topic as "Needs Revision" to build your focused weak-area checklist.'}
              </p>
            ) : (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {weakTopics.slice(0, 8).map((tp) => (
                  <li key={tp.id} className="py-2.5 first:pt-1 last:pb-0 flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-800 dark:text-slate-200 truncate">
                        {tp.title}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                        {tp.unit}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onTeachTopic(tp)}
                      className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline whitespace-nowrap shrink-0 pt-0.5"
                    >
                      {lang === 'hi' ? 'पढ़ें' : 'Teach'}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
};
