import React, { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { Download, RefreshCw, WifiOff, X, Share, PlusSquare, Smartphone } from 'lucide-react';
import { usePwa } from '../hooks/usePwa';

export default function PwaManager() {
  const { pathname } = useLocation();
  const {
    isOnline,
    isStandalone,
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
  } = usePwa();

  const isAuthRoute =
    pathname.includes('/login') ||
    pathname.includes('/register');
  const isInterviewRoom = pathname.startsWith('/candidate/interviews/');

  useEffect(() => {
    if (!showIosGuide) return undefined;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setShowIosGuide(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [showIosGuide, setShowIosGuide]);

  const showInstallBanner =
    canInstall &&
    !isStandalone &&
    !bannerDismissed &&
    !isAuthRoute &&
    !isInterviewRoom &&
    !needRefresh;

  return (
    <>
      {/* Live Network Offline Banner */}
      {!isOnline && (
        <div
          role="status"
          aria-live="polite"
          className="fixed top-0 inset-x-0 z-[70] bg-amber-600 text-white shadow-lg safe-top"
        >
          <div className="max-w-7xl mx-auto px-4 py-2 flex items-center justify-center gap-2 text-xs font-semibold">
            <WifiOff className="w-4 h-4 shrink-0" />
            <span>
              You are offline. Live AI interviews, resume parsing, and HR decisions require an active internet connection.
            </span>
          </div>
        </div>
      )}

      {/* Service Worker Update Ready Toast */}
      {needRefresh && (
        <div
          role="alertdialog"
          aria-label="Application update available"
          className="fixed bottom-4 right-4 left-4 sm:left-auto sm:w-96 z-[65] rounded-2xl bg-slate-900 text-white border border-indigo-500/40 shadow-2xl p-4 safe-bottom"
        >
          <div className="flex items-start gap-3">
            <div className="p-2 rounded-xl bg-indigo-500/20 text-indigo-300 shrink-0">
              <RefreshCw className="w-5 h-5" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-bold text-white">App Update Available</p>
              <p className="text-xs text-slate-300 mt-0.5 leading-relaxed">
                A newer version of End-to-End is ready. Refresh to apply the latest fixes.
              </p>
              <div className="flex items-center gap-2 mt-3">
                <button
                  type="button"
                  onClick={() => updateServiceWorker(true)}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold transition-colors"
                >
                  Update Now
                </button>
                <button
                  type="button"
                  onClick={dismissUpdate}
                  className="min-h-[44px] px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold transition-colors"
                >
                  Later
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Subtle Install App Banner (only when eligible & not on auth/interview routes) */}
      {showInstallBanner && (
        <div
          role="region"
          aria-label="Install End-to-End App"
          className="fixed bottom-4 right-4 left-4 sm:left-auto sm:w-96 z-[60] rounded-2xl bg-slate-900 text-white border border-slate-700 shadow-2xl p-4 safe-bottom"
        >
          <div className="flex items-start gap-3">
            <img
              src="/icons/pwa-192x192.png"
              alt="End-to-End"
              className="w-11 h-11 rounded-xl shrink-0 border border-indigo-500/30"
            />
            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-bold text-white truncate">Install End-to-End</p>
                <button
                  type="button"
                  onClick={dismissBanner}
                  aria-label="Dismiss install prompt"
                  className="p-2 -mr-2 -mt-1 text-slate-400 hover:text-white rounded-lg min-h-[44px] min-w-[44px] flex items-center justify-center"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p className="text-xs text-slate-300 mt-0.5 leading-relaxed">
                {hasNativePrompt
                  ? 'Add to your home screen for fast app-style launch and mobile navigation.'
                  : 'Add End-to-End to your iPhone or iPad Home Screen for full-screen access.'}
              </p>
              <div className="flex items-center gap-2 mt-3">
                <button
                  type="button"
                  disabled={installing}
                  onClick={triggerInstall}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold flex items-center gap-1.5 transition-colors disabled:opacity-60"
                >
                  <Download className="w-4 h-4" />
                  {installing ? 'Installing...' : isIosSafari && !hasNativePrompt ? 'How to Install' : 'Install App'}
                </button>
                <button
                  type="button"
                  onClick={dismissBanner}
                  className="min-h-[44px] px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold transition-colors"
                >
                  Not Now
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* iOS Safari Add to Home Screen Guided Modal */}
      {showIosGuide && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="ios-pwa-title"
          className="fixed inset-0 z-[75] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-950/75 backdrop-blur-sm"
          onClick={() => setShowIosGuide(false)}
        >
          <div
            className="w-full sm:max-w-md bg-slate-900 text-white rounded-t-3xl sm:rounded-2xl border border-slate-700 shadow-2xl p-6 safe-pb-6 space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <img
                  src="/icons/pwa-192x192.png"
                  alt="End-to-End"
                  className="w-11 h-11 rounded-xl border border-indigo-500/30 shrink-0"
                />
                <div>
                  <h2 id="ios-pwa-title" className="text-base font-extrabold text-white">
                    Install End-to-End on iOS
                  </h2>
                  <p className="text-xs text-slate-400">Safari Home Screen App Setup</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowIosGuide(false)}
                aria-label="Close installation guide"
                className="min-h-[44px] min-w-[44px] rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 flex items-center justify-center"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <ol className="space-y-3 text-xs text-slate-200">
              <li className="flex items-start gap-3 p-3 rounded-xl bg-slate-800/70 border border-slate-700/80">
                <span className="w-7 h-7 rounded-lg bg-indigo-500/20 text-indigo-300 font-bold flex items-center justify-center shrink-0">
                  <Share className="w-4 h-4" />
                </span>
                <div>
                  <span className="font-bold text-white block">1. Tap the Share icon</span>
                  <span className="text-slate-400">Located at the bottom toolbar in Safari (or top bar on iPad).</span>
                </div>
              </li>
              <li className="flex items-start gap-3 p-3 rounded-xl bg-slate-800/70 border border-slate-700/80">
                <span className="w-7 h-7 rounded-lg bg-indigo-500/20 text-indigo-300 font-bold flex items-center justify-center shrink-0">
                  <PlusSquare className="w-4 h-4" />
                </span>
                <div>
                  <span className="font-bold text-white block">2. Select &ldquo;Add to Home Screen&rdquo;</span>
                  <span className="text-slate-400">Scroll down the Safari share sheet options and tap Add to Home Screen.</span>
                </div>
              </li>
              <li className="flex items-start gap-3 p-3 rounded-xl bg-slate-800/70 border border-slate-700/80">
                <span className="w-7 h-7 rounded-lg bg-indigo-500/20 text-indigo-300 font-bold flex items-center justify-center shrink-0">
                  <Smartphone className="w-4 h-4" />
                </span>
                <div>
                  <span className="font-bold text-white block">3. Tap &ldquo;Add&rdquo; to launch standalone</span>
                  <span className="text-slate-400">Open End-to-End directly from your iOS Home Screen without browser tabs.</span>
                </div>
              </li>
            </ol>

            <div className="p-3 rounded-xl bg-indigo-950/60 border border-indigo-500/30 text-[11px] text-indigo-200 leading-relaxed">
              Note: Full-screen screen sharing during proctored AI interviews requires a desktop Chromium browser (Chrome or Edge), while dashboard tracking, resume review, and HR decisions work smoothly on mobile.
            </div>

            <button
              type="button"
              onClick={() => setShowIosGuide(false)}
              className="w-full min-h-[44px] py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold transition-colors"
            >
              Got It
            </button>
          </div>
        </div>
      )}
    </>
  );
}
