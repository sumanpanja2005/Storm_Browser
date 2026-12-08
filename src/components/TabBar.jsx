import { Plus } from 'lucide-react';
import BrowserTab from './BrowserTab';

export default function TabBar({ tabs, activeTabId, onSelectTab, onCloseTab, onNewTab }) {
  return (
    <div
      role="tablist"
      aria-label="Browser tabs"
      className="flex h-10 w-full shrink-0 items-center gap-1.5 border-b border-[#1C2842] bg-[#060B18] px-3"
    >
      <div className="storm-scrollbar flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto py-1">
        {tabs.map((tab) => (
          <BrowserTab
            key={tab.id}
            tab={tab}
            isActive={tab.id === activeTabId}
            onSelect={onSelectTab}
            onClose={onCloseTab}
          />
        ))}
      </div>

      <button
        type="button"
        onClick={onNewTab}
        aria-label="New tab"
        title="New Tab"
        className="flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-transparent text-[#929FB5] transition-all duration-150 hover:border-[#1C2842] hover:bg-[#10182A] hover:text-[#65A5FF]"
      >
        <Plus className="h-4 w-4" />
      </button>
    </div>
  );
}
