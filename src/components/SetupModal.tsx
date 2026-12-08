import React, { useState } from 'react';
import { X, Bell, Moon, Sun, Globe, Loader2, LogOut } from 'lucide-react';
import type { Language, StudyProfile, ThemeMode } from '../types';
import { DAY_NAMES, t } from '../utils/i18n';
import { addDays, computeAutoRevisionDays, getDaysRemaining, getTodayDateKey } from '../utils/scheduler';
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
  }) => Promise<void>;
  userEmail?: string;
  onSignOut?: () => void;
}

export const SetupModal: React.FC<SetupModalProps> = ({
  profile,
  onClose,
  onSaveSetup,
  onUpdatePrefs,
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
  const [saving, setSaving] = useState(false);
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
    if (next && typeof window !== 'undefined' && 'Notification' in window) {
      if (Notification.permission === 'default') {
        const perm = await Notification.requestPermission();
        if (perm !== 'granted') {
          setNotifHint(
            lang === 'hi'
              ? 'ब्राउज़र नोटिफिकेशन अनुमति अस्वीकृत है; ऐप के भीतर रिमाइंडर दिखेगा।'
              : 'Browser notification permission was blocked; an in-app daily reminder banner will still appear.'
          );
        }
      }
    }
    setReminderEnabled(next);
    await onUpdatePrefs({ reminderEnabled: next, reminderTime });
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
      await onUpdatePrefs({ reminderEnabled, reminderTime });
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

          {/* Daily Reminder Notification */}
          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Bell className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                  {t(lang, 'reminders')}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="time"
                  value={reminderTime}
                  onChange={(e) => setReminderTime(e.target.value)}
                  className="min-h-[38px] rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 text-xs font-mono tabular-nums text-slate-900 dark:text-slate-100"
                />
                <button
                  type="button"
                  onClick={handleToggleReminder}
                  className={`min-h-[38px] px-3 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                    reminderEnabled
                      ? 'bg-emerald-600 text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {reminderEnabled ? t(lang, 'reminderActive') : t(lang, 'enableReminder')}
                </button>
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
