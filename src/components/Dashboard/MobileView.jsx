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
  LuTag,
  LuCheck,
  LuArrowLeftRight,
  LuExternalLink
} from 'react-icons/lu';
import {
  calculateAnalytics,
  calculateAccountBalances,
  parseTxDate,
  groupTransactionsByDate
} from '../../utils/analytics';
import { BANKS, getBankById } from '../../utils/banks';
import { useTheme } from '../../contexts/ThemeContext';
import ComboboxField from '../ui/ComboboxField';

const QUICK_CATEGORIES = [
  'General', 'Food & Dining', 'Groceries', 'Transport', 'Fuel / Petrol',
  'Housing / Rent', 'Utilities & Bills', 'Internet / WiFi', 'Mobile Recharge',
  'Shopping', 'Entertainment', 'Health & Medical', 'Education', 'Travel',
  'Subscriptions', 'Personal Care', 'Gifts & Donations', 'EMI / Loan',
  'Insurance', 'Investments', 'Family / Home', 'Salary', 'Freelance / Business',
  'Refund / Cashback', 'Other'
];

const SURFACE =
  'bg-white dark:bg-[#11151E] rounded-2xl border border-slate-200/80 dark:border-white/[0.08] shadow-sm dark:shadow-none';

const FOCUS_RING =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400';

