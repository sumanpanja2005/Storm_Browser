import { useState } from 'react';
import { Sparkles, X, Send, Bot } from 'lucide-react';

export default function AIAssistantPanel({ isOpen, onClose }) {
  const [draftPrompt, setDraftPrompt] = useState('');

  return (
    <aside
      aria-label="STORM AI Assistant"
      aria-hidden={!isOpen}
      className={`flex h-full shrink-0 flex-col overflow-hidden bg-[#10182A] transition-all duration-200 ${
        isOpen ? 'w-80 border-l border-[#1C2842] opacity-100' : 'w-0 border-l-0 opacity-0 pointer-events-none'
      }`}
    >
      <div className="flex h-full w-80 flex-col justify-between">
        {/* Panel header */}
        <div className="flex h-12 shrink-0 items-center justify-between border-b border-[#1C2842] px-4">
          <div className="flex items-center gap-2">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#3478F6]/35 bg-[#3478F6]/15 text-[#65A5FF]">
              <Sparkles className="h-3.5 w-3.5" />
            </div>
            <span className="text-[13px] font-semibold text-[#F5F7FC]">STORM AI</span>
            <span className="rounded-full border border-[#3478F6]/30 bg-[#3478F6]/10 px-2 py-0.5 text-[10px] font-medium text-[#65A5FF]">
              Prepared
            </span>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close AI Assistant"
            className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg text-[#929FB5] transition-colors hover:bg-[#131E33] hover:text-[#F5F7FC]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Placeholder body */}
        <div className="flex flex-1 flex-col items-center justify-center px-5 text-center">
          <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl border border-[#3478F6]/25 bg-[#131E33] text-[#65A5FF] shadow-[0_0_24px_rgba(52,120,246,0.15)]">
            <Bot className="h-6 w-6" />
          </div>
          <h3 className="text-sm font-semibold text-[#F5F7FC]">Assistant Panel Ready</h3>
          <p className="mt-2 text-xs leading-relaxed text-[#929FB5]">
            This sidebar is visually prepared for future AI features such as page summaries and
            contextual assistance. No AI model or API is connected in this milestone.
          </p>
        </div>

        {/* Visual composer preview */}
        <div className="border-t border-[#1C2842] p-3">
          <form
            onSubmit={(event) => event.preventDefault()}
            className="flex items-center gap-2 rounded-xl border border-[#1C2842] bg-[#060B18] px-3 py-2 focus-within:border-[#3478F6]/60"
          >
            <input
              type="text"
              value={draftPrompt}
              onChange={(event) => setDraftPrompt(event.target.value)}
              placeholder="Ask STORM AI (coming soon)..."
              aria-label="Ask STORM AI preview input"
              className="w-full bg-transparent text-xs text-[#F5F7FC] placeholder-[#929FB5]/70 outline-none"
            />
            <button
              type="submit"
              aria-label="Send AI prompt (preview)"
              title="AI integration coming in a future milestone"
              className="flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-lg bg-[#3478F6]/20 text-[#65A5FF] transition-colors hover:bg-[#3478F6]/30"
            >
              <Send className="h-3.5 w-3.5" />
            </button>
          </form>
        </div>
      </div>
    </aside>
  );
}
