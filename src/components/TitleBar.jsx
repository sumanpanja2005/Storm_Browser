import { useEffect, useState } from 'react';
import { Minus, Square, Copy, X, ShieldCheck } from 'lucide-react';
import stormLogo from '../assets/storm-logo.svg';

export default function TitleBar({ isSecureBridgeReady }) {
  const [isMaximized, setIsMaximized] = useState(false);

  useEffect(() => {
    const controls = window.stormAPI?.windowControls;
    if (!controls) return undefined;

    let mounted = true;
    controls.isMaximized().then((maximized) => {
      if (mounted) {
        setIsMaximized(Boolean(maximized));
      }
    }).catch(() => {});

    const unsubscribe = controls.onMaximizeChange((maximized) => {
      setIsMaximized(Boolean(maximized));
    });

    return () => {
      mounted = false;
      unsubscribe();
    };
  }, []);

  const handleMinimize = () => window.stormAPI?.windowControls?.minimize();
  const handleToggleMaximize = () => window.stormAPI?.windowControls?.toggleMaximize();
  const handleClose = () => window.stormAPI?.windowControls?.close();

  return (
    <header className="app-drag-region flex h-11 w-full shrink-0 items-center justify-between border-b border-sky-400/10 bg-[#070e1f]/95 px-3.5 backdrop-blur-md">
      <div className="flex items-center gap-2.5">
        <img
          src={stormLogo}
          alt="STORM Browser"
          className="h-6 w-6 rounded-lg shadow-[0_0_16px_rgba(56,189,248,0.28)]"
          draggable={false}
        />
        <span className="text-[13px] font-semibold tracking-wide text-slate-100">
          STORM <span className="font-normal text-sky-400/90">Browser</span>
        </span>

        <span className="ml-2 inline-flex items-center gap-1.5 rounded-full border border-sky-400/20 bg-sky-500/10 px-2.5 py-0.5 text-[11px] font-medium text-sky-300">
          <ShieldCheck className="h-3 w-3 text-sky-400" />
          {isSecureBridgeReady ? 'Isolated Shell' : 'Preview Shell'}
        </span>
      </div>

      <div className="app-no-drag flex items-center gap-1">
        <button
          type="button"
          onClick={handleMinimize}
          aria-label="Minimize window"
          className="flex h-8 w-9 items-center justify-center rounded-lg text-slate-400 transition-colors duration-150 hover:bg-slate-800/80 hover:text-slate-100"
        >
          <Minus className="h-3.5 w-3.5" />
        </button>

        <button
          type="button"
          onClick={handleToggleMaximize}
          aria-label={isMaximized ? 'Restore window' : 'Maximize window'}
          className="flex h-8 w-9 items-center justify-center rounded-lg text-slate-400 transition-colors duration-150 hover:bg-slate-800/80 hover:text-slate-100"
        >
          {isMaximized ? (
            <Copy className="h-3.5 w-3.5" />
          ) : (
            <Square className="h-3 w-3" />
          )}
        </button>

        <button
          type="button"
          onClick={handleClose}
          aria-label="Close window"
          className="flex h-8 w-9 items-center justify-center rounded-lg text-slate-400 transition-colors duration-150 hover:bg-rose-500/20 hover:text-rose-300"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </header>
  );
}
