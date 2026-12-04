import React, { useState, useEffect } from 'react';
import { onValue, remove, update } from 'firebase/database';
import { userDataRef, getCurrentUserProfile } from '../utils/userDb';
import { useTheme } from '../contexts/ThemeContext';
import Swal from 'sweetalert2';
import {
  LuSettings,
  LuDatabase,
  LuAlertTriangle,
  LuRotateCcw,
  LuSun,
  LuMoon,
  LuTarget,
  LuShieldCheck,
  LuCheck,
  LuUser
} from 'react-icons/lu';

const CARD_SURFACE =
  'bg-white dark:bg-[#11151E] rounded-2xl border border-slate-200/80 dark:border-white/[0.07] shadow-sm dark:shadow-none transition-colors duration-200';

const Settings = () => {
  const { theme, toggleTheme } = useTheme();
  const userProfile = getCurrentUserProfile();
  const [txCount, setTxCount] = useState(0);
  const [budgetCount, setBudgetCount] = useState(0);
  const [noteCount, setNoteCount] = useState(0);
  const [monthlyCap, setMonthlyCap] = useState(3000);
  const [capInput, setCapInput] = useState('3000');

  useEffect(() => {
    const unsubTx = onValue(userDataRef('expense_data_history'), (snap) => {
      setTxCount(snap.exists() ? Object.keys(snap.val()).length : 0);
    });
    const unsubBudget = onValue(userDataRef('budget_allocations'), (snap) => {
      setBudgetCount(snap.exists() ? Object.keys(snap.val()).length : 0);
    });
    const unsubNotes = onValue(userDataRef('keep_note'), (snap) => {
      setNoteCount(snap.exists() ? Object.keys(snap.val()).length : 0);
    });
    const unsubSettings = onValue(userDataRef('dashboard_settings'), (snap) => {
      if (snap.exists() && typeof snap.val().monthlyBudgetCap === 'number') {
        const cap = snap.val().monthlyBudgetCap;
        setMonthlyCap(cap);
        setCapInput(String(cap));
      }
    });

    return () => {
      unsubTx();
      unsubBudget();
      unsubNotes();
      unsubSettings();
    };
  }, []);

  const handleSaveCap = async (e) => {
    e.preventDefault();
    const num = Number(capInput);
    if (Number.isNaN(num) || num < 0) return;
    await update(userDataRef('dashboard_settings'), { monthlyBudgetCap: num });
    Swal.fire({
      title: 'Monthly Budget Cap Updated',
      text: `Set to ₹${num.toLocaleString('en-IN')}`,
      icon: 'success',
      toast: true,
      position: 'top-end',
      showConfirmButton: false,
      timer: 2200
    });
  };

  const handleResetAllData = async () => {
    const result = await Swal.fire({
      title: 'Reset All Transactions & Balance?',
      html: '<p style="font-size:13px;color:#64748b">This permanently deletes all transactions and category budget limits in Firebase and resets your Total Balance to ₹0. Your login credentials will be preserved.<br/><br/>Type <strong>RESET</strong> below to confirm.</p>',
      input: 'text',
      inputPlaceholder: 'Type RESET to confirm',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#e11d48',
      cancelButtonColor: '#64748b',
      confirmButtonText: 'Reset Data',
      preConfirm: (val) => {
        if (val !== 'RESET') {
          Swal.showValidationMessage('Please type RESET in all caps to confirm.');
        }
        return val;
      }
    });

    if (!result.isConfirmed) return;

    try {
      await Promise.all([
        remove(userDataRef('expense_data_history')),
        remove(userDataRef('budget_allocations')),
        update(userDataRef('dashboard_settings'), { balanceOffset: 0, accountOffsets: {} })
      ]);
      Swal.fire({
        title: 'Data Reset Complete',
        text: 'Transactions & budgets cleared. Login credentials preserved.',
        icon: 'success',
        toast: true,
        position: 'top-end',
        showConfirmButton: false,
        timer: 2800
      });
    } catch (err) {
      console.error(err);
      Swal.fire({
        title: 'Reset Failed',
        text: 'Could not reset Firebase data.',
        icon: 'error',
        toast: true,
        position: 'top-end',
        showConfirmButton: false,
        timer: 2800
      });
    }
  };

  return (
    <div className="w-full max-w-[1040px] mx-auto px-4 md:px-8 py-7 space-y-6">
      <div>
        <h1 className="text-[24px] font-bold text-slate-900 dark:text-white tracking-tight flex items-center gap-2.5">
          <LuSettings className="w-6 h-6 text-amber-500 dark:text-amber-400" />
          <span>Settings</span>
        </h1>
        <p className="text-[13px] text-slate-500 dark:text-slate-400 mt-0.5">
          Manage appearance, monthly budget defaults, and Firebase data management
        </p>
      </div>

      {/* Profile Card */}
      <div className={`${CARD_SURFACE} p-5 flex flex-wrap items-center justify-between gap-4`}>
        <div className="flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-2xl bg-amber-500/10 border border-amber-500/25 text-amber-600 dark:text-amber-400 flex items-center justify-center">
            <LuUser className="w-5 h-5" />
          </div>
          <div>
            <div className="text-[15.5px] font-bold text-slate-900 dark:text-white">
              {userProfile.fullName} <span className="text-[12.5px] font-medium text-slate-400">@{userProfile.username}</span>
            </div>
            <div className="text-[12.5px] text-slate-500 dark:text-slate-400 mt-0.5">
              {[userProfile.email, userProfile.phone].filter(Boolean).join(' · ') || 'Personal isolated workspace'}
            </div>
          </div>
        </div>
        <span className="text-[12px] font-semibold text-emerald-600 dark:text-emerald-400">
          Isolated vault: users_data/{userProfile.username}
        </span>
      </div>

      {/* Appearance & Budget Defaults */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <div className={`${CARD_SURFACE} p-6 flex flex-col justify-between gap-4`}>
          <div>
            <h2 className="text-[15.5px] font-bold text-slate-900 dark:text-white">Appearance</h2>
            <p className="text-[12.5px] text-slate-500 dark:text-slate-400 mt-1">
              Switch between Obsidian Dark and Crisp Light workspace themes.
            </p>
          </div>
          <button
            type="button"
            onClick={toggleTheme}
            className="h-10 px-4 rounded-xl bg-slate-100 hover:bg-slate-200/80 dark:bg-white/[0.06] dark:hover:bg-white/[0.12] border border-slate-200 dark:border-white/[0.08] text-slate-800 dark:text-white text-[13px] font-semibold flex items-center justify-between cursor-pointer"
          >
            <span className="flex items-center gap-2">
              {theme === 'dark' ? <LuMoon className="w-4 h-4 text-amber-400" /> : <LuSun className="w-4 h-4 text-amber-500" />}
              <span>Current: {theme === 'dark' ? 'Dark Mode' : 'Light Mode'}</span>
            </span>
            <span className="text-[11.5px] text-amber-600 dark:text-amber-400">Toggle</span>
          </button>
        </div>

        <form onSubmit={handleSaveCap} className={`${CARD_SURFACE} p-6 flex flex-col justify-between gap-4`}>
          <div>
            <h2 className="text-[15.5px] font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <LuTarget className="w-4 h-4 text-amber-500 dark:text-amber-400" />
              <span>Monthly Budget Cap</span>
            </h2>
            <p className="text-[12.5px] text-slate-500 dark:text-slate-400 mt-1">
              Current cap: ₹{monthlyCap.toLocaleString('en-IN')}
            </p>
          </div>
          <div className="flex gap-2">
            <input
              type="number"
              min="0"
              step="any"
              value={capInput}
              onChange={(e) => setCapInput(e.target.value)}
              className="flex-1 h-10 px-3.5 bg-slate-50 dark:bg-[#090B10] rounded-xl border border-slate-200 dark:border-white/[0.1] text-slate-900 dark:text-white font-bold font-tabular outline-none focus:border-amber-500"
            />
            <button
              type="submit"
              className="h-10 px-4 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-950 text-[13px] font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <LuCheck className="w-4 h-4" />
              <span>Save</span>
            </button>
          </div>
        </form>
      </div>

      {/* Data Management Section */}
      <div className={`${CARD_SURFACE} p-6 space-y-5`}>
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-indigo-500/10 border border-indigo-500/20 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
              <LuDatabase className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-[16px] font-bold text-slate-900 dark:text-white">Data Management</h2>
              <p className="text-[12.5px] text-slate-500 dark:text-slate-400">Live Firebase Realtime Database records</p>
            </div>
          </div>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-[11.5px] font-semibold">
            <LuShieldCheck className="w-3.5 h-3.5" />
            <span>User login protected</span>
          </span>
        </div>

        <div className="grid grid-cols-3 gap-3">
          <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#090B10] border border-slate-200/70 dark:border-white/[0.06]">
            <span className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold">Transactions</span>
            <div className="text-[22px] font-bold text-slate-900 dark:text-white font-tabular mt-1">{txCount}</div>
          </div>
          <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#090B10] border border-slate-200/70 dark:border-white/[0.06]">
            <span className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold">Budget Limits</span>
            <div className="text-[22px] font-bold text-slate-900 dark:text-white font-tabular mt-1">{budgetCount}</div>
          </div>
          <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#090B10] border border-slate-200/70 dark:border-white/[0.06]">
            <span className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold">Notes</span>
            <div className="text-[22px] font-bold text-slate-900 dark:text-white font-tabular mt-1">{noteCount}</div>
          </div>
        </div>

        {/* Danger Zone */}
        <div className="p-5 rounded-2xl bg-rose-50/70 dark:bg-rose-500/[0.06] border border-rose-200 dark:border-rose-500/25 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-rose-500/15 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0 mt-0.5">
              <LuAlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-[14.5px] font-bold text-rose-700 dark:text-rose-400">
                Reset All Transactions &amp; Balance
              </h3>
              <p className="text-[12.5px] text-slate-600 dark:text-slate-400 mt-0.5">
                Permanently deletes all transaction history and category limits and sets Total Balance to ₹0. Your user account login stays untouched.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleResetAllData}
            className="h-10 px-4 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-[13px] font-bold flex items-center justify-center gap-2 shrink-0 shadow-sm cursor-pointer transition-colors"
          >
            <LuRotateCcw className="w-4 h-4" />
            <span>Reset Data</span>
          </button>
        </div>
      </div>
    </div>
  );
};

export default Settings;
