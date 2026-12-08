import React, { useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Flag,
  BookOpen,
  MessageSquare,
  Sparkles,
  Trash2,
  Loader2,
  Save,
  GraduationCap,
} from 'lucide-react';
import type { Language, SyllabusTopic } from '../types';
import { t } from '../utils/i18n';
import { formatReadableDate } from '../utils/scheduler';

interface TopicCardProps {
  topic: SyllabusTopic;
  lang: Language;
  showDate?: boolean;
  onToggleComplete: (topic: SyllabusTopic) => void;
  onToggleRevision: (topic: SyllabusTopic) => void;
  onSaveNotes: (topicId: string, notes: string) => Promise<void>;
  onEnrichTopic: (topic: SyllabusTopic) => Promise<void>;
  onTeachTopic: (topic: SyllabusTopic) => void;
  onAskTutor: (topic: SyllabusTopic) => void;
  onDelete?: (topicId: string) => void;
}

export const TopicCard: React.FC<TopicCardProps> = ({
  topic,
  lang,
  showDate = false,
  onToggleComplete,
  onToggleRevision,
  onSaveNotes,
  onEnrichTopic,
  onTeachTopic,
  onAskTutor,
  onDelete,
}) => {
  const [expanded, setExpanded] = useState(false);
  const [editingNotes, setEditingNotes] = useState(false);
  const [notesDraft, setNotesDraft] = useState(topic.notes || '');
  const [savingNotes, setSavingNotes] = useState(false);
  const [enriching, setEnriching] = useState(false);

  const difficultyLabel =
    topic.difficulty === 'hard'
      ? t(lang, 'hard')
      : topic.difficulty === 'easy'
      ? t(lang, 'easy')
      : t(lang, 'medium');

  const difficultyTextClass =
    topic.difficulty === 'hard'
      ? 'text-rose-600 dark:text-rose-400'
      : topic.difficulty === 'easy'
      ? 'text-emerald-600 dark:text-emerald-400'
      : 'text-amber-600 dark:text-amber-400';

  const handleEnrich = async () => {
    setEnriching(true);
    try {
      await onEnrichTopic(topic);
      setExpanded(true);
    } finally {
      setEnriching(false);
    }
  };

  const handleNotesSave = async () => {
    setSavingNotes(true);
    try {
      await onSaveNotes(topic.id, notesDraft);
      setEditingNotes(false);
    } finally {
      setSavingNotes(false);
    }
  };

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl transition-colors">
      <div className="p-4 sm:p-5 flex items-start gap-3.5">
        {/* 44x44px touch-friendly completion checkbox */}
        <button
          type="button"
          onClick={() => onToggleComplete(topic)}
          aria-label={topic.completed ? t(lang, 'done') : t(lang, 'markDone')}
          className="-ml-1.5 -mt-1.5 min-h-[44px] min-w-[44px] flex items-center justify-center shrink-0 rounded-xl focus-visible:outline-2 focus-visible:outline-indigo-600"
        >
          <span
            className={`w-6 h-6 rounded-lg border flex items-center justify-center transition-colors ${
              topic.completed
                ? 'bg-emerald-600 border-emerald-600 text-white'
                : 'border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 hover:border-indigo-500'
            }`}
          >
            {topic.completed && <Check className="w-4 h-4 stroke-[2.5]" />}
          </span>
        </button>

        {/* Main Topic Info */}
        <div className="flex-1 min-w-0">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400">
            <span className="font-medium text-indigo-600 dark:text-indigo-400">{topic.paper}</span>
            <span aria-hidden="true">·</span>
            <span className="truncate max-w-[260px]">{topic.unit}</span>
            {showDate && topic.scheduledDate && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">
                  {formatReadableDate(topic.scheduledDate, lang)}
                </span>
              </>
            )}
          </div>

          <h4
            className={`mt-1 text-base font-semibold leading-snug ${
              topic.completed
                ? 'line-through text-slate-400 dark:text-slate-500'
                : 'text-slate-900 dark:text-slate-100'
            }`}
          >
            {topic.title}
          </h4>

          {/* Clean unboxed metadata row */}
          <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
            <span className="font-mono tabular-nums">
              {topic.estimatedMinutes} {t(lang, 'mins')}
            </span>
            <span aria-hidden="true">·</span>
            <span className={`font-medium ${difficultyTextClass}`}>{difficultyLabel}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">
              {t(lang, 'weightage')} {topic.weightage}/10
            </span>
            {topic.needsRevision && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-medium text-amber-600 dark:text-amber-400">
                  {t(lang, 'needsRevision')}
                </span>
              </>
            )}
          </div>

          {/* Action Row */}
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onTeachTopic(topic)}
              className="min-h-[36px] inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-indigo-600 text-white hover:bg-indigo-700 transition-colors whitespace-nowrap shrink-0"
            >
              <GraduationCap className="w-3.5 h-3.5" />
              <span>{lang === 'hi' ? 'विषय पढ़ाएं' : 'Teach Me'}</span>
            </button>

            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors whitespace-nowrap shrink-0"
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span>{expanded ? t(lang, 'hideNotes') : t(lang, 'viewNotes')}</span>
              {expanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </button>

            <button
              type="button"
              onClick={() => onToggleRevision(topic)}
              className={`min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap shrink-0 ${
                topic.needsRevision
                  ? 'border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300'
                  : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              <Flag className="w-3.5 h-3.5" />
              <span>{t(lang, 'needsRevision')}</span>
            </button>

            <button
              type="button"
              onClick={() => onAskTutor(topic)}
              className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/50 transition-colors whitespace-nowrap shrink-0"
            >
              <MessageSquare className="w-3.5 h-3.5" />
              <span>{t(lang, 'askTutor')}</span>
            </button>

            {onDelete && (
              <button
                type="button"
                onClick={() => onDelete(topic.id)}
                className="min-h-[36px] inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 transition-colors whitespace-nowrap shrink-0 ml-auto"
                aria-label={t(lang, 'deleteTopic')}
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Expandable Summary, Key Points, Subtopics & Matched Study Notes */}
      {expanded && (
        <div className="px-4 sm:px-5 pb-5 pt-3 border-t border-slate-100 dark:border-slate-800 space-y-4">
          {topic.subtopics.length > 0 && (
            <div>
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1.5">
                {lang === 'hi' ? 'उप-विषय' : 'Subtopics'}
              </p>
              <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                {topic.subtopics.join(' · ')}
              </p>
            </div>
          )}

          {topic.summary && (
            <div>
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1">
                {lang === 'hi' ? 'सारांश' : 'Quick Summary'}
              </p>
              <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                {topic.summary}
              </p>
            </div>
          )}

          {topic.keyPoints.length > 0 && (
            <div>
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1.5">
                {lang === 'hi' ? 'मुख्य परीक्षा बिंदु' : 'High-Yield Key Points'}
              </p>
              <ul className="space-y-1.5 text-sm text-slate-700 dark:text-slate-300 list-disc pl-5">
                {topic.keyPoints.map((kp, i) => (
                  <li key={i} className="leading-relaxed">
                    {kp}
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div>
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                {lang === 'hi' ? 'अध्ययन सामग्री और नोट्स' : 'Matched Material & Study Notes'}
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleEnrich}
                  disabled={enriching}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline disabled:opacity-50 whitespace-nowrap"
                >
                  {enriching ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="w-3.5 h-3.5" />
                  )}
                  <span>{enriching ? t(lang, 'enriching') : t(lang, 'enrichNotes')}</span>
                </button>
                {!editingNotes && (
                  <button
                    type="button"
                    onClick={() => {
                      setNotesDraft(topic.notes || '');
                      setEditingNotes(true);
                    }}
                    className="text-xs font-medium text-slate-500 hover:text-slate-900 dark:hover:text-slate-200"
                  >
                    {lang === 'hi' ? 'संपादित करें' : 'Edit'}
                  </button>
                )}
              </div>
            </div>

            {editingNotes ? (
              <div className="space-y-2">
                <textarea
                  value={notesDraft}
                  onChange={(e) => setNotesDraft(e.target.value)}
                  rows={5}
                  maxLength={8000}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleNotesSave}
                    disabled={savingNotes}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-indigo-600 text-white text-xs font-medium hover:bg-indigo-700 disabled:opacity-50"
                  >
                    {savingNotes ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Save className="w-3.5 h-3.5" />
                    )}
                    {t(lang, 'editNotesSave')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingNotes(false)}
                    className="px-3 py-2 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    {lang === 'hi' ? 'रद्द करें' : 'Cancel'}
                  </button>
                </div>
              </div>
            ) : (
              <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-line">
                {topic.notes ||
                  (lang === 'hi'
                    ? 'अभी कोई अतिरिक्त नोट्स नहीं हैं। "विस्तृत नोट्स बनाएं" पर क्लिक करें।'
                    : 'No custom notes attached yet. Click "Generate Study Notes" or Edit to add your material.')}
              </p>
            )}

            {topic.sourceLabel && (
              <p className="mt-2 text-xs text-slate-400 dark:text-slate-500">
                {topic.sourceLabel}
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
