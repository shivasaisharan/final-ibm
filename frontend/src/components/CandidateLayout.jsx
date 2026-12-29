import React, { useState, useEffect } from 'react';
import { Link, Navigate, useLocation, useNavigate, Outlet } from 'react-router-dom';
import {
  LayoutDashboard, Briefcase, FileText, Bot, Clock, Bell, User, Settings, LogOut, Sparkles, Menu, X, Download
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { useNotifications } from '../hooks/useNotifications';
import { usePwa } from '../hooks/usePwa';

export default function CandidateLayout() {
  const { user, isCandidate, logout, loading } = useAuth();
  const { unreadCount } = useNotifications();
  const { canInstall, isStandalone, triggerInstall } = usePwa();
  const location = useLocation();
  const navigate = useNavigate();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  useEffect(() => {
    if (!mobileNavOpen) return undefined;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const handleKey = (e) => {
      if (e.key === 'Escape') setMobileNavOpen(false);
    };
    window.addEventListener('keydown', handleKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKey);
    };
  }, [mobileNavOpen]);

  if (loading) {
    return (
      <div className="min-h-dvh-screen flex flex-col items-center justify-center bg-slate-50 gap-3">
        <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-brand-600"></div>
        <p className="text-xs font-semibold text-slate-600">Loading End-to-End Candidate Portal...</p>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/candidate/login" replace />;
  }

  if (!isCandidate) {
    return <Navigate to="/hr/dashboard" replace />;
  }

  const isInterviewRoom = location.pathname.includes('/candidate/interviews/');

  const navItems = [
    { label: 'Dashboard', path: '/candidate/dashboard', icon: LayoutDashboard },
    { label: 'Explore Jobs', path: '/candidate/jobs', icon: Briefcase },
    { label: 'My Applications', path: '/candidate/applications', icon: FileText },
    { label: 'Resume & Analysis', path: '/candidate/resume', icon: Sparkles },
    { label: 'AI Mock Interviews', path: '/candidate/interviews', icon: Bot },
    { label: 'Activity History', path: '/candidate/activity', icon: Clock },
    { label: 'Notifications', path: '/candidate/notifications', icon: Bell, badge: unreadCount },
    { label: 'My Profile', path: '/candidate/profile', icon: User },
    { label: 'Privacy & Settings', path: '/candidate/settings', icon: Settings },
  ];

  const handleLogout = async () => {
    setMobileNavOpen(false);
    await logout();
    navigate('/candidate/login');
  };

  const userInitials = user.full_name?.split(' ').map(n => n[0]).join('') || 'C';

  const renderSidebarInner = (isDrawer = false) => (
    <>
      <div className="p-5 border-b border-slate-100 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-brand-600 text-white flex items-center justify-center shadow-md shadow-brand-500/20 shrink-0">
            <Sparkles className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h1 className="text-base font-bold text-slate-900 leading-tight whitespace-nowrap">
              End<span className="text-brand-600">-to-End</span>
            </h1>
            <span className="text-xs font-medium text-slate-500">Candidate Portal</span>
          </div>
        </div>
        {isDrawer && (
          <button
            type="button"
            onClick={() => setMobileNavOpen(false)}
            aria-label="Close navigation drawer"
            className="min-h-[44px] min-w-[44px] rounded-xl text-slate-500 hover:text-slate-800 hover:bg-slate-100 flex items-center justify-center shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        )}
      </div>

      {/* User Card */}
      <div className="p-4 mx-3 my-3 rounded-xl bg-slate-50 border border-slate-200/60 flex items-center gap-3">
        <div className="w-10 h-10 rounded-full bg-brand-100 text-brand-700 font-bold flex items-center justify-center text-sm shrink-0">
          {userInitials}
        </div>
        <div className="overflow-hidden min-w-0">
          <p className="text-sm font-semibold text-slate-900 truncate">{user.full_name}</p>
          <p className="text-xs text-slate-500 truncate">{user.candidate_profile?.anonymized_alias || 'Candidate'}</p>
        </div>
      </div>

      {/* Navigation */}
      <nav className="flex-1 px-3 space-y-1 overflow-y-auto">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = location.pathname === item.path;
          return (
            <Link
              key={item.path}
              to={item.path}
              onClick={() => setMobileNavOpen(false)}
              className={`flex items-center justify-between px-3.5 min-h-[44px] py-2.5 rounded-xl text-sm font-medium transition-all ${
                isActive
                  ? 'bg-brand-50 text-brand-700 font-semibold shadow-sm'
                  : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
              }`}
            >
              <div className="flex items-center gap-3">
                <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-brand-600' : 'text-slate-400'}`} />
                <span>{item.label}</span>
              </div>
              {item.badge > 0 && (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-brand-600 text-white">
                  {item.badge}
                </span>
              )}
            </Link>
          );
        })}
      </nav>

      {/* Install & Logout Actions */}
      <div className="p-4 border-t border-slate-100 space-y-2 safe-bottom">
        {canInstall && !isStandalone && (
          <button
            type="button"
            onClick={() => {
              setMobileNavOpen(false);
              triggerInstall();
            }}
            className="w-full min-h-[44px] flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-semibold text-brand-700 bg-brand-50 border border-brand-200 hover:bg-brand-100 transition-colors"
          >
            <Download className="w-4 h-4 shrink-0" />
            <span>Install End-to-End App</span>
          </button>
        )}
        <button
          type="button"
          onClick={handleLogout}
          className="w-full min-h-[44px] flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium text-rose-600 hover:bg-rose-50 transition-colors"
        >
          <LogOut className="w-4 h-4 shrink-0" />
          <span>Sign Out</span>
        </button>
      </div>
    </>
  );

  return (
    <div className={`min-h-dvh-screen bg-slate-50 flex ${isInterviewRoom ? 'flex-col' : 'flex-col md:flex-row'}`}>
      {/* Desktop Sidebar - Automatically hidden in Secure Interview Room */}
      {!isInterviewRoom && (
        <aside className="hidden md:flex md:w-64 bg-white border-r border-slate-200 flex-col shrink-0">
          {renderSidebarInner(false)}
        </aside>
      )}

      {/* Mobile Slide-over Drawer */}
      {!isInterviewRoom && mobileNavOpen && (
        <div
          className="fixed inset-0 z-50 md:hidden flex"
          role="dialog"
          aria-modal="true"
          aria-label="Candidate navigation drawer"
        >
          <div
            className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm"
            onClick={() => setMobileNavOpen(false)}
          />
          <aside className="relative z-10 w-72 max-w-[85vw] h-full bg-white border-r border-slate-200 flex flex-col shadow-2xl safe-top">
            {renderSidebarInner(true)}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {!isInterviewRoom && (
          <header className="min-h-16 bg-white/95 backdrop-blur border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-3 sticky top-0 z-20 safe-top">
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={() => setMobileNavOpen(true)}
                aria-label="Open navigation menu"
                aria-expanded={mobileNavOpen}
                className="md:hidden min-h-[44px] min-w-[44px] rounded-xl bg-slate-50 border border-slate-200 text-slate-700 hover:bg-slate-100 flex items-center justify-center shrink-0"
              >
                <Menu className="w-5 h-5" />
              </button>
              <div className="md:hidden min-w-0">
                <span className="text-sm font-bold text-slate-900 block truncate">
                  End<span className="text-brand-600">-to-End</span>
                </span>
                <span className="text-[11px] text-slate-500 block truncate">Candidate Portal</span>
              </div>
              <span className="hidden md:inline-block text-xs font-semibold px-2.5 py-1 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200">
                Active Candidate Session
              </span>
              <span className="hidden lg:inline-block text-xs font-semibold text-slate-600">
                End-to-End • Candidate Hiring Workspace
              </span>
            </div>

            <div className="flex items-center gap-2 sm:gap-4 shrink-0">
              <Link
                to="/candidate/notifications"
                aria-label="Notifications"
                className="relative min-h-[44px] min-w-[44px] flex items-center justify-center text-slate-500 hover:text-slate-700 rounded-xl hover:bg-slate-100"
              >
                <Bell className="w-5 h-5" />
                {unreadCount > 0 && (
                  <span className="absolute top-2.5 right-2.5 w-2 h-2 rounded-full bg-rose-500 ring-2 ring-white"></span>
                )}
              </Link>
              <div className="hidden sm:block h-4 w-px bg-slate-200"></div>
              <Link to="/candidate/profile" className="flex items-center gap-2 text-sm text-slate-700 hover:text-brand-600 min-h-[44px]">
                <div className="w-8 h-8 rounded-full bg-brand-100 text-brand-700 font-bold flex items-center justify-center text-xs sm:hidden shrink-0">
                  {userInitials}
                </div>
                <span className="hidden sm:inline font-medium max-w-[160px] truncate">{user.full_name}</span>
              </Link>
            </div>
          </header>
        )}

        <main className={`flex-1 w-full ${isInterviewRoom ? 'p-0 max-w-none' : 'p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto safe-pb-6'}`}>
          <Outlet />
        </main>
      </div>
    </div>
  );
}
