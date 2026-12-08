import { Sparkles } from 'lucide-react';

export default function AIButton({ isOpen, onToggle }) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-pressed={isOpen}
      title="Toggle STORM AI Assistant"
      className={`inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-all duration-150 ${
        isOpen
          ? 'border-[#3478F6]/50 bg-[#3478F6]/15 text-[#65A5FF] shadow-[0_0_16px_rgba(52,120,246,0.22)]'
          : 'border-[#1C2842] bg-[#131E33] text-[#929FB5] hover:border-[#3478F6]/35 hover:text-[#F5F7FC]'
      }`}
    >
      <Sparkles className={`h-3.5 w-3.5 ${isOpen ? 'text-[#65A5FF]' : 'text-[#3478F6]'}`} />
      <span>AI</span>
    </button>
  );
}
