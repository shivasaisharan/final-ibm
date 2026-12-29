import React, { useState, useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Sparkles, Briefcase, ArrowRight, Menu, X, Download } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { usePwa } from '../hooks/usePwa';

export default function Navbar() {
  const { user, isCandidate } = useAuth();
  const { canInstall, isStandalone, triggerInstall } = usePwa();
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);

  const isActive = (path) => location.pathname === path;

  useEffect(() => {
    if (!mobileOpen) return undefined;
    const handleKey = (e) => {
      if (e.key === 'Escape') setMobileOpen(false);
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [mobileOpen]);

  const navLinks = [
    { label: 'Features', to: '/features' },
    { label: 'How It Works', to: '/how-it-works' },
    { label: 'Solutions', to: '/solutions' },
    { label: 'Pricing', to: '/pricing' },
    { label: 'About', to: '/about' },
  ];

  return (
    <nav className="sticky top-0 z-50 bg-white/95 backdrop-blur border-b border-slate-200 safe-top">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16 gap-2">
          {/* Brand Logo */}
          <Link to="/" onClick={() => setMobileOpen(false)} className="flex items-center gap-2.5 shrink-0 min-h-[44px]">
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-gradient-to-tr from-brand-600 to-indigo-500 flex items-center justify-center text-white shadow-md shadow-brand-500/20 shrink-0">
              <Sparkles className="w-5 h-5" />
            </div>
            <span className="text-lg sm:text-xl font-bold tracking-tight text-slate-900 whitespace-nowrap">
              End<span className="text-brand-600">-to-End</span>
            </span>
            <span className="hidden lg:inline-block text-xs font-semibold px-2.5 py-0.5 rounded-full bg-brand-50 text-brand-700 border border-brand-200/60 whitespace-nowrap">
              AI Hiring Platform
            </span>
          </Link>

          {/* Desktop Navigation Links */}
          <div className="hidden md:flex items-center gap-8">
            {navLinks.map((item) => (
              <Link
                key={item.to}
                to={item.to}
                className={`text-sm font-medium transition-colors ${isActive(item.to) ? 'text-brand-600' : 'text-slate-600 hover:text-slate-900'}`}
              >
                {item.label}
              </Link>
            ))}
          </div>

          {/* Desktop Action CTAs */}
          <div className="hidden md:flex items-center gap-3">
            {canInstall && !isStandalone && (
              <button
                type="button"
                onClick={triggerInstall}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-brand-200 bg-brand-50/70 text-brand-700 text-xs font-semibold hover:bg-brand-100 transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
                Install App
              </button>
            )}
            {user ? (
              <Link
                to={isCandidate ? "/candidate/dashboard" : "/hr/dashboard"}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-brand-600 text-white text-sm font-medium hover:bg-brand-700 shadow-sm transition-all"
              >
                Go to {isCandidate ? "Candidate Portal" : "HR Portal"}
                <ArrowRight className="w-4 h-4" />
              </Link>
            ) : (
              <>
                <Link
                  to="/candidate/login"
                  className="px-3.5 py-2 text-sm font-medium text-slate-700 hover:text-brand-600 transition-colors"
                >
                  Candidate Sign In
                </Link>
                <Link
                  to="/hr/login"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-900 text-white text-sm font-medium hover:bg-slate-800 transition-all shadow-sm"
                >
                  <Briefcase className="w-4 h-4 text-brand-400" />
                  HR Recruiter Portal
                </Link>
              </>
            )}
          </div>

          {/* Mobile Action Bar + Hamburger Toggle */}
          <div className="flex md:hidden items-center gap-2 shrink-0">
            {user ? (
              <Link
                to={isCandidate ? "/candidate/dashboard" : "/hr/dashboard"}
                className="inline-flex items-center gap-1 px-3 min-h-[44px] rounded-lg bg-brand-600 text-white text-xs font-bold hover:bg-brand-700 shadow-sm"
              >
                Portal
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            ) : (
              <Link
                to="/candidate/login"
                className="hidden sm:inline-flex items-center px-3 min-h-[44px] text-xs font-semibold text-slate-700 hover:text-brand-600"
              >
                Sign In
              </Link>
            )}
            <button
              type="button"
              onClick={() => setMobileOpen((prev) => !prev)}
              aria-expanded={mobileOpen}
              aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
              className="min-h-[44px] min-w-[44px] rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 flex items-center justify-center"
            >
              {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile Dropdown Menu */}
      {mobileOpen && (
        <div className="md:hidden border-t border-slate-200 bg-white px-4 py-4 space-y-2 shadow-lg">
          <div className="space-y-1">
            {navLinks.map((item) => (
              <Link
                key={item.to}
                to={item.to}
                onClick={() => setMobileOpen(false)}
                className={`flex items-center px-3.5 min-h-[44px] rounded-xl text-sm font-medium transition-colors ${
                  isActive(item.to)
                    ? 'bg-brand-50 text-brand-700 font-semibold'
                    : 'text-slate-700 hover:bg-slate-50'
                }`}
              >
                {item.label}
              </Link>
            ))}
          </div>

          <div className="pt-3 border-t border-slate-100 space-y-2">
            {user ? (
              <Link
                to={isCandidate ? "/candidate/dashboard" : "/hr/dashboard"}
                onClick={() => setMobileOpen(false)}
                className="flex items-center justify-center gap-2 w-full min-h-[44px] px-4 rounded-xl bg-brand-600 text-white text-sm font-bold hover:bg-brand-700"
              >
                Go to {isCandidate ? "Candidate Portal" : "HR Portal"}
                <ArrowRight className="w-4 h-4" />
              </Link>
            ) : (
              <>
                <Link
                  to="/candidate/login"
                  onClick={() => setMobileOpen(false)}
                  className="flex items-center justify-center w-full min-h-[44px] px-4 rounded-xl border border-slate-200 text-slate-800 text-sm font-semibold hover:bg-slate-50"
                >
                  Candidate Sign In
                </Link>
                <Link
                  to="/hr/login"
                  onClick={() => setMobileOpen(false)}
                  className="flex items-center justify-center gap-2 w-full min-h-[44px] px-4 rounded-xl bg-slate-900 text-white text-sm font-semibold hover:bg-slate-800"
                >
                  <Briefcase className="w-4 h-4 text-brand-400" />
                  HR Recruiter Portal
                </Link>
              </>
            )}

            {canInstall && !isStandalone && (
              <button
                type="button"
                onClick={() => {
                  setMobileOpen(false);
                  triggerInstall();
                }}
                className="flex items-center justify-center gap-2 w-full min-h-[44px] px-4 rounded-xl bg-brand-50 text-brand-700 border border-brand-200 text-sm font-bold hover:bg-brand-100"
              >
                <Download className="w-4 h-4" />
                Install End-to-End App
              </button>
            )}
          </div>
        </div>
      )}
    </nav>
  );
}

