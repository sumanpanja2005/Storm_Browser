import {
  Search,
  X,
  Bookmark,
  History,
  Download,
  Settings,
  ArrowLeft,
  AlertTriangle,
  WifiOff,
  ShieldAlert,
  RotateCw,
  Home,
  Check,
} from 'lucide-react';
import stormLogo from '../assets/storm-logo.svg';
import QuickAccess from '../components/QuickAccess';
import SearchResultsPage from './SearchResultsPage';

const SECTION_PLACEHOLDERS = {
  bookmarks: {
    title: 'Bookmarks',
    icon: Bookmark,
    description:
      'Saved websites and organized folders will appear here once bookmark storage is connected in a later milestone.',
  },
  history: {
    title: 'History',
    icon: History,
    description:
      'Browsing history across sessions will be stored and searchable here in a later milestone.',
  },
  downloads: {
    title: 'Downloads',
    icon: Download,
    description:
      'Active file transfers and completed downloads will appear here in a future milestone.',
  },
  settings: {
    title: 'Settings',
    icon: Settings,
    description:
      'Browser preferences, privacy controls, and search engine options are visually reserved for upcoming milestones.',
  },
};

const DEFAULT_ENGINE_OPTIONS = [
  { id: 'google', label: 'Google', description: 'Google Web Search' },
  { id: 'duckduckgo', label: 'DuckDuckGo', description: 'Privacy-focused web search' },
  { id: 'brave', label: 'Brave Search', description: 'Independent privacy-first search' },
];

