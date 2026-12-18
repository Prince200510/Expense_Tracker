import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  LuLayoutDashboard,
  LuArrowLeftRight,
  LuPieChart,
  LuBarChart3,
  LuStickyNote,
  LuPlus,
  LuLogOut,
  LuSearch,
  LuX,
  LuCrown,
  LuShieldCheck,
  LuMenu,
  LuSun,
  LuMoon,
  LuSettings,
  LuLandmark,
  LuPiggyBank,
  LuCompass,
  LuCalculator
} from 'react-icons/lu';
import QuickAddModal from '../components/Dashboard/QuickAddModal';
import { useTheme } from '../contexts/ThemeContext';
import { useBankFilter } from '../contexts/BankFilterContext';
import { signOut } from 'firebase/auth';
import { auth } from '../services/firebase';
import { getCurrentUserProfile, clearLocalUserSession } from '../utils/userDb';

const NAV_ITEMS = [
  { to: '/expense/main', match: 'main', label: 'Overview', icon: LuLayoutDashboard },
  { to: '/expense/transactions', match: 'transactions', label: 'Transactions', icon: LuArrowLeftRight },
  { to: '/expense/budgets', match: 'budgets', label: 'Budgets', icon: LuPieChart },
  { to: '/expense/reports', match: 'reports', label: 'Analytics', icon: LuBarChart3 },
  { to: '/expense/trips', match: 'trips', label: 'Trips & Plans', icon: LuCompass },
  { to: '/expense/bill-calculator', match: 'bill-calculator', label: 'Bill Calculator', icon: LuCalculator },
  { to: '/expense/savings', match: 'savings', label: 'Savings & FD', icon: LuPiggyBank },
  { to: '/expense/savenote', match: 'savenote', label: 'Notes', icon: LuStickyNote },
  { to: '/expense/settings', match: 'settings', label: 'Settings', icon: LuSettings }
];

