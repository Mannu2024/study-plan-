import 'dotenv/config';
import http from 'http';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import multer from 'multer';
import mammoth from 'mammoth';
import { GoogleGenAI, Type, ThinkingLevel } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PRIMARY_MODEL = 'gemini-4-hydrogen';
const FALLBACK_MODEL = 'gemini-3.5-flash-lite';

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error(
      'GEMINI_API_KEY is not configured. Please check your key in the Settings > Secrets panel.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function parseJsonModelText(raw: string | undefined): any {
  const cleaned = (raw ?? '{}')
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  if (!cleaned) return {};
  try {
    return JSON.parse(cleaned);
  } catch {
    // Try extracting the outermost JSON object if wrapped in stray text
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start !== -1 && end > start) {
      try {
        return JSON.parse(cleaned.slice(start, end + 1));
      } catch {
        // Fall through to truncated-topics salvage below
      }
    }

    // Salvage complete topic objects if a large response was truncated mid-array
    const topicsMatch = cleaned.match(/"topics"\s*:\s*\[([\s\S]*)/);
    if (topicsMatch) {
      const arrText = topicsMatch[1];
      const salvagedTopics: any[] = [];
      let depth = 0;
      let inStr = false;
      let esc = false;
      let objStart = -1;
      for (let i = 0; i < arrText.length; i++) {
        const ch = arrText[i];
        if (inStr) {
          if (esc) esc = false;
          else if (ch === '\\') esc = true;
          else if (ch === '"') inStr = false;
          continue;
        }
        if (ch === '"') {
          inStr = true;
          continue;
        }
        if (ch === '{') {
          if (depth === 0) objStart = i;
          depth++;
        } else if (ch === '}') {
          depth--;
          if (depth === 0 && objStart !== -1) {
            try {
              const obj = JSON.parse(arrText.slice(objStart, i + 1));
              if (obj && typeof obj.title === 'string' && obj.title.trim()) {
                salvagedTopics.push(obj);
              }
            } catch {
              // skip malformed item
            }
            objStart = -1;
          }
        }
      }
      if (salvagedTopics.length > 0) {
        return {
          understandingSummary: `Extracted ${salvagedTopics.length} study topic(s) from your uploaded material.`,
          detectedExamPattern: '',
          materialExcerpt: '',
          topics: salvagedTopics,
        };
      }
    }

    throw new Error('The AI response was incomplete while reading this file. Please try uploading again or splitting very large notes into smaller sections.');
  }
}

async function generateWithFallback(
  ai: GoogleGenAI,
  params: {
    contents: any;
    config?: Record<string, any>;
  }
) {
  const modelsToTry = [PRIMARY_MODEL, FALLBACK_MODEL];
  let lastError: unknown;

  for (let mIdx = 0; mIdx < modelsToTry.length; mIdx++) {
    const model = modelsToTry[mIdx];
    // Fail over quickly from PRIMARY_MODEL on 503 spikes so uploads stay fast
    const maxAttempts = mIdx === 0 ? 1 : 2;

    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      try {
        const config = { ...(params.config || {}) };
        if (model === FALLBACK_MODEL) {
          // gemini-3.5-flash-lite works best with default/minimal thinking
          delete config.thinkingConfig;
        }
        return await ai.models.generateContent({
          model,
          contents: params.contents,
          config,
        });
      } catch (err: any) {
        lastError = err;
        const msg = String(err?.message || '');
        if (
          msg.includes('API_KEY_INVALID') ||
          msg.includes('PERMISSION_DENIED') ||
          (msg.includes('400') && !msg.includes('503') && !msg.includes('UNAVAILABLE'))
        ) {
          throw err;
        }
        if (attempt < maxAttempts - 1) {
          const delayMs = 700 * (attempt + 1) + Math.floor(Math.random() * 300);
          await new Promise((r) => setTimeout(r, delayMs));
        }
      }
    }
  }
  throw lastError;
}

function extractReadableMessage(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed);
      if (typeof parsed?.error?.message === 'string') return parsed.error.message;
      if (typeof parsed?.message === 'string') return parsed.message;
    } catch {
      // ignore parse failure
    }
  }
  return trimmed;
}

// Note: Never return HTTP 403, 502, 503, or 504 from /api/* because the
// reverse proxy intercepts those status codes and replaces the JSON body
// with an HTML error/warmup page. Use 400 / 429 / 500 with JSON payloads instead.
function formatApiError(err: any): { status: number; message: string; retryable?: boolean } {
  const rawMsg = String(err?.message || 'Unexpected AI service error');
  const msg = extractReadableMessage(rawMsg);

  if (
    rawMsg.includes('API_KEY_INVALID') ||
    rawMsg.includes('PERMISSION_DENIED') ||
    rawMsg.includes('GEMINI_API_KEY')
  ) {
    return {
      status: 400,
      message: 'Gemini API key is missing or invalid. Please check your API key in the Settings > Secrets panel.',
    };
  }
  if (rawMsg.includes('RESOURCE_EXHAUSTED') || rawMsg.includes('429')) {
    return {
      status: 429,
      message: 'AI rate limit reached. Please wait a few seconds and try again.',
      retryable: true,
    };
  }
  if (rawMsg.includes('503') || rawMsg.includes('UNAVAILABLE') || msg.toLowerCase().includes('high demand')) {
    return {
      status: 429,
      message: 'The AI service is experiencing temporary high demand. Please click again in a few seconds.',
      retryable: true,
    };
  }
  return { status: 500, message: msg };
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 25 * 1024 * 1024 }, // 25MB max upload
});

