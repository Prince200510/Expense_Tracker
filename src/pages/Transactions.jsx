import React, { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { onValue, update } from 'firebase/database';
import { userDataRef } from '../utils/userDb';
import {
  calculateAccountBalances,
  matchesBankAccount,
  parseTxDate,
  formatTime12Hour
} from '../utils/analytics';
import { BANKS, getBankById } from '../utils/banks';
import QuickAddModal from '../components/Dashboard/QuickAddModal';
import ComboboxField from '../components/ui/ComboboxField';
import { useBankFilter } from '../contexts/BankFilterContext';
import Swal from 'sweetalert2';
import {
  LuPlus,
  LuDownload,
  LuSearch,
  LuArrowUpDown,
  LuArrowDownLeft,
  LuArrowUpRight,
  LuArrowLeftRight,
  LuWallet,
  LuChevronLeft,
  LuChevronRight,
  LuCalendar,
  LuRotateCcw,
  LuReceipt,
  LuPencil,
  LuTag,
  LuHistory,
  LuX,
  LuCheck,
  LuLandmark
} from 'react-icons/lu';

const CARD_SURFACE = 'glass-card rounded-3xl';

const MONTH_OPTIONS = [
  { value: 'ALL', label: 'All Months' },
  { value: '0', label: 'January' },
  { value: '1', label: 'February' },
  { value: '2', label: 'March' },
  { value: '3', label: 'April' },
  { value: '4', label: 'May' },
  { value: '5', label: 'June' },
  { value: '6', label: 'July' },
  { value: '7', label: 'August' },
  { value: '8', label: 'September' },
  { value: '9', label: 'October' },
  { value: '10', label: 'November' },
  { value: '11', label: 'December' }
];

const QUICK_CATEGORIES = [
  'General', 'Food & Dining', 'Groceries', 'Transport', 'Fuel / Petrol',
  'Housing / Rent', 'Utilities & Bills', 'Internet / WiFi', 'Mobile Recharge',
  'Shopping', 'Entertainment', 'Health & Medical', 'Education', 'Travel',
  'Subscriptions', 'Personal Care', 'Gifts & Donations', 'EMI / Loan',
  'Insurance', 'Investments', 'Family / Home', 'Salary', 'Freelance / Business',
  'Refund / Cashback', 'Other'
];

const Transactions = () => {
  const [transactions, setTransactions] = useState([]);
  const [accountOffsets, setAccountOffsets] = useState({});
  const [balanceOffset, setBalanceOffset] = useState(0);
  const [isLoaded, setIsLoaded] = useState(false);

  // Modal states
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [editTx, setEditTx] = useState(null);
  const [modalInitialType, setModalInitialType] = useState(null);
  const [recatTx, setRecatTx] = useState(null);
  const [recatValue, setRecatValue] = useState('');
  const [historyTx, setHistoryTx] = useState(null);
  const [billPreviewTx, setBillPreviewTx] = useState(null);

  const today = new Date();
  const currentYear = today.getFullYear();
  const [selectedYear, setSelectedYear] = useState('ALL');
  const [selectedMonth, setSelectedMonth] = useState('ALL');
  const { selectedBank: selectedAccount, setSelectedBank: setSelectedAccount } = useBankFilter();

  const [searchQuery, setSearchQuery] = useState('');
  const [activeTab, setActiveTab] = useState('All');
  const [sortOrder, setSortOrder] = useState('newest');
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(10);

  useEffect(() => {
    const expenseDataRef = userDataRef('expense_data_history');
    const unsubscribe = onValue(expenseDataRef, (snapshot) => {
      if (snapshot.exists()) {
        const data = snapshot.val();
        const expenseList = Object.keys(data).map((key) => ({
          id: key,
          ...data[key]
        }));

        expenseList.sort((a, b) => {
          const dateA = a.date ? parseTxDate(a.date) : new Date(0);
          const dateB = b.date ? parseTxDate(b.date) : new Date(0);
          return dateA - dateB;
        });

        let currentBal = 0;
        expenseList.forEach((tx) => {
          const amt = Number(tx.amount || 0);
          if (tx.type === 'credit') currentBal += amt;
          else if (tx.type !== 'transfer') currentBal -= amt;
          tx.runningBalance = Number(currentBal.toFixed(2));
        });

        setTransactions(expenseList.reverse());
      } else {
        setTransactions([]);
      }
      setIsLoaded(true);
    });

    const settingsRef = userDataRef('dashboard_settings');
    const unsubSettings = onValue(settingsRef, (snapshot) => {
      if (snapshot.exists()) {
        const s = snapshot.val();
        setAccountOffsets(s.accountOffsets && typeof s.accountOffsets === 'object' ? s.accountOffsets : {});
        setBalanceOffset(typeof s.balanceOffset === 'number' ? s.balanceOffset : 0);
      } else {
        setAccountOffsets({});
        setBalanceOffset(0);
      }
    });

    return () => {
      unsubscribe();
      unsubSettings();
    };
  }, []);

  const accountBalances = useMemo(
    () => calculateAccountBalances(transactions, accountOffsets),
    [transactions, accountOffsets]
  );

  const combinedAccountBalance = useMemo(() => {
    const sum = Object.values(accountBalances).reduce((acc, v) => acc + (Number(v) || 0), 0);
    return Number((sum + (balanceOffset || 0)).toFixed(2));
  }, [accountBalances, balanceOffset]);

  const switcherBanks = useMemo(
    () =>
      BANKS.filter(
        (b) =>
          b.kind === 'bank' ||
          (typeof accountBalances[b.id] === 'number' && accountBalances[b.id] !== 0) ||
          selectedAccount === b.id
      ),
    [accountBalances, selectedAccount]
  );

  const scopedTransactions = useMemo(() => {
    return transactions.filter((tx) => {
      if (selectedYear !== 'ALL') {
        if (!tx.date || parseTxDate(tx.date).getFullYear() !== Number(selectedYear)) return false;
      }
      if (selectedMonth !== 'ALL') {
        if (!tx.date || parseTxDate(tx.date).getMonth() !== Number(selectedMonth)) return false;
      }
      if (selectedAccount !== 'ALL' && !matchesBankAccount(tx, selectedAccount)) {
        return false;
      }
      return true;
    });
  }, [transactions, selectedYear, selectedMonth, selectedAccount]);

  const totalInflow = scopedTransactions.filter((t) => t.type === 'credit').reduce((sum, t) => sum + Number(t.amount || 0), 0);
  const totalOutflow = scopedTransactions.filter((t) => t.type === 'debit').reduce((sum, t) => sum + Number(t.amount || 0), 0);
  const totalTransfers = scopedTransactions.filter((t) => t.type === 'transfer').reduce((sum, t) => sum + Number(t.amount || 0), 0);
  const surplus = totalInflow - totalOutflow;
  const depositsCount = scopedTransactions.filter((t) => t.type === 'credit').length;
  const debitsCount = scopedTransactions.filter((t) => t.type === 'debit').length;
  const transfersCount = scopedTransactions.filter((t) => t.type === 'transfer').length;

  const filteredTransactions = useMemo(() => {
    let filtered = scopedTransactions;
    if (activeTab === 'Income') filtered = filtered.filter((t) => t.type === 'credit');
    if (activeTab === 'Expenses') filtered = filtered.filter((t) => t.type === 'debit');
    if (activeTab === 'Transfers') filtered = filtered.filter((t) => t.type === 'transfer');

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      filtered = filtered.filter((tx) => {
        const bank = getBankById(tx.bank_id);
        const fromB = getBankById(tx.from_account_id);
        const toB = getBankById(tx.to_account_id);
        return (
          (tx.purpose && tx.purpose.toLowerCase().includes(q)) ||
          (tx.description && tx.description.toLowerCase().includes(q)) ||
          (tx.category && tx.category.toLowerCase().includes(q)) ||
          (tx.payment_method && tx.payment_method.toLowerCase().includes(q)) ||
          (bank && (bank.shortName.toLowerCase().includes(q) || bank.name.toLowerCase().includes(q))) ||
          (fromB && fromB.shortName.toLowerCase().includes(q)) ||
          (toB && toB.shortName.toLowerCase().includes(q))
        );
      });
    }

    return [...filtered].sort((a, b) => {
      const dateA = a.date ? parseTxDate(a.date) : new Date(0);
      const dateB = b.date ? parseTxDate(b.date) : new Date(0);
      return sortOrder === 'newest' ? dateB - dateA : dateA - dateB;
    });
  }, [scopedTransactions, activeTab, searchQuery, sortOrder]);

  const totalPages = Math.ceil(filteredTransactions.length / itemsPerPage);
  const paginatedTransactions = useMemo(() => {
    const start = (currentPage - 1) * itemsPerPage;
    return filteredTransactions.slice(start, start + itemsPerPage);
  }, [filteredTransactions, currentPage, itemsPerPage]);

  useEffect(() => {
    if (currentPage > totalPages && totalPages > 0) {
      setCurrentPage(totalPages);
    }
  }, [totalPages, currentPage]);

  const handleSaveRecategorize = async (e) => {
    e.preventDefault();
    if (!recatTx || !recatValue.trim()) return;
    const existingHistory = Array.isArray(recatTx.correction_history) ? recatTx.correction_history : [];
    const nextHistory = [
      ...existingHistory,
      {
        timestamp: new Date().toISOString(),
        reason: `Recategorized from ${recatTx.category || 'General'} to ${recatValue.trim()}`,
        previous: { category: recatTx.category || 'General' }
      }
    ];
    await update(userDataRef('expense_data_history/' + recatTx.id), {
      category: recatValue.trim(),
      correction_history: nextHistory
    });
    setRecatTx(null);
    Swal.fire({
      title: 'Category Updated',
      text: `Updated to ${recatValue.trim()} (original saved in history)`,
      icon: 'success',
      toast: true,
      position: 'top-end',
      showConfirmButton: false,
      timer: 2200
    });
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
            <div className="h-10 w-24 rounded-xl skeleton-shimmer" />
            <div className="h-10 w-36 rounded-xl skeleton-shimmer" />
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className={`${CARD_SURFACE} p-5 h-28 flex flex-col justify-between`}>
              <div className="h-4 w-24 rounded skeleton-shimmer" />
              <div className="h-7 w-32 rounded-lg skeleton-shimmer" />
            </div>
          ))}
        </div>
        <div className={`${CARD_SURFACE} p-6 space-y-4`}>
          <div className="h-10 w-full rounded-xl skeleton-shimmer" />
          {[0, 1, 2, 3, 4].map((i) => (
            <div key={i} className="h-12 w-full rounded-xl skeleton-shimmer" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="w-full max-w-[1440px] mx-auto px-4 md:px-8 py-6 space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-[24px] font-bold text-slate-900 dark:text-white tracking-tight">Transactions</h1>
          <p className="text-[13px] text-slate-500 dark:text-slate-400 mt-0.5">
            {scopedTransactions.length} entries · corrections preserve original audit history
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <Link
            to="/expense/download"
            className="h-10 px-4 glass-subtle hover:border-amber-400/40 text-slate-700 dark:text-slate-200 rounded-full text-[13px] font-semibold flex items-center gap-2 transition-all"
          >
            <LuDownload className="w-4 h-4 text-slate-500 dark:text-slate-400" />
            <span>Export</span>
          </Link>

          <button
            type="button"
            onClick={() => {
              setEditTx(null);
              setModalInitialType(null);
              setIsAddModalOpen(true);
            }}
            className="h-10 px-4 glass-pill-gold hover:brightness-105 text-slate-950 rounded-full text-[13px] font-bold flex items-center gap-2 active:scale-[0.98] transition-all cursor-pointer"
          >
            <LuPlus className="w-4 h-4" />
            <span>Add Transaction</span>
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className={`${CARD_SURFACE} p-5 flex items-center justify-between`}>
          <div>
            <span className="text-[11.5px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">Income</span>
            <div className="text-[24px] font-bold text-slate-900 dark:text-white font-tabular mt-1">
              ₹{totalInflow.toLocaleString('en-IN')}
            </div>
            <span className="text-[11.5px] text-emerald-600 dark:text-emerald-400 font-medium">{depositsCount} credits</span>
          </div>
          <div className="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
            <LuArrowDownLeft className="w-5 h-5" />
          </div>
        </div>

        <div className={`${CARD_SURFACE} p-5 flex items-center justify-between`}>
          <div>
            <span className="text-[11.5px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">Expenses</span>
            <div className="text-[24px] font-bold text-slate-900 dark:text-white font-tabular mt-1">
              ₹{totalOutflow.toLocaleString('en-IN')}
            </div>
            <span className="text-[11.5px] text-rose-600 dark:text-rose-400 font-medium">{debitsCount} debits</span>
          </div>
          <div className="w-10 h-10 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-600 dark:text-rose-400 flex items-center justify-center">
            <LuArrowUpRight className="w-5 h-5" />
          </div>
        </div>

        <div className={`${CARD_SURFACE} p-5 flex items-center justify-between`}>
          <div>
            <span className="text-[11.5px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">Net Savings</span>
            <div className={`text-[24px] font-bold font-tabular mt-1 ${surplus >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
              {surplus >= 0 ? '+' : '-'}₹{Math.abs(surplus).toLocaleString('en-IN')}
            </div>
            <span className="text-[11.5px] text-slate-400 dark:text-slate-500 font-medium">Excludes transfers</span>
          </div>
          <div className="w-10 h-10 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-600 dark:text-amber-400 flex items-center justify-center">
            <LuWallet className="w-5 h-5" />
          </div>
        </div>

        <div className={`${CARD_SURFACE} p-5 flex items-center justify-between`}>
          <div>
            <span className="text-[11.5px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">Transfers</span>
            <div className="text-[24px] font-bold text-sky-600 dark:text-sky-400 font-tabular mt-1">
              ₹{totalTransfers.toLocaleString('en-IN')}
            </div>
            <span className="text-[11.5px] text-slate-400 dark:text-slate-500 font-medium">{transfersCount} account moves</span>
          </div>
          <div className="w-10 h-10 rounded-xl bg-sky-500/10 border border-sky-500/20 text-sky-600 dark:text-sky-400 flex items-center justify-center">
            <LuArrowLeftRight className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Bank Account Switcher Strip */}
      <div className="flex items-center gap-2 overflow-x-auto pb-0.5">
        <button
          type="button"
          onClick={() => {
            setSelectedAccount('ALL');
            setCurrentPage(1);
          }}
          className={`inline-flex items-center gap-2 px-3 py-2 rounded-xl text-[12.5px] border transition-all cursor-pointer shrink-0 ${
            selectedAccount === 'ALL'
              ? 'glass-active-amber border text-slate-900 dark:text-white font-semibold'
              : 'glass-subtle text-slate-600 dark:text-slate-300 hover:border-amber-400/40'
          }`}
        >
          <LuLandmark className={`w-3.5 h-3.5 ${selectedAccount === 'ALL' ? 'text-amber-600 dark:text-amber-400' : 'text-slate-400'}`} />
          <span>All Banks</span>
          <span className="font-bold font-tabular text-slate-900 dark:text-white">
            ₹{combinedAccountBalance.toLocaleString('en-IN')}
          </span>
        </button>

        {switcherBanks.map((b) => {
          const isSelected = selectedAccount === b.id;
          const bal = Number((accountBalances[b.id] || 0).toFixed(2));
          return (
            <button
              key={b.id}
              type="button"
              onClick={() => {
                setSelectedAccount(isSelected ? 'ALL' : b.id);
                setCurrentPage(1);
              }}
              className={`inline-flex items-center gap-2 px-3 py-2 rounded-xl text-[12.5px] border transition-all cursor-pointer shrink-0 ${
                isSelected
                  ? 'glass-active-amber border text-slate-900 dark:text-white font-semibold'
                  : 'glass-subtle text-slate-600 dark:text-slate-300 hover:border-amber-400/40'
              }`}
            >
              <span className="w-4 h-4 rounded-full bg-white overflow-hidden border border-slate-200 dark:border-white/10 shrink-0">
                <img src={b.icon} alt={b.shortName} className="w-full h-full object-cover" />
              </span>
              <span>{b.shortName}</span>
              <span className={`font-bold font-tabular ${bal < 0 ? 'text-rose-600 dark:text-rose-400' : 'text-slate-900 dark:text-white'}`}>
                ₹{bal.toLocaleString('en-IN')}
              </span>
            </button>
          );
        })}
      </div>

      {/* Filter Bar */}
      <div className={`${CARD_SURFACE} p-4 space-y-3`}>
        <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-center">
          <div className="md:col-span-4 relative">
            <LuSearch className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setCurrentPage(1);
              }}
              placeholder="Search merchant, bank, category, note..."
              className="w-full h-10 pl-10 pr-4 bg-slate-50 dark:bg-[#090B10] border border-slate-200 dark:border-white/[0.08] rounded-xl text-[13px] text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-amber-500 transition-colors"
            />
          </div>

          <div className="md:col-span-2 flex items-center bg-slate-50 dark:bg-[#090B10] border border-slate-200 dark:border-white/[0.08] rounded-xl px-3 h-10">
            <LuCalendar className="w-3.5 h-3.5 text-amber-500 dark:text-amber-400 mr-2 shrink-0" />
            <select
              value={selectedMonth}
              onChange={(e) => {
                setSelectedMonth(e.target.value);
                setCurrentPage(1);
              }}
              className="w-full bg-transparent text-[12.5px] font-medium text-slate-700 dark:text-slate-200 outline-none cursor-pointer"
            >
              {MONTH_OPTIONS.map((m) => (
                <option key={m.value} value={m.value} className="bg-white dark:bg-[#11151E]">{m.label}</option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2 flex items-center bg-slate-50 dark:bg-[#090B10] border border-slate-200 dark:border-white/[0.08] rounded-xl px-3 h-10">
            <select
              value={selectedYear}
              onChange={(e) => {
                setSelectedYear(e.target.value);
                setCurrentPage(1);
              }}
              className="w-full bg-transparent text-[12.5px] font-medium text-slate-700 dark:text-slate-200 outline-none cursor-pointer"
            >
              <option value="ALL" className="bg-white dark:bg-[#11151E]">All Years</option>
              {[currentYear, currentYear - 1, currentYear - 2].map((y) => (
                <option key={y} value={y} className="bg-white dark:bg-[#11151E]">{y}</option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2 flex items-center bg-slate-50 dark:bg-[#090B10] border border-slate-200 dark:border-white/[0.08] rounded-xl px-3 h-10">
            <select
              value={selectedAccount}
              onChange={(e) => {
                setSelectedAccount(e.target.value);
                setCurrentPage(1);
              }}
              className="w-full bg-transparent text-[12.5px] font-medium text-slate-700 dark:text-slate-200 outline-none cursor-pointer"
            >
              <option value="ALL" className="bg-white dark:bg-[#11151E]">
                All Accounts (₹{combinedAccountBalance.toLocaleString('en-IN')})
              </option>
              {BANKS.map((b) => (
                <option key={b.id} value={b.id} className="bg-white dark:bg-[#11151E]">
                  {b.shortName} (₹{Number((accountBalances[b.id] || 0).toFixed(2)).toLocaleString('en-IN')})
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2 flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setSortOrder((prev) => (prev === 'newest' ? 'oldest' : 'newest'))}
              className="flex-1 h-10 px-3 bg-slate-50 dark:bg-[#090B10] hover:bg-slate-100 dark:hover:bg-white/[0.05] border border-slate-200 dark:border-white/[0.08] rounded-xl text-[12px] font-medium text-slate-700 dark:text-slate-200 flex items-center justify-between cursor-pointer"
            >
              <span className="truncate">{sortOrder === 'newest' ? 'Newest' : 'Oldest'}</span>
              <LuArrowUpDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            </button>
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setActiveTab('All');
                setSelectedYear('ALL');
                setSelectedMonth('ALL');
                setSelectedAccount('ALL');
                setSortOrder('newest');
                setCurrentPage(1);
              }}
              className="w-10 h-10 rounded-xl bg-slate-50 dark:bg-[#090B10] hover:bg-slate-100 dark:hover:bg-white/[0.05] border border-slate-200 dark:border-white/[0.08] text-slate-500 dark:text-slate-400 flex items-center justify-center cursor-pointer"
              title="Reset Filters"
            >
              <LuRotateCcw className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="inline-flex items-center bg-slate-100 dark:bg-[#090B10] p-1 rounded-xl border border-slate-200/70 dark:border-white/[0.06]">
            {[
              { key: 'All', label: `All (${scopedTransactions.length})` },
              { key: 'Expenses', label: `Expenses (${debitsCount})` },
              { key: 'Income', label: `Income (${depositsCount})` },
              { key: 'Transfers', label: `Transfers (${transfersCount})` }
            ].map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => {
                  setActiveTab(tab.key);
                  setCurrentPage(1);
                }}
                className={`px-3 py-1.5 rounded-lg text-[12px] font-semibold transition-all cursor-pointer ${
                  activeTab === tab.key
                    ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-950 shadow-sm'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Table Card */}
      <div className={`${CARD_SURFACE} overflow-hidden`}>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 dark:bg-white/[0.02] border-b border-slate-200/70 dark:border-white/[0.06] text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
                <th className="px-4 py-3.5 font-semibold">Date</th>
                <th className="px-4 py-3.5 font-semibold">Merchant / Title</th>
                <th className="px-4 py-3.5 font-semibold">Category</th>
                <th className="px-4 py-3.5 font-semibold">Account &amp; Method</th>
                <th className="px-4 py-3.5 font-semibold text-right">Amount</th>
                <th className="px-4 py-3.5 font-semibold text-right">Recover / Fix</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-white/[0.05] text-[13.5px]">
              {paginatedTransactions.length === 0 ? (
                <tr>
                  <td colSpan="6" className="py-16 text-center">
                    <div className="w-12 h-12 rounded-2xl bg-slate-100 dark:bg-white/[0.04] border border-slate-200/70 dark:border-white/[0.07] text-slate-400 dark:text-slate-500 flex items-center justify-center mx-auto mb-3">
                      <LuReceipt className="w-5 h-5" />
                    </div>
                    <p className="text-[14px] font-semibold text-slate-800 dark:text-slate-200">No transactions found</p>
                    <p className="text-[12px] text-slate-500 mt-1">Add a new transaction or clear your filters.</p>
                  </td>
                </tr>
              ) : (
                paginatedTransactions.map((tx) => {
                  const isCredit = tx.type === 'credit';
                  const isTransfer = tx.type === 'transfer';
                  const bank = getBankById(tx.bank_id);
                  const fromBank = isTransfer ? getBankById(tx.from_account_id || tx.bank_id) : null;
                  const toBank = isTransfer ? getBankById(tx.to_account_id) : null;
                  const historyCount = Array.isArray(tx.correction_history) ? tx.correction_history.length : 0;

                  return (
                    <tr key={tx.id} className="hover:bg-slate-50 dark:hover:bg-white/[0.03] transition-colors group">
                      <td className="px-4 py-3.5 whitespace-nowrap text-[12.5px] font-tabular text-slate-500 dark:text-slate-400">
                        {tx.date}
                        {tx.time ? <span className="text-slate-400 dark:text-slate-500"> • {formatTime12Hour(tx.time)}</span> : null}
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-3">
                          <div
                            className={`w-8 h-8 rounded-lg flex items-center justify-center text-[11px] font-bold shrink-0 border ${
                              isCredit
                                ? 'bg-emerald-50 dark:bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-200/70 dark:border-emerald-500/20'
                                : isTransfer
                                ? 'bg-sky-50 dark:bg-sky-500/10 text-sky-600 dark:text-sky-400 border-sky-200/70 dark:border-sky-500/20'
                                : 'bg-slate-100 dark:bg-white/[0.05] text-slate-700 dark:text-slate-300 border-slate-200/70 dark:border-white/[0.08]'
                            }`}
                          >
                            {isTransfer ? <LuArrowLeftRight className="w-4 h-4" /> : (tx.purpose ? tx.purpose.substring(0, 2).toUpperCase() : 'TX')}
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-semibold text-slate-900 dark:text-white truncate max-w-[200px]">
                                {tx.purpose || 'Transaction'}
                              </span>
                              {Array.isArray(tx.bill_items) && tx.bill_items.length > 0 && (
                                <button
                                  type="button"
                                  onClick={() => setBillPreviewTx(tx)}
                                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/12 border border-amber-500/25 text-amber-700 dark:text-amber-300 text-[10.5px] font-bold cursor-pointer hover:bg-amber-500/20"
                                  title="View itemized bill breakdown"
                                >
                                  <LuReceipt className="w-2.5 h-2.5" />
                                  <span>{tx.bill_items.length} items</span>
                                </button>
                              )}
                              {historyCount > 0 && (
                                <button
                                  type="button"
                                  onClick={() => setHistoryTx(tx)}
                                  className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-600 dark:text-amber-400 text-[10px] font-bold cursor-pointer hover:bg-amber-500/20"
                                  title="View correction history"
                                >
                                  <LuHistory className="w-2.5 h-2.5" />
                                  <span>{historyCount}</span>
                                </button>
                              )}
                            </div>
                            {tx.description && (
                              <div className="text-[11.5px] text-slate-400 dark:text-slate-500 truncate max-w-[220px]">
                                {tx.description}
                              </div>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <span className={`px-2.5 py-1 rounded-lg text-[11.5px] font-medium ${isTransfer ? 'bg-sky-500/10 text-sky-600 dark:text-sky-400' : 'bg-slate-100 dark:bg-white/[0.05] text-slate-700 dark:text-slate-300'}`}>
                          {isTransfer ? 'Transfer' : (tx.category || 'General')}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap text-[12.5px] text-slate-600 dark:text-slate-300">
                        {isTransfer ? (
                          <div className="flex items-center gap-1.5">
                            {fromBank && (
                              <span className="w-6 h-6 rounded-full bg-white border border-slate-200/80 overflow-hidden shrink-0">
                                <img src={fromBank.icon} alt={fromBank.shortName} className="w-full h-full object-cover" />
                              </span>
                            )}
                            <span className="font-semibold text-sky-600 dark:text-sky-400">
                              {fromBank?.shortName || 'From'} → {toBank?.shortName || 'To'}
                            </span>
                          </div>
                        ) : (
                          <div className="flex items-center gap-2">
                            {bank && (
                              <span className="w-7 h-7 rounded-full bg-white border border-slate-200/80 dark:border-white/10 flex items-center justify-center shrink-0 overflow-hidden shadow-sm">
                                <img src={bank.icon} alt={bank.shortName} className="w-full h-full object-cover" />
                              </span>
                            )}
                            <div className="flex flex-col leading-tight">
                              <span className="font-semibold text-slate-800 dark:text-slate-200">
                                {bank ? bank.shortName : 'Bank'}
                              </span>
                              <span className="text-[11px] text-slate-400 dark:text-slate-500">
                                {tx.payment_method || 'Transfer'}
                              </span>
                            </div>
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap text-right font-tabular">
                        <div className={`font-bold ${isCredit ? 'text-emerald-600 dark:text-emerald-400' : isTransfer ? 'text-sky-600 dark:text-sky-400' : 'text-rose-600 dark:text-rose-400'}`}>
                          {isCredit ? '+' : isTransfer ? '' : '-'}₹{Number(tx.amount || 0).toLocaleString('en-IN')}
                        </div>
                        <div className="text-[11px] text-slate-400 dark:text-slate-500">
                          Bal ₹{Number(tx.runningBalance || 0).toLocaleString('en-IN')}
                        </div>
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap text-right">
                        <div className="inline-flex items-center justify-end gap-1">
                          {!isTransfer && (
                            <button
                              type="button"
                              onClick={() => {
                                setRecatTx(tx);
                                setRecatValue(tx.category || 'General');
                              }}
                              className="px-2 h-7 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-white/[0.05] dark:hover:bg-white/[0.12] text-slate-600 dark:text-slate-300 text-[11px] font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer"
                              title="Recategorize quickly"
                            >
                              <LuTag className="w-3 h-3 text-amber-500" />
                              <span className="hidden xl:inline">Recategorize</span>
                            </button>
                          )}
                          {!isTransfer && (
                            <button
                              type="button"
                              onClick={() => {
                                setEditTx(tx);
                                setModalInitialType('transfer');
                                setIsAddModalOpen(true);
                              }}
                              className="px-2 h-7 rounded-lg bg-sky-500/10 hover:bg-sky-500/20 text-sky-600 dark:text-sky-400 text-[11px] font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer"
                              title="Mark as internal transfer"
                            >
                              <LuArrowLeftRight className="w-3 h-3" />
                              <span className="hidden xl:inline">Transfer</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setEditTx(tx);
                              setModalInitialType(null);
                              setIsAddModalOpen(true);
                            }}
                            className="px-2 h-7 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-white/[0.05] dark:hover:bg-white/[0.12] text-slate-700 dark:text-slate-200 text-[11px] font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer"
                            title="Correct transaction (preserves original in history)"
                          >
                            <LuPencil className="w-3 h-3" />
                            <span className="hidden xl:inline">Correct</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Footer Pagination */}
        <div className="px-5 py-3.5 bg-slate-50/70 dark:bg-white/[0.02] border-t border-slate-200/70 dark:border-white/[0.06] flex flex-wrap items-center justify-between gap-3 text-[12.5px] text-slate-500 dark:text-slate-400">
          <div className="flex items-center gap-3">
            <span>
              Showing{' '}
              <strong className="text-slate-900 dark:text-white font-tabular">
                {paginatedTransactions.length === 0 ? 0 : (currentPage - 1) * itemsPerPage + 1}–
                {Math.min(currentPage * itemsPerPage, filteredTransactions.length)}
              </strong>{' '}
              of <strong className="text-slate-900 dark:text-white font-tabular">{filteredTransactions.length}</strong>
            </span>
            <select
              value={itemsPerPage}
              onChange={(e) => {
                setItemsPerPage(Number(e.target.value));
                setCurrentPage(1);
              }}
              className="bg-white dark:bg-[#11151E] border border-slate-200 dark:border-white/[0.08] rounded-lg px-2 py-1 text-[12px] text-slate-700 dark:text-slate-200 outline-none cursor-pointer"
            >
              {[10, 25, 50, 100].map((n) => (
                <option key={n} value={n}>{n} / page</option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              disabled={currentPage === 1}
              className="w-8 h-8 rounded-lg bg-white dark:bg-[#11151E] border border-slate-200 dark:border-white/[0.08] flex items-center justify-center disabled:opacity-40 cursor-pointer"
            >
              <LuChevronLeft className="w-4 h-4" />
            </button>
            <span className="px-2.5 text-[12px] font-semibold font-tabular text-slate-700 dark:text-slate-300">
              {currentPage} / {Math.max(totalPages, 1)}
            </span>
            <button
              type="button"
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              disabled={currentPage >= totalPages}
              className="w-8 h-8 rounded-lg bg-white dark:bg-[#11151E] border border-slate-200 dark:border-white/[0.08] flex items-center justify-center disabled:opacity-40 cursor-pointer"
            >
              <LuChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Quick Recategorize Modal */}
      {recatTx && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4" onClick={() => setRecatTx(null)}>
          <div className="glass-modal w-full max-w-sm rounded-3xl p-5 space-y-4" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-[15px] font-bold text-slate-900 dark:text-white">Recategorize</h3>
                <p className="text-[12px] text-slate-500 truncate max-w-[240px]">{recatTx.purpose} · ₹{Number(recatTx.amount || 0).toLocaleString('en-IN')}</p>
              </div>
              <button type="button" onClick={() => setRecatTx(null)} className="w-8 h-8 rounded-full bg-slate-100 dark:bg-white/[0.06] flex items-center justify-center text-slate-500">
                <LuX className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveRecategorize} className="space-y-4">
              <ComboboxField
                label="New Category"
                value={recatValue}
                onChange={setRecatValue}
                options={QUICK_CATEGORIES}
                allowCreate
                icon={LuTag}
              />
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setRecatTx(null)} className="px-4 h-9 rounded-xl text-[13px] font-semibold text-slate-500">
                  Cancel
                </button>
                <button type="submit" className="px-4 h-9 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-950 text-[13px] font-bold flex items-center gap-1.5 cursor-pointer">
                  <LuCheck className="w-4 h-4" />
                  <span>Apply</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Correction Audit History Modal */}
      {historyTx && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4" onClick={() => setHistoryTx(null)}>
          <div className="glass-modal w-full max-w-md rounded-3xl overflow-hidden max-h-[82vh] flex flex-col" onClick={(e) => e.stopPropagation()}>
            <div className="px-5 py-4 border-b border-slate-100 dark:border-white/[0.07] flex items-center justify-between">
              <div className="flex items-center gap-2">
                <LuHistory className="w-4 h-4 text-amber-500" />
                <h3 className="text-[15px] font-bold text-slate-900 dark:text-white">Correction History</h3>
              </div>
              <button type="button" onClick={() => setHistoryTx(null)} className="w-8 h-8 rounded-full bg-slate-100 dark:bg-white/[0.06] flex items-center justify-center text-slate-500">
                <LuX className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 overflow-y-auto space-y-3 text-[12.5px]">
              {(historyTx.correction_history || []).map((entry, idx) => (
                <div key={idx} className="p-3.5 rounded-2xl bg-slate-50 dark:bg-[#090B10] border border-slate-200/80 dark:border-white/[0.07] space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-900 dark:text-white">{entry.reason || 'Correction'}</span>
                    <span className="text-[11px] text-slate-400 font-tabular">
                      {entry.timestamp ? new Date(entry.timestamp).toLocaleString() : ''}
                    </span>
                  </div>
                  {entry.previous && (
                    <div className="text-[11.5px] text-slate-500 dark:text-slate-400">
                      Previous: {entry.previous.purpose ? `${entry.previous.purpose} · ` : ''}
                      {entry.previous.amount ? `₹${entry.previous.amount} · ` : ''}
                      {entry.previous.category || ''}
                      {entry.previous.type ? ` (${entry.previous.type})` : ''}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Linked Itemized Bill Breakdown Modal */}
      {billPreviewTx && Array.isArray(billPreviewTx.bill_items) && (
        <div
          className="fixed inset-0 z-[120] flex items-center justify-center bg-black/60 dark:bg-black/75 backdrop-blur-sm p-4"
          onClick={() => setBillPreviewTx(null)}
        >
          <div
            className="glass-modal w-full max-w-md rounded-3xl overflow-hidden max-h-[84vh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-slate-200/60 dark:border-white/[0.08] flex items-center justify-between">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                  <LuReceipt className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-[15.5px] font-bold text-slate-900 dark:text-white truncate">
                    {billPreviewTx.bill_breakdown_title || billPreviewTx.purpose}
                  </h3>
                  <p className="text-[11.5px] text-slate-500 dark:text-slate-400">
                    Itemized bill breakdown · {billPreviewTx.date}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setBillPreviewTx(null)}
                className="w-8 h-8 rounded-full glass-subtle text-slate-500 flex items-center justify-center cursor-pointer"
              >
                <LuX className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-3">
              <div className="rounded-2xl glass-subtle overflow-hidden">
                <div className="grid grid-cols-12 px-3.5 py-2 text-[10.5px] uppercase tracking-wider font-bold text-slate-500 dark:text-slate-400 border-b border-slate-200/60 dark:border-white/[0.06]">
                  <div className="col-span-6">Product</div>
                  <div className="col-span-3 text-center">Qty × Price</div>
                  <div className="col-span-3 text-right">Total</div>
                </div>
                <div className="divide-y divide-slate-200/50 dark:divide-white/[0.06]">
                  {billPreviewTx.bill_items.map((it, idx) => (
                    <div key={idx} className="grid grid-cols-12 px-3.5 py-2.5 text-[12.5px] items-center">
                      <div className="col-span-6 font-semibold text-slate-900 dark:text-white pr-2 break-words">
                        {it.name}
                      </div>
                      <div className="col-span-3 text-center text-[11.5px] font-tabular text-slate-500 dark:text-slate-400">
                        {it.qty} × ₹{Number(it.price || 0).toLocaleString('en-IN')}
                      </div>
                      <div className="col-span-3 text-right font-bold font-tabular text-slate-900 dark:text-white">
                        ₹{Number(it.subtotal || 0).toLocaleString('en-IN')}
                      </div>
                    </div>
                  ))}
                </div>
                <div className="px-3.5 py-3 bg-amber-500/[0.08] border-t border-amber-500/20 flex items-center justify-between text-[13.5px] font-bold">
                  <span className="text-slate-700 dark:text-slate-200">Calculator Total</span>
                  <span className="font-tabular text-amber-700 dark:text-amber-300 text-[16px]">
                    ₹{Number(billPreviewTx.bill_total ?? billPreviewTx.amount ?? 0).toLocaleString('en-IN')}
                  </span>
                </div>
              </div>

              <div className="flex items-center justify-between text-[12px] text-slate-500 dark:text-slate-400 px-1">
                <span>Logged Transaction Amount</span>
                <span className="font-bold font-tabular text-slate-900 dark:text-white">
                  ₹{Number(billPreviewTx.amount || 0).toLocaleString('en-IN')}
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      <QuickAddModal
        isOpen={isAddModalOpen}
        onClose={() => {
          setIsAddModalOpen(false);
          setEditTx(null);
          setModalInitialType(null);
        }}
        editTx={editTx}
        initialType={modalInitialType}
        defaultBankId={selectedAccount !== 'ALL' ? selectedAccount : 'indian_bank'}
      />
    </div>
  );
};

export default Transactions;
