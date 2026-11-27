import { useEffect, useState } from "react";

/**
 * Progressive-web-app helpers: the install prompt and the "a new version is
 * ready" notice. Both are opt-in and never block the interface.
 */
export default function PwaTools() {
  const [installEvent, setInstallEvent] = useState(null);
  const [dismissed, setDismissed] = useState(false);
  const [updateReady, setUpdateReady] = useState(false);

  useEffect(() => {
    const onBeforeInstall = (event) => {
      event.preventDefault();
      setInstallEvent(event);
    };
    const onInstalled = () => {
      setInstallEvent(null);
      setDismissed(true);
    };
    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  useEffect(() => {
    if (!("serviceWorker" in navigator)) return undefined;
    let cancelled = false;

    navigator.serviceWorker
      .getRegistration()
      .then((registration) => {
        if (!registration || cancelled) return;
        if (registration.waiting) setUpdateReady(true);
        registration.addEventListener("updatefound", () => {
          const installing = registration.installing;
          if (!installing) return;
          installing.addEventListener("statechange", () => {
            if (installing.state === "installed" && navigator.serviceWorker.controller) {
              setUpdateReady(true);
            }
          });
        });
      })
      .catch(() => undefined);

    return () => {
      cancelled = true;
    };
  }, []);

  const install = async () => {
    if (!installEvent) return;
    installEvent.prompt();
    try {
      await installEvent.userChoice;
    } catch {
      // The user closed the dialog; nothing else to do.
    }
    setInstallEvent(null);
  };

  if (dismissed) return null;

  if (updateReady) {
    return (
      <div className="pwa-toast" role="status">
        <div>
          <strong>A new version is ready</strong>
          <span>Reload to get the latest StreamX.</span>
        </div>
        <button
          type="button"
          className="button button--primary button--sm"
          onClick={() => window.location.reload()}
        >
          Reload
        </button>
      </div>
    );
  }

  if (!installEvent) return null;

  return (
    <div className="pwa-toast" role="status">
      <div>
        <strong>Install StreamX</strong>
        <span>Add the app to your home screen for offline access.</span>
      </div>
      <div className="pwa-toast__actions">
        <button type="button" className="button button--primary button--sm" onClick={install}>
          Install
        </button>
        <button
          type="button"
          className="button button--ghost button--sm"
          onClick={() => {
            setInstallEvent(null);
            setDismissed(true);
          }}
        >
          Not now
        </button>
      </div>
    </div>
  );
}