const app = express();
app.use(express.json({ limit: '15mb' }));

// Health endpoint
app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

// 1. Parse uploaded file (PDF, DOCX, TXT, Image) or pasted syllabus/material text
app.post('/api/syllabus/parse', upload.single('file'), async (req, res) => {
  try {
    const ai = getAiClient();
    const rawText = typeof req.body.text === 'string' ? req.body.text.trim() : '';
    const examPattern = typeof req.body.examPattern === 'string' ? req.body.examPattern.trim() : '';
    const language = req.body.language === 'hi' ? 'hi' : 'en';
    const existingTitlesRaw = typeof req.body.existingTitles === 'string' ? req.body.existingTitles : '[]';
    let existingTitles: string[] = [];
    try {
      const parsed = JSON.parse(existingTitlesRaw);
      if (Array.isArray(parsed)) existingTitles = parsed.slice(0, 200).map(String);
    } catch {
      existingTitles = [];
    }

    const file = req.file;
    if (!rawText && !file) {
      return res.status(400).json({ error: 'Please paste syllabus text or upload a file (PDF, DOCX, TXT, or image).' });
    }

    const parts: any[] = [];
    let fileType: 'text' | 'pdf' | 'docx' | 'image' = 'text';
    let sourceLabel = 'Pasted syllabus & notes';
    let extractedTextForLog = rawText;

    if (file) {
      sourceLabel = `Uploaded: ${file.originalname}`.slice(0, 155);
      const ext = path.extname(file.originalname).toLowerCase();
      const mime = (file.mimetype || '').toLowerCase();

      if (ext === '.doc') {
        return res.status(400).json({
          error: 'Legacy .doc files are not supported directly. Please save/export your notes as .docx or .pdf and upload again.',
        });
      }

      if (ext === '.docx' || mime === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document') {
        fileType = 'docx';
        let docxText = '';
        try {
          const result = await mammoth.extractRawText({ buffer: file.buffer });
          docxText = (result.value || '').trim();
        } catch {
          return res.status(400).json({
            error: 'Could not read this DOCX file (it may be password-protected or corrupted). Please re-save it as PDF or TXT and try again.',
          });
        }
        if (!docxText && !rawText) {
          return res.status(400).json({
            error: 'No readable text was found in this DOCX file. If it contains scanned images, please save it as a PDF or upload screenshots.',
          });
        }
        extractedTextForLog = [rawText, docxText].filter(Boolean).join('\n\n');
        parts.push({ text: `Extracted DOCX content (${file.originalname}):\n${docxText.slice(0, 60000)}` });
      } else if (
        ['.txt', '.md', '.csv', '.json'].includes(ext) ||
        mime.startsWith('text/') ||
        mime === 'application/json'
      ) {
        fileType = 'text';
        const txtContent = file.buffer.toString('utf-8').trim();
        if (!txtContent && !rawText) {
          return res.status(400).json({
            error: 'The uploaded text file is empty. Please upload a file containing your syllabus or study notes.',
          });
        }
        extractedTextForLog = [rawText, txtContent].filter(Boolean).join('\n\n');
        parts.push({ text: `Uploaded text file (${file.originalname}):\n${txtContent.slice(0, 60000)}` });
      } else if (ext === '.pdf' || mime === 'application/pdf') {
        fileType = 'pdf';
        if (file.buffer.length > 18 * 1024 * 1024) {
          return res.status(400).json({
            error: 'This PDF is larger than 18 MB. Please compress it or split it into smaller chapters before uploading.',
          });
        }
        parts.push({
          inlineData: {
            mimeType: 'application/pdf',
            data: file.buffer.toString('base64'),
          },
        });
        if (!extractedTextForLog) {
          extractedTextForLog = `PDF document: ${file.originalname}`;
        }
      } else if (
        mime.startsWith('image/') ||
        ['.png', '.jpg', '.jpeg', '.webp', '.gif', '.heic', '.heif'].includes(ext)
      ) {
        fileType = 'image';
        const safeMime = mime.startsWith('image/')
          ? mime
          : ext === '.png'
          ? 'image/png'
          : ext === '.webp'
          ? 'image/webp'
          : ext === '.gif'
          ? 'image/gif'
          : ext === '.heic' || ext === '.heif'
          ? 'image/heic'
          : 'image/jpeg';
        parts.push({
          inlineData: {
            mimeType: safeMime,
            data: file.buffer.toString('base64'),
          },
        });
        if (!extractedTextForLog) {
          extractedTextForLog = `Image study material: ${file.originalname}`;
        }
      } else {
        return res.status(400).json({
          error: 'Unsupported file format. Please upload PDF, DOCX, TXT, MD, CSV, PNG, JPG, or WEBP.',
        });
      }
    }

    if (rawText) {
      parts.push({ text: `User pasted syllabus / notes:\n${rawText.slice(0, 60000)}` });
    }

    const langInstruction =
      language === 'hi'
        ? 'Write topic summaries, keyPoints, and notes in clear Hindi (Devanagari) while keeping standard UGC NET academic terminology clear (bilingual terms where helpful).'
        : 'Write topic summaries, keyPoints, and notes in clear, exam-focused English.';

    parts.push({
      text: `You are an expert UGC NET academic planner and teacher. Carefully analyze ALL provided syllabus, notes, or study material above.
CRITICAL RULES:
1. Extract 100% of every unit, topic, and subtopic mentioned. DO NOT omit or skip any unit or topic from the input.
2. Group subtopics logically into 6 to 28 studyable topics (each 30–120 minutes) so the student can study and check them off daily without being overwhelmed.
3. Avoid duplicating topics already present in this existing list: ${JSON.stringify(existingTitles.slice(0, 120))}. If the material contains extra study notes for an existing topic, include or extract the new details clearly.
4. Assign realistic, differentiated UGC NET weightage (1 to 10, where 9–10 = very high exam frequency / major chapter, 6–8 = moderate-high, 3–5 = standard/supporting), difficulty ("easy" | "medium" | "hard"), and estimatedMinutes (20 to 180) proportional to importance and depth.
5. For every topic, provide:
   - paper (e.g., "Paper 1" or "Paper 2")
   - unit (e.g., "Unit 1: Teaching Aptitude")
   - title (concise topic title, max 160 chars)
   - subtopics (array of concise subtopic strings, max 10 items)
   - summary (crisp 2-sentence exam-focused overview)
   - keyPoints (3-4 crisp high-yield UGC NET exam points)
   - notes (concise 350–750 char study notes preserving actual definitions, concepts, formulas, examples, thinkers, and facts directly from the uploaded material)
6. If the input mentions exam pattern details (papers, question count, marks, duration, units), summarize it in detectedExamPattern; otherwise return "".
7. Return understandingSummary: a clear, friendly 1-2 sentence confirmation of what you read and understood from this file (e.g., subject, units/chapters found, and how they were divided by weightage across the student's remaining days).
8. Also return materialExcerpt: a faithful 1000–2500 character digest preserving key definitions, facts, frameworks, and concepts from the uploaded material so the built-in teacher can teach directly from it later.
${examPattern ? `Known exam pattern context: ${examPattern}` : ''}
${langInstruction}`,
    });

    const response = await generateWithFallback(ai, {
      contents: { parts },
      config: {
        maxOutputTokens: 8192,
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            understandingSummary: { type: Type.STRING },
            detectedExamPattern: { type: Type.STRING },
            materialExcerpt: { type: Type.STRING },
            topics: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  paper: { type: Type.STRING },
                  unit: { type: Type.STRING },
                  title: { type: Type.STRING },
                  subtopics: { type: Type.ARRAY, items: { type: Type.STRING } },
                  weightage: { type: Type.NUMBER },
                  difficulty: { type: Type.STRING },
                  estimatedMinutes: { type: Type.NUMBER },
                  summary: { type: Type.STRING },
                  keyPoints: { type: Type.ARRAY, items: { type: Type.STRING } },
                  notes: { type: Type.STRING },
                },
                required: [
                  'paper',
                  'unit',
                  'title',
                  'subtopics',
                  'weightage',
                  'difficulty',
                  'estimatedMinutes',
                  'summary',
                  'keyPoints',
                  'notes',
                ],
              },
            },
          },
          required: ['understandingSummary', 'detectedExamPattern', 'materialExcerpt', 'topics'],
        },
      },
    });

    const parsed = parseJsonModelText(response.text);
    const topics = Array.isArray(parsed.topics) ? parsed.topics : [];

    // Keep rich material text (direct extracted text if longer, combined with AI digest)
    const aiDigest = typeof parsed.materialExcerpt === 'string' ? parsed.materialExcerpt.trim() : '';
    const combinedExcerpt =
      extractedTextForLog.length > aiDigest.length + 200
        ? `${aiDigest ? aiDigest + '\n\n---\n' : ''}${extractedTextForLog}`.slice(0, 22000)
        : (aiDigest || extractedTextForLog).slice(0, 22000);

    return res.json({
      sourceLabel,
      fileType,
      understandingSummary:
        typeof parsed.understandingSummary === 'string' && parsed.understandingSummary.trim()
          ? parsed.understandingSummary.trim().slice(0, 600)
          : `Analyzed ${file ? file.originalname : 'your material'} and created ${topics.length} daily study task(s).`,
      detectedExamPattern: typeof parsed.detectedExamPattern === 'string' ? parsed.detectedExamPattern : '',
      materialExcerpt: combinedExcerpt,
      topics: topics.map((t: any) => ({
        paper: String(t.paper || 'Paper 1').slice(0, 60),
        unit: String(t.unit || 'General Unit').slice(0, 155),
        title: String(t.title || 'Untitled Topic').slice(0, 195),
        subtopics: Array.isArray(t.subtopics)
          ? t.subtopics.slice(0, 18).map((s: any) => String(s).slice(0, 280))
          : [],
        weightage: Math.min(10, Math.max(1, Math.round(Number(t.weightage) || 5))),
        difficulty: ['easy', 'medium', 'hard'].includes(t.difficulty) ? t.difficulty : 'medium',
        estimatedMinutes: Math.min(300, Math.max(15, Math.round(Number(t.estimatedMinutes) || 45))),
        summary: String(t.summary || '').slice(0, 1900),
        keyPoints: Array.isArray(t.keyPoints)
          ? t.keyPoints.slice(0, 10).map((k: any) => String(k).slice(0, 280))
          : [],
        notes: String(t.notes || '').slice(0, 7500),
      })),
    });
  } catch (err: any) {
    console.error('/api/syllabus/parse error:', err);
    const { status, message, retryable } = formatApiError(err);
    return res.status(status).json({ error: message, retryable: Boolean(retryable) });
  }
});

