import { useRef } from 'react';
import { Search, Lock, Globe, X } from 'lucide-react';

export default function AddressBar({
  inputRef,
  value,
  onChange,
  onSubmit,
  onReset,
  isLoading = false,
  zoomFactor = 1,
  onResetZoom,
}) {
  const justFocusedRef = useRef(false);

  const handleSubmit = (event) => {
    event.preventDefault();
    if (onSubmit) {
      onSubmit(value);
    }
  };

  const handleFocus = (event) => {
    justFocusedRef.current = true;
    event.target.select();
  };

  const handleMouseUp = (event) => {
    if (!justFocusedRef.current) return;
    justFocusedRef.current = false;
    // Keep the full-URL selection intact on the initial focus click
    if (event.currentTarget.selectionStart === 0 && event.currentTarget.selectionEnd === value.length) {
      event.preventDefault();
    }
  };

  const handleKeyDown = (event) => {
    if (event.key === 'Escape') {
      onReset?.();
      event.currentTarget.blur();
    }
  };

  const isHttps = typeof value === 'string' && value.startsWith('https://');
  const isHttp = typeof value === 'string' && value.startsWith('http://');
  const zoomPercent = Math.round((Number.isFinite(zoomFactor) ? zoomFactor : 1) * 100);
  const showZoomBadge = zoomPercent !== 100;

  return (
    <form onSubmit={handleSubmit} className="relative flex flex-1 items-center">
      <div className="group relative flex h-9 w-full items-center gap-2.5 overflow-hidden rounded-full border border-[#1C2842] bg-[#070D1C] px-3.5 transition-all duration-150 hover:border-[#2A3B5E] focus-within:border-[#3478F6] focus-within:bg-[#081022] focus-within:shadow-[0_0_0_3px_rgba(52,120,246,0.16)]">
        {isHttps ? (
          <Lock className="h-3.5 w-3.5 shrink-0 text-emerald-400/90" aria-hidden="true" />
        ) : isHttp ? (
          <Globe className="h-3.5 w-3.5 shrink-0 text-[#929FB5]" aria-hidden="true" />
        ) : (
          <Search
            className="h-3.5 w-3.5 shrink-0 text-[#929FB5] transition-colors group-focus-within:text-[#65A5FF]"
            aria-hidden="true"
          />
        )}

        <input
          ref={inputRef}
          type="text"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          onFocus={handleFocus}
          onMouseUp={handleMouseUp}
          onKeyDown={handleKeyDown}
          placeholder="Search or enter a website address"
          aria-label="Search or enter a website address"
          className="w-full bg-transparent text-[13px] text-[#F5F7FC] placeholder-[#929FB5]/75 outline-none"
        />

        {showZoomBadge && (
          <button
            type="button"
            onClick={onResetZoom}
            title="Reset zoom (Ctrl+0)"
            aria-label={`Current zoom ${zoomPercent}%. Click to reset zoom.`}
            className="shrink-0 cursor-pointer rounded-md border border-[#3478F6]/35 bg-[#3478F6]/15 px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-[#65A5FF] transition-colors hover:bg-[#3478F6]/25"
          >
            {zoomPercent}%
          </button>
        )}

        {value && (
          <button
            type="button"
            onClick={() => onChange('')}
            aria-label="Clear address bar"
            className="flex h-5 w-5 shrink-0 cursor-pointer items-center justify-center rounded-full text-[#929FB5] transition-colors hover:bg-[#131E33] hover:text-[#F5F7FC]"
          >
            <X className="h-3 w-3" />
          </button>
        )}

        {isLoading && (
          <span
            aria-label="Page loading"
            className="pointer-events-none absolute bottom-0 left-3 right-3 h-[2px] animate-pulse rounded-full bg-[#3478F6]"
          />
        )}
      </div>
    </form>
  );
}
