import { useInstallPrompt } from '../hooks/useInstallPrompt';

export function InstallBanner() {
  const { promptEvent, isIOS, isInstalled, dismissed, showInstallPrompt, dismiss } =
    useInstallPrompt();

  if (isInstalled || dismissed) return null;

  if (isIOS) {
    return (
      <div className="fixed bottom-4 left-4 right-4 bg-slate-900 text-white rounded-xl p-5 shadow-xl z-50">
        <h3 className="text-lg font-semibold mb-2">Add StudyMate to Home Screen</h3>
        <p className="text-sm text-slate-300 mb-4">
          Tap the Share button, then "Add to Home Screen" to install StudyMate as an app.
        </p>
        <button onClick={dismiss} className="text-sm text-brand-400 hover:underline">
          Got it
        </button>
      </div>
    );
  }

  if (promptEvent) {
    return (
      <div className="fixed bottom-4 left-4 right-4 bg-brand-600 text-white rounded-xl p-4 flex items-center justify-between gap-3 shadow-xl z-50">
        <div>
          <h3 className="font-semibold">Install StudyMate</h3>
          <p className="text-sm opacity-90">Add to home screen for quick access.</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={dismiss}
            className="text-xs bg-white/20 hover:bg-white/30 rounded px-2.5 py-1.5 transition"
          >
            Later
          </button>
          <button
            onClick={showInstallPrompt}
            className="bg-white text-brand-600 rounded px-3 py-1.5 text-sm font-semibold hover:bg-white transition"
          >
            Install
          </button>
        </div>
      </div>
    );
  }

  return null;
}
