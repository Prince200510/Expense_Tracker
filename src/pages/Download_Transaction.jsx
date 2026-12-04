import React, { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { onValue } from 'firebase/database';
import { userDataRef, getCurrentUserProfile } from '../utils/userDb';
import {
  calculateAccountBalances,
  matchesBankAccount,
  parseTxDate
} from '../utils/analytics';
import { BANKS, getBankById } from '../utils/banks';
import jsPDF from 'jspdf';
import 'jspdf-autotable';
import {
  LuCrown,
  LuFileText,
  LuFileSpreadsheet,
  LuCalendar,
  LuFilter,
  LuLandmark,
  LuArrowDownLeft,
  LuArrowUpRight,
  LuArrowLeftRight,
  LuWallet,
  LuReceipt,
  LuRotateCcw,
  LuCheckCircle2,
  LuArrowLeft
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
  { value: 'debit', label: 'Expenses' },
  { value: 'credit', label: 'Income' },
  { value: 'transfer', label: 'Transfers' }
];

const Download_Transaction = () => {
  const currentYear = new Date().getFullYear();
  const [selectedBank, setSelectedBank] = useState('ALL');
  const [selectedYear, setSelectedYear] = useState(String(currentYear));
  const [selectedMonth, setSelectedMonth] = useState('ALL');
  const [selectedType, setSelectedType] = useState('ALL');
  const [historyData, setHistoryData] = useState([]);
  const [accountOffsets, setAccountOffsets] = useState({});
  const [balanceOffset, setBalanceOffset] = useState(0);
  const [message, setMessage] = useState('');
  const [downloadSuccess, setDownloadSuccess] = useState('');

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

  // Period + type filtered data (used to show per-bank matching counts on bank cards)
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

  const filteredData = useMemo(() => {
    if (selectedBank === 'ALL') return periodTypeFiltered;
    return periodTypeFiltered.filter((tx) => matchesBankAccount(tx, selectedBank));
  }, [periodTypeFiltered, selectedBank]);

  const selectedBankObj = selectedBank !== 'ALL' ? getBankById(selectedBank) : null;
  const activeAccountBalance = selectedBankObj
    ? Number((accountBalances[selectedBankObj.id] || 0).toFixed(2))
    : combinedBalance;

  const totalIn = useMemo(
    () => filteredData.filter((t) => t.type === 'credit').reduce((s, t) => s + Number(t.amount || 0), 0),
    [filteredData]
  );
  const totalOut = useMemo(
    () => filteredData.filter((t) => t.type === 'debit').reduce((s, t) => s + Number(t.amount || 0), 0),
    [filteredData]
  );
  const totalTransfers = useMemo(
    () => filteredData.filter((t) => t.type === 'transfer').reduce((s, t) => s + Number(t.amount || 0), 0),
    [filteredData]
  );
  const netPeriodFlow = Number((totalIn - totalOut).toFixed(2));

  const periodLabel = `${
    selectedMonth === 'ALL' ? 'All Months' : MONTHS.find((m) => m.value === selectedMonth)?.label
  } ${selectedYear === 'ALL' ? 'All Years' : selectedYear}`;

  const bankScopeLabel = selectedBankObj
    ? `${selectedBankObj.name} (${selectedBankObj.shortName})`
    : 'All Linked Accounts';

  const fileSlug = `${selectedBankObj ? selectedBankObj.shortName.replace(/\s+/g, '_') : 'All_Accounts'}_${selectedYear}_${
    selectedMonth === 'ALL' ? 'all' : String(Number(selectedMonth) + 1).padStart(2, '0')
  }`;

  const flashSuccess = (text) => {
    setDownloadSuccess(text);
    setTimeout(() => setDownloadSuccess(''), 3200);
  };

  const downloadPDF = () => {
    setMessage('');
    if (filteredData.length === 0) {
      setMessage(`No transactions match ${selectedBankObj ? selectedBankObj.shortName : 'the selected filters'}.`);
      return;
    }

    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();

    // Dark navy executive header banner
    doc.setFillColor(11, 17, 32);
    doc.rect(0, 0, pageWidth, 38, 'F');
    // Champagne gold accent stripe
    doc.setFillColor(245, 158, 11);
    doc.rect(0, 38, pageWidth, 1.5, 'F');

    // Brand title
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(17);
    doc.setTextColor(255, 255, 255);
    doc.text('CrownLedger', 14, 15);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(245, 158, 11);
    doc.text('OFFICIAL ACCOUNT STATEMENT', 14, 21.5);

    // Right side metadata inside banner
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(255, 255, 255);
    doc.text(bankScopeLabel, pageWidth - 14, 14, { align: 'right' });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(203, 213, 225);
    doc.text(`Period: ${periodLabel}`, pageWidth - 14, 20.5, { align: 'right' });
    doc.text(`Generated: ${new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}`, pageWidth - 14, 26.5, { align: 'right' });

    // Holder line in banner bottom
    const holderMeta = [
      `Account Holder: ${accountHolderName}`,
      userProfile.email ? `Email: ${userProfile.email}` : null,
      userProfile.phone ? `Contact: ${userProfile.phone}` : null
    ]
      .filter(Boolean)
      .join('   |   ');
    doc.setFontSize(8);
    doc.setTextColor(148, 163, 184);
    doc.text(holderMeta, 14, 32.5);

    // 4-Box Summary Strip
    const boxY = 45;
    const boxH = 17;
    const gap = 3;
    const boxW = (pageWidth - 28 - gap * 3) / 4;
    const summaryBoxes = [
      {
        label: 'ENTRIES',
        value: `${filteredData.length} txns`,
        color: [15, 23, 42]
      },
      {
        label: 'TOTAL CREDITS',
        value: `+Rs. ${totalIn.toLocaleString('en-IN')}`,
        color: [5, 150, 105]
      },
      {
        label: 'TOTAL DEBITS',
        value: `-Rs. ${totalOut.toLocaleString('en-IN')}`,
        color: [225, 29, 72]
      },
      {
        label: selectedBankObj ? `${selectedBankObj.shortName.toUpperCase()} BALANCE` : 'ALL ACCOUNTS BAL.',
        value: `Rs. ${activeAccountBalance.toLocaleString('en-IN')}`,
        color: [180, 83, 9]
      }
    ];

    summaryBoxes.forEach((box, idx) => {
      const x = 14 + idx * (boxW + gap);
      doc.setFillColor(248, 250, 252);
      doc.setDrawColor(226, 232, 240);
      doc.roundedRect(x, boxY, boxW, boxH, 2.5, 2.5, 'FD');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.8);
      doc.setTextColor(100, 116, 139);
      doc.text(box.label, x + 3, boxY + 5.8);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      doc.setTextColor(box.color[0], box.color[1], box.color[2]);
      doc.text(box.value, x + 3, boxY + 13);
    });

    // Transaction Ledger Table
    doc.autoTable({
      head: [['Date', 'Merchant / Title', 'Category', 'Bank / Method', 'Type', 'Amount (INR)']],
      body: filteredData.map((tx) => {
        const bank = getBankById(tx.bank_id);
        const fromBank = tx.type === 'transfer' ? getBankById(tx.from_account_id || tx.bank_id) : null;
        const toBank = tx.type === 'transfer' ? getBankById(tx.to_account_id) : null;
        const accountStr =
          tx.type === 'transfer'
            ? `${fromBank?.shortName || 'From'} -> ${toBank?.shortName || 'To'}`
            : `${bank ? bank.shortName + ' · ' : ''}${tx.payment_method || 'Bank'}`;

        const sign = tx.type === 'credit' ? '+' : tx.type === 'transfer' ? '' : '-';
        return [
          tx.date || '-',
          tx.purpose || '-',
          tx.type === 'transfer' ? 'Transfer' : tx.category || 'General',
          accountStr,
          (tx.type || 'debit').toUpperCase(),
          `${sign}Rs. ${Number(tx.amount || 0).toLocaleString('en-IN')}`
        ];
      }),
      startY: boxY + boxH + 7,
      margin: { left: 14, right: 14, bottom: 18 },
      styles: {
        fontSize: 8.3,
        cellPadding: 3,
        textColor: [30, 41, 59],
        lineColor: [226, 232, 240],
        lineWidth: 0.15
      },
      headStyles: {
        fillColor: [15, 23, 42],
        textColor: [255, 255, 255],
        fontStyle: 'bold',
        fontSize: 8.2
      },
      alternateRowStyles: {
        fillColor: [248, 250, 252]
      },
      columnStyles: {
        0: { cellWidth: 22 },
        4: { cellWidth: 19, halign: 'center' },
        5: { cellWidth: 30, halign: 'right', fontStyle: 'bold' }
      },
      didParseCell: (data) => {
        if (data.section === 'body' && data.column.index === 5) {
          const tx = filteredData[data.row.index];
          if (tx.type === 'credit') data.cell.styles.textColor = [5, 150, 105];
          else if (tx.type === 'transfer') data.cell.styles.textColor = [2, 132, 199];
          else data.cell.styles.textColor = [225, 29, 72];
        }
      },
      didDrawPage: () => {
        const pageCount = doc.internal.getNumberOfPages();
        const currentPage = doc.internal.getCurrentPageInfo().pageNumber;
        doc.setFontSize(7.5);
        doc.setTextColor(148, 163, 184);
        doc.text(
          `CrownLedger Private Wealth · ${bankScopeLabel} · ${periodLabel}`,
          14,
          pageHeight - 8
        );
        doc.text(`Page ${currentPage} of ${pageCount}`, pageWidth - 14, pageHeight - 8, {
          align: 'right'
        });
      }
    });

    doc.save(`CrownLedger_${fileSlug}.pdf`);
    flashSuccess(`Downloaded CrownLedger_${fileSlug}.pdf`);
  };

  const downloadCSV = () => {
    setMessage('');
    if (filteredData.length === 0) {
      setMessage(`No transactions match ${selectedBankObj ? selectedBankObj.shortName : 'the selected filters'}.`);
      return;
    }

    const headers = [
      'Date',
      'Time',
      'Title',
      'Category',
      'Bank / Account',
      'To Account',
      'Payment Method',
      'Type',
      'Amount (INR)',
      'Note'
    ];
    const rows = filteredData.map((tx) => [
      tx.date || '',
      tx.time || '',
      `"${(tx.purpose || '').replace(/"/g, '""')}"`,
      tx.type === 'transfer' ? 'Transfer' : tx.category || 'General',
      getBankById(tx.from_account_id || tx.bank_id)?.shortName || 'Indian Bank',
      tx.type === 'transfer' ? getBankById(tx.to_account_id)?.shortName || '' : '',
      tx.payment_method || '',
      tx.type || 'debit',
      tx.amount || 0,
      `"${(tx.description || '').replace(/"/g, '""')}"`
    ]);

    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `CrownLedger_${fileSlug}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    flashSuccess(`Downloaded CrownLedger_${fileSlug}.csv`);
  };

  const handleResetFilters = () => {
    setSelectedBank('ALL');
    setSelectedYear(String(currentYear));
    setSelectedMonth('ALL');
    setSelectedType('ALL');
    setMessage('');
  };

  const previewRows = filteredData.slice(0, 25);

  return (
    <div className="w-full max-w-[1200px] mx-auto px-4 md:px-8 py-6 pb-24 md:pb-10 space-y-6">
      {/* Top Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <Link
            to="/expense/main"
            className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-slate-500 dark:text-slate-400 hover:text-amber-600 dark:hover:text-amber-400 transition-colors mb-1"
          >
            <LuArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Overview</span>
          </Link>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-amber-500/10 dark:bg-amber-400/15 border border-amber-500/25 dark:border-amber-400/30 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
              <LuCrown className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-[23px] font-bold text-slate-900 dark:text-white tracking-tight leading-tight">
                Account Statements
              </h1>
              <p className="text-[13px] text-slate-500 dark:text-slate-400 mt-0.5">
                Choose a specific bank or all accounts to preview and export crisp PDF or CSV statements
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={downloadCSV}
            disabled={filteredData.length === 0}
            className="h-10 px-4 rounded-xl bg-white dark:bg-[#11151E] hover:bg-slate-50 dark:hover:bg-white/[0.06] border border-slate-200 dark:border-white/[0.1] text-slate-800 dark:text-slate-100 text-[13px] font-bold inline-flex items-center gap-2 shadow-sm dark:shadow-none cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed transition-all"
          >
            <LuFileSpreadsheet className="w-4 h-4 text-emerald-500" />
            <span>Export CSV</span>
          </button>

          <button
            type="button"
            onClick={downloadPDF}
            disabled={filteredData.length === 0}
            className="h-10 px-5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-[13px] font-bold inline-flex items-center gap-2 shadow-[0_6px_20px_rgba(245,158,11,0.22)] active:scale-[0.98] cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed transition-all"
          >
            <LuFileText className="w-4 h-4" />
            <span>Download PDF</span>
          </button>
        </div>
      </div>

      {/* Download confirmation / error toast banner */}
      {downloadSuccess && (
        <div className="px-4 py-3 rounded-2xl bg-emerald-500/10 border border-emerald-500/25 text-emerald-700 dark:text-emerald-300 text-[13px] font-semibold flex items-center gap-2">
          <LuCheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
          <span>{downloadSuccess}</span>
        </div>
      )}
      {message && (
        <div className="px-4 py-3 rounded-2xl bg-rose-500/10 border border-rose-500/25 text-rose-700 dark:text-rose-300 text-[13px] font-semibold">
          {message}
        </div>
      )}

      {/* Step 1: Select Bank Account */}
      <section className={`${CARD_SURFACE} p-5 space-y-4`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-[14.5px] font-bold text-slate-900 dark:text-white">
              1. Choose Bank Account
            </h2>
            <p className="text-[12px] text-slate-500 dark:text-slate-400">
              Download a combined statement or isolate a single bank (SBI, Indian Bank, IPPB, DOP, Wallet, Card)
            </p>
          </div>
          {(selectedBank !== 'ALL' || selectedMonth !== 'ALL' || selectedType !== 'ALL' || selectedYear !== String(currentYear)) && (
            <button
              type="button"
              onClick={handleResetFilters}
              className="h-8 px-3 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-white/[0.06] dark:hover:bg-white/[0.12] text-slate-600 dark:text-slate-300 text-[12px] font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <LuRotateCcw className="w-3.5 h-3.5" />
              <span>Reset</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-7 gap-2.5">
          {/* All Accounts Card */}
          <button
            type="button"
            onClick={() => {
              setSelectedBank('ALL');
              setMessage('');
            }}
            className={`p-3 rounded-2xl border text-left transition-all cursor-pointer flex flex-col justify-between gap-2.5 ${
              selectedBank === 'ALL'
                ? 'bg-amber-500/10 dark:bg-amber-400/10 border-amber-500 dark:border-amber-400 shadow-sm'
                : 'bg-slate-50/70 dark:bg-[#0B0E15] border-slate-200/80 dark:border-white/[0.07] hover:border-slate-300 dark:hover:border-white/[0.16]'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span
                className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${
                  selectedBank === 'ALL'
                    ? 'bg-amber-500/20 text-amber-600 dark:text-amber-400'
                    : 'bg-white dark:bg-white/[0.06] text-slate-500 dark:text-slate-300 border border-slate-200/70 dark:border-white/10'
                }`}
              >
                <LuLandmark className="w-4 h-4" />
              </span>
              <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 font-tabular">
                {periodTypeFiltered.length} txns
              </span>
            </div>
            <div className="min-w-0">
              <div
                className={`text-[12.5px] font-bold truncate ${
                  selectedBank === 'ALL' ? 'text-amber-700 dark:text-amber-300' : 'text-slate-900 dark:text-white'
                }`}
              >
                All Banks
              </div>
              <div className="text-[12px] font-bold font-tabular text-slate-700 dark:text-slate-200 mt-0.5 truncate">
                ₹{combinedBalance.toLocaleString('en-IN')}
              </div>
            </div>
          </button>

          {/* Individual Bank Cards */}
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
                className={`p-3 rounded-2xl border text-left transition-all cursor-pointer flex flex-col justify-between gap-2.5 ${
                  isSelected
                    ? 'bg-amber-500/10 dark:bg-amber-400/10 border-amber-500 dark:border-amber-400 shadow-sm'
                    : 'bg-slate-50/70 dark:bg-[#0B0E15] border-slate-200/80 dark:border-white/[0.07] hover:border-slate-300 dark:hover:border-white/[0.16]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="w-8 h-8 rounded-full bg-white border border-slate-200/80 dark:border-white/15 overflow-hidden shrink-0 shadow-sm">
                    <img src={bank.icon} alt={bank.shortName} className="w-full h-full object-cover" />
                  </span>
                  <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 font-tabular">
                    {txCount} {txCount === 1 ? 'txn' : 'txns'}
                  </span>
                </div>
                <div className="min-w-0">
                  <div
                    className={`text-[12.5px] font-bold truncate ${
                      isSelected ? 'text-amber-700 dark:text-amber-300' : 'text-slate-900 dark:text-white'
                    }`}
                  >
                    {bank.shortName}
                  </div>
                  <div
                    className={`text-[12px] font-bold font-tabular mt-0.5 truncate ${
                      bal < 0 ? 'text-rose-600 dark:text-rose-400' : 'text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    ₹{bal.toLocaleString('en-IN')}
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Step 2: Period & Type Controls */}
        <div className="pt-3 border-t border-slate-100 dark:border-white/[0.07] grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
          <div className="md:col-span-3">
            <label className="text-[11px] uppercase tracking-wider font-bold text-slate-500 dark:text-slate-400 block mb-1.5">
              Year
            </label>
            <div className="flex items-center h-10 px-3 bg-slate-50 dark:bg-[#090B10] border border-slate-200 dark:border-white/[0.09] rounded-xl">
              <LuCalendar className="w-4 h-4 text-amber-500 dark:text-amber-400 mr-2 shrink-0" />
              <select
                value={selectedYear}
                onChange={(e) => setSelectedYear(e.target.value)}
                className="w-full bg-transparent text-[13px] font-semibold text-slate-800 dark:text-white outline-none cursor-pointer"
              >
                <option value="ALL" className="bg-white dark:bg-[#11151E]">All Years</option>
                {availableYears.map((y) => (
                  <option key={y} value={String(y)} className="bg-white dark:bg-[#11151E]">{y}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="md:col-span-3">
            <label className="text-[11px] uppercase tracking-wider font-bold text-slate-500 dark:text-slate-400 block mb-1.5">
              Month
            </label>
            <div className="flex items-center h-10 px-3 bg-slate-50 dark:bg-[#090B10] border border-slate-200 dark:border-white/[0.09] rounded-xl">
              <select
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
                className="w-full bg-transparent text-[13px] font-semibold text-slate-800 dark:text-white outline-none cursor-pointer"
              >
                {MONTHS.map((m) => (
                  <option key={m.value} value={m.value} className="bg-white dark:bg-[#11151E]">{m.label}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="md:col-span-6">
            <label className="text-[11px] uppercase tracking-wider font-bold text-slate-500 dark:text-slate-400 flex items-center gap-1.5 mb-1.5">
              <LuFilter className="w-3.5 h-3.5 text-slate-400" />
              <span>Transaction Type</span>
            </label>
            <div className="grid grid-cols-4 bg-slate-100 dark:bg-[#090B10] p-1 rounded-xl border border-slate-200/80 dark:border-white/[0.08] gap-1">
              {TYPE_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setSelectedType(opt.value)}
                  className={`h-8 rounded-lg text-[12px] font-semibold transition-all cursor-pointer ${
                    selectedType === opt.value
                      ? 'bg-amber-500 dark:bg-amber-400 text-slate-950 shadow-sm'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Step 2: Live Executive Bank Statement Preview */}
      <section aria-label="Statement preview" className={`${CARD_SURFACE} overflow-hidden`}>
        {/* Statement Header Banner */}
        <div
          className="px-6 py-5 border-b border-amber-500/20 text-white relative overflow-hidden"
          style={{
            background:
              'linear-gradient(135deg, #090D18 0%, #101A33 55%, #0B1222 100%)'
          }}
        >
          <div
            className="pointer-events-none absolute -right-16 -top-16 w-60 h-60 rounded-full opacity-20"
            style={{
              background: 'radial-gradient(circle, rgba(245,158,11,0.45) 0%, transparent 70%)'
            }}
          />

          <div className="relative z-10 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              {selectedBankObj ? (
                <div className="w-12 h-12 rounded-2xl bg-white p-1 border-2 border-amber-400/50 shadow-lg overflow-hidden shrink-0 flex items-center justify-center">
                  <img
                    src={selectedBankObj.icon}
                    alt={selectedBankObj.shortName}
                    className="w-full h-full object-cover rounded-xl"
                  />
                </div>
              ) : (
                <div className="w-12 h-12 rounded-2xl bg-amber-400/15 border border-amber-400/35 text-amber-400 flex items-center justify-center shrink-0">
                  <LuCrown className="w-6 h-6" />
                </div>
              )}

              <div>
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-amber-400">
                    CrownLedger Statement
                  </span>
                </div>
                <h2 className="text-[19px] font-bold text-white tracking-tight mt-0.5">
                  {bankScopeLabel}
                </h2>
                <p className="text-[12.5px] text-slate-300 mt-0.5">
                  {accountHolderName}
                  {userProfile.email ? ` · ${userProfile.email}` : ''}
                  {userProfile.phone ? ` · ${userProfile.phone}` : ''}
                </p>
              </div>
            </div>

            <div className="text-left sm:text-right">
              <div className="text-[11px] uppercase tracking-wider font-semibold text-slate-400">
                Statement Period
              </div>
              <div className="text-[15px] font-bold text-white mt-0.5">{periodLabel}</div>
              <div className="text-[12px] text-amber-300/90 mt-0.5 font-medium">
                {filteredData.length} {filteredData.length === 1 ? 'entry' : 'entries'} ready for export
              </div>
            </div>
          </div>
        </div>

        {/* 4 Summary Metrics */}
        <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-slate-100 dark:divide-white/[0.07] border-b border-slate-100 dark:border-white/[0.07] bg-slate-50/50 dark:bg-[#0C1018]">
          <div className="p-4 sm:p-5">
            <div className="flex items-center gap-1.5 text-[11.5px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              <LuArrowDownLeft className="w-3.5 h-3.5 text-emerald-500" />
              <span>Total Credits</span>
            </div>
            <div className="text-[22px] font-bold text-emerald-600 dark:text-emerald-400 font-tabular mt-1">
              +₹{totalIn.toLocaleString('en-IN')}
            </div>
            <span className="text-[11.5px] text-slate-500 dark:text-slate-400">
              {filteredData.filter((t) => t.type === 'credit').length} credits
            </span>
          </div>

          <div className="p-4 sm:p-5">
            <div className="flex items-center gap-1.5 text-[11.5px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              <LuArrowUpRight className="w-3.5 h-3.5 text-rose-500" />
              <span>Total Debits</span>
            </div>
            <div className="text-[22px] font-bold text-rose-600 dark:text-rose-400 font-tabular mt-1">
              -₹{totalOut.toLocaleString('en-IN')}
            </div>
            <span className="text-[11.5px] text-slate-500 dark:text-slate-400">
              {filteredData.filter((t) => t.type === 'debit').length} expenses
            </span>
          </div>

          <div className="p-4 sm:p-5">
            <div className="flex items-center gap-1.5 text-[11.5px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              <LuArrowLeftRight className="w-3.5 h-3.5 text-sky-500" />
              <span>Period Net Flow</span>
            </div>
            <div
              className={`text-[22px] font-bold font-tabular mt-1 ${
                netPeriodFlow >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
              }`}
            >
              {netPeriodFlow >= 0 ? '+' : '-'}₹{Math.abs(netPeriodFlow).toLocaleString('en-IN')}
            </div>
            <span className="text-[11.5px] text-slate-500 dark:text-slate-400">
              {totalTransfers > 0 ? `Transfers: ₹${totalTransfers.toLocaleString('en-IN')}` : 'Excludes transfers'}
            </span>
          </div>

          <div className="p-4 sm:p-5">
            <div className="flex items-center gap-1.5 text-[11.5px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              <LuWallet className="w-3.5 h-3.5 text-amber-500" />
              <span>{selectedBankObj ? `${selectedBankObj.shortName} Balance` : 'Total Balance'}</span>
            </div>
            <div className="text-[22px] font-bold text-slate-900 dark:text-white font-tabular mt-1">
              ₹{activeAccountBalance.toLocaleString('en-IN')}
            </div>
            <span className="text-[11.5px] text-slate-500 dark:text-slate-400">Live current balance</span>
          </div>
        </div>

        {/* Statement Preview Table */}
        {previewRows.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-100 dark:border-white/[0.07] text-[11px] uppercase tracking-wider font-bold text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-white/[0.02]">
                  <th className="py-3 px-5">Date</th>
                  <th className="py-3 px-4">Merchant / Title</th>
                  <th className="py-3 px-4">Category</th>
                  <th className="py-3 px-4">Account &amp; Method</th>
                  <th className="py-3 px-4 text-center">Type</th>
                  <th className="py-3 px-5 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-white/[0.05] text-[13px]">
                {previewRows.map((tx) => {
                  const isCredit = tx.type === 'credit';
                  const isTransfer = tx.type === 'transfer';
                  const bank = getBankById(tx.bank_id);
                  const fromBank = isTransfer ? getBankById(tx.from_account_id || tx.bank_id) : null;
                  const toBank = isTransfer ? getBankById(tx.to_account_id) : null;

                  return (
                    <tr
                      key={tx.id}
                      className="hover:bg-slate-50/80 dark:hover:bg-white/[0.02] transition-colors"
                    >
                      <td className="py-3.5 px-5 whitespace-nowrap">
                        <div className="font-semibold text-slate-800 dark:text-slate-200 font-tabular">
                          {tx.date || '-'}
                        </div>
                        {tx.time && (
                          <div className="text-[11px] text-slate-400 dark:text-slate-500">{tx.time}</div>
                        )}
                      </td>

                      <td className="py-3.5 px-4 max-w-[260px]">
                        <div className="font-semibold text-slate-900 dark:text-white truncate">
                          {tx.purpose || 'Transaction'}
                        </div>
                        {tx.description && (
                          <div className="text-[11.5px] text-slate-500 dark:text-slate-400 truncate">
                            {tx.description}
                          </div>
                        )}
                      </td>

                      <td className="py-3.5 px-4 whitespace-nowrap text-slate-600 dark:text-slate-300">
                        {isTransfer ? 'Transfer' : tx.category || 'General'}
                      </td>

                      <td className="py-3.5 px-4 whitespace-nowrap">
                        {isTransfer ? (
                          <span className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-sky-600 dark:text-sky-400">
                            <LuArrowLeftRight className="w-3.5 h-3.5 shrink-0" />
                            <span>
                              {fromBank?.shortName || 'From'} → {toBank?.shortName || 'To'}
                            </span>
                          </span>
                        ) : (
                          <div className="inline-flex items-center gap-2">
                            {bank && (
                              <span className="w-5 h-5 rounded-full bg-white border border-slate-200 dark:border-white/10 overflow-hidden shrink-0">
                                <img src={bank.icon} alt={bank.shortName} className="w-full h-full object-cover" />
                              </span>
                            )}
                            <span className="text-slate-700 dark:text-slate-200 font-medium">
                              {bank?.shortName || 'Indian Bank'}
                            </span>
                            <span className="text-slate-400 dark:text-slate-500 text-[12px]">
                              · {tx.payment_method || 'Bank'}
                            </span>
                          </div>
                        )}
                      </td>

                      <td className="py-3.5 px-4 text-center whitespace-nowrap">
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wide ${
                            isCredit
                              ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                              : isTransfer
                              ? 'bg-sky-500/10 text-sky-600 dark:text-sky-400'
                              : 'bg-rose-500/10 text-rose-600 dark:text-rose-400'
                          }`}
                        >
                          {isCredit ? 'Credit' : isTransfer ? 'Transfer' : 'Debit'}
                        </span>
                      </td>

                      <td
                        className={`py-3.5 px-5 text-right whitespace-nowrap font-bold font-tabular text-[14px] ${
                          isCredit
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : isTransfer
                            ? 'text-sky-600 dark:text-sky-400'
                            : 'text-rose-600 dark:text-rose-400'
                        }`}
                      >
                        {isCredit ? '+' : isTransfer ? '' : '-'}₹{Number(tx.amount || 0).toLocaleString('en-IN')}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>

            {filteredData.length > previewRows.length && (
              <div className="px-5 py-3 text-center text-[12px] font-medium text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-white/[0.02] border-t border-slate-100 dark:border-white/[0.06]">
                Showing first {previewRows.length} of {filteredData.length} matching entries · All {filteredData.length} entries will be included in the downloaded PDF / CSV.
              </div>
            )}
          </div>
        ) : (
          <div className="py-14 px-6 flex flex-col items-center justify-center text-center">
            <div className="w-12 h-12 rounded-2xl bg-slate-100 dark:bg-white/[0.05] text-slate-400 flex items-center justify-center mb-3">
              <LuReceipt className="w-6 h-6" />
            </div>
            <p className="text-[15px] font-bold text-slate-800 dark:text-slate-100">
              No transactions found for {selectedBankObj ? selectedBankObj.shortName : 'these filters'}
            </p>
            <p className="text-[13px] text-slate-500 dark:text-slate-400 mt-1 max-w-sm">
              Try switching to another bank account, selecting All Months, or resetting your filters.
            </p>
            <button
              type="button"
              onClick={handleResetFilters}
              className="mt-4 h-9 px-4 rounded-xl bg-amber-500/15 hover:bg-amber-500/20 text-amber-600 dark:text-amber-400 text-[12.5px] font-bold cursor-pointer transition-colors"
            >
              Reset all filters
            </button>
          </div>
        )}

        {/* Statement Action Footer */}
        <div className="px-5 py-4 border-t border-slate-100 dark:border-white/[0.07] bg-slate-50/60 dark:bg-white/[0.02] flex flex-wrap items-center justify-between gap-3">
          <div className="text-[12px] text-slate-500 dark:text-slate-400">
            Filename:{' '}
            <span className="font-mono font-semibold text-slate-700 dark:text-slate-200">
              CrownLedger_{fileSlug}.pdf
            </span>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={downloadCSV}
              disabled={filteredData.length === 0}
              className="h-9 px-4 rounded-xl bg-white dark:bg-[#11151E] hover:bg-slate-100 dark:hover:bg-white/[0.08] border border-slate-200 dark:border-white/[0.1] text-slate-800 dark:text-slate-100 text-[12.5px] font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed transition-colors"
            >
              <LuFileSpreadsheet className="w-3.5 h-3.5 text-emerald-500" />
              <span>Download CSV</span>
            </button>
            <button
              type="button"
              onClick={downloadPDF}
              disabled={filteredData.length === 0}
              className="h-9 px-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-[12.5px] font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed transition-colors"
            >
              <LuFileText className="w-3.5 h-3.5" />
              <span>Download PDF Statement</span>
            </button>
          </div>
        </div>
      </section>
    </div>
  );
};

export default Download_Transaction;
