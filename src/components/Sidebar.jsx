import { Home, Bookmark, History, Download, Settings, PanelLeftClose } from 'lucide-react';

const NAV_ITEMS = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'bookmarks', label: 'Bookmarks', icon: Bookmark },
  { id: 'history', label: 'History', icon: History },
  { id: 'downloads', label: 'Downloads', icon: Download },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export default function Sidebar({ isOpen, activeNav, onSelectNav, onCollapse, appInfo }) {
  const chromiumVersion = appInfo?.versions?.chromium;

  return (
    <aside
      aria-label="Browser navigation sidebar"
      aria-hidden={!isOpen}
      className={`flex h-full shrink-0 flex-col overflow-hidden bg-[#10182A] transition-all duration-200 ${
        isOpen ? 'w-56 border-r border-[#1C2842] opacity-100' : 'w-0 border-r-0 opacity-0 pointer-events-none'
      }`}
    >
      <div className="flex h-full w-56 flex-col justify-between p-3">
        <div>
          <div className="mb-2 flex items-center justify-between px-2 py-1">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#929FB5]/80">
              Navigation
            </span>
            <button
              type="button"
              onClick={onCollapse}
              aria-label="Collapse sidebar"
              title="Collapse sidebar"
              className="flex h-6 w-6 cursor-pointer items-center justify-center rounded-md text-[#929FB5] transition-colors hover:bg-[#131E33] hover:text-[#F5F7FC]"
            >
              <PanelLeftClose className="h-3.5 w-3.5" />
            </button>
          </div>

          <nav className="flex flex-col gap-1">
            {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
              const isActive = activeNav === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => onSelectNav(id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`relative flex w-full cursor-pointer items-center gap-3 rounded-xl border px-3 py-2.5 text-left text-[13px] font-medium transition-all duration-150 ${
                    isActive
                      ? 'border-[#3478F6]/35 bg-[#3478F6]/14 text-[#F5F7FC] shadow-[0_0_16px_rgba(52,120,246,0.12)]'
                      : 'border-transparent text-[#929FB5] hover:bg-[#131E33] hover:text-[#F5F7FC]'
                  }`}
                >
                  {isActive && (
                    <span className="absolute left-0 top-2 bottom-2 w-[3px] rounded-r-full bg-[#3478F6]" />
                  )}
                  <Icon
                    className={`h-4 w-4 shrink-0 transition-colors ${
                      isActive ? 'text-[#65A5FF]' : 'text-[#929FB5]'
                    }`}
                  />
                  <span>{label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="rounded-xl border border-[#1C2842] bg-[#0B1221] p-3">
          <div className="flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-[#3478F6] shadow-[0_0_8px_#3478F6]" />
            <span className="text-xs font-medium text-[#F5F7FC]">STORM UI Shell</span>
          </div>
          <p className="mt-1 text-[11px] text-[#929FB5]">
            {chromiumVersion ? `Chromium v${chromiumVersion}` : 'Milestone 2 Interface'}
          </p>
        </div>
      </div>
    </aside>
  );
}
