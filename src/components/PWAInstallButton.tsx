import React, { useState } from 'react';
import { Check, Copy, Download, Share, Smartphone, X } from 'lucide-react';
import type { Language } from '../types';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  lang: Language;
  variant?: 'header' | 'card';
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  lang,
  variant = 'header',
}) => {
  const { isInstallable, isInstalled, isIOS, isAndroid, isInIframe, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);
  const [copied, setCopied] = useState(false);

  // Automatically suppress when already running as an installed standalone app
  if (isInstalled) {
    return null;
  }

  const handleAction = async () => {
    if (isInstallable) {
      await install();
      return;
    }
    setShowGuide(true);
  };

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.origin);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      // Fallback ignored if clipboard permission is blocked
    }
  };

  const triggerButton =
    variant === 'card' ? (
      <div className="rounded-xl border border-indigo-200 dark:border-indigo-900/60 bg-indigo-50/70 dark:bg-indigo-950/30 p-3.5 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0">
            <Smartphone className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-bold text-slate-900 dark:text-white">
              {lang === 'hi' ? 'फ़ोन पर ऐप इंस्टॉल करें' : 'Install App on Your Phone'}
            </p>
            <p className="text-[11px] text-slate-600 dark:text-slate-300">
              {lang === 'hi'
                ? 'होम स्क्रीन आइकन, फुल-स्क्रीन और ऑफ़लाइन प्लान एक्सेस पाएं।'
                : 'Add to your home screen for full-screen study and offline access.'}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={handleAction}
          className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700 transition-colors whitespace-nowrap shrink-0"
        >
          <Download className="w-3.5 h-3.5" />
          <span>{lang === 'hi' ? 'इंस्टॉल' : 'Install'}</span>
        </button>
      </div>
    ) : (
      <button
        type="button"
        onClick={handleAction}
        className="min-h-[40px] inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700 transition-colors whitespace-nowrap shrink-0"
        title={lang === 'hi' ? 'फ़ोन पर इंस्टॉल करें' : 'Install App on Phone'}
      >
        <Download className="w-3.5 h-3.5" />
        <span className="hidden sm:inline">
          {lang === 'hi' ? 'ऐप इंस्टॉल करें' : 'Install App'}
        </span>
        <span className="sm:hidden">{lang === 'hi' ? 'इंस्टॉल' : 'Install'}</span>
      </button>
    );

  return (
    <>
      {triggerButton}

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/55 backdrop-blur-xs p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label={lang === 'hi' ? 'फ़ोन पर ऐप इंस्टॉल करें' : 'Install App on Phone'}
        >
          <div className="w-full sm:max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-t-3xl sm:rounded-2xl shadow-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <img
                  src="/pwa-192x192.png"
                  alt="UGC NET Smart Study Planner"
                  className="w-9 h-9 rounded-xl shadow-xs"
                />
                <div>
                  <h3 className="text-base font-bold font-display text-slate-900 dark:text-white">
                    {lang === 'hi' ? 'फ़ोन पर इंस्टॉल करें' : 'Install on Your Phone'}
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    UGC NET Smart Study Planner
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                aria-label="Close"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-sm">
              {isInIframe && (
                <div className="rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 p-3 text-xs text-amber-800 dark:text-amber-300">
                  {lang === 'hi'
                    ? 'आप प्रीव्यू विंडो में हैं। इंस्टॉल करने के लिए नीचे दिया लिंक कॉपी करें और अपने फ़ोन के Chrome (Android) या Safari (iPhone) में सीधे खोलें।'
                    : 'You are viewing inside a preview frame. Open the app URL directly in your phone browser (Chrome on Android or Safari on iPhone) to install it on your home screen.'}
                </div>
              )}

              {/* Android Instructions */}
              <div
                className={`rounded-xl border p-3.5 space-y-1.5 ${
                  isAndroid
                    ? 'border-indigo-300 dark:border-indigo-700 bg-indigo-50/50 dark:bg-indigo-950/25'
                    : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/50'
                }`}
              >
                <p className="text-xs font-bold text-slate-900 dark:text-white">
                  {lang === 'hi' ? 'Android फ़ोन (Google Chrome)' : 'Android Phone (Google Chrome)'}
                </p>
                <ol className="text-xs text-slate-600 dark:text-slate-300 space-y-1 list-decimal list-inside">
                  <li>
                    {lang === 'hi'
                      ? 'ऐप का लिंक अपने फ़ोन में Chrome ब्राउज़र में खोलें।'
                      : 'Open this app link directly in Chrome on your Android phone.'}
                  </li>
                  <li>
                    {lang === 'hi'
                      ? 'ऊपर दाईं ओर मेन्यू (⋮) या इंस्टॉल बटन पर टैप करें।'
                      : 'Tap the Install App button or the top-right menu (⋮).'}
                  </li>
                  <li>
                    {lang === 'hi'
                      ? '"Install app" या "Add to Home screen" चुनें।'
                      : 'Tap "Install app" (or "Add to Home screen") and confirm.'}
                  </li>
                </ol>
              </div>

              {/* iOS Instructions */}
              <div
                className={`rounded-xl border p-3.5 space-y-1.5 ${
                  isIOS
                    ? 'border-indigo-300 dark:border-indigo-700 bg-indigo-50/50 dark:bg-indigo-950/25'
                    : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/50'
                }`}
              >
                <p className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <Share className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                  <span>{lang === 'hi' ? 'iPhone / iPad (Safari)' : 'iPhone / iPad (Safari)'}</span>
                </p>
                <ol className="text-xs text-slate-600 dark:text-slate-300 space-y-1 list-decimal list-inside">
                  <li>
                    {lang === 'hi'
                      ? 'ऐप का लिंक Safari ब्राउज़र में खोलें।'
                      : 'Open this app link in Safari on your iPhone or iPad.'}
                  </li>
                  <li>
                    {lang === 'hi'
                      ? 'नीचे Safari टूलबार में Share आइकन पर टैप करें।'
                      : 'Tap the Share button in the Safari toolbar.'}
                  </li>
                  <li>
                    {lang === 'hi'
                      ? 'नीचे स्क्रॉल करें और "Add to Home Screen" पर टैप करें।'
                      : 'Scroll down and tap "Add to Home Screen", then tap Add.'}
                  </li>
                </ol>
              </div>

              {/* Copy App Link + Close */}
              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={handleCopyLink}
                  className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700 transition-colors"
                >
                  {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                  <span>
                    {copied
                      ? lang === 'hi'
                        ? 'लिंक कॉपी हो गया!'
                        : 'App Link Copied!'
                      : lang === 'hi'
                        ? 'फ़ोन के लिए लिंक कॉपी करें'
                        : 'Copy Link for Phone'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowGuide(false)}
                  className="min-h-[44px] px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                >
                  {lang === 'hi' ? 'बंद करें' : 'Close'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