export default function HomePage({
  viewportRef,
  activeNav,
  onSelectNav,
  activeTab,
  searchQuery,
  onSearchQueryChange,
  onNavigate,
  onSearch,
  onLoadMoreSearch,
  onOpenExternalSearch,
  onReload,
  onGoHome,
  settings,
  onUpdateSearchEngine,
}) {
  const handleSearchSubmit = (event) => {
    event.preventDefault();
    const trimmed = searchQuery.trim();
    if (!trimmed) return;
    onNavigate?.(trimmed);
  };

  const handleShortcutSelect = (site) => {
    onNavigate?.(site.url);
  };

  if (activeNav === 'settings') {
    const engines =
      Array.isArray(settings?.searchEngines) && settings.searchEngines.length > 0
        ? settings.searchEngines
        : DEFAULT_ENGINE_OPTIONS;
    const currentEngine = settings?.defaultSearchEngine || 'google';

    return (
      <main
        ref={viewportRef}
        data-view-host="primary"
        className="storm-scrollbar relative flex flex-1 flex-col items-center overflow-y-auto bg-[#060B18] px-6 py-10"
      >
        <div className="animate-storm-fade-up w-full max-w-2xl rounded-2xl border border-[#1C2842] bg-[#10182A] p-7 shadow-[0_12px_36px_rgba(3,7,18,0.5)]">
          <div className="flex items-center justify-between gap-4 border-b border-[#1C2842] pb-5">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#3478F6]/30 bg-[#131E33] text-[#65A5FF]">
                <Settings className="h-5 w-5" />
              </div>
              <div>
                <h1 className="text-lg font-semibold text-[#F5F7FC]">Settings</h1>
                <p className="text-xs text-[#929FB5]">Configure your default browsing preferences</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onSelectNav('home')}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#1C2842] bg-[#131E33] px-3 py-1.5 text-xs font-medium text-[#F5F7FC] transition-colors hover:border-[#3478F6]/40"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back
            </button>
          </div>

          <section className="mt-6">
            <h2 className="text-sm font-semibold text-[#F5F7FC]">Default Search Engine</h2>
            <p className="mt-1 text-xs text-[#929FB5]">
              Used automatically when searching from the address bar or home page without a custom
              search API key.
            </p>

            <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              {engines.map((engine) => {
                const isSelected = currentEngine === engine.id;
                return (
                  <button
                    key={engine.id}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => onUpdateSearchEngine?.(engine.id)}
                    className={`flex cursor-pointer flex-col items-start rounded-xl border p-3.5 text-left transition-all duration-150 ${
                      isSelected
                        ? 'border-[#3478F6]/60 bg-[#3478F6]/14 shadow-[0_0_16px_rgba(52,120,246,0.16)]'
                        : 'border-[#1C2842] bg-[#131E33] hover:border-[#3478F6]/35'
                    }`}
                  >
                    <div className="flex w-full items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#F5F7FC]">{engine.label}</span>
                      {isSelected && <Check className="h-3.5 w-3.5 text-[#65A5FF]" />}
                    </div>
                    <span className="mt-1 text-[11px] text-[#929FB5]">{engine.description}</span>
                  </button>
                );
              })}
            </div>
          </section>

          <p className="mt-6 border-t border-[#1C2842] pt-4 text-[11px] text-[#929FB5]/80">
            Additional privacy controls, theme options, and download settings are planned for a
            future release.
          </p>
        </div>
      </main>
    );
  }

  if (activeNav !== 'home' && SECTION_PLACEHOLDERS[activeNav]) {
    const section = SECTION_PLACEHOLDERS[activeNav];
    const SectionIcon = section.icon;

    return (
      <main
        ref={viewportRef}
        data-view-host="primary"
        className="storm-scrollbar relative flex flex-1 flex-col items-center justify-center overflow-y-auto bg-[#060B18] px-6 py-10"
      >
        <div className="animate-storm-fade-up flex w-full max-w-md flex-col items-center rounded-2xl border border-[#1C2842] bg-[#10182A] p-8 text-center shadow-[0_12px_36px_rgba(3,7,18,0.5)]">
          <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl border border-[#3478F6]/30 bg-[#131E33] text-[#65A5FF]">
            <SectionIcon className="h-5 w-5" />
          </div>
          <h1 className="text-xl font-semibold text-[#F5F7FC]">{section.title}</h1>
          <p className="mt-2 text-xs leading-relaxed text-[#929FB5]">{section.description}</p>
          <button
            type="button"
            onClick={() => onSelectNav('home')}
            className="mt-6 inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[#3478F6] px-4 py-2 text-xs font-medium text-[#F5F7FC] transition-colors hover:bg-[#4987F8]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Return to Active Tab
          </button>
        </div>
      </main>
    );
  }

  if (activeTab?.loadError) {
    const { url, errorKind, errorTitle, errorDescription } = activeTab.loadError;
    const isOffline = errorKind === 'offline';
    const isSsl = errorKind === 'ssl';
    const ErrorIcon = isOffline ? WifiOff : isSsl ? ShieldAlert : AlertTriangle;
    const iconAccent = isOffline
      ? 'border-amber-500/30 bg-amber-500/10 text-amber-400'
      : 'border-rose-500/30 bg-rose-500/10 text-rose-400';

    return (
      <main
        ref={viewportRef}
        data-view-host="primary"
        className="storm-scrollbar relative flex flex-1 flex-col items-center justify-center overflow-y-auto bg-[#060B18] px-6 py-10"
      >
        <div className="animate-storm-fade-up flex w-full max-w-lg flex-col items-center rounded-2xl border border-[#1C2842] bg-[#10182A] p-8 text-center shadow-[0_12px_36px_rgba(3,7,18,0.55)]">
          <div className={`mb-4 flex h-12 w-12 items-center justify-center rounded-2xl border ${iconAccent}`}>
            <ErrorIcon className="h-5 w-5" />
          </div>
          <h1 className="text-lg font-semibold text-[#F5F7FC]">
            {errorTitle || "This site can't be reached"}
          </h1>
          {url && (
            <p className="mt-2 max-w-full truncate rounded-lg bg-[#060B18] px-3 py-1 text-xs text-[#65A5FF]">
              {url}
            </p>
          )}
          <p className="mt-2.5 text-xs leading-relaxed text-[#929FB5]">
            {errorDescription || 'STORM could not load this page. Check the address or try again.'}
          </p>

          <div className="mt-6 flex items-center gap-2.5">
            <button
              type="button"
              onClick={onReload}
              className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[#3478F6] px-4 py-2 text-xs font-medium text-[#F5F7FC] transition-colors hover:bg-[#4987F8]"
            >
              <RotateCw className="h-3.5 w-3.5" />
              Retry
            </button>
            <button
              type="button"
              onClick={onGoHome}
              className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-[#1C2842] bg-[#131E33] px-4 py-2 text-xs font-medium text-[#F5F7FC] transition-colors hover:border-[#3478F6]/40"
            >
              <Home className="h-3.5 w-3.5" />
              Back to Home
            </button>
          </div>
        </div>
      </main>
    );
  }

  if (activeTab?.pageMode === 'search') {
    return (
      <SearchResultsPage
        viewportRef={viewportRef}
        searchState={activeTab.searchState}
        isLoading={Boolean(activeTab.isLoading)}
        onSearch={(q, category) => onSearch?.(q, category)}
        onCategoryChange={(category) =>
          onSearch?.(activeTab.searchState?.query || '', category)
        }
        onLoadMore={onLoadMoreSearch}
        onOpenResult={(url) => onNavigate?.(url)}
        onOpenExternalSearch={onOpenExternalSearch}
        onGoHome={onGoHome}
      />
    );
  }

  // When a live website is active in WebContentsView, keep the host surface clean underneath it.
  if (activeTab && !activeTab.isHome) {
    return (
      <main
        ref={viewportRef}
        data-view-host="primary"
        className="relative flex flex-1 flex-col items-center justify-center overflow-hidden bg-[#060B18]"
      >
        <div className="flex flex-col items-center gap-2 text-center text-xs text-[#929FB5]">
          <span className="h-2 w-2 animate-pulse rounded-full bg-[#3478F6]" />
          <span>{activeTab.isLoading ? 'Loading page...' : activeTab.url}</span>
        </div>
      </main>
    );
  }

  return (
    <main
      ref={viewportRef}
      data-view-host="primary"
      className="storm-scrollbar relative flex flex-1 flex-col items-center overflow-y-auto bg-[#060B18] px-6 py-10 sm:py-12"
    >
      {/* Subtle ambient Midnight / Electric Blue glow */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="animate-storm-glow absolute left-1/2 top-24 h-72 w-[460px] -translate-x-1/2 rounded-full bg-[#3478F6]/12 blur-[120px]" />
      </div>

      <div className="relative z-10 my-auto flex w-full max-w-4xl flex-col items-center">
        {/* Hero: Logo + Heading + Tagline */}
        <div className="animate-storm-fade-up flex flex-col items-center text-center">
          <div className="mb-5 flex h-16 w-16 items-center justify-center rounded-2xl border border-[#3478F6]/30 bg-[#10182A] p-2.5 shadow-[0_0_32px_rgba(52,120,246,0.22)]">
            <img src={stormLogo} alt="STORM Browser logo" className="h-full w-full" draggable={false} />
          </div>

          <h1 className="text-4xl font-semibold tracking-tight text-[#F5F7FC] sm:text-5xl">
            STORM
          </h1>
          <p className="mt-2 text-sm font-medium tracking-wide text-[#929FB5] sm:text-base">
            Your Web. Your Way.
          </p>
        </div>

        {/* Central Search Box */}
        <form
          onSubmit={handleSearchSubmit}
          className="animate-storm-fade-up-delayed mt-8 w-full max-w-2xl"
        >
          <div className="flex h-13 items-center gap-2 rounded-2xl border border-[#1C2842] bg-[#10182A] p-1.5 pl-4 shadow-[0_8px_30px_rgba(3,7,18,0.45)] transition-all duration-150 hover:border-[#2A3B5E] focus-within:border-[#3478F6] focus-within:shadow-[0_0_0_3px_rgba(52,120,246,0.16),0_10px_32px_rgba(3,7,18,0.5)]">
            <Search className="h-4.5 w-4.5 shrink-0 text-[#929FB5]" aria-hidden="true" />

            <input
              type="text"
              value={searchQuery}
              onChange={(event) => onSearchQueryChange(event.target.value)}
              placeholder="Search the web or enter a URL"
              aria-label="Homepage search"
              className="w-full bg-transparent text-sm text-[#F5F7FC] placeholder-[#929FB5]/75 outline-none"
            />

            {searchQuery && (
              <button
                type="button"
                onClick={() => onSearchQueryChange('')}
                aria-label="Clear search"
                className="flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-lg text-[#929FB5] transition-colors hover:bg-[#131E33] hover:text-[#F5F7FC]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}

            <button
              type="submit"
              className="inline-flex h-10 shrink-0 cursor-pointer items-center gap-1.5 rounded-xl bg-[#3478F6] px-4 text-xs font-semibold text-[#F5F7FC] shadow-[0_0_18px_rgba(52,120,246,0.3)] transition-all duration-150 hover:bg-[#4987F8]"
            >
              <Search className="h-3.5 w-3.5" />
              <span>Search</span>
            </button>
          </div>
        </form>

        {/* Quick Access Grid */}
        <div className="animate-storm-fade-up-delayed mt-10 flex w-full justify-center">
          <QuickAccess onSelectShortcut={handleShortcutSelect} />
        </div>
      </div>
    </main>
  );
}
