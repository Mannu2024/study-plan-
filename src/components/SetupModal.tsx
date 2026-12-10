import React, { useState } from 'react';
import { X, Bell, Moon, Sun, Globe, Loader2, LogOut, Clock, Send } from 'lucide-react';
import type { Language, StudyProfile, ThemeMode } from '../types';
import { DAY_NAMES, t } from '../utils/i18n';
import { addDays, computeAutoRevisionDays, getDaysRemaining, getTodayDateKey } from '../utils/scheduler';
import {
  formatIntervalLabel,
  formatMinutesTo12Hour,
  getNextReminderLabel,
  parseHHMMToMinutes,
} from '../utils/reminders';
import { PWAInstallButton } from './PWAInstallButton';

interface SetupModalProps {
  profile: StudyProfile;
  onClose: () => void;
  onSaveSetup: (updates: {
    examName: string;
    examDate: string;
    dailyHours: number;
    offDays: number[];
    revisionDays: number;
    examPatternSummary: string;
  }) => Promise<void>;
  onUpdatePrefs: (updates: {
    language?: Language;
    theme?: ThemeMode;
    reminderEnabled?: boolean;
    reminderTime?: string;
    reminderEndTime?: string;
    reminderIntervalMinutes?: number;
  }) => Promise<void>;
  onTestReminder?: () => Promise<void>;
  userEmail?: string;
  onSignOut?: () => void;
}

