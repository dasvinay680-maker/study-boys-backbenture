import React, { useEffect, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Send, Sparkles, Trash2 } from 'lucide-react';
import { useStudent } from '../context/StudentContext';
import { ErrorBanner, ModuleShell, ResponseActionBar, SkeletonLoader } from '../components/ModuleShell';
import { formatAcademicMarkdown } from '../utils/formatMarkdown';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
}

const QUICK_PROMPTS = [
  'Explain photosynthesis in simple steps',
  'How do I solve quadratic equations?',
  'Difference between speed and velocity',
  'Write an application for sick leave',
];

export const ChatTeacherModule: React.FC<{
  initialQuestion?: string | null;
  onConsumedInitial?: () => void;
  onBack: () => void;
  onOpenQuickSwitcher: () => void;
}> = ({ initialQuestion, onConsumedInitial, onBack, onOpenQuickSwitcher }) => {
  const { state, logActivity } = useStudent();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [mode, setMode] = useState<'simple' | 'detailed'>('simple');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastSubmitted, setLastSubmitted] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  const sendMessage = async (questionText: string) => {
    const trimmed = questionText.trim();
    if (!trimmed || loading) return;
    setError(null);
    setLastSubmitted(trimmed);
    const userMsg: ChatMessage = { id: `u_${Date.now()}`, role: 'user', text: trimmed };
    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setInput('');
    setLoading(true);

    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: nextHistory.map((m) => ({ role: m.role, text: m.text })),
          mode,
          studentClass: state.profile.studentClass,
          board: state.profile.board,
          language: state.profile.answerLanguage,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not reach AI Teacher.');

      const botMsg: ChatMessage = {
        id: `a_${Date.now()}`,
        role: 'assistant',
        text: data.reply,
      };
      setMessages((prev) => [...prev, botMsg]);
      logActivity('AI Teacher', 'General', `Asked: ${trimmed.slice(0, 120)}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Please retry.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (initialQuestion && initialQuestion.trim()) {
      const q = initialQuestion;
      onConsumedInitial?.();
      sendMessage(q);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialQuestion]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

  return (
    <ModuleShell
      title="AI Personal Teacher"
      subtitle={`${state.profile.board} · Multi-turn doubt solver`}
      onBack={onBack}
      onOpenQuickSwitcher={onOpenQuickSwitcher}
    >
      <div className="space-y-4">
        {/* Answer Mode Toggle + Clear */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-[20px] bg-white p-2.5 student-card-shadow border border-[#E8F0FF]">
          <div className="flex items-center gap-1.5 bg-[#F4F8FF] p-1 rounded-2xl">
            <button
              type="button"
              onClick={() => setMode('simple')}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all min-h-[38px] ${
                mode === 'simple' ? 'bg-[#1E62FF] text-white shadow-sm' : 'text-slate-600 hover:text-[#0C1A3E]'
              }`}
            >
              Simple Answer
            </button>
            <button
              type="button"
              onClick={() => setMode('detailed')}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all min-h-[38px] ${
                mode === 'detailed' ? 'bg-[#1E62FF] text-white shadow-sm' : 'text-slate-600 hover:text-[#0C1A3E]'
              }`}
            >
              Detailed Step-by-Step
            </button>
          </div>

          {messages.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setMessages([]);
                setError(null);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold text-slate-500 hover:text-rose-600 hover:bg-rose-50 transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>New Chat</span>
            </button>
          )}
        </div>

        {/* Empty State */}
        {messages.length === 0 && !loading && (
          <div className="rounded-[24px] bg-white p-6 student-card-shadow border border-[#E8F0FF] text-center">
            <div className="w-14 h-14 mx-auto rounded-2xl bg-[#EEF4FF] text-[#1E62FF] flex items-center justify-center mb-3">
              <Sparkles className="w-7 h-7" />
            </div>
            <h2 className="text-lg font-extrabold text-[#0C1A3E]">Ask your Personal AI Teacher anything</h2>
            <p className="text-sm text-slate-600 mt-1 max-w-md mx-auto">
              Explaining for <strong>{state.profile.studentClass}</strong> ({state.profile.board}) in{' '}
              <strong>{state.profile.answerLanguage}</strong>. Ask follow-up doubts anytime!
            </p>
            <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-left">
              {QUICK_PROMPTS.map((qp) => (
                <button
                  key={qp}
                  type="button"
                  onClick={() => sendMessage(qp)}
                  className="p-3.5 rounded-2xl bg-[#F4F8FF] hover:bg-[#E6F0FF] text-xs sm:text-sm font-semibold text-[#0C1A3E] border border-[#DCE7FF] transition-colors"
                >
                  {qp}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Chat Thread */}
        <div className="space-y-3.5">
          {messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
            >
              <div
                className={`max-w-[92%] sm:max-w-[82%] rounded-[22px] p-4 ${
                  msg.role === 'user'
                    ? 'bg-gradient-to-br from-[#1E62FF] to-[#0044E5] text-white shadow-md'
                    : 'bg-white text-[#0C1A3E] student-card-shadow border border-[#E8F0FF]'
                }`}
              >
                {msg.role === 'user' ? (
                  <p className="text-sm font-medium leading-relaxed whitespace-pre-wrap">{msg.text}</p>
                ) : (
                  <>
                    <div className="student-prose text-sm">
                      <ReactMarkdown remarkPlugins={[remarkGfm]}>
                        {formatAcademicMarkdown(msg.text)}
                      </ReactMarkdown>
                    </div>
                    <ResponseActionBar
                      textToCopy={msg.text}
                      savePayload={{
                        title: `Teacher Answer: ${msg.text.slice(0, 48).replace(/[#*\n]/g, '')}`,
                        subject: 'AI Teacher',
                        chapter: mode === 'detailed' ? 'Detailed Explanation' : 'Quick Concept',
                        sourceModule: 'AI Teacher',
                        content: msg.text,
                      }}
                    />
                  </>
                )}
              </div>
            </div>
          ))}
        </div>

        {loading && <SkeletonLoader label="Your AI teacher is writing your explanation..." />}
        {error && (
          <ErrorBanner
            message={error}
            onRetry={lastSubmitted ? () => sendMessage(lastSubmitted) : undefined}
          />
        )}

        {/* Composer */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendMessage(input);
          }}
          className="sticky bottom-[76px] lg:bottom-4 z-20 flex items-center gap-2 bg-white rounded-full p-2 pl-4 border border-[#CFE0FF] shadow-lg"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={`Ask a ${state.profile.studentClass} question or follow-up...`}
            aria-label="Type your question"
            className="flex-1 bg-transparent text-sm text-[#0C1A3E] placeholder:text-slate-400 focus:outline-none min-w-0"
          />
          <button
            type="submit"
            disabled={loading || !input.trim()}
            aria-label="Send message"
            className="min-w-[44px] min-h-[44px] rounded-full bg-gradient-to-r from-[#1E62FF] to-[#0044E5] text-white flex items-center justify-center shadow-md disabled:opacity-50 active:scale-95 transition-all shrink-0"
          >
            <Send className="w-4 h-4" />
          </button>
        </form>
        <div ref={bottomRef} />
      </div>
    </ModuleShell>
  );
};