// 2. Context-aware Study Assistant Chat (understands pattern, syllabus, progress; can update plan & add material)
app.post('/api/chat', async (req, res) => {
  try {
    const ai = getAiClient();
    const { message, history = [], profile, topics = [], materials = [], language = 'en' } = req.body || {};

    if (!message || typeof message !== 'string' || !message.trim()) {
      return res.status(400).json({ error: 'Message cannot be empty.' });
    }

    const totalTopics = Array.isArray(topics) ? topics.length : 0;
    const completedTopics = Array.isArray(topics) ? topics.filter((t: any) => t.completed) : [];
    const weakTopics = Array.isArray(topics) ? topics.filter((t: any) => t.needsRevision) : [];
    const syllabusOutline = Array.isArray(topics)
      ? topics
          .slice(0, 140)
          .map(
            (t: any) =>
              `- [${t.completed ? 'DONE' : 'PENDING'}${t.needsRevision ? ', WEAK' : ''}] (${t.scheduledDate || 'Unscheduled'}) ${t.paper} > ${t.unit} > ${t.title} [${t.difficulty}, wt:${t.weightage}, ${t.estimatedMinutes}m]`
          )
          .join('\n')
      : 'No topics yet.';

    const materialContext = Array.isArray(materials)
      ? materials
          .slice(0, 8)
          .map((m: any) => `[${m.title}]: ${String(m.contentExcerpt || '').slice(0, 1000)}`)
          .join('\n')
      : '';

    const recentHistory = Array.isArray(history)
      ? history
          .slice(-10)
          .map((h: any) => `${h.role === 'user' ? 'Student' : 'Assistant'}: ${String(h.content || '').slice(0, 1200)}`)
          .join('\n')
      : '';

    const systemInstruction = `You are the UGC NET Smart Study Planner AI Tutor & Strategist.
You ALWAYS know the student's current exam setup, exam pattern, syllabus, notes, and study progress.
Reply in ${language === 'hi' ? 'Hindi (Devanagari) unless the student specifically asks in English' : 'English unless the student writes in Hindi, in which case reply in Hindi'}.

STUDENT CONTEXT:
- Exam: ${profile?.examName || 'UGC NET'}
- Exam Date: ${profile?.examDate || 'Not set'} (Today: ${new Date().toISOString().slice(0, 10)})
- Daily Study Hours: ${profile?.dailyHours || 4} hours/day
- Off Days (0=Sun..6=Sat): ${JSON.stringify(profile?.offDays || [])}
- Reserved Revision/Mock Days: ${profile?.revisionDays ?? 6}
- Exam Pattern Memory: ${profile?.examPatternSummary || 'Not specified yet (Default UGC NET: Paper 1 - 50 Qs / 100 Marks, Paper 2 - 100 Qs / 200 Marks, 3 hours, no negative marking)'}
- Progress: ${completedTopics.length}/${totalTopics} topics completed (${totalTopics ? Math.round((completedTopics.length / totalTopics) * 100) : 0}%), Streak: ${profile?.streakCount || 0} days
- Weak / Needs Revision Topics: ${weakTopics.map((t: any) => t.title).join(', ') || 'None marked yet'}

CURRENT SYLLABUS & SCHEDULE:
${syllabusOutline}

STUDY MATERIAL EXCERPTS:
${materialContext || 'No uploaded notes yet.'}

CAPABILITIES VIA STRUCTURED OUTPUT:
1. If the student shares exam pattern details (papers, marks, questions, units, timing, negative marking), merge and save them in "updatedExamPattern".
2. If the student shares new syllabus units, topics, or study material in chat, extract them into "newTopics" so the app adds them to the schedule WITHOUT losing existing progress!
3. If the student shares extra notes for an existing topic, include them in "topicNoteUpdates".
4. If the student asks to change daily study hours, exam date, or redistribute/rebalance their schedule, populate "scheduleUpdates".
5. If the student asks a doubt or asks to explain a topic, give a crystal-clear, structured UGC NET exam-oriented explanation with examples and key takeaways in "reply".
6. Keep "actionSummary" empty ("") if no plan/pattern/syllabus changes were made; otherwise summarize the exact change in 1 short sentence.`;

    const prompt = `${recentHistory ? `RECENT CONVERSATION:\n${recentHistory}\n\n` : ''}STUDENT MESSAGE:\n${message.slice(0, 10000)}`;

    const response = await generateWithFallback(ai, {
      contents: prompt,
      config: {
        systemInstruction,
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            reply: { type: Type.STRING },
            actionSummary: { type: Type.STRING },
            updatedExamPattern: { type: Type.STRING },
            scheduleUpdates: {
              type: Type.OBJECT,
              properties: {
                dailyHours: { type: Type.NUMBER },
                examDate: { type: Type.STRING },
                redistribute: { type: Type.BOOLEAN },
              },
            },
            newTopics: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  paper: { type: Type.STRING },
                  unit: { type: Type.STRING },
                  title: { type: Type.STRING },
                  subtopics: { type: Type.ARRAY, items: { type: Type.STRING } },
                  weightage: { type: Type.NUMBER },
                  difficulty: { type: Type.STRING },
                  estimatedMinutes: { type: Type.NUMBER },
                  summary: { type: Type.STRING },
                  keyPoints: { type: Type.ARRAY, items: { type: Type.STRING } },
                  notes: { type: Type.STRING },
                },
                required: [
                  'paper',
                  'unit',
                  'title',
                  'subtopics',
                  'weightage',
                  'difficulty',
                  'estimatedMinutes',
                  'summary',
                  'keyPoints',
                  'notes',
                ],
              },
            },
            topicNoteUpdates: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  topicTitle: { type: Type.STRING },
                  extraNotes: { type: Type.STRING },
                },
                required: ['topicTitle', 'extraNotes'],
              },
            },
          },
          required: ['reply', 'actionSummary', 'updatedExamPattern', 'newTopics', 'topicNoteUpdates'],
        },
      },
    });

    const parsed = parseJsonModelText(response.text);
    return res.json({
      reply: String(parsed.reply || 'I have reviewed your request.').slice(0, 11500),
      actionSummary: String(parsed.actionSummary || '').slice(0, 380),
      updatedExamPattern: String(parsed.updatedExamPattern || '').slice(0, 3900),
      scheduleUpdates: parsed.scheduleUpdates || null,
      newTopics: Array.isArray(parsed.newTopics)
        ? parsed.newTopics.map((t: any) => ({
            paper: String(t.paper || 'Paper 1').slice(0, 60),
            unit: String(t.unit || 'General Unit').slice(0, 155),
            title: String(t.title || 'Untitled Topic').slice(0, 195),
            subtopics: Array.isArray(t.subtopics)
              ? t.subtopics.slice(0, 18).map((s: any) => String(s).slice(0, 280))
              : [],
            weightage: Math.min(10, Math.max(1, Math.round(Number(t.weightage) || 5))),
            difficulty: ['easy', 'medium', 'hard'].includes(t.difficulty) ? t.difficulty : 'medium',
            estimatedMinutes: Math.min(300, Math.max(15, Math.round(Number(t.estimatedMinutes) || 45))),
            summary: String(t.summary || '').slice(0, 1900),
            keyPoints: Array.isArray(t.keyPoints)
              ? t.keyPoints.slice(0, 10).map((k: any) => String(k).slice(0, 280))
              : [],
            notes: String(t.notes || '').slice(0, 7500),
          }))
        : [],
      topicNoteUpdates: Array.isArray(parsed.topicNoteUpdates) ? parsed.topicNoteUpdates : [],
    });
  } catch (err: any) {
    console.error('/api/chat error:', err);
    const { status, message, retryable } = formatApiError(err);
    return res.status(status).json({ error: message, retryable: Boolean(retryable) });
  }
});

