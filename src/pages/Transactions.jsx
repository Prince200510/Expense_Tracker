import React, { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { ref, onValue, remove } from 'firebase/database';
import { database } from '../services/firebase';
import { parseTxDate } from '../utils/analytics';
import QuickAddModal from '../components/Dashboard/QuickAddModal';
import Swal from 'sweetalert2';
import {
  LuPlus,
  LuDownload,
  LuSearch,
  LuArrowUpDown,
  LuArrowDownLeft,
  LuArrowUpRight,
  LuWallet,
  LuLayers,
  LuPencil,
  LuTrash2,
  LuChevronLeft,
  LuChevronRight,
  LuCalendar,
  LuRotateCcw,
  LuReceipt
} from 'react-icons/lu';

const CARD_SURFACE =
  'bg-white dark:bg-[#11151E] rounded-2xl border border-slate-200/80 dark:border-white/[0.07] shadow-sm dark:shadow-none transition-colors duration-200';

const Transactions = () => {
  const [transactions, setTransactions] = useState([]);
  const [isLoaded, setIsLoaded] = useState(false);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [editTx, setEditTx] = useState(null);

  const today = new Date();
  const currentYear = today.getFullYear();
  const [selectedYear, setSelectedYear] = useState('ALL');

  const [searchQuery, setSearchQuery] = useState('');
  const [activeTab, setActiveTab] = useState('All');
  const [sortOrder, setSortOrder] = useState('newest');
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(10);
  const [selectedIds, setSelectedIds] = useState(new Set());

  useEffect(() => {
    const expenseDataRef = ref(database, 'expense_data_history/');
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
          currentBal += tx.type === 'credit' ? amt : -amt;
          tx.runningBalance = Number(currentBal.toFixed(2));
        });

        setTransactions(expenseList.reverse());
      } else {
        setTransactions([]);
      }
      setIsLoaded(true);
    });
    return () => unsubscribe();
  }, []);

  const handleDelete = async (id) => {
    const result = await Swal.fire({
      title: 'Delete Transaction?',
      text: 'This entry will be permanently removed from Firebase.',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#e11d48',
      cancelButtonColor: '#64748b',
      confirmButtonText: 'Delete'
    });
    if (!result.isConfirmed) return;

    try {
      await remove(ref(database, 'expense_data_history/' + id));
    } catch (err) {
      console.error(err);
    }
  };

  const yearTransactions = useMemo(() => {
    if (selectedYear === 'ALL') return transactions;
    return transactions.filter((tx) => {
      if (!tx.date) return false;
      return parseTxDate(tx.date).getFullYear() === Number(selectedYear);
    });
  }, [transactions, selectedYear]);

  const totalInflow = yearTransactions.filter((t) => t.type === 'credit').reduce((sum, t) => sum + Number(t.amount || 0), 0);
  const totalOutflow = yearTransactions.filter((t) => t.type === 'debit').reduce((sum, t) => sum + Number(t.amount || 0), 0);
  const surplus = totalInflow - totalOutflow;
  const depositsCount = yearTransactions.filter((t) => t.type === 'credit').length;
  const debitsCount = yearTransactions.filter((t) => t.type === 'debit').length;

  const filteredTransactions = useMemo(() => {
    let filtered = yearTransactions;
    if (activeTab === 'Income') filtered = filtered.filter((t) => t.type === 'credit');
    if (activeTab === 'Expenses') filtered = filtered.filter((t) => t.type === 'debit');

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      filtered = filtered.filter(
        (tx) =>
          (tx.purpose && tx.purpose.toLowerCase().includes(q)) ||
          (tx.description && tx.description.toLowerCase().includes(q)) ||
          (tx.category && tx.category.toLowerCase().includes(q)) ||
          (tx.payment_method && tx.payment_method.toLowerCase().includes(q))
      );
    }

    return [...filtered].sort((a, b) => {
      const dateA = a.date ? parseTxDate(a.date) : new Date(0);
      const dateB = b.date ? parseTxDate(b.date) : new Date(0);
      return sortOrder === 'newest' ? dateB - dateA : dateA - dateB;
    });
  }, [yearTransactions, activeTab, searchQuery, sortOrder]);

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

  const handleSelectAll = (e) => {
    if (e.target.checked) {
      setSelectedIds(new Set(paginatedTransactions.map((t) => t.id)));
    } else {
      setSelectedIds(new Set());
    }
  };

  const handleSelectRow = (id) => {
    const next = new Set(selectedIds);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setSelectedIds(next);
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
          {[0, 1, 2, 3, 4, 5].map((i) => (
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
            {yearTransactions.length} recorded {yearTransactions.length === 1 ? 'entry' : 'entries'}
            {selectedYear !== 'ALL' ? ` in ${selectedYear}` : ' across all time'}
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <Link
            to="/expense/download"
            className="h-10 px-4 bg-white dark:bg-[#11151E] border border-slate-200/90 dark:border-white/[0.08] hover:border-slate-300 dark:hover:border-white/[0.15] text-slate-700 dark:text-slate-200 rounded-xl text-[13px] font-semibold flex items-center gap-2 shadow-sm dark:shadow-none transition-all"
          >
            <LuDownload className="w-4 h-4 text-slate-500 dark:text-slate-400" />
            <span>Export</span>
          </Link>

          <button
            type="button"
            onClick={() => {
              setEditTx(null);
              setIsAddModalOpen(true);
            }}
            className="h-10 px-4 bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-100 text-white dark:text-slate-950 rounded-xl text-[13px] font-bold flex items-center gap-2 shadow-sm active:scale-[0.98] transition-all cursor-pointer"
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
            <span className="text-[11.5px] text-slate-400 dark:text-slate-500 font-medium">{surplus >= 0 ? 'Positive flow' : 'Deficit'}</span>
          </div>
          <div className="w-10 h-10 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-600 dark:text-amber-400 flex items-center justify-center">
            <LuWallet className="w-5 h-5" />
          </div>
        </div>

        <div className={`${CARD_SURFACE} p-5 flex items-center justify-between`}>
          <div>
            <span className="text-[11.5px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">Records</span>
            <div className="text-[24px] font-bold text-slate-900 dark:text-white font-tabular mt-1">
              {filteredTransactions.length}
            </div>
            <span className="text-[11.5px] text-slate-400 dark:text-slate-500 font-medium">Matching filter</span>
          </div>
          <div className="w-10 h-10 rounded-xl bg-indigo-500/10 border border-indigo-500/20 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
            <LuLayers className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Filter Bar */}
      <div className={`${CARD_SURFACE} p-4 space-y-3`}>
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
          <div className="md:col-span-5 relative">
            <LuSearch className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setCurrentPage(1);
              }}
              placeholder="Search merchant, category, note, or payment method..."
              className="w-full h-10 pl-10 pr-4 bg-slate-50 dark:bg-[#090B10] border border-slate-200 dark:border-white/[0.08] rounded-xl text-[13px] text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-amber-500 dark:focus:border-amber-400/50 transition-colors"
            />
          </div>

          <div className="md:col-span-3 flex items-center bg-slate-50 dark:bg-[#090B10] border border-slate-200 dark:border-white/[0.08] rounded-xl px-3 h-10">
            <LuCalendar className="w-4 h-4 text-amber-500 dark:text-amber-400 mr-2 shrink-0" />
            <select
              value={selectedYear}
              onChange={(e) => {
                setSelectedYear(e.target.value);
                setCurrentPage(1);
              }}
              className="w-full bg-transparent text-[13px] font-medium text-slate-700 dark:text-slate-200 outline-none cursor-pointer"
            >
              <option value="ALL" className="bg-white dark:bg-[#11151E]">All Years</option>
              {[currentYear, currentYear - 1, currentYear - 2].map((y) => (
                <option key={y} value={y} className="bg-white dark:bg-[#11151E]">Year {y}</option>
              ))}
            </select>
          </div>

          <div className="md:col-span-4 flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSortOrder((prev) => (prev === 'newest' ? 'oldest' : 'newest'))}
              className="flex-1 h-10 px-3.5 bg-slate-50 dark:bg-[#090B10] hover:bg-slate-100 dark:hover:bg-white/[0.05] border border-slate-200 dark:border-white/[0.08] rounded-xl text-[13px] font-medium text-slate-700 dark:text-slate-200 flex items-center justify-between transition-colors cursor-pointer"
            >
              <span>{sortOrder === 'newest' ? 'Newest First' : 'Oldest First'}</span>
              <LuArrowUpDown className="w-4 h-4 text-slate-400" />
            </button>
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setActiveTab('All');
                setSelectedYear('ALL');
                setSortOrder('newest');
                setCurrentPage(1);
              }}
              className="w-10 h-10 rounded-xl bg-slate-50 dark:bg-[#090B10] hover:bg-slate-100 dark:hover:bg-white/[0.05] border border-slate-200 dark:border-white/[0.08] text-slate-500 dark:text-slate-400 flex items-center justify-center transition-colors cursor-pointer"
              title="Reset Filters"
            >
              <LuRotateCcw className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="inline-flex items-center bg-slate-100 dark:bg-[#090B10] p-1 rounded-xl border border-slate-200/70 dark:border-white/[0.06]">
            {[
              { key: 'All', label: `All (${yearTransactions.length})` },
              { key: 'Income', label: `Income (${depositsCount})` },
              { key: 'Expenses', label: `Expenses (${debitsCount})` }
            ].map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => {
                  setActiveTab(tab.key);
                  setCurrentPage(1);
                }}
                className={`px-3.5 py-1.5 rounded-lg text-[12px] font-semibold transition-all cursor-pointer ${
                  activeTab === tab.key
                    ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-950 shadow-sm'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {selectedIds.size > 0 && (
            <span className="text-[12px] font-semibold text-amber-600 dark:text-amber-400">
              {selectedIds.size} selected on this page
            </span>
          )}
        </div>
      </div>

      {/* Table Card */}
      <div className={`${CARD_SURFACE} overflow-hidden`}>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 dark:bg-white/[0.02] border-b border-slate-200/70 dark:border-white/[0.06] text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
                <th className="w-12 px-4 py-3.5 text-center">
                  <input
                    type="checkbox"
                    className="rounded cursor-pointer accent-amber-500"
                    checked={paginatedTransactions.length > 0 && selectedIds.size === paginatedTransactions.length}
                    onChange={handleSelectAll}
                  />
                </th>
                <th className="px-4 py-3.5 font-semibold">Date</th>
                <th className="px-4 py-3.5 font-semibold">Merchant / Title</th>
                <th className="px-4 py-3.5 font-semibold">Category</th>
                <th className="px-4 py-3.5 font-semibold">Method</th>
                <th className="px-4 py-3.5 font-semibold text-right">Amount</th>
                <th className="px-4 py-3.5 font-semibold text-center w-24">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-white/[0.05] text-[13.5px]">
              {paginatedTransactions.length === 0 ? (
                <tr>
                  <td colSpan="7" className="py-16 text-center">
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
                  return (
                    <tr key={tx.id} className="hover:bg-slate-50 dark:hover:bg-white/[0.03] transition-colors group">
                      <td className="px-4 py-3.5 text-center">
                        <input
                          type="checkbox"
                          className="rounded cursor-pointer accent-amber-500"
                          checked={selectedIds.has(tx.id)}
                          onChange={() => handleSelectRow(tx.id)}
                        />
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap text-[12.5px] font-tabular text-slate-500 dark:text-slate-400">
                        {tx.date}
                        {tx.time ? <span className="text-slate-400 dark:text-slate-500"> • {tx.time}</span> : null}
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-3">
                          <div
                            className={`w-8 h-8 rounded-lg flex items-center justify-center text-[11px] font-bold shrink-0 border ${
                              isCredit
                                ? 'bg-emerald-50 dark:bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-200/70 dark:border-emerald-500/20'
                                : 'bg-slate-100 dark:bg-white/[0.05] text-slate-700 dark:text-slate-300 border-slate-200/70 dark:border-white/[0.08]'
                            }`}
                          >
                            {tx.purpose ? tx.purpose.substring(0, 2).toUpperCase() : 'TX'}
                          </div>
                          <div className="min-w-0">
                            <div className="font-semibold text-slate-900 dark:text-white truncate max-w-[220px]">
                              {tx.purpose || 'Transaction'}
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
                        <span className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-white/[0.05] text-slate-700 dark:text-slate-300 text-[11.5px] font-medium">
                          {tx.category || 'General'}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap text-[12.5px] text-slate-500 dark:text-slate-400">
                        {tx.payment_method || 'Bank'}
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap text-right font-tabular">
                        <div className={`font-bold ${isCredit ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-900 dark:text-white'}`}>
                          {isCredit ? '+' : '-'}₹{Number(tx.amount || 0).toLocaleString('en-IN')}
                        </div>
                        <div className="text-[11px] text-slate-400 dark:text-slate-500">
                          Bal ₹{Number(tx.runningBalance || 0).toLocaleString('en-IN')}
                        </div>
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap text-center">
                        <div className="flex items-center justify-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              setEditTx(tx);
                              setIsAddModalOpen(true);
                            }}
                            className="w-8 h-8 rounded-lg hover:bg-slate-200/70 dark:hover:bg-white/[0.08] text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white flex items-center justify-center transition-colors cursor-pointer"
                            title="Edit"
                          >
                            <LuPencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(tx.id)}
                            className="w-8 h-8 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-500/15 text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 flex items-center justify-center transition-colors cursor-pointer"
                            title="Delete"
                          >
                            <LuTrash2 className="w-3.5 h-3.5" />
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

      <QuickAddModal
        isOpen={isAddModalOpen}
        onClose={() => {
          setIsAddModalOpen(false);
          setEditTx(null);
        }}
        editTx={editTx}
      />
    </div>
  );
};

export default Transactions;
