import { useEffect, useState } from 'react';
import {
  Search,
  X,
  Globe,
  Image as ImageIcon,
  PlaySquare,
  Newspaper,
  ExternalLink,
  AlertCircle,
  FlaskConical,
  Loader2,
  RotateCw,
} from 'lucide-react';
import stormLogo from '../assets/storm-logo.svg';

const CATEGORIES = [
  { id: 'all', label: 'All', icon: Globe },
  { id: 'images', label: 'Images', icon: ImageIcon },
  { id: 'videos', label: 'Videos', icon: PlaySquare },
  { id: 'news', label: 'News', icon: Newspaper },
];

function ResultFavicon({ src }) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (src && !failed) {
    return (
      <img
        src={src}
        alt=""
        onError={() => setFailed(true)}
        className="h-4 w-4 shrink-0 rounded-sm object-contain"
        draggable={false}
      />
    );
  }

  return <Globe className="h-4 w-4 shrink-0 text-[#65A5FF]" />;
}

export default function SearchResultsPage({
  viewportRef,
  searchState,
  isLoading,
  onSearch,
  onCategoryChange,
  onLoadMore,
  onOpenResult,
  onOpenExternalSearch,
  onGoHome,
}) {
  const query = searchState?.query || '';
  const activeCategory = searchState?.category || 'all';
  const results = searchState?.results || [];
  const hasMore = Boolean(searchState?.hasMore);
  const error = searchState?.error || null;
  const provider = searchState?.provider || null;

  const [localQuery, setLocalQuery] = useState(query);

  useEffect(() => {
    setLocalQuery(query);
  }, [query]);

  const handleSubmit = (event) => {
    event.preventDefault();
    const inputEl = event.currentTarget.elements?.namedItem('searchQuery');
    const rawValue = typeof inputEl?.value === 'string' ? inputEl.value : localQuery;
    const trimmed = rawValue.trim();
    if (!trimmed) return;
    onSearch?.(trimmed, activeCategory);
  };

  return (
    <main
      ref={viewportRef}
      data-view-host="primary"
      className="storm-scrollbar relative flex flex-1 flex-col overflow-y-auto bg-[#060B18] text-[#F5F7FC]"
    >
      {/* Top STORM Search Header */}
      <div className="sticky top-0 z-10 border-b border-[#1C2842] bg-[#080F20]/95 px-6 pt-5 pb-0 backdrop-blur-md">
        <div className="mx-auto flex w-full max-w-4xl flex-col gap-4">
          <div className="flex flex-wrap items-center gap-4">
            <button
              type="button"
              onClick={onGoHome}
              title="Back to STORM Home"
              className="flex shrink-0 cursor-pointer items-center gap-2.5 rounded-xl px-1.5 py-1 transition-opacity hover:opacity-90"
            >
              <img
                src={stormLogo}
                alt="STORM"
                className="h-7 w-7 rounded-lg shadow-[0_0_16px_rgba(52,120,246,0.3)]"
                draggable={false}
              />
              <span className="text-base font-semibold tracking-tight text-[#F5F7FC]">
                STORM <span className="font-normal text-[#65A5FF]">Search</span>
              </span>
            </button>

            <form onSubmit={handleSubmit} className="min-w-[260px] flex-1">
              <div className="flex h-11 items-center gap-2 rounded-2xl border border-[#1C2842] bg-[#10182A] p-1 pl-3.5 transition-all duration-150 hover:border-[#2A3B5E] focus-within:border-[#3478F6] focus-within:shadow-[0_0_0_3px_rgba(52,120,246,0.16)]">
                <Search className="h-4 w-4 shrink-0 text-[#929FB5]" aria-hidden="true" />

                <input
                  type="text"
                  name="searchQuery"
                  value={localQuery}
                  onChange={(event) => setLocalQuery(event.target.value)}
                  placeholder="Search with STORM..."
                  aria-label="STORM search query"
                  className="w-full bg-transparent text-sm text-[#F5F7FC] placeholder-[#929FB5]/75 outline-none"
                />

                {localQuery && (
                  <button
                    type="button"
                    onClick={() => setLocalQuery('')}
                    aria-label="Clear search query"
                    className="flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-lg text-[#929FB5] transition-colors hover:bg-[#131E33] hover:text-[#F5F7FC]"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}

                <button
                  type="submit"
                  className="inline-flex h-8.5 shrink-0 cursor-pointer items-center gap-1.5 rounded-xl bg-[#3478F6] px-3.5 text-xs font-semibold text-[#F5F7FC] transition-colors hover:bg-[#4987F8]"
                >
                  <span>Search</span>
                </button>
              </div>
            </form>

            <button
              type="button"
              onClick={() => onOpenExternalSearch?.(query || localQuery, activeCategory)}
              title="Open standard Google Search webpage in Chromium"
              className="inline-flex h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border border-[#1C2842] bg-[#10182A] px-3 text-xs font-medium text-[#929FB5] transition-colors hover:border-[#3478F6]/40 hover:text-[#F5F7FC]"
            >
              <ExternalLink className="h-3.5 w-3.5 text-[#65A5FF]" />
              <span>Google Web</span>
            </button>
          </div>

          {/* Search Categories */}
          <nav aria-label="Search categories" className="flex items-center gap-1">
            {CATEGORIES.map(({ id, label, icon: Icon }) => {
              const isSelected = activeCategory === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => onCategoryChange?.(id)}
                  aria-pressed={isSelected}
                  className={`relative flex cursor-pointer items-center gap-1.5 px-3.5 py-2.5 text-xs font-medium transition-colors ${
                    isSelected ? 'text-[#65A5FF]' : 'text-[#929FB5] hover:text-[#F5F7FC]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{label}</span>
                  {isSelected && (
                    <span className="absolute inset-x-2 bottom-0 h-[2px] rounded-full bg-[#3478F6]" />
                  )}
                </button>
              );
            })}
          </nav>
        </div>
      </div>

      {/* Search Body */}
      <div className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-5 px-6 py-6">
        {/* Provider Attribution / Development Mock Disclosure */}
        {provider?.isMock ? (
          <div
            role="status"
            data-testid="mock-search-banner"
            className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-500/25 bg-[#11192E] px-4 py-3 text-xs text-amber-100"
          >
            <div className="flex items-start gap-2.5">
              <FlaskConical className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
              <div>
                <span className="font-semibold text-amber-300">Development Mock Data: </span>
                <span className="text-[#929FB5]">
                  No live search API key is configured. Showing clearly labelled placeholder results
                  for development testing. Clicking any result opens the real website in Chromium.
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onOpenExternalSearch?.(query, activeCategory)}
              className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border border-amber-400/30 bg-amber-500/10 px-3 py-1.5 text-xs font-medium text-amber-200 transition-colors hover:bg-amber-500/20"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              Open Live Google Search
            </button>
          </div>
        ) : provider?.name ? (
          <div className="flex items-center justify-between text-xs text-[#929FB5]">
            <span>
              Results for <strong className="font-medium text-[#F5F7FC]">{query}</strong>
            </span>
            <span className="rounded-full border border-[#1C2842] bg-[#10182A] px-2.5 py-0.5 text-[11px]">
              {provider.name}
            </span>
          </div>
        ) : null}

        {/* Loading Skeleton */}
        {isLoading && results.length === 0 && (
          <div data-testid="search-loading-state" className="flex flex-col gap-3.5">
            {[1, 2, 3, 4].map((n) => (
              <div
                key={n}
                className="animate-pulse rounded-2xl border border-[#1C2842] bg-[#10182A] p-4"
              >
                <div className="flex items-center gap-2">
                  <div className="h-4 w-4 rounded bg-[#1C2842]" />
                  <div className="h-3 w-40 rounded bg-[#1C2842]" />
                </div>
                <div className="mt-3 h-4 w-2/3 rounded bg-[#1C2842]" />
                <div className="mt-2 h-3 w-full rounded bg-[#131E33]" />
                <div className="mt-1.5 h-3 w-4/5 rounded bg-[#131E33]" />
              </div>
            ))}
          </div>
        )}

        {/* Search Error State */}
        {!isLoading && error && (
          <div
            data-testid="search-error-state"
            className="flex flex-col items-center rounded-2xl border border-rose-500/25 bg-[#10182A] p-8 text-center"
          >
            <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-2xl border border-rose-500/30 bg-rose-500/10 text-rose-400">
              <AlertCircle className="h-5 w-5" />
            </div>
            <h2 className="text-base font-semibold text-[#F5F7FC]">
              Unable to load native STORM search results
            </h2>
            <p className="mt-1.5 max-w-lg text-xs leading-relaxed text-[#929FB5]">{error}</p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={() => onSearch?.(query, activeCategory)}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#1C2842] bg-[#131E33] px-4 py-2 text-xs font-medium text-[#F5F7FC] transition-colors hover:border-[#3478F6]/45"
              >
                <RotateCw className="h-3.5 w-3.5" />
                Retry
              </button>
              <button
                type="button"
                onClick={() => onOpenExternalSearch?.(query, activeCategory)}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#3478F6] px-4 py-2 text-xs font-medium text-[#F5F7FC] transition-colors hover:bg-[#4987F8]"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                Open in Google Search
              </button>
            </div>
          </div>
        )}

        {/* Empty Results State */}
        {!isLoading && !error && results.length === 0 && (
          <div
            data-testid="search-empty-state"
            className="flex flex-col items-center rounded-2xl border border-[#1C2842] bg-[#10182A] p-8 text-center"
          >
            <Search className="mb-3 h-7 w-7 text-[#65A5FF]" />
            <h2 className="text-base font-semibold text-[#F5F7FC]">
              No results found for &ldquo;{query}&rdquo;
            </h2>
            <p className="mt-1.5 text-xs text-[#929FB5]">
              Try adjusting your search keywords, switching categories, or opening Google Search.
            </p>
            <button
              type="button"
              onClick={() => onOpenExternalSearch?.(query, activeCategory)}
              className="mt-5 inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#3478F6] px-4 py-2 text-xs font-medium text-[#F5F7FC] transition-colors hover:bg-[#4987F8]"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              Open in Google Search
            </button>
          </div>
        )}

        {/* Image Category Grid */}
        {!error && results.length > 0 && activeCategory === 'images' && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {results.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => onOpenResult?.(item.url)}
                className="group flex cursor-pointer flex-col overflow-hidden rounded-2xl border border-[#1C2842] bg-[#131E33] text-left transition-all duration-150 hover:-translate-y-0.5 hover:border-[#3478F6]/45 hover:shadow-[0_8px_24px_rgba(6,11,24,0.45)]"
              >
                <div className="flex h-36 w-full items-center justify-center overflow-hidden bg-[#0A1222]">
                  {item.thumbnailUrl ? (
                    <img
                      src={item.thumbnailUrl}
                      alt={item.title}
                      className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
                    />
                  ) : (
                    <ImageIcon className="h-8 w-8 text-[#65A5FF]/60" />
                  )}
                </div>
                <div className="p-3.5">
                  <div className="flex items-center gap-2 text-[11px] text-[#929FB5]">
                    <ResultFavicon src={item.favicon} />
                    <span className="truncate">{item.sourceName || item.domain}</span>
                  </div>
                  <h3 className="mt-1.5 line-clamp-1 text-sm font-medium text-[#F5F7FC] group-hover:text-[#65A5FF]">
                    {item.title}
                  </h3>
                  <p className="mt-1 line-clamp-2 text-xs text-[#929FB5]">{item.snippet}</p>
                </div>
              </button>
            ))}
          </div>
        )}

        {/* Standard All / Videos / News Results List */}
        {!error && results.length > 0 && activeCategory !== 'images' && (
          <div className="flex flex-col gap-3.5">
            {results.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => onOpenResult?.(item.url)}
                data-testid="search-result-card"
                className="group flex w-full cursor-pointer items-start gap-4 rounded-2xl border border-[#1C2842] bg-[#10182A] p-4 text-left transition-all duration-150 hover:border-[#3478F6]/45 hover:bg-[#131E33] hover:shadow-[0_6px_24px_rgba(6,11,24,0.45)]"
              >
                {activeCategory === 'videos' && (
                  <div className="relative flex h-24 w-40 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-[#1C2842] bg-[#060B18]">
                    {item.thumbnailUrl ? (
                      <img
                        src={item.thumbnailUrl}
                        alt=""
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <PlaySquare className="h-7 w-7 text-[#65A5FF]/70" />
                    )}
                    {item.duration && (
                      <span className="absolute bottom-1.5 right-1.5 rounded bg-black/80 px-1.5 py-0.5 text-[10px] font-medium text-white">
                        {item.duration}
                      </span>
                    )}
                  </div>
                )}

                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 text-xs text-[#929FB5]">
                    <ResultFavicon src={item.favicon} />
                    <span className="truncate font-medium text-[#F5F7FC]/85">
                      {item.sourceName || item.domain}
                    </span>
                    <span className="text-[#929FB5]/50">&bull;</span>
                    <span className="truncate text-[11px] text-[#929FB5]">{item.displayUrl}</span>
                    {item.publishedAt && (
                      <>
                        <span className="text-[#929FB5]/50">&bull;</span>
                        <span className="shrink-0 text-[11px] text-[#929FB5]">
                          {item.publishedAt}
                        </span>
                      </>
                    )}
                  </div>

                  <h3 className="mt-1.5 text-base font-semibold text-[#65A5FF] group-hover:underline">
                    {item.title}
                  </h3>

                  {item.snippet && (
                    <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-[#929FB5]">
                      {item.snippet}
                    </p>
                  )}
                </div>
              </button>
            ))}
          </div>
        )}

        {/* Load More Pagination */}
        {!error && hasMore && (
          <div className="flex justify-center pt-2 pb-4">
            <button
              type="button"
              disabled={isLoading}
              onClick={onLoadMore}
              className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-[#1C2842] bg-[#10182A] px-5 py-2.5 text-xs font-medium text-[#F5F7FC] transition-colors hover:border-[#3478F6]/45 hover:bg-[#131E33] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isLoading ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-[#65A5FF]" />
                  <span>Loading more...</span>
                </>
              ) : (
                <span>Load more results</span>
              )}
            </button>
          </div>
        )}
      </div>
    </main>
  );
}
