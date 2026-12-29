import React, { useState, useEffect } from 'react';
import { Link, Navigate, useLocation, useNavigate, Outlet } from 'react-router-dom';
import {
  LayoutDashboard, Briefcase, PlusCircle, CheckSquare, BarChart3, Building2, LogOut, ShieldAlert, Award, Menu, X, Download
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { usePwa } from '../hooks/usePwa';

export default function HrLayout() {
  const { user, isHR, logout, loading } = useAuth();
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
      <div className="min-h-dvh-screen flex flex-col items-center justify-center bg-slate-900 text-white gap-3">
        <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-indigo-400"></div>
        <p className="text-xs font-semibold text-slate-300">Loading End-to-End HR Portal...</p>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/hr/login" replace />;
  }

  if (!isHR) {
    return <Navigate to="/candidate/dashboard" replace />;
  }

  const navItems = [
    { label: 'Recruitment Overview', path: '/hr/dashboard', icon: LayoutDashboard },
    { label: 'Job Postings', path: '/hr/jobs', icon: Briefcase },
    { label: 'Create New Job', path: '/hr/jobs/create', icon: PlusCircle },
    { label: 'Hiring Decisions', path: '/hr/decisions', icon: CheckSquare },
    { label: 'Analytics & Audit', path: '/hr/analytics', icon: BarChart3 },
    { label: 'Organization Tenancy', path: '/hr/organization', icon: Building2 },
  ];

  const handleLogout = async () => {
    setMobileNavOpen(false);
    await logout();
    navigate('/hr/login');
  };

  const orgName = user.organization?.name || 'Talent Acquisition Team';
  const roleLabel = user.organization?.membership_role_label
    ? user.organization.membership_role_label.replace('_', ' ')
    : 'Organization Admin';

  const renderSidebarInner = (isDrawer = false) => (
    <>
      <div className="p-5 border-b border-slate-800/80 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-indigo-500 to-indigo-600 flex items-center justify-center text-white shadow-md shadow-indigo-500/20 shrink-0">
            <Award className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h1 className="text-base font-bold text-white leading-tight whitespace-nowrap">
              End<span className="text-indigo-400">-to-End</span>
            </h1>
            <span className="text-xs font-semibold px-1.5 py-0.5 rounded bg-indigo-950 text-indigo-300 border border-indigo-800/50 inline-block">
              HR Recruiter Portal
            </span>
          </div>
        </div>
        {isDrawer && (
          <button
            type="button"
            onClick={() => setMobileNavOpen(false)}
            aria-label="Close navigation drawer"
            className="min-h-[44px] min-w-[44px] rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 flex items-center justify-center shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        )}
      </div>

      {/* Organization Tenancy Badge */}
      <div className="p-4 mx-3 my-3 rounded-xl bg-slate-900/90 border border-slate-800 flex items-center gap-3">
        <div className="w-10 h-10 rounded-lg bg-indigo-950 text-indigo-400 border border-indigo-800/60 font-bold flex items-center justify-center text-sm shrink-0">
          {orgName.substring(0, 2).toUpperCase()}
        </div>
        <div className="overflow-hidden min-w-0">
          <p className="text-xs uppercase tracking-wider text-slate-400 font-medium">Tenant</p>
          <p className="text-sm font-semibold text-slate-100 truncate">{orgName}</p>
        </div>
      </div>

      {/* Navigation */}
      <nav className="flex-1 px-3 space-y-1 overflow-y-auto">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = location.pathname === item.path || (item.path !== '/hr/dashboard' && location.pathname.startsWith(item.path));
          return (
            <Link
              key={item.path}
              to={item.path}
              onClick={() => setMobileNavOpen(false)}
              className={`flex items-center justify-between px-3.5 min-h-[44px] py-2.5 rounded-lg text-sm font-medium transition-colors ${
                active
                  ? 'bg-indigo-600/20 text-indigo-300 border border-indigo-500/30 font-semibold'
                  : 'text-slate-400 hover:bg-slate-900 hover:text-slate-200'
              }`}
            >
              <div className="flex items-center gap-3">
                <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-indigo-400' : 'text-slate-500'}`} />
                <span>{item.label}</span>
              </div>
            </Link>
          );
        })}
      </nav>

      {/* Responsible AI Notice */}
      <div className="p-4 mx-3 mb-3 rounded-lg bg-slate-900 border border-slate-800 text-xs text-slate-400 flex items-start gap-2">
        <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
        <span>Final hiring authority is legally restricted to human recruiters.</span>
      </div>

      {/* Install & Logout Actions */}
      <div className="p-4 border-t border-slate-800 space-y-2 safe-bottom">
        {canInstall && !isStandalone && (
          <button
            type="button"
            onClick={() => {
              setMobileNavOpen(false);
              triggerInstall();
            }}
            className="w-full min-h-[44px] flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-semibold text-indigo-300 bg-indigo-950/60 border border-indigo-500/30 hover:bg-indigo-900/60 transition-colors"
          >
            <Download className="w-4 h-4 shrink-0" />
            <span>Install End-to-End App</span>
          </button>
        )}
        <button
          type="button"
          onClick={handleLogout}
          className="w-full min-h-[44px] flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium text-rose-400 hover:bg-rose-950/30 transition-colors"
        >
          <LogOut className="w-4 h-4 shrink-0" />
          <span>Sign Out HR Session</span>
        </button>
      </div>
    </>
  );

  return (
    <div className="min-h-dvh-screen bg-slate-900 text-slate-100 flex flex-col md:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex md:w-64 bg-slate-950 border-r border-slate-800 flex-col shrink-0">
        {renderSidebarInner(false)}
      </aside>

      {/* Mobile Slide-over Drawer */}
      {mobileNavOpen && (
        <div
          className="fixed inset-0 z-50 md:hidden flex"
          role="dialog"
          aria-modal="true"
          aria-label="HR Recruiter navigation drawer"
        >
          <div
            className="fixed inset-0 bg-slate-950/75 backdrop-blur-sm"
            onClick={() => setMobileNavOpen(false)}
          />
          <aside className="relative z-10 w-72 max-w-[85vw] h-full bg-slate-950 border-r border-slate-800 flex flex-col shadow-2xl safe-top">
            {renderSidebarInner(true)}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 bg-slate-900">
        <header className="min-h-16 bg-slate-950/90 backdrop-blur border-b border-slate-800 px-4 sm:px-6 flex items-center justify-between gap-3 sticky top-0 z-20 safe-top">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation menu"
              aria-expanded={mobileNavOpen}
              className="md:hidden min-h-[44px] min-w-[44px] rounded-xl bg-slate-900 border border-slate-800 text-slate-200 hover:bg-slate-800 flex items-center justify-center shrink-0"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="md:hidden min-w-0">
              <span className="text-sm font-bold text-white block truncate">
                End<span className="text-indigo-400">-to-End</span> <span className="text-xs font-medium text-indigo-300">HR</span>
              </span>
              <span className="text-[11px] text-slate-400 block truncate">{orgName}</span>
            </div>
            <span className="hidden md:inline-block text-xs font-semibold px-2.5 py-1 rounded-md bg-indigo-950/80 text-indigo-300 border border-indigo-800/80">
              HR Recruiter Management Mode
            </span>
            <span className="hidden lg:inline-block text-xs font-semibold text-slate-300">
              End-to-End • HR Hiring Workspace
            </span>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <div className="text-right hidden sm:block">
              <p className="text-sm font-medium text-slate-200">{user.full_name}</p>
              <p className="text-xs text-slate-400">{roleLabel}</p>
            </div>
            <div className="w-9 h-9 rounded-full bg-indigo-600 flex items-center justify-center text-white text-xs font-bold ring-2 ring-indigo-400/20 shrink-0">
              {user.full_name?.split(' ').map(n => n[0]).join('') || 'HR'}
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto safe-pb-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}

