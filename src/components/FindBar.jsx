import { useEffect, useRef } from 'react';
import { ChevronDown, ChevronUp, Search, X } from 'lucide-react';

export default function FindBar({
  isOpen,
  query,
  activeMatchOrdinal = 0,
  matches = 0,
  onQueryChange,
  onFindNext,
  onFindPrev,
  onClose,
  focusTrigger = 0,
}) {
  const inputRef = useRef(null);

  useEffect(() => {
    if (isOpen && inputRef.current) {
      inputRef.current.focus();
      inputRef.current.select();
    }
  }, [isOpen, focusTrigger]);

  if (!isOpen) return null;

  const hasQuery = query.trim().length > 0;
  const countLabel = hasQuery
    ? `${matches > 0 ? activeMatchOrdinal : 0} / ${matches}`
    : '';

  const handleKeyDown = (event) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      onClose?.();
    } else if (event.key === 'Enter') {
      event.preventDefault();
      if (event.shiftKey) {
        onFindPrev?.();
      } else {
        onFindNext?.();
      }
    }
  };

  return (
    <div
      role="search"
      aria-label="Find in page"
      className="flex h-11 shrink-0 items-center justify-end gap-2 border-b border-[#1C2842] bg-[#0B1221] px-3"
    >
      <div className="flex h-8 w-full max-w-sm items-center gap-2 rounded-lg border border-[#1C2842] bg-[#060B18] px-2.5 focus-within:border-[#3478F6] focus-within:shadow-[0_0_0_2px_rgba(52,120,246,0.16)]">
        <Search className="h-3.5 w-3.5 shrink-0 text-[#929FB5]" aria-hidden="true" />
        <input
          ref={inputRef}
          type="text"
          value={query}
          onChange={(event) => onQueryChange?.(event.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Find in page..."
          aria-label="Find in page query"
          className="w-full bg-transparent text-xs text-[#F5F7FC] placeholder-[#929FB5]/70 outline-none"
        />
        {countLabel && (
          <span
            className={`shrink-0 text-[11px] font-medium tabular-nums ${
              matches > 0 ? 'text-[#929FB5]' : 'text-rose-400'
            }`}
          >
            {countLabel}
          </span>
        )}
      </div>

      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={onFindPrev}
          disabled={!hasQuery}
          aria-label="Previous match"
          title="Previous match (Shift+Enter)"
          className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg text-[#929FB5] transition-colors hover:bg-[#131E33] hover:text-[#F5F7FC] disabled:cursor-not-allowed disabled:opacity-35"
        >
          <ChevronUp className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={onFindNext}
          disabled={!hasQuery}
          aria-label="Next match"
          title="Next match (Enter)"
          className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg text-[#929FB5] transition-colors hover:bg-[#131E33] hover:text-[#F5F7FC] disabled:cursor-not-allowed disabled:opacity-35"
        >
          <ChevronDown className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close find bar"
          title="Close (Escape)"
          className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg text-[#929FB5] transition-colors hover:bg-[#131E33] hover:text-[#F5F7FC]"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
