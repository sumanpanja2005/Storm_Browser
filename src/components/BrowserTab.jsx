import { useEffect, useState } from 'react';
import { Globe, Loader2, Search, X } from 'lucide-react';
import stormLogo from '../assets/storm-logo.svg';

export default function BrowserTab({ tab, isActive, onSelect, onClose }) {
  const [faviconFailed, setFaviconFailed] = useState(false);

  useEffect(() => {
    setFaviconFailed(false);
  }, [tab.favicon]);

  const handleClose = (event) => {
    event.stopPropagation();
    onClose(tab.id);
  };

  const handleMouseDown = (event) => {
    if (event.button === 1) {
      // Prevent browser middle-click auto-scroll cursor
      event.preventDefault();
    }
  };

  const handleAuxClick = (event) => {
    if (event.button === 1) {
      event.preventDefault();
      event.stopPropagation();
      onClose(tab.id);
    }
  };

  const tooltip = tab.url ? `${tab.title}\n${tab.url}` : tab.title;

  const renderLeadingIcon = () => {
    if (tab.isLoading) {
      return (
        <Loader2
          data-testid="tab-loading-spinner"
          className="h-3.5 w-3.5 shrink-0 animate-spin text-[#65A5FF]"
        />
      );
    }

    if (tab.isHome) {
      return (
        <img
          src={stormLogo}
          alt=""
          className="h-3.5 w-3.5 shrink-0 rounded-sm"
          draggable={false}
        />
      );
    }

    if (tab.pageMode === 'search') {
      return (
        <Search
          className={`h-3.5 w-3.5 shrink-0 ${
            isActive ? 'text-[#65A5FF]' : 'text-[#929FB5]/80 group-hover:text-[#65A5FF]'
          }`}
        />
      );
    }

    if (tab.favicon && !faviconFailed) {
      return (
        <img
          src={tab.favicon}
          alt=""
          onError={() => setFaviconFailed(true)}
          className="h-3.5 w-3.5 shrink-0 rounded-sm object-contain"
          draggable={false}
        />
      );
    }

    return (
      <Globe
        className={`h-3.5 w-3.5 shrink-0 ${
          isActive ? 'text-[#65A5FF]' : 'text-[#929FB5]/80 group-hover:text-[#65A5FF]'
        }`}
      />
    );
  };

  return (
    <div
      role="tab"
      aria-selected={isActive}
      tabIndex={0}
      title={tooltip}
      onClick={() => onSelect(tab.id)}
      onMouseDown={handleMouseDown}
      onAuxClick={handleAuxClick}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          onSelect(tab.id);
        }
      }}
      className={`group relative flex h-8 min-w-[136px] max-w-[210px] flex-1 cursor-pointer items-center justify-between gap-2 rounded-lg border px-2.5 text-xs transition-all duration-150 ${
        isActive
          ? 'border-[#3478F6]/35 bg-[#10182A] text-[#F5F7FC] shadow-[0_2px_12px_rgba(6,11,24,0.45),0_0_14px_rgba(52,120,246,0.12)]'
          : 'border-transparent bg-transparent text-[#929FB5] hover:border-[#1C2842] hover:bg-[#10182A]/60 hover:text-[#F5F7FC]'
      }`}
    >
      {isActive && (
        <span className="pointer-events-none absolute inset-x-3 bottom-0 h-[2px] rounded-full bg-[#3478F6]" />
      )}

      <div className="flex min-w-0 items-center gap-2">
        {renderLeadingIcon()}
        <span className="truncate font-medium">{tab.title}</span>
      </div>

      <button
        type="button"
        onClick={handleClose}
        aria-label={`Close ${tab.title}`}
        className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md transition-all duration-150 ${
          isActive
            ? 'text-[#929FB5] hover:bg-[#1D2B48] hover:text-[#F5F7FC]'
            : 'text-[#929FB5]/60 opacity-0 group-hover:opacity-100 hover:bg-[#1D2B48] hover:text-[#F5F7FC]'
        }`}
      >
        <X className="h-3 w-3" />
      </button>
    </div>
  );
}
