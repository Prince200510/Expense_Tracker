import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  LuCrown,
  LuWallet,
  LuPencil,
  LuTrendingUp,
  LuTrendingDown,
  LuArrowDownLeft,
  LuArrowUpRight,
  LuArrowLeftRight,
  LuArrowRight,
  LuDownload,
  LuCalendar,
  LuTarget,
  LuX,
  LuUtensils,
  LuHome,
  LuCar,
  LuFilm,
  LuBriefcase,
  LuShoppingBag,
  LuReceipt,
  LuSparkles
} from 'react-icons/lu';
import { calculateAnalytics, calculateAccountBalances, parseTxDate } from '../../utils/analytics';
import { BANKS, getBankById } from '../../utils/banks';
import { useTheme } from '../../contexts/ThemeContext';

const CATEGORY_COLORS = ['#f59e0b', '#10b981', '#6366f1', '#f43f5e', '#38bdf8', '#a855f7'];

const CARD_SURFACE =
  'bg-white dark:bg-[#11151E] rounded-2xl border border-slate-200/80 dark:border-white/[0.07] hover:border-slate-300 dark:hover:border-white/[0.12] shadow-sm dark:shadow-none transition-all duration-200';

const getCategoryIcon = (category = '') => {
  const c = category.toLowerCase();
  if (c.includes('food') || c.includes('din')) return LuUtensils;
  if (c.includes('hous') || c.includes('rent')) return LuHome;
  if (c.includes('trans') || c.includes('travel') || c.includes('uber')) return LuCar;
  if (c.includes('entertain') || c.includes('movie')) return LuFilm;
  if (c.includes('salary') || c.includes('income')) return LuBriefcase;
  return LuShoppingBag;
};

