import 'dotenv/config';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import express from 'express';
import { WebSocketServer, WebSocket } from 'ws';
import { GoogleGenAI, Modality, ThinkingLevel, Type, LiveServerMessage } from '@google/genai';
import { createServer as createViteServer } from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const FLASH_MODEL = 'gemini-4-hydrogen';
const FALLBACK_FLASH_MODEL = 'gemini-3.5-flash-lite';
const EMBEDDING_MODEL = 'gemini-embedding-2';
const LIVE_TRANSLATE_MODEL = 'gemini-4-live-translate';
const LIVE_VOICE_MODEL = 'gemini-4-live';

// Shared server-side Gemini client
const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

// Dedicated v1beta client for Live API (BidiGenerateContent)
const liveAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

function buildSystemInstruction(opts: {
  studentClass?: string;
  board?: string;
  language?: string;
  role: string;
}): string {
  const cls = opts.studentClass || 'Class 8';
  const board = opts.board || 'CBSE';
  const lang = opts.language || 'English';
  const langRule =
    lang === 'Hindi'
      ? 'Respond strictly in clear, natural Hindi written in Devanagari script (use standard NCERT/CBSE Hindi terms, keeping universally used symbols/formulas clear).'
      : lang === 'Hinglish'
      ? 'Respond in friendly, easy-to-understand Hinglish (natural Indian conversational Hindi written in Roman/Latin script mixed with clear English academic keywords, e.g., "Photosynthesis woh process hai jisme plants sunlight use karte hain").'
      : 'Respond in clear, simple, student-friendly Indian English.';

  return [
    `You are Student AI, a warm, encouraging personal teacher for Indian school students (${cls}, ${board} curriculum).`,
    `Role: ${opts.role}`,
    `Language requirement: ${langRule}`,
    `Notation rule: NEVER wrap formulas or chemical symbols in raw LaTeX dollar signs ($...$ or $$...$$). Always write clean, directly readable Unicode notation (e.g., CO₂, H₂O, O₂, C₆H₁₂O₆, x², √, ×, ÷, →, °, π, ≤, ≥).`,
    `Child Safety & Pedagogy: Keep all content strictly age-appropriate, safe, factual, educational, and encouraging for a ${cls} student. Never produce harmful, unsafe, or non-educational content. Break complex concepts down clearly with Indian real-life examples where helpful.`,
  ].join('\n');
}

function isDailyQuotaExhausted(msg: string): boolean {
  return (
    msg.includes('GenerateRequestsPerDay') ||
    msg.includes('requests per day limit exceeded') ||
    msg.includes('generate_content_free_tier_requests')
  );
}

async function withRetry<T>(fn: () => Promise<T>, maxRetries = 2): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err: unknown) {
      lastError = err;
      const msg = err instanceof Error ? err.message : String(err);
      // Do not waste time retrying a 24-hour daily quota exhaustion; fail over immediately.
      if (isDailyQuotaExhausted(msg)) {
        throw err;
      }
      const isTransient =
        msg.includes('429') ||
        msg.includes('500') ||
        msg.includes('502') ||
        msg.includes('503') ||
        msg.includes('504') ||
        msg.includes('INTERNAL') ||
        msg.includes('UNAVAILABLE') ||
        msg.includes('DEADLINE_EXCEEDED') ||
        msg.includes('RESOURCE_EXHAUSTED') ||
        msg.includes('fetch failed') ||
        msg.includes('ECONNRESET');
      if (!isTransient || attempt === maxRetries) {
        throw err;
      }
      await new Promise((r) => setTimeout(r, 600 * Math.pow(2, attempt)));
    }
  }
  throw lastError;
}

// Cooldown tracker so we don't repeatedly hit a daily-exhausted free model
let primaryModelCooldownUntil = 0;

async function generateWithFreeFlash(
  requestFactory: (model: string) => Promise<{ text?: string }>
): Promise<{ text?: string }> {
  if (Date.now() < primaryModelCooldownUntil) {
    return await withRetry(() => requestFactory(FALLBACK_FLASH_MODEL), 1);
  }
  try {
    return await withRetry(() => requestFactory(FLASH_MODEL), 1);
  } catch (primaryErr) {
    const msg = primaryErr instanceof Error ? primaryErr.message : String(primaryErr);
    if (isDailyQuotaExhausted(msg) || msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED')) {
      // Cool down primary model for 30 minutes and smoothly serve via free Flash Lite
      primaryModelCooldownUntil = Date.now() + 30 * 60 * 1000;
    }
    return await withRetry(() => requestFactory(FALLBACK_FLASH_MODEL), 1);
  }
}

function sendApiError(res: express.Response, err: unknown) {
  const msg = err instanceof Error ? err.message : String(err);
  if (!process.env.GEMINI_API_KEY) {
    return res.status(500).json({
      error: 'Gemini API key is not configured on the server. Please check Settings > Secrets.',
    });
  }
  if (msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED')) {
    return res.status(429).json({
      error: 'AI service is busy right now (rate limit reached). Please wait a few seconds and tap Retry.',
    });
  }
  if (msg.includes('403') || msg.includes('PERMISSION_DENIED') || msg.includes('API_KEY_INVALID')) {
    return res.status(403).json({
      error: 'Gemini API authentication failed. Please verify the API key in Settings > Secrets.',
    });
  }
  console.error('[Student AI Server Error]', msg);
  return res.status(500).json({
    error: 'Could not reach the AI teacher right now. Please check your connection and tap Retry.',
  });
}

function cosineSimilarity(a: number[], b: number[]): number {
  if (!a.length || a.length !== b.length) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom === 0 ? 0 : dot / denom;
}

