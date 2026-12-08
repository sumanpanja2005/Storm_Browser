import { useState } from 'react';
import { Shield, Cpu, Layers, Activity, CheckCircle2 } from 'lucide-react';
import stormLogo from '../assets/storm-logo.svg';

function StatusCard({ icon: Icon, label, value, detail }) {
  return (
    <div className="group rounded-2xl border border-sky-400/12 bg-[#0a1328]/85 p-4 transition-all duration-200 hover:border-sky-400/30 hover:bg-[#0d1935]/90">
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium uppercase tracking-wider text-slate-400">
          {label}
        </span>
        <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-blue-500/10 text-sky-400 transition-colors group-hover:bg-blue-500/20">
          <Icon className="h-4 w-4" />
        </div>
      </div>
      <p className="mt-3 text-base font-semibold text-slate-100">{value}</p>
      <p className="mt-1 text-xs text-slate-400">{detail}</p>
    </div>
  );
}

export default function WelcomePage({ appInfo }) {
  const [pingResult, setPingResult] = useState(null);
  const [isPinging, setIsPinging] = useState(false);

  const handleVerifyIpc = async () => {
    if (!window.stormAPI?.ping) return;
    setIsPinging(true);
    try {
      const started = performance.now();
      const response = await window.stormAPI.ping();
      const latencyMs = Math.max(0.1, performance.now() - started).toFixed(1);
      setPingResult({
        ok: Boolean(response?.ok),
        latencyMs,
      });
    } catch {
      setPingResult({ ok: false, latencyMs: null });
    } finally {
      setIsPinging(false);
    }
  };

  const chromiumVersion = appInfo?.versions?.chromium || 'Unavailable';
  const electronVersion = appInfo?.versions?.electron || 'Unavailable';
  const viewReady = appInfo?.webContentsView?.supported;
  const securityOk =
    appInfo?.security?.contextIsolation &&
    appInfo?.security?.sandbox &&
    appInfo?.security?.nodeIntegration === false;

  return (
    <main
      data-view-host="primary"
      className="relative flex flex-1 flex-col items-center justify-center overflow-hidden bg-[#060b18] px-6 py-10"
    >
      {/* Subtle midnight & electric blue ambient atmosphere */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="animate-storm-glow absolute left-1/2 top-1/3 h-[420px] w-[420px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-blue-600/15 blur-[110px]" />
        <div className="absolute bottom-0 left-1/4 h-[280px] w-[280px] rounded-full bg-sky-500/10 blur-[100px]" />
        <div
          className="absolute inset-0 opacity-[0.035]"
          style={{
            backgroundImage:
              'linear-gradient(to right, #38bdf8 1px, transparent 1px), linear-gradient(to bottom, #38bdf8 1px, transparent 1px)',
            backgroundSize: '48px 48px',
          }}
        />
      </div>

      <div className="relative z-10 flex w-full max-w-3xl flex-col items-center text-center">
        <div className="animate-storm-fade-up flex flex-col items-center">
          <div className="relative mb-6 flex h-20 w-20 items-center justify-center rounded-3xl border border-sky-400/25 bg-[#0b152c] p-3 shadow-[0_0_45px_rgba(37,99,235,0.28)]">
            <img src={stormLogo} alt="STORM Emblem" className="h-full w-full" draggable={false} />
          </div>

          <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-sky-400/20 bg-blue-500/10 px-3.5 py-1 text-xs font-medium text-sky-300">
            <span className="h-1.5 w-1.5 rounded-full bg-sky-400 shadow-[0_0_8px_#38bdf8]" />
            Foundation Milestone &bull; Desktop Shell Active
          </div>

          <h1 className="bg-gradient-to-b from-white via-slate-100 to-slate-400 bg-clip-text text-4xl font-semibold tracking-tight text-transparent sm:text-5xl">
            STORM Browser
          </h1>

          <p className="mt-3 max-w-xl text-sm leading-relaxed text-slate-400 sm:text-base">
            A modern Chromium desktop browser architecture built on Electron with a hardened,
            sandboxed React UI shell prepared for native <code className="rounded bg-slate-800/80 px-1.5 py-0.5 text-xs text-sky-300">WebContentsView</code> hosting.
          </p>
        </div>

        <div className="animate-storm-fade-up-delayed mt-9 grid w-full grid-cols-1 gap-3.5 text-left sm:grid-cols-3">
          <StatusCard
            icon={Cpu}
            label="Chromium Engine"
            value={chromiumVersion !== 'Unavailable' ? `v${chromiumVersion}` : 'Desktop Offline'}
            detail={`Electron ${electronVersion !== 'Unavailable' ? `v${electronVersion}` : 'Bridge'}`}
          />

          <StatusCard
            icon={Shield}
            label="Process Isolation"
            value={securityOk ? 'Hardened' : 'Restricted'}
            detail="Context isolation & sandbox active"
          />

          <StatusCard
            icon={Layers}
            label="View Architecture"
            value={viewReady ? 'WebContentsView Ready' : 'Shell Reserved'}
            detail="Zero iframe engine • Native slot prepared"
          />
        </div>

        <div className="animate-storm-fade-up-delayed mt-7 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={handleVerifyIpc}
            disabled={!window.stormAPI || isPinging}
            className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-sky-400/30 bg-blue-600/90 px-4 py-2.5 text-xs font-medium text-white shadow-[0_0_24px_rgba(37,99,235,0.35)] transition-all duration-150 hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Activity className="h-3.5 w-3.5" />
            {isPinging ? 'Checking IPC...' : 'Verify Secure IPC'}
          </button>

          {pingResult && (
            <div
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-medium ${
                pingResult.ok
                  ? 'border-emerald-400/25 bg-emerald-500/10 text-emerald-300'
                  : 'border-rose-400/25 bg-rose-500/10 text-rose-300'
              }`}
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              {pingResult.ok
                ? `Main IPC Verified (${pingResult.latencyMs} ms)`
                : 'IPC Verification Failed'}
            </div>
          )}
        </div>
      </div>
    </main>
  );
}
