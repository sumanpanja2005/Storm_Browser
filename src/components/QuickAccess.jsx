import { Search, Play, Code2, BookOpen, MessageSquare, Mail, ArrowUpRight } from 'lucide-react';

const QUICK_ACCESS_SITES = [
  {
    id: 'google',
    name: 'Google',
    url: 'https://www.google.com',
    description: 'Fast search and instant web discovery',
    icon: Search,
    badgeColor: 'text-[#65A5FF] bg-[#3478F6]/15 border-[#3478F6]/25',
  },
  {
    id: 'youtube',
    name: 'YouTube',
    url: 'https://www.youtube.com',
    description: 'Videos, streams, and creator channels',
    icon: Play,
    badgeColor: 'text-rose-400 bg-rose-500/12 border-rose-400/25',
  },
  {
    id: 'github',
    name: 'GitHub',
    url: 'https://github.com',
    description: 'Repositories, pull requests, and code',
    icon: Code2,
    badgeColor: 'text-slate-200 bg-slate-500/15 border-slate-400/25',
  },
  {
    id: 'wikipedia',
    name: 'Wikipedia',
    url: 'https://www.wikipedia.org',
    description: 'Open encyclopedia and reference articles',
    icon: BookOpen,
    badgeColor: 'text-sky-300 bg-sky-500/12 border-sky-400/25',
  },
  {
    id: 'chatgpt',
    name: 'ChatGPT',
    url: 'https://chatgpt.com',
    description: 'Conversational AI workspace and tools',
    icon: MessageSquare,
    badgeColor: 'text-emerald-400 bg-emerald-500/12 border-emerald-400/25',
  },
  {
    id: 'gmail',
    name: 'Gmail',
    url: 'https://mail.google.com',
    description: 'Email inbox and workspace messages',
    icon: Mail,
    badgeColor: 'text-amber-300 bg-amber-500/12 border-amber-400/25',
  },
];

export default function QuickAccess({ onSelectShortcut }) {
  return (
    <section aria-labelledby="quick-access-heading" className="w-full max-w-4xl">
      <div className="mb-3.5 flex items-center justify-between px-0.5">
        <h2
          id="quick-access-heading"
          className="text-xs font-semibold uppercase tracking-wider text-[#929FB5]"
        >
          Quick Access
        </h2>
        <span className="text-[11px] text-[#929FB5]/75">Frequently visited shortcuts</span>
      </div>

      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
        {QUICK_ACCESS_SITES.map((site) => {
          const Icon = site.icon;
          return (
            <button
              key={site.id}
              type="button"
              onClick={() => onSelectShortcut?.(site)}
              className="group flex cursor-pointer items-start gap-3.5 rounded-2xl border border-[#1C2842] bg-[#131E33] p-4 text-left transition-all duration-200 hover:-translate-y-0.5 hover:border-[#3478F6]/45 hover:bg-[#16233B] hover:shadow-[0_8px_24px_rgba(6,11,24,0.45),0_0_18px_rgba(52,120,246,0.14)]"
            >
              <div
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border transition-transform duration-200 group-hover:scale-105 ${site.badgeColor}`}
              >
                <Icon className="h-4.5 w-4.5" />
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-sm font-semibold text-[#F5F7FC]">
                    {site.name}
                  </span>
                  <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-[#929FB5]/60 opacity-0 transition-all duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[#65A5FF] group-hover:opacity-100" />
                </div>
                <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-[#929FB5]">
                  {site.description}
                </p>
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}
