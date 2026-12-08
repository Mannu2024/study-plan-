import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Flag,
  Flame,
  ArrowRight,
  Calendar as CalendarIcon,
} from 'lucide-react';
import type { CalendarDayInfo, Language, StudyProfile, SyllabusTopic } from '../types';
import { DAY_NAMES, t } from '../utils/i18n';
import { formatReadableDate, parseDateKey } from '../utils/scheduler';

interface CalendarViewProps {
  profile: StudyProfile;
  topics: SyllabusTopic[];
  calendar: CalendarDayInfo[];
  onJumpToDate: (date: string) => void;
  onToggleRevision: (topic: SyllabusTopic) => void;
  onAskTutor: (topic: SyllabusTopic) => void;
}

export const CalendarView: React.FC<CalendarViewProps> = ({
  profile,
  topics,
  calendar,
  onJumpToDate,
  onToggleRevision,
  onAskTutor,
}) => {
  const lang: Language = profile.language;
  const [focusedDate, setFocusedDate] = useState<string>(
    calendar.find((d) => d.isToday)?.date || calendar[0]?.date || ''
  );

  const focusedDay = useMemo(
    () => calendar.find((d) => d.date === focusedDate) || calendar[0],
    [calendar, focusedDate]
  );

  const unitProgress = useMemo(() => {
    const map = new Map<string, { label: string; total: number; done: number }>();
    for (const tp of topics) {
      const key = `${tp.paper} · ${tp.unit}`;
      const existing = map.get(key) || { label: key, total: 0, done: 0 };
      existing.total += 1;
      if (tp.completed) existing.done += 1;
      map.set(key, existing);
    }
    return Array.from(map.values());
  }, [topics]);

  const weakTopics = useMemo(() => topics.filter((tp) => tp.needsRevision), [topics]);
  const totalCompleted = topics.filter((tp) => tp.completed).length;
  const pct = topics.length ? Math.round((totalCompleted / topics.length) * 100) : 0;

  const dayTypeLabel = (type: CalendarDayInfo['type']) => {
    switch (type) {
      case 'exam':
        return lang === 'hi' ? 'परीक्षा' : 'Exam';
      case 'revision':
        return lang === 'hi' ? 'रिवीजन' : 'Revision';
      case 'mock':
        return lang === 'hi' ? 'मॉक' : 'Mock';
      case 'off':
        return lang === 'hi' ? 'अवकाश' : 'Off';
      default:
        return lang === 'hi' ? 'अध्ययन' : 'Study';
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Progress Summary Bar */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-xl font-bold font-display text-slate-900 dark:text-white">
            {t(lang, 'calendarTitle')}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            <span className="font-mono tabular-nums font-semibold text-indigo-600 dark:text-indigo-400">
              {pct}%
            </span>{' '}
            {t(lang, 'completed')} ·{' '}
            <span className="font-mono tabular-nums">
              {totalCompleted}/{topics.length}
            </span>{' '}
            {t(lang, 'topicsCompleted')} ·{' '}
            <span className="inline-flex items-center gap-1 font-mono tabular-nums">
              <Flame className="w-3.5 h-3.5 text-amber-500" />
              {profile.streakCount} {t(lang, 'streak')}
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
          <span className="font-medium text-indigo-600 dark:text-indigo-400">
            {lang === 'hi' ? 'अध्ययन' : 'Study'}
          </span>
          <span aria-hidden="true">·</span>
          <span className="font-medium text-emerald-600 dark:text-emerald-400">
            {lang === 'hi' ? 'रिवीजन' : 'Revision'}
          </span>
          <span aria-hidden="true">·</span>
          <span className="font-medium text-amber-600 dark:text-amber-400">
            {lang === 'hi' ? 'साप्ताहिक मॉक' : 'Weekly Mock'}
          </span>
          <span aria-hidden="true">·</span>
          <span className="font-medium text-rose-600 dark:text-rose-400">
            {lang === 'hi' ? 'परीक्षा दिवस' : 'Exam Day'}
          </span>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* All Days Grid */}
        <section className="lg:col-span-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5">
          <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 gap-2.5">
            {calendar.map((day) => {
              const dt = parseDateKey(day.date);
              const isSelected = focusedDay?.date === day.date;
              const allDone = day.topics.length > 0 && day.completedCount === day.topics.length;

              let borderColor = 'border-slate-200 dark:border-slate-800';
              let typeTextColor = 'text-slate-500 dark:text-slate-400';

              if (day.type === 'exam') {
                borderColor = 'border-rose-300 dark:border-rose-800 bg-rose-50/60 dark:bg-rose-950/30';
                typeTextColor = 'text-rose-600 dark:text-rose-400';
              } else if (day.type === 'revision') {
                borderColor =
                  'border-emerald-200 dark:border-emerald-900 bg-emerald-50/50 dark:bg-emerald-950/25';
                typeTextColor = 'text-emerald-700 dark:text-emerald-400';
              } else if (day.type === 'mock') {
                borderColor =
                  'border-amber-200 dark:border-amber-900 bg-amber-50/50 dark:bg-amber-950/25';
                typeTextColor = 'text-amber-700 dark:text-amber-400';
              } else if (day.type === 'off') {
                borderColor = 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/70 opacity-75';
              }

              return (
                <button
                  key={day.date}
                  type="button"
                  onClick={() => setFocusedDate(day.date)}
                  className={`min-h-[82px] p-3 rounded-xl border text-left flex flex-col justify-between transition-colors ${borderColor} ${
                    isSelected
                      ? 'ring-2 ring-indigo-600 dark:ring-indigo-400 border-indigo-500'
                      : 'hover:border-indigo-400'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1 w-full">
                    <span className="text-xs font-mono font-bold tabular-nums text-slate-900 dark:text-white">
                      {dt.getDate()}{' '}
                      <span className="font-sans font-normal text-slate-500 dark:text-slate-400">
                        {dt.toLocaleDateString(lang === 'hi' ? 'hi-IN' : 'en-IN', {
                          month: 'short',
                        })}
                      </span>
                    </span>
                    {allDone && (
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    )}
                  </div>

                  <div className="space-y-0.5">
                    <p className={`text-[11px] font-semibold ${typeTextColor}`}>
                      {day.isToday
                        ? lang === 'hi'
                          ? 'आज'
                          : 'Today'
                        : DAY_NAMES[lang][day.dayOfWeek]}{' '}
                      · {dayTypeLabel(day.type)}
                    </p>
                    <p className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      {day.topics.length > 0
                        ? `${day.completedCount}/${day.topics.length} · ${(
                            day.totalMinutes / 60
                          ).toFixed(1)}h`
                        : '—'}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Right Panel: Selected Day Inspector + Unit Progress + Weak Topics */}
        <aside className="lg:col-span-4 space-y-5">
          {focusedDay && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3.5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-xs font-medium text-indigo-600 dark:text-indigo-400">
                    {dayTypeLabel(focusedDay.type)}
                  </p>
                  <h3 className="text-base font-bold font-display text-slate-900 dark:text-white mt-0.5">
                    {formatReadableDate(focusedDay.date, lang)}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => onJumpToDate(focusedDay.date)}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline whitespace-nowrap"
                >
                  <span>{lang === 'hi' ? 'खोलें' : 'Open Day'}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>

              {focusedDay.topics.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                  {focusedDay.type === 'revision'
                    ? lang === 'hi'
                      ? 'अंतिम रिवीजन और मॉक टेस्ट के लिए सुरक्षित दिन।'
                      : 'Reserved for full syllabus revision and timed UGC NET mock tests.'
                    : focusedDay.type === 'off'
                    ? t(lang, 'offDayLabel')
                    : t(lang, 'noTopicsToday')}
                </p>
              ) : (
                <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                  {focusedDay.topics.map((tp) => (
                    <li key={tp.id} className="py-2.5 first:pt-0 last:pb-0">
                      <p
                        className={`text-sm font-medium ${
                          tp.completed
                            ? 'line-through text-slate-400 dark:text-slate-500'
                            : 'text-slate-800 dark:text-slate-200'
                        }`}
                      >
                        {tp.title}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums mt-0.5">
                        {tp.paper} · {tp.estimatedMinutes} {t(lang, 'mins')}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {/* Unit Completion Breakdown */}
          {unitProgress.length > 0 && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3">
              <div className="flex items-center gap-2">
                <CalendarIcon className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                <h3 className="text-sm font-semibold font-display text-slate-900 dark:text-white">
                  {lang === 'hi' ? 'यूनिट-वार प्रगति' : 'Unit-Wise Progress'}
                </h3>
              </div>
              <div className="space-y-3">
                {unitProgress.map((u) => {
                  const uPct = Math.round((u.done / u.total) * 100);
                  return (
                    <div key={u.label} className="space-y-1">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="text-slate-700 dark:text-slate-300 truncate">
                          {u.label}
                        </span>
                        <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400 shrink-0">
                          {u.done}/{u.total}
                        </span>
                      </div>
                      <div className="h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-indigo-600 dark:bg-indigo-500 rounded-full transition-all"
                          style={{ width: `${uPct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Weak Topics List */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Flag className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                <h3 className="text-sm font-semibold font-display text-slate-900 dark:text-white">
                  {t(lang, 'weakTopics')}
                </h3>
              </div>
              <span className="text-xs font-mono tabular-nums text-amber-600 dark:text-amber-400 font-semibold">
                {weakTopics.length}
              </span>
            </div>

            {weakTopics.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {lang === 'hi'
                  ? 'अभी कोई कमजोर विषय चिह्नित नहीं है।'
                  : 'No weak topics flagged yet. Mark any topic as "Needs Revision" to track it here.'}
              </p>
            ) : (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {weakTopics.map((tp) => (
                  <li key={tp.id} className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-800 dark:text-slate-200 truncate">
                        {tp.title}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                        {tp.unit}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => onAskTutor(tp)}
                        className="text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline"
                      >
                        {lang === 'hi' ? 'पूछें' : 'Revise'}
                      </button>
                      <button
                        type="button"
                        onClick={() => onToggleRevision(tp)}
                        className="text-xs text-slate-400 hover:text-emerald-600"
                      >
                        {lang === 'hi' ? 'हटाएं' : 'Clear'}
                      </button>
                    </div>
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
