import React, { useEffect, useState } from 'react';
import {
  X,
  GraduationCap,
  BookOpen,
  Lightbulb,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Loader2,
  RefreshCw,
  Send,
  Check,
  Flag,
} from 'lucide-react';
import type { Language, SyllabusTopic, TopicLesson } from '../types';
import { t } from '../utils/i18n';

interface TopicLessonModalProps {
  topic: SyllabusTopic;
  lang: Language;
  lesson: TopicLesson | null;
  loading: boolean;
  error: string;
  onClose: () => void;
  onRegenerate: () => Promise<void>;
  onAskDoubt: (question: string) => Promise<string>;
  onToggleComplete: (topic: SyllabusTopic) => void;
  onToggleRevision: (topic: SyllabusTopic) => void;
}

export const TopicLessonModal: React.FC<TopicLessonModalProps> = ({
  topic,
  lang,
  lesson,
  loading,
  error,
  onClose,
  onRegenerate,
  onAskDoubt,
  onToggleComplete,
  onToggleRevision,
}) => {
  const [selectedAnswers, setSelectedAnswers] = useState<Record<number, number>>({});
  const [doubtInput, setDoubtInput] = useState('');
  const [askingDoubt, setAskingDoubt] = useState(false);
  const [doubtHistory, setDoubtHistory] = useState<Array<{ q: string; a: string }>>([]);
  const [doubtError, setDoubtError] = useState('');

  useEffect(() => {
    setSelectedAnswers({});
    setDoubtHistory([]);
    setDoubtInput('');
    setDoubtError('');
  }, [topic.id, lesson?.generatedAt]);

  const handleDoubtSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = doubtInput.trim();
    if (!q || askingDoubt) return;
    setAskingDoubt(true);
    setDoubtError('');
    try {
      const answer = await onAskDoubt(q);
      setDoubtHistory((prev) => [...prev, { q, a: answer }]);
      setDoubtInput('');
    } catch (err: any) {
      setDoubtError(err?.message || 'Could not answer your question right now.');
    } finally {
      setAskingDoubt(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-xs p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={topic.title}
    >
      <div className="w-full sm:max-w-3xl max-h-[94vh] flex flex-col bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-t-3xl sm:rounded-2xl shadow-2xl overflow-hidden">
        {/* Sticky Classroom Header */}
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-start justify-between gap-4 shrink-0">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400">
              <span className="inline-flex items-center gap-1 font-semibold text-indigo-600 dark:text-indigo-400">
                <GraduationCap className="w-3.5 h-3.5" />
                <span>{lang === 'hi' ? 'इंटरैक्टिव पाठ' : 'Guided Lesson'}</span>
              </span>
              <span aria-hidden="true">·</span>
              <span>{topic.paper}</span>
              <span aria-hidden="true">·</span>
              <span className="truncate max-w-[240px]">{topic.unit}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                {t(lang, 'weightage')} {topic.weightage}/10
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                {topic.estimatedMinutes} {t(lang, 'mins')}
              </span>
            </div>
            <h2 className="mt-1 text-lg sm:text-xl font-bold font-display text-slate-900 dark:text-white leading-snug">
              {lesson?.lessonTitle || topic.title}
            </h2>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {lesson && !loading && (
              <button
                type="button"
                onClick={onRegenerate}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                title={lang === 'hi' ? 'पाठ दोबारा बनाएं' : 'Regenerate lesson'}
                aria-label={lang === 'hi' ? 'पाठ दोबारा बनाएं' : 'Regenerate lesson'}
              >
                <RefreshCw className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              aria-label={t(lang, 'close')}
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Scrollable Lesson Body */}
        <div className="flex-1 overflow-y-auto px-5 py-5 space-y-6">
          {loading ? (
            <div className="py-16 flex flex-col items-center justify-center text-center gap-3">
              <Loader2 className="w-8 h-8 animate-spin text-indigo-600 dark:text-indigo-400" />
              <div className="space-y-1 max-w-md">
                <p className="text-sm font-semibold text-slate-900 dark:text-white">
                  {lang === 'hi'
                    ? 'आपकी अपलोड सामग्री से पाठ तैयार किया जा रहा है...'
                    : 'Preparing your step-by-step lesson from your study material...'}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {lang === 'hi'
                    ? 'अवधारणाएं, उदाहरण, याद रखने की ट्रिक्स और त्वरित प्रश्न तैयार हो रहे हैं।'
                    : 'Building clear concept explanations, examples, memory tips, exam traps, and quick check questions.'}
                </p>
              </div>
            </div>
          ) : error ? (
            <div className="rounded-2xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 p-5 space-y-3">
              <p className="text-sm text-rose-700 dark:text-rose-300 leading-relaxed">{error}</p>
              <button
                type="button"
                onClick={onRegenerate}
                className="min-h-[42px] inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>{lang === 'hi' ? 'पुनः प्रयास करें' : 'Try Again'}</span>
              </button>
            </div>
          ) : lesson ? (
            <>
              {/* Source Grounding & Simple Introduction */}
              <div className="rounded-2xl bg-indigo-50/70 dark:bg-indigo-950/35 border border-indigo-200/70 dark:border-indigo-900/60 p-4 sm:p-5 space-y-2.5">
                <div className="flex items-center gap-2 text-xs font-medium text-indigo-700 dark:text-indigo-300">
                  <BookOpen className="w-3.5 h-3.5 shrink-0" />
                  <span>{lesson.sourceGroundedNote}</span>
                </div>
                <p className="text-sm sm:text-[15px] text-slate-800 dark:text-slate-200 leading-relaxed">
                  {lesson.simpleIntroduction}
                </p>
              </div>

              {/* Progressive Step-by-Step Teaching Sections */}
              <div className="space-y-4">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  {lang === 'hi' ? 'चरण-दर-चरण अध्ययन' : 'Step-by-Step Teaching'}
                </h3>

                {lesson.sections.map((sec, idx) => (
                  <article
                    key={idx}
                    className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/50 p-4 sm:p-5 space-y-3"
                  >
                    <div className="flex items-baseline gap-2.5">
                      <span className="text-xs font-mono font-bold text-indigo-600 dark:text-indigo-400 shrink-0">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      <h4 className="text-base font-bold font-display text-slate-900 dark:text-white leading-snug">
                        {sec.heading}
                      </h4>
                    </div>

                    <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-line">
                      {sec.explanation}
                    </p>

                    {sec.example && (
                      <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-3.5">
                        <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400 mb-1">
                          {lang === 'hi' ? 'उदाहरण' : 'Example'}
                        </p>
                        <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                          {sec.example}
                        </p>
                      </div>
                    )}

                    {sec.memoryTip && (
                      <div className="flex items-start gap-2.5 text-xs text-emerald-800 dark:text-emerald-300 bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/70 dark:border-emerald-900/50 rounded-xl px-3.5 py-2.5">
                        <Lightbulb className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                        <p className="leading-relaxed">
                          <span className="font-semibold">
                            {lang === 'hi' ? 'याद रखने की ट्रिक: ' : 'Memory Hook: '}
                          </span>
                          {sec.memoryTip}
                        </p>
                      </div>
                    )}
                  </article>
                ))}
              </div>

              {/* Common UGC NET Exam Traps */}
              {lesson.examTraps.length > 0 && (
                <div className="rounded-2xl border border-amber-200 dark:border-amber-900/70 bg-amber-50/60 dark:bg-amber-950/25 p-4 sm:p-5 space-y-2.5">
                  <div className="flex items-center gap-2 text-amber-800 dark:text-amber-300">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <h3 className="text-sm font-bold font-display">
                      {lang === 'hi' ? 'UGC NET परीक्षा में ध्यान देने योग्य बातें (PYQ Traps)' : 'UGC NET Exam Traps & PYQ Focus'}
                    </h3>
                  </div>
                  <ul className="space-y-1.5 text-sm text-slate-700 dark:text-slate-300 list-disc pl-5">
                    {lesson.examTraps.map((trap, i) => (
                      <li key={i} className="leading-relaxed">
                        {trap}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Interactive Quick Understanding Check */}
              {lesson.quickCheck.length > 0 && (
                <div className="space-y-3">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    {lang === 'hi' ? 'त्वरित समझ जांच (Quick Check)' : 'Quick Understanding Check'}
                  </h3>

                  <div className="space-y-3.5">
                    {lesson.quickCheck.map((q, qIdx) => {
                      const picked = selectedAnswers[qIdx];
                      const answered = typeof picked === 'number';
                      const isCorrect = answered && picked === q.correctIndex;

                      return (
                        <div
                          key={qIdx}
                          className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3"
                        >
                          <p className="text-sm font-semibold text-slate-900 dark:text-white leading-relaxed">
                            <span className="font-mono text-indigo-600 dark:text-indigo-400 mr-1.5">
                              Q{qIdx + 1}.
                            </span>
                            {q.question}
                          </p>
                          <div className="grid grid-cols-1 gap-2">
                            {q.options.map((opt, optIdx) => {
                              let style =
                                'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-indigo-400';
                              if (answered) {
                                if (optIdx === q.correctIndex) {
                                  style =
                                    'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-200 font-medium';
                                } else if (optIdx === picked) {
                                  style =
                                    'border-rose-500 bg-rose-50 dark:bg-rose-950/40 text-rose-900 dark:text-rose-200';
                                } else {
                                  style =
                                    'border-slate-200 dark:border-slate-800 text-slate-400 dark:text-slate-500';
                                }
                              }
                              return (
                                <button
                                  key={optIdx}
                                  type="button"
                                  onClick={() =>
                                    setSelectedAnswers((prev) => ({ ...prev, [qIdx]: optIdx }))
                                  }
                                  className={`min-h-[42px] w-full text-left px-3.5 py-2.5 rounded-xl border text-xs sm:text-sm transition-colors flex items-center justify-between gap-2 ${style}`}
                                >
                                  <span>
                                    <span className="font-mono font-semibold mr-2">
                                      {String.fromCharCode(65 + optIdx)}.
                                    </span>
                                    {opt}
                                  </span>
                                  {answered && optIdx === q.correctIndex && (
                                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                                  )}
                                  {answered && optIdx === picked && optIdx !== q.correctIndex && (
                                    <XCircle className="w-4 h-4 text-rose-600 shrink-0" />
                                  )}
                                </button>
                              );
                            })}
                          </div>

                          {answered && (
                            <p
                              className={`text-xs leading-relaxed pt-1 ${
                                isCorrect
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : 'text-slate-600 dark:text-slate-300'
                              }`}
                            >
                              <span className="font-semibold">
                                {isCorrect
                                  ? lang === 'hi'
                                    ? 'सही उत्तर! '
                                    : 'Correct! '
                                  : lang === 'hi'
                                  ? 'व्याख्या: '
                                  : 'Explanation: '}
                              </span>
                              {q.explanation}
                            </p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Inline Teacher Doubt Box */}
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-4 sm:p-5 space-y-3">
                <h3 className="text-sm font-bold font-display text-slate-900 dark:text-white">
                  {lang === 'hi' ? 'इस विषय से जुड़ा कोई संदेह पूछें' : 'Ask Your Teacher a Doubt About This Topic'}
                </h3>

                {doubtHistory.length > 0 && (
                  <div className="space-y-3">
                    {doubtHistory.map((item, i) => (
                      <div key={i} className="space-y-1.5 text-sm">
                        <p className="font-semibold text-indigo-700 dark:text-indigo-300">
                          {lang === 'hi' ? 'आप: ' : 'You: '}
                          {item.q}
                        </p>
                        <p className="text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-line bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3">
                          {item.a}
                        </p>
                      </div>
                    ))}
                  </div>
                )}

                {doubtError && (
                  <p className="text-xs text-rose-600 dark:text-rose-400">{doubtError}</p>
                )}

                <form onSubmit={handleDoubtSubmit} className="flex items-center gap-2">
                  <input
                    type="text"
                    value={doubtInput}
                    onChange={(e) => setDoubtInput(e.target.value)}
                    placeholder={
                      lang === 'hi'
                        ? 'जैसे: "स्टेप 2 को एक आसान उदाहरण से समझाएं"'
                        : 'e.g., "Explain step 2 with a simpler example" or "Give a quick mnemonic"'
                    }
                    className="flex-1 min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                  <button
                    type="submit"
                    disabled={askingDoubt || !doubtInput.trim()}
                    className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center px-3.5 rounded-xl bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-50 shrink-0"
                    aria-label={lang === 'hi' ? 'पूछें' : 'Ask'}
                  >
                    {askingDoubt ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Send className="w-4 h-4" />
                    )}
                  </button>
                </form>
              </div>
            </>
          ) : null}
        </div>

        {/* Sticky Classroom Footer: Mark Done & Needs Revision */}
        <div className="px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-wrap items-center justify-between gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => onToggleRevision(topic)}
            className={`min-h-[42px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold border transition-colors whitespace-nowrap ${
              topic.needsRevision
                ? 'border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300'
                : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            <Flag className="w-3.5 h-3.5" />
            <span>{t(lang, 'needsRevision')}</span>
          </button>

          <button
            type="button"
            onClick={() => onToggleComplete(topic)}
            className={`min-h-[42px] inline-flex items-center gap-2 px-5 py-2 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap ${
              topic.completed
                ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                : 'bg-indigo-600 text-white hover:bg-indigo-700'
            }`}
          >
            <Check className="w-4 h-4" />
            <span>
              {topic.completed
                ? lang === 'hi'
                  ? 'पूर्ण चिह्नित (बदलें)'
                  : 'Completed'
                : lang === 'hi'
                ? 'यह विषय पूरा हुआ चिह्नित करें'
                : 'Mark Topic Complete'}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};
