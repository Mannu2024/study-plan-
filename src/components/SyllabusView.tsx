import React, { useMemo, useRef, useState } from 'react';
import {
  Upload,
  FileText,
  Sparkles,
  Loader2,
  Search,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  BookOpen,
  X,
  ArrowRight,
} from 'lucide-react';
import type { ImportResult, Language, StudyMaterial, StudyProfile, SyllabusTopic } from '../types';
import { t } from '../utils/i18n';
import {
  formatReadableDate,
  getDaysRemaining,
  getWeightageAllocationSummary,
  type CoverageReport,
} from '../utils/scheduler';
import { TopicCard } from './TopicCard';

interface SyllabusViewProps {
  profile: StudyProfile;
  topics: SyllabusTopic[];
  materials: StudyMaterial[];
  coverage: CoverageReport;
  onImportMaterial: (text: string, file: File | null) => Promise<ImportResult>;
  onLoadSamplePaper1: () => Promise<void>;
  onRebalanceAll: () => Promise<void>;
  onToggleComplete: (topic: SyllabusTopic) => void;
  onToggleRevision: (topic: SyllabusTopic) => void;
  onSaveNotes: (topicId: string, notes: string) => Promise<void>;
  onEnrichTopic: (topic: SyllabusTopic) => Promise<void>;
  onTeachTopic: (topic: SyllabusTopic) => void;
  onAskTutor: (topic: SyllabusTopic) => void;
  onDeleteTopic: (topicId: string) => void;
  onOpenSetup: () => void;
  onViewToday: () => void;
}

type FilterMode = 'all' | 'pending' | 'weak' | 'done';