const DashboardLayout = ({ children, setIsAuthenticated }) => {
  const location = useLocation();
  const navigate = useNavigate();
  const currentPath = location.pathname;
  const isIndependentSavingsPage =
    currentPath.includes('/savings') ||
    currentPath.includes('/trips') ||
    currentPath.includes('/bill-calculator');
  const { theme, toggleTheme } = useTheme();
  const {
    selectedBank,
    setSelectedBank,
    selectedBankObj,
    accountBalances,
    combinedBalance,
    banks
  } = useBankFilter();
  const [isQuickAddOpen, setIsQuickAddOpen] = useState(false);
  const [isMobileDrawerOpen, setIsMobileDrawerOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const userProfile = getCurrentUserProfile();
  const storedUser = userProfile.fullName || userProfile.username || 'User';
  const userInitial = storedUser.charAt(0).toUpperCase();

  const handleLogout = async () => {
    try {
      await signOut(auth);
    } catch (err) {
      console.error('Sign out error:', err);
    }
    clearLocalUserSession();
    setIsAuthenticated(false);
    navigate('/');
  };

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    if (searchQuery.trim()) {
      navigate('/expense/transactions');
    }
  };

  return (
    <div className="relative bg-[#EEF2F8] dark:bg-[#070A12] text-slate-900 dark:text-slate-100 antialiased flex min-h-screen transition-colors duration-300 overflow-x-hidden">
      {/* --- LIQUID GLASS AMBIENT BACKDROP CANVAS (Exact CrownLedger Palette) --- */}
      <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden" aria-hidden="true">
        {/* Light Mode Frosted Ambient Orbs (Alabaster, Cool Slate, Soft Champagne Gold) */}
        <div
          className="dark:hidden absolute inset-0"
          style={{
            background:
              'radial-gradient(ellipse 60% 50% at 12% 10%, rgba(245, 158, 11, 0.16), transparent 62%), radial-gradient(ellipse 55% 55% at 88% 18%, rgba(100, 116, 139, 0.22), transparent 64%), radial-gradient(ellipse 55% 50% at 78% 84%, rgba(30, 58, 138, 0.14), transparent 62%), radial-gradient(ellipse 50% 45% at 16% 86%, rgba(16, 185, 129, 0.10), transparent 62%), linear-gradient(155deg, #EDF1F8 0%, #F5F7FC 48%, #E6ECF5 100%)'
          }}
        />
        <div className="dark:hidden absolute -top-24 -left-16 w-[380px] h-[380px] rounded-full bg-amber-400/20 blur-[90px]" />
        <div className="dark:hidden absolute top-1/3 -right-24 w-[420px] h-[420px] rounded-full bg-slate-400/25 blur-[100px]" />
        <div className="dark:hidden absolute -bottom-24 left-1/3 w-[360px] h-[360px] rounded-full bg-sky-300/20 blur-[95px]" />

        {/* Dark Mode Liquid Obsidian Orbs (Deep Midnight Navy + Restrained Champagne Gold) */}
        <div
          className="hidden dark:block absolute inset-0"
          style={{
            background:
              'radial-gradient(ellipse 65% 55% at 14% 12%, rgba(245, 158, 11, 0.15), transparent 62%), radial-gradient(ellipse 65% 60% at 88% 16%, rgba(30, 58, 138, 0.34), transparent 66%), radial-gradient(ellipse 55% 55% at 82% 85%, rgba(245, 158, 11, 0.10), transparent 62%), radial-gradient(ellipse 55% 50% at 18% 84%, rgba(14, 165, 233, 0.14), transparent 64%), linear-gradient(160deg, #060911 0%, #0C1222 50%, #070A12 100%)'
          }}
        />
        <div className="hidden dark:block absolute -top-28 -left-20 w-[420px] h-[420px] rounded-full bg-amber-500/12 blur-[110px]" />
        <div className="hidden dark:block absolute top-1/4 -right-24 w-[460px] h-[460px] rounded-full bg-blue-900/30 blur-[120px]" />
        <div className="hidden dark:block absolute -bottom-28 left-1/3 w-[400px] h-[400px] rounded-full bg-sky-500/10 blur-[110px]" />
      </div>

      {/* --- DESKTOP SIDEBAR (LIQUID GLASS) --- */}
      <aside className="hidden md:flex fixed left-0 top-0 h-screen w-64 glass-chrome border-r z-50 flex-col justify-between select-none transition-colors duration-200">
        <div className="flex flex-col flex-1 overflow-y-auto">
          {/* Brand Header */}
          <div className="h-16 px-6 flex items-center gap-3 border-b border-slate-200/50 dark:border-white/[0.07]">
            <div className="w-9 h-9 rounded-xl bg-amber-500/15 dark:bg-amber-400/15 border border-amber-500/30 dark:border-amber-400/30 text-amber-600 dark:text-amber-400 flex items-center justify-center shadow-[0_0_20px_rgba(245,158,11,0.18)]">
              <LuCrown className="w-[18px] h-[18px]" />
            </div>
            <div className="flex flex-col min-w-0">
              <span className="text-[15px] font-bold text-slate-900 dark:text-white tracking-tight leading-none">
                Crown<span className="text-amber-600 dark:text-amber-400">Ledger</span>
              </span>
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mt-1">Private Wealth</span>
            </div>
          </div>

          {/* Primary Navigation */}
          <div className="px-3.5 py-6">
            <span className="px-3 text-[10.5px] font-semibold uppercase tracking-[0.12em] text-slate-500/80 dark:text-slate-400/80 block mb-3">
              Navigation
            </span>
            <nav className="space-y-1.5">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const isActive = currentPath.includes(item.match);
                return (
                  <Link
                    key={item.to}
                    to={item.to}
                    className={`flex items-center gap-3 px-3.5 py-2.5 rounded-2xl text-[13.5px] font-semibold transition-all duration-200 ${
                      isActive
                        ? 'glass-active-amber text-slate-900 dark:text-amber-300 border'
                        : 'text-slate-600 dark:text-slate-300/80 hover:bg-white/50 dark:hover:bg-white/[0.06] hover:text-slate-900 dark:hover:text-white border border-transparent'
                    }`}
                  >
                    <Icon className={`w-[17px] h-[17px] ${isActive ? 'text-amber-600 dark:text-amber-400' : 'text-slate-400 dark:text-slate-500'}`} />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </nav>
          </div>
        </div>

        {/* Bottom User Status Card */}
        <div className="p-4 border-t border-slate-200/50 dark:border-white/[0.07]">
          <div className="p-3 rounded-2xl glass-subtle flex items-center justify-between">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-full glass-pill-gold text-slate-950 text-xs font-extrabold flex items-center justify-center shrink-0">
                {userInitial}
              </div>
              <div className="min-w-0">
                <div className="text-[13px] font-semibold text-slate-900 dark:text-white truncate">{storedUser}</div>
                <div className="flex items-center gap-1.5 text-[11px] text-emerald-600 dark:text-emerald-400 font-medium">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 dark:bg-emerald-400 animate-pulse" />
                  <span>Live Sync</span>
                </div>
              </div>
            </div>
            <LuShieldCheck className="w-4 h-4 text-slate-400 dark:text-slate-500 shrink-0" />
          </div>
        </div>
      </aside>

      {/* --- MOBILE HEADER (LIQUID GLASS) --- */}
      <header className="md:hidden fixed top-0 w-full z-[70] pt-safe glass-chrome border-b">
        <div className="h-14 px-4 flex items-center justify-between">
          <button
            type="button"
            onClick={() => setIsMobileDrawerOpen(true)}
            className="w-9 h-9 rounded-full glass-subtle text-slate-700 dark:text-slate-200 flex items-center justify-center active:scale-95 transition-transform"
            aria-label="Open Menu"
          >
            <LuMenu className="w-4 h-4" />
          </button>

          <div className="flex items-center gap-2">
            <LuCrown className="w-4 h-4 text-amber-500 dark:text-amber-400" />
            <span className="text-[14px] font-bold text-slate-900 dark:text-white tracking-tight">
              Crown<span className="text-amber-600 dark:text-amber-400">Ledger</span>
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={toggleTheme}
              className="w-9 h-9 rounded-full glass-subtle text-slate-700 dark:text-amber-400 flex items-center justify-center active:scale-95 transition-transform"
              aria-label="Toggle Theme"
            >
              {theme === 'dark' ? <LuSun className="w-4 h-4" /> : <LuMoon className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="w-9 h-9 rounded-full glass-subtle text-slate-600 dark:text-slate-300 flex items-center justify-center active:scale-95 transition-transform"
              aria-label="Sign Out"
            >
              <LuLogOut className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Mobile Global Bank Switcher Strip (hidden on independent Savings & FD page) */}
        {!isIndependentSavingsPage && (
        <div className="h-10 px-3 border-t border-slate-100 dark:border-white/[0.06] flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          <button
            type="button"
            onClick={() => setSelectedBank('ALL')}
            className={`inline-flex items-center gap-1.5 px-2.5 h-7 rounded-lg text-[11.5px] font-semibold border shrink-0 transition-colors ${
              selectedBank === 'ALL'
                ? 'bg-amber-500/15 border-amber-500/50 text-slate-900 dark:text-amber-300'
                : 'bg-slate-100/80 dark:bg-white/[0.04] border-transparent text-slate-600 dark:text-slate-300'
            }`}
          >
            <LuLandmark className="w-3 h-3 text-amber-500 shrink-0" />
            <span>All</span>
            <span className="font-tabular opacity-85">₹{combinedBalance.toLocaleString('en-IN')}</span>
          </button>
          {banks.map((b) => {
            const isSel = selectedBank === b.id;
            const bal = Number((accountBalances[b.id] || 0).toFixed(2));
            return (
              <button
                key={b.id}
                type="button"
                onClick={() => setSelectedBank(isSel ? 'ALL' : b.id)}
                className={`inline-flex items-center gap-1.5 px-2.5 h-7 rounded-lg text-[11.5px] font-semibold border shrink-0 transition-colors ${
                  isSel
                    ? 'bg-amber-500/15 border-amber-500/50 text-slate-900 dark:text-amber-300'
                    : 'bg-slate-100/80 dark:bg-white/[0.04] border-transparent text-slate-600 dark:text-slate-300'
                }`}
              >
                <span className="w-3.5 h-3.5 rounded-full bg-white overflow-hidden shrink-0">
                  <img src={b.icon} alt={b.shortName} className="w-full h-full object-cover" />
                </span>
                <span>{b.shortName}</span>
                <span className="font-tabular opacity-85">₹{bal.toLocaleString('en-IN')}</span>
              </button>
            );
          })}
        </div>
        )}
      </header>

      {/* --- MOBILE SIDEBAR DRAWER --- */}
      <div className={`md:hidden fixed inset-0 z-[80] ${isMobileDrawerOpen ? 'pointer-events-auto' : 'pointer-events-none'}`}>
        <div
          className={`absolute inset-0 bg-black/60 backdrop-blur-sm transition-opacity duration-300 ${
            isMobileDrawerOpen ? 'opacity-100' : 'opacity-0'
          }`}
          onClick={() => setIsMobileDrawerOpen(false)}
        />
        <div
          className={`absolute top-0 left-0 h-full w-72 glass-modal border-r transition-transform duration-300 ease-out flex flex-col ${
            isMobileDrawerOpen ? 'translate-x-0' : '-translate-x-full'
          }`}
        >
          <div className="p-6 pb-5 border-b border-slate-100 dark:border-white/[0.06]">
            <div className="flex justify-between items-center mb-5">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-amber-500/10 dark:bg-amber-400/15 border border-amber-500/25 dark:border-amber-400/30 text-amber-600 dark:text-amber-400 flex items-center justify-center">
                  <LuCrown className="w-[18px] h-[18px]" />
                </div>
                <span className="font-bold text-[15px] text-slate-900 dark:text-white tracking-tight">
                  Crown<span className="text-amber-600 dark:text-amber-400">Ledger</span>
                </span>
              </div>
              <button
                type="button"
                onClick={() => setIsMobileDrawerOpen(false)}
                className="w-8 h-8 rounded-full bg-slate-100 dark:bg-white/[0.06] flex items-center justify-center text-slate-500 dark:text-slate-300 transition-colors"
              >
                <LuX className="w-4 h-4" />
              </button>
            </div>
            <div className="text-[14px] font-semibold text-slate-900 dark:text-white">{storedUser}</div>
            <div className="text-[11px] text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5 mt-0.5">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 dark:bg-emerald-400" />
              <span>Firebase Live Sync</span>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto py-4 px-3">
            <nav className="space-y-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const isActive = currentPath.includes(item.match);
                return (
                  <Link
                    key={item.to}
                    to={item.to}
                    onClick={() => setIsMobileDrawerOpen(false)}
                    className={`flex items-center gap-3 px-4 py-3 rounded-xl text-[14px] font-medium transition-all ${
                      isActive
                        ? 'bg-slate-900 dark:bg-white/[0.08] text-white border border-slate-900 dark:border-white/[0.08]'
                        : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-white/[0.04]'
                    }`}
                  >
                    <Icon className={`w-[18px] h-[18px] ${isActive ? 'text-amber-400' : 'text-slate-400 dark:text-slate-500'}`} />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </nav>
          </div>

          <div className="p-4 border-t border-slate-100 dark:border-white/[0.06] space-y-2">
            <button
              type="button"
              onClick={toggleTheme}
              className="flex items-center gap-3 px-4 py-2.5 w-full text-left text-slate-700 dark:text-slate-300 font-medium hover:bg-slate-100 dark:hover:bg-white/[0.05] rounded-xl transition-colors text-[14px]"
            >
              {theme === 'dark' ? <LuSun className="w-[18px] h-[18px] text-amber-400" /> : <LuMoon className="w-[18px] h-[18px] text-slate-500" />}
              <span>{theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setIsMobileDrawerOpen(false);
                handleLogout();
              }}
              className="flex items-center gap-3 px-4 py-2.5 w-full text-left text-rose-600 dark:text-rose-400 font-medium hover:bg-rose-50 dark:hover:bg-rose-500/10 rounded-xl transition-colors text-[14px]"
            >
              <LuLogOut className="w-[18px] h-[18px]" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      </div>

      {/* --- MAIN CONTENT AREA --- */}
      <div className="md:pl-64 flex flex-col min-h-screen w-full min-w-0 relative z-10">
        {/* DESKTOP TOP HEADER (LIQUID GLASS) */}
        <header className="hidden md:flex fixed top-0 left-64 right-0 h-16 glass-chrome border-b z-40 items-center justify-between px-8 gap-4 transition-colors duration-200">
          <div className="flex items-center gap-3 flex-1 min-w-0">
            <form onSubmit={handleSearchSubmit} className="flex items-center flex-1 max-w-xs lg:max-w-sm">
              <div className="relative w-full">
                <LuSearch className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search transactions, merchants..."
                  className="w-full h-10 pl-10 pr-4 glass-subtle rounded-full text-[13px] text-slate-900 dark:text-white placeholder:text-slate-500/80 dark:placeholder:text-slate-400 focus:outline-none focus:border-amber-500/60 dark:focus:border-amber-400/50 transition-all"
                />
              </div>
            </form>

            {/* Global Bank-Wise Filter Selector (hidden on independent Savings & FD page) */}
            {!isIndependentSavingsPage && (
            <div
              className={`h-10 px-3.5 rounded-full border flex items-center gap-2 transition-all shrink-0 ${
                selectedBank !== 'ALL'
                  ? 'glass-active-amber'
                  : 'glass-subtle hover:border-amber-400/40'
              }`}
            >
              {selectedBankObj ? (
                <span className="w-5 h-5 rounded-full bg-white border border-slate-200 dark:border-white/15 overflow-hidden shrink-0">
                  <img src={selectedBankObj.icon} alt={selectedBankObj.shortName} className="w-full h-full object-cover" />
                </span>
              ) : (
                <LuLandmark className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
              )}
              <select
                aria-label="Filter entire app by bank account"
                value={selectedBank}
                onChange={(e) => setSelectedBank(e.target.value)}
                className="bg-transparent text-[12.5px] font-semibold text-slate-800 dark:text-slate-100 outline-none cursor-pointer pr-1"
              >
                <option value="ALL" className="bg-white dark:bg-[#11151E]">
                  All Banks · ₹{combinedBalance.toLocaleString('en-IN')}
                </option>
                {banks.map((b) => (
                  <option key={b.id} value={b.id} className="bg-white dark:bg-[#11151E]">
                    {b.shortName} · ₹{Number((accountBalances[b.id] || 0).toFixed(2)).toLocaleString('en-IN')}
                  </option>
                ))}
              </select>
              {selectedBank !== 'ALL' && (
                <button
                  type="button"
                  onClick={() => setSelectedBank('ALL')}
                  className="w-5 h-5 rounded-full bg-amber-500/20 hover:bg-amber-500/30 text-amber-700 dark:text-amber-300 flex items-center justify-center cursor-pointer transition-colors"
                  title="Show all banks"
                  aria-label="Reset bank filter to all banks"
                >
                  <LuX className="w-3 h-3" />
                </button>
              )}
            </div>
            )}
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={toggleTheme}
              className="h-10 px-3.5 glass-subtle hover:border-amber-400/40 text-slate-700 dark:text-slate-200 rounded-full flex items-center gap-2 text-[12.5px] font-semibold transition-all cursor-pointer"
              title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
            >
              {theme === 'dark' ? (
                <>
                  <LuSun className="w-4 h-4 text-amber-400" />
                  <span>Light</span>
                </>
              ) : (
                <>
                  <LuMoon className="w-4 h-4 text-slate-600" />
                  <span>Dark</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => setIsQuickAddOpen(true)}
              className="h-10 px-4 glass-pill-gold hover:brightness-105 text-slate-950 rounded-full flex items-center gap-2 text-[13px] font-bold active:scale-[0.98] transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
            >
              <LuPlus className="w-4 h-4" />
              <span>Add transaction</span>
            </button>

            <button
              type="button"
              onClick={handleLogout}
              className="w-10 h-10 glass-subtle hover:border-rose-400/50 text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 rounded-full flex items-center justify-center transition-colors cursor-pointer"
              title="Sign Out"
            >
              <LuLogOut className="w-[17px] h-[17px]" />
            </button>
          </div>
        </header>

        {/* PAGE CONTENT (TRANSPARENT SO LIQUID BACKDROP REFRACTS THROUGH GLASS CARDS) */}
        <main
          className={`w-full ${
            isIndependentSavingsPage ? 'pt-14' : 'pt-[96px]'
          } md:pt-16 pb-28 md:pb-10 flex-1 bg-transparent transition-colors duration-200`}
        >
          {children}
        </main>
      </div>

      {/* --- MOBILE FLOATING LIQUID GLASS DOCK --- */}
      <nav className="md:hidden fixed bottom-0 left-0 w-full z-[70] pb-safe pointer-events-none">
        <div className="px-4 pb-4 pt-2 pointer-events-auto">
          <div className="glass-dock rounded-full flex justify-between items-center h-[66px] px-2.5 relative">
            <div className="flex flex-1 justify-evenly items-center pr-8">
              <Link
                to="/expense/main"
                className={`flex flex-col items-center justify-center gap-0.5 w-[58px] h-[48px] rounded-full transition-all ${
                  currentPath.includes('main')
                    ? 'glass-active-amber border text-amber-700 dark:text-amber-300'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                <LuLayoutDashboard className="w-[19px] h-[19px]" />
                <span className="text-[10px] font-bold">Home</span>
              </Link>
              <Link
                to="/expense/reports"
                className={`flex flex-col items-center justify-center gap-0.5 w-[58px] h-[48px] rounded-full transition-all ${
                  currentPath.includes('reports')
                    ? 'glass-active-amber border text-amber-700 dark:text-amber-300'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                <LuBarChart3 className="w-[19px] h-[19px]" />
                <span className="text-[10px] font-bold">Analytics</span>
              </Link>
            </div>

            <div className="absolute left-1/2 -top-5 -translate-x-1/2">
              <button
                type="button"
                onClick={() => setIsQuickAddOpen(true)}
                className="w-[54px] h-[54px] rounded-full glass-pill-gold text-slate-950 flex items-center justify-center active:scale-95 transition-transform focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
                aria-label="Add transaction"
              >
                <LuPlus className="w-6 h-6" />
              </button>
            </div>

            <div className="flex flex-1 justify-evenly items-center pl-8">
              <Link
                to="/expense/budgets"
                className={`flex flex-col items-center justify-center gap-0.5 w-[58px] h-[48px] rounded-full transition-all ${
                  currentPath.includes('budgets')
                    ? 'glass-active-amber border text-amber-700 dark:text-amber-300'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                <LuPieChart className="w-[19px] h-[19px]" />
                <span className="text-[10px] font-bold">Budgets</span>
              </Link>
              <Link
                to="/expense/transactions"
                className={`flex flex-col items-center justify-center gap-0.5 w-[58px] h-[48px] rounded-full transition-all ${
                  currentPath.includes('transactions')
                    ? 'glass-active-amber border text-amber-700 dark:text-amber-300'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                <LuArrowLeftRight className="w-[19px] h-[19px]" />
                <span className="text-[10px] font-bold">Activity</span>
              </Link>
            </div>
          </div>
        </div>
      </nav>

      <QuickAddModal
        isOpen={isQuickAddOpen}
        onClose={() => setIsQuickAddOpen(false)}
        defaultBankId={selectedBank !== 'ALL' ? selectedBank : 'indian_bank'}
      />
    </div>
  );
};

export default DashboardLayout;
