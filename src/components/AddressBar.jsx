import { Search, Lock, X } from 'lucide-react';

export default function AddressBar({ value, onChange, onSubmit }) {
  const handleSubmit = (event) => {
    event.preventDefault();
    if (onSubmit) {
      onSubmit(value);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="relative flex flex-1 items-center">
      <div className="group flex h-9 w-full items-center gap-2.5 rounded-full border border-[#1C2842] bg-[#070D1C] px-3.5 transition-all duration-150 hover:border-[#2A3B5E] focus-within:border-[#3478F6] focus-within:bg-[#081022] focus-within:shadow-[0_0_0_3px_rgba(52,120,246,0.16)]">
        <Lock className="h-3.5 w-3.5 shrink-0 text-[#65A5FF]/80" aria-hidden="true" />
        <Search
          className="h-3.5 w-3.5 shrink-0 text-[#929FB5] transition-colors group-focus-within:text-[#65A5FF]"
          aria-hidden="true"
        />

        <input
          type="text"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder="Search or enter a website address"
          aria-label="Search or enter a website address"
          className="w-full bg-transparent text-[13px] text-[#F5F7FC] placeholder-[#929FB5]/75 outline-none"
        />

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
      </div>
    </form>
  );
}
