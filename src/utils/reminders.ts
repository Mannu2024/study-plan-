import type { Language, StudyProfile, SyllabusTopic } from '../types';
import { getTodayDateKey } from './scheduler';

export function parseHHMMToMinutes(hhmm: string, fallbackMinutes: number): number {
  if (!/^\d{2}:\d{2}$/.test(hhmm)) return fallbackMinutes;
  const [h, m] = hhmm.split(':').map(Number);
  if (!Number.isFinite(h) || !Number.isFinite(m) || h < 0 || h > 23 || m < 0 || m > 59) {
    return fallbackMinutes;
  }
  return h * 60 + m;
}

export function formatMinutesTo12Hour(totalMinutes: number): string {
  const normalized = ((totalMinutes % 1440) + 1440) % 1440;
  const h24 = Math.floor(normalized / 60);
  const m = normalized % 60;
  const period = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${period}`;
}

export function formatIntervalLabel(intervalMinutes: number, lang: Language): string {
  if (intervalMinutes <= 0) {
    return lang === 'hi' ? 'दिन में 1 बार' : 'Once daily';
  }
  if (intervalMinutes < 60) {
    return lang === 'hi' ? `हर ${intervalMinutes} मिनट` : `Every ${intervalMinutes} min`;
  }
  const hrs = intervalMinutes / 60;
  if (Number.isInteger(hrs)) {
    return lang === 'hi'
      ? `हर ${hrs} घंटे`
      : hrs === 1
        ? 'Every 1 hour'
        : `Every ${hrs} hours`;
  }
  const wholeHrs = Math.floor(intervalMinutes / 60);
  const remMin = intervalMinutes % 60;
  return lang === 'hi'
    ? `हर ${wholeHrs} घं ${remMin} मि`
    : `Every ${wholeHrs}h ${remMin}m`;
}

/**
 * Computes the active reminder slot index for `now` within the user's customized
 * [reminderTime, reminderEndTime] window and interval (in minutes).
 * Returns null if outside the active window or before the first slot of the day.
 */
export function getCurrentReminderSlot(
  startHHMM: string,
  endHHMM: string,
  intervalMinutes: number,
  now: Date = new Date()
): { slotKey: string; slotMinute: number } | null {
  const startMin = parseHHMMToMinutes(startHHMM, 8 * 60);
  const endMinRaw = parseHHMMToMinutes(endHHMM, 22 * 60);
  const endMin = Math.max(startMin, endMinRaw);
  const nowMin = now.getHours() * 60 + now.getMinutes();

  if (nowMin < startMin || nowMin > endMin) {
    return null;
  }

  // Once-daily mode
  if (!intervalMinutes || intervalMinutes <= 0) {
    return { slotKey: `daily_${startMin}`, slotMinute: startMin };
  }

  const safeInterval = Math.min(720, Math.max(15, Math.round(intervalMinutes)));
  const slotIndex = Math.floor((nowMin - startMin) / safeInterval);
  const slotMinute = startMin + slotIndex * safeInterval;
  return {
    slotKey: `slot_${safeInterval}_${slotIndex}`,
    slotMinute,
  };
}

/**
 * Computes a human-readable string describing the next scheduled reminder time.
 */
export function getNextReminderLabel(
  startHHMM: string,
  endHHMM: string,
  intervalMinutes: number,
  lang: Language,
  now: Date = new Date()
): string {
  const startMin = parseHHMMToMinutes(startHHMM, 8 * 60);
  const endMinRaw = parseHHMMToMinutes(endHHMM, 22 * 60);
  const endMin = Math.max(startMin, endMinRaw);
  const nowMin = now.getHours() * 60 + now.getMinutes();

  if (!intervalMinutes || intervalMinutes <= 0) {
    const label = formatMinutesTo12Hour(startMin);
    if (nowMin < startMin) {
      return lang === 'hi' ? `आज ${label}` : `Today at ${label}`;
    }
    return lang === 'hi' ? `कल ${label}` : `Tomorrow at ${label}`;
  }

  const safeInterval = Math.min(720, Math.max(15, Math.round(intervalMinutes)));
  if (nowMin < startMin) {
    const label = formatMinutesTo12Hour(startMin);
    return lang === 'hi' ? `आज ${label}` : `Today at ${label}`;
  }

  const nextSlotIndex = Math.floor((nowMin - startMin) / safeInterval) + 1;
  const nextMinute = startMin + nextSlotIndex * safeInterval;
  if (nextMinute <= endMin) {
    const label = formatMinutesTo12Hour(nextMinute);
    return lang === 'hi' ? `आज ${label}` : `Today at ${label}`;
  }

  const tomorrowLabel = formatMinutesTo12Hour(startMin);
  return lang === 'hi' ? `कल ${tomorrowLabel}` : `Tomorrow at ${tomorrowLabel}`;
}

export function buildTodayReminderPayload(
  profile: StudyProfile,
  topics: SyllabusTopic[],
  isTest = false
): { title: string; body: string; pendingCount: number; pendingMinutes: number } {
  const todayKey = getTodayDateKey();
  const pendingToday = topics
    .filter((tp) => tp.scheduledDate === todayKey && !tp.completed)
    .sort((a, b) => a.orderIndex - b.orderIndex);
  const pendingCount = pendingToday.length;
  const pendingMinutes = pendingToday.reduce((sum, tp) => sum + (tp.estimatedMinutes || 0), 0);
  const nextTopic = pendingToday[0];

  if (profile.language === 'hi') {
    const title = isTest
      ? 'टेस्ट स्टडी रिमाइंडर · UGC NET'
      : 'UGC NET स्टडी रिमाइंडर';
    if (pendingCount > 0) {
      const nextText = nextTopic ? ` अगला विषय: "${nextTopic.title}"।` : '';
      return {
        title,
        body: `आज के ${pendingCount} कार्य बाकी हैं (${pendingMinutes} मि)।${nextText}`,
        pendingCount,
        pendingMinutes,
      };
    }
    return {
      title,
      body: isTest
        ? 'बहुत बढ़िया! आज के सभी कार्य पूरे हैं। अब रिविज़न या डेली MCQ अभ्यास करें।'
        : 'आज का सिलेबस पूरा है! अपनी स्ट्रीक बनाए रखें।',
      pendingCount: 0,
      pendingMinutes: 0,
    };
  }

  const title = isTest
    ? 'Test Study Reminder · UGC NET'
    : 'UGC NET Study Reminder';
  if (pendingCount > 0) {
    const nextText = nextTopic ? ` Next up: "${nextTopic.title}".` : '';
    return {
      title,
      body: `${pendingCount} task${pendingCount > 1 ? 's' : ''} left for today (${pendingMinutes} min).${nextText}`,
      pendingCount,
      pendingMinutes,
    };
  }
  return {
    title,
    body: isTest
      ? "Notifications are working! Today's tasks are all done—great time for a quick MCQ quiz."
      : "Today's study plan is complete! Keep your streak going.",
    pendingCount: 0,
    pendingMinutes: 0,
  };
}

/**
 * Plays a gentle, non-intrusive two-tone study chime using Web Audio API.
 */
export function playReminderChime(): void {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const playTone = (freq: number, startOffset: number, duration: number) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + startOffset);
      gain.gain.setValueAtTime(0.0001, now + startOffset);
      gain.gain.exponentialRampToValueAtTime(0.08, now + startOffset + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + startOffset + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + startOffset);
      osc.stop(now + startOffset + duration + 0.02);
    };

    playTone(587.33, 0, 0.22); // D5
    playTone(880, 0.14, 0.32); // A5
    window.setTimeout(() => {
      ctx.close().catch(() => {});
    }, 800);
  } catch {
    // Ignore autoplay / audio context restrictions
  }
}

/**
 * Sends a native OS / PWA notification via the active Service Worker when available
 * (required for Android Chrome PWAs), falling back cleanly to window.Notification.
 */
export async function deliverBrowserNotification(
  title: string,
  body: string,
  tag = 'ugcnet-study-reminder'
): Promise<boolean> {
  if (typeof window === 'undefined' || !('Notification' in window)) return false;
  if (Notification.permission !== 'granted') return false;

  const options: NotificationOptions = {
    body,
    icon: '/pwa-192x192.png',
    badge: '/pwa-192x192.png',
    tag,
  };

  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg && typeof reg.showNotification === 'function') {
        await reg.showNotification(title, options);
        return true;
      }
    }
  } catch {
    // Fallback to Notification constructor below
  }

  try {
    new Notification(title, options);
    return true;
  } catch {
    return false;
  }
}