export const SyllabusView: React.FC<SyllabusViewProps> = ({
  profile,
  topics,
  materials,
  coverage,
  onImportMaterial,
  onLoadSamplePaper1,
  onRebalanceAll,
  onToggleComplete,
  onToggleRevision,
  onSaveNotes,
  onEnrichTopic,
  onTeachTopic,
  onAskTutor,
  onDeleteTopic,
  onOpenSetup,
  onViewToday,
}) => {
  const lang: Language = profile.language;
  const [pastedText, setPastedText] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const [importing, setImporting] = useState(false);
  const [loadingSample, setLoadingSample] = useState(false);
  const [rebalancing, setRebalancing] = useState(false);
  const [importError, setImportError] = useState('');
  const [lastResult, setLastResult] = useState<ImportResult | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterMode, setFilterMode] = useState<FilterMode>('all');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleImportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pastedText.trim() && !selectedFile) return;
    setImportError('');
    setImporting(true);
    try {
      const res = await onImportMaterial(pastedText, selectedFile);
      setLastResult(res);
      setPastedText('');
      setSelectedFile(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
    } catch (err: any) {
      setImportError(err?.message || 'Failed to parse syllabus material.');
    } finally {
      setImporting(false);
    }
  };

  const handleLoadSample = async () => {
    setLoadingSample(true);
    setImportError('');
    try {
      await onLoadSamplePaper1();
    } catch (err: any) {
      setImportError(err?.message || 'Failed to load sample syllabus.');
    } finally {
      setLoadingSample(false);
    }
  };

  const handleRebalance = async () => {
    setRebalancing(true);
    try {
      await onRebalanceAll();
    } finally {
      setRebalancing(false);
    }
  };

  const filteredTopics = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return topics.filter((tp) => {
      if (filterMode === 'pending' && tp.completed) return false;
      if (filterMode === 'done' && !tp.completed) return false;
      if (filterMode === 'weak' && !tp.needsRevision) return false;
      if (q) {
        const hay = `${tp.paper} ${tp.unit} ${tp.title} ${tp.subtopics.join(' ')}`.toLowerCase();
        return hay.includes(q);
      }
      return true;
    });
  }, [topics, searchQuery, filterMode]);

  const groupedByUnit = useMemo(() => {
    const map = new Map<string, { paper: string; unit: string; items: SyllabusTopic[] }>();
    for (const tp of filteredTopics) {
      const key = `${tp.paper}::${tp.unit}`;
      if (!map.has(key)) {
        map.set(key, { paper: tp.paper, unit: tp.unit, items: [] });
      }
      map.get(key)!.items.push(tp);
    }
    return Array.from(map.values());
  }, [filteredTopics]);

  const allocation = useMemo(() => getWeightageAllocationSummary(topics), [topics]);
  const daysLeft = getDaysRemaining(profile.examDate);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left Column: Upload & Paste Syllabus / Study Material */}
      <section className="lg:col-span-5 space-y-5">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
          <div>
            <h2 className="text-lg font-bold font-display text-slate-900 dark:text-white">
              {t(lang, 'importMaterial')}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
              {lang === 'hi'
                ? 'सिलेबस पेस्ट करें या PDF, DOCX, TXT, या नोट्स की फोटो अपलोड करें। ऐप हर विषय को आपके बचे दिनों में विभाजित कर देगा।'
                : 'Paste your syllabus or upload PDF, DOCX, TXT, or images of notes. Every topic will be mapped across your remaining study days without losing existing progress.'}
            </p>
          </div>

          <form onSubmit={handleImportSubmit} className="space-y-3.5">
            <textarea
              value={pastedText}
              onChange={(e) => setPastedText(e.target.value)}
              rows={5}
              placeholder={t(lang, 'pastePlaceholder')}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-3 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />

            {/* File upload dropzone */}
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragActive(true);
              }}
              onDragLeave={() => setDragActive(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragActive(false);
                const dropped = e.dataTransfer.files?.[0];
                if (dropped) setSelectedFile(dropped);
              }}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,.docx,.txt,.md,.csv,.json,image/png,image/jpeg,image/webp,image/gif"
                onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
                className="hidden"
                id="syllabus-file-upload"
              />
              <div className="flex items-center gap-2">
                <label
                  htmlFor="syllabus-file-upload"
                  className={`flex-1 min-h-[52px] cursor-pointer inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl border border-dashed text-xs font-medium transition-colors ${
                    dragActive
                      ? 'border-indigo-500 bg-indigo-50/70 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300'
                      : 'border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950/60 hover:border-indigo-500 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  <Upload className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                  <span className="truncate">
                    {selectedFile ? selectedFile.name : t(lang, 'uploadFileLabel')}
                  </span>
                </label>
                {selectedFile && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedFile(null);
                      if (fileInputRef.current) fileInputRef.current.value = '';
                    }}
                    className="min-h-[52px] min-w-[44px] flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-rose-600"
                    aria-label="Remove selected file"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>

            {importError && (
              <p className="text-xs text-rose-600 dark:text-rose-400 leading-relaxed">
                {importError}
              </p>
            )}

            <button
              type="submit"
              disabled={importing || (!pastedText.trim() && !selectedFile)}
              className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700 disabled:opacity-50 transition-colors"
            >
              {importing ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Sparkles className="w-4 h-4" />
              )}
              <span>{importing ? t(lang, 'analyzing') : t(lang, 'parseAndPlan')}</span>
            </button>
          </form>

          {lastResult && (
            <div className="rounded-xl border border-emerald-200 dark:border-emerald-800/80 bg-emerald-50/70 dark:bg-emerald-950/30 p-3.5 space-y-2">
              <p className="text-xs font-semibold text-emerald-800 dark:text-emerald-300">
                {lang === 'hi' ? 'फ़ाइल समझ ली गई' : 'Understood'} · {lastResult.fileName}
              </p>
              <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                {lastResult.understandingSummary}
              </p>
              <button
                type="button"
                onClick={onViewToday}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
              >
                <span>
                  {lang === 'hi'
                    ? `आज के ${lastResult.todayTaskCount} कार्य देखें`
                    : `View Today's ${lastResult.todayTaskCount} Daily Task(s)`}
                </span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          <div className="pt-3 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={handleLoadSample}
              disabled={loadingSample}
              className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 transition-colors"
            >
              {loadingSample ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <BookOpen className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              )}
              <span>{t(lang, 'loadSamplePaper1')}</span>
            </button>
          </div>
        </div>

        {/* Exam Pattern Memory Card */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold font-display text-slate-900 dark:text-white">
              {t(lang, 'examPatternLabel')}
            </h3>
            <button
              type="button"
              onClick={onOpenSetup}
              className="text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline"
            >
              {lang === 'hi' ? 'संपादित करें' : 'Edit'}
            </button>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed whitespace-pre-line">
            {profile.examPatternSummary}
          </p>
        </div>

        {/* Saved Materials History */}
        {materials.length > 0 && (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3">
            <h3 className="text-sm font-semibold font-display text-slate-900 dark:text-white">
              {t(lang, 'uploadedSources')}
            </h3>
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {materials.slice(0, 8).map((mat) => (
                <li key={mat.id} className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <FileText className="w-4 h-4 text-slate-400 shrink-0" />
                    <span className="text-xs font-medium text-slate-700 dark:text-slate-300 truncate">
                      {mat.title}
                    </span>
                  </div>
                  <span className="text-xs font-mono tabular-nums text-slate-400 shrink-0">
                    +{mat.topicsAddedCount}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      {/* Right Column: Structured Syllabus & Coverage Check */}
      <section className="lg:col-span-7 space-y-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold font-display text-slate-900 dark:text-white">
                {t(lang, 'syllabusTitle')}
              </h2>
              <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                <span
                  className={`inline-flex items-center gap-1 font-semibold ${
                    coverage.allCovered
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-amber-600 dark:text-amber-400'
                  }`}
                >
                  {coverage.allCovered ? (
                    <CheckCircle2 className="w-3.5 h-3.5" />
                  ) : (
                    <AlertCircle className="w-3.5 h-3.5" />
                  )}
                  {coverage.allCovered ? t(lang, 'coverageAllYes') : t(lang, 'coverageAllNo')}
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">
                  {coverage.totalTopics} {lang === 'hi' ? 'विषय' : 'topics'}
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">
                  {t(lang, 'totalStudyLoad')}: {(coverage.dailyAvgMinutes / 60).toFixed(1)}{' '}
                  {t(lang, 'hrs')}/day
                </span>
              </div>
            </div>

            {topics.length > 0 && (
              <button
                type="button"
                onClick={handleRebalance}
                disabled={rebalancing}
                className="min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
              >
                {rebalancing ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <RefreshCw className="w-3.5 h-3.5" />
                )}
                <span>{t(lang, 'rebalanceAll')}</span>
              </button>
            )}
          </div>

          {/* Search + Interactive Segmented Filter Tabs */}
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t(lang, 'searchTopics')}
                className="w-full min-h-[40px] pl-10 pr-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl overflow-x-auto">
              {(
                [
                  ['all', t(lang, 'filterAll')],
                  ['pending', t(lang, 'filterPending')],
                  ['weak', t(lang, 'filterWeak')],
                  ['done', t(lang, 'filterDone')],
                ] as [FilterMode, string][]
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setFilterMode(key)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    filterMode === key
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Weightage & Days-Left Distribution Summary */}
        {topics.length > 0 && (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h3 className="text-sm font-bold font-display text-slate-900 dark:text-white">
                {lang === 'hi'
                  ? 'वेटेज और बचे दिनों के अनुसार विभाजन'
                  : 'Weightage & Days-Left Plan Division'}
              </h3>
              <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                {coverage.studyDaysAvailable} {lang === 'hi' ? 'अध्ययन दिन' : 'study days'} +{' '}
                {coverage.revisionDaysReserved} {lang === 'hi' ? 'रिवीजन दिन' : 'revision days'} ·{' '}
                {daysLeft}d {lang === 'hi' ? 'शेष' : 'left'}
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              {allocation.tiers.map((tierInfo) => {
                const label =
                  tierInfo.tier === 'high'
                    ? lang === 'hi'
                      ? 'उच्च वेटेज (8–10)'
                      : 'High Weight (8–10)'
                    : tierInfo.tier === 'medium'
                    ? lang === 'hi'
                      ? 'मध्यम (5–7)'
                      : 'Medium (5–7)'
                    : lang === 'hi'
                    ? 'कोर (1–4)'
                    : 'Core (1–4)';
                const accent =
                  tierInfo.tier === 'high'
                    ? 'text-indigo-600 dark:text-indigo-400'
                    : tierInfo.tier === 'medium'
                    ? 'text-amber-600 dark:text-amber-400'
                    : 'text-slate-600 dark:text-slate-300';
                return (
                  <div
                    key={tierInfo.tier}
                    className="rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-3"
                  >
                    <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
                      {label}
                    </p>
                    <p className={`mt-1 text-base font-bold font-mono tabular-nums ${accent}`}>
                      {(tierInfo.allocatedMinutes / 60).toFixed(1)}h
                    </p>
                    <p className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 mt-0.5">
                      {tierInfo.topicCount} {lang === 'hi' ? 'विषय' : 'topics'} · {tierInfo.weightageSharePct}%
                    </p>
                  </div>
                );
              })}
            </div>

            {allocation.units.length > 0 && (
              <div className="divide-y divide-slate-100 dark:divide-slate-800 border-t border-slate-100 dark:border-slate-800 pt-2">
                {allocation.units.slice(0, 8).map((u) => (
                  <div
                    key={`${u.paper}-${u.unit}`}
                    className="py-2 flex flex-wrap items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="font-medium text-slate-800 dark:text-slate-200 truncate">
                        {u.paper} · {u.unit}
                      </p>
                    </div>
                    <div className="flex items-center gap-3 font-mono tabular-nums text-slate-500 dark:text-slate-400 shrink-0">
                      <span className="text-indigo-600 dark:text-indigo-400 font-semibold">
                        wt {u.avgWeightage}/10
                      </span>
                      <span>{(u.allocatedMinutes / 60).toFixed(1)}h</span>
                      {u.startDate && (
                        <span>
                          {formatReadableDate(u.startDate, lang).replace(/,.*$/, '')}
                          {u.endDate && u.endDate !== u.startDate
                            ? ` – ${formatReadableDate(u.endDate, lang).replace(/,.*$/, '')}`
                            : ''}
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Grouped Units List */}
        {groupedByUnit.length === 0 ? (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-8 text-center">
            <p className="text-sm text-slate-500 dark:text-slate-400">
              {topics.length === 0
                ? t(lang, 'emptySyllabusDesc')
                : lang === 'hi'
                ? 'इस फ़िल्टर से कोई विषय मेल नहीं खाता।'
                : 'No syllabus topics match this filter.'}
            </p>
          </div>
        ) : (
          <div className="space-y-6">
            {groupedByUnit.map((group) => {
              const doneInUnit = group.items.filter((i) => i.completed).length;
              return (
                <div key={`${group.paper}-${group.unit}`} className="space-y-3">
                  <div className="flex items-baseline justify-between gap-2 px-1">
                    <h3 className="text-sm font-bold font-display text-slate-900 dark:text-white">
                      {group.paper} — {group.unit}
                    </h3>
                    <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400 shrink-0">
                      {doneInUnit}/{group.items.length}
                    </span>
                  </div>
                  <div className="space-y-2.5">
                    {group.items.map((topic) => (
                      <TopicCard
                        key={topic.id}
                        topic={topic}
                        lang={lang}
                        showDate
                        onToggleComplete={onToggleComplete}
                        onToggleRevision={onToggleRevision}
                        onSaveNotes={onSaveNotes}
                        onEnrichTopic={onEnrichTopic}
                        onTeachTopic={onTeachTopic}
                        onAskTutor={onAskTutor}
                        onDelete={onDeleteTopic}
                      />
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
