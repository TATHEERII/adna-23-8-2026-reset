import { useEffect, useState } from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';

export default function PWAInstallPrompt() {
  const [showInstall, setShowInstall] = useState(false);
  const [deferredPrompt, setDeferredPrompt] = useState(null);
  const [dismissedOffline, setDismissedOffline] = useState(false);
  const [dismissedRefresh, setDismissedRefresh] = useState(false);

  const {
    offlineReady,
    needRefresh,
    updateServiceWorker,
  } = useRegisterSW({
    onRegistered(r) {
      console.log('SW Registered:', r);
    },
    onRegisterError(error) {
      console.log('SW registration error', error);
    },
  });

  useEffect(() => {
    const handler = (e) => {
      e.preventDefault();
      setDeferredPrompt(e);
      setShowInstall(true);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  const handleInstall = async () => {
    if (!deferredPrompt) return;
    deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    console.log(`User response: ${outcome}`);
    setDeferredPrompt(null);
    setShowInstall(false);
  };

  const handleUpdate = () => {
    updateServiceWorker(true);
    setDismissedRefresh(true);
  };

  const showOffline = offlineReady && !dismissedOffline;
  const showRefresh = needRefresh && !dismissedRefresh;

  if (!showInstall && !showOffline && !showRefresh) return null;

  return (
    <div className="pwa-toast">
      {showInstall && (
        <div className="pwa-prompt">
          <p>Install this app on your device for the best experience?</p>
          <div className="pwa-actions">
            <button onClick={handleInstall}>Install</button>
            <button onClick={() => setShowInstall(false)}>Dismiss</button>
          </div>
        </div>
      )}
      {showOffline && (
        <div className="pwa-offline">
          <p>App is ready to work offline</p>
          <button onClick={() => setDismissedOffline(true)}>Dismiss</button>
        </div>
      )}
      {showRefresh && (
        <div className="pwa-update">
          <p>New content available. Refresh to update.</p>
          <button onClick={handleUpdate}>Refresh</button>
        </div>
      )}
    </div>
  );
}