const MobileView = ({
  allTransactions,
  transactions,
  timeFilter,
  setTimeFilter,
  selectedDate,
  setSelectedDate,
  balanceOffset = 0,
  budgetCap = 3000,
  onUpdateBalance,
  onSyncBalance,
  onUpdateBudgetCap,
  onRecategorize
}) => {
  const { theme } = useTheme();
  const [isBalanceModalOpen, setIsBalanceModalOpen] = useState(false);
  const [balanceInput, setBalanceInput] = useState('');
  const [isBudgetModalOpen, setIsBudgetModalOpen] = useState(false);
  const [budgetInput, setBudgetInput] = useState('');
  const [expandedTxId, setExpandedTxId] = useState(null);
  const [editingCatTxId, setEditingCatTxId] = useState(null);
  const [pendingCategory, setPendingCategory] = useState('');

  const today = new Date();
  const activeDate = selectedDate || today;

  const allTimeAnalytics = useMemo(() => calculateAnalytics(allTransactions || []), [allTransactions]);
  const accountBalances = useMemo(() => calculateAccountBalances(allTransactions || []), [allTransactions]);
  const activeAccounts = useMemo(
    () => BANKS.filter((b) => typeof accountBalances[b.id] === 'number' && accountBalances[b.id] !== 0),
    [accountBalances]
  );

  const rawBalance = allTimeAnalytics?.totalNetWorth || 0;
  const effectiveBalance = Number((rawBalance + (balanceOffset || 0)).toFixed(2));
  const displayBalance = effectiveBalance === 0 ? 0 : effectiveBalance;

  const currentMonthTransactions = useMemo(
    () =>
      (allTransactions || []).filter((tx) => {
        if (!tx.date) return false;
        const txDate = parseTxDate(tx.date);
        return txDate.getMonth() === activeDate.getMonth() && txDate.getFullYear() === activeDate.getFullYear();
      }),
    [allTransactions, activeDate]
  );

  const currentMonthAnalytics = useMemo(
    () => calculateAnalytics(currentMonthTransactions),
    [currentMonthTransactions]
  );
  const inflowNum = currentMonthAnalytics?.totalInflow || 0;
  const outflowNum = currentMonthAnalytics?.totalOutflow || 0;
  const receiptsCount = currentMonthTransactions.filter((t) => t.type === 'credit').length;
  const expensesCount = currentMonthTransactions.filter((t) => t.type === 'debit').length;

  const activeBudgetCap = Number(budgetCap) || 0;
  const remainingBudget = activeBudgetCap - outflowNum;
  const isOverBudget = activeBudgetCap > 0 && remainingBudget < 0;
  const spentPercentRaw = activeBudgetCap > 0 ? (outflowNum / activeBudgetCap) * 100 : 0;
  const spentPercent = spentPercentRaw.toFixed(1);
  const spentBarWidth = Math.min(Math.max(spentPercentRaw, 0), 100);

  const daysInMonth = new Date(activeDate.getFullYear(), activeDate.getMonth() + 1, 0).getDate();
  const isCurrentMonth =
    today.getMonth() === activeDate.getMonth() && today.getFullYear() === activeDate.getFullYear();
  const daysElapsed = isCurrentMonth ? Math.max(today.getDate(), 1) : daysInMonth;
  const daysLeft = isCurrentMonth ? Math.max(daysInMonth - today.getDate(), 1) : 0;
  const dailyBudgetRemaining =
    activeBudgetCap > 0 && daysLeft > 0 ? Math.max(Math.round(remainingBudget / daysLeft), 0) : 0;
  const dailySpendPace = Math.round(outflowNum / daysElapsed);

  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const activeMonthShort = `${monthNames[activeDate.getMonth()]} ${activeDate.getFullYear()}`;

  const recentGroups = useMemo(
    () => groupTransactionsByDate((allTransactions || []).slice(0, 6)),
    [allTransactions]
  );

  const sortedCategories = useMemo(() => {
    const map = {};
    currentMonthTransactions.forEach((tx) => {
      if (tx.type === 'debit') {
        const cat = tx.category || 'General';
        map[cat] = (map[cat] || 0) + (parseFloat(tx.amount) || 0);
      }
    });
    return Object.entries(map).sort((a, b) => b[1] - a[1]);
  }, [currentMonthTransactions]);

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
  }, [transactions, timeFilter]);

  const maxChartVal = Math.max(...chartBuckets.flatMap((b) => [b.inflow, b.outflow]), 1000);
  const gridMax = Math.ceil(maxChartVal / 1000) * 1000;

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
    <div className="flex flex-col w-full min-h-screen bg-[#F4F6FA] dark:bg-[#090B10] px-4 pt-4 pb-28 space-y-4 md:hidden transition-colors duration-200">
      {/* 1. HEADER & SELECTED MONTH */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-baseline gap-2 min-w-0">
          <h1 className="text-[20px] font-bold text-slate-900 dark:text-white tracking-tight">Overview</h1>
          <span className="text-[13px] font-medium text-slate-500 dark:text-slate-300 truncate">
            {activeMonthShort}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <label className="flex items-center gap-1.5 px-2.5 h-9 rounded-xl bg-white dark:bg-[#11151E] border border-slate-200/90 dark:border-white/[0.1] shadow-sm dark:shadow-none">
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
            className={`w-9 h-9 rounded-xl bg-white dark:bg-[#11151E] border border-slate-200/90 dark:border-white/[0.1] text-slate-600 dark:text-slate-200 flex items-center justify-center shadow-sm dark:shadow-none ${FOCUS_RING}`}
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
            <span className="text-[12.5px] font-semibold text-slate-600 dark:text-slate-300 block">
              Spent this month
            </span>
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
            <span className="text-[12px] text-slate-500 dark:text-slate-300 block">Income this month</span>
            <div className="text-[16px] font-bold text-emerald-600 dark:text-emerald-400 font-tabular mt-0.5">
              +₹{inflowNum.toLocaleString('en-IN')}
            </div>
            <span className="text-[11.5px] text-slate-500 dark:text-slate-400">{receiptsCount} credits</span>
          </div>

          <div className="border-l border-slate-100 dark:border-white/[0.07] pl-3">
            <div className="flex items-center justify-between gap-1">
              <span className="text-[12px] text-slate-500 dark:text-slate-300">Account balance</span>
              <button
                type="button"
                onClick={openBalanceModal}
                className="text-slate-400 hover:text-amber-500"
                aria-label="Edit account balance"
              >
                <LuPencil className="w-3 h-3" />
              </button>
            </div>
            <div className="text-[16px] font-bold text-slate-900 dark:text-white font-tabular mt-0.5">
              ₹{displayBalance.toLocaleString('en-IN')}
            </div>
            <span className="text-[11.5px] text-slate-500 dark:text-slate-400">Net across accounts</span>
          </div>
        </div>

        {activeAccounts.length > 0 && (
          <div className="flex items-center gap-2 overflow-x-auto pt-2 border-t border-slate-100 dark:border-white/[0.06]">
            {activeAccounts.map((acc) => (
              <div
                key={acc.id}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-50 dark:bg-[#0B0E15] border border-slate-200/70 dark:border-white/[0.06] text-[11.5px] shrink-0"
              >
                <span className="w-4 h-4 rounded-full bg-white overflow-hidden shrink-0">
                  <img src={acc.icon} alt={acc.shortName} className="w-full h-full object-cover" />
                </span>
                <span className="text-slate-600 dark:text-slate-300">{acc.shortName}</span>
                <span className="font-bold font-tabular text-slate-900 dark:text-white">
                  ₹{(accountBalances[acc.id] || 0).toLocaleString('en-IN')}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 3. RECENT ACTIVITY (Directly after summary on mobile) */}
      <section aria-label="Recent activity" className={`${SURFACE} p-4`}>
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-[15.5px] font-bold text-slate-900 dark:text-white">Recent activity</h2>
          <Link
            to="/expense/transactions"
            className="text-[12.5px] font-semibold text-amber-600 dark:text-amber-400 inline-flex items-center gap-1"
          >
            <span>View all</span>
            <LuArrowRight className="w-3.5 h-3.5" />
          </Link>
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

                    const metaLine = isTransfer
                      ? `${fromBank?.shortName || 'From'} → ${toBank?.shortName || 'To'}${tx.time ? ` · ${tx.time}` : ''}`
                      : [tx.category || 'General', tx.payment_method || 'Bank', bank?.shortName, tx.time]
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
            <p className="text-[13.5px] font-semibold text-slate-700 dark:text-slate-200">No payments yet</p>
            <p className="text-[12px] text-slate-500 mt-0.5">Tap + below to add your first transaction.</p>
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

      {/* EDIT BALANCE MODAL */}
      {isBalanceModalOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4" onClick={() => setIsBalanceModalOpen(false)}>
          <div className="bg-white dark:bg-[#11151E] w-full max-w-sm rounded-3xl shadow-2xl overflow-hidden border border-slate-200 dark:border-white/[0.1]" onClick={(e) => e.stopPropagation()}>
            <div className="px-5 py-4 border-b border-slate-100 dark:border-white/[0.07] flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center">
                  <LuWallet className="w-4 h-4" />
                </div>
                <h3 className="text-slate-900 dark:text-white text-[15px] font-bold">Edit Account Balance</h3>
              </div>
              <button type="button" onClick={() => setIsBalanceModalOpen(false)} className="w-8 h-8 rounded-full bg-slate-100 dark:bg-white/[0.06] flex items-center justify-center text-slate-500">
                <LuX className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleBalanceSubmit} className="p-5 space-y-4">
              <input
                type="number"
                step="any"
                required
                autoFocus
                value={balanceInput}
                onChange={(e) => setBalanceInput(e.target.value)}
                className="w-full h-11 px-3.5 bg-slate-50 dark:bg-[#090B10] rounded-xl border border-slate-200 dark:border-white/[0.1] text-slate-900 dark:text-white font-bold font-tabular outline-none focus:border-amber-500"
              />
              <div className="flex items-center justify-between gap-2">
                {balanceOffset !== 0 ? (
                  <button
                    type="button"
                    onClick={async () => {
                      if (onSyncBalance) await onSyncBalance();
                      setIsBalanceModalOpen(false);
                    }}
                    className="px-3 h-9 rounded-xl bg-slate-100 dark:bg-white/[0.06] text-slate-700 dark:text-slate-200 text-[12px] font-semibold"
                  >
                    Sync
                  </button>
                ) : (
                  <span />
                )}
                <button type="submit" className="px-5 h-9 rounded-xl bg-amber-500 text-slate-950 text-[13px] font-bold">
                  Save
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* EDIT BUDGET MODAL */}
      {isBudgetModalOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4" onClick={() => setIsBudgetModalOpen(false)}>
          <div className="bg-white dark:bg-[#11151E] w-full max-w-sm rounded-3xl shadow-2xl overflow-hidden border border-slate-200 dark:border-white/[0.1]" onClick={(e) => e.stopPropagation()}>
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
