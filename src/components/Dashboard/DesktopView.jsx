import React, { useState, useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  LuPencil,
  LuArrowRight,
  LuDownload,
  LuCalendar,
  LuTarget,
  LuWallet,
  LuX,
  LuReceipt,
  LuChevronDown,
  LuChevronLeft,
  LuChevronRight,
  LuTag,
  LuCheck,
  LuArrowLeftRight,
  LuExternalLink,
  LuLandmark
} from 'react-icons/lu';
import {
  calculateAnalytics,
  calculateAccountBalances,
  matchesBankAccount,
  parseTxDate,
  groupTransactionsByDate,
  formatTime12Hour
} from '../../utils/analytics';
import { BANKS, getBankById } from '../../utils/banks';
import { useTheme } from '../../contexts/ThemeContext';
import ComboboxField from '../ui/ComboboxField';
import AccountBalancesModal from './AccountBalancesModal';

const QUICK_CATEGORIES = [
  'General', 'Food & Dining', 'Groceries', 'Transport', 'Fuel / Petrol',
  'Housing / Rent', 'Utilities & Bills', 'Internet / WiFi', 'Mobile Recharge',
  'Shopping', 'Entertainment', 'Health & Medical', 'Education', 'Travel',
  'Subscriptions', 'Personal Care', 'Gifts & Donations', 'EMI / Loan',
  'Insurance', 'Investments', 'Family / Home', 'Salary', 'Freelance / Business',
  'Refund / Cashback', 'Other'
];

const SURFACE = 'glass-card rounded-3xl';