// 3. Generate UGC NET Style Practice MCQs or Weekly Mock Test
app.post('/api/practice/generate', async (req, res) => {
  try {
    const ai = getAiClient();
    const {
      quizType = 'daily',
      topics = [],
      examPattern = '',
      language = 'en',
      questionCount,
    } = req.body || {};

    const isMock = quizType === 'weekly_mock';
    const targetCount = Math.min(25, Math.max(5, Number(questionCount) || (isMock ? 15 : 8)));

    const topicDigest = Array.isArray(topics)
      ? topics
          .slice(0, 25)
          .map(
            (t: any) =>
              `- ${t.paper} | ${t.unit} | ${t.title}: ${String(t.summary || '').slice(0, 200)} | Key points: ${(t.keyPoints || []).slice(0, 3).join('; ')}`
          )
          .join('\n')
      : '';

    const prompt = `Generate a ${isMock ? 'UGC NET Weekly Mock Test' : 'UGC NET Daily Topic Practice MCQ Set'} with exactly ${targetCount} questions.

LANGUAGE: ${language === 'hi' ? 'Hindi (Devanagari script) with standard English academic terms in brackets where helpful.' : 'English'}
EXAM PATTERN: ${examPattern || 'NTA UGC NET (Objective MCQs, 2 marks each, no negative marking, mix of conceptual, Statement I/II, Assertion-Reason, and Match-the-Following formats)'}

TOPICS TO COVER:
${topicDigest || 'UGC NET Paper 1 core topics: Teaching Aptitude, Research Aptitude, Logical Reasoning, ICT, Higher Education System.'}

QUALITY RULES:
1. Mimic authentic NTA UGC NET question styles: include conceptual MCQs, Statement I & Statement II evaluation, Assertion (A) & Reason (R), and analytical questions.
2. Each question MUST have exactly 4 distinct options and a single correctIndex (0, 1, 2, or 3).
3. Provide a clear, concise explanation for why the correct option is right so the student learns from mistakes.
4. Tag each question with its matching topicTitle.`;

    const response = await generateWithFallback(ai, {
      contents: prompt,
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING },
            durationMinutes: { type: Type.NUMBER },
            questions: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  question: { type: Type.STRING },
                  options: { type: Type.ARRAY, items: { type: Type.STRING } },
                  correctIndex: { type: Type.NUMBER },
                  explanation: { type: Type.STRING },
                  topicTitle: { type: Type.STRING },
                },
                required: ['question', 'options', 'correctIndex', 'explanation', 'topicTitle'],
              },
            },
          },
          required: ['title', 'durationMinutes', 'questions'],
        },
      },
    });

    const parsed = parseJsonModelText(response.text);
    const questions = Array.isArray(parsed.questions)
      ? parsed.questions.slice(0, 25).map((q: any) => ({
          question: String(q.question || '').slice(0, 950),
          options: Array.isArray(q.options)
            ? q.options.slice(0, 4).map((o: any) => String(o).slice(0, 300))
            : ['Option A', 'Option B', 'Option C', 'Option D'],
          correctIndex: Math.min(3, Math.max(0, Math.round(Number(q.correctIndex) || 0))),
          explanation: String(q.explanation || '').slice(0, 900),
          topicTitle: String(q.topicTitle || 'UGC NET').slice(0, 180),
          selectedIndex: -1,
        }))
      : [];

    return res.json({
      title: String(parsed.title || (isMock ? 'UGC NET Weekly Mock Test' : 'Daily Practice MCQs')).slice(0, 190),
      durationMinutes: Math.min(180, Math.max(5, Math.round(Number(parsed.durationMinutes) || (isMock ? 25 : 12)))),
      questions,
    });
  } catch (err: any) {
    console.error('/api/practice/generate error:', err);
    const { status, message, retryable } = formatApiError(err);
    return res.status(status).json({ error: message, retryable: Boolean(retryable) });
  }
});