const ALLOWED_DOC_MIMES = new Set([
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'text/plain',
]);

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '25mb' }));

  // Health check
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, model: FLASH_MODEL });
  });

  // 1. AI Personal Teacher (Multi-turn Chat)
  app.post('/api/chat', async (req, res) => {
    try {
      const { messages, mode = 'simple', studentClass, board, language } = req.body ?? {};
      if (!Array.isArray(messages) || messages.length === 0) {
        return res.status(400).json({ error: 'Please type a question first.' });
      }
      const depthRule =
        mode === 'detailed'
          ? 'Give a thorough, structured, step-by-step textbook-grade explanation with clear headings, bullet points, formulas/examples, and a short 2-line takeaway.'
          : 'Give a crisp, easy-to-remember simple answer with 1 relatable example in under 180 words.';

      const contents = messages.slice(-14).map((m: { role: string; text: string }) => ({
        role: m.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: String(m.text || '').slice(0, 4000) }],
      }));

      const response = await generateWithFreeFlash((model) =>
        ai.models.generateContent({
          model,
          contents,
          config: {
            systemInstruction: buildSystemInstruction({
              studentClass,
              board,
              language,
              role: `Personal AI Teacher. ${depthRule}`,
            }),
            ...(model === FLASH_MODEL ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } } : {}),
          },
        })
      );

      res.json({ reply: response.text ?? 'I could not generate an answer. Please try rephrasing your question.' });
    } catch (err) {
      sendApiError(res, err);
    }
  });

  // 2. AI Homework Scanner (Multimodal Vision + Strict Unreadable Guard)
  app.post('/api/homework', async (req, res) => {
    try {
      const { imageBase64, mimeType, note, studentClass, board, language } = req.body ?? {};
      if (!imageBase64 || typeof imageBase64 !== 'string') {
        return res.status(400).json({ error: 'Please capture or upload a homework photo first.' });
      }
      const cleanMime = typeof mimeType === 'string' && mimeType.startsWith('image/') ? mimeType : 'image/jpeg';

      const promptText = [
        'Inspect this student homework photo very carefully.',
        'STRICT RULE: If the image is blurry, too dark, heavily cropped, blank, or has unreadable handwriting/text where you cannot be certain of the question, you MUST set readable=false, leave solutionMarkdown empty, and write a polite, specific message in unreadableReason asking the student to upload a clearer photo. NEVER guess or invent a question or answer.',
        'If readable=true: identify the Subject (Math, Science, English, Hindi, or Social Science), the Topic, transcribe the exact questionText, and write a crystal-clear step-by-step solutionMarkdown suitable for the student.',
        note ? `Student note: ${String(note).slice(0, 500)}` : '',
      ]
        .filter(Boolean)
        .join('\n');

      const response = await generateWithFreeFlash((model) =>
        ai.models.generateContent({
          model,
          contents: {
            parts: [
              { inlineData: { data: imageBase64, mimeType: cleanMime } },
              { text: promptText },
            ],
          },
          config: {
            systemInstruction: buildSystemInstruction({
              studentClass,
              board,
              language,
              role: 'Homework Scanner & Step-by-Step Tutor. Strictly refuse blurry/unreadable photos without guessing.',
            }),
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                readable: { type: Type.BOOLEAN },
                unreadableReason: { type: Type.STRING },
                subject: { type: Type.STRING },
                topic: { type: Type.STRING },
                questionText: { type: Type.STRING },
                solutionMarkdown: { type: Type.STRING },
              },
              required: ['readable', 'unreadableReason', 'subject', 'topic', 'questionText', 'solutionMarkdown'],
            },
          },
        })
      );

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json(parsed);
    } catch (err) {
      sendApiError(res, err);
    }
  });

  // 3. AI Notes Maker (Structured 6-section exam notes)
  app.post('/api/notes', async (req, res) => {
    try {
      const { studentClass, board, subject, chapter, language, length = 'detailed' } = req.body ?? {};
      if (!subject || !chapter) {
        return res.status(400).json({ error: 'Please enter both Subject and Chapter Name.' });
      }
      const depthHint =
        length === 'short'
          ? 'Keep each section concise and rapid-revision oriented (3-4 definitions, 3 short Q&A, 2 long Q&A, 3 exam questions, 5 bullets).'
          : 'Make each section comprehensive and exam-ready (5-7 definitions, 5 short Q&A, 3 detailed long Q&A, 5 important CBSE/State board exam questions, 8 revision bullets).';

      const response = await generateWithFreeFlash((model) =>
        ai.models.generateContent({
          model,
          contents: `Create structured ${length} study notes for ${studentClass || 'Class 8'} (${board || 'CBSE'}), Subject: ${subject}, Chapter: ${chapter}. ${depthHint}`,
          config: {
            systemInstruction: buildSystemInstruction({
              studentClass,
              board,
              language,
              role: 'Expert Indian CBSE & State Board Notes Author.',
            }),
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING },
                summary: { type: Type.STRING },
                definitions: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      term: { type: Type.STRING },
                      meaning: { type: Type.STRING },
                    },
                    required: ['term', 'meaning'],
                  },
                },
                shortQA: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      question: { type: Type.STRING },
                      answer: { type: Type.STRING },
                    },
                    required: ['question', 'answer'],
                  },
                },
                longQA: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      question: { type: Type.STRING },
                      answer: { type: Type.STRING },
                    },
                    required: ['question', 'answer'],
                  },
                },
                examQuestions: { type: Type.ARRAY, items: { type: Type.STRING } },
                revisionBullets: { type: Type.ARRAY, items: { type: Type.STRING } },
              },
              required: ['title', 'summary', 'definitions', 'shortQA', 'longQA', 'examQuestions', 'revisionBullets'],
            },
          },
        })
      );

      res.json(JSON.parse((response.text ?? '{}').trim()));
    } catch (err) {
      sendApiError(res, err);
    }
  });

  // 4. AI Quiz Generator
  app.post('/api/quiz', async (req, res) => {
    try {
      const {
        studentClass,
        board,
        subject,
        chapter,
        questionType = 'MCQs',
        difficulty = 'Medium',
        count = 5,
        language,
      } = req.body ?? {};
      if (!subject || !chapter) {
        return res.status(400).json({ error: 'Please enter both Subject and Chapter Name.' });
      }
      const safeCount = Math.min(Math.max(Number(count) || 5, 3), 15);
      const formatInstruction =
        questionType === 'True/False'
          ? 'Every question must be True/False with options strictly ["True", "False"] and correctAnswer strictly "True" or "False".'
          : questionType === 'Fill in the Blanks'
          ? 'Every question must include a blank "_____" and options must be an empty array [], with correctAnswer being the exact concise word/phrase.'
          : 'Every question must be a 4-option MCQ with exactly 4 distinct options in the options array, and correctAnswer MUST exactly match one of those 4 strings.';

      const response = await generateWithFreeFlash((model) =>
        ai.models.generateContent({
          model,
          contents: `Generate ${safeCount} ${difficulty} level ${questionType} questions for ${studentClass || 'Class 8'} (${board || 'CBSE'}), Subject: ${subject}, Chapter: ${chapter}. ${formatInstruction} Include a clear step-by-step explanation and a short sub-topic label for each question.`,
          config: {
            systemInstruction: buildSystemInstruction({
              studentClass,
              board,
              language,
              role: 'Indian School Exam Quiz Setter.',
            }),
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING },
                questions: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      id: { type: Type.STRING },
                      question: { type: Type.STRING },
                      options: { type: Type.ARRAY, items: { type: Type.STRING } },
                      correctAnswer: { type: Type.STRING },
                      explanation: { type: Type.STRING },
                      topic: { type: Type.STRING },
                    },
                    required: ['id', 'question', 'options', 'correctAnswer', 'explanation', 'topic'],
                  },
                },
              },
              required: ['title', 'questions'],
            },
          },
        })
      );

      res.json(JSON.parse((response.text ?? '{}').trim()));
    } catch (err) {
      sendApiError(res, err);
    }
  });

  // 5. AI Mathematics Solver (Strict 5-part teaching format)
  app.post('/api/math', async (req, res) => {
    try {
      const { studentClass, board, category, problem, language } = req.body ?? {};
      if (!problem || !String(problem).trim()) {
        return res.status(400).json({ error: 'Please type a math problem to solve.' });
      }

      const response = await generateWithFreeFlash((model) =>
        ai.models.generateContent({
          model,
          contents: `Solve this ${category || 'Mathematics'} problem for a ${studentClass || 'Class 8'} student:\n${String(problem).slice(0, 2000)}\nFocus on teaching the method clearly, not just giving the final answer.`,
          config: {
            systemInstruction: buildSystemInstruction({
              studentClass,
              board,
              language,
              role: 'Patient Mathematics Teacher. Always structure solutions into: 1) Given Information, 2) Formula Used, 3) Step-by-Step Calculation, 4) Final Answer, 5) Simple Explanation.',
            }),
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                givenInfo: { type: Type.STRING },
                formulaUsed: { type: Type.STRING },
                stepByStep: { type: Type.ARRAY, items: { type: Type.STRING } },
                finalAnswer: { type: Type.STRING },
                simpleExplanation: { type: Type.STRING },
              },
              required: ['givenInfo', 'formulaUsed', 'stepByStep', 'finalAnswer', 'simpleExplanation'],
            },
          },
        })
      );

      res.json(JSON.parse((response.text ?? '{}').trim()));
    } catch (err) {
      sendApiError(res, err);
    }
  });

  // 6. AI Science Teacher (Physics / Chemistry / Biology)
  app.post('/api/science', async (req, res) => {
    try {
      const { studentClass, board, branch = 'Physics', topic, action = 'explain', language } = req.body ?? {};
      if (!topic || !String(topic).trim()) {
        return res.status(400).json({ error: 'Please enter a Science topic or chapter.' });
      }
      const actionMap: Record<string, string> = {
        explain: 'Explain the concept simply with clear headings, key takeaways, and a relatable Indian daily-life example.',
        formulas: 'List all relevant scientific formulas, equations, SI units, symbol meanings, and 1 solved numerical/reaction example.',
        examples: 'Provide 4 relatable real-life everyday Indian examples explaining how this science concept works around us.',
        diagram: 'Explain the textbook diagram step-by-step: list all labeled parts, their functions, and tips to draw it neatly in exams.',
        revision: 'Create crisp rapid-revision exam points, memory tricks (mnemonics), and 3 likely viva/board questions.',
      };

      const response = await generateWithFreeFlash((model) =>
        ai.models.generateContent({
          model,
          contents: `Branch: ${branch}\nTopic: ${String(topic).slice(0, 1500)}\nTask: ${actionMap[action] || actionMap.explain}`,
          config: {
            systemInstruction: buildSystemInstruction({
              studentClass,
              board,
              language,
              role: `Dedicated ${branch} Teacher for Indian CBSE & State Board students.`,
            }),
            ...(model === FLASH_MODEL ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } } : {}),
          },
        })
      );

      res.json({ content: response.text ?? '' });
    } catch (err) {
      sendApiError(res, err);
    }
  });

  // 7. AI English Teacher (Always includes difficult words with simple Hindi meanings)
  app.post('/api/english', async (req, res) => {
    try {
      const { studentClass, board, mode = 'Grammar', prompt, language } = req.body ?? {};
      if (!prompt || !String(prompt).trim()) {
        return res.status(400).json({ error: 'Please enter your English topic, sentence, or passage.' });
      }

      const response = await generateWithFreeFlash((model) =>
        ai.models.generateContent({
          model,
          contents: `Mode: ${mode}\nStudent Input: ${String(prompt).slice(0, 3000)}\n\nProvide a clear, structured lesson/correction/practice output for this mode, AND ALWAYS include a section listing difficult English words used (3 to 6 words) with their simple Hindi (Devanagari) meaning and a short example sentence.`,
          config: {
            systemInstruction: buildSystemInstruction({
              studentClass,
              board,
              language,
              role: 'Warm Indian School English Teacher specializing in Grammar, Vocabulary, Tenses, Writing (Essay/Letter/Application), Comprehension, and Error Correction.',
            }),
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                lessonMarkdown: { type: Type.STRING },
                glossary: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      word: { type: Type.STRING },
                      hindiMeaning: { type: Type.STRING },
                      usageExample: { type: Type.STRING },
                    },
                    required: ['word', 'hindiMeaning', 'usageExample'],
                  },
                },
              },
              required: ['lessonMarkdown', 'glossary'],
            },
          },
        })
      );

      res.json(JSON.parse((response.text ?? '{}').trim()));
    } catch (err) {
      sendApiError(res, err);
    }
  });

  // 8. AI Translator (4 Directions)
  app.post('/api/translate', async (req, res) => {
    try {
      const { text, direction = 'en-hi' } = req.body ?? {};
      if (!text || !String(text).trim()) {
        return res.status(400).json({ error: 'Please enter text to translate.' });
      }
      const directionLabels: Record<string, string> = {
        'hi-en': 'Translate from Hindi (Devanagari) into natural, accurate English.',
        'en-hi': 'Translate from English into natural, accurate Hindi in Devanagari script.',
        'hinglish-hi': 'Convert Hinglish (Hindi written in Roman script) into accurate, clean Hindi in Devanagari script.',
        'hi-hinglish': 'Convert Hindi (Devanagari) into natural, readable Hinglish (Roman script).',
      };

      const response = await generateWithFreeFlash((model) =>
        ai.models.generateContent({
          model,
          contents: `${directionLabels[direction] || directionLabels['en-hi']}\n\nInput:\n${String(text).slice(0, 3000)}`,
          config: {
            systemInstruction:
              'You are an accurate educational Indian language translator for students. Provide accurate translation, a short pronunciation/script tip, and 2-4 key vocabulary pairs.',
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                translatedText: { type: Type.STRING },
                pronunciationHint: { type: Type.STRING },
                keyWords: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      source: { type: Type.STRING },
                      target: { type: Type.STRING },
                    },
                    required: ['source', 'target'],
                  },
                },
              },
              required: ['translatedText', 'pronunciationHint', 'keyWords'],
            },
            ...(model === FLASH_MODEL ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } } : {}),
          },
        })
      );

      res.json(JSON.parse((response.text ?? '{}').trim()));
    } catch (err) {
      sendApiError(res, err);
    }
  });

  // 9. AI PDF & Document Study Assistant (Supports .pdf, .docx, .xlsx, .pptx, .txt via gemini-4-hydrogen)
  app.post('/api/document', async (req, res) => {
    try {
      const { fileBase64, mimeType, fileName, extractedText, action = 'summarize', question, studentClass, board, language } =
        req.body ?? {};

      if (!fileBase64 && !extractedText) {
        return res.status(400).json({ error: 'Please upload a PDF, Word, Excel, or PowerPoint file first.' });
      }

      const taskInstruction =
        action === 'ask'
          ? `Answer this student question strictly based on the uploaded document: "${String(question || '').slice(0, 1000)}". STRICT RULE: Answer strictly from the uploaded document first. If the document does not cover something or extra background helps understanding, place it ONLY under a separate heading titled "### Additional Context" at the bottom.`
          : action === 'mcq'
          ? 'Generate 6 exam-style Multiple Choice Questions strictly from the uploaded document, with 4 options (A, B, C, D), followed by a clearly separated Answer Key & Explanations section at the bottom.'
          : action === 'revision'
          ? 'Generate structured Revision Notes strictly from the uploaded document: Key Concepts, Important Terms, Formulas/Facts, and Likely Exam Questions.'
          : 'Summarize the uploaded document clearly with Overview, Key Points, Important Takeaways, and Structured Data/Tables if present.';

      const parts: Array<{ inlineData: { data: string; mimeType: string } } | { text: string }> = [];
      if (fileBase64 && mimeType && ALLOWED_DOC_MIMES.has(mimeType)) {
        parts.push({ inlineData: { data: fileBase64, mimeType } });
      }
      if (extractedText) {
        parts.push({ text: `Document text (${fileName || 'uploaded file'}):\n${String(extractedText).slice(0, 35000)}` });
      }
      parts.push({ text: taskInstruction });

      const response = await generateWithFreeFlash((model) =>
        ai.models.generateContent({
          model,
          contents: { parts },
          config: {
            systemInstruction: buildSystemInstruction({
              studentClass,
              board,
              language,
              role: 'PDF & Document Study Assistant. Ground every answer strictly in the uploaded file, and clearly label any outside knowledge under "### Additional Context".',
            }),
          },
        })
      );

      res.json({ content: response.text ?? '' });
    } catch (err) {
      sendApiError(res, err);
    }
  });

  // 10. AI Voice Teacher (Spoken Q&A — Ultra-Fast Free-Tier Fallback Loop)
  app.post('/api/voice-teacher', async (req, res) => {
    try {
      const { transcript, studentClass, board, language, history = [] } = req.body ?? {};
      if (!transcript || !String(transcript).trim()) {
        return res.status(400).json({ error: 'No speech detected. Please speak clearly and try again.' });
      }
      const contents = [
        ...history.slice(-10).map((m: { role: string; text: string }) => ({
          role: m.role === 'assistant' ? 'model' : 'user',
          parts: [{ text: String(m.text || '').slice(0, 1500) }],
        })),
        { role: 'user', parts: [{ text: String(transcript).slice(0, 2000) }] },
      ];

      const response = await generateWithFreeFlash((model) =>
        ai.models.generateContent({
          model,
          contents,
          config: {
            systemInstruction: buildSystemInstruction({
              studentClass,
              board,
              language,
              role: 'Real-time conversational Voice Teacher on a live voice call. Reply in 2 to 4 crisp, warm, natural spoken sentences as if speaking directly to the student. NEVER use markdown formatting, asterisks (*), hashtags (#), bullet points, numbered lists, or raw symbols so speech synthesis sounds completely natural like a human tutor. End occasionally with a short encouraging check-in question.',
            }),
            ...(model === FLASH_MODEL ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } } : {}),
          },
        })
      );

      const raw = (response.text ?? '').trim();
      const spokenText = raw
        .replace(/```[\s\S]*?```/g, ' ')
        .replace(/[*#_`~•]/g, '')
        .replace(/^\s*[-+]\s+/gm, '')
        .replace(/\s+/g, ' ')
        .trim();
      res.json({ reply: spokenText || raw, spokenText: spokenText || raw });
    } catch (err) {
      sendApiError(res, err);
    }
  });

  // 11. Progress Tracker AI Revision Recommendations
  app.post('/api/recommendations', async (req, res) => {
    try {
      const { quizzes = [], tasks = [], notesCount = 0, studentClass, board, language } = req.body ?? {};
      const prompt = `Analyze this student's REAL study data and give 3-4 short, motivating, actionable revision recommendations:\n- Quizzes completed: ${JSON.stringify(quizzes.slice(0, 12))}\n- Study Planner tasks: ${JSON.stringify(tasks.slice(0, 12))}\n- Saved notes count: ${notesCount}\nIf the data is sparse, encourage them with a focused starter study plan for ${studentClass || 'Class 8'}.`;

      const response = await generateWithFreeFlash((model) =>
        ai.models.generateContent({
          model,
          contents: prompt,
          config: {
            systemInstruction: buildSystemInstruction({
              studentClass,
              board,
              language,
              role: 'Personal Study Coach analyzing real student progress.',
            }),
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                headline: { type: Type.STRING },
                recommendations: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      subject: { type: Type.STRING },
                      focusTopic: { type: Type.STRING },
                      actionStep: { type: Type.STRING },
                    },
                    required: ['subject', 'focusTopic', 'actionStep'],
                  },
                },
              },
              required: ['headline', 'recommendations'],
            },
            ...(model === FLASH_MODEL ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } } : {}),
          },
        })
      );

      res.json(JSON.parse((response.text ?? '{}').trim()));
    } catch (err) {
      sendApiError(res, err);
    }
  });

  // 12. Smart Study Planner AI Schedule Generator
  app.post('/api/study-schedule', async (req, res) => {
    try {
      const { tasks = [], studentClass, board, language } = req.body ?? {};
      if (!Array.isArray(tasks) || tasks.length === 0) {
        return res.status(400).json({ error: 'Add at least one chapter or exam goal first.' });
      }
      const prompt = `Build a realistic, balanced revision timetable for these upcoming chapters/exams:\n${JSON.stringify(tasks.slice(0, 20))}\nPrioritize nearest exam dates and incomplete chapters. Keep sessions 30-45 minutes with short breaks.`;

      const response = await generateWithFreeFlash((model) =>
        ai.models.generateContent({
          model,
          contents: prompt,
          config: {
            systemInstruction: buildSystemInstruction({
              studentClass,
              board,
              language,
              role: 'Smart Study Planner Coach.',
            }),
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                summary: { type: Type.STRING },
                schedule: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      dayLabel: { type: Type.STRING },
                      subject: { type: Type.STRING },
                      chapter: { type: Type.STRING },
                      duration: { type: Type.STRING },
                      tip: { type: Type.STRING },
                    },
                    required: ['dayLabel', 'subject', 'chapter', 'duration', 'tip'],
                  },
                },
              },
              required: ['summary', 'schedule'],
            },
            ...(model === FLASH_MODEL ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } } : {}),
          },
        })
      );

      res.json(JSON.parse((response.text ?? '{}').trim()));
    } catch (err) {
      sendApiError(res, err);
    }
  });

  // 13. AI Flashcard Maker
  app.post('/api/flashcards', async (req, res) => {
    try {
      const { sourceType = 'chapter', subject = 'General', inputText, count = 8, studentClass, board, language } =
        req.body ?? {};
      if (!inputText || !String(inputText).trim()) {
        return res.status(400).json({ error: 'Please provide a chapter name, notes, or questions to generate flashcards.' });
      }
      const safeCount = Math.min(Math.max(Number(count) || 8, 4), 15);

      const response = await generateWithFreeFlash((model) =>
        ai.models.generateContent({
          model,
          contents: `Create ${safeCount} crisp Q&A study flashcards from this ${sourceType} input (Subject: ${subject}):\n${String(inputText).slice(0, 12000)}`,
          config: {
            systemInstruction: buildSystemInstruction({
              studentClass,
              board,
              language,
              role: 'Flashcard Creator. Keep front questions sharp and back answers concise, accurate, and easy to memorize.',
            }),
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING },
                cards: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      id: { type: Type.STRING },
                      front: { type: Type.STRING },
                      back: { type: Type.STRING },
                      hint: { type: Type.STRING },
                    },
                    required: ['id', 'front', 'back', 'hint'],
                  },
                },
              },
              required: ['title', 'cards'],
            },
            ...(model === FLASH_MODEL ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } } : {}),
          },
        })
      );

      res.json(JSON.parse((response.text ?? '{}').trim()));
    } catch (err) {
      sendApiError(res, err);
    }
  });

  // 14. Smart Semantic Search & Match (gemini-embedding-2, Free Tier)
  app.post('/api/semantic-search', async (req, res) => {
    try {
      const { query, items } = req.body ?? {};
      if (!query || !Array.isArray(items) || items.length === 0) {
        return res.status(400).json({ error: 'Please provide a search query and study items.' });
      }
      const limited = items.slice(0, 25) as Array<{ id: string; text: string }>;
      const contents = [String(query).slice(0, 500), ...limited.map((i) => String(i.text || '').slice(0, 1000))];

      const result = await withRetry(() =>
        ai.models.embedContent({
          model: EMBEDDING_MODEL,
          contents,
        })
      );

      const embeddings = result.embeddings ?? [];
      const queryVec = embeddings[0]?.values ?? [];
      const ranked = limited
        .map((item, idx) => {
          const itemVec = embeddings[idx + 1]?.values ?? [];
          const score = cosineSimilarity(queryVec, itemVec);
          return { id: item.id, score: Math.round(score * 100) };
        })
        .sort((a, b) => b.score - a.score);

      res.json({ matches: ranked });
    } catch (err) {
      sendApiError(res, err);
    }
  });

  // 15. Study Group AI — Summarize Missed School Day (100% Free Tier Flash)
  app.post('/api/study-group/summarize-day', async (req, res) => {
    try {
      const { date, groupName, posts = [], studentClass, board, language } = req.body ?? {};
      if (!Array.isArray(posts) || posts.length === 0) {
        return res.status(400).json({ error: 'No school updates found for this date to summarize.' });
      }

      const formattedPosts = posts
        .slice(0, 25)
        .map(
          (
            p: {
              subject?: string;
              chapter?: string;
              entryType?: string;
              title?: string;
              content?: string;
              authorName?: string;
              isExamImportant?: boolean;
            },
            idx: number
          ) =>
            `[${idx + 1}] Subject: ${String(p.subject || 'General')} | Chapter: ${String(p.chapter || 'Class Update')} | Tag: ${String(p.entryType || 'Classwork Notes')}${p.isExamImportant ? ' (EXAM IMPORTANT)' : ''} | Posted by: ${String(p.authorName || 'Classmate')}\nTitle: ${String(p.title || '').slice(0, 180)}\nDetails: ${String(p.content || '').slice(0, 1800)}`
        )
        .join('\n\n---\n\n');

      const prompt = [
        `An Indian school student missed school on ${String(date || 'today')} and is catching up from their classmates' Study Group ("${String(groupName || 'Class Study Group')}").`,
        'Create a clear, encouraging 5-minute catch-up summary organizing everything shared today into:',
        '1. **Quick Overview** (2–3 friendly lines summarizing what was covered in school)',
        '2. **Subject-by-Subject Classwork & Q&A Highlights** (clean bullet points for each subject/chapter)',
        '3. **Homework & Tasks To Complete** (list any homework or assignments posted; if none, say "No pending homework posted today")',
        '4. **Exam Important Takeaways ⭐** (key definitions, formulas, or answers to revise first)',
        '',
        'Classmates\' shared updates:',
        formattedPosts,
      ].join('\n');

      const response = await generateWithFreeFlash((model) =>
        ai.models.generateContent({
          model,
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          config: {
            systemInstruction: buildSystemInstruction({
              studentClass,
              board,
              language,
              role: 'Warm Study Group Catch-Up Tutor helping an absent student understand everything taught in school in 5 minutes.',
            }),
            ...(model === FLASH_MODEL ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } } : {}),
          },
        })
      );

      res.json({
        summaryMarkdown:
          response.text ?? 'Could not summarize today\'s class updates. Please tap Retry.',
      });
    } catch (err) {
      sendApiError(res, err);
    }
  });

  // 16. Study Group AI — Explain Shared Q&A / Note Simply (100% Free Tier Flash)
  app.post('/api/study-group/explain-post', async (req, res) => {
    try {
      const {
        subject = 'General',
        chapter = '',
        entryType = 'Question-Answer',
        title = '',
        content = '',
        photoDataUrl = '',
        studentClass,
        board,
        language,
      } = req.body ?? {};

      if (!String(title).trim() && !String(content).trim()) {
        return res.status(400).json({ error: 'This post does not have enough text to explain.' });
      }

      const parts: Array<{ inlineData: { data: string; mimeType: string } } | { text: string }> = [];

      if (typeof photoDataUrl === 'string' && photoDataUrl.startsWith('data:image/')) {
        const commaIdx = photoDataUrl.indexOf(',');
        if (commaIdx > 0) {
          const meta = photoDataUrl.slice(5, commaIdx);
          const mimeType = meta.split(';')[0] || 'image/jpeg';
          const base64Data = photoDataUrl.slice(commaIdx + 1);
          if (base64Data.length > 20 && base64Data.length <= 210000) {
            parts.push({ inlineData: { data: base64Data, mimeType } });
          }
        }
      }

      parts.push({
        text: [
          `A classmate shared this ${String(entryType)} in the Study Group:`,
          `Subject: ${String(subject)}`,
          chapter ? `Chapter: ${String(chapter)}` : '',
          `Heading / Question: ${String(title).slice(0, 200)}`,
          `Notes / Answer:\n${String(content).slice(0, 6000)}`,
          '',
          'Explain this clearly so the student truly understands it (not just mugging up):',
          '- Give a simple, friendly explanation step-by-step',
          '- Add 1 relatable Indian everyday example or memory trick',
          '- Highlight the key exam points to write for full marks',
        ]
          .filter(Boolean)
          .join('\n'),
      });

      const response = await generateWithFreeFlash((model) =>
        ai.models.generateContent({
          model,
          contents: [{ role: 'user', parts }],
          config: {
            systemInstruction: buildSystemInstruction({
              studentClass,
              board,
              language,
              role: 'Friendly Indian School Tutor explaining a classmate\'s shared classwork or Question-Answer in crystal-clear language.',
            }),
            ...(model === FLASH_MODEL ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } } : {}),
          },
        })
      );

      res.json({
        explanationMarkdown:
          response.text ?? 'Could not explain this post right now. Please tap Retry.',
      });
    } catch (err) {
      sendApiError(res, err);
    }
  });

  // 17. Study Group AI — Make Practice Quiz from Group Notes (100% Free Tier Flash)
  app.post('/api/study-group/make-quiz', async (req, res) => {
    try {
      const { subject = 'General', chapter = 'Group Notes', posts = [], count = 5, studentClass, board, language } =
        req.body ?? {};
      if (!Array.isArray(posts) || posts.length === 0) {
        return res.status(400).json({ error: 'Add at least one class note or Q&A before generating a quiz.' });
      }
      const safeCount = Math.min(Math.max(Number(count) || 5, 3), 10);

      const notesCorpus = posts
        .slice(0, 20)
        .map(
          (p: { subject?: string; chapter?: string; title?: string; content?: string }, i: number) =>
            `Note ${i + 1} (${String(p.subject || subject)} - ${String(p.chapter || chapter)}):\n${String(p.title || '').slice(0, 180)}\n${String(p.content || '').slice(0, 1500)}`
        )
        .join('\n\n');

      const response = await generateWithFreeFlash((model) =>
        ai.models.generateContent({
          model,
          contents: `Create a ${safeCount}-question 4-option MCQ practice quiz based STRICTLY on these Study Group notes and Q&As for ${studentClass || 'Class 8'} (${board || 'CBSE'}).\nSubject: ${String(subject)}\nTopic/Chapter: ${String(chapter)}\nEvery question MUST have 4 distinct options and correctAnswer MUST exactly match one of those 4 options.\n\nGroup Notes:\n${notesCorpus}`,
          config: {
            systemInstruction: buildSystemInstruction({
              studentClass,
              board,
              language,
              role: 'Indian School Exam Quiz Setter turning classmates\' shared notes into an interactive revision quiz.',
            }),
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING },
                questions: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      id: { type: Type.STRING },
                      question: { type: Type.STRING },
                      options: { type: Type.ARRAY, items: { type: Type.STRING } },
                      correctAnswer: { type: Type.STRING },
                      explanation: { type: Type.STRING },
                      topic: { type: Type.STRING },
                    },
                    required: ['id', 'question', 'options', 'correctAnswer', 'explanation', 'topic'],
                  },
                },
              },
              required: ['title', 'questions'],
            },
            ...(model === FLASH_MODEL ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } } : {}),
          },
        })
      );

      res.json(JSON.parse((response.text ?? '{}').trim()));
    } catch (err) {
      sendApiError(res, err);
    }
  });

  // Attach HTTP server & WebSocket bridges using noServer upgrade routing
  // so both /ws/live-translate and /ws/live-voice-teacher coexist cleanly.
  const httpServer = http.createServer(app);
  const translateWss = new WebSocketServer({ noServer: true });
  const voiceWss = new WebSocketServer({ noServer: true });

  httpServer.on('upgrade', (req, socket, head) => {
    const pathname = new URL(req.url || '/', `http://${req.headers.host || 'localhost:3000'}`).pathname;
    if (pathname === '/ws/live-translate') {
      translateWss.handleUpgrade(req, socket, head, (ws) => {
        translateWss.emit('connection', ws, req);
      });
    } else if (pathname === '/ws/live-voice-teacher') {
      voiceWss.handleUpgrade(req, socket, head, (ws) => {
        voiceWss.emit('connection', ws, req);
      });
    }
    // Leave all other upgrade paths (such as Vite HMR) untouched
  });

  // Live Speech-to-Speech Translation (gemini-4-live-translate, Free Tier)
  translateWss.on('connection', async (clientWs: WebSocket, req) => {
    let session: Awaited<ReturnType<typeof liveAi.live.connect>> | null = null;
    try {
      const url = new URL(req.url || '/ws/live-translate', `http://${req.headers.host || 'localhost:3000'}`);
      const targetLanguageCode = url.searchParams.get('targetLang') === 'en' ? 'en' : 'hi';

      session = await liveAi.live.connect({
        model: LIVE_TRANSLATE_MODEL,
        config: {
          responseModalities: [Modality.AUDIO],
          inputAudioTranscription: {},
          outputAudioTranscription: {},
          translationConfig: {
            targetLanguageCode,
            echoTargetLanguage: false,
          },
        },
        callbacks: {
          onmessage: (message: LiveServerMessage) => {
            if (clientWs.readyState !== WebSocket.OPEN) return;
            const content = message.serverContent;
            if (content?.inputTranscription?.text) {
              clientWs.send(JSON.stringify({ inputTranscript: content.inputTranscription.text }));
            }
            if (content?.outputTranscription?.text) {
              clientWs.send(JSON.stringify({ outputTranscript: content.outputTranscription.text }));
            }
            for (const part of content?.modelTurn?.parts ?? []) {
              if (part.inlineData?.data) {
                clientWs.send(JSON.stringify({ audio: part.inlineData.data }));
              }
            }
            if (content?.interrupted) {
              clientWs.send(JSON.stringify({ interrupted: true }));
            }
          },
          onerror: (err: unknown) => {
            if (clientWs.readyState === WebSocket.OPEN) {
              clientWs.send(
                JSON.stringify({
                  error: err instanceof Error ? err.message : 'Live translation session error.',
                })
              );
            }
          },
          onclose: () => {
            if (clientWs.readyState === WebSocket.OPEN) {
              clientWs.send(JSON.stringify({ closed: true }));
            }
          },
        },
      });

      if (clientWs.readyState === WebSocket.OPEN) {
        clientWs.send(JSON.stringify({ ready: true, targetLanguageCode }));
      }
    } catch (err) {
      if (clientWs.readyState === WebSocket.OPEN) {
        clientWs.send(
          JSON.stringify({
            error: err instanceof Error ? err.message : 'Could not start live translation session.',
          })
        );
        clientWs.close();
      }
      return;
    }

    clientWs.on('message', (rawData) => {
      if (!session) return;
      try {
        const parsed = JSON.parse(rawData.toString());
        if (parsed.audio) {
          session.sendRealtimeInput({
            audio: { data: parsed.audio, mimeType: 'audio/pcm;rate=16000' },
          });
        }
      } catch {
        // Ignore malformed client audio frame
      }
    });

    clientWs.on('close', () => {
      try {
        session?.close();
      } catch {
        // Already closed
      }
    });
  });

  // Live Voice-to-Voice AI Teacher (gemini-4-live, Free Tier — low-latency bidirectional audio + barge-in)
  voiceWss.on('connection', async (clientWs: WebSocket, req) => {
    let session: Awaited<ReturnType<typeof liveAi.live.connect>> | null = null;
    try {
      const url = new URL(req.url || '/ws/live-voice-teacher', `http://${req.headers.host || 'localhost:3000'}`);
      const studentClass = url.searchParams.get('studentClass') || 'Class 8';
      const board = url.searchParams.get('board') || 'CBSE';
      const language = url.searchParams.get('language') || 'English';

      const voiceSystemPrompt = buildSystemInstruction({
        studentClass,
        board,
        language,
        role: 'Real-time Live Voice Teacher on an interactive voice call with an Indian school student. Speak warmly, clearly, and concisely in 2 to 4 natural spoken sentences. Never read out markdown symbols, asterisks, or bullet syntax. If the student interrupts, immediately listen and answer their new question.',
      });

      session = await liveAi.live.connect({
        model: LIVE_VOICE_MODEL,
        config: {
          responseModalities: [Modality.AUDIO],
          speechConfig: {
            voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Zephyr' } },
          },
          inputAudioTranscription: {},
          outputAudioTranscription: {},
          systemInstruction: voiceSystemPrompt,
        },
        callbacks: {
          onmessage: (message: LiveServerMessage) => {
            if (clientWs.readyState !== WebSocket.OPEN) return;
            const content = message.serverContent;
            if (content?.inputTranscription?.text) {
              clientWs.send(JSON.stringify({ inputTranscript: content.inputTranscription.text }));
            }
            if (content?.outputTranscription?.text) {
              clientWs.send(JSON.stringify({ outputTranscript: content.outputTranscription.text }));
            }
            for (const part of content?.modelTurn?.parts ?? []) {
              if (part.inlineData?.data) {
                clientWs.send(JSON.stringify({ audio: part.inlineData.data }));
              }
            }
            if (content?.interrupted) {
              clientWs.send(JSON.stringify({ interrupted: true }));
            }
            if (content?.turnComplete) {
              clientWs.send(JSON.stringify({ turnComplete: true }));
            }
          },
          onerror: (err: unknown) => {
            if (clientWs.readyState === WebSocket.OPEN) {
              clientWs.send(
                JSON.stringify({
                  error: err instanceof Error ? err.message : 'Live voice session error.',
                })
              );
            }
          },
          onclose: () => {
            if (clientWs.readyState === WebSocket.OPEN) {
              clientWs.send(JSON.stringify({ closed: true }));
            }
          },
        },
      });

      if (clientWs.readyState === WebSocket.OPEN) {
        clientWs.send(JSON.stringify({ ready: true, model: LIVE_VOICE_MODEL }));
      }
    } catch (err) {
      if (clientWs.readyState === WebSocket.OPEN) {
        clientWs.send(
          JSON.stringify({
            error: err instanceof Error ? err.message : 'Live voice session unavailable.',
          })
        );
        clientWs.close();
      }
      return;
    }

    clientWs.on('message', (rawData) => {
      if (!session) return;
      try {
        const parsed = JSON.parse(rawData.toString());
        if (parsed.audio) {
          session.sendRealtimeInput({
            audio: { data: parsed.audio, mimeType: 'audio/pcm;rate=16000' },
          });
        } else if (parsed.text) {
          session.sendRealtimeInput({
            text: String(parsed.text).slice(0, 1200),
          });
        } else if (parsed.updateContext) {
          const nextPrompt = buildSystemInstruction({
            studentClass: parsed.updateContext.studentClass,
            board: parsed.updateContext.board,
            language: parsed.updateContext.language,
            role: 'Real-time Live Voice Teacher on an interactive voice call with an Indian school student. Speak warmly, clearly, and concisely in 2 to 4 natural spoken sentences. Never read out markdown symbols, asterisks, or bullet syntax. If the student interrupts, immediately listen and answer their new question.',
          });
          session.sendContextUpdate({ systemInstruction: nextPrompt });
        }
      } catch {
        // Ignore malformed client message
      }
    });

    clientWs.on('close', () => {
      try {
        session?.close();
      } catch {
        // Already closed
      }
    });
  });

  const findExistingApk = () => {
    const candidatePaths = [
      path.resolve(__dirname, 'public', 'downloads', 'Student-AI.apk'),
      path.resolve(__dirname, 'dist', 'downloads', 'Student-AI.apk'),
    ];
    return candidatePaths.find((p) => fs.existsSync(p)) || null;
  };

  // Status check endpoint so clicking Download APK never logs a noisy 404 console error before APK upload
  app.get('/api/apk-status', (_req, res) => {
    const existingApk = findExistingApk();
    res.json({
      available: Boolean(existingApk),
      downloadUrl: '/downloads/Student-AI.apk',
      message: existingApk
        ? 'Student AI Android APK is ready to download.'
        : "Direct APK coming soon! Tap 'Install App' to install right now on your phone",
    });
  });

  // Direct Android APK download endpoint (serves file if uploaded, otherwise clean 404 JSON)
  app.all('/downloads/Student-AI.apk', (req, res) => {
    const existingApk = findExistingApk();
    if (existingApk) {
      res.setHeader('Content-Type', 'application/vnd.android.package-archive');
      res.setHeader('Content-Disposition', 'attachment; filename="Student-AI.apk"');
      if (req.method === 'HEAD') {
        res.status(200).end();
        return;
      }
      res.sendFile(existingApk);
      return;
    }
    res.status(404).json({
      available: false,
      message: "Direct APK coming soon! Tap 'Install App' to install right now on your phone",
    });
  });

  // Mount Vite middleware in dev, or serve dist/ in production
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    // HMR is disabled in this environment; serve a clean zero-WebSocket /@vite/client
    // shim so Vite 8 CSS/module helpers work without attempting a failing HMR WebSocket.
    app.get('/@vite/client', (_req, res) => {
      res.type('application/javascript').send(`
const sheetsMap = new Map();
export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    document.head.appendChild(style);
    sheetsMap.set(id, style);
  }
  style.textContent = content;
}
export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style) {
    document.head.removeChild(style);
    sheetsMap.delete(id);
  }
}
export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
  };
}
export function injectQuery(url) { return url; }
export class ErrorOverlay {}
`);
    });

    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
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

  const PORT = Number(process.env.PORT) || 3000;
  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Student AI server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
