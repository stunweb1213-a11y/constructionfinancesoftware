import React, { useState } from 'react';
import {
  Activity,
  BarChart3,
  Building2,
  FolderKanban,
  Globe,
  HardHat,
  Layers,
  LayoutDashboard,
  Lock,
  LogOut,
  Menu,
  Package,
  Receipt,
  Settings,
  ShieldCheck,
  TrendingUp,
  Truck,
  UserCheck,
  Wallet,
  X,
} from 'lucide-react';
import { PageKey } from '../../types';
import { useApp } from '../../context/AppContext';
import { useTranslations } from '../../i18n/translations';
import { getCurrencyMeta } from '../../utils/currency';
import { canAccessPage } from '../../utils/security';

const NAV_ITEMS: Array<{ key: PageKey; icon: React.ComponentType<{ className?: string }> }> = [
  { key: 'dashboard', icon: LayoutDashboard },
  { key: 'projects', icon: FolderKanban },
  { key: 'income', icon: TrendingUp },
  { key: 'cash_management', icon: Wallet },
  { key: 'expenses', icon: Receipt },
  { key: 'salary_account', icon: UserCheck },
  { key: 'company_assets', icon: Package },
  { key: 'suppliers', icon: Truck },
  { key: 'categories', icon: Layers },
  { key: 'reports', icon: BarChart3 },
  { key: 'project_closing', icon: ShieldCheck },
  { key: 'activity_log', icon: Activity },
  { key: 'settings', icon: Settings },
];

export const AppShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const {
    state,
    lang,
    setLang,
    currentUser,
    activePage,
    navigate,
    logout,
    lockAllProtectedPages,
    unlockedPages,
  } = useApp();
  const t = useTranslations(lang);
  const [mobileOpen, setMobileOpen] = useState(false);

  const visibleNav = NAV_ITEMS.filter((item) => canAccessPage(currentUser, item.key));

  const SidebarContent = () => (
    <div className="flex h-full flex-col bg-slate-900 text-slate-200">
      {/* Brand */}
      <div className="flex items-center justify-between border-b border-slate-800 px-4 py-4">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-amber-500 text-slate-950 shadow-xs">
            <HardHat className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-bold tracking-tight text-white">{t.appTitle}</p>
            <p className="truncate text-[11px] text-slate-400">{t.appSubtitle}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 lg:hidden"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Company Tenant Pill */}
      <div className="mx-3 mt-3 rounded-lg border border-slate-800 bg-slate-800/60 px-3 py-2">
        <div className="flex items-center gap-2 text-xs text-slate-300">
          <Building2 className="h-3.5 w-3.5 shrink-0 text-amber-400" />
          <span className="truncate font-medium">
            {lang === 'ur' && state.company.nameUr ? state.company.nameUr : state.company.name}
          </span>
        </div>
        <p className="mt-0.5 text-[10px] text-slate-400">
          {t.currencyName} {state.company.registrationNo ? `• ${state.company.registrationNo}` : ''}
        </p>
      </div>

      {/* Navigation */}
      <nav className="mt-3 flex-1 space-y-0.5 overflow-y-auto px-2.5 pb-4">
        {visibleNav.map((item) => {
          const Icon = item.icon;
          const isActive =
            activePage === item.key ||
            (item.key === 'projects' && activePage === 'project_detail');
          const isLocked =
            state.pageSecurity[item.key]?.isPasswordProtected &&
            !unlockedPages.has(item.key);

          return (
            <button
              key={item.key}
              type="button"
              onClick={() => {
                navigate(item.key, item.key === 'projects' ? null : undefined);
                setMobileOpen(false);
              }}
              className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-xs font-medium transition-colors ${
                isActive
                  ? 'bg-amber-500 text-slate-950 font-semibold shadow-xs'
                  : 'text-slate-300 hover:bg-slate-800 hover:text-white'
              }`}
            >
              <span className="flex items-center gap-2.5 truncate">
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{t.nav[item.key]}</span>
              </span>
              {isLocked && <Lock className="h-3 w-3 shrink-0 opacity-75" />}
            </button>
          );
        })}
      </nav>

      {/* Bottom Authenticated User & Logout */}
      <div className="border-t border-slate-800 p-3">
        <div className="rounded-lg bg-slate-800/70 p-2.5">
          <p className="text-[10px] uppercase tracking-wider text-slate-400">{t.common.switchUser}</p>
          <p className="mt-0.5 truncate text-xs font-semibold text-white">
            {currentUser.fullName}
          </p>
          <p className="truncate text-[11px] text-amber-400">
            @{currentUser.username} • {t.roles[currentUser.role]}
          </p>
          <button
            type="button"
            onClick={logout}
            className="mt-2.5 flex w-full items-center justify-center gap-1.5 rounded-md border border-slate-700 bg-slate-900 py-1.5 text-[11px] font-medium text-slate-200 hover:bg-slate-800 hover:text-white"
          >
            <LogOut className="h-3.5 w-3.5" />
            {t.auth.logout}
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-slate-50">
      {/* Desktop Sidebar */}
      <aside className="no-print hidden w-64 shrink-0 lg:block">
        <div className="sticky top-0 h-screen">
          <SidebarContent />
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="no-print fixed inset-0 z-50 flex lg:hidden">
          <div className="w-64 shrink-0">
            <SidebarContent />
          </div>
          <div className="flex-1 bg-slate-950/50" onClick={() => setMobileOpen(false)} />
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Header */}
        <header className="no-print sticky top-0 z-30 flex h-14 items-center justify-between border-b border-slate-200 bg-white px-4 sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50 lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <h1 className="truncate text-sm font-semibold text-slate-900 sm:text-base">
                {t.nav[activePage]}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            {unlockedPages.size > 0 && (
              <button
                type="button"
                onClick={lockAllProtectedPages}
                className="inline-flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-xs font-medium text-amber-800 hover:bg-amber-100"
              >
                <Lock className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">
                  {lang === 'ur' ? 'صفحات مقفل کریں' : lang === 'ar' ? 'قفل الصفحات' : 'Lock Pages'}
                </span>
              </button>
            )}

            <span className="hidden rounded-md border border-emerald-200 bg-emerald-50 px-2 py-1 text-[11px] font-semibold text-emerald-800 sm:inline-flex">
              {(() => {
                const meta = getCurrencyMeta(state.company.currency);
                return `${meta.code} (${lang === 'ar' ? meta.symbolAr : meta.symbolEn})`;
              })()}
            </span>

            {/* Language Switcher */}
            <div className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-50 p-0.5">
              <button
                type="button"
                onClick={() => setLang('en')}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                  lang === 'en' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                <Globe className="h-3 w-3" />
                EN
              </button>
              <button
                type="button"
                onClick={() => setLang('ur')}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                  lang === 'ur' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                اردو
              </button>
              <button
                type="button"
                onClick={() => setLang('ar')}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                  lang === 'ar' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                العربية
              </button>
            </div>
          </div>
        </header>

        {/* Page Body */}
        <main className="flex-1 p-4 sm:p-6">{children}</main>
      </div>
    </div>
  );
};