// 4. Enrich a single topic with exam-focused study notes & key points
app.post('/api/topics/enrich', async (req, res) => {
  try {
    const ai = getAiClient();
    const { topic, examPattern = '', language = 'en' } = req.body || {};
    if (!topic?.title) {
      return res.status(400).json({ error: 'Topic title is required.' });
    }

    const prompt = `Create concise, high-yield UGC NET exam study notes for this topic:
Paper: ${topic.paper || 'Paper 1'}
Unit: ${topic.unit || ''}
Topic: ${topic.title}
Subtopics: ${Array.isArray(topic.subtopics) ? topic.subtopics.join(', ') : ''}
Existing notes: ${String(topic.notes || '').slice(0, 1500)}
Exam pattern: ${examPattern}

Write in ${language === 'hi' ? 'Hindi (Devanagari) with clear English academic keywords where needed' : 'clear, structured English'}.
Provide:
- summary: crisp 2-3 sentence exam-focused summary
- keyPoints: 5 high-yield UGC NET bullet points (facts, thinkers, formulas, PYQ traps)
- notes: structured study guide (definitions, classifications, mnemonics, quick revision table/points, max 4000 chars).`;

    const response = await generateWithFallback(ai, {
      contents: prompt,
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            summary: { type: Type.STRING },
            keyPoints: { type: Type.ARRAY, items: { type: Type.STRING } },
            notes: { type: Type.STRING },
          },
          required: ['summary', 'keyPoints', 'notes'],
        },
      },
    });

    const parsed = parseJsonModelText(response.text);
    return res.json({
      summary: String(parsed.summary || '').slice(0, 1900),
      keyPoints: Array.isArray(parsed.keyPoints)
        ? parsed.keyPoints.slice(0, 10).map((k: any) => String(k).slice(0, 280))
        : [],
      notes: String(parsed.notes || '').slice(0, 7500),
    });
  } catch (err: any) {
    console.error('/api/topics/enrich error:', err);
    const { status, message, retryable } = formatApiError(err);
    return res.status(status).json({ error: message, retryable: Boolean(retryable) });
  }
});

