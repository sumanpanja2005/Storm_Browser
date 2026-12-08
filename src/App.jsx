import { useEffect, useRef, useState } from 'react';
import TitleBar from './components/TitleBar';
import TabBar from './components/TabBar';
import NavigationToolbar from './components/NavigationToolbar';
import Sidebar from './components/Sidebar';
import AIAssistantPanel from './components/AIAssistantPanel';
import HomePage from './pages/HomePage';

const INITIAL_TABS = [
  { id: 'tab-1', title: 'STORM Home', address: '', searchQuery: '', isHome: true },
  { id: 'tab-2', title: 'New Tab', address: '', searchQuery: '', isHome: true },
];

export default function App() {
  const [appInfo, setAppInfo] = useState(null);
  const [tabs, setTabs] = useState(INITIAL_TABS);
  const [activeTabId, setActiveTabId] = useState('tab-1');
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const [activeNav, setActiveNav] = useState('home');
  const [isAiOpen, setIsAiOpen] = useState(false);
  const nextTabCounter = useRef(3);

  useEffect(() => {
    let mounted = true;

    if (window.stormAPI?.getAppInfo) {
      window.stormAPI
        .getAppInfo()
        .then((info) => {
          if (mounted) {
            setAppInfo(info);
          }
        })
        .catch(() => {});
    }

    return () => {
      mounted = false;
    };
  }, []);

  const activeTab = tabs.find((tab) => tab.id === activeTabId) || tabs[0];

  const handleNewTab = () => {
    const newId = `tab-${nextTabCounter.current}`;
    nextTabCounter.current += 1;
    const newTab = {
      id: newId,
      title: 'New Tab',
      address: '',
      searchQuery: '',
      isHome: true,
    };
    setTabs((prev) => [...prev, newTab]);
    setActiveTabId(newId);
    setActiveNav('home');
  };

  const handleSelectTab = (tabId) => {
    setActiveTabId(tabId);
    setActiveNav('home');
  };

  const handleCloseTab = (tabId) => {
    if (tabs.length === 1) {
      const replacementId = `tab-${nextTabCounter.current}`;
      nextTabCounter.current += 1;
      setTabs([{ id: replacementId, title: 'New Tab', address: '', searchQuery: '', isHome: true }]);
      setActiveTabId(replacementId);
      return;
    }

    const closingIndex = tabs.findIndex((t) => t.id === tabId);
    const remaining = tabs.filter((t) => t.id !== tabId);

    setTabs(remaining);
    if (tabId === activeTabId && remaining.length > 0) {
      const nextIndex = Math.min(closingIndex, remaining.length - 1);
      setActiveTabId(remaining[nextIndex].id);
    }
  };

  const updateActiveTabField = (patch) => {
    setTabs((prev) =>
      prev.map((tab) => (tab.id === activeTab.id ? { ...tab, ...patch } : tab))
    );
  };

  const handleSelectNav = (navId) => {
    setActiveNav(navId);
    if (!isSidebarOpen) {
      setIsSidebarOpen(true);
    }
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
        addressValue={activeTab.address}
        onAddressChange={(value) => updateActiveTabField({ address: value })}
        onAddressSubmit={(value) => {
          const trimmed = value.trim();
          if (trimmed) {
            updateActiveTabField({ address: trimmed });
          }
        }}
        isSidebarOpen={isSidebarOpen}
        onToggleSidebar={() => setIsSidebarOpen((prev) => !prev)}
        isAiOpen={isAiOpen}
        onToggleAi={() => setIsAiOpen((prev) => !prev)}
        activeNav={activeNav}
        onSelectNav={handleSelectNav}
        onNewTab={handleNewTab}
      />

      <div className="flex min-h-0 flex-1 overflow-hidden">
        <Sidebar
          isOpen={isSidebarOpen}
          activeNav={activeNav}
          onSelectNav={setActiveNav}
          onCollapse={() => setIsSidebarOpen(false)}
          appInfo={appInfo}
        />

        <HomePage
          activeNav={activeNav}
          onSelectNav={setActiveNav}
          searchQuery={activeTab.searchQuery}
          onSearchQueryChange={(value) => updateActiveTabField({ searchQuery: value })}
          onPreviewAction={(value) => updateActiveTabField({ address: value })}
        />

        <AIAssistantPanel
          isOpen={isAiOpen}
          onClose={() => setIsAiOpen(false)}
        />
      </div>
    </div>
  );
}
