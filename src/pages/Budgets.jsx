import React, { useState, useEffect } from 'react';
import { onValue, set, update } from 'firebase/database';
import { userDataRef } from '../utils/userDb';
import { matchesBankAccount, parseTxDate } from '../utils/analytics';
import { useTheme } from '../contexts/ThemeContext';
import { useBankFilter } from '../contexts/BankFilterContext';
import Swal from 'sweetalert2';
import {
  LuTarget,
  LuWallet,
  LuTrendingUp,
  LuSlidersHorizontal,
  LuDownload,
  LuPlus,
  LuX,
  LuCheckCircle2,
  LuAlertTriangle,
  LuTag,
  LuCalendar,
  LuPencil,
  LuPieChart,
  LuLandmark
} from 'react-icons/lu';

const CARD_SURFACE =
  'bg-white dark:bg-[#11151E] rounded-2xl border border-slate-200/80 dark:border-white/[0.07] shadow-sm dark:shadow-none transition-colors duration-200';

const SEGMENT_COLORS = ['bg-amber-400', 'bg-emerald-400', 'bg-indigo-500', 'bg-rose-500', 'bg-sky-400', 'bg-purple-500'];

const Budgets = () => {
  const { theme } = useTheme();
  const {
    selectedBank,
    setSelectedBank,
    selectedBankObj,
    accountBalances,
    combinedBalance,
    banks
  } = useBankFilter();
  const [transactions, setTransactions] = useState([]);
  const [budgetAllocations, setBudgetAllocations] = useState({});
  const [monthlyBudgetCap, setMonthlyBudgetCap] = useState(3000);
  const [isLoaded, setIsLoaded] = useState(false);

  const [isBudgetModalOpen, setIsBudgetModalOpen] = useState(false);
  const [isCapModalOpen, setIsCapModalOpen] = useState(false);
  const [capInput, setCapInput] = useState('3000');

  const [dateFilterType, setDateFilterType] = useState('current');
  const [customStartDate, setCustomStartDate] = useState('');
  const [customEndDate, setCustomEndDate] = useState('');
  const [newCategory, setNewCategory] = useState('');

  useEffect(() => {
    const budgetRef = userDataRef('budget_allocations');
    const unsubBudget = onValue(budgetRef, (snapshot) => {
      setBudgetAllocations(snapshot.exists() ? snapshot.val() : {});
    });

    const settingsRef = userDataRef('dashboard_settings');
    const unsubSettings = onValue(settingsRef, (snapshot) => {
      if (snapshot.exists() && typeof snapshot.val().monthlyBudgetCap === 'number') {
        setMonthlyBudgetCap(snapshot.val().monthlyBudgetCap);
      } else {
        setMonthlyBudgetCap(3000);
      }
    });

    const expenseRef = userDataRef('expense_data_history');
    const unsubTx = onValue(expenseRef, (snapshot) => {
      if (snapshot.exists()) {
        const data = snapshot.val();
        const expenseList = Object.keys(data).map((key) => ({
          id: key,
          ...data[key]
        }));
        setTransactions(expenseList.reverse());
      } else {
        setTransactions([]);
      }
      setIsLoaded(true);
    });

    return () => {
      unsubBudget();
      unsubSettings();
      unsubTx();
    };
  }, []);

  const today = new Date();
  const currentMonthStr = today.toLocaleString('default', { month: 'long' });
  const currentYearStr = today.getFullYear();
  const currentMonthIndex = today.getMonth();
  const daysInMonth = new Date(currentYearStr, currentMonthIndex + 1, 0).getDate();

  const currentDay = today.getDate();
  let daysInPeriod = daysInMonth;
  let daysPassed = currentDay;
  let computedDaysRemaining = Math.max(daysInMonth - currentDay, 1);

  if (dateFilterType === 'custom' && customStartDate && customEndDate) {
    const s = new Date(customStartDate);
    const e = new Date(customEndDate);
    if (s <= e) {
      daysInPeriod = Math.round((e - s) / (1000 * 60 * 60 * 24)) + 1;
      const now = new Date();
      if (now < s) {
        computedDaysRemaining = daysInPeriod;
        daysPassed = 0;
      } else if (now > e) {
        computedDaysRemaining = 0;
        daysPassed = daysInPeriod;
      } else {
        computedDaysRemaining = Math.max(Math.round((e - now) / (1000 * 60 * 60 * 24)), 0);
        daysPassed = Math.max(daysInPeriod - computedDaysRemaining, 1);
      }
    }
  }

  const allBankMonthTransactions = transactions.filter((tx) => {
    if (!tx.date) return false;
    const txDate = parseTxDate(tx.date);
    if (dateFilterType === 'custom' && customStartDate && customEndDate) {
      const s = new Date(customStartDate);
      const e = new Date(customEndDate);
      s.setHours(0, 0, 0, 0);
      e.setHours(23, 59, 59, 999);
      return txDate >= s && txDate <= e;
    }
    return txDate.getMonth() === currentMonthIndex && txDate.getFullYear() === currentYearStr;
  });

  const currentMonthTransactions =
    selectedBank === 'ALL'
      ? allBankMonthTransactions
      : allBankMonthTransactions.filter((tx) => matchesBankAccount(tx, selectedBank));

  const bankSpendSummary = banks.map((bank) => {
    const bankSpent = allBankMonthTransactions
      .filter((t) => t.type === 'debit' && matchesBankAccount(t, bank.id))
      .reduce((sum, t) => sum + Number(t.amount || 0), 0);
    return {
      ...bank,
      spent: bankSpent,
      balance: Number((accountBalances[bank.id] || 0).toFixed(2))
    };
  });
  const totalAllBanksMonthSpent = allBankMonthTransactions
    .filter((t) => t.type === 'debit')
    .reduce((sum, t) => sum + Number(t.amount || 0), 0);

  const totalOutflow = currentMonthTransactions
    .filter((t) => t.type === 'debit')
    .reduce((sum, t) => sum + Number(t.amount || 0), 0);

  const pool = Number(monthlyBudgetCap) || 0;
  const spent = totalOutflow;
  const remaining = pool - spent;
  const consumedPercentNum = pool > 0 ? (spent / pool) * 100 : 0;
  const consumedPercent = consumedPercentNum.toFixed(1);

  const dailyBurnRate = daysPassed > 0 ? spent / daysPassed : 0;
  const dailyBudgetRemaining = computedDaysRemaining > 0 ? Math.max(remaining, 0) / computedDaysRemaining : Math.max(remaining, 0);
  const projectedMonthEnd = spent + dailyBurnRate * computedDaysRemaining;
  const projectedBuffer = pool - projectedMonthEnd;
  const isEarlyEstimate = daysPassed < 7;

  const categorySpending = {};
  currentMonthTransactions
    .filter((t) => t.type === 'debit')
    .forEach((tx) => {
      const cat = tx.category || 'General';
      categorySpending[cat] = (categorySpending[cat] || 0) + Number(tx.amount || 0);
    });

  const allCategories = Array.from(new Set([...Object.keys(categorySpending), ...Object.keys(budgetAllocations)]));
  const envelopeCards = allCategories
    .map((cat) => {
      const spentCat = categorySpending[cat] || 0;
      const rawLimit = budgetAllocations[cat];
      const hasLimit = rawLimit !== undefined && rawLimit !== null && rawLimit !== '';
      const allocated = hasLimit ? Number(rawLimit) : null;
      const remainingCat = hasLimit ? allocated - spentCat : null;
      const isOverBudget = hasLimit ? spentCat > allocated : false;
      const percentNum = hasLimit
        ? allocated > 0
          ? (spentCat / allocated) * 100
          : spentCat > 0
          ? 100
          : 0
        : 0;

      let statusText = 'No limit set';
      let statusTone = 'neutral';
      if (hasLimit) {
        if (isOverBudget) {
          statusText = 'Over Limit';
          statusTone = 'rose';
        } else if (percentNum > 80) {
          statusText = 'Near Limit';
          statusTone = 'amber';
        } else {
          statusText = 'Healthy';
          statusTone = 'emerald';
        }
      }

      return {
        category: cat,
        spent: spentCat,
        hasLimit,
        allocated,
        remaining: remainingCat,
        percentNum,
        percent: percentNum.toFixed(1),
        isOverBudget,
        statusText,
        statusTone
      };
    })
    .sort((a, b) => b.spent - a.spent);

  const handleSaveCap = async (e) => {
    e.preventDefault();
    const numeric = Number(capInput);
    if (Number.isNaN(numeric) || numeric < 0) return;
    await update(userDataRef('dashboard_settings'), { monthlyBudgetCap: numeric });
    setIsCapModalOpen(false);
    Swal.fire({
      title: 'Budget Cap Saved',
      text: `Monthly cap set to ₹${numeric.toLocaleString('en-IN')}`,
      icon: 'success',
      toast: true,
      position: 'top-end',
      showConfirmButton: false,
      timer: 2200
    });
  };

  const handleSaveAllocations = async () => {
    await set(userDataRef('budget_allocations'), budgetAllocations);
    setIsBudgetModalOpen(false);
    Swal.fire({
      title: 'Budgets Saved',
      text: 'Category allocations updated in Firebase',
      icon: 'success',
      toast: true,
      position: 'top-end',
      showConfirmButton: false,
      timer: 2200
    });
  };

  const handleExportCSV = () => {
    if (envelopeCards.length === 0) return;
    const headers = ['Category', 'Allocated', 'Spent', 'Remaining', 'Status'];
    const rows = envelopeCards.map((env) => [env.category, env.allocated, env.spent, env.remaining, env.statusText]);
    const csvContent = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    const bankSlug = selectedBankObj ? `${selectedBankObj.shortName.replace(/\s+/g, '_')}_` : '';
    link.download = `CrownLedger_Budgets_${bankSlug}${currentMonthStr}_${currentYearStr}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  if (!isLoaded) {
    return (
      <div className="w-full max-w-[1440px] mx-auto px-4 md:px-8 py-6 space-y-6">
        <div className="flex items-center justify-between">
          <div className="space-y-2">
            <div className="h-7 w-40 rounded-lg skeleton-shimmer" />
            <div className="h-4 w-56 rounded skeleton-shimmer" />
          </div>
          <div className="flex gap-2">
            <div className="h-10 w-32 rounded-xl skeleton-shimmer" />
            <div className="h-10 w-32 rounded-xl skeleton-shimmer" />
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className={`${CARD_SURFACE} p-5 h-36 flex flex-col justify-between`}>
              <div className="h-4 w-24 rounded skeleton-shimmer" />
              <div className="h-8 w-32 rounded-lg skeleton-shimmer" />
              <div className="h-3 w-full rounded skeleton-shimmer" />
            </div>
          ))}
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {[0, 1, 2].map((i) => (
            <div key={i} className={`${CARD_SURFACE} p-5 h-44 flex flex-col justify-between`}>
              <div className="h-5 w-32 rounded skeleton-shimmer" />
              <div className="h-7 w-40 rounded skeleton-shimmer" />
              <div className="h-2 w-full rounded-full skeleton-shimmer" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="w-full max-w-[1440px] mx-auto px-4 md:px-8 py-6 space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-[24px] font-bold text-slate-900 dark:text-white tracking-tight">Budgets</h1>
            <span className="px-2.5 py-0.5 rounded-full bg-amber-500/10 border border-amber-500/20 text-amber-600 dark:text-amber-400 text-[11.5px] font-semibold font-tabular">
              {computedDaysRemaining}d remaining
            </span>
            {selectedBankObj && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-amber-500/15 border border-amber-500/30 text-amber-700 dark:text-amber-300 text-[12px] font-semibold">
                <span className="w-3.5 h-3.5 rounded-full bg-white overflow-hidden shrink-0">
                  <img src={selectedBankObj.icon} alt={selectedBankObj.shortName} className="w-full h-full object-cover" />
                </span>
                <span>{selectedBankObj.shortName}</span>
                <button
                  type="button"
                  onClick={() => setSelectedBank('ALL')}
                  className="hover:text-amber-900 dark:hover:text-white cursor-pointer"
                  aria-label="Show all banks"
                >
                  <LuX className="w-3 h-3" />
                </button>
              </span>
            )}
          </div>
          <p className="text-[13px] text-slate-500 dark:text-slate-400 mt-0.5">
            {selectedBankObj
              ? `Viewing ${selectedBankObj.name} budget spend for ${currentMonthStr} ${currentYearStr}`
              : `Track monthly spending caps and bank-wise category allocations for ${currentMonthStr} ${currentYearStr}`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-2 bg-white dark:bg-[#11151E] border border-slate-200/90 dark:border-white/[0.08] rounded-xl px-3 h-10 shadow-sm dark:shadow-none">
            <LuCalendar className="w-4 h-4 text-amber-500 dark:text-amber-400 shrink-0" />
            <select
              value={dateFilterType}
              onChange={(e) => setDateFilterType(e.target.value)}
              className="bg-transparent text-[13px] font-medium text-slate-700 dark:text-slate-200 outline-none cursor-pointer"
            >
              <option value="current" className="bg-white dark:bg-[#11151E]">{currentMonthStr} {currentYearStr}</option>
              <option value="custom" className="bg-white dark:bg-[#11151E]">Custom Range</option>
            </select>
          </div>

          {dateFilterType === 'custom' && (
            <div className="flex items-center gap-1.5 bg-white dark:bg-[#11151E] border border-slate-200/90 dark:border-white/[0.08] rounded-xl px-3 h-10">
              <input
                type="date"
                value={customStartDate}
                onChange={(e) => setCustomStartDate(e.target.value)}
                style={{ colorScheme: theme }}
                className="bg-transparent text-[12px] text-slate-700 dark:text-slate-200 outline-none"
              />
              <span className="text-slate-400 text-xs">to</span>
              <input
                type="date"
                value={customEndDate}
                onChange={(e) => setCustomEndDate(e.target.value)}
                style={{ colorScheme: theme }}
                className="bg-transparent text-[12px] text-slate-700 dark:text-slate-200 outline-none"
              />
            </div>
          )}

          <button
            type="button"
            onClick={handleExportCSV}
            className="h-10 px-3.5 bg-white dark:bg-[#11151E] border border-slate-200/90 dark:border-white/[0.08] hover:border-slate-300 dark:hover:border-white/[0.15] text-slate-700 dark:text-slate-200 rounded-xl text-[13px] font-semibold flex items-center gap-2 shadow-sm dark:shadow-none transition-all cursor-pointer"
          >
            <LuDownload className="w-4 h-4 text-slate-500 dark:text-slate-400" />
            <span>CSV</span>
          </button>

          <button
            type="button"
            onClick={() => setIsBudgetModalOpen(true)}
            className="h-10 px-4 bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-100 text-white dark:text-slate-950 rounded-xl text-[13px] font-bold flex items-center gap-2 shadow-sm transition-all cursor-pointer"
          >
            <LuSlidersHorizontal className="w-4 h-4" />
            <span>Manage Budgets</span>
          </button>
        </div>
      </div>

      {/* Bank-Wise Monthly Spend Switcher */}
      <section aria-label="Bank-wise budget spend" className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-7 gap-2.5">
        <button
          type="button"
          onClick={() => setSelectedBank('ALL')}
          className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
            selectedBank === 'ALL'
              ? 'bg-amber-500/10 dark:bg-amber-400/10 border-amber-500 dark:border-amber-400 shadow-sm'
              : 'bg-white dark:bg-[#11151E] border-slate-200/80 dark:border-white/[0.07] hover:border-slate-300 dark:hover:border-white/[0.16]'
          }`}
        >
          <div className="flex items-center justify-between gap-1.5 mb-1.5">
            <span className="w-6 h-6 rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
              <LuLandmark className="w-3.5 h-3.5" />
            </span>
            <span className="text-[10.5px] font-semibold text-slate-400 font-tabular">
              Bal ₹{combinedBalance.toLocaleString('en-IN')}
            </span>
          </div>
          <div className="text-[12.5px] font-bold text-slate-900 dark:text-white truncate">All Banks</div>
          <div className="text-[11.5px] font-bold font-tabular text-rose-600 dark:text-rose-400 mt-0.5 truncate">
            Spent ₹{totalAllBanksMonthSpent.toLocaleString('en-IN')}
          </div>
        </button>

        {bankSpendSummary.map((b) => {
          const isSel = selectedBank === b.id;
          return (
            <button
              key={b.id}
              type="button"
              onClick={() => setSelectedBank(isSel ? 'ALL' : b.id)}
              className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                isSel
                  ? 'bg-amber-500/10 dark:bg-amber-400/10 border-amber-500 dark:border-amber-400 shadow-sm'
                  : 'bg-white dark:bg-[#11151E] border-slate-200/80 dark:border-white/[0.07] hover:border-slate-300 dark:hover:border-white/[0.16]'
              }`}
            >
              <div className="flex items-center justify-between gap-1.5 mb-1.5">
                <span className="w-6 h-6 rounded-full bg-white border border-slate-200 dark:border-white/15 overflow-hidden shrink-0">
                  <img src={b.icon} alt={b.shortName} className="w-full h-full object-cover" />
                </span>
                <span className="text-[10.5px] font-semibold text-slate-400 font-tabular truncate">
                  ₹{b.balance.toLocaleString('en-IN')}
                </span>
              </div>
              <div className="text-[12.5px] font-bold text-slate-900 dark:text-white truncate">{b.shortName}</div>
              <div className="text-[11.5px] font-bold font-tabular text-slate-600 dark:text-slate-300 mt-0.5 truncate">
                Spent ₹{b.spent.toLocaleString('en-IN')}
              </div>
            </button>
          );
        })}
      </section>

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5">
        <div className={`${CARD_SURFACE} p-5 flex flex-col justify-between min-h-[148px]`}>
          <div className="flex items-center justify-between">
            <span className="text-[11.5px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">Monthly Cap</span>
            <button
              type="button"
              onClick={() => {
                setCapInput(String(pool));
                setIsCapModalOpen(true);
              }}
              className="h-7 px-2.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-white/[0.06] dark:hover:bg-white/[0.12] text-slate-700 dark:text-slate-200 text-[11.5px] font-semibold flex items-center gap-1 cursor-pointer"
            >
              <LuPencil className="w-3 h-3 text-amber-500 dark:text-amber-400" />
              <span>Edit</span>
            </button>
          </div>
          <div className="text-[28px] font-bold text-slate-900 dark:text-white font-tabular my-2">
            ₹{pool.toLocaleString('en-IN')}
          </div>
          <div className="flex items-center justify-between pt-2.5 border-t border-slate-100 dark:border-white/[0.06] text-[12px] text-slate-500">
            <span>Active categories</span>
            <span className="font-semibold text-slate-800 dark:text-slate-200 font-tabular">{envelopeCards.length}</span>
          </div>
        </div>

        <div className={`${CARD_SURFACE} p-5 flex flex-col justify-between min-h-[148px]`}>
          <div className="flex items-center justify-between">
            <span className="text-[11.5px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">Total Spent</span>
            <span className="px-2 py-0.5 rounded-md bg-rose-50 dark:bg-rose-500/10 text-rose-600 dark:text-rose-400 text-[11px] font-semibold font-tabular">
              {consumedPercent}%
            </span>
          </div>
          <div className="my-2">
            <div className="text-[28px] font-bold text-slate-900 dark:text-white font-tabular">
              ₹{spent.toLocaleString('en-IN')}
            </div>
            <div className="w-full h-1.5 bg-slate-100 dark:bg-white/[0.07] rounded-full overflow-hidden mt-2.5">
              <div
                className={`h-full rounded-full ${consumedPercentNum > 90 ? 'bg-rose-500' : consumedPercentNum > 70 ? 'bg-amber-400' : 'bg-gradient-to-r from-amber-400 to-emerald-400'}`}
                style={{ width: `${Math.min(consumedPercentNum, 100)}%` }}
              />
            </div>
          </div>
          <div className="text-[12px] text-slate-500">
            {consumedPercentNum > 100 ? 'Over monthly limit' : 'Within budget target'}
          </div>
        </div>

        <div className={`${CARD_SURFACE} p-5 flex flex-col justify-between min-h-[148px]`}>
          <div className="flex items-center justify-between">
            <span className="text-[11.5px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">Remaining</span>
            <div className="w-8 h-8 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
              <LuWallet className="w-4 h-4" />
            </div>
          </div>
          <div className={`text-[28px] font-bold font-tabular my-2 ${remaining >= 0 ? 'text-slate-900 dark:text-white' : 'text-rose-600 dark:text-rose-400'}`}>
            ₹{remaining.toLocaleString('en-IN')}
          </div>
          <div className="flex items-center justify-between pt-2.5 border-t border-slate-100 dark:border-white/[0.06] text-[12px]">
            <span className="text-slate-500">Daily budget remaining</span>
            <span className="font-semibold text-amber-600 dark:text-amber-400 font-tabular">₹{Math.round(dailyBudgetRemaining).toLocaleString('en-IN')}/day</span>
          </div>
        </div>

        <div className={`${CARD_SURFACE} p-5 flex flex-col justify-between min-h-[148px]`}>
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11.5px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              {isEarlyEstimate ? 'Early Estimate' : 'Projected Spend'}
            </span>
            <span className={`px-2 py-0.5 rounded-md text-[11px] font-semibold font-tabular ${isEarlyEstimate ? 'bg-amber-50 dark:bg-amber-500/10 text-amber-600 dark:text-amber-400' : projectedBuffer >= 0 ? 'bg-emerald-50 dark:bg-emerald-500/10 text-emerald-600 dark:text-emerald-400' : 'bg-rose-50 dark:bg-rose-500/10 text-rose-600 dark:text-rose-400'}`}>
              {isEarlyEstimate ? `Based on ${daysPassed}d` : projectedBuffer >= 0 ? 'On Track' : 'Over Pace'}
            </span>
          </div>
          <div className="text-[28px] font-bold text-slate-900 dark:text-white font-tabular my-2">
            ₹{Math.round(projectedMonthEnd).toLocaleString('en-IN')}
          </div>
          <div className="flex items-center justify-between pt-2.5 border-t border-slate-100 dark:border-white/[0.06] text-[12px]">
            <span className="text-slate-500">Daily avg ({currentMonthStr})</span>
            <span className="font-semibold text-slate-800 dark:text-slate-200 font-tabular">₹{Math.round(dailyBurnRate).toLocaleString('en-IN')}/day</span>
          </div>
        </div>
      </div>

      {/* Segmented Bar */}
      <div className={`${CARD_SURFACE} p-5 space-y-3`}>
        <div className="flex items-center justify-between">
          <span className="text-[13px] font-bold text-slate-900 dark:text-white">Spending Distribution vs Monthly Cap</span>
          <span className="text-[12px] font-tabular text-slate-500">
            ₹{spent.toLocaleString('en-IN')} / ₹{pool.toLocaleString('en-IN')}
          </span>
        </div>
        <div className="w-full h-3 rounded-full bg-slate-100 dark:bg-white/[0.06] flex overflow-hidden gap-0.5">
          {envelopeCards.map((env, i) => {
            const width = pool > 0 ? Math.min((env.spent / pool) * 100, 100) : 0;
            return width > 0 ? (
              <div
                key={env.category}
                className={`${SEGMENT_COLORS[i % SEGMENT_COLORS.length]} h-full transition-all duration-500`}
                style={{ width: `${width}%` }}
                title={`${env.category}: ₹${env.spent.toLocaleString('en-IN')}`}
              />
            ) : null;
          })}
        </div>
      </div>

      {/* Category Envelopes Grid */}
      {envelopeCards.length === 0 ? (
        <div className={`${CARD_SURFACE} py-14 px-6 text-center`}>
          <div className="w-12 h-12 rounded-2xl bg-slate-100 dark:bg-white/[0.04] border border-slate-200/70 dark:border-white/[0.07] text-amber-500 dark:text-amber-400 flex items-center justify-center mx-auto mb-3">
            <LuPieChart className="w-5 h-5" />
          </div>
          <p className="text-[15px] font-semibold text-slate-800 dark:text-slate-200">No category budgets configured yet</p>
          <p className="text-[12.5px] text-slate-500 mt-1">Click "Manage Budgets" to set spending limits per category.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {envelopeCards.map((env) => (
            <div key={env.category} className={`${CARD_SURFACE} p-5 flex flex-col justify-between gap-4`}>
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-white/[0.05] border border-slate-200/70 dark:border-white/[0.08] text-slate-700 dark:text-slate-200 flex items-center justify-center">
                    <LuTag className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="text-[14.5px] font-bold text-slate-900 dark:text-white">{env.category}</div>
                    <div className="text-[11.5px] text-slate-500">Monthly category limit</div>
                  </div>
                </div>

                <span
                  className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                    env.statusTone === 'rose'
                      ? 'bg-rose-50 dark:bg-rose-500/15 text-rose-600 dark:text-rose-400'
                      : env.statusTone === 'amber'
                      ? 'bg-amber-50 dark:bg-amber-500/15 text-amber-600 dark:text-amber-400'
                      : env.statusTone === 'emerald'
                      ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                      : 'bg-slate-100 dark:bg-white/[0.06] text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {env.statusTone === 'rose' && <LuAlertTriangle className="w-3 h-3" />}
                  {env.statusTone === 'emerald' && <LuCheckCircle2 className="w-3 h-3" />}
                  <span>{env.statusText}</span>
                </span>
              </div>

              <div className="flex items-end justify-between">
                <div>
                  <span className="text-[11px] uppercase tracking-wider font-semibold text-slate-400 dark:text-slate-500">Spent</span>
                  <div className="flex items-baseline gap-1.5 mt-0.5 font-tabular">
                    <span className={`text-[22px] font-bold ${env.isOverBudget ? 'text-rose-600 dark:text-rose-400' : 'text-slate-900 dark:text-white'}`}>
                      ₹{env.spent.toLocaleString('en-IN')}
                    </span>
                    {env.hasLimit && (
                      <span className="text-[13px] text-slate-400 dark:text-slate-500">/ ₹{env.allocated.toLocaleString('en-IN')}</span>
                    )}
                  </div>
                </div>

                {env.hasLimit ? (
                  <div className="text-right">
                    <span className="text-[11px] uppercase tracking-wider font-semibold text-slate-400 dark:text-slate-500">
                      {env.isOverBudget ? 'Over by' : 'Left'}
                    </span>
                    <div className={`text-[15px] font-bold font-tabular mt-0.5 ${env.isOverBudget ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400'}`}>
                      ₹{Math.abs(env.remaining).toLocaleString('en-IN')}
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setIsBudgetModalOpen(true)}
                    className="h-8 px-3 rounded-lg bg-amber-500/10 hover:bg-amber-500/20 text-amber-600 dark:text-amber-400 text-[12px] font-semibold cursor-pointer transition-colors"
                  >
                    Set limit
                  </button>
                )}
              </div>

              <div className="w-full h-1.5 bg-slate-100 dark:bg-white/[0.07] rounded-full overflow-hidden">
                {env.hasLimit ? (
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${
                      env.isOverBudget ? 'bg-rose-500' : env.percentNum > 80 ? 'bg-amber-400' : 'bg-emerald-500'
                    }`}
                    style={{ width: `${Math.min(env.percentNum, 100)}%` }}
                  />
                ) : (
                  <div className="h-full w-full bg-slate-200/70 dark:bg-white/[0.06]" />
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Manage Category Budgets Modal */}
      {isBudgetModalOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 dark:bg-black/75 backdrop-blur-sm p-4">
          <div className="bg-white dark:bg-[#11151E] w-full max-w-md rounded-3xl shadow-2xl overflow-hidden border border-slate-200 dark:border-white/[0.1] flex flex-col max-h-[88vh]">
            <div className="px-6 py-5 border-b border-slate-100 dark:border-white/[0.07] flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-amber-500/10 dark:bg-amber-400/15 text-amber-600 dark:text-amber-400 flex items-center justify-center">
                  <LuSlidersHorizontal className="w-[18px] h-[18px]" />
                </div>
                <div>
                  <h2 className="text-[16px] font-bold text-slate-900 dark:text-white">Category Budgets</h2>
                  <p className="text-[12px] text-slate-500 dark:text-slate-400">Set monthly limits per category</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsBudgetModalOpen(false)}
                className="w-8 h-8 rounded-full bg-slate-100 dark:bg-white/[0.06] flex items-center justify-center text-slate-500 dark:text-slate-400 cursor-pointer"
              >
                <LuX className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-4 overflow-y-auto">
              {allCategories.map((cat) => (
                <div key={cat} className="space-y-1.5">
                  <label className="text-[11px] uppercase tracking-wider font-bold text-slate-500 dark:text-slate-400 block">
                    {cat} (₹)
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={budgetAllocations[cat] ?? ''}
                    onChange={(e) => {
                      const val = e.target.value === '' ? '' : Number(e.target.value);
                      setBudgetAllocations((prev) => ({ ...prev, [cat]: val }));
                    }}
                    className="w-full h-11 px-3.5 bg-slate-50 dark:bg-[#090B10] rounded-xl border border-slate-200 dark:border-white/[0.08] text-slate-900 dark:text-white font-semibold font-tabular focus:outline-none focus:border-amber-500"
                    placeholder="0"
                  />
                </div>
              ))}

              <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-[#090B10] border border-dashed border-slate-300 dark:border-white/[0.12] space-y-2">
                <label className="text-[11px] uppercase tracking-wider font-bold text-slate-500 dark:text-slate-400 block">
                  Add New Category
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newCategory}
                    onChange={(e) => setNewCategory(e.target.value)}
                    placeholder="e.g. Food, Rent, Travel"
                    className="flex-1 h-10 px-3 bg-white dark:bg-[#11151E] rounded-xl border border-slate-200 dark:border-white/[0.08] text-[13px] text-slate-900 dark:text-white focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (newCategory.trim()) {
                        setBudgetAllocations((prev) => ({ ...prev, [newCategory.trim()]: 0 }));
                        setNewCategory('');
                      }
                    }}
                    className="px-3.5 h-10 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-[13px] font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <LuPlus className="w-4 h-4" />
                    <span>Add</span>
                  </button>
                </div>
              </div>
            </div>

            <div className="px-6 py-4 border-t border-slate-100 dark:border-white/[0.07] flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsBudgetModalOpen(false)}
                className="px-4 h-10 rounded-xl text-[13px] font-semibold text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-white/[0.06] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveAllocations}
                className="px-5 h-10 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-950 text-[13px] font-bold cursor-pointer"
              >
                Save Changes
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Monthly Cap Modal */}
      {isCapModalOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 dark:bg-black/75 backdrop-blur-sm p-4">
          <div className="bg-white dark:bg-[#11151E] w-full max-w-sm rounded-3xl shadow-2xl overflow-hidden border border-slate-200 dark:border-white/[0.1]">
            <div className="px-5 py-4 border-b border-slate-100 dark:border-white/[0.07] flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-amber-500/10 dark:bg-amber-400/15 text-amber-600 dark:text-amber-400 flex items-center justify-center">
                  <LuTarget className="w-4 h-4" />
                </div>
                <h3 className="text-[15px] font-bold text-slate-900 dark:text-white">Edit Monthly Cap</h3>
              </div>
              <button type="button" onClick={() => setIsCapModalOpen(false)} className="w-8 h-8 rounded-full bg-slate-100 dark:bg-white/[0.06] flex items-center justify-center text-slate-500">
                <LuX className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveCap} className="p-5 space-y-4">
              <input
                type="number"
                min="0"
                step="any"
                required
                autoFocus
                value={capInput}
                onChange={(e) => setCapInput(e.target.value)}
                className="w-full h-11 px-3.5 bg-slate-50 dark:bg-[#090B10] rounded-xl border border-slate-200 dark:border-white/[0.1] text-slate-900 dark:text-white text-lg font-bold font-tabular focus:outline-none focus:border-amber-500"
              />
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setIsCapModalOpen(false)} className="px-4 h-9 rounded-xl text-[13px] font-semibold text-slate-500">
                  Cancel
                </button>
                <button type="submit" className="px-5 h-9 rounded-xl bg-amber-500 text-slate-950 text-[13px] font-bold">
                  Save
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default Budgets;
