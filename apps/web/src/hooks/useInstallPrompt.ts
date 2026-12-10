import { useEffect, useState, useCallback } from 'react';

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
};

export function useInstallPrompt() {
  const [promptEvent, setPromptEvent] = useState<BeforeInstallPromptEvent | null>(null);
  const [isIOS, setIsIOS] = useState(false);
  const [isInstalled, setIsInstalled] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    const stored = localStorage.getItem('studymate:install-dismissed');
    setDismissed(stored === 'true');
  }, []);

  useEffect(() => {
    const ua = navigator.userAgent;
    const isIOSSafari = /iPad|iPhone|iPod/.test(ua) && !('MSStream' in window);
    setIsIOS(isIOSSafari);
    setIsInstalled(
      !!(window.navigator as any).standalone ||
        window.matchMedia('(display-mode: standalone)').matches,
    );

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setPromptEvent(e as BeforeInstallPromptEvent);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    return () => window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
  }, []);

  const showInstallPrompt = useCallback(async () => {
    if (!promptEvent) return;
    await promptEvent.userChoice;
    setPromptEvent(null);
  }, [promptEvent]);

  const dismiss = useCallback(() => {
    localStorage.setItem('studymate:install-dismissed', 'true');
    setDismissed(true);
    setPromptEvent(null);
  }, []);

  return { promptEvent, isIOS, isInstalled, dismissed, showInstallPrompt, dismiss };
}