// 5. Teach a specific topic step-by-step directly from the student's uploaded/given material
app.post('/api/topics/teach', async (req, res) => {
  try {
    const ai = getAiClient();
    const { topic, materials = [], examPattern = '', language = 'en' } = req.body || {};
    if (!topic?.title) {
      return res.status(400).json({ error: 'Topic details are required to start a lesson.' });
    }

    // Prioritize uploaded materials matching this topic's sourceLabel or title/unit keywords
    const sourceHint = String(topic.sourceLabel || '').toLowerCase();
    const keywordTokens = `${topic.title} ${topic.unit} ${(topic.subtopics || []).join(' ')}`
      .toLowerCase()
      .split(/[^a-z0-9\u0900-\u097f]+/)
      .filter((w) => w.length >= 4)
      .slice(0, 12);

    const scoredMaterials = Array.isArray(materials)
      ? materials
          .map((m: any) => {
            const titleLower = String(m.title || '').toLowerCase();
            const excerptLower = String(m.contentExcerpt || '').toLowerCase();
            let score = 0;
            if (sourceHint && titleLower && sourceHint.includes(titleLower)) score += 10;
            for (const kw of keywordTokens) {
              if (titleLower.includes(kw)) score += 3;
              if (excerptLower.includes(kw)) score += 1;
            }
            return { m, score };
          })
          .sort((a, b) => b.score - a.score)
          .slice(0, 4)
      : [];

    const groundedMaterialText = scoredMaterials
      .map(
        ({ m }) =>
          `[Source: ${String(m.title || 'Uploaded Material')}]\n${String(m.contentExcerpt || '').slice(0, 5500)}`
      )
      .join('\n\n');

    const langInstruction =
      language === 'hi'
        ? 'Teach the entire lesson in clear, natural Hindi (Devanagari) with standard UGC NET English technical terms in brackets where helpful.'
        : 'Teach the entire lesson in clear, engaging, easy-to-grasp English tailored for UGC NET aspirants.';

    const prompt = `You are a master UGC NET teacher conducting a focused 1-on-1 lesson for a student.
Your job is to ACTUALLY TEACH the topic below step-by-step so the student completely understands every concept, grounded FIRST AND FOREMOST in the student's own given/uploaded study material.

TOPIC TO TEACH:
- Paper: ${topic.paper || 'Paper 1'}
- Unit: ${topic.unit || ''}
- Topic Title: ${topic.title}
- Subtopics: ${Array.isArray(topic.subtopics) ? topic.subtopics.join(', ') : 'None listed'}
- Exam Weightage: ${topic.weightage || 5}/10 | Difficulty: ${topic.difficulty || 'medium'} | Allocated Study Time: ${topic.estimatedMinutes || 45} mins
- Topic Summary: ${String(topic.summary || '')}
- Existing Key Points: ${Array.isArray(topic.keyPoints) ? topic.keyPoints.join(' | ') : ''}
- Matched Topic Material / Notes: ${String(topic.notes || '').slice(0, 5000)}
- Source Label: ${String(topic.sourceLabel || 'Given syllabus')}

STUDENT'S UPLOADED / GIVEN STUDY MATERIAL CONTEXT:
${groundedMaterialText || 'No separate uploaded document excerpt; teach thoroughly from the topic notes and standard UGC NET syllabus coverage.'}

EXAM PATTERN CONTEXT:
${examPattern || 'NTA UGC NET objective MCQs (conceptual, Statement I/II, Assertion-Reason, Match-the-Following).'}

TEACHING REQUIREMENTS:
1. ${langInstruction}
2. sourceGroundedNote: 1 crisp sentence stating which uploaded/given material this lesson is drawn from (e.g. referencing the source label or uploaded file name).
3. simpleIntroduction: A warm, crystal-clear 2-3 sentence intuitive opening explaining what this topic is about and WHY it matters for UGC NET (mentioning its weightage).
4. sections: Break the topic into 3 to 5 progressive, well-structured teaching steps covering ALL subtopics from the given material. For each step provide:
   - heading: clear concept heading
   - explanation: thorough teacher-style explanation (definitions, mechanisms, classifications, thinkers, formulas—do not just list keywords, genuinely explain how it works!)
   - example: a concrete real-world or UGC NET classroom/exam example illustrating the concept
   - memoryTip: a short mnemonic, rule of thumb, or one-line recall hook
5. examTraps: 3 to 4 common NTA UGC NET exam traps, Assertion-Reason twists, or frequently confused pairs for this topic.
6. quickCheck: 2 to 3 quick UGC NET-style comprehension MCQs based directly on what you just taught (each with 4 distinct options, correctIndex 0-3, and concise explanation).`;

    const response = await generateWithFallback(ai, {
      contents: prompt,
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            lessonTitle: { type: Type.STRING },
            sourceGroundedNote: { type: Type.STRING },
            simpleIntroduction: { type: Type.STRING },
            sections: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  heading: { type: Type.STRING },
                  explanation: { type: Type.STRING },
                  example: { type: Type.STRING },
                  memoryTip: { type: Type.STRING },
                },
                required: ['heading', 'explanation', 'example', 'memoryTip'],
              },
            },
            examTraps: { type: Type.ARRAY, items: { type: Type.STRING } },
            quickCheck: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  question: { type: Type.STRING },
                  options: { type: Type.ARRAY, items: { type: Type.STRING } },
                  correctIndex: { type: Type.NUMBER },
                  explanation: { type: Type.STRING },
                },
                required: ['question', 'options', 'correctIndex', 'explanation'],
              },
            },
          },
          required: [
            'lessonTitle',
            'sourceGroundedNote',
            'simpleIntroduction',
            'sections',
            'examTraps',
            'quickCheck',
          ],
        },
      },
    });

    const parsed = parseJsonModelText(response.text);
    const sections = Array.isArray(parsed.sections)
      ? parsed.sections.slice(0, 6).map((s: any) => ({
          heading: String(s.heading || 'Key Concept').slice(0, 180),
          explanation: String(s.explanation || '').slice(0, 2600),
          example: String(s.example || '').slice(0, 900),
          memoryTip: String(s.memoryTip || '').slice(0, 450),
        }))
      : [];

    const quickCheck = Array.isArray(parsed.quickCheck)
      ? parsed.quickCheck.slice(0, 4).map((q: any) => ({
          question: String(q.question || '').slice(0, 700),
          options: Array.isArray(q.options)
            ? q.options.slice(0, 4).map((o: any) => String(o).slice(0, 260))
            : ['Option A', 'Option B', 'Option C', 'Option D'],
          correctIndex: Math.min(3, Math.max(0, Math.round(Number(q.correctIndex) || 0))),
          explanation: String(q.explanation || '').slice(0, 700),
        }))
      : [];

    return res.json({
      topicId: String(topic.id || ''),
      language: language === 'hi' ? 'hi' : 'en',
      lessonTitle: String(parsed.lessonTitle || topic.title).slice(0, 200),
      sourceGroundedNote: String(
        parsed.sourceGroundedNote ||
          (topic.sourceLabel ? `Grounded in ${topic.sourceLabel}` : 'Based on your syllabus & study notes')
      ).slice(0, 320),
      simpleIntroduction: String(parsed.simpleIntroduction || '').slice(0, 1200),
      sections,
      examTraps: Array.isArray(parsed.examTraps)
        ? parsed.examTraps.slice(0, 6).map((tr: any) => String(tr).slice(0, 400))
        : [],
      quickCheck,
      generatedAt: Date.now(),
    });
  } catch (err: any) {
    console.error('/api/topics/teach error:', err);
    const { status, message, retryable } = formatApiError(err);
    return res.status(status).json({ error: message, retryable: Boolean(retryable) });
  }
});

