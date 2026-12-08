import React, { useEffect, useState } from 'react';
import {
  Sparkles,
  Clock,
  CheckCircle2,
  XCircle,
  Loader2,
  ClipboardList,
  Trophy,
  ArrowLeft,
} from 'lucide-react';
import type { Language, PracticeQuiz, StudyProfile, SyllabusTopic } from '../types';
import { t } from '../utils/i18n';
import { getTodayDateKey } from '../utils/scheduler';

interface PracticeViewProps {
  profile: StudyProfile;
  topics: SyllabusTopic[];
  quizzes: PracticeQuiz[];
  onGenerateQuiz: (quizType: 'daily' | 'weekly_mock') => Promise<PracticeQuiz>;
  onSubmitQuiz: (
    quizId: string,
    questions: PracticeQuiz['questions'],
    score: number
  ) => Promise<void>;
}

export const PracticeView: React.FC<PracticeViewProps> = ({
  profile,
  topics,
  quizzes,
  onGenerateQuiz,
  onSubmitQuiz,
}) => {
  const lang: Language = profile.language;
  const todayKey = getTodayDateKey();

  const [activeQuiz, setActiveQuiz] = useState<PracticeQuiz | null>(null);
  const [answers, setAnswers] = useState<number[]>([]);
  const [secondsLeft, setSecondsLeft] = useState<number>(0);
  const [generatingType, setGeneratingType] = useState<'daily' | 'weekly_mock' | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const todayTopicsCount = topics.filter((tp) => tp.scheduledDate === todayKey).length;

  // Countdown timer for active in-progress quiz
  useEffect(() => {
    if (!activeQuiz || activeQuiz.status === 'completed' || secondsLeft <= 0) return;
    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [activeQuiz, secondsLeft]);

  const openQuiz = (quiz: PracticeQuiz) => {
    setActiveQuiz(quiz);
    setAnswers(quiz.questions.map((q) => (q.selectedIndex >= 0 ? q.selectedIndex : -1)));
    setSecondsLeft(quiz.status === 'completed' ? 0 : quiz.durationMinutes * 60);
    setErrorMsg('');
  };

  const handleGenerate = async (quizType: 'daily' | 'weekly_mock') => {
    setGeneratingType(quizType);
    setErrorMsg('');
    try {
      const created = await onGenerateQuiz(quizType);
      openQuiz(created);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not generate quiz.');
    } finally {
      setGeneratingType(null);
    }
  };

  const handleSelectOption = (qIndex: number, optIndex: number) => {
    if (!activeQuiz || activeQuiz.status === 'completed') return;
    setAnswers((prev) => {
      const next = [...prev];
      next[qIndex] = optIndex;
      return next;
    });
  };

  const handleSubmit = async () => {
    if (!activeQuiz || activeQuiz.status === 'completed') return;
    setSubmitting(true);
    try {
      const updatedQuestions = activeQuiz.questions.map((q, idx) => ({
        ...q,
        selectedIndex: answers[idx] ?? -1,
      }));
      const correctCount = updatedQuestions.filter(
        (q) => q.selectedIndex === q.correctIndex
      ).length;
      const score = Math.round((correctCount / Math.max(1, updatedQuestions.length)) * 100);

      await onSubmitQuiz(activeQuiz.id, updatedQuestions, score);
      setActiveQuiz({
        ...activeQuiz,
        questions: updatedQuestions,
        score,
        status: 'completed',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  // Active Quiz Runner / Review Screen
  if (activeQuiz) {
    const isCompleted = activeQuiz.status === 'completed';
    const answeredCount = answers.filter((a) => a >= 0).length;
    const correctCount = activeQuiz.questions.filter(
      (q, i) => (isCompleted ? q.selectedIndex : answers[i]) === q.correctIndex
    ).length;

    return (
      <div className="space-y-5 max-w-4xl mx-auto">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setActiveQuiz(null)}
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
              aria-label="Back to tests"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-bold font-display text-slate-900 dark:text-white truncate">
                {activeQuiz.title}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                {activeQuiz.totalQuestions} Qs · {answeredCount}/{activeQuiz.totalQuestions}{' '}
                {lang === 'hi' ? 'उत्तरित' : 'answered'}
              </p>
            </div>
          </div>

          {isCompleted ? (
            <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400 font-semibold text-sm font-mono tabular-nums">
              <Trophy className="w-4 h-4" />
              <span>
                {activeQuiz.score}% ({correctCount}/{activeQuiz.totalQuestions})
              </span>
            </div>
          ) : (
            <div className="flex items-center gap-1.5 text-sm font-mono font-semibold tabular-nums text-indigo-600 dark:text-indigo-400">
              <Clock className="w-4 h-4" />
              <span>{formatTimer(secondsLeft)}</span>
            </div>
          )}
        </div>

        {/* Questions List */}
        <div className="space-y-4">
          {activeQuiz.questions.map((q, qIdx) => {
            const chosen = isCompleted ? q.selectedIndex : answers[qIdx];
            return (
              <div
                key={qIdx}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3.5"
              >
                <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <span className="font-mono font-semibold tabular-nums">Q{qIdx + 1}</span>
                  <span className="truncate">{q.topicTitle}</span>
                </div>

                <p className="text-sm sm:text-base font-medium text-slate-900 dark:text-slate-100 leading-relaxed whitespace-pre-line">
                  {q.question}
                </p>

                <div className="space-y-2">
                  {q.options.map((opt, optIdx) => {
                    const isPicked = chosen === optIdx;
                    const isRight = q.correctIndex === optIdx;

                    let btnStyle =
                      'border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-950/60 text-slate-800 dark:text-slate-200 hover:border-indigo-400';

                    if (isCompleted) {
                      if (isRight) {
                        btnStyle =
                          'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-200';
                      } else if (isPicked && !isRight) {
                        btnStyle =
                          'border-rose-500 bg-rose-50 dark:bg-rose-950/40 text-rose-900 dark:text-rose-200';
                      }
                    } else if (isPicked) {
                      btnStyle =
                        'border-indigo-600 bg-indigo-50 dark:bg-indigo-950/50 text-indigo-900 dark:text-indigo-200';
                    }

                    return (
                      <button
                        key={optIdx}
                        type="button"
                        disabled={isCompleted}
                        onClick={() => handleSelectOption(qIdx, optIdx)}
                        className={`w-full min-h-[44px] px-4 py-2.5 rounded-xl border text-left text-sm flex items-start gap-3 transition-colors ${btnStyle}`}
                      >
                        <span className="font-mono font-semibold shrink-0">
                          {String.fromCharCode(65 + optIdx)}.
                        </span>
                        <span className="flex-1 leading-snug">{opt}</span>
                        {isCompleted && isRight && (
                          <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                        )}
                        {isCompleted && isPicked && !isRight && (
                          <XCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                        )}
                      </button>
                    );
                  })}
                </div>

                {isCompleted && q.explanation && (
                  <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
                    <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1">
                      {t(lang, 'explanation')}
                    </p>
                    <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                      {q.explanation}
                    </p>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {!isCompleted && (
          <div className="flex justify-end pb-4">
            <button
              type="button"
              onClick={handleSubmit}
              disabled={submitting}
              className="min-h-[48px] inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700 disabled:opacity-50 transition-colors"
            >
              {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>{t(lang, 'submitQuiz')}</span>
            </button>
          </div>
        )}
      </div>
    );
  }

  // Practice Dashboard
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Daily Practice MCQs Generator */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 flex flex-col justify-between gap-4">
          <div className="space-y-2">
            <p className="text-xs font-semibold text-indigo-600 dark:text-indigo-400">
              {lang === 'hi' ? 'दैनिक अभ्यास · 8 प्रश्न' : 'Daily Practice · 8 UGC NET MCQs'}
            </p>
            <h2 className="text-xl font-bold font-display text-slate-900 dark:text-white">
              {t(lang, 'generateDailyMcq')}
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              {todayTopicsCount > 0
                ? lang === 'hi'
                  ? `आज की योजना के ${todayTopicsCount} विषयों पर आधारित NTA शैली के प्रश्न (Statement I/II, Assertion-Reason)।`
                  : `Generates NTA UGC NET-style questions (Statement I/II, Assertion-Reason, conceptual) tailored to your ${todayTopicsCount} topic(s) today.`
                : lang === 'hi'
                ? 'आपके हाल के या प्रमुख सिलेबस विषयों पर आधारित UGC NET प्रश्न बनाएं।'
                : 'Generates authentic NTA UGC NET practice questions from your current syllabus.'}
            </p>
          </div>

          <button
            type="button"
            onClick={() => handleGenerate('daily')}
            disabled={generatingType !== null}
            className="min-h-[46px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700 disabled:opacity-50 transition-colors"
          >
            {generatingType === 'daily' ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Sparkles className="w-4 h-4" />
            )}
            <span>
              {generatingType === 'daily' ? t(lang, 'generatingQuiz') : t(lang, 'generateDailyMcq')}
            </span>
          </button>
        </div>

        {/* Weekly Exam-Pattern Mock Test Generator */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 flex flex-col justify-between gap-4">
          <div className="space-y-2">
            <p className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
              {lang === 'hi' ? 'साप्ताहिक मॉक टेस्ट · 15 प्रश्न · टाइमर सहित' : 'Weekly Mock Test · 15 Questions · Timed'}
            </p>
            <h2 className="text-xl font-bold font-display text-slate-900 dark:text-white">
              {t(lang, 'generateWeeklyMock')}
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              {lang === 'hi'
                ? 'आपके परीक्षा पैटर्न, पूर्ण किए गए विषयों और कमजोर क्षेत्रों पर आधारित समयबद्ध मॉक टेस्ट।'
                : 'Timed UGC NET mock test aligned to your saved exam pattern, mixing completed units and weak topics.'}
            </p>
          </div>

          <button
            type="button"
            onClick={() => handleGenerate('weekly_mock')}
            disabled={generatingType !== null}
            className="min-h-[46px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-sm font-semibold hover:opacity-90 disabled:opacity-50 transition-opacity"
          >
            {generatingType === 'weekly_mock' ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <ClipboardList className="w-4 h-4" />
            )}
            <span>
              {generatingType === 'weekly_mock'
                ? t(lang, 'generatingQuiz')
                : t(lang, 'generateWeeklyMock')}
            </span>
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 rounded-xl p-4 text-sm text-rose-700 dark:text-rose-300">
          {errorMsg}
        </div>
      )}

      {/* Quiz History */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3">
        <h3 className="text-base font-bold font-display text-slate-900 dark:text-white">
          {t(lang, 'quizHistory')}
        </h3>

        {quizzes.length === 0 ? (
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {lang === 'hi'
              ? 'अभी तक कोई टेस्ट नहीं दिया गया है। ऊपर से दैनिक अभ्यास या साप्ताहिक मॉक टेस्ट शुरू करें।'
              : 'No practice tests taken yet. Generate your first daily MCQ set or weekly mock test above.'}
          </p>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {quizzes.map((qz) => (
              <button
                key={qz.id}
                type="button"
                onClick={() => openQuiz(qz)}
                className="w-full py-3.5 first:pt-1 last:pb-1 flex items-center justify-between gap-4 text-left hover:opacity-80 transition-opacity"
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                    {qz.title}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums mt-0.5">
                    {qz.dateKey} · {qz.totalQuestions} Qs ·{' '}
                    {qz.quizType === 'weekly_mock'
                      ? lang === 'hi'
                        ? 'साप्ताहिक मॉक'
                        : 'Weekly Mock'
                      : lang === 'hi'
                      ? 'दैनिक अभ्यास'
                      : 'Daily MCQs'}
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <p
                    className={`text-sm font-bold font-mono tabular-nums ${
                      qz.status === 'completed'
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-indigo-600 dark:text-indigo-400'
                    }`}
                  >
                    {qz.status === 'completed' ? `${qz.score}%` : lang === 'hi' ? 'जारी रखें' : 'Resume'}
                  </p>
                </div>
              </button>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