export const SetupModal: React.FC<SetupModalProps> = ({
  profile,
  onClose,
  onSaveSetup,
  onUpdatePrefs,
  onTestReminder,
  userEmail,
  onSignOut,
}) => {
  const lang: Language = profile.language;
  const todayKey = getTodayDateKey();

  const [examName, setExamName] = useState(profile.examName);
  const [examDate, setExamDate] = useState(profile.examDate);
  const [daysLeftInput, setDaysLeftInput] = useState(
    String(Math.max(1, getDaysRemaining(profile.examDate, todayKey)))
  );
  const [dailyHours, setDailyHours] = useState(profile.dailyHours);
  const [offDays, setOffDays] = useState<number[]>(profile.offDays || []);
  const [revisionDays, setRevisionDays] = useState(profile.revisionDays);
  const [examPatternSummary, setExamPatternSummary] = useState(profile.examPatternSummary);
  const [reminderEnabled, setReminderEnabled] = useState(profile.reminderEnabled);
  const [reminderTime, setReminderTime] = useState(profile.reminderTime || '08:00');
  const [reminderEndTime, setReminderEndTime] = useState(profile.reminderEndTime || '22:00');
  const [reminderIntervalMinutes, setReminderIntervalMinutes] = useState(
    typeof profile.reminderIntervalMinutes === 'number' ? profile.reminderIntervalMinutes : 60
  );
  const [saving, setSaving] = useState(false);
  const [testingNotif, setTestingNotif] = useState(false);
  const [notifHint, setNotifHint] = useState('');

  const handleExamDateChange = (newDate: string) => {
    setExamDate(newDate);
    if (/^\d{4}-\d{2}-\d{2}$/.test(newDate)) {
      const rem = Math.max(1, getDaysRemaining(newDate, todayKey));
      setDaysLeftInput(String(rem));
      setRevisionDays(computeAutoRevisionDays(rem));
    }
  };

  const handleDaysLeftChange = (raw: string) => {
    setDaysLeftInput(raw);
    const num = Number(raw);
    if (Number.isFinite(num) && num >= 1 && num <= 180) {
      const targetDate = addDays(todayKey, Math.round(num));
      setExamDate(targetDate);
      setRevisionDays(computeAutoRevisionDays(Math.round(num)));
    }
  };

  const toggleOffDay = (dow: number) => {
    setOffDays((prev) => {
      if (prev.includes(dow)) return prev.filter((d) => d !== dow);
      if (prev.length >= 5) return prev; // Keep at least 2 study days per week
      return [...prev, dow].sort((a, b) => a - b);
    });
  };

  const handleToggleReminder = async () => {
    const next = !reminderEnabled;
    setNotifHint('');
    if (next && typeof window !== 'undefined' && 'Notification' in window) {
      if (Notification.permission === 'default') {
        const perm = await Notification.requestPermission();
        if (perm !== 'granted') {
          setNotifHint(
            lang === 'hi'
              ? 'ब्राउज़र नोटिफिकेशन अनुमति अस्वीकृत है; ऐप के भीतर रिमाइंडर बैनर और आवाज़ फिर भी काम करेंगे।'
              : 'Browser notification permission was blocked; in-app reminder banners and chime alerts will still work.'
          );
        }
      } else if (Notification.permission === 'denied') {
        setNotifHint(
          lang === 'hi'
            ? 'आपके ब्राउज़र सेटिंग में नोटिफिकेशन ब्लॉक हैं। साइट सेटिंग से उन्हें Allow करें (इन-ऐप रिमाइंडर अभी भी सक्रिय रहेंगे)।'
            : 'Notifications are blocked in your browser site settings. Allow them for phone/OS alerts (in-app reminders will still appear).'
        );
      }
    }
    setReminderEnabled(next);
    await onUpdatePrefs({
      reminderEnabled: next,
      reminderTime,
      reminderEndTime,
      reminderIntervalMinutes,
    });
  };

  const handleTestNotification = async () => {
    if (!onTestReminder) return;
    setTestingNotif(true);
    setNotifHint('');
    try {
      if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'default') {
        await Notification.requestPermission();
      }
      await onTestReminder();
      if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission !== 'granted') {
        setNotifHint(
          lang === 'hi'
            ? 'इन-ऐप टेस्ट अलर्ट दिखाया गया (OS नोटिफिकेशन के लिए ब्राउज़र में Notifications Allow करें)।'
            : 'In-app test alert triggered. Allow browser Notifications to also receive OS lock-screen alerts.'
        );
      }
    } finally {
      setTestingNotif(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSaveSetup({
        examName: examName.trim() || 'UGC NET Paper 1 + Paper 2',
        examDate,
        dailyHours,
        offDays,
        revisionDays,
        examPatternSummary: examPatternSummary.trim(),
      });
      await onUpdatePrefs({
        reminderEnabled,
        reminderTime,
        reminderEndTime,
        reminderIntervalMinutes,
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/55 backdrop-blur-xs p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full sm:max-w-xl max-h-[92vh] overflow-y-auto bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-t-3xl sm:rounded-2xl shadow-xl">
        <div className="sticky top-0 z-10 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-4">
          <h2 className="text-lg font-bold font-display text-slate-900 dark:text-white">
            {t(lang, 'settingsTitle')}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label={t(lang, 'close')}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSave} className="p-5 space-y-5">
          {/* Active Signed-In Account Summary */}
          {userEmail && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 px-3.5 py-2.5 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                  {profile.displayName}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  {userEmail}
                </p>
              </div>
              {onSignOut && (
                <button
                  type="button"
                  onClick={onSignOut}
                  className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-600 dark:text-slate-300 hover:text-rose-600 dark:hover:text-rose-400 transition-colors whitespace-nowrap shrink-0"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>{t(lang, 'signOut')}</span>
                </button>
              )}
            </div>
          )}

          {/* Install App on Phone (auto-hides when already installed) */}
          <PWAInstallButton lang={lang} variant="card" />

          {/* Quick Preferences Row: Language & Dark Mode */}
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => onUpdatePrefs({ language: lang === 'en' ? 'hi' : 'en' })}
              className="min-h-[44px] flex items-center justify-center gap-2 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <Globe className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              <span>{lang === 'en' ? 'हिंदी में बदलें (Hindi)' : 'Switch to English'}</span>
            </button>

            <button
              type="button"
              onClick={() =>
                onUpdatePrefs({ theme: profile.theme === 'dark' ? 'light' : 'dark' })
              }
              className="min-h-[44px] flex items-center justify-center gap-2 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              {profile.theme === 'dark' ? (
                <Sun className="w-4 h-4 text-amber-500" />
              ) : (
                <Moon className="w-4 h-4 text-indigo-600" />
              )}
              <span>
                {profile.theme === 'dark' ? t(lang, 'lightMode') : t(lang, 'darkMode')}
              </span>
            </button>
          </div>

          {/* Exam Title */}
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
              {lang === 'hi' ? 'परीक्षा व विषय का नाम' : 'Exam & Subject Name'}
            </label>
            <input
              type="text"
              value={examName}
              onChange={(e) => setExamName(e.target.value)}
              maxLength={150}
              className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          {/* Exam Date OR Days Remaining */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                {t(lang, 'examDateLabel')}
              </label>
              <input
                type="date"
                min={todayKey}
                value={examDate}
                onChange={(e) => handleExamDateChange(e.target.value)}
                required
                className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 text-sm font-mono tabular-nums text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                {t(lang, 'orDaysLeft')}
              </label>
              <div className="flex items-center gap-1.5">
                <input
                  type="number"
                  min={1}
                  max={180}
                  value={daysLeftInput}
                  onChange={(e) => handleDaysLeftChange(e.target.value)}
                  className="w-20 min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-sm font-mono tabular-nums text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
                {[20, 30, 40, 50].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => handleDaysLeftChange(String(preset))}
                    className={`min-h-[44px] flex-1 rounded-xl text-xs font-mono font-semibold border transition-colors ${
                      Number(daysLeftInput) === preset
                        ? 'bg-indigo-600 border-indigo-600 text-white'
                        : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    {preset}d
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Daily Study Hours & Reserved Revision Days */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                  {t(lang, 'dailyHoursLabel')}
                </label>
                <span className="text-sm font-bold font-mono tabular-nums text-indigo-600 dark:text-indigo-400">
                  {dailyHours} {t(lang, 'hrs')}
                </span>
              </div>
              <input
                type="range"
                min={1}
                max={12}
                step={0.5}
                value={dailyHours}
                onChange={(e) => setDailyHours(Number(e.target.value))}
                className="w-full accent-indigo-600"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                  {t(lang, 'revisionDaysLabel')}
                </label>
                <span className="text-sm font-bold font-mono tabular-nums text-indigo-600 dark:text-indigo-400">
                  {revisionDays}d
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={10}
                step={1}
                value={revisionDays}
                onChange={(e) => setRevisionDays(Number(e.target.value))}
                className="w-full accent-indigo-600"
              />
            </div>
          </div>

          {/* Weekly Off Days */}
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-2">
              {t(lang, 'offDaysLabel')}
            </label>
            <div className="grid grid-cols-7 gap-1.5">
              {DAY_NAMES[lang].map((dayName, idx) => {
                const isOff = offDays.includes(idx);
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => toggleOffDay(idx)}
                    className={`min-h-[44px] rounded-xl text-xs font-semibold border transition-colors ${
                      isOff
                        ? 'bg-slate-900 dark:bg-slate-100 border-slate-900 dark:border-slate-100 text-white dark:text-slate-900'
                        : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    {dayName}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Exam Pattern Summary */}
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
              {t(lang, 'examPatternLabel')}
            </label>
            <p className="text-xs text-slate-400 dark:text-slate-500 mb-1.5">
              {t(lang, 'examPatternHint')}
            </p>
            <textarea
              value={examPatternSummary}
              onChange={(e) => setExamPatternSummary(e.target.value)}
              rows={3}
              maxLength={3900}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          {/* Hourly & Customizable Study Reminder Notifications */}
          <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3.5">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Bell className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                <div>
                  <span className="block text-xs font-bold text-slate-800 dark:text-slate-100">
                    {lang === 'hi'
                      ? 'अध्ययन रिमाइंडर और कस्टम समय'
                      : 'Study Reminders & Custom Timing'}
                  </span>
                  <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                    {lang === 'hi'
                      ? 'आज के बाकी कार्यों के लिए हर घंटे या अपने समय अनुसार अलर्ट पाएं'
                      : "Reminds you to finish today's pending work at your chosen interval"}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={handleToggleReminder}
                className={`min-h-[38px] px-3.5 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  reminderEnabled
                    ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                {reminderEnabled ? t(lang, 'reminderActive') : t(lang, 'enableReminder')}
              </button>
            </div>

            {/* Repeat Frequency Presets + Custom Minutes */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 p-3.5 space-y-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-2">
                  {lang === 'hi' ? 'रिमाइंडर अंतराल (कितनी देर में याद दिलाएं)' : 'Remind Me Frequency'}
                </label>
                <div className="grid grid-cols-5 gap-1.5">
                  {[
                    { mins: 30, en: '30m', hi: '30मि' },
                    { mins: 60, en: '1 hr', hi: '1 घं' },
                    { mins: 120, en: '2 hr', hi: '2 घं' },
                    { mins: 180, en: '3 hr', hi: '3 घं' },
                    { mins: 0, en: '1x/day', hi: '1x/दिन' },
                  ].map((opt) => {
                    const active = reminderIntervalMinutes === opt.mins;
                    return (
                      <button
                        key={opt.mins}
                        type="button"
                        onClick={() => setReminderIntervalMinutes(opt.mins)}
                        className={`min-h-[38px] rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap ${
                          active
                            ? 'bg-indigo-600 border-indigo-600 text-white'
                            : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                      >
                        {lang === 'hi' ? opt.hi : opt.en}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Custom Interval + Start/End Active Study Hours */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    {lang === 'hi' ? 'शुरू समय (Start)' : 'Start Time'}
                  </label>
                  <input
                    type="time"
                    value={reminderTime}
                    onChange={(e) => setReminderTime(e.target.value)}
                    className="w-full min-h-[40px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-xs font-mono tabular-nums text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    {lang === 'hi' ? 'अंतिम समय (End)' : 'End Time'}
                  </label>
                  <input
                    type="time"
                    value={reminderEndTime}
                    onChange={(e) => setReminderEndTime(e.target.value)}
                    disabled={reminderIntervalMinutes === 0}
                    className="w-full min-h-[40px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-xs font-mono tabular-nums text-slate-900 dark:text-slate-100 disabled:opacity-45 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    {lang === 'hi' ? 'कस्टम मिनट' : 'Custom (min)'}
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={360}
                    step={5}
                    value={reminderIntervalMinutes}
                    onChange={(e) => {
                      const v = Math.min(360, Math.max(0, Math.round(Number(e.target.value) || 0)));
                      setReminderIntervalMinutes(v);
                    }}
                    placeholder="60"
                    className="w-full min-h-[40px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-xs font-mono tabular-nums text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              </div>

              {/* Schedule Summary + Test Notification Button */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-2 border-t border-slate-200/80 dark:border-slate-800">
                <div className="flex items-start gap-1.5 text-[11px] text-slate-600 dark:text-slate-300">
                  <Clock className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 shrink-0 mt-0.5" />
                  <span>
                    {formatIntervalLabel(reminderIntervalMinutes, lang)}
                    {reminderIntervalMinutes > 0
                      ? ` · ${formatMinutesTo12Hour(parseHHMMToMinutes(reminderTime, 480))} – ${formatMinutesTo12Hour(parseHHMMToMinutes(reminderEndTime, 1320))}`
                      : ` · ${formatMinutesTo12Hour(parseHHMMToMinutes(reminderTime, 480))}`}
                    {' · '}
                    <strong className="text-slate-800 dark:text-slate-100">
                      {lang === 'hi' ? 'अगला: ' : 'Next: '}
                      {getNextReminderLabel(reminderTime, reminderEndTime, reminderIntervalMinutes, lang)}
                    </strong>
                  </span>
                </div>

                {onTestReminder && (
                  <button
                    type="button"
                    onClick={handleTestNotification}
                    disabled={testingNotif}
                    className="min-h-[34px] inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg border border-indigo-200 dark:border-indigo-800 bg-indigo-50 dark:bg-indigo-950/40 text-[11px] font-semibold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-900/50 transition-colors whitespace-nowrap shrink-0"
                  >
                    {testingNotif ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Send className="w-3.5 h-3.5" />
                    )}
                    <span>{lang === 'hi' ? 'टेस्ट नोटिफिकेशन भेजें' : 'Test Notification'}</span>
                  </button>
                )}
              </div>
            </div>

            {notifHint && <p className="text-xs text-amber-600 dark:text-amber-400">{notifHint}</p>}
          </div>

          {/* Submit & Sign Out */}
          <div className="pt-2 flex flex-col sm:flex-row items-center gap-2.5">
            <button
              type="submit"
              disabled={saving}
              className="w-full sm:flex-1 min-h-[46px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700 disabled:opacity-60 transition-colors"
            >
              {saving && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>{saving ? t(lang, 'saving') : t(lang, 'saveAndRebalance')}</span>
            </button>
            {onSignOut && (
              <button
                type="button"
                onClick={onSignOut}
                className="w-full sm:w-auto min-h-[46px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-rose-600 dark:hover:text-rose-400 transition-colors whitespace-nowrap"
              >
                <LogOut className="w-4 h-4" />
                <span>{t(lang, 'signOut')}</span>
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
};