// 6. Answer an in-lesson student doubt grounded in the active topic & uploaded material
app.post('/api/topics/teach/doubt', async (req, res) => {
  try {
    const ai = getAiClient();
    const { topic, lessonSummary = '', materials = [], question = '', language = 'en' } = req.body || {};
    if (!question || typeof question !== 'string' || !question.trim()) {
      return res.status(400).json({ error: 'Please enter a question to ask your teacher.' });
    }

    const materialContext = Array.isArray(materials)
      ? materials
          .slice(0, 3)
          .map((m: any) => `[${m.title}]: ${String(m.contentExcerpt || '').slice(0, 2500)}`)
          .join('\n')
      : '';

    const prompt = `You are a patient UGC NET teacher currently teaching "${topic?.title || 'this topic'}" (${topic?.unit || ''}).
Reply in ${language === 'hi' ? 'clear Hindi (Devanagari) with helpful English terms in brackets' : 'clear, friendly English'}.

TOPIC NOTES: ${String(topic?.notes || '').slice(0, 3000)}
LESSON CONTEXT: ${String(lessonSummary).slice(0, 2000)}
UPLOADED MATERIAL: ${materialContext || 'None'}

STUDENT DOUBT:
${question.trim().slice(0, 1200)}

Give a clear, direct, teacher-style explanation with a simple example and a quick UGC NET takeaway (keep it crisp and easy to read).`;

    const response = await generateWithFallback(ai, {
      contents: prompt,
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      },
    });

    return res.json({
      answer: String(response.text || 'I could not generate an answer right now.').trim().slice(0, 5000),
    });
  } catch (err: any) {
    console.error('/api/topics/teach/doubt error:', err);
    const { status, message, retryable } = formatApiError(err);
    return res.status(status).json({ error: message, retryable: Boolean(retryable) });
  }
});

