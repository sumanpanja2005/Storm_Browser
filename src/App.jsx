import { useEffect, useState } from 'react';
import TitleBar from './components/TitleBar';
import WelcomePage from './pages/WelcomePage';

export default function App() {
  const [appInfo, setAppInfo] = useState(null);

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

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-[#060b18] text-slate-100">
      <TitleBar isSecureBridgeReady={Boolean(window.stormAPI)} />
      <WelcomePage appInfo={appInfo} />
    </div>
  );
}
