import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ShieldAlert, X } from 'lucide-react';
import TitleBar from './components/TitleBar';
import TabBar from './components/TabBar';
import NavigationToolbar from './components/NavigationToolbar';
import Sidebar from './components/Sidebar';
import AIAssistantPanel from './components/AIAssistantPanel';
import FindBar from './components/FindBar';
import HomePage from './pages/HomePage';

const FALLBACK_TABS = [
  {
    id: 'tab-1',
    title: 'STORM Home',
    url: '',
    favicon: '',
    isHome: true,
    isLoading: false,
    canGoBack: false,
    canGoForward: false,
    loadError: null,
    isActive: true,
  },
];

export default function App() {
  const [appInfo, setAppInfo] = useState(null);
  const [tabs, setTabs] = useState(FALLBACK_TABS);
  const [activeTabId, setActiveTabId] = useState('tab-1');
  const [addressInput, setAddressInput] = useState('');
  const [searchQueries, setSearchQueries] = useState({});
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const [activeNav, setActiveNav] = useState('home');
  const [isAiOpen, setIsAiOpen] = useState(false);
  const [isToolbarMenuOpen, setIsToolbarMenuOpen] = useState(false);
  const [navigationAlert, setNavigationAlert] = useState(null);
  const [isFindOpen, setIsFindOpen] = useState(false);
  const [findQuery, setFindQuery] = useState('');
  const [findFocusTrigger, setFindFocusTrigger] = useState(0);
  const [settings, setSettings] = useState({
    defaultSearchEngine: 'google',
    searchEngines: [
      { id: 'google', label: 'Google', description: 'Google Web Search' },
      { id: 'duckduckgo', label: 'DuckDuckGo', description: 'Privacy-focused web search' },
      { id: 'brave', label: 'Brave Search', description: 'Independent privacy-first search' },
    ],
  });

  const viewportRef = useRef(null);
  const addressInputRef = useRef(null);
  const browserAPI = window.stormAPI?.browser;
  const settingsAPI = window.stormAPI?.settings;

  const activeTab = tabs.find((tab) => tab.id === activeTabId) || tabs[0];

  // Fetch system info, persisted settings & initial Electron tab state, and subscribe to live updates
  useEffect(() => {
    let mounted = true;

    if (window.stormAPI?.getAppInfo) {
      window.stormAPI
        .getAppInfo()
        .then((info) => {
          if (mounted) setAppInfo(info);
        })
        .catch(() => {});
    }

    if (settingsAPI?.get) {
      settingsAPI
        .get()
        .then((loaded) => {
          if (mounted && loaded?.defaultSearchEngine) {
            setSettings(loaded);
          }
        })
        .catch(() => {});
    }

    if (!browserAPI) {
      return () => {
        mounted = false;
      };
    }

    browserAPI
      .getTabs()
      .then((state) => {
        if (!mounted || !state?.tabs?.length) return;
        setTabs(state.tabs);
        setActiveTabId(state.activeTabId || state.tabs[0].id);
      })
      .catch(() => {});

    const unsubscribeState = browserAPI.onStateChanged((state) => {
      if (!mounted || !state?.tabs?.length) return;
      setTabs(state.tabs);
      if (state.activeTabId) {
        setActiveTabId(state.activeTabId);
      }
    });

    const unsubscribeUiCommand = browserAPI.onUiCommand
      ? browserAPI.onUiCommand((payload) => {
          if (!mounted || !payload?.command) return;
          if (payload.command === 'focus-address-bar') {
            requestAnimationFrame(() => {
              addressInputRef.current?.focus();
              addressInputRef.current?.select();
            });
          } else if (payload.command === 'open-find') {
            setIsFindOpen(true);
            setFindFocusTrigger((n) => n + 1);
          }
        })
      : () => {};

    return () => {
      mounted = false;
      unsubscribeState();
      unsubscribeUiCommand();
    };
  }, [browserAPI, settingsAPI]);

  // Keep the address bar synchronized when switching tabs, searching, or when Chromium navigates
  useLayoutEffect(() => {
    if (activeTab?.pageMode === 'search') {
      setAddressInput(activeTab.searchState?.query || '');
    } else {
      setAddressInput(activeTab?.url || '');
    }
  }, [activeTab?.id, activeTab?.pageMode, activeTab?.url, activeTab?.searchState?.query]);

  // Measure the exact browser content viewport and sync WebContentsView bounds to Main Process
  const syncViewportBounds = useCallback(() => {
    if (!browserAPI?.setViewBounds || !viewportRef.current) return;
    const rect = viewportRef.current.getBoundingClientRect();
    browserAPI
      .setViewBounds({
        x: Math.round(rect.left),
        y: Math.round(rect.top),
        width: Math.round(rect.width),
        height: Math.round(rect.height),
      })
      .catch(() => {});
  }, [browserAPI]);

  useEffect(() => {
    const element = viewportRef.current;
    if (!element || !browserAPI?.setViewBounds) return undefined;

    syncViewportBounds();

    const observer = new ResizeObserver(() => {
      syncViewportBounds();
    });
    observer.observe(element);
    window.addEventListener('resize', syncViewportBounds);

    return () => {
      observer.disconnect();
      window.removeEventListener('resize', syncViewportBounds);
    };
  }, [browserAPI, syncViewportBounds, activeNav, navigationAlert, isFindOpen]);

  // Temporarily hide WebContentsView when non-home sidebar overlays or toolbar dropdowns are open
  useEffect(() => {
    if (!browserAPI?.setViewsSuppressed) return;
    const shouldSuppress = activeNav !== 'home' || isToolbarMenuOpen;
    browserAPI.setViewsSuppressed(shouldSuppress).catch(() => {});
  }, [browserAPI, activeNav, isToolbarMenuOpen]);

  const handleNewTab = async () => {
    setNavigationAlert(null);
    setActiveNav('home');
    if (browserAPI) {
      await browserAPI.createTab();
    }
  };

  const handleSelectTab = async (tabId) => {
    setNavigationAlert(null);
    setActiveNav('home');
    if (browserAPI) {
      await browserAPI.switchTab(tabId);
    } else {
      setActiveTabId(tabId);
    }
  };

  const handleCloseTab = async (tabId) => {
    setNavigationAlert(null);
    if (browserAPI) {
      await browserAPI.closeTab(tabId);
    }
  };

  const handleNavigate = async (rawInput) => {
    const target = typeof rawInput === 'string' ? rawInput.trim() : '';
    if (!target) return;

    setNavigationAlert(null);
    setActiveNav('home');

    if (browserAPI) {
      const result = await browserAPI.navigate(target);
      if (result && !result.ok && !result.cancelled && result.mode !== 'search') {
        setNavigationAlert(result.error || 'Unable to navigate to that address.');
      }
    }
  };

  const handleSearch = async (query, category = 'all') => {
    const clean = typeof query === 'string' ? query.trim() : '';
    if (!clean || !browserAPI?.search) return;
    setNavigationAlert(null);
    setActiveNav('home');
    await browserAPI.search({ query: clean, category, append: false });
  };

  const handleLoadMoreSearch = async () => {
    const q = activeTab?.searchState?.query;
    const cat = activeTab?.searchState?.category || 'all';
    if (!q || !browserAPI?.search) return;
    await browserAPI.search({ query: q, category: cat, append: true });
  };

  const handleOpenExternalSearch = async (query, category = 'all') => {
    const clean = typeof query === 'string' ? query.trim() : '';
    if (!clean || !browserAPI?.openExternalSearch) return;
    setNavigationAlert(null);
    setActiveNav('home');
    await browserAPI.openExternalSearch({ query: clean, category });
  };

  const handleGoBack = async () => {
    setNavigationAlert(null);
    if (browserAPI) {
      await browserAPI.goBack();
    }
  };

  const handleGoForward = async () => {
    setNavigationAlert(null);
    if (browserAPI) {
      await browserAPI.goForward();
    }
  };

  const handleReload = async () => {
    setNavigationAlert(null);
    if (browserAPI) {
      await browserAPI.reload();
    }
  };

  const handleStopLoading = async () => {
    if (browserAPI?.stopLoading) {
      await browserAPI.stopLoading();
    }
  };

  const handleGoHome = async () => {
    setNavigationAlert(null);
    setActiveNav('home');
    if (browserAPI) {
      await browserAPI.goHome();
    }
  };

  const handleSelectNav = (navId) => {
    setActiveNav(navId);
    if (!isSidebarOpen) {
      setIsSidebarOpen(true);
    }
  };

  const handleFindQueryChange = (nextQuery) => {
    setFindQuery(nextQuery);
    if (!browserAPI?.findInPage) return;
    if (!nextQuery) {
      browserAPI.stopFindInPage?.(true).catch(() => {});
    } else {
      browserAPI.findInPage({ query: nextQuery, forward: true, findNext: false }).catch(() => {});
    }
  };

  const handleFindNext = () => {
    if (!findQuery || !browserAPI?.findInPage) return;
    browserAPI.findInPage({ query: findQuery, forward: true, findNext: true }).catch(() => {});
  };

  const handleFindPrev = () => {
    if (!findQuery || !browserAPI?.findInPage) return;
    browserAPI.findInPage({ query: findQuery, forward: false, findNext: true }).catch(() => {});
  };

  const handleCloseFind = () => {
    setIsFindOpen(false);
    setFindQuery('');
    browserAPI?.stopFindInPage?.(false).catch(() => {});
  };

  const handleResetZoom = () => {
    browserAPI?.setZoom?.('reset').catch(() => {});
  };

  const handleUpdateSearchEngine = async (engineId) => {
    setSettings((prev) => ({ ...prev, defaultSearchEngine: engineId }));
    if (settingsAPI?.set) {
      const result = await settingsAPI.set({ defaultSearchEngine: engineId }).catch(() => null);
      if (result?.ok && result.settings) {
        setSettings(result.settings);
      }
    }
  };

  const activeSearchQuery = searchQueries[activeTab?.id] ?? '';
  const setActiveSearchQuery = (value) => {
    if (!activeTab?.id) return;
    setSearchQueries((prev) => ({ ...prev, [activeTab.id]: value }));
  };

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-[#060B18] text-[#F5F7FC]">
      <TitleBar isSecureBridgeReady={Boolean(window.stormAPI)} />

      <TabBar
        tabs={tabs}
        activeTabId={activeTab.id}
        onSelectTab={handleSelectTab}
        onCloseTab={handleCloseTab}
        onNewTab={handleNewTab}
      />

      <NavigationToolbar
        addressInputRef={addressInputRef}
        addressValue={addressInput}
        onAddressChange={setAddressInput}
        onAddressSubmit={handleNavigate}
        onAddressReset={() =>
          setAddressInput(
            activeTab?.pageMode === 'search'
              ? activeTab.searchState?.query || ''
              : activeTab?.url || ''
          )
        }
        zoomFactor={activeTab?.zoomFactor ?? 1}
        onResetZoom={handleResetZoom}
        canGoBack={Boolean(activeTab?.canGoBack)}
        canGoForward={Boolean(activeTab?.canGoForward)}
        isLoading={Boolean(activeTab?.isLoading)}
        isHome={Boolean(activeTab?.isHome)}
        onGoBack={handleGoBack}
        onGoForward={handleGoForward}
        onReload={handleReload}
        onStopLoading={handleStopLoading}
        onGoHome={handleGoHome}
        isSidebarOpen={isSidebarOpen}
        onToggleSidebar={() => setIsSidebarOpen((prev) => !prev)}
        isAiOpen={isAiOpen}
        onToggleAi={() => setIsAiOpen((prev) => !prev)}
        activeNav={activeNav}
        onSelectNav={handleSelectNav}
        onNewTab={handleNewTab}
        onMenuOpenChange={setIsToolbarMenuOpen}
      />

      {navigationAlert && (
        <div
          role="alert"
          className="flex shrink-0 items-center justify-between gap-3 border-b border-amber-500/25 bg-[#12192D] px-4 py-2 text-xs text-amber-200"
        >
          <div className="flex items-center gap-2">
            <ShieldAlert className="h-4 w-4 shrink-0 text-amber-400" />
            <span>{navigationAlert}</span>
          </div>
          <button
            type="button"
            onClick={() => setNavigationAlert(null)}
            aria-label="Dismiss security notice"
            className="cursor-pointer rounded p-0.5 text-[#929FB5] hover:bg-[#1C2842] hover:text-[#F5F7FC]"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      <div className="flex min-h-0 flex-1 overflow-hidden">
        <Sidebar
          isOpen={isSidebarOpen}
          activeNav={activeNav}
          onSelectNav={setActiveNav}
          onCollapse={() => setIsSidebarOpen(false)}
          appInfo={appInfo}
        />

        <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
          <FindBar
            isOpen={isFindOpen}
            query={findQuery}
            activeMatchOrdinal={activeTab?.findState?.activeMatchOrdinal || 0}
            matches={activeTab?.findState?.matches || 0}
            onQueryChange={handleFindQueryChange}
            onFindNext={handleFindNext}
            onFindPrev={handleFindPrev}
            onClose={handleCloseFind}
            focusTrigger={findFocusTrigger}
          />

          <HomePage
            viewportRef={viewportRef}
            activeNav={activeNav}
            onSelectNav={setActiveNav}
            activeTab={activeTab}
            searchQuery={activeSearchQuery}
            onSearchQueryChange={setActiveSearchQuery}
            onNavigate={handleNavigate}
            onSearch={handleSearch}
            onLoadMoreSearch={handleLoadMoreSearch}
            onOpenExternalSearch={handleOpenExternalSearch}
            onReload={handleReload}
            onGoHome={handleGoHome}
            settings={settings}
            onUpdateSearchEngine={handleUpdateSearchEngine}
          />
        </div>

        <AIAssistantPanel
          isOpen={isAiOpen}
          onClose={() => setIsAiOpen(false)}
        />
      </div>
    </div>
  );
}