// Ensure unknown /api/* routes always return JSON (never Vite/SPA index.html)
app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'API endpoint not found.' });
});

// Express JSON error handler for Multer/body-parser/route errors on /api/*
app.use((err: any, req: express.Request, res: express.Response, next: express.NextFunction) => {
  if (!req.path.startsWith('/api')) {
    return next(err);
  }
  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(413).json({
        error: 'The uploaded file is too large (max 25 MB). Please compress it or paste the syllabus text directly.',
      });
    }
    return res.status(400).json({ error: `File upload error: ${err.message}` });
  }
  if (err?.type === 'entity.too.large' || err?.status === 413) {
    return res.status(413).json({
      error: 'Request payload is too large. Please try uploading a smaller file or shorter text.',
    });
  }
  console.error('Unhandled /api error:', err);
  const { status, message } = formatApiError(err);
  return res.status(status).json({ error: message });
});

// Mount Vite middleware in development, static dist in production
async function startServer() {
  const portArgIdx = process.argv.indexOf('--port');
  const cliPort = portArgIdx !== -1 ? Number(process.argv[portArgIdx + 1]) : NaN;
  const PORT = Number.isFinite(cliPort) && cliPort > 0 ? cliPort : Number(process.env.PORT) || 3000;
  const isProd = process.env.NODE_ENV === 'production';

  const httpServer = http.createServer(app);

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const hmrDisabled = process.env.DISABLE_HMR === 'true';
    const vite = await createViteServer({
      plugins: hmrDisabled
        ? [
            {
              name: 'disable-hmr-websocket-when-disabled',
              enforce: 'post',
              transform(code, id) {
                if (id.includes('vite/dist/client/client.mjs')) {
                  return {
                    code: code
                      .replace(
                        'await wsTransport.connect(handlers);',
                        'return; /* HMR disabled via DISABLE_HMR */'
                      )
                      .replace(
                        'await wsTransport.disconnect();',
                        'return; /* HMR disabled via DISABLE_HMR */'
                      )
                      .replace(
                        'wsTransport.send(data);',
                        'return; /* HMR disabled via DISABLE_HMR */'
                      ),
                    map: null,
                  };
                }
                return null;
              },
            },
          ]
        : [],
      server: {
        middlewareMode: true,
        hmr: hmrDisabled ? false : { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`UGC NET Smart Study Planner running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
