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
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400';

const MobileView = ({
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
  const activeMonthShort = `${monthNames[activeDate.getMonth()]} ${activeDate.getFullYear()}`;

  const recentGroups = useMemo(() => {
    const filtered = (allTransactions || []).filter((tx) => matchesBankAccount(tx, selectedBank));
    return groupTransactionsByDate(filtered.slice(0, 6));
  }, [allTransactions, selectedBank]);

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

  const chartBuckets = useMemo(() => {
    const buckets = [];
    if (timeFilter === '7D') {
      for (let i = 6; i >= 0; i--) {
        const d = new Date(today);
        d.setDate(today.getDate() - i);
        buckets.push({ label: `${d.getDate()}`, dateKey: d.toDateString(), inflow: 0, outflow: 0 });
      }
    } else if (timeFilter === '30D') {
      for (let i = 5; i >= 0; i--) {
        const dEnd = new Date(today);
        dEnd.setDate(today.getDate() - i * 5);
        dEnd.setHours(23, 59, 59, 999);
        const dStart = new Date(dEnd);
        dStart.setDate(dEnd.getDate() - 4);
        dStart.setHours(0, 0, 0, 0);
        buckets.push({ label: `${dStart.getDate()}-${dEnd.getDate()}`, startDate: dStart, endDate: dEnd, inflow: 0, outflow: 0 });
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
      if (timeFilter === '7D') {
        bucket = buckets.find((b) => b.dateKey === txDate.toDateString());
      } else if (timeFilter === '30D') {
        bucket = buckets.find((b) => txDate >= b.startDate && txDate <= b.endDate);
      } else {
        bucket = buckets.find((b) => b.year === txDate.getFullYear() && b.month === txDate.getMonth());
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

  return (
    <div className="flex flex-col w-full min-h-screen bg-transparent px-4 pt-4 pb-28 space-y-4 md:hidden transition-colors duration-200">
      {/* 1. HEADER & SELECTED MONTH */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-baseline gap-2 min-w-0">
          <h1 className="text-[20px] font-bold text-slate-900 dark:text-white tracking-tight">Overview</h1>
          <span className="text-[13px] font-medium text-slate-500 dark:text-slate-300 truncate">
            {activeMonthShort}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <label className="flex items-center gap-1.5 px-3 h-9 rounded-full glass-subtle">
            <LuCalendar className="w-3.5 h-3.5 text-amber-500 dark:text-amber-400 shrink-0" />
            <input
              type="month"
              aria-label="Select month"
              className="bg-transparent text-slate-700 dark:text-slate-200 text-[12px] font-medium outline-none w-[108px]"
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
            className={`w-9 h-9 rounded-full glass-subtle text-slate-600 dark:text-slate-200 flex items-center justify-center ${FOCUS_RING}`}
            aria-label="Export statement"
          >
            <LuDownload className="w-4 h-4" />
          </Link>
        </div>
      </div>

      {/* 2. COMPACT PRIMARY SUMMARY */}
      <section aria-label="Monthly financial summary" className={`${SURFACE} p-4 space-y-4`}>
        {/* Spent this month + Budget remaining */}
        <div className="space-y-3.5 pb-3.5 border-b border-slate-100 dark:border-white/[0.07]">
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[12.5px] font-semibold text-slate-600 dark:text-slate-300">
                {selectedBankObj ? `Spent from ${selectedBankObj.shortName}` : 'Spent this month'}
              </span>
              {selectedBankObj && (
                <button
                  type="button"
                  onClick={() => setSelectedBank && setSelectedBank('ALL')}
                  className="text-[11.5px] font-semibold text-amber-600 dark:text-amber-400"
                >
                  Show all
                </button>
              )}
            </div>
            <div className="flex items-baseline justify-between gap-2 mt-0.5">
              <span className="text-[28px] font-bold text-slate-900 dark:text-white font-tabular leading-tight">
                ₹{outflowNum.toLocaleString('en-IN')}
              </span>
              <span className="text-[12px] text-slate-500 dark:text-slate-300">
                {expensesCount} {expensesCount === 1 ? 'expense' : 'expenses'}
              </span>
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[12.5px] font-semibold text-slate-600 dark:text-slate-300">
                Budget remaining
              </span>
              <button
                type="button"
                onClick={openBudgetModal}
                className="text-[12px] font-semibold text-amber-600 dark:text-amber-400 inline-flex items-center gap-1"
              >
                <LuPencil className="w-3 h-3" />
                <span>Edit cap</span>
              </button>
            </div>
            <div className="flex items-baseline justify-between gap-2 mt-0.5">
              <span
                className={`text-[28px] font-bold font-tabular leading-tight ${
                  isOverBudget ? 'text-rose-600 dark:text-rose-400' : 'text-slate-900 dark:text-white'
                }`}
              >
                {isOverBudget
                  ? `-₹${Math.abs(remainingBudget).toLocaleString('en-IN')}`
                  : `₹${remainingBudget.toLocaleString('en-IN')}`}
              </span>
              <span className={`text-[12px] font-medium ${isOverBudget ? 'text-rose-600 dark:text-rose-400' : 'text-slate-500 dark:text-slate-300'}`}>
                {isOverBudget ? 'Over budget' : `of ₹${activeBudgetCap.toLocaleString('en-IN')} (${spentPercent}%)`}
              </span>
            </div>
            <div className="w-full h-2 bg-slate-100 dark:bg-white/[0.08] rounded-full overflow-hidden mt-2">
              <div
                className={`h-full rounded-full ${isOverBudget ? 'bg-rose-500' : 'bg-amber-500 dark:bg-amber-400'}`}
                style={{ width: `${spentBarWidth}%` }}
              />
            </div>
          </div>
        </div>

        {/* Supporting Row: Income this month + Account balance */}
        <div className="grid grid-cols-2 gap-3">
          <div>
            <span className="text-[12px] text-slate-500 dark:text-slate-300 block">
              {selectedBankObj ? `Income (${selectedBankObj.shortName})` : 'Income this month'}
            </span>
            <div className="text-[16px] font-bold text-emerald-600 dark:text-emerald-400 font-tabular mt-0.5">
              +₹{inflowNum.toLocaleString('en-IN')}
            </div>
            <span className="text-[11.5px] text-slate-500 dark:text-slate-400">{receiptsCount} credits</span>
          </div>

          <div className="border-l border-slate-100 dark:border-white/[0.07] pl-3">
            <div className="flex items-center justify-between gap-1">
              <span className="text-[12px] text-slate-500 dark:text-slate-300 truncate">
                {selectedBankObj ? `${selectedBankObj.shortName} bal.` : 'Account balance'}
              </span>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => handleCycleBank(1)}
                  className="w-6 h-6 rounded-md bg-slate-100 dark:bg-white/[0.06] text-slate-600 dark:text-slate-300 flex items-center justify-center"
                  aria-label="Swap bank account"
                  title="Swap bank account"
                >
                  <LuChevronRight className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={openBalanceModal}
                  className="w-6 h-6 rounded-md bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center"
                  aria-label="Edit bank balances"
                  title="Edit bank balances"
                >
                  <LuPencil className="w-3 h-3" />
                </button>
              </div>
            </div>
            <div className="text-[16px] font-bold text-slate-900 dark:text-white font-tabular mt-0.5">
              ₹{displayBalance.toLocaleString('en-IN')}
            </div>
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              {selectedBankObj ? `Total: ₹${combinedBalance.toLocaleString('en-IN')}` : 'Net across accounts'}
            </span>
          </div>
        </div>

        {/* Multi-Bank Switcher + Transfer Strip */}
        <div className="space-y-2 pt-2.5 border-t border-slate-100 dark:border-white/[0.06]">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Switch bank account
            </span>
            <div className="flex items-center gap-1.5">
              {onOpenTransfer && (
                <button
                  type="button"
                  onClick={onOpenTransfer}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-sky-500/10 border border-sky-500/20 text-sky-600 dark:text-sky-400 text-[11px] font-semibold"
                >
                  <LuArrowLeftRight className="w-3 h-3" />
                  <span>Transfer</span>
                </button>
              )}
              <button
                type="button"
                onClick={openBalanceModal}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-amber-500/10 border border-amber-500/20 text-amber-600 dark:text-amber-400 text-[11px] font-semibold"
              >
                <LuPencil className="w-3 h-3" />
                <span>Edit all</span>
              </button>
            </div>
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
            <button
              type="button"
              onClick={() => setSelectedBank && setSelectedBank('ALL')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-[11.5px] shrink-0 transition-all ${
                selectedBank === 'ALL'
                  ? 'bg-amber-500/15 border-amber-500/50 text-slate-900 dark:text-white font-semibold'
                  : 'bg-slate-50 dark:bg-[#0B0E15] border-slate-200/70 dark:border-white/[0.06] text-slate-600 dark:text-slate-300'
              }`}
            >
              <LuLandmark className="w-3.5 h-3.5 text-amber-500 shrink-0" />
              <span>All</span>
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
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-[11.5px] shrink-0 transition-all ${
                    isSelected
                      ? 'bg-amber-500/15 border-amber-500/50 text-slate-900 dark:text-white font-semibold'
                      : 'bg-slate-50 dark:bg-[#0B0E15] border-slate-200/70 dark:border-white/[0.06] text-slate-600 dark:text-slate-300'
                  }`}
                >
                  <span className="w-4 h-4 rounded-full bg-white overflow-hidden shrink-0">
                    <img src={acc.icon} alt={acc.shortName} className="w-full h-full object-cover" />
                  </span>
                  <span>{acc.shortName}</span>
                  <span className={`font-bold font-tabular ${bal < 0 ? 'text-rose-500' : 'text-slate-900 dark:text-white'}`}>
                    ₹{bal.toLocaleString('en-IN')}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* 3. RECENT ACTIVITY (Directly after summary on mobile) */}
      <section aria-label="Recent activity" className={`${SURFACE} p-4`}>
        <div className="flex items-center justify-between gap-2 mb-2.5">
          <h2 className="text-[15.5px] font-bold text-slate-900 dark:text-white">Recent activity</h2>
          <Link
            to="/expense/transactions"
            className="text-[12.5px] font-semibold text-amber-600 dark:text-amber-400 inline-flex items-center gap-1"
          >
            <span>View all</span>
            <LuArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        {/* Bank filter dropdown downside */}
        <div className="mb-3 flex items-center gap-2 h-9 px-3 rounded-xl bg-slate-50 dark:bg-[#0B0E15] border border-slate-200/80 dark:border-white/[0.08]">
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
            className="w-full bg-transparent text-[12.5px] font-semibold text-slate-700 dark:text-slate-200 outline-none"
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

        {recentGroups.length > 0 ? (
          <div className="space-y-3.5">
            {recentGroups.map((group) => (
              <div key={group.label}>
                <div className="text-[12px] font-semibold text-slate-500 dark:text-slate-400 pb-1 border-b border-slate-100 dark:border-white/[0.06]">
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
                    const metaLine = isTransfer
                      ? `${fromBank?.shortName || 'From'} → ${toBank?.shortName || 'To'}${formattedTime ? ` · ${formattedTime}` : ''}`
                      : [tx.category || 'General', tx.payment_method || 'Bank', bank?.shortName, formattedTime]
                          .filter(Boolean)
                          .join(' · ');

                    return (
                      <div key={tx.id} className="py-1">
                        <button
                          type="button"
                          onClick={() => {
                            setExpandedTxId((prev) => (prev === tx.id ? null : tx.id));
                            setEditingCatTxId(null);
                          }}
                          aria-expanded={isExpanded}
                          className="w-full py-2.5 flex items-start justify-between gap-3 text-left"
                        >
                          <div className="flex items-start gap-2.5 min-w-0 flex-1">
                            {isTransfer ? (
                              <span className="w-8 h-8 rounded-full bg-sky-500/10 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0 mt-0.5">
                                <LuArrowLeftRight className="w-4 h-4" />
                              </span>
                            ) : bank ? (
                              <span className="w-8 h-8 rounded-full bg-white border border-slate-200/80 dark:border-white/10 overflow-hidden shrink-0 mt-0.5">
                                <img src={bank.icon} alt={bank.shortName} className="w-full h-full object-cover" />
                              </span>
                            ) : null}
                            <div className="min-w-0 flex-1">
                              {/* Long merchant names wrap cleanly while full amount remains visible */}
                              <div className="text-[14px] font-semibold text-slate-900 dark:text-white leading-snug break-words">
                                {tx.purpose || 'Transaction'}
                              </div>
                              <div className="text-[12px] text-slate-500 dark:text-slate-300/80 mt-0.5 break-words">
                                {metaLine}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-start gap-1.5 shrink-0 pl-1">
                            <div className="text-right">
                              <div
                                className={`text-[14.5px] font-bold font-tabular whitespace-nowrap ${
                                  isCredit
                                    ? 'text-emerald-600 dark:text-emerald-400'
                                    : isTransfer
                                    ? 'text-sky-600 dark:text-sky-400'
                                    : 'text-rose-600 dark:text-rose-400'
                                }`}
                              >
                                {isCredit ? '+' : isTransfer ? '' : '-'}₹{Number(tx.amount || 0).toLocaleString('en-IN')}
                              </div>
                              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                                {isCredit ? 'Income' : isTransfer ? 'Transfer' : 'Expense'}
                              </div>
                            </div>
                            <LuChevronDown
                              className={`w-4 h-4 text-slate-400 mt-0.5 transition-transform ${
                                isExpanded ? 'rotate-180 text-amber-500' : ''
                              }`}
                            />
                          </div>
                        </button>

                        {isExpanded && (
                          <div className="mt-1 mb-2 p-3 rounded-xl bg-slate-50 dark:bg-[#0B0E15] border border-slate-200/80 dark:border-white/[0.07] space-y-2.5 text-[12px]">
                            <div className="space-y-1 text-slate-600 dark:text-slate-300">
                              <div>
                                <span className="text-slate-500 dark:text-slate-400">Account: </span>
                                <strong className="text-slate-900 dark:text-white">
                                  {isTransfer ? `${fromBank?.name} → ${toBank?.name}` : bank?.name || 'Bank'}
                                </strong>
                              </div>
                              {tx.description && (
                                <div>
                                  <span className="text-slate-500 dark:text-slate-400">Note: </span>
                                  <span>{tx.description}</span>
                                </div>
                              )}
                            </div>

                            {Array.isArray(tx.bill_items) && tx.bill_items.length > 0 && (
                              <div className="p-2.5 rounded-xl bg-amber-500/[0.07] border border-amber-500/20 space-y-1.5">
                                <div className="flex items-center justify-between text-[11px] font-bold text-amber-700 dark:text-amber-300">
                                  <span>
                                    {tx.bill_breakdown_title || 'Bill Breakdown'} ({tx.bill_items.length})
                                  </span>
                                  <span className="font-tabular">
                                    ₹{Number(tx.bill_total ?? tx.amount ?? 0).toLocaleString('en-IN')}
                                  </span>
                                </div>
                                <div className="space-y-1 text-[11.5px]">
                                  {tx.bill_items.map((it, bIdx) => (
                                    <div key={bIdx} className="flex items-center justify-between gap-2">
                                      <span className="text-slate-700 dark:text-slate-200 truncate">
                                        {it.name} <span className="text-slate-400">({it.qty}×₹{it.price})</span>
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
                              <div className="space-y-2 pt-2 border-t border-slate-200/70 dark:border-white/[0.06]">
                                <ComboboxField
                                  label="Category"
                                  value={pendingCategory}
                                  onChange={setPendingCategory}
                                  options={QUICK_CATEGORIES}
                                  allowCreate
                                  icon={LuTag}
                                />
                                <div className="flex justify-end gap-2">
                                  <button
                                    type="button"
                                    onClick={() => setEditingCatTxId(null)}
                                    className="px-3 h-8 rounded-lg text-slate-500 font-semibold"
                                  >
                                    Cancel
                                  </button>
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      if (onRecategorize) await onRecategorize(tx, pendingCategory);
                                      setEditingCatTxId(null);
                                    }}
                                    className="px-3.5 h-8 rounded-lg bg-amber-500 text-slate-950 font-bold inline-flex items-center gap-1"
                                  >
                                    <LuCheck className="w-3.5 h-3.5" />
                                    <span>Save</span>
                                  </button>
                                </div>
                              </div>
                            ) : (
                              <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-200/70 dark:border-white/[0.06]">
                                {!isTransfer && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setPendingCategory(tx.category || 'General');
                                      setEditingCatTxId(tx.id);
                                    }}
                                    className="h-8 px-3 rounded-lg bg-white dark:bg-[#11151E] border border-slate-200 dark:border-white/[0.1] text-slate-800 dark:text-slate-100 font-semibold inline-flex items-center gap-1.5"
                                  >
                                    <LuTag className="w-3.5 h-3.5 text-amber-500" />
                                    <span>Edit category</span>
                                  </button>
                                )}
                                <Link
                                  to="/expense/transactions"
                                  className="h-8 px-3 rounded-lg bg-white dark:bg-[#11151E] border border-slate-200 dark:border-white/[0.1] text-slate-700 dark:text-slate-200 font-semibold inline-flex items-center gap-1.5"
                                >
                                  <LuExternalLink className="w-3.5 h-3.5" />
                                  <span>Transactions</span>
                                </Link>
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
          <div className="py-8 text-center">
            <LuReceipt className="w-6 h-6 text-slate-400 mx-auto mb-2" />
            <p className="text-[13.5px] font-semibold text-slate-700 dark:text-slate-200">
              {selectedBankObj ? `No transactions for ${selectedBankObj.shortName}` : 'No payments yet'}
            </p>
            <p className="text-[12px] text-slate-500 mt-0.5">
              {selectedBankObj ? 'Switch back to All Banks or add a new entry.' : 'Tap + below to add your first transaction.'}
            </p>
            {selectedBankObj && (
              <button
                type="button"
                onClick={() => setSelectedBank && setSelectedBank('ALL')}
                className="mt-2.5 h-8 px-3 rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400 text-[12px] font-semibold"
              >
                Show all banks
              </button>
            )}
          </div>
        )}
      </section>

      {/* 4. BUDGET PACE */}
      <section aria-label="Budget pace" className={`${SURFACE} p-4 space-y-4`}>
        <div className="flex items-center justify-between">
          <h2 className="text-[15.5px] font-bold text-slate-900 dark:text-white">Budget pace</h2>
          <span className={`text-[12px] font-semibold ${isOverBudget ? 'text-rose-500' : 'text-emerald-600 dark:text-emerald-400'}`}>
            {isOverBudget ? 'Over budget' : 'On pace'}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#0B0E15] border border-slate-200/70 dark:border-white/[0.06]">
            <span className="text-[11.5px] text-slate-500 dark:text-slate-300 block">Daily budget remaining</span>
            <div className="text-[17px] font-bold text-slate-900 dark:text-white font-tabular mt-0.5">
              ₹{dailyBudgetRemaining.toLocaleString('en-IN')}/day
            </div>
            <span className="text-[11.5px] text-slate-500 dark:text-slate-400">{daysLeft}d left</span>
          </div>
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#0B0E15] border border-slate-200/70 dark:border-white/[0.06]">
            <span className="text-[11.5px] text-slate-500 dark:text-slate-300 block">Daily spend pace</span>
            <div className="text-[17px] font-bold text-slate-900 dark:text-white font-tabular mt-0.5">
              ₹{dailySpendPace.toLocaleString('en-IN')}/day
            </div>
            <span className="text-[11.5px] text-slate-500 dark:text-slate-400">{daysElapsed}d elapsed</span>
          </div>
        </div>

        {sortedCategories.length > 0 && (
          <div className="space-y-2.5 pt-2 border-t border-slate-100 dark:border-white/[0.07]">
            {sortedCategories.slice(0, 3).map(([cat, amt]) => {
              const pct = outflowNum > 0 ? (amt / outflowNum) * 100 : 0;
              return (
                <div key={cat} className="space-y-1">
                  <div className="flex justify-between text-[12.5px]">
                    <span className="font-medium text-slate-700 dark:text-slate-200">{cat}</span>
                    <span className="font-semibold font-tabular text-slate-900 dark:text-white">
                      ₹{amt.toLocaleString('en-IN')} ({pct.toFixed(0)}%)
                    </span>
                  </div>
                  <div className="w-full h-1.5 bg-slate-100 dark:bg-white/[0.08] rounded-full overflow-hidden">
                    <div className="h-full rounded-full bg-amber-500 dark:bg-amber-400" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* 5. COMPACT TREND CHART */}
      <section aria-label="Cash flow trend" className={`${SURFACE} p-4 space-y-3`}>
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-[15px] font-bold text-slate-900 dark:text-white">Cash flow trend</h2>
          <div className="inline-flex items-center bg-slate-100 dark:bg-[#0B0E15] p-0.5 rounded-lg border border-slate-200/70 dark:border-white/[0.08]">
            {['7D', '30D', '6M'].map((tf) => (
              <button
                key={tf}
                type="button"
                onClick={() => setTimeFilter(tf)}
                className={`px-2.5 py-1 rounded-md text-[11.5px] font-semibold ${
                  timeFilter === tf
                    ? 'bg-amber-500 dark:bg-amber-400 text-slate-950'
                    : 'text-slate-500 dark:text-slate-300'
                }`}
              >
                {tf}
              </button>
            ))}
          </div>
        </div>

        <div className="h-32 flex items-end justify-between gap-2 pt-3 pb-1 border-b border-slate-200/70 dark:border-white/[0.07]">
          {chartBuckets.map((b, i) => {
            const inPct = Math.max((b.inflow / gridMax) * 100, b.inflow > 0 ? 8 : 0);
            const outPct = Math.max((b.outflow / gridMax) * 100, b.outflow > 0 ? 8 : 0);
            return (
              <div key={i} className="flex-1 flex items-end justify-center gap-1 h-full">
                <div
                  className="flex-1 max-w-[14px] rounded-t bg-emerald-500 dark:bg-emerald-400"
                  style={{ height: `${inPct}%`, minHeight: b.inflow > 0 ? '4px' : '2px', opacity: b.inflow > 0 ? 1 : 0.2 }}
                />
                <div
                  className="flex-1 max-w-[14px] rounded-t bg-amber-500 dark:bg-amber-400"
                  style={{ height: `${outPct}%`, minHeight: b.outflow > 0 ? '4px' : '2px', opacity: b.outflow > 0 ? 1 : 0.2 }}
                />
              </div>
            );
          })}
        </div>
        <div className="flex justify-between text-[11px] font-medium text-slate-500 dark:text-slate-300">
          {chartBuckets.map((b, i) => (
            <span key={i} className="flex-1 text-center truncate">{b.label}</span>
          ))}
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

      {/* EDIT BUDGET MODAL */}
      {isBudgetModalOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4" onClick={() => setIsBudgetModalOpen(false)}>
          <div className="glass-modal w-full max-w-sm rounded-3xl overflow-hidden" onClick={(e) => e.stopPropagation()}>
            <div className="px-5 py-4 border-b border-slate-100 dark:border-white/[0.07] flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center">
                  <LuTarget className="w-4 h-4" />
                </div>
                <h3 className="text-slate-900 dark:text-white text-[15px] font-bold">Edit Monthly Budget</h3>
              </div>
              <button type="button" onClick={() => setIsBudgetModalOpen(false)} className="w-8 h-8 rounded-full bg-slate-100 dark:bg-white/[0.06] flex items-center justify-center text-slate-500">
                <LuX className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleBudgetSubmit} className="p-5 space-y-4">
              <input
                type="number"
                min="0"
                step="any"
                required
                autoFocus
                value={budgetInput}
                onChange={(e) => setBudgetInput(e.target.value)}
                className="w-full h-11 px-3.5 bg-slate-50 dark:bg-[#090B10] rounded-xl border border-slate-200 dark:border-white/[0.1] text-slate-900 dark:text-white font-bold font-tabular outline-none focus:border-amber-500"
              />
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setIsBudgetModalOpen(false)} className="px-3.5 h-9 rounded-xl text-slate-500 text-[13px] font-semibold">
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

export default MobileView;
