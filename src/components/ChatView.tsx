import React, { useEffect, useRef, useState } from 'react';
import {
  Send,
  Loader2,
  CheckCircle2,
  Sparkles,
  Paperclip,
  X,
  FileText,
  ArrowRight,
} from 'lucide-react';
import type { ChatMessage, Language, StudyProfile } from '../types';
import { t } from '../utils/i18n';

interface ChatViewProps {
  profile: StudyProfile;
  messages: ChatMessage[];
  pendingDraft: string;
  onClearDraft: () => void;
  onSendMessage: (text: string) => Promise<void>;
  onUploadFile: (file: File, extraNote: string) => Promise<void>;
  onViewToday: () => void;
}

export const ChatView: React.FC<ChatViewProps> = ({
  profile,
  messages,
  pendingDraft,
  onClearDraft,
  onSendMessage,
  onUploadFile,
  onViewToday,
}) => {
  const lang: Language = profile.language;
  const [input, setInput] = useState('');
  const [attachedFile, setAttachedFile] = useState<File | null>(null);
  const [sending, setSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const bottomRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (pendingDraft) {
      setInput(pendingDraft);
      onClearDraft();
    }
  }, [pendingDraft, onClearDraft]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, sending]);

  const quickPrompts =
    lang === 'hi'
      ? [
          'मेरा परीक्षा पैटर्न सेव करें: पेपर 1 (50 प्रश्न, 100 अंक) + पेपर 2 कंप्यूटर साइंस (100 प्रश्न, 200 अंक), कुल 3 घंटे।',
          'मेरी वर्तमान प्रगति का विश्लेषण करें और बताएं कि आज किन कमजोर विषयों पर ध्यान दूँ।',
          'कृपया भारतीय तर्कशास्त्र (Indian Logic - Pramanas & Hetvabhasa) को सरल उदाहरणों के साथ समझाएं।',
          'मेरे दैनिक अध्ययन घंटे बढ़ाकर 6 घंटे प्रतिदिन करें और प्लान को पुनर्वितरित करें।',
        ]
      : [
          'Remember my exam pattern: Paper 1 has 50 questions (100 marks, 10 units) and Paper 2 has 100 questions (200 marks, 10 units), 3 hours, no negative marking.',
          'Review my current progress and tell me which high-weightage or weak topics I should prioritize this week.',
          'Explain Indian Logic (Pramanas and Hetvabhasa) with easy UGC NET exam examples.',
          'Change my daily study time to 6 hours/day and rebalance my remaining schedule.',
        ];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = input.trim();
    if ((!trimmed && !attachedFile) || sending) return;
    setErrorMsg('');
    const fileToSend = attachedFile;
    setInput('');
    setAttachedFile(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
    setSending(true);
    try {
      if (fileToSend) {
        await onUploadFile(fileToSend, trimmed);
      } else {
        await onSendMessage(trimmed);
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to process your request.');
      setInput(trimmed);
      if (fileToSend) setAttachedFile(fileToSend);
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl flex flex-col h-[calc(100vh-195px)] sm:h-[calc(100vh-150px)] min-h-[480px]">
      {/* Header */}
      <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold font-display text-slate-900 dark:text-white">
            {t(lang, 'chatTitle')}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {t(lang, 'chatSubtitle')}
          </p>
        </div>
        <button
          type="button"
          onClick={onViewToday}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline whitespace-nowrap shrink-0"
        >
          <span>{t(lang, 'navToday')}</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Message Stream */}
      <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
        {messages.length === 0 && (
          <div className="space-y-4 py-4">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-500 dark:text-slate-400">
              <Sparkles className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              <span>{t(lang, 'quickPromptsTitle')}</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {quickPrompts.map((qp, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setInput(qp)}
                  className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 hover:border-indigo-500 text-left text-xs text-slate-700 dark:text-slate-300 leading-relaxed transition-colors"
                >
                  {qp}
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map((msg) => (
          <div
            key={msg.id}
            className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
          >
            <div
              className={`max-w-[88%] sm:max-w-[78%] rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                msg.role === 'user'
                  ? 'bg-indigo-600 text-white'
                  : 'bg-slate-100 dark:bg-slate-800/90 text-slate-900 dark:text-slate-100'
              }`}
            >
              {msg.content}
            </div>

            {msg.actionSummary && (
              <div className="mt-1.5 inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                <span>{msg.actionSummary}</span>
              </div>
            )}
          </div>
        ))}

        {sending && (
          <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <Loader2 className="w-4 h-4 animate-spin text-indigo-600 dark:text-indigo-400" />
            <span>{t(lang, 'thinking')}</span>
          </div>
        )}

        {errorMsg && (
          <div className="text-xs text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 rounded-xl px-3.5 py-2.5">
            {errorMsg}
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      {/* Composer with File Attachment */}
      <form
        onSubmit={handleSubmit}
        className="p-3 sm:p-4 border-t border-slate-100 dark:border-slate-800 space-y-2.5"
      >
        {attachedFile && (
          <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-200 dark:border-indigo-800 text-xs text-indigo-900 dark:text-indigo-200">
            <div className="flex items-center gap-2 min-w-0">
              <FileText className="w-4 h-4 shrink-0 text-indigo-600 dark:text-indigo-400" />
              <span className="truncate font-medium">{attachedFile.name}</span>
            </div>
            <button
              type="button"
              onClick={() => {
                setAttachedFile(null);
                if (fileInputRef.current) fileInputRef.current.value = '';
              }}
              className="p-1 rounded-lg hover:bg-indigo-100 dark:hover:bg-indigo-900 shrink-0"
              aria-label="Remove attachment"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        <div className="flex items-end gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,.docx,.txt,.md,.csv,.json,image/png,image/jpeg,image/webp,image/gif"
            onChange={(e) => setAttachedFile(e.target.files?.[0] || null)}
            className="hidden"
            id="chat-file-upload"
          />
          <label
            htmlFor="chat-file-upload"
            title={t(lang, 'uploadFileLabel')}
            className="min-h-[46px] min-w-[46px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-300 hover:border-indigo-500 hover:text-indigo-600 dark:hover:text-indigo-400 inline-flex items-center justify-center cursor-pointer transition-colors shrink-0"
            aria-label={t(lang, 'uploadFileLabel')}
          >
            <Paperclip className="w-4 h-4" />
          </label>

          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                handleSubmit(e);
              }
            }}
            rows={2}
            maxLength={10000}
            placeholder={
              attachedFile
                ? lang === 'hi'
                  ? 'वैकल्पिक निर्देश जोड़ें या सीधे भेजें पर क्लिक करें...'
                  : 'Add an optional instruction or tap Send to generate daily tasks from this file...'
                : t(lang, 'chatPlaceholder')
            }
            className="flex-1 resize-none rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
          <button
            type="submit"
            disabled={sending || (!input.trim() && !attachedFile)}
            className="min-h-[46px] min-w-[46px] sm:px-4 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700 disabled:opacity-50 inline-flex items-center justify-center gap-2 transition-colors shrink-0"
            aria-label={t(lang, 'send')}
          >
            <Send className="w-4 h-4" />
            <span className="hidden sm:inline">{t(lang, 'send')}</span>
          </button>
        </div>
      </form>
    </div>
  );
};