const DesktopView = ({
  allTransactions,
  transactions,
  timeFilter,
  setTimeFilter,
  selectedDate,
  setSelectedDate,
  balanceOffset = 0,
  budgetCap = 3000,
  onUpdateBalance,
  onResetBalance,
  onSyncBalance,
  onUpdateBudgetCap
}) => {
  const { theme } = useTheme();
  const [isBalanceModalOpen, setIsBalanceModalOpen] = useState(false);
  const [balanceInput, setBalanceInput] = useState('');
  const [isBudgetModalOpen, setIsBudgetModalOpen] = useState(false);
  const [budgetInput, setBudgetInput] = useState('');

  const today = new Date();
  const activeDate = selectedDate || today;

  const allTimeAnalytics = calculateAnalytics(allTransactions || []);
  const accountBalances = calculateAccountBalances(allTransactions || []);
  const activeAccounts = BANKS.filter((b) => typeof accountBalances[b.id] === 'number' && accountBalances[b.id] !== 0);
  const rawBalance = allTimeAnalytics?.totalNetWorth || 0;
  const effectiveBalance = Number((rawBalance + (balanceOffset || 0)).toFixed(2));
  const displayBalance = effectiveBalance === 0 ? 0 : effectiveBalance;

  const currentMonthTransactions = (allTransactions || []).filter((tx) => {
    if (!tx.date) return false;
    const txDate = parseTxDate(tx.date);
    return txDate.getMonth() === activeDate.getMonth() && txDate.getFullYear() === activeDate.getFullYear();
  });

  const currentMonthAnalytics = calculateAnalytics(currentMonthTransactions);
  const inflowNum = currentMonthAnalytics?.totalInflow || 0;
  const outflowNum = currentMonthAnalytics?.totalOutflow || 0;
  const surplusNum = currentMonthAnalytics?.netSurplus || 0;
  const savingsVelocity = Number(currentMonthAnalytics?.savingsVelocity || 0);

  const activeBudgetCap = Number(budgetCap) || 0;
  const remainingBudget = activeBudgetCap - outflowNum;
  const spentPercentRaw = activeBudgetCap > 0 ? (outflowNum / activeBudgetCap) * 100 : 0;
  const spentPercent = spentPercentRaw.toFixed(1);
  const spentBarWidth = Math.min(Math.max(spentPercentRaw, 0), 100);

  const daysInMonth = new Date(activeDate.getFullYear(), activeDate.getMonth() + 1, 0).getDate();
  const isCurrentMonth = today.getMonth() === activeDate.getMonth() && today.getFullYear() === activeDate.getFullYear();
  const daysLeft = isCurrentMonth ? Math.max(daysInMonth - today.getDate(), 1) : daysInMonth;
  const safeDailyLimit = activeBudgetCap > 0 ? Math.max(Math.round(remainingBudget / daysLeft), 0) : 0;
  const receiptsCount = currentMonthTransactions.filter((t) => t.type === 'credit').length;
  const expensesCount = currentMonthTransactions.filter((t) => t.type === 'debit').length;

  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const activeMonthLabel = `${monthNames[activeDate.getMonth()]} ${activeDate.getFullYear()}`;

  // Chart Buckets
  const chartBuckets = [];
  if (timeFilter === '7D') {
    for (let i = 6; i >= 0; i--) {
      const d = new Date(today);
      d.setDate(today.getDate() - i);
      chartBuckets.push({ label: `${d.getDate()} ${monthNames[d.getMonth()]}`, dateKey: d.toDateString(), inflow: 0, outflow: 0 });
    }
  } else if (timeFilter === '30D') {
    for (let i = 5; i >= 0; i--) {
      const dEnd = new Date(today);
      dEnd.setDate(today.getDate() - i * 5);
      dEnd.setHours(23, 59, 59);
      const dStart = new Date(dEnd);
      dStart.setDate(dEnd.getDate() - 4);
      dStart.setHours(0, 0, 0);
      chartBuckets.push({ label: `${dStart.getDate()}-${dEnd.getDate()}`, startDate: dStart, endDate: dEnd, inflow: 0, outflow: 0 });
    }
  } else if (timeFilter === '3M') {
    for (let i = 5; i >= 0; i--) {
      const dEnd = new Date(today);
      dEnd.setDate(today.getDate() - i * 15);
      dEnd.setHours(23, 59, 59);
      const dStart = new Date(dEnd);
      dStart.setDate(dEnd.getDate() - 14);
      dStart.setHours(0, 0, 0);
      chartBuckets.push({ label: `${dStart.getDate()} ${monthNames[dStart.getMonth()]}`, startDate: dStart, endDate: dEnd, inflow: 0, outflow: 0 });
    }
  } else if (timeFilter === '1Y') {
    for (let i = 11; i >= 0; i--) {
      const d = new Date(today.getFullYear(), today.getMonth() - i, 1);
      chartBuckets.push({ label: monthNames[d.getMonth()], year: d.getFullYear(), month: d.getMonth(), inflow: 0, outflow: 0 });
    }
  } else if (timeFilter === 'YTD') {
    const mCount = today.getMonth() + 1;
    for (let i = mCount - 1; i >= 0; i--) {
      const d = new Date(today.getFullYear(), today.getMonth() - i, 1);
      chartBuckets.push({ label: monthNames[d.getMonth()], year: d.getFullYear(), month: d.getMonth(), inflow: 0, outflow: 0 });
    }
  } else {
    for (let i = 5; i >= 0; i--) {
      const d = new Date(today.getFullYear(), today.getMonth() - i, 1);
      chartBuckets.push({ label: monthNames[d.getMonth()], year: d.getFullYear(), month: d.getMonth(), inflow: 0, outflow: 0 });
    }
  }

  (transactions || []).forEach((tx) => {
    if (!tx.date) return;
    const txDate = parseTxDate(tx.date);
    let bucket = null;
    if (['1Y', '6M', 'YTD'].includes(timeFilter)) {
      bucket = chartBuckets.find((b) => b.year === txDate.getFullYear() && b.month === txDate.getMonth());
    } else if (timeFilter === '7D') {
      bucket = chartBuckets.find((b) => b.dateKey === txDate.toDateString());
    } else {
      bucket = chartBuckets.find((b) => txDate >= b.startDate && txDate <= b.endDate);
    }
    if (bucket) {
      if (tx.type === 'credit') bucket.inflow += Number(tx.amount || 0);
      if (tx.type === 'debit') bucket.outflow += Number(tx.amount || 0);
    }
  });

  const maxChartVal = Math.max(...chartBuckets.flatMap((b) => [b.inflow, b.outflow]), 1000);
  const gridMax = Math.ceil(maxChartVal / 1000) * 1000;
  const formatScale = (val) => (val >= 1000 ? `₹${(val / 1000).toFixed(val % 1000 === 0 ? 0 : 1)}k` : `₹${val}`);

  // Category Breakdown
  const categorySpending = {};
  currentMonthTransactions.forEach((tx) => {
    if (tx.type === 'debit') {
      const cat = tx.category || 'General';
      categorySpending[cat] = (categorySpending[cat] || 0) + (parseFloat(tx.amount) || 0);
    }
  });
  const sortedCategories = Object.entries(categorySpending).sort((a, b) => b[1] - a[1]);

  let cumulativePct = 0;
  const donutSegments = sortedCategories.slice(0, 6).map(([cat, amt], idx) => {
    const pct = outflowNum > 0 ? (amt / outflowNum) * 100 : 0;
    const segment = {
      cat,
      amt,
      pct,
      offset: -cumulativePct,
      color: CATEGORY_COLORS[idx % CATEGORY_COLORS.length]
    };
    cumulativePct += pct;
    return segment;
  });

  const openBalanceModal = () => {
    setBalanceInput(String(displayBalance));
    setIsBalanceModalOpen(true);
  };

  const handleBalanceSubmit = async (e) => {
    e.preventDefault();
    if (balanceInput === '' || Number.isNaN(Number(balanceInput))) return;
    if (onUpdateBalance) await onUpdateBalance(Number(balanceInput));
    setIsBalanceModalOpen(false);
  };

  const openBudgetModal = () => {
    setBudgetInput(String(activeBudgetCap));
    setIsBudgetModalOpen(true);
  };

  const handleBudgetSubmit = async (e) => {
    e.preventDefault();
    if (budgetInput === '' || Number.isNaN(Number(budgetInput)) || Number(budgetInput) < 0) return;
    if (onUpdateBudgetCap) await onUpdateBudgetCap(Number(budgetInput));
    setIsBudgetModalOpen(false);
  };

  return (
    <div className="w-full max-w-[1440px] mx-auto px-8 py-7 space-y-6">
      {/* Top Header */}
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-[24px] font-bold text-slate-900 dark:text-white tracking-tight">Overview</h1>
          <p className="text-[13px] text-slate-500 dark:text-slate-400 mt-0.5">
            Your balance, cash flow, and budget for <span className="text-slate-800 dark:text-slate-200 font-medium">{activeMonthLabel}</span>
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <div className="flex items-center bg-white dark:bg-[#11151E] border border-slate-200/90 dark:border-white/[0.08] hover:border-slate-300 dark:hover:border-white/[0.15] rounded-xl px-3.5 h-10 shadow-sm dark:shadow-none transition-colors">
            <LuCalendar className="w-4 h-4 text-amber-500 dark:text-amber-400 mr-2 shrink-0" />
            <input
              type="month"
              className="bg-transparent text-[13px] font-medium text-slate-700 dark:text-slate-200 outline-none cursor-pointer"
              style={{ colorScheme: theme }}
              value={`${activeDate.getFullYear()}-${String(activeDate.getMonth() + 1).padStart(2, '0')}`}
              onChange={(e) => {
                if (e.target.value) {
                  const [year, month] = e.target.value.split('-');
                  setSelectedDate(new Date(year, month - 1, 1));
                }
              }}
            />
          </div>

          <Link
            to="/expense/download"
            className="h-10 px-4 bg-white dark:bg-[#11151E] border border-slate-200/90 dark:border-white/[0.08] hover:border-slate-300 dark:hover:border-white/[0.15] hover:bg-slate-50 dark:hover:bg-[#161B26] text-slate-700 dark:text-slate-200 rounded-xl text-[13px] font-semibold flex items-center gap-2 shadow-sm dark:shadow-none transition-all"
          >
            <LuDownload className="w-4 h-4 text-slate-500 dark:text-slate-400" />
            <span>Export</span>
          </Link>
        </div>
      </div>

      {/* ROW 1: 4 COHESIVE KPI CARDS */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5">
        {/* Card 1: Total Balance */}
        <div className="relative overflow-hidden bg-white dark:bg-[#11151E] rounded-2xl border border-amber-400/40 dark:border-amber-400/20 hover:border-amber-500/50 dark:hover:border-amber-400/35 shadow-sm dark:shadow-none p-5 transition-all duration-200 flex flex-col justify-between min-h-[164px]">
          <div className="absolute -right-10 -top-10 w-32 h-32 rounded-full bg-amber-400/[0.08] dark:bg-amber-400/[0.07] blur-2xl pointer-events-none" />

          <div className="relative z-10 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-amber-500/10 dark:bg-amber-400/10 border border-amber-500/25 dark:border-amber-400/20 text-amber-600 dark:text-amber-400 flex items-center justify-center">
                <LuCrown className="w-[17px] h-[17px]" />
              </div>
              <span className="text-[12px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Total Balance
              </span>
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={openBalanceModal}
                className="w-7 h-7 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-white/[0.05] dark:hover:bg-white/[0.12] border border-slate-200/80 dark:border-white/[0.07] text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white flex items-center justify-center transition-colors cursor-pointer"
                title="Edit Total Balance"
              >
                <LuPencil className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="relative z-10 my-3">
            <div className="text-[28px] font-bold text-slate-900 dark:text-white tracking-tight font-tabular leading-tight">
              ₹{displayBalance.toLocaleString('en-IN')}
            </div>
          </div>

          <div className="relative z-10 flex items-center justify-between pt-3 border-t border-slate-100 dark:border-white/[0.06] text-[11.5px]">
            <span className={`inline-flex items-center gap-1 font-semibold ${surplusNum >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
              {surplusNum >= 0 ? <LuTrendingUp className="w-3.5 h-3.5" /> : <LuTrendingDown className="w-3.5 h-3.5" />}
              {savingsVelocity}% saved
            </span>
            <span className="text-slate-400 dark:text-slate-500 font-medium">
              {balanceOffset !== 0 ? 'Custom set' : `${(allTransactions || []).length} entries`}
            </span>
          </div>
        </div>

        {/* Card 2: Income */}
        <div className={`${CARD_SURFACE} p-5 flex flex-col justify-between min-h-[164px]`}>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                <LuArrowDownLeft className="w-[18px] h-[18px]" />
              </div>
              <span className="text-[12px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Income
              </span>
            </div>
            <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-white/[0.05] text-slate-600 dark:text-slate-300 text-[11px] font-semibold">
              {monthNames[activeDate.getMonth()]}
            </span>
          </div>

          <div className="my-3">
            <div className="text-[28px] font-bold text-slate-900 dark:text-white tracking-tight font-tabular leading-tight">
              ₹{inflowNum.toLocaleString('en-IN')}
            </div>
          </div>

          <div className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-white/[0.06] text-[11.5px]">
            <span className="text-emerald-600 dark:text-emerald-400 font-medium">{receiptsCount} credits</span>
            <span className="text-slate-400 dark:text-slate-500 font-tabular">
              Net {surplusNum >= 0 ? '+' : '-'}₹{Math.abs(surplusNum).toLocaleString('en-IN')}
            </span>
          </div>
        </div>

        {/* Card 3: Expenses */}
        <div className={`${CARD_SURFACE} p-5 flex flex-col justify-between min-h-[164px]`}>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-600 dark:text-rose-400 flex items-center justify-center">
                <LuArrowUpRight className="w-[18px] h-[18px]" />
              </div>
              <span className="text-[12px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Expenses
              </span>
            </div>
            <span className="px-2 py-0.5 rounded-md bg-rose-50 dark:bg-rose-500/10 text-rose-600 dark:text-rose-400 text-[11px] font-semibold font-tabular">
              {inflowNum > 0 ? `${((outflowNum / inflowNum) * 100).toFixed(0)}%` : '0%'}
            </span>
          </div>

          <div className="my-3">
            <div className="text-[28px] font-bold text-slate-900 dark:text-white tracking-tight font-tabular leading-tight">
              ₹{outflowNum.toLocaleString('en-IN')}
            </div>
          </div>

          <div className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-white/[0.06] text-[11.5px]">
            <span className="text-rose-600 dark:text-rose-400 font-medium">{expensesCount} debits</span>
            <span className="text-slate-400 dark:text-slate-500">{daysLeft}d left</span>
          </div>
        </div>

        {/* Card 4: Budget Left */}
        <div className={`${CARD_SURFACE} p-5 flex flex-col justify-between min-h-[164px]`}>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-indigo-500/10 border border-indigo-500/20 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
                <LuTarget className="w-[17px] h-[17px]" />
              </div>
              <span className="text-[12px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Budget Left
              </span>
            </div>
            <button
              type="button"
              onClick={openBudgetModal}
              className="h-7 px-2.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-white/[0.05] dark:hover:bg-white/[0.12] border border-slate-200/80 dark:border-white/[0.08] text-slate-700 dark:text-slate-200 text-[11.5px] font-semibold flex items-center gap-1 transition-colors cursor-pointer"
              title="Edit Monthly Budget Cap"
            >
              <LuPencil className="w-3 h-3 text-amber-500 dark:text-amber-400" />
              <span>Edit</span>
            </button>
          </div>

          <div className="my-2.5">
            <div className={`text-[28px] font-bold font-tabular tracking-tight leading-tight ${remainingBudget >= 0 ? 'text-slate-900 dark:text-white' : 'text-rose-600 dark:text-rose-400'}`}>
              ₹{remainingBudget.toLocaleString('en-IN')}
            </div>
            <div className="w-full h-1.5 bg-slate-100 dark:bg-white/[0.07] rounded-full overflow-hidden mt-2.5">
              <div
                className={`h-full rounded-full transition-all duration-500 ${
                  spentPercentRaw > 90
                    ? 'bg-rose-500'
                    : spentPercentRaw > 70
                    ? 'bg-amber-400'
                    : 'bg-gradient-to-r from-amber-400 to-emerald-400'
                }`}
                style={{ width: `${spentBarWidth}%` }}
              />
            </div>
          </div>

          <div className="flex items-center justify-between pt-2.5 border-t border-slate-100 dark:border-white/[0.06] text-[11.5px]">
            <span className="text-slate-400 dark:text-slate-500">Cap ₹{activeBudgetCap.toLocaleString('en-IN')} ({spentPercent}%)</span>
            <span className="font-semibold text-amber-600 dark:text-amber-400 font-tabular" title="Daily budget remaining">₹{safeDailyLimit}/day left</span>
          </div>
        </div>
      </div>

      {/* ACCOUNT & WALLET BALANCES STRIP */}
      {activeAccounts.length > 0 && (
        <div className="flex flex-wrap items-center gap-2.5">
          {activeAccounts.map((acc) => {
            const bal = accountBalances[acc.id] || 0;
            return (
              <div
                key={acc.id}
                className="inline-flex items-center gap-2.5 px-3.5 py-2 rounded-xl bg-white dark:bg-[#11151E] border border-slate-200/80 dark:border-white/[0.07] shadow-sm dark:shadow-none"
              >
                <span className="w-6 h-6 rounded-full bg-white border border-slate-200/80 dark:border-white/10 overflow-hidden shrink-0">
                  <img src={acc.icon} alt={acc.shortName} className="w-full h-full object-cover" />
                </span>
                <div className="flex items-baseline gap-2">
                  <span className="text-[12px] font-semibold text-slate-600 dark:text-slate-300">{acc.shortName}</span>
                  <span className={`text-[13px] font-bold font-tabular ${bal >= 0 ? 'text-slate-900 dark:text-white' : 'text-rose-600 dark:text-rose-400'}`}>
                    ₹{bal.toLocaleString('en-IN')}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ROW 2: ANALYTICS BENTO */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Cash Flow Chart */}
        <div className={`lg:col-span-8 ${CARD_SURFACE} p-6 flex flex-col justify-between`}>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
            <div>
              <h2 className="text-[16px] font-bold text-slate-900 dark:text-white">Cash Flow Trend</h2>
              <p className="text-[12px] text-slate-500 dark:text-slate-400 mt-0.5">Income vs expenses across selected range</p>
            </div>
            <div className="inline-flex items-center bg-slate-100 dark:bg-[#090B10] p-1 rounded-xl self-start border border-slate-200/70 dark:border-white/[0.07]">
              {['7D', '30D', '3M', '6M', '1Y', 'YTD'].map((tf) => (
                <button
                  key={tf}
                  type="button"
                  onClick={() => setTimeFilter(tf)}
                  className={`px-3 py-1.5 rounded-lg text-[12px] font-semibold transition-all cursor-pointer ${
                    timeFilter === tf
                      ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-950 shadow-sm'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {tf}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-col justify-between h-60">
            <div className="flex-1 flex items-end justify-between gap-2 sm:gap-4 pt-4 pb-2 border-b border-slate-200/70 dark:border-white/[0.06] relative">
              <div className="absolute inset-x-0 top-4 border-t border-dashed border-slate-200/80 dark:border-white/[0.06] pointer-events-none flex justify-end">
                <span className="text-[10px] font-medium text-slate-400 dark:text-slate-500 font-tabular -mt-2 bg-white dark:bg-[#11151E] pl-1.5">{formatScale(gridMax)}</span>
              </div>
              <div className="absolute inset-x-0 top-1/2 border-t border-dashed border-slate-200/80 dark:border-white/[0.06] pointer-events-none flex justify-end">
                <span className="text-[10px] font-medium text-slate-400 dark:text-slate-500 font-tabular -mt-2 bg-white dark:bg-[#11151E] pl-1.5">{formatScale(Math.round(gridMax / 2))}</span>
              </div>

              {chartBuckets.map((b, idx) => {
                const inPct = Math.max((b.inflow / gridMax) * 100, b.inflow > 0 ? 5 : 0);
                const outPct = Math.max((b.outflow / gridMax) * 100, b.outflow > 0 ? 5 : 0);
                return (
                  <div key={idx} className="flex-1 flex flex-col items-center h-full justify-end group relative z-10">
                    <div className="w-full flex items-end justify-center gap-1.5 h-full max-w-[44px]">
                      <div
                        title={`Income: ₹${b.inflow.toLocaleString('en-IN')}`}
                        className="flex-1 rounded-t-md bg-gradient-to-t from-emerald-600 to-emerald-400 group-hover:brightness-110 transition-all duration-300"
                        style={{ height: `${inPct}%`, minHeight: b.inflow > 0 ? '6px' : '3px', opacity: b.inflow > 0 ? 1 : 0.16 }}
                      />
                      <div
                        title={`Expense: ₹${b.outflow.toLocaleString('en-IN')}`}
                        className="flex-1 rounded-t-md bg-gradient-to-t from-amber-600 to-amber-400 group-hover:brightness-110 transition-all duration-300"
                        style={{ height: `${outPct}%`, minHeight: b.outflow > 0 ? '6px' : '3px', opacity: b.outflow > 0 ? 1 : 0.16 }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="flex items-center justify-between pt-2.5">
              {chartBuckets.map((b, idx) => (
                <span key={idx} className="flex-1 text-center text-[11px] font-medium text-slate-400 dark:text-slate-500 truncate">
                  {b.label}
                </span>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-6 mt-4 pt-3 border-t border-slate-100 dark:border-white/[0.06] text-[12px] font-medium text-slate-500 dark:text-slate-400">
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 dark:bg-emerald-400" />
              <span>Income</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-amber-500 dark:bg-amber-400" />
              <span>Expenses</span>
            </div>
          </div>
        </div>

        {/* Top Spending Card */}
        <div className={`lg:col-span-4 ${CARD_SURFACE} p-6 flex flex-col justify-between`}>
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-[16px] font-bold text-slate-900 dark:text-white">Top Spending</h2>
              <p className="text-[12px] text-slate-500 dark:text-slate-400 mt-0.5">{activeMonthLabel} breakdown</p>
            </div>
            <span className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-white/[0.06] text-[13px] font-bold text-slate-900 dark:text-white font-tabular">
              ₹{outflowNum.toLocaleString('en-IN')}
            </span>
          </div>

          {sortedCategories.length > 0 ? (
            <>
              <div className="flex items-center justify-center my-2">
                <div className="relative w-36 h-36 flex items-center justify-center">
                  <svg className="w-full h-full -rotate-90" viewBox="0 0 36 36">
                    <circle
                      cx="18"
                      cy="18"
                      r="15.915"
                      fill="transparent"
                      stroke={theme === 'dark' ? 'rgba(255,255,255,0.06)' : '#f1f5f9'}
                      strokeWidth="3.8"
                    />
                    {donutSegments.map((seg) => (
                      <circle
                        key={seg.cat}
                        cx="18"
                        cy="18"
                        r="15.915"
                        fill="transparent"
                        stroke={seg.color}
                        strokeDasharray={`${seg.pct} ${100 - seg.pct}`}
                        strokeDashoffset={seg.offset}
                        strokeWidth="3.8"
                        strokeLinecap="butt"
                      />
                    ))}
                  </svg>
                  <div className="absolute flex flex-col items-center justify-center text-center px-2">
                    <span className="text-[10px] uppercase tracking-wider font-semibold text-slate-400 dark:text-slate-500">Top</span>
                    <span className="text-[13px] font-bold text-slate-900 dark:text-white truncate max-w-[90px]">{sortedCategories[0][0]}</span>
                    <span className="text-[11px] text-amber-600 dark:text-amber-400 font-bold font-tabular">
                      {outflowNum > 0 ? ((sortedCategories[0][1] / outflowNum) * 100).toFixed(0) : 0}%
                    </span>
                  </div>
                </div>
              </div>

              <div className="space-y-3 mt-4">
                {sortedCategories.slice(0, 4).map(([cat, amt], idx) => {
                  const pct = outflowNum > 0 ? ((amt / outflowNum) * 100).toFixed(0) : 0;
                  return (
                    <div key={cat} className="flex items-center justify-between text-[13px]">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: CATEGORY_COLORS[idx % CATEGORY_COLORS.length] }}
                        />
                        <span className="font-medium text-slate-700 dark:text-slate-300 truncate">{cat}</span>
                      </div>
                      <div className="flex items-center gap-2 font-tabular">
                        <span className="font-semibold text-slate-900 dark:text-white">₹{amt.toLocaleString('en-IN')}</span>
                        <span className="text-[11px] text-slate-400 dark:text-slate-500 w-8 text-right">{pct}%</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center text-center py-10 px-4">
              <div className="w-12 h-12 rounded-2xl bg-slate-100 dark:bg-white/[0.04] border border-slate-200/70 dark:border-white/[0.07] text-amber-500 dark:text-amber-400 flex items-center justify-center mb-3">
                <LuSparkles className="w-5 h-5" />
              </div>
              <p className="text-[14px] font-semibold text-slate-800 dark:text-slate-200">No spending yet</p>
              <p className="text-[12px] text-slate-500 mt-1">Add your first expense to see category insights.</p>
            </div>
          )}

          <div className="mt-5 pt-3 border-t border-slate-100 dark:border-white/[0.06] flex items-center justify-between">
            <Link
              to="/expense/budgets"
              className="text-[12.5px] font-semibold text-amber-600 dark:text-amber-400 hover:text-amber-500 dark:hover:text-amber-300 flex items-center gap-1 transition-colors"
            >
              <span>Manage Budgets</span>
              <LuArrowRight className="w-3.5 h-3.5" />
            </Link>
            <span className="text-[11px] text-emerald-600 dark:text-emerald-400 font-medium">Live sync</span>
          </div>
        </div>
      </div>

      {/* ROW 3: RECENT TRANSACTIONS */}
      <div className={`${CARD_SURFACE} p-6`}>
        <div className="flex items-center justify-between mb-5">
          <div>
            <h2 className="text-[16px] font-bold text-slate-900 dark:text-white">Recent Transactions</h2>
            <p className="text-[12px] text-slate-500 dark:text-slate-400 mt-0.5">Latest recorded credits and debits</p>
          </div>
          <Link
            to="/expense/transactions"
            className="h-9 px-3.5 rounded-xl bg-slate-100 hover:bg-slate-200/80 dark:bg-white/[0.05] dark:hover:bg-white/[0.1] border border-slate-200/70 dark:border-white/[0.07] text-slate-700 dark:text-slate-200 text-[12.5px] font-semibold flex items-center gap-1.5 transition-colors"
          >
            <span>View All</span>
            <LuArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        {(transactions || []).length > 0 ? (
          <div className="divide-y divide-slate-100 dark:divide-white/[0.05]">
            {transactions.slice(0, 6).map((tx) => {
              const isCredit = tx.type === 'credit';
              const isTransfer = tx.type === 'transfer';
              const Icon = isTransfer ? LuArrowLeftRight : getCategoryIcon(tx.category || tx.purpose);
              const bank = getBankById(tx.bank_id);
              const fromBank = isTransfer ? getBankById(tx.from_account_id || tx.bank_id) : null;
              const toBank = isTransfer ? getBankById(tx.to_account_id) : null;
              return (
                <div
                  key={tx.id}
                  className="py-3.5 flex items-center justify-between gap-4 hover:bg-slate-50 dark:hover:bg-white/[0.03] -mx-3 px-3 rounded-xl transition-colors"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div
                      className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border ${
                        isCredit
                          ? 'bg-emerald-50 dark:bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-200/70 dark:border-emerald-500/20'
                          : isTransfer
                          ? 'bg-sky-50 dark:bg-sky-500/10 text-sky-600 dark:text-sky-400 border-sky-200/70 dark:border-sky-500/20'
                          : 'bg-slate-100 dark:bg-white/[0.04] text-slate-600 dark:text-slate-300 border-slate-200/70 dark:border-white/[0.08]'
                      }`}
                    >
                      <Icon className="w-[17px] h-[17px]" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-[14px] font-semibold text-slate-900 dark:text-white truncate">
                        {tx.purpose || 'Transaction'}
                      </div>
                      <div className="flex items-center gap-2 text-[12px] text-slate-400 dark:text-slate-500 mt-0.5">
                        <span>{tx.date}{tx.time ? ` • ${tx.time}` : ''}</span>
                        {tx.description && <span className="truncate max-w-[220px]">• {tx.description}</span>}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-4 shrink-0">
                    <span className={`hidden sm:inline-flex px-2.5 py-1 rounded-lg text-[11px] font-medium ${isTransfer ? 'bg-sky-500/10 text-sky-600 dark:text-sky-400' : 'bg-slate-100 dark:bg-white/[0.05] text-slate-600 dark:text-slate-300'}`}>
                      {isTransfer ? 'Transfer' : (tx.category || 'General')}
                    </span>
                    <span className="hidden md:inline-flex items-center gap-2 text-[12px] text-slate-500 dark:text-slate-400 min-w-[140px] justify-end">
                      {isTransfer ? (
                        <span className="inline-flex items-center gap-1.5">
                          {fromBank && (
                            <span className="w-5 h-5 rounded-full bg-white border border-slate-200/80 overflow-hidden shrink-0">
                              <img src={fromBank.icon} alt={fromBank.shortName} className="w-full h-full object-cover" />
                            </span>
                          )}
                          <span className="truncate">{fromBank?.shortName || 'From'} → {toBank?.shortName || 'To'}</span>
                        </span>
                      ) : (
                        <>
                          {bank && (
                            <span className="w-6 h-6 rounded-full bg-white border border-slate-200/80 dark:border-white/10 flex items-center justify-center shrink-0 overflow-hidden shadow-sm">
                              <img src={bank.icon} alt={bank.shortName} className="w-full h-full object-cover" />
                            </span>
                          )}
                          <span className="truncate">
                            {bank ? `${bank.shortName} • ${tx.payment_method || 'Transfer'}` : (tx.payment_method || 'Bank')}
                          </span>
                        </>
                      )}
                    </span>
                    <div className={`text-[14px] font-bold font-tabular text-right min-w-[92px] ${isCredit ? 'text-emerald-600 dark:text-emerald-400' : isTransfer ? 'text-sky-600 dark:text-sky-400' : 'text-rose-600 dark:text-rose-400'}`}>
                      {isCredit ? '+' : isTransfer ? '' : '-'}₹{Number(tx.amount || 0).toLocaleString('en-IN')}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="py-12 flex flex-col items-center justify-center text-center">
            <div className="w-12 h-12 rounded-2xl bg-slate-100 dark:bg-white/[0.04] border border-slate-200/70 dark:border-white/[0.07] text-slate-400 dark:text-slate-500 flex items-center justify-center mb-3">
              <LuReceipt className="w-5 h-5" />
            </div>
            <p className="text-[14px] font-semibold text-slate-800 dark:text-slate-200">No transactions yet</p>
            <p className="text-[12px] text-slate-500 mt-1">Click "Add Expense" in the top bar to record your first entry.</p>
          </div>
        )}
      </div>

      {/* EDIT TOTAL BALANCE MODAL */}
      {isBalanceModalOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 dark:bg-black/75 backdrop-blur-sm p-4">
          <div className="bg-white dark:bg-[#11151E] w-full max-w-md rounded-3xl shadow-2xl overflow-hidden border border-slate-200 dark:border-white/[0.1]">
            <div className="px-6 py-5 border-b border-slate-100 dark:border-white/[0.07] flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-amber-500/10 dark:bg-amber-400/15 border border-amber-500/25 dark:border-amber-400/30 text-amber-600 dark:text-amber-400 flex items-center justify-center">
                  <LuWallet className="w-[18px] h-[18px]" />
                </div>
                <div>
                  <h3 className="text-[16px] font-bold text-slate-900 dark:text-white">Edit Total Balance</h3>
                  <p className="text-[12px] text-slate-500 dark:text-slate-400">Synced with Firebase Realtime DB</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsBalanceModalOpen(false)}
                className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 dark:bg-white/[0.06] dark:hover:bg-white/[0.12] text-slate-500 dark:text-slate-400 flex items-center justify-center transition-colors cursor-pointer"
              >
                <LuX className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleBalanceSubmit} className="p-6 space-y-5">
              <div>
                <label className="text-[11px] uppercase tracking-wider font-bold text-slate-500 dark:text-slate-400 block mb-2">
                  Balance Amount (₹)
                </label>
                <input
                  type="number"
                  step="any"
                  required
                  autoFocus
                  value={balanceInput}
                  onChange={(e) => setBalanceInput(e.target.value)}
                  className="w-full h-12 px-4 bg-slate-50 dark:bg-[#090B10] rounded-2xl border border-slate-200 dark:border-white/[0.1] text-slate-900 dark:text-white text-xl font-bold font-tabular focus:outline-none focus:border-amber-500 dark:focus:border-amber-400/60"
                  placeholder="0"
                />
                <p className="text-[12px] text-slate-400 dark:text-slate-500 mt-2">
                  Calculated from transactions: ₹{Number(rawBalance.toFixed(2)).toLocaleString('en-IN')}
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                <div className="flex items-center gap-2">
                  {balanceOffset !== 0 && (
                    <button
                      type="button"
                      onClick={async () => {
                        if (onSyncBalance) await onSyncBalance();
                        setIsBalanceModalOpen(false);
                      }}
                      className="h-10 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-white/[0.06] dark:hover:bg-white/[0.12] text-slate-700 dark:text-slate-300 text-[12.5px] font-semibold transition-colors cursor-pointer"
                    >
                      Sync Auto
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setIsBalanceModalOpen(false)}
                    className="h-10 px-4 rounded-xl text-[13px] font-semibold text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-white/[0.06] transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="h-10 px-5 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-100 text-white dark:text-slate-950 text-[13px] font-bold transition-colors cursor-pointer"
                  >
                    Save
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* EDIT MONTHLY BUDGET CAP MODAL */}
      {isBudgetModalOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 dark:bg-black/75 backdrop-blur-sm p-4">
          <div className="bg-white dark:bg-[#11151E] w-full max-w-md rounded-3xl shadow-2xl overflow-hidden border border-slate-200 dark:border-white/[0.1]">
            <div className="px-6 py-5 border-b border-slate-100 dark:border-white/[0.07] flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-amber-500/10 dark:bg-amber-400/15 border border-amber-500/25 dark:border-amber-400/30 text-amber-600 dark:text-amber-400 flex items-center justify-center">
                  <LuTarget className="w-[18px] h-[18px]" />
                </div>
                <div>
                  <h3 className="text-[16px] font-bold text-slate-900 dark:text-white">Edit Monthly Budget</h3>
                  <p className="text-[12px] text-slate-500 dark:text-slate-400">Updates remaining budget &amp; daily safe spend</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsBudgetModalOpen(false)}
                className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 dark:bg-white/[0.06] dark:hover:bg-white/[0.12] text-slate-500 dark:text-slate-400 flex items-center justify-center transition-colors cursor-pointer"
              >
                <LuX className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleBudgetSubmit} className="p-6 space-y-5">
              <div>
                <label className="text-[11px] uppercase tracking-wider font-bold text-slate-500 dark:text-slate-400 block mb-2">
                  Monthly Cap (₹)
                </label>
                <input
                  type="number"
                  min="0"
                  step="any"
                  required
                  autoFocus
                  value={budgetInput}
                  onChange={(e) => setBudgetInput(e.target.value)}
                  className="w-full h-12 px-4 bg-slate-50 dark:bg-[#090B10] rounded-2xl border border-slate-200 dark:border-white/[0.1] text-slate-900 dark:text-white text-xl font-bold font-tabular focus:outline-none focus:border-amber-500 dark:focus:border-amber-400/60"
                  placeholder="3000"
                />
                <p className="text-[12px] text-slate-400 dark:text-slate-500 mt-2">
                  Spent this month: ₹{outflowNum.toLocaleString('en-IN')} • New remaining: ₹{(Number(budgetInput || 0) - outflowNum).toLocaleString('en-IN')}
                </p>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsBudgetModalOpen(false)}
                  className="h-10 px-4 rounded-xl text-[13px] font-semibold text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-white/[0.06] transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="h-10 px-5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-[13px] font-bold transition-colors cursor-pointer"
                >
                  Save Budget
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default DesktopView;
