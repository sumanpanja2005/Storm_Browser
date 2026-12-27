import { useState, useRef, useEffect } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  RotateCw,
  Bookmark,
  Download,
  History,
  MoreVertical,
  PanelLeft,
  Plus,
  Sparkles,
  Settings,
  Home,
  X,
} from 'lucide-react';
import AddressBar from './AddressBar';
import AIButton from './AIButton';

function ToolbarIconButton({
  icon: Icon,
  label,
  isActive = false,
  disabled = false,
  onClick,
  className = '',
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      aria-label={label}
      title={label}
      className={`flex h-8 w-8 items-center justify-center rounded-lg transition-all duration-150 ${
        disabled
          ? 'cursor-not-allowed text-[#929FB5]/35'
          : isActive
            ? 'cursor-pointer bg-[#3478F6]/15 text-[#65A5FF]'
            : 'cursor-pointer text-[#929FB5] hover:bg-[#131E33] hover:text-[#F5F7FC]'
      } ${className}`}
    >
      <Icon className="h-4 w-4" />
    </button>
  );
}

export default function NavigationToolbar({
  addressInputRef,
  addressValue,
  onAddressChange,
  onAddressSubmit,
  onAddressReset,
  zoomFactor = 1,
  onResetZoom,
  canGoBack,
  canGoForward,
  isLoading,
  isHome,
  onGoBack,
  onGoForward,
  onReload,
  onStopLoading,
  onGoHome,
  isSidebarOpen,
  onToggleSidebar,
  isAiOpen,
  onToggleAi,
  activeNav,
  onSelectNav,
  onNewTab,
  onMenuOpenChange,
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef(null);

  const setMenuVisible = (nextOpen) => {
    setMenuOpen(nextOpen);
    onMenuOpenChange?.(nextOpen);
  };

  useEffect(() => {
    if (!menuOpen) return undefined;
    const handleClickOutside = (event) => {
      if (menuRef.current && !menuRef.current.contains(event.target)) {
        setMenuVisible(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [menuOpen]);

  return (
    <div className="relative z-20 flex h-12 w-full shrink-0 items-center gap-2 border-b border-[#1C2842] bg-[#10182A] px-3">
      {/* Left navigation & sidebar controls */}
      <div className="flex items-center gap-1">
        <ToolbarIconButton
          icon={PanelLeft}
          label={isSidebarOpen ? 'Hide sidebar' : 'Show sidebar'}
          isActive={isSidebarOpen}
          onClick={onToggleSidebar}
        />

        <div className="mx-1 h-4 w-px bg-[#1C2842]" />

        <ToolbarIconButton
          icon={ArrowLeft}
          label="Back"
          disabled={!canGoBack}
          onClick={onGoBack}
        />
        <ToolbarIconButton
          icon={ArrowRight}
          label="Forward"
          disabled={!canGoForward}
          onClick={onGoForward}
        />
        <ToolbarIconButton
          icon={isLoading ? X : RotateCw}
          label={isLoading ? 'Stop loading' : 'Reload'}
          disabled={isHome}
          onClick={isLoading ? onStopLoading : onReload}
          className={isLoading ? 'text-[#65A5FF]' : ''}
        />
        <ToolbarIconButton
          icon={Home}
          label="STORM Home"
          isActive={isHome && activeNav === 'home'}
          onClick={onGoHome}
        />
      </div>

      {/* Center rounded address & search bar */}
      <div className="mx-auto flex w-full max-w-3xl flex-1 items-center px-1">
        <AddressBar
          inputRef={addressInputRef}
          value={addressValue}
          onChange={onAddressChange}
          onSubmit={onAddressSubmit}
          onReset={onAddressReset}
          isLoading={isLoading}
          zoomFactor={zoomFactor}
          onResetZoom={onResetZoom}
        />
      </div>

      {/* Right utility actions, AI button, and browser menu */}
      <div className="flex items-center gap-1">
        <ToolbarIconButton
          icon={Bookmark}
          label="Bookmarks"
          isActive={activeNav === 'bookmarks'}
          onClick={() => onSelectNav('bookmarks')}
        />
        <ToolbarIconButton
          icon={Download}
          label="Downloads"
          isActive={activeNav === 'downloads'}
          onClick={() => onSelectNav('downloads')}
        />
        <ToolbarIconButton
          icon={History}
          label="History"
          isActive={activeNav === 'history'}
          onClick={() => onSelectNav('history')}
        />

        <div className="mx-1 h-4 w-px bg-[#1C2842]" />

        <AIButton isOpen={isAiOpen} onToggle={onToggleAi} />

        <div className="relative" ref={menuRef}>
          <ToolbarIconButton
            icon={MoreVertical}
            label="Browser menu"
            isActive={menuOpen}
            onClick={() => setMenuVisible(!menuOpen)}
          />

          {menuOpen && (
            <div className="absolute right-0 top-10 w-52 rounded-xl border border-[#1C2842] bg-[#10182A] p-1.5 shadow-[0_12px_32px_rgba(3,7,18,0.65)]">
              <button
                type="button"
                onClick={() => {
                  onNewTab();
                  setMenuVisible(false);
                }}
                className="flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs text-[#F5F7FC] transition-colors hover:bg-[#131E33]"
              >
                <Plus className="h-3.5 w-3.5 text-[#65A5FF]" />
                New Tab
              </button>

              <button
                type="button"
                onClick={() => {
                  onToggleSidebar();
                  setMenuVisible(false);
                }}
                className="flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs text-[#F5F7FC] transition-colors hover:bg-[#131E33]"
              >
                <PanelLeft className="h-3.5 w-3.5 text-[#65A5FF]" />
                {isSidebarOpen ? 'Collapse Sidebar' : 'Expand Sidebar'}
              </button>

              <button
                type="button"
                onClick={() => {
                  onToggleAi();
                  setMenuVisible(false);
                }}
                className="flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs text-[#F5F7FC] transition-colors hover:bg-[#131E33]"
              >
                <Sparkles className="h-3.5 w-3.5 text-[#65A5FF]" />
                {isAiOpen ? 'Close STORM AI' : 'Open STORM AI'}
              </button>

              <div className="my-1 h-px bg-[#1C2842]" />

              <button
                type="button"
                onClick={() => {
                  onSelectNav('settings');
                  setMenuVisible(false);
                }}
                className="flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs text-[#929FB5] transition-colors hover:bg-[#131E33] hover:text-[#F5F7FC]"
              >
                <Settings className="h-3.5 w-3.5" />
                Settings
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
