import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { PwaContext } from './contexts';

const DISMISS_KEY = 'e2e_pwa_prompt_dismissed_at';
const DISMISS_COOLDOWN_MS = 7 * 24 * 60 * 60 * 1000;

function detectStandalone() {
  if (typeof window === 'undefined') return false;
  const mediaStandalone = window.matchMedia && window.matchMedia('(display-mode: standalone)').matches;
  const iosStandalone = window.navigator && window.navigator.standalone === true;
  return Boolean(mediaStandalone || iosStandalone);
}

function detectIosDevice() {
  if (typeof window === 'undefined' || !window.navigator) return false;
  const ua = window.navigator.userAgent || '';
  const platform = window.navigator.platform || '';
  const isTouchMac = platform === 'MacIntel' && (window.navigator.maxTouchPoints || 0) > 1;
  return /iPhone|iPad|iPod/i.test(ua) || isTouchMac;
}

function detectIosSafari() {
  if (!detectIosDevice()) return false;
  const ua = window.navigator.userAgent || '';
  // Exclude Chrome/Firefox/Edge/Opera on iOS because only iOS Safari/WebKit supports A2HS consistently
  return !/CriOS|FxiOS|EdgiOS|OPiOS/i.test(ua);
}

function isRecentlyDismissed() {
  try {
    const raw = window.localStorage.getItem(DISMISS_KEY);
    if (!raw) return false;
    const ts = Number(raw);
    if (!Number.isFinite(ts)) return false;
    return Date.now() - ts < DISMISS_COOLDOWN_MS;
  } catch {
    return false;
  }
}

export function PwaProvider({ children }) {
  const deferredPromptRef = useRef(null);
  const [hasNativePrompt, setHasNativePrompt] = useState(false);
  const [isStandalone, setIsStandalone] = useState(() => detectStandalone());
  const [isOnline, setIsOnline] = useState(() => (typeof navigator !== 'undefined' ? navigator.onLine : true));
  const [bannerDismissed, setBannerDismissed] = useState(() => isRecentlyDismissed());
  const [showIosGuide, setShowIosGuide] = useState(false);
  const [installing, setInstalling] = useState(false);

  const isIos = detectIosDevice();
  const isIosSafari = detectIosSafari();

  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisterError(err) {
      console.warn('[End-to-End PWA] Service worker registration skipped:', err);
    },
  });

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    const handleBeforeInstallPrompt = (e) => {
      e.preventDefault();
      deferredPromptRef.current = e;
      setHasNativePrompt(true);
    };

    const handleAppInstalled = () => {
      deferredPromptRef.current = null;
      setHasNativePrompt(false);
      setIsStandalone(true);
      setShowIosGuide(false);
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    let mql = null;
    const handleDisplayChange = () => setIsStandalone(detectStandalone());
    if (window.matchMedia) {
      mql = window.matchMedia('(display-mode: standalone)');
      mql.addEventListener?.('change', handleDisplayChange);
    }

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
      mql?.removeEventListener?.('change', handleDisplayChange);
    };
  }, []);

  const triggerInstall = useCallback(async () => {
    if (isStandalone) return { outcome: 'already_installed' };

    if (deferredPromptRef.current) {
      setInstalling(true);
      try {
        deferredPromptRef.current.prompt();
        const choice = await deferredPromptRef.current.userChoice;
        if (choice?.outcome === 'accepted') {
          deferredPromptRef.current = null;
          setHasNativePrompt(false);
        }
        return { outcome: choice?.outcome || 'dismissed' };
      } catch (err) {
        console.warn('[End-to-End PWA] Install prompt failed:', err);
        return { outcome: 'error' };
      } finally {
        setInstalling(false);
      }
    }

    if (isIos) {
      setShowIosGuide(true);
      return { outcome: 'ios_guide' };
    }

    return { outcome: 'unavailable' };
  }, [isStandalone, isIos]);

  const dismissBanner = useCallback(() => {
    setBannerDismissed(true);
    try {
      window.localStorage.setItem(DISMISS_KEY, String(Date.now()));
    } catch {
      // Ignore storage quota errors
    }
  }, []);

  const dismissUpdate = useCallback(() => {
    setNeedRefresh(false);
  }, [setNeedRefresh]);

  const canInstall = !isStandalone && (hasNativePrompt || isIosSafari);

  return (
    <PwaContext.Provider
      value={{
        isOnline,
        isStandalone,
        isIos,
        isIosSafari,
        hasNativePrompt,
        canInstall,
        installing,
        bannerDismissed,
        showIosGuide,
        setShowIosGuide,
        needRefresh,
        triggerInstall,
        dismissBanner,
        updateServiceWorker,
        dismissUpdate,
      }}
    >
      {children}
    </PwaContext.Provider>
  );
}