const FOCUS_RING =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 focus-visible:ring-offset-2 focus-visible:ring-offset-white dark:focus-visible:ring-offset-[#11151E]';

const DesktopView = ({
  allTransactions,
  transactions,
  timeFilter,
  setTimeFilter,
  selectedDate,
  setSelectedDate,
  selectedBank = 'ALL',
  setSelectedBank,
  balanceOffset = 0,
  accountOffsets = {},
  budgetCap = 3000,
  onUpdateAccountBalances,
  onSyncBalance,
  onUpdateBudgetCap,
  onRecategorize,
  onOpenTransfer
}) => {
  const { theme } = useTheme();
  const [isBalanceModalOpen, setIsBalanceModalOpen] = useState(false);
  const [isBudgetModalOpen, setIsBudgetModalOpen] = useState(false);
  const [budgetInput, setBudgetInput] = useState('');

  // Signature payment-row expansion + inline category edit
  const [expandedTxId, setExpandedTxId] = useState(null);
  const [editingCatTxId, setEditingCatTxId] = useState(null);
  const [pendingCategory, setPendingCategory] = useState('');

  const today = new Date();
  const activeDate = selectedDate || today;

  const allTimeAnalytics = useMemo(() => calculateAnalytics(allTransactions || []), [allTransactions]);
  const rawAccountBalances = useMemo(() => calculateAccountBalances(allTransactions || []), [allTransactions]);
  const accountBalances = useMemo(
    () => calculateAccountBalances(allTransactions || [], accountOffsets),
    [allTransactions, accountOffsets]
  );

  const switcherBanks = useMemo(
    () =>
      BANKS.filter(
        (b) =>
          b.kind === 'bank' ||
          (typeof accountBalances[b.id] === 'number' && accountBalances[b.id] !== 0) ||
          selectedBank === b.id
      ),
    [accountBalances, selectedBank]
  );

  const accountOffsetsSum = useMemo(
    () => Object.values(accountOffsets || {}).reduce((sum, v) => sum + (Number(v) || 0), 0),
    [accountOffsets]
  );
  const hasCustomOffsets =
    (balanceOffset || 0) !== 0 ||
    Object.values(accountOffsets || {}).some((v) => Number(v) !== 0);

  const rawBalance = allTimeAnalytics?.totalNetWorth || 0;
  const combinedBalance = Number((rawBalance + accountOffsetsSum + (balanceOffset || 0)).toFixed(2));
  const selectedBankObj = selectedBank !== 'ALL' ? getBankById(selectedBank) : null;
  const displayBalance = selectedBankObj
    ? Number((accountBalances[selectedBankObj.id] || 0).toFixed(2))
    : combinedBalance === 0
    ? 0
    : combinedBalance;

  const handleCycleBank = (direction) => {
    if (!setSelectedBank) return;
    const order = ['ALL', ...switcherBanks.map((b) => b.id)];
    const idx = order.indexOf(selectedBank);
    const nextIdx = (idx + direction + order.length) % order.length;
    setSelectedBank(order[nextIdx]);
  };

  const currentMonthTransactions = useMemo(
    () =>
      (allTransactions || []).filter((tx) => {
        if (!tx.date) return false;
        const txDate = parseTxDate(tx.date);
        return txDate.getMonth() === activeDate.getMonth() && txDate.getFullYear() === activeDate.getFullYear();
      }),
    [allTransactions, activeDate]
  );

  const bankScopedMonthTransactions = useMemo(
    () => currentMonthTransactions.filter((tx) => matchesBankAccount(tx, selectedBank)),
    [currentMonthTransactions, selectedBank]
  );

  const allMonthAnalytics = useMemo(
    () => calculateAnalytics(currentMonthTransactions),
    [currentMonthTransactions]
  );
  const scopedMonthAnalytics = useMemo(
    () => calculateAnalytics(bankScopedMonthTransactions),
    [bankScopedMonthTransactions]
  );

  const allMonthOutflow = allMonthAnalytics?.totalOutflow || 0;
  const inflowNum = scopedMonthAnalytics?.totalInflow || 0;
  const outflowNum = scopedMonthAnalytics?.totalOutflow || 0;
  const receiptsCount = bankScopedMonthTransactions.filter((t) => t.type === 'credit').length;
  const expensesCount = bankScopedMonthTransactions.filter((t) => t.type === 'debit').length;

  const activeBudgetCap = Number(budgetCap) || 0;
  const remainingBudget = activeBudgetCap - allMonthOutflow;
  const isOverBudget = activeBudgetCap > 0 && remainingBudget < 0;
  const spentPercentRaw = activeBudgetCap > 0 ? (allMonthOutflow / activeBudgetCap) * 100 : 0;
  const spentPercent = spentPercentRaw.toFixed(1);
  const spentBarWidth = Math.min(Math.max(spentPercentRaw, 0), 100);

  const daysInMonth = new Date(activeDate.getFullYear(), activeDate.getMonth() + 1, 0).getDate();
  const isCurrentMonth =
    today.getMonth() === activeDate.getMonth() && today.getFullYear() === activeDate.getFullYear();
  const daysElapsed = isCurrentMonth ? Math.max(today.getDate(), 1) : daysInMonth;
  const daysLeft = isCurrentMonth ? Math.max(daysInMonth - today.getDate(), 1) : 0;
  const dailyBudgetRemaining =
    activeBudgetCap > 0 && daysLeft > 0 ? Math.max(Math.round(remainingBudget / daysLeft), 0) : 0;
  const dailySpendPace = Math.round(allMonthOutflow / daysElapsed);

  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const fullMonthNames = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
  ];
  const activeMonthLabel = `${fullMonthNames[activeDate.getMonth()]} ${activeDate.getFullYear()}`;
  const activeMonthShort = `${monthNames[activeDate.getMonth()]} ${activeDate.getFullYear()}`;

  // Recent Activity: show latest 7 matching selectedBank (newest first) grouped by readable date
  const recentGroups = useMemo(() => {
    const filtered = (allTransactions || []).filter((tx) => matchesBankAccount(tx, selectedBank));
    return groupTransactionsByDate(filtered.slice(0, 7));
  }, [allTransactions, selectedBank]);

  // Top spending categories in active month (excludes transfers, scoped to selectedBank)
  const sortedCategories = useMemo(() => {
    const map = {};
    bankScopedMonthTransactions.forEach((tx) => {
      if (tx.type === 'debit') {
        const cat = tx.category || 'General';
        map[cat] = (map[cat] || 0) + (parseFloat(tx.amount) || 0);
      }
    });
    return Object.entries(map).sort((a, b) => b[1] - a[1]);
  }, [bankScopedMonthTransactions]);

  // Compact Cash Flow Trend Buckets
  const chartBuckets = useMemo(() => {
    const buckets = [];
    if (timeFilter === '7D') {
      for (let i = 6; i >= 0; i--) {
        const d = new Date(today);
        d.setDate(today.getDate() - i);
        buckets.push({ label: `${d.getDate()} ${monthNames[d.getMonth()]}`, dateKey: d.toDateString(), inflow: 0, outflow: 0 });
      }
    } else if (timeFilter === '30D') {
      for (let i = 5; i >= 0; i--) {
        const dEnd = new Date(today);
        dEnd.setDate(today.getDate() - i * 5);
        dEnd.setHours(23, 59, 59, 999);
        const dStart = new Date(dEnd);
        dStart.setDate(dEnd.getDate() - 4);
        dStart.setHours(0, 0, 0, 0);
        buckets.push({
          label: `${dStart.getDate()}–${dEnd.getDate()} ${monthNames[dEnd.getMonth()]}`,
          startDate: dStart,
          endDate: dEnd,
          inflow: 0,
          outflow: 0
        });
      }
    } else if (timeFilter === '3M') {
      for (let i = 5; i >= 0; i--) {
        const dEnd = new Date(today);
        dEnd.setDate(today.getDate() - i * 15);
        dEnd.setHours(23, 59, 59, 999);
        const dStart = new Date(dEnd);
        dStart.setDate(dEnd.getDate() - 14);
        dStart.setHours(0, 0, 0, 0);
        buckets.push({ label: `${dStart.getDate()} ${monthNames[dStart.getMonth()]}`, startDate: dStart, endDate: dEnd, inflow: 0, outflow: 0 });
      }
    } else if (timeFilter === '1Y') {
      for (let i = 11; i >= 0; i--) {
        const d = new Date(today.getFullYear(), today.getMonth() - i, 1);
        buckets.push({ label: monthNames[d.getMonth()], year: d.getFullYear(), month: d.getMonth(), inflow: 0, outflow: 0 });
      }
    } else if (timeFilter === 'YTD') {
      const mCount = today.getMonth() + 1;
      for (let i = mCount - 1; i >= 0; i--) {
        const d = new Date(today.getFullYear(), today.getMonth() - i, 1);
        buckets.push({ label: monthNames[d.getMonth()], year: d.getFullYear(), month: d.getMonth(), inflow: 0, outflow: 0 });
      }
    } else {
      for (let i = 5; i >= 0; i--) {
        const d = new Date(today.getFullYear(), today.getMonth() - i, 1);
        buckets.push({ label: monthNames[d.getMonth()], year: d.getFullYear(), month: d.getMonth(), inflow: 0, outflow: 0 });
      }
    }

    (transactions || []).forEach((tx) => {
      if (!tx.date || tx.type === 'transfer') return;
      if (!matchesBankAccount(tx, selectedBank)) return;
      const txDate = parseTxDate(tx.date);
      let bucket = null;
      if (['1Y', '6M', 'YTD'].includes(timeFilter)) {
        bucket = buckets.find((b) => b.year === txDate.getFullYear() && b.month === txDate.getMonth());
      } else if (timeFilter === '7D') {
        bucket = buckets.find((b) => b.dateKey === txDate.toDateString());
      } else {
        bucket = buckets.find((b) => txDate >= b.startDate && txDate <= b.endDate);
      }
      if (bucket) {
        if (tx.type === 'credit') bucket.inflow += Number(tx.amount || 0);
        if (tx.type === 'debit') bucket.outflow += Number(tx.amount || 0);
      }
    });

    return buckets;
  }, [transactions, timeFilter, selectedBank]);

  const maxChartVal = Math.max(...chartBuckets.flatMap((b) => [b.inflow, b.outflow]), 1000);
  const gridMax = Math.ceil(maxChartVal / 1000) * 1000;
  const formatScale = (val) => (val >= 1000 ? `₹${(val / 1000).toFixed(val % 1000 === 0 ? 0 : 1)}k` : `₹${val}`);

  const openBalanceModal = () => {
    setIsBalanceModalOpen(true);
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

  const handleToggleRow = (txId) => {
    setExpandedTxId((prev) => (prev === txId ? null : txId));
    setEditingCatTxId(null);
  };

  return (
    <div className="w-full max-w-[1360px] mx-auto px-7 py-5 space-y-5">
      {/* 1. COMPACT PAGE HEADER: Overview + selected month together, compact controls */}
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-baseline gap-3">
          <h1 className="text-[22px] font-bold text-slate-900 dark:text-white tracking-tight">
            Overview
          </h1>
          <span className="text-[14px] font-medium text-slate-500 dark:text-slate-300">
            {activeMonthLabel}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <label className={`flex items-center glass-subtle hover:border-amber-400/40 rounded-full px-3.5 h-9 transition-colors cursor-pointer ${FOCUS_RING}`}>
            <LuCalendar className="w-3.5 h-3.5 text-amber-500 dark:text-amber-400 mr-2 shrink-0" />
            <input
              type="month"
              aria-label="Select month"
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
          </label>

          <Link
            to="/expense/download"
            className={`h-9 px-4 glass-subtle hover:border-amber-400/40 text-slate-700 dark:text-slate-200 rounded-full text-[13px] font-semibold flex items-center gap-1.5 transition-colors ${FOCUS_RING}`}
          >
            <LuDownload className="w-3.5 h-3.5 text-slate-500 dark:text-slate-300" />
            <span>Export</span>
          </Link>
        </div>
      </div>

      {/* 2. ONE COMPACT FINANCIAL SUMMARY AREA */}
      <section aria-label="Monthly financial summary" className={`${SURFACE} p-5`}>
        {/* Primary Row: Spent this month + Budget remaining */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pb-4 border-b border-slate-100 dark:border-white/[0.07]">
          {/* Primary 1: Spent this month */}
          <div className="flex flex-col justify-between">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-[13px] font-semibold text-slate-600 dark:text-slate-300">
                  {selectedBankObj ? `Spent from ${selectedBankObj.shortName}` : 'Spent this month'}
                </span>
                {selectedBankObj && (
                  <button
                    type="button"
                    onClick={() => setSelectedBank && setSelectedBank('ALL')}
                    className="text-[11.5px] font-semibold text-amber-600 dark:text-amber-400 hover:underline cursor-pointer"
                  >
                    Show all
                  </button>
                )}
              </div>
              <div className="mt-1 flex items-baseline gap-2.5">
                <span className="text-[34px] font-bold text-slate-900 dark:text-white tracking-tight font-tabular leading-none">
                  ₹{outflowNum.toLocaleString('en-IN')}
                </span>
                <span className="text-[13px] font-medium text-slate-500 dark:text-slate-300">
                  {expensesCount} {expensesCount === 1 ? 'expense' : 'expenses'} in {activeMonthShort}
                </span>
              </div>
            </div>
            <p className="mt-2.5 text-[12.5px] text-slate-500 dark:text-slate-400">
              {selectedBankObj
                ? `All banks total in ${activeMonthShort}: ₹${allMonthOutflow.toLocaleString('en-IN')} · Excludes transfers.`
                : 'Excludes internal transfers between your own accounts.'}
            </p>
          </div>

          {/* Primary 2: Budget remaining + Monthly budget progress bar */}
          <div className="flex flex-col justify-between md:border-l md:border-slate-100 md:dark:border-white/[0.07] md:pl-6">
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[13px] font-semibold text-slate-600 dark:text-slate-300">
                  Budget remaining
                </span>
                <button
                  type="button"
                  onClick={openBudgetModal}
                  className={`inline-flex items-center gap-1 text-[12px] font-semibold text-amber-600 dark:text-amber-400 hover:text-amber-500 dark:hover:text-amber-300 rounded-md px-1.5 py-0.5 cursor-pointer transition-colors ${FOCUS_RING}`}
                >
                  <LuPencil className="w-3 h-3" />
                  <span>Edit cap</span>
                </button>
              </div>
              <div className="mt-1 flex items-baseline gap-2.5 flex-wrap">
                <span
                  className={`text-[34px] font-bold tracking-tight font-tabular leading-none ${
                    isOverBudget ? 'text-rose-600 dark:text-rose-400' : 'text-slate-900 dark:text-white'
                  }`}
                >
                  {isOverBudget
                    ? `-₹${Math.abs(remainingBudget).toLocaleString('en-IN')}`
                    : `₹${remainingBudget.toLocaleString('en-IN')}`}
                </span>
                <span className={`text-[13px] font-medium ${isOverBudget ? 'text-rose-600 dark:text-rose-400' : 'text-slate-500 dark:text-slate-300'}`}>
                  {isOverBudget
                    ? `Over ₹${activeBudgetCap.toLocaleString('en-IN')} cap`
                    : `Left of ₹${activeBudgetCap.toLocaleString('en-IN')} cap · ${spentPercent}% used`}
                </span>
              </div>
            </div>

            {/* Monthly Budget Progress Bar (Gold reserved for budget progress) */}
            <div className="mt-3">
              <div
                className="w-full h-2 bg-slate-100 dark:bg-white/[0.08] rounded-full overflow-hidden"
                role="progressbar"
                aria-valuenow={Math.round(spentBarWidth)}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label="Monthly budget used"
              >
                <div
                  className={`h-full rounded-full transition-all duration-500 ${
                    isOverBudget ? 'bg-rose-500' : 'bg-amber-500 dark:bg-amber-400'
                  }`}
                  style={{ width: `${spentBarWidth}%` }}
                />
              </div>
            </div>
          </div>
        </div>

        {/* Supporting Row: Income this month + Account balance (with Swap & Edit) */}
        <div className="pt-4 grid grid-cols-1 md:grid-cols-2 gap-4 items-center">
          <div className="flex items-baseline justify-between md:justify-start md:gap-4">
            <div>
              <span className="text-[12.5px] font-medium text-slate-500 dark:text-slate-300 block">
                {selectedBankObj ? `Income to ${selectedBankObj.shortName}` : 'Income this month'}
              </span>
              <span className="text-[12px] text-slate-500 dark:text-slate-400">
                {receiptsCount} {receiptsCount === 1 ? 'credit' : 'credits'} in {activeMonthShort}
              </span>
            </div>
            <span className="text-[19px] font-bold text-emerald-600 dark:text-emerald-400 font-tabular">
              +₹{inflowNum.toLocaleString('en-IN')}
            </span>
          </div>

          <div className="flex items-center justify-between md:border-l md:border-slate-100 md:dark:border-white/[0.07] md:pl-6 gap-3">
            <div className="flex items-baseline gap-3.5 min-w-0">
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-[12.5px] font-medium text-slate-500 dark:text-slate-300">
                    {selectedBankObj ? `${selectedBankObj.shortName} balance` : 'Account balance'}
                  </span>
                  <button
                    type="button"
                    onClick={openBalanceModal}
                    className={`inline-flex items-center gap-1 text-[12px] font-semibold text-amber-600 dark:text-amber-400 hover:text-amber-500 dark:hover:text-amber-300 rounded px-1 cursor-pointer ${FOCUS_RING}`}
                    title="Edit individual bank balances"
                  >
                    <LuPencil className="w-3 h-3" />
                    <span>Edit</span>
                  </button>
                </div>
                <span className="text-[12px] text-slate-500 dark:text-slate-400">
                  {selectedBankObj
                    ? `All accounts total: ₹${combinedBalance.toLocaleString('en-IN')}`
                    : hasCustomOffsets
                    ? 'Adjusted net across accounts'
                    : 'All-time net across accounts'}
                </span>
              </div>
              <span className="text-[19px] font-bold text-slate-900 dark:text-white font-tabular shrink-0">
                ₹{displayBalance.toLocaleString('en-IN')}
              </span>
            </div>

            {/* Quick Swap Account Arrows + Transfer Shortcut */}
            <div className="flex items-center gap-1.5 shrink-0">
              <div className="inline-flex items-center bg-slate-100 dark:bg-[#0B0E15] rounded-lg border border-slate-200/80 dark:border-white/[0.08] p-0.5">
                <button
                  type="button"
                  onClick={() => handleCycleBank(-1)}
                  className="w-7 h-7 rounded-md flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-white/[0.08] cursor-pointer transition-colors"
                  title="Previous account"
                  aria-label="Previous bank account"
                >
                  <LuChevronLeft className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => handleCycleBank(1)}
                  className="w-7 h-7 rounded-md flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-white/[0.08] cursor-pointer transition-colors"
                  title="Swap to next account"
                  aria-label="Next bank account"
                >
                  <LuChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
              {onOpenTransfer && (
                <button
                  type="button"
                  onClick={onOpenTransfer}
                  className={`h-8 px-2.5 rounded-lg bg-sky-500/10 hover:bg-sky-500/15 border border-sky-500/25 text-sky-600 dark:text-sky-400 text-[12px] font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${FOCUS_RING}`}
                  title="Transfer money between your accounts"
                >
                  <LuArrowLeftRight className="w-3.5 h-3.5" />
                  <span>Transfer</span>
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Multi-Bank Switcher Strip */}
        <div className="mt-4 pt-3.5 border-t border-slate-100 dark:border-white/[0.07] flex items-center gap-2 overflow-x-auto pb-0.5">
          <button
            type="button"
            onClick={() => setSelectedBank && setSelectedBank('ALL')}
            className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl text-[12.5px] border transition-all cursor-pointer shrink-0 ${
              selectedBank === 'ALL'
                ? 'bg-amber-500/15 border-amber-500/50 dark:border-amber-400/50 text-slate-900 dark:text-white font-semibold shadow-sm dark:shadow-none'
                : 'bg-slate-50 dark:bg-[#0B0E15] border-slate-200/80 dark:border-white/[0.07] text-slate-600 dark:text-slate-300 hover:border-slate-300 dark:hover:border-white/[0.15]'
            }`}
          >
            <LuLandmark className={`w-3.5 h-3.5 ${selectedBank === 'ALL' ? 'text-amber-600 dark:text-amber-400' : 'text-slate-400'}`} />
            <span>All Banks</span>
            <span className="font-bold font-tabular text-slate-900 dark:text-white">
              ₹{combinedBalance.toLocaleString('en-IN')}
            </span>
          </button>

          {switcherBanks.map((acc) => {
            const isSelected = selectedBank === acc.id;
            const bal = Number((accountBalances[acc.id] || 0).toFixed(2));
            return (
              <button
                key={acc.id}
                type="button"
                onClick={() => setSelectedBank && setSelectedBank(isSelected ? 'ALL' : acc.id)}
                className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl text-[12.5px] border transition-all cursor-pointer shrink-0 ${
                  isSelected
                    ? 'bg-amber-500/15 border-amber-500/50 dark:border-amber-400/50 text-slate-900 dark:text-white font-semibold shadow-sm dark:shadow-none'
                    : 'bg-slate-50 dark:bg-[#0B0E15] border-slate-200/80 dark:border-white/[0.07] text-slate-600 dark:text-slate-300 hover:border-slate-300 dark:hover:border-white/[0.15]'
                }`}
              >
                <span className="w-4 h-4 rounded-full bg-white overflow-hidden border border-slate-200 dark:border-white/10 shrink-0">
                  <img src={acc.icon} alt={acc.shortName} className="w-full h-full object-cover" />
                </span>
                <span>{acc.shortName}</span>
                <span
                  className={`font-bold font-tabular ${
                    bal < 0 ? 'text-rose-600 dark:text-rose-400' : 'text-slate-900 dark:text-white'
                  }`}
                >
                  ₹{bal.toLocaleString('en-IN')}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* 3. TWO-COLUMN MAIN WORKSPACE: 2/3 Recent Activity | 1/3 Budget Pace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* LEFT (~2/3): RECENT ACTIVITY */}
        <section aria-label="Recent activity" className={`lg:col-span-8 ${SURFACE} p-5`}>
          <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
            <div className="flex items-center gap-3 flex-wrap">
              <h2 className="text-[16px] font-bold text-slate-900 dark:text-white">
                Recent activity
              </h2>
              <div className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-xl bg-slate-50 dark:bg-[#0B0E15] border border-slate-200/90 dark:border-white/[0.1]">
                {selectedBankObj ? (
                  <span className="w-4 h-4 rounded-full bg-white overflow-hidden shrink-0 border border-slate-200 dark:border-white/10">
                    <img src={selectedBankObj.icon} alt={selectedBankObj.shortName} className="w-full h-full object-cover" />
                  </span>
                ) : (
                  <LuLandmark className="w-3.5 h-3.5 text-amber-500 dark:text-amber-400 shrink-0" />
                )}
                <select
                  aria-label="Filter recent transactions by bank"
                  value={selectedBank}
                  onChange={(e) => setSelectedBank && setSelectedBank(e.target.value)}
                  className="bg-transparent text-[12.5px] font-semibold text-slate-700 dark:text-slate-200 outline-none cursor-pointer pr-1"
                >
                  <option value="ALL" className="bg-white dark:bg-[#11151E]">
                    All Banks (₹{combinedBalance.toLocaleString('en-IN')})
                  </option>
                  {BANKS.map((b) => (
                    <option key={b.id} value={b.id} className="bg-white dark:bg-[#11151E]">
                      {b.shortName} (₹{Number((accountBalances[b.id] || 0).toFixed(2)).toLocaleString('en-IN')})
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <Link
              to="/expense/transactions"
              className={`text-[13px] font-semibold text-amber-600 dark:text-amber-400 hover:text-amber-500 dark:hover:text-amber-300 inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 transition-colors ${FOCUS_RING}`}
            >
              <span>View all</span>
              <LuArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          {recentGroups.length > 0 ? (
            <div className="space-y-4">
              {recentGroups.map((group) => (
                <div key={group.label}>
                  <div className="text-[12px] font-semibold text-slate-500 dark:text-slate-400 pb-1.5 border-b border-slate-100 dark:border-white/[0.06]">
                    {group.label}
                  </div>

                  <div className="divide-y divide-slate-100 dark:divide-white/[0.05]">
                    {group.items.map((tx) => {
                      const isCredit = tx.type === 'credit';
                      const isTransfer = tx.type === 'transfer';
                      const bank = getBankById(tx.bank_id);
                      const fromBank = isTransfer ? getBankById(tx.from_account_id || tx.bank_id) : null;
                      const toBank = isTransfer ? getBankById(tx.to_account_id) : null;
                      const isExpanded = expandedTxId === tx.id;
                      const isEditingCat = editingCatTxId === tx.id;

                      const formattedTime = formatTime12Hour(tx.time);
                      const secondLineParts = isTransfer
                        ? [
                            'Transfer',
                            `${fromBank?.shortName || 'Account'} → ${toBank?.shortName || 'Account'}`,
                            formattedTime || null
                          ].filter(Boolean)
                        : [
                            tx.category || 'General',
                            tx.payment_method || 'Bank',
                            bank?.shortName || null,
                            formattedTime || null
                          ].filter(Boolean);

                      return (
                        <div key={tx.id} className="py-1">
                          <button
                            type="button"
                            onClick={() => handleToggleRow(tx.id)}
                            aria-expanded={isExpanded}
                            className={`w-full py-2.5 px-2.5 -mx-2.5 rounded-xl flex items-center justify-between gap-4 text-left hover:bg-slate-50 dark:hover:bg-white/[0.03] transition-colors cursor-pointer ${FOCUS_RING}`}
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              {isTransfer ? (
                                <span className="w-8 h-8 rounded-full bg-sky-500/10 border border-sky-500/20 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
                                  <LuArrowLeftRight className="w-4 h-4" />
                                </span>
                              ) : bank ? (
                                <span className="w-8 h-8 rounded-full bg-white border border-slate-200/80 dark:border-white/10 overflow-hidden shrink-0">
                                  <img src={bank.icon} alt={bank.shortName} className="w-full h-full object-cover" />
                                </span>
                              ) : (
                                <span className="w-8 h-8 rounded-full bg-slate-100 dark:bg-white/[0.06] text-slate-600 dark:text-slate-300 text-[11px] font-bold flex items-center justify-center shrink-0">
                                  {(tx.purpose || 'TX').slice(0, 2).toUpperCase()}
                                </span>
                              )}

                              <div className="min-w-0">
                                <div className="text-[14.5px] font-semibold text-slate-900 dark:text-white leading-snug break-words">
                                  {tx.purpose || 'Transaction'}
                                </div>
                                <div className="text-[12.5px] text-slate-500 dark:text-slate-300/80 mt-0.5 truncate">
                                  {secondLineParts.join(' · ')}
                                </div>
                              </div>
                            </div>

                            <div className="flex items-center gap-2.5 shrink-0">
                              <div className="text-right">
                                <div
                                  className={`text-[15px] font-bold font-tabular whitespace-nowrap ${
                                    isCredit
                                      ? 'text-emerald-600 dark:text-emerald-400'
                                      : isTransfer
                                      ? 'text-sky-600 dark:text-sky-400'
                                      : 'text-rose-600 dark:text-rose-400'
                                  }`}
                                >
                                  {isCredit ? '+' : isTransfer ? '' : '-'}₹{Number(tx.amount || 0).toLocaleString('en-IN')}
                                </div>
                                <div className="text-[11.5px] text-slate-500 dark:text-slate-400">
                                  {isCredit ? 'Income' : isTransfer ? 'Transfer' : 'Expense'}
                                </div>
                              </div>
                              <LuChevronDown
                                className={`w-4 h-4 text-slate-400 transition-transform duration-150 ${
                                  isExpanded ? 'rotate-180 text-amber-500 dark:text-amber-400' : ''
                                }`}
                              />
                            </div>
                          </button>

                          {/* Signature Expandable Payment Row Details */}
                          {isExpanded && (
                            <div className="mt-1 mb-2 p-3.5 rounded-xl bg-slate-50 dark:bg-[#0B0E15] border border-slate-200/80 dark:border-white/[0.07] space-y-3">
                              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-[12.5px]">
                                <div>
                                  <span className="text-slate-500 dark:text-slate-400 block text-[11.5px]">
                                    {isTransfer ? 'Accounts' : 'Funding account'}
                                  </span>
                                  <span className="font-semibold text-slate-900 dark:text-white mt-0.5 block">
                                    {isTransfer
                                      ? `${fromBank?.name || 'From'} → ${toBank?.name || 'To'}`
                                      : bank?.name || 'Bank Account'}
                                  </span>
                                </div>
                                <div>
                                  <span className="text-slate-500 dark:text-slate-400 block text-[11.5px]">
                                    Method &amp; date
                                  </span>
                                  <span className="font-semibold text-slate-900 dark:text-white mt-0.5 block">
                                    {tx.payment_method || 'Bank'} · {tx.date}{formattedTime ? `, ${formattedTime}` : ''}
                                  </span>
                                </div>
                                <div>
                                  <span className="text-slate-500 dark:text-slate-400 block text-[11.5px]">
                                    Note
                                  </span>
                                  <span className="font-medium text-slate-700 dark:text-slate-300 mt-0.5 block truncate">
                                    {tx.description || 'No note added'}
                                  </span>
                                </div>
                              </div>

                              {/* Linked Itemized Bill Breakdown (from Bill Calculator) */}
                              {Array.isArray(tx.bill_items) && tx.bill_items.length > 0 && (
                                <div className="p-3 rounded-xl bg-amber-500/[0.06] border border-amber-500/20 space-y-2">
                                  <div className="flex items-center justify-between text-[11.5px] font-bold text-amber-700 dark:text-amber-300">
                                    <span className="inline-flex items-center gap-1.5">
                                      <LuReceipt className="w-3.5 h-3.5" />
                                      <span>
                                        {tx.bill_breakdown_title || 'Itemized Bill'} ({tx.bill_items.length}{' '}
                                        {tx.bill_items.length === 1 ? 'item' : 'items'})
                                      </span>
                                    </span>
                                    <span className="font-tabular">
                                      Total: ₹{Number(tx.bill_total ?? tx.amount ?? 0).toLocaleString('en-IN')}
                                    </span>
                                  </div>
                                  <div className="divide-y divide-amber-500/10 text-[12px]">
                                    {tx.bill_items.map((it, bIdx) => (
                                      <div key={bIdx} className="py-1 flex items-center justify-between gap-2">
                                        <span className="text-slate-800 dark:text-slate-200 truncate">
                                          {it.name}{' '}
                                          <span className="text-slate-500 dark:text-slate-400 font-tabular text-[11px]">
                                            ({it.qty} × ₹{Number(it.price || 0).toLocaleString('en-IN')})
                                          </span>
                                        </span>
                                        <span className="font-bold font-tabular text-slate-900 dark:text-white shrink-0">
                                          ₹{Number(it.subtotal || 0).toLocaleString('en-IN')}
                                        </span>
                                      </div>
                                    ))}
                                  </div>
                                </div>
                              )}

                              {isEditingCat && !isTransfer ? (
                                <div className="flex flex-wrap items-end gap-2 pt-2 border-t border-slate-200/70 dark:border-white/[0.06]">
                                  <div className="flex-1 min-w-[200px]">
                                    <ComboboxField
                                      label="Category"
                                      value={pendingCategory}
                                      onChange={setPendingCategory}
                                      options={QUICK_CATEGORIES}
                                      allowCreate
                                      icon={LuTag}
                                    />
                                  </div>
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      if (onRecategorize) await onRecategorize(tx, pendingCategory);
                                      setEditingCatTxId(null);
                                    }}
                                    className={`h-10 px-3.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-[12.5px] font-bold inline-flex items-center gap-1.5 cursor-pointer ${FOCUS_RING}`}
                                  >
                                    <LuCheck className="w-3.5 h-3.5" />
                                    <span>Save</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setEditingCatTxId(null)}
                                    className={`h-10 px-3 rounded-xl text-[12.5px] font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-white/[0.06] cursor-pointer ${FOCUS_RING}`}
                                  >
                                    Cancel
                                  </button>
                                </div>
                              ) : (
                                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200/70 dark:border-white/[0.06]">
                                  <div className="flex items-center gap-2">
                                    {!isTransfer && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setPendingCategory(tx.category || 'General');
                                          setEditingCatTxId(tx.id);
                                        }}
                                        className={`h-8 px-3 rounded-lg bg-white dark:bg-[#11151E] border border-slate-200 dark:border-white/[0.1] hover:border-amber-400/60 text-slate-800 dark:text-slate-100 text-[12px] font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${FOCUS_RING}`}
                                      >
                                        <LuTag className="w-3.5 h-3.5 text-amber-500 dark:text-amber-400" />
                                        <span>Edit category</span>
                                      </button>
                                    )}
                                    <Link
                                      to="/expense/transactions"
                                      className={`h-8 px-3 rounded-lg bg-white dark:bg-[#11151E] border border-slate-200 dark:border-white/[0.1] hover:border-slate-300 dark:hover:border-white/[0.2] text-slate-700 dark:text-slate-200 text-[12px] font-semibold inline-flex items-center gap-1.5 transition-colors ${FOCUS_RING}`}
                                    >
                                      <LuExternalLink className="w-3.5 h-3.5" />
                                      <span>Correct in Transactions</span>
                                    </Link>
                                  </div>
                                  {Array.isArray(tx.correction_history) && tx.correction_history.length > 0 && (
                                    <span className="text-[12px] text-amber-600 dark:text-amber-400 font-medium">
                                      Edited {tx.correction_history.length}×
                                    </span>
                                  )}
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="py-12 flex flex-col items-center justify-center text-center">
              <div className="w-11 h-11 rounded-2xl bg-slate-100 dark:bg-white/[0.05] text-slate-400 flex items-center justify-center mb-2.5">
                <LuReceipt className="w-5 h-5" />
              </div>
              <p className="text-[14px] font-semibold text-slate-800 dark:text-slate-200">
                {selectedBankObj
                  ? `No transactions for ${selectedBankObj.shortName} yet`
                  : 'No payments recorded yet'}
              </p>
              <p className="text-[13px] text-slate-500 dark:text-slate-400 mt-1">
                {selectedBankObj
                  ? 'Add a transaction for this bank or switch back to all accounts.'
                  : 'Use “Add transaction” in the top bar to record your first entry.'}
              </p>
              {selectedBankObj && (
                <button
                  type="button"
                  onClick={() => setSelectedBank && setSelectedBank('ALL')}
                  className="mt-3 h-8 px-3.5 rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400 text-[12.5px] font-semibold hover:bg-amber-500/20 cursor-pointer transition-colors"
                >
                  Show all banks
                </button>
              )}
            </div>
          )}
        </section>

        {/* RIGHT (~1/3): BUDGET PACE */}
        <aside aria-label="Budget pace" className={`lg:col-span-4 ${SURFACE} p-5 space-y-5`}>
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[16px] font-bold text-slate-900 dark:text-white">Budget pace</h2>
            <span
              className={`text-[12px] font-semibold ${
                isOverBudget
                  ? 'text-rose-600 dark:text-rose-400'
                  : spentPercentRaw > 80
                  ? 'text-amber-600 dark:text-amber-400'
                  : 'text-emerald-600 dark:text-emerald-400'
              }`}
            >
              {isOverBudget ? 'Over budget' : spentPercentRaw > 80 ? 'Near cap' : 'On pace'}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#0B0E15] border border-slate-200/70 dark:border-white/[0.06]">
              <span className="text-[12px] font-medium text-slate-500 dark:text-slate-300 block">
                Daily budget remaining
              </span>
              <div className="text-[19px] font-bold text-slate-900 dark:text-white font-tabular mt-1">
                ₹{dailyBudgetRemaining.toLocaleString('en-IN')}
                <span className="text-[12px] font-medium text-slate-500 dark:text-slate-400">/day</span>
              </div>
              <span className="text-[12px] text-slate-500 dark:text-slate-400 block mt-0.5">
                {isCurrentMonth ? `${daysLeft}d left in ${monthNames[activeDate.getMonth()]}` : 'Past month'}
              </span>
            </div>

            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#0B0E15] border border-slate-200/70 dark:border-white/[0.06]">
              <span className="text-[12px] font-medium text-slate-500 dark:text-slate-300 block">
                Daily spend pace
              </span>
              <div className="text-[19px] font-bold text-slate-900 dark:text-white font-tabular mt-1">
                ₹{dailySpendPace.toLocaleString('en-IN')}
                <span className="text-[12px] font-medium text-slate-500 dark:text-slate-400">/day</span>
              </div>
              <span className="text-[12px] text-slate-500 dark:text-slate-400 block mt-0.5">
                Over {daysElapsed} {daysElapsed === 1 ? 'day' : 'days'}
              </span>
            </div>
          </div>

          {/* Top Categories This Month */}
          <div className="pt-4 border-t border-slate-100 dark:border-white/[0.07] space-y-3">
            <div className="flex items-center justify-between text-[13px]">
              <span className="font-semibold text-slate-700 dark:text-slate-200">
                Top categories ({monthNames[activeDate.getMonth()]})
              </span>
              <span className="text-[12px] text-slate-500 dark:text-slate-400 font-tabular">
                ₹{outflowNum.toLocaleString('en-IN')}
              </span>
            </div>

            {sortedCategories.length > 0 ? (
              <div className="space-y-3">
                {sortedCategories.slice(0, 4).map(([cat, amt]) => {
                  const pct = outflowNum > 0 ? (amt / outflowNum) * 100 : 0;
                  return (
                    <div key={cat} className="space-y-1">
                      <div className="flex items-center justify-between text-[13px]">
                        <span className="font-medium text-slate-700 dark:text-slate-200 truncate">{cat}</span>
                        <span className="font-semibold text-slate-900 dark:text-white font-tabular shrink-0 ml-2">
                          ₹{amt.toLocaleString('en-IN')}{' '}
                          <span className="text-[12px] font-normal text-slate-500 dark:text-slate-400">
                            ({pct.toFixed(0)}%)
                          </span>
                        </span>
                      </div>
                      <div className="w-full h-1.5 bg-slate-100 dark:bg-white/[0.08] rounded-full overflow-hidden">
                        <div
                          className="h-full rounded-full bg-amber-500 dark:bg-amber-400"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="text-[13px] text-slate-500 dark:text-slate-400 py-2">
                No expenses logged in {activeMonthShort}.
              </p>
            )}
          </div>

          <div className="pt-3 border-t border-slate-100 dark:border-white/[0.07]">
            <Link
              to="/expense/budgets"
              className={`text-[13px] font-semibold text-amber-600 dark:text-amber-400 hover:text-amber-500 dark:hover:text-amber-300 inline-flex items-center gap-1 rounded-md px-1 py-0.5 transition-colors ${FOCUS_RING}`}
            >
              <span>Manage budgets</span>
              <LuArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </aside>
      </div>

      {/* 5. COMPACT SPENDING & CASH-FLOW TREND BELOW ACTIVITY AREA */}
      <section aria-label="Spending trend" className={`${SURFACE} p-5`}>
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div className="flex items-baseline gap-3">
            <h2 className="text-[15.5px] font-bold text-slate-900 dark:text-white">
              Cash flow trend
            </h2>
            <Link
              to="/expense/reports"
              className={`text-[12.5px] font-medium text-slate-500 dark:text-slate-300 hover:text-amber-600 dark:hover:text-amber-400 inline-flex items-center gap-1 rounded px-1 ${FOCUS_RING}`}
            >
              <span>Full analytics</span>
              <LuArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="flex items-center gap-4">
            <div className="hidden sm:flex items-center gap-4 text-[12px] font-medium text-slate-600 dark:text-slate-300">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 dark:bg-emerald-400" />
                Income
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-amber-500 dark:bg-amber-400" />
                Expenses
              </span>
            </div>

            <div className="inline-flex items-center bg-slate-100 dark:bg-[#0B0E15] p-1 rounded-xl border border-slate-200/70 dark:border-white/[0.08]">
              {['7D', '30D', '3M', '6M', '1Y', 'YTD'].map((tf) => (
                <button
                  key={tf}
                  type="button"
                  onClick={() => setTimeFilter(tf)}
                  className={`px-2.5 py-1 rounded-lg text-[12px] font-semibold transition-colors cursor-pointer ${FOCUS_RING} ${
                    timeFilter === tf
                      ? 'bg-amber-500 dark:bg-amber-400 text-slate-950 shadow-sm'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {tf}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="flex flex-col justify-between h-44">
          <div className="flex-1 flex items-end justify-between gap-2 sm:gap-4 pt-4 pb-2 border-b border-slate-200/80 dark:border-white/[0.08] relative">
            <div className="absolute inset-x-0 top-3 border-t border-dashed border-slate-200 dark:border-white/[0.08] pointer-events-none flex justify-end">
              <span className="text-[11.5px] font-medium text-slate-500 dark:text-slate-300 font-tabular -mt-2.5 bg-white dark:bg-[#11151E] pl-2">
                {formatScale(gridMax)}
              </span>
            </div>
            <div className="absolute inset-x-0 top-1/2 border-t border-dashed border-slate-200 dark:border-white/[0.08] pointer-events-none flex justify-end">
              <span className="text-[11.5px] font-medium text-slate-500 dark:text-slate-300 font-tabular -mt-2.5 bg-white dark:bg-[#11151E] pl-2">
                {formatScale(Math.round(gridMax / 2))}
              </span>
            </div>

            {chartBuckets.map((b, idx) => {
              const inPct = Math.max((b.inflow / gridMax) * 100, b.inflow > 0 ? 6 : 0);
              const outPct = Math.max((b.outflow / gridMax) * 100, b.outflow > 0 ? 6 : 0);
              return (
                <div key={idx} className="flex-1 flex flex-col items-center h-full justify-end group relative z-10">
                  <div className="w-full flex items-end justify-center gap-1.5 h-full max-w-[42px]">
                    <div
                      title={`${b.label} · Income: ₹${b.inflow.toLocaleString('en-IN')}`}
                      className="flex-1 rounded-t-md bg-emerald-500 dark:bg-emerald-400 transition-all duration-300"
                      style={{ height: `${inPct}%`, minHeight: b.inflow > 0 ? '5px' : '2px', opacity: b.inflow > 0 ? 1 : 0.18 }}
                    />
                    <div
                      title={`${b.label} · Expenses: ₹${b.outflow.toLocaleString('en-IN')}`}
                      className="flex-1 rounded-t-md bg-amber-500 dark:bg-amber-400 transition-all duration-300"
                      style={{ height: `${outPct}%`, minHeight: b.outflow > 0 ? '5px' : '2px', opacity: b.outflow > 0 ? 1 : 0.18 }}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          <div className="flex items-center justify-between pt-2">
            {chartBuckets.map((b, idx) => (
              <span key={idx} className="flex-1 text-center text-[12px] font-medium text-slate-600 dark:text-slate-300 truncate px-1">
                {b.label}
              </span>
            ))}
          </div>
        </div>
      </section>

      {/* MANAGE INDIVIDUAL BANK BALANCES MODAL */}
      <AccountBalancesModal
        isOpen={isBalanceModalOpen}
        onClose={() => setIsBalanceModalOpen(false)}
        accountBalances={accountBalances}
        rawAccountBalances={rawAccountBalances}
        hasCustomOffsets={hasCustomOffsets}
        focusBankId={selectedBank !== 'ALL' ? selectedBank : null}
        onSave={onUpdateAccountBalances}
        onSyncAll={onSyncBalance}
      />

      {/* EDIT MONTHLY BUDGET CAP MODAL */}
      {isBudgetModalOpen && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 dark:bg-black/75 backdrop-blur-sm p-4"
          onClick={() => setIsBudgetModalOpen(false)}
        >
          <div
            className="glass-modal w-full max-w-md rounded-3xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-5 border-b border-slate-100 dark:border-white/[0.07] flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-amber-500/10 dark:bg-amber-400/15 border border-amber-500/25 dark:border-amber-400/30 text-amber-600 dark:text-amber-400 flex items-center justify-center">
                  <LuTarget className="w-[18px] h-[18px]" />
                </div>
                <div>
                  <h3 className="text-[16px] font-bold text-slate-900 dark:text-white">Edit Monthly Budget</h3>
                  <p className="text-[12.5px] text-slate-500 dark:text-slate-400">Updates remaining budget &amp; daily pace</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsBudgetModalOpen(false)}
                className={`w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 dark:bg-white/[0.06] dark:hover:bg-white/[0.12] text-slate-500 dark:text-slate-300 flex items-center justify-center cursor-pointer ${FOCUS_RING}`}
              >
                <LuX className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleBudgetSubmit} className="p-6 space-y-5">
              <div>
                <label className="text-[12px] font-semibold text-slate-600 dark:text-slate-300 block mb-2">
                  Monthly cap (₹)
                </label>
                <input
                  type="number"
                  min="0"
                  step="any"
                  required
                  autoFocus
                  value={budgetInput}
                  onChange={(e) => setBudgetInput(e.target.value)}
                  className="w-full h-12 px-4 bg-slate-50 dark:bg-[#090B10] rounded-2xl border border-slate-200 dark:border-white/[0.1] text-slate-900 dark:text-white text-xl font-bold font-tabular focus:outline-none focus:border-amber-500 dark:focus:border-amber-400"
                  placeholder="3000"
                />
                <p className="text-[12.5px] text-slate-500 dark:text-slate-400 mt-2">
                  Spent in {activeMonthShort}: ₹{outflowNum.toLocaleString('en-IN')} · New remaining: ₹{(Number(budgetInput || 0) - outflowNum).toLocaleString('en-IN')}
                </p>
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setIsBudgetModalOpen(false)}
                  className={`h-10 px-4 rounded-xl text-[13px] font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.06] cursor-pointer ${FOCUS_RING}`}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className={`h-10 px-5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-[13px] font-bold cursor-pointer ${FOCUS_RING}`}
                >
                  Save budget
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
