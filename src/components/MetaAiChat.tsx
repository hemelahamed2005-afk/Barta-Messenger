import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Copy, Check, Send, Trash2 } from 'lucide-react';
import type { AiChatMessage } from '../types.ts';
import { MetaAiRingIcon } from './NavRail.tsx';

interface MetaAiChatProps {
  messages: AiChatMessage[];
  onSendPrompt: (prompt: string) => Promise<void>;
  onClearHistory: () => void;
  onBackMobile?: () => void;
  busy: boolean;
}

const SUGGESTIONS = [
  'Summarize how end-to-end encryption works in simple terms',
  'Draft a polite message to reschedule tomorrow’s team sync',
  'Brainstorm 5 weekend trip ideas near the coast',
  'Translate "See you at 7 PM" into Spanish, French, and Japanese',
];

export const MetaAiChat: React.FC<MetaAiChatProps> = ({
  messages,
  onSendPrompt,
  onClearHistory,
  onBackMobile,
  busy,
}) => {
  const [input, setInput] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, busy]);

  const handleSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const q = input.trim();
    if (!q || busy) return;
    setInput('');
    await onSendPrompt(q);
  };

  return (
    <div className="flex flex-col h-full bg-[#EFEAE2] dark:bg-[#0B141A]">
      <header className="h-16 px-4 bg-[#F0F2F5] dark:bg-[#202C33] border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          {onBackMobile && (
            <button
              type="button"
              onClick={onBackMobile}
              className="md:hidden w-9 h-9 -ml-1 rounded-xl flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
          )}
          <div className="w-10 h-10 rounded-full bg-white dark:bg-[#111B21] flex items-center justify-center border border-slate-200 dark:border-slate-700 shrink-0">
            <MetaAiRingIcon className="w-6 h-6" />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Meta AI</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
              AI Assistant · Ask anything or type @ai inside any chat
            </p>
          </div>
        </div>

        {messages.length > 0 && (
          <button
            type="button"
            onClick={onClearHistory}
            title="Clear AI conversation"
            className="h-9 px-3 rounded-xl text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-black/5 dark:hover:bg-white/10 flex items-center gap-1.5 cursor-pointer"
          >
            <Trash2 className="w-4 h-4" />
            <span className="hidden sm:inline">Clear</span>
          </button>
        )}
      </header>

      <div className="flex-1 overflow-y-auto wallpaper-doodle slim-scroll px-4 sm:px-8 py-6 space-y-3">
        {messages.length === 0 ? (
          <div className="max-w-xl mx-auto py-10 space-y-6 text-center">
            <div className="w-16 h-16 mx-auto rounded-full bg-white dark:bg-[#202C33] shadow-sm flex items-center justify-center">
              <MetaAiRingIcon className="w-9 h-9" />
            </div>
            <div className="space-y-1.5">
              <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                Ask Meta AI anything
              </h3>
              <p className="text-sm text-slate-600 dark:text-slate-400">
                Draft messages, translate languages, summarize ideas, or type <span className="font-mono">@ai</span> in any chat thread.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-left">
              {SUGGESTIONS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => onSendPrompt(prompt)}
                  className="p-3.5 rounded-xl bg-white dark:bg-[#202C33] border border-slate-200/80 dark:border-slate-700/80 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-[#00A884] transition-colors text-left cursor-pointer"
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((m) => {
            const isUser = m.role === 'user';
            return (
              <div key={m.id} className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}>
                <div
                  className={`max-w-[85%] sm:max-w-[70%] rounded-2xl px-4 py-2.5 shadow-2xs border ${
                    isUser
                      ? 'bg-[#D9FDD3] dark:bg-[#005C4B] border-emerald-200/70 dark:border-emerald-800/50 text-slate-900 dark:text-slate-50 rounded-br-sm'
                      : m.error
                        ? 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-900 text-red-700 dark:text-red-300'
                        : 'bg-white dark:bg-[#202C33] border-slate-200/80 dark:border-slate-800 text-slate-900 dark:text-slate-100 rounded-bl-sm'
                  }`}
                >
                  {!isUser && (
                    <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#008069] dark:text-[#25D366] mb-1">
                      <MetaAiRingIcon className="w-3.5 h-3.5" />
                      <span>Meta AI</span>
                    </div>
                  )}
                  <p className="text-[14.5px] leading-relaxed whitespace-pre-wrap break-words">
                    {m.text}
                  </p>
                  <div className="mt-1 flex items-center justify-end gap-2 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                    {!isUser && !m.error && (
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard.writeText(m.text).catch(() => {});
                          setCopiedId(m.id);
                          setTimeout(() => setCopiedId(null), 1500);
                        }}
                        className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                      >
                        {copiedId === m.id ? (
                          <Check className="w-3 h-3 text-[#00A884]" />
                        ) : (
                          <Copy className="w-3 h-3" />
                        )}
                        <span>{copiedId === m.id ? 'Copied' : 'Copy'}</span>
                      </button>
                    )}
                    <span>
                      {new Date(m.createdAt).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </div>
                </div>
              </div>
            );
          })
        )}

        {busy && (
          <div className="flex justify-start">
            <div className="bg-white dark:bg-[#202C33] border border-slate-200 dark:border-slate-800 rounded-2xl px-4 py-2.5 text-xs text-slate-500 dark:text-slate-400">
              Meta AI is thinking...
            </div>
          </div>
        )}
        <div ref={endRef} />
      </div>

      <form
        onSubmit={handleSubmit}
        className="px-4 py-3 bg-[#F0F2F5] dark:bg-[#202C33] border-t border-slate-200 dark:border-slate-800 flex items-center gap-2.5 shrink-0"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask Meta AI anything..."
          className="flex-1 h-11 px-4 rounded-xl bg-white dark:bg-[#2A3942] text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none"
        />
        <button
          type="submit"
          disabled={!input.trim() || busy}
          aria-label="Send to Meta AI"
          className="w-11 h-11 rounded-xl bg-[#00A884] hover:bg-[#008069] disabled:opacity-50 text-white flex items-center justify-center shrink-0 cursor-pointer"
        >
          <Send className="w-4.5 h-4.5" />
        </button>
      </form>
    </div>
  );
};
