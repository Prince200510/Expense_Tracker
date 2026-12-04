import React, { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { onValue } from 'firebase/database';
import { userDataRef, getCurrentUserProfile } from '../utils/userDb';
import {
  calculateAccountBalances,
  matchesBankAccount,
  parseTxDate
} from '../utils/analytics';
import { BANKS } from '../utils/banks';
import { useBankFilter } from '../contexts/BankFilterContext';
import {
  buildStatementData,
  exportStatementPDF,
  exportStatementExcel
} from '../utils/statementExport';
import {
  LuCrown,
  LuFileText,
  LuFileSpreadsheet,
  LuCalendar,
  LuFilter,
  LuLandmark,
  LuArrowLeftRight,
  LuReceipt,
  LuRotateCcw,
  LuCheckCircle2,
  LuArrowLeft,
  LuLoader2
} from 'react-icons/lu';

const CARD_SURFACE =
  'bg-white dark:bg-[#11151E] rounded-2xl border border-slate-200/80 dark:border-white/[0.08] shadow-sm dark:shadow-none transition-colors duration-200';

const MONTHS = [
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

const TYPE_OPTIONS = [
  { value: 'ALL', label: 'All Types' },
  { value: 'debit', label: 'Expenses Only' },
  { value: 'credit', label: 'Income Only' },
  { value: 'transfer', label: 'Transfers Only' }
];

const formatRupee = (val, { signed = false } = {}) => {
  const num = Number(val || 0);
  const formatted = Math.abs(num).toLocaleString('en-IN', {
    minimumFractionDigits: num % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2
  });
  if (num < 0) return `-₹${formatted}`;
  if (signed && num > 0) return `+₹${formatted}`;
  return `₹${formatted}`;
};

const Download_Transaction = () => {
  const currentYear = new Date().getFullYear();
  const { selectedBank, setSelectedBank } = useBankFilter();
  const [selectedYear, setSelectedYear] = useState(String(currentYear));
  const [selectedMonth, setSelectedMonth] = useState('ALL');
  const [selectedType, setSelectedType] = useState('ALL');
  const [historyData, setHistoryData] = useState([]);
  const [accountOffsets, setAccountOffsets] = useState({});
  const [balanceOffset, setBalanceOffset] = useState(0);
  const [message, setMessage] = useState('');
  const [downloadSuccess, setDownloadSuccess] = useState('');
  const [isExportingExcel, setIsExportingExcel] = useState(false);

  const userProfile = getCurrentUserProfile();
  const accountHolderName = userProfile.fullName || userProfile.username || 'Account Holder';

  useEffect(() => {
    const expenseDataRef = userDataRef('expense_data_history');
    const unsubscribe = onValue(expenseDataRef, (snapshot) => {
      if (snapshot.exists()) {
        const data = snapshot.val();
        const expenseList = Object.keys(data).map((key) => ({
          id: key,
          ...data[key]
        }));
        setHistoryData(expenseList.reverse());
      } else {
        setHistoryData([]);
      }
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
    () => calculateAccountBalances(historyData, accountOffsets),
    [historyData, accountOffsets]
  );

  const combinedBalance = useMemo(() => {
    const sum = Object.values(accountBalances).reduce((acc, v) => acc + (Number(v) || 0), 0);
    return Number((sum + (balanceOffset || 0)).toFixed(2));
  }, [accountBalances, balanceOffset]);

  const availableYears = useMemo(() => {
    const years = new Set([currentYear, currentYear - 1, currentYear - 2]);
    historyData.forEach((tx) => {
      if (tx.date) years.add(parseTxDate(tx.date).getFullYear());
    });
    return Array.from(years).sort((a, b) => b - a);
  }, [historyData, currentYear]);

  // Period + type filtered data for per-bank matching count badges
  const periodTypeFiltered = useMemo(() => {
    return historyData.filter((tx) => {
      if (selectedYear !== 'ALL') {
        if (!tx.date || parseTxDate(tx.date).getFullYear() !== Number(selectedYear)) return false;
      }
      if (selectedMonth !== 'ALL') {
        if (!tx.date || parseTxDate(tx.date).getMonth() !== Number(selectedMonth)) return false;
      }
      if (selectedType !== 'ALL' && tx.type !== selectedType) return false;
      return true;
    });
  }, [historyData, selectedYear, selectedMonth, selectedType]);

  const statement = useMemo(
    () =>
      buildStatementData({
        historyData,
        selectedBank,
        selectedYear,
        selectedMonth,
        selectedType,
        accountOffsets,
        balanceOffset
      }),
    [historyData, selectedBank, selectedYear, selectedMonth, selectedType, accountOffsets, balanceOffset]
  );

  const periodLabel = `${
    selectedMonth === 'ALL' ? 'All Months' : MONTHS.find((m) => m.value === selectedMonth)?.label
  } ${selectedYear === 'ALL' ? 'All Years' : selectedYear}`;

  const selectedTypeLabel =
    TYPE_OPTIONS.find((t) => t.value === selectedType)?.label || 'All Types';

  const fileSlug = `${
    statement.selectedBankObj ? statement.selectedBankObj.shortName.replace(/\s+/g, '_') : 'All_Accounts'
  }_${selectedYear}_${
    selectedMonth === 'ALL' ? 'all' : String(Number(selectedMonth) + 1).padStart(2, '0')
  }`;

  const refCode = `CL-${currentYear}-${String(new Date().getMonth() + 1).padStart(2, '0')}-${
    statement.selectedBankObj ? statement.selectedBankObj.id.slice(0, 4).toUpperCase() : 'ALL'
  }`;

  const flashSuccess = (text) => {
    setDownloadSuccess(text);
    setTimeout(() => setDownloadSuccess(''), 3400);
  };

  const handleDownloadPDF = () => {
    setMessage('');
    if (statement.ledgerRows.length === 0) {
      setMessage(`No transactions match ${statement.bankDisplayName} for ${periodLabel}.`);
      return;
    }
    try {
      exportStatementPDF({
        statement,
        userProfile,
        periodLabel,
        selectedTypeLabel,
        fileSlug
      });
      flashSuccess(`PDF statement saved as CrownLedger_${fileSlug}.pdf`);
    } catch (err) {
      console.error('PDF export failed:', err);
      setMessage('Could not generate PDF statement. Please try again.');
    }
  };

  const handleDownloadExcel = async () => {
    setMessage('');
    if (statement.ledgerRows.length === 0) {
      setMessage(`No transactions match ${statement.bankDisplayName} for ${periodLabel}.`);
      return;
    }
    setIsExportingExcel(true);
    try {
      await exportStatementExcel({
        statement,
        userProfile,
        periodLabel,
        selectedTypeLabel,
        fileSlug
      });
      flashSuccess(`Excel workbook (with live formulas & summary) saved as CrownLedger_${fileSlug}.xlsx`);
    } catch (err) {
      console.error('Excel export failed:', err);
      setMessage('Could not generate Excel workbook. Please try again.');
    } finally {
      setIsExportingExcel(false);
    }
  };

  const handleResetFilters = () => {
    setSelectedBank('ALL');
    setSelectedYear(String(currentYear));
    setSelectedMonth('ALL');
    setSelectedType('ALL');
    setMessage('');
  };

  const hasEntries = statement.ledgerRows.length > 0;
  const isFiltered =
    selectedBank !== 'ALL' ||
    selectedMonth !== 'ALL' ||
    selectedType !== 'ALL' ||
    selectedYear !== String(currentYear);

  return (
    <div className="w-full max-w-[1160px] mx-auto px-4 md:px-8 py-6 pb-24 md:pb-12 space-y-5">
      {/* Top Toolbar */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <Link
            to="/expense/main"
            className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-slate-500 dark:text-slate-400 hover:text-amber-600 dark:hover:text-amber-400 transition-colors mb-1.5"
          >
            <LuArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Overview</span>
          </Link>
          <h1 className="text-[23px] font-bold text-slate-900 dark:text-white tracking-tight leading-tight">
            Account Statements
          </h1>
          <p className="text-[13px] text-slate-500 dark:text-slate-400 mt-0.5">
            Select a bank account and period to preview and export print-ready PDF or formula-driven Excel statements
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleDownloadExcel}
            disabled={!hasEntries || isExportingExcel}
            className="h-10 px-4 rounded-xl bg-white dark:bg-[#11151E] hover:bg-slate-50 dark:hover:bg-white/[0.06] border border-slate-200 dark:border-white/[0.12] text-slate-800 dark:text-slate-100 text-[13px] font-bold inline-flex items-center gap-2 shadow-sm dark:shadow-none cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed transition-all"
          >
            {isExportingExcel ? (
              <LuLoader2 className="w-4 h-4 text-emerald-500 animate-spin" />
            ) : (
              <LuFileSpreadsheet className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            )}
            <span>{isExportingExcel ? 'Preparing Excel...' : 'Download Excel (.xlsx)'}</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadPDF}
            disabled={!hasEntries}
            className="h-10 px-5 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-amber-400 dark:hover:bg-amber-300 text-white dark:text-slate-950 text-[13px] font-bold inline-flex items-center gap-2 shadow-sm cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed transition-all"
          >
            <LuFileText className="w-4 h-4" />
            <span>Download PDF</span>
          </button>
        </div>
      </div>

      {/* Status banners */}
      {downloadSuccess && (
        <div className="px-4 py-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-emerald-700 dark:text-emerald-300 text-[13px] font-semibold flex items-center gap-2">
          <LuCheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
          <span>{downloadSuccess}</span>
        </div>
      )}
      {message && (
        <div className="px-4 py-2.5 rounded-xl bg-rose-500/10 border border-rose-500/25 text-rose-700 dark:text-rose-300 text-[13px] font-semibold">
          {message}
        </div>
      )}

      {/* Compact Bank Selector & Filter Controls */}
      <section className={`${CARD_SURFACE} p-4 space-y-3.5`}>
        {/* Selectable Bank Strip */}
        <div className="flex items-center gap-2 overflow-x-auto pb-0.5">
          <button
            type="button"
            onClick={() => {
              setSelectedBank('ALL');
              setMessage('');
            }}
            className={`inline-flex items-center gap-2.5 px-3.5 py-2 rounded-xl border text-left transition-all cursor-pointer shrink-0 ${
              selectedBank === 'ALL'
                ? 'bg-slate-900 dark:bg-amber-400/15 border-slate-900 dark:border-amber-400 text-white dark:text-amber-300'
                : 'bg-slate-50 dark:bg-[#0B0E15] border-slate-200/80 dark:border-white/[0.08] text-slate-700 dark:text-slate-300 hover:border-slate-300 dark:hover:border-white/[0.18]'
            }`}
          >
            <LuLandmark className="w-4 h-4 shrink-0 opacity-85" />
            <div className="leading-tight">
              <div className="text-[12.5px] font-bold">All Banks</div>
              <div className={`text-[11px] font-tabular ${selectedBank === 'ALL' ? 'text-slate-300 dark:text-amber-200/80' : 'text-slate-500 dark:text-slate-400'}`}>
                {formatRupee(combinedBalance)} · {periodTypeFiltered.length}
              </div>
            </div>
          </button>

          {BANKS.map((bank) => {
            const isSelected = selectedBank === bank.id;
            const bal = Number((accountBalances[bank.id] || 0).toFixed(2));
            const txCount = periodTypeFiltered.filter((tx) => matchesBankAccount(tx, bank.id)).length;
            return (
              <button
                key={bank.id}
                type="button"
                onClick={() => {
                  setSelectedBank(bank.id);
                  setMessage('');
                }}
                className={`inline-flex items-center gap-2.5 px-3 py-2 rounded-xl border text-left transition-all cursor-pointer shrink-0 ${
                  isSelected
                    ? 'bg-slate-900 dark:bg-amber-400/15 border-slate-900 dark:border-amber-400 text-white dark:text-amber-300'
                    : 'bg-slate-50 dark:bg-[#0B0E15] border-slate-200/80 dark:border-white/[0.08] text-slate-700 dark:text-slate-300 hover:border-slate-300 dark:hover:border-white/[0.18]'
                }`}
              >
                <span className="w-6 h-6 rounded-full bg-white border border-slate-200 dark:border-white/15 overflow-hidden shrink-0">
                  <img src={bank.icon} alt={bank.shortName} className="w-full h-full object-cover" />
                </span>
                <div className="leading-tight">
                  <div className="text-[12.5px] font-bold">{bank.shortName}</div>
                  <div className={`text-[11px] font-tabular ${isSelected ? 'text-slate-300 dark:text-amber-200/80' : 'text-slate-500 dark:text-slate-400'}`}>
                    {formatRupee(bal)} · {txCount}
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Period & Type Row */}
        <div className="pt-3 border-t border-slate-100 dark:border-white/[0.06] flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="inline-flex items-center h-9 px-3 bg-slate-50 dark:bg-[#0B0E15] border border-slate-200 dark:border-white/[0.09] rounded-xl">
              <LuCalendar className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 mr-2 shrink-0" />
              <select
                aria-label="Statement year"
                value={selectedYear}
                onChange={(e) => setSelectedYear(e.target.value)}
                className="bg-transparent text-[12.5px] font-semibold text-slate-800 dark:text-slate-100 outline-none cursor-pointer"
              >
                <option value="ALL" className="bg-white dark:bg-[#11151E]">All Years</option>
                {availableYears.map((y) => (
                  <option key={y} value={String(y)} className="bg-white dark:bg-[#11151E]">{y}</option>
                ))}
              </select>
            </div>

            <div className="inline-flex items-center h-9 px-3 bg-slate-50 dark:bg-[#0B0E15] border border-slate-200 dark:border-white/[0.09] rounded-xl">
              <select
                aria-label="Statement month"
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
                className="bg-transparent text-[12.5px] font-semibold text-slate-800 dark:text-slate-100 outline-none cursor-pointer"
              >
                {MONTHS.map((m) => (
                  <option key={m.value} value={m.value} className="bg-white dark:bg-[#11151E]">{m.label}</option>
                ))}
              </select>
            </div>

            <div className="inline-flex items-center h-9 px-3 bg-slate-50 dark:bg-[#0B0E15] border border-slate-200 dark:border-white/[0.09] rounded-xl">
              <LuFilter className="w-3.5 h-3.5 text-slate-400 mr-2 shrink-0" />
              <select
                aria-label="Transaction type"
                value={selectedType}
                onChange={(e) => setSelectedType(e.target.value)}
                className="bg-transparent text-[12.5px] font-semibold text-slate-800 dark:text-slate-100 outline-none cursor-pointer"
              >
                {TYPE_OPTIONS.map((t) => (
                  <option key={t.value} value={t.value} className="bg-white dark:bg-[#11151E]">{t.label}</option>
                ))}
              </select>
            </div>
          </div>

          {isFiltered && (
            <button
              type="button"
              onClick={handleResetFilters}
              className="h-9 px-3 rounded-xl text-[12px] font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.06] inline-flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <LuRotateCcw className="w-3.5 h-3.5" />
              <span>Reset filters</span>
            </button>
          )}
        </div>
      </section>

      {/* Editorial Statement Document Sheet Preview (mirrors PDF & Excel layout) */}
      <article
        aria-label="Account statement preview"
        className="bg-white dark:bg-[#10141D] rounded-2xl border border-slate-200 dark:border-white/[0.09] shadow-sm dark:shadow-none overflow-hidden"
      >
        {/* Subtle burnished-gold architectural top rule */}
        <div className="h-[3px] w-full bg-amber-600/85 dark:bg-amber-400/85" />

        {/* Statement Letterhead */}
        <div className="px-6 sm:px-8 pt-6 pb-5 border-b border-slate-200/80 dark:border-white/[0.08] flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-amber-500/10 dark:bg-amber-400/15 border border-amber-500/25 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
              <LuCrown className="w-5 h-5" />
            </div>
            <div>
              <div className="text-[19px] font-bold text-slate-900 dark:text-white tracking-tight leading-none">
                Crown<span className="text-amber-600 dark:text-amber-400">Ledger</span>
              </div>
              <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400 mt-1">
                Private Account Statement
              </div>
            </div>
          </div>

          <div className="text-left sm:text-right">
            <div className="text-[12.5px] font-bold uppercase tracking-wider text-slate-900 dark:text-white">
              Statement of Account
            </div>
            <div className="text-[12px] text-slate-500 dark:text-slate-400 mt-0.5 font-tabular">
              Ref: {refCode} · Currency: INR
            </div>
            <div className="text-[11.5px] text-slate-400 dark:text-slate-500 mt-0.5">
              Generated {new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}
            </div>
          </div>
        </div>

        {/* Two-Column Account Details + Tabular Accounting Summary */}
        <div className="px-6 sm:px-8 py-5 grid grid-cols-1 md:grid-cols-12 gap-6 border-b border-slate-200/80 dark:border-white/[0.08]">
          {/* Left: Account Info */}
          <div className="md:col-span-6 space-y-3">
            <div className="text-[10.5px] font-bold uppercase tracking-[0.12em] text-slate-400 dark:text-slate-500">
              Account Details
            </div>
            <div className="flex items-center gap-2.5">
              {statement.selectedBankObj ? (
                <span className="w-7 h-7 rounded-full bg-white border border-slate-200 dark:border-white/15 overflow-hidden shrink-0">
                  <img
                    src={statement.selectedBankObj.icon}
                    alt={statement.selectedBankObj.shortName}
                    className="w-full h-full object-cover"
                  />
                </span>
              ) : (
                <span className="w-7 h-7 rounded-full bg-slate-100 dark:bg-white/[0.07] text-slate-600 dark:text-slate-300 flex items-center justify-center shrink-0">
                  <LuLandmark className="w-3.5 h-3.5" />
                </span>
              )}
              <h2 className="text-[17px] font-bold text-slate-900 dark:text-white">
                {statement.bankDisplayName}
              </h2>
            </div>

            <dl className="grid grid-cols-[120px_1fr] gap-y-1.5 text-[12.5px]">
              <dt className="text-slate-500 dark:text-slate-400">Account Holder</dt>
              <dd className="font-semibold text-slate-900 dark:text-slate-100">{accountHolderName}</dd>

              <dt className="text-slate-500 dark:text-slate-400">Statement Period</dt>
              <dd className="font-semibold text-slate-900 dark:text-slate-100">{periodLabel}</dd>

              <dt className="text-slate-500 dark:text-slate-400">Scope</dt>
              <dd className="font-semibold text-slate-900 dark:text-slate-100">{selectedTypeLabel}</dd>

              {userProfile.email && (
                <>
                  <dt className="text-slate-500 dark:text-slate-400">Email</dt>
                  <dd className="font-medium text-slate-700 dark:text-slate-300 truncate">{userProfile.email}</dd>
                </>
              )}
              {userProfile.phone && (
                <>
                  <dt className="text-slate-500 dark:text-slate-400">Contact</dt>
                  <dd className="font-medium text-slate-700 dark:text-slate-300">{userProfile.phone}</dd>
                </>
              )}
            </dl>
          </div>

          {/* Right: Accounting Balance Summary Ledger */}
          <div className="md:col-span-6 bg-slate-50/80 dark:bg-[#0B0E15] border border-slate-200/80 dark:border-white/[0.07] border-l-[3px] border-l-amber-600 dark:border-l-amber-400 rounded-xl p-4">
            <div className="text-[10.5px] font-bold uppercase tracking-[0.12em] text-slate-500 dark:text-slate-400 mb-2.5">
              Accounting Summary
            </div>
            <div className="space-y-1.5 text-[13px]">
              <div className="flex items-center justify-between">
                <span className="text-slate-600 dark:text-slate-300">Opening Balance</span>
                <span className="font-semibold font-tabular text-slate-800 dark:text-slate-200">
                  {formatRupee(statement.openingBalance)}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-600 dark:text-slate-300">
                  Total Credits ({statement.creditCount})
                </span>
                <span className="font-semibold font-tabular text-emerald-600 dark:text-emerald-400">
                  {formatRupee(statement.totalCredits, { signed: true })}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-600 dark:text-slate-300">
                  Total Debits ({statement.debitCount})
                </span>
                <span className="font-semibold font-tabular text-rose-600 dark:text-rose-400">
                  {statement.totalDebits > 0 ? `-${formatRupee(statement.totalDebits)}` : '₹0'}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-600 dark:text-slate-300">Net Period Movement</span>
                <span
                  className={`font-semibold font-tabular ${
                    statement.netMovement >= 0
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-rose-600 dark:text-rose-400'
                  }`}
                >
                  {formatRupee(statement.netMovement, { signed: true })}
                </span>
              </div>
              <div className="pt-2 mt-2 border-t border-slate-200 dark:border-white/[0.1] flex items-center justify-between">
                <span className="text-[13.5px] font-bold text-slate-900 dark:text-white">
                  Closing Balance
                </span>
                <span className="text-[16px] font-bold font-tabular text-slate-900 dark:text-white">
                  {formatRupee(statement.closingBalance)}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Chronological Accounting Ledger Table */}
        <div className="px-6 sm:px-8 pt-4 pb-2 flex items-center justify-between gap-2">
          <h3 className="text-[12px] font-bold uppercase tracking-[0.1em] text-slate-700 dark:text-slate-200">
            Transaction Ledger ({statement.ledgerRows.length}{' '}
            {statement.ledgerRows.length === 1 ? 'entry' : 'entries'})
          </h3>
          <span className="text-[11.5px] text-slate-500 dark:text-slate-400">
            Chronological order · Debit / Credit / Running Balance
          </span>
        </div>

        {hasEntries ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-900 dark:bg-[#0B0E15] text-white dark:text-slate-200 text-[11px] uppercase tracking-wider font-bold border-y border-slate-900 dark:border-white/[0.1]">
                  <th className="py-3 pl-6 sm:pl-8 pr-3 whitespace-nowrap">Date</th>
                  <th className="py-3 px-3">Particulars</th>
                  <th className="py-3 px-3">Category &amp; Mode</th>
                  <th className="py-3 px-3 text-right whitespace-nowrap">Debit (Dr)</th>
                  <th className="py-3 px-3 text-right whitespace-nowrap">Credit (Cr)</th>
                  <th className="py-3 pl-3 pr-6 sm:pr-8 text-right whitespace-nowrap">Balance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-white/[0.06] text-[13px]">
                {statement.openingBalance !== 0 && (
                  <tr className="bg-slate-50/70 dark:bg-white/[0.02] italic text-slate-500 dark:text-slate-400">
                    <td className="py-2.5 pl-6 sm:pl-8 pr-3">—</td>
                    <td className="py-2.5 px-3 font-medium">Opening Balance Brought Forward</td>
                    <td className="py-2.5 px-3 text-[12px]">Balance B/F</td>
                    <td className="py-2.5 px-3 text-right">—</td>
                    <td className="py-2.5 px-3 text-right">—</td>
                    <td className="py-2.5 pl-3 pr-6 sm:pr-8 text-right font-bold font-tabular text-slate-700 dark:text-slate-200">
                      {formatRupee(statement.openingBalance)}
                    </td>
                  </tr>
                )}

                {statement.ledgerRows.map((row) => (
                  <tr
                    key={row.id}
                    className="hover:bg-slate-50/80 dark:hover:bg-white/[0.02] transition-colors"
                  >
                    <td className="py-3 pl-6 sm:pl-8 pr-3 whitespace-nowrap align-top">
                      <div className="font-semibold text-slate-800 dark:text-slate-200 font-tabular">
                        {row.date}
                      </div>
                      {row.time && (
                        <div className="text-[11px] text-slate-400 dark:text-slate-500">{row.time}</div>
                      )}
                    </td>

                    <td className="py-3 px-3 max-w-[260px] align-top">
                      <div className="font-semibold text-slate-900 dark:text-white leading-snug">
                        {row.particulars}
                      </div>
                      {row.note && (
                        <div className="text-[11.5px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                          {row.note}
                        </div>
                      )}
                    </td>

                    <td className="py-3 px-3 align-top">
                      {row.isTransfer ? (
                        <span className="inline-flex items-center gap-1 text-[12px] font-medium text-sky-600 dark:text-sky-400">
                          <LuArrowLeftRight className="w-3.5 h-3.5 shrink-0" />
                          <span>Transfer · {row.accountLabel}</span>
                        </span>
                      ) : (
                        <div className="text-[12.5px] text-slate-600 dark:text-slate-300">
                          <span className="font-medium text-slate-700 dark:text-slate-200">{row.category}</span>
                          <span className="text-slate-400 dark:text-slate-500">
                            {' '}· {row.method}
                            {selectedBank === 'ALL' ? ` (${row.accountLabel})` : ''}
                          </span>
                        </div>
                      )}
                    </td>

                    <td className="py-3 px-3 text-right whitespace-nowrap font-tabular align-top">
                      {row.debit > 0 ? (
                        <span className="font-bold text-rose-600 dark:text-rose-400">
                          {formatRupee(row.debit)}
                        </span>
                      ) : (
                        <span className="text-slate-300 dark:text-slate-600">—</span>
                      )}
                    </td>

                    <td className="py-3 px-3 text-right whitespace-nowrap font-tabular align-top">
                      {row.credit > 0 ? (
                        <span className="font-bold text-emerald-600 dark:text-emerald-400">
                          {formatRupee(row.credit)}
                        </span>
                      ) : (
                        <span className="text-slate-300 dark:text-slate-600">—</span>
                      )}
                    </td>

                    <td className="py-3 pl-3 pr-6 sm:pr-8 text-right whitespace-nowrap font-bold font-tabular text-slate-900 dark:text-white align-top">
                      {formatRupee(row.runningBalance)}
                    </td>
                  </tr>
                ))}
              </tbody>

              {/* Accounting Totals Row */}
              <tfoot>
                <tr className="bg-slate-100/90 dark:bg-white/[0.04] border-t-2 border-slate-300 dark:border-white/[0.15] border-b border-slate-200 dark:border-white/[0.08] text-[13px] font-bold">
                  <td colSpan={3} className="py-3.5 pl-6 sm:pl-8 pr-3 text-right uppercase tracking-wider text-[11.5px] text-slate-600 dark:text-slate-300">
                    Totals ({statement.ledgerRows.length} entries)
                  </td>
                  <td className="py-3.5 px-3 text-right font-tabular text-rose-600 dark:text-rose-400 whitespace-nowrap">
                    {formatRupee(statement.totalDebits)}
                  </td>
                  <td className="py-3.5 px-3 text-right font-tabular text-emerald-600 dark:text-emerald-400 whitespace-nowrap">
                    {formatRupee(statement.totalCredits)}
                  </td>
                  <td className="py-3.5 pl-3 pr-6 sm:pr-8 text-right font-tabular text-slate-900 dark:text-white whitespace-nowrap">
                    {formatRupee(statement.closingBalance)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        ) : (
          <div className="py-14 px-6 flex flex-col items-center justify-center text-center border-t border-slate-100 dark:border-white/[0.06]">
            <div className="w-11 h-11 rounded-2xl bg-slate-100 dark:bg-white/[0.05] text-slate-400 flex items-center justify-center mb-3">
              <LuReceipt className="w-5 h-5" />
            </div>
            <p className="text-[14.5px] font-bold text-slate-800 dark:text-slate-100">
              No transactions for {statement.bankDisplayName} in {periodLabel}
            </p>
            <p className="text-[12.5px] text-slate-500 dark:text-slate-400 mt-1">
              Switch bank account or change the period filter to view statement entries.
            </p>
            {isFiltered && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="mt-3.5 h-9 px-4 rounded-xl bg-amber-500/15 hover:bg-amber-500/20 text-amber-600 dark:text-amber-400 text-[12.5px] font-bold cursor-pointer transition-colors"
              >
                Reset filters
              </button>
            )}
          </div>
        )}

        {/* Bottom Reconciliation: Category Breakdown + Pre-Built Calculations Preview */}
        {hasEntries && (
          <div className="px-6 sm:px-8 py-6 grid grid-cols-1 md:grid-cols-2 gap-6 bg-slate-50/50 dark:bg-[#0B0E15]/60 border-t border-slate-200/70 dark:border-white/[0.07]">
            {/* Category Breakdown */}
            <div>
              <h4 className="text-[11px] font-bold uppercase tracking-[0.12em] text-slate-500 dark:text-slate-400 mb-3">
                Expense Breakdown by Category
              </h4>
              {statement.categoryBreakdown.length > 0 ? (
                <div className="space-y-2.5">
                  {statement.categoryBreakdown.slice(0, 6).map((cat) => (
                    <div key={cat.category} className="space-y-1">
                      <div className="flex items-center justify-between text-[12.5px]">
                        <span className="font-medium text-slate-700 dark:text-slate-200">
                          {cat.category}{' '}
                          <span className="text-[11px] text-slate-400">({cat.count})</span>
                        </span>
                        <span className="font-bold font-tabular text-slate-900 dark:text-white">
                          {formatRupee(cat.amount)}{' '}
                          <span className="text-[11.5px] font-normal text-slate-500">({cat.sharePct}%)</span>
                        </span>
                      </div>
                      <div className="w-full h-1.5 bg-slate-200/80 dark:bg-white/[0.07] rounded-full overflow-hidden">
                        <div
                          className="h-full rounded-full bg-amber-600 dark:bg-amber-400"
                          style={{ width: `${Math.min(cat.sharePct, 100)}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-[12.5px] text-slate-500 dark:text-slate-400">
                  No debit expenses in this selection.
                </p>
              )}
            </div>

            {/* Pre-Built Calculations Summary (included as live formulas in Excel!) */}
            <div>
              <h4 className="text-[11px] font-bold uppercase tracking-[0.12em] text-slate-500 dark:text-slate-400 mb-3">
                Pre-Calculated Statement Metrics (Live Formulas in Excel)
              </h4>
              <div className="divide-y divide-slate-200/70 dark:divide-white/[0.06] border border-slate-200/80 dark:border-white/[0.07] rounded-xl bg-white dark:bg-[#11151E] text-[12.5px]">
                <div className="px-3.5 py-2 flex justify-between">
                  <span className="text-slate-500 dark:text-slate-400">Average Debit Expense</span>
                  <span className="font-bold font-tabular text-slate-900 dark:text-white">
                    {formatRupee(statement.averageDebit)}
                  </span>
                </div>
                <div className="px-3.5 py-2 flex justify-between">
                  <span className="text-slate-500 dark:text-slate-400">Highest Single Debit</span>
                  <span className="font-bold font-tabular text-rose-600 dark:text-rose-400">
                    {formatRupee(statement.largestDebit)}
                  </span>
                </div>
                <div className="px-3.5 py-2 flex justify-between">
                  <span className="text-slate-500 dark:text-slate-400">Highest Single Credit</span>
                  <span className="font-bold font-tabular text-emerald-600 dark:text-emerald-400">
                    {formatRupee(statement.largestCredit)}
                  </span>
                </div>
                <div className="px-3.5 py-2 flex justify-between">
                  <span className="text-slate-500 dark:text-slate-400">Savings Rate</span>
                  <span className="font-bold font-tabular text-amber-600 dark:text-amber-400">
                    {statement.savingsRate}%
                  </span>
                </div>
                <div className="px-3.5 py-2 flex justify-between">
                  <span className="text-slate-500 dark:text-slate-400">Live Account Balance</span>
                  <span className="font-bold font-tabular text-slate-900 dark:text-white">
                    {formatRupee(statement.liveCurrentBalance)}
                  </span>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Quiet Document Footer */}
        <div className="px-6 sm:px-8 py-3.5 border-t border-slate-200/80 dark:border-white/[0.07] flex flex-wrap items-center justify-between gap-2 text-[11.5px] text-slate-500 dark:text-slate-400">
          <span>
            Export files:{' '}
            <code className="font-mono text-slate-700 dark:text-slate-300">
              CrownLedger_{fileSlug}.pdf
            </code>{' '}
            &amp;{' '}
            <code className="font-mono text-slate-700 dark:text-slate-300">
              CrownLedger_{fileSlug}.xlsx
            </code>
          </span>
          <span>Computer-generated statement · Excel includes live SUM / AVG / MAX formulas</span>
        </div>
      </article>
    </div>
  );
};

export default Download_Transaction;
