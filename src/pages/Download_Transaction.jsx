import React, { useState, useEffect, useMemo } from 'react';
import { onValue } from 'firebase/database';
import { userDataRef, getCurrentUserProfile } from '../utils/userDb';
import { parseTxDate } from '../utils/analytics';
import { getBankById } from '../utils/banks';
import jsPDF from 'jspdf';
import 'jspdf-autotable';
import {
  LuDownload,
  LuFileText,
  LuFileSpreadsheet,
  LuCalendar,
  LuFilter
} from 'react-icons/lu';

const CARD_SURFACE =
  'bg-white dark:bg-[#11151E] rounded-2xl border border-slate-200/80 dark:border-white/[0.07] shadow-sm dark:shadow-none transition-colors duration-200';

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

const Download_Transaction = () => {
  const currentYear = new Date().getFullYear();
  const [selectedYear, setSelectedYear] = useState(String(currentYear));
  const [selectedMonth, setSelectedMonth] = useState('ALL');
  const [selectedType, setSelectedType] = useState('ALL');
  const [historyData, setHistoryData] = useState([]);
  const [message, setMessage] = useState('');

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
    return () => unsubscribe();
  }, []);

  const availableYears = useMemo(() => {
    const years = new Set([currentYear, currentYear - 1, currentYear - 2]);
    historyData.forEach((tx) => {
      if (tx.date) years.add(parseTxDate(tx.date).getFullYear());
    });
    return Array.from(years).sort((a, b) => b - a);
  }, [historyData, currentYear]);

  const filteredData = useMemo(() => {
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

  const periodLabel = `${selectedMonth === 'ALL' ? 'All Months' : MONTHS.find((m) => m.value === selectedMonth)?.label} ${selectedYear === 'ALL' ? 'All Years' : selectedYear}`;

  const downloadPDF = () => {
    setMessage('');
    if (filteredData.length === 0) {
      setMessage('No transactions match the selected filters.');
      return;
    }

    const doc = new jsPDF();
    const userProfile = getCurrentUserProfile();
    const storedUser = userProfile.fullName || userProfile.username || 'User';
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(14);
    doc.setTextColor(15, 23, 42);
    doc.text('CrownLedger — Transaction Statement', 14, 16);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(100, 116, 139);
    doc.text(`Account Holder: ${storedUser}   |   Period: ${periodLabel}   |   Generated: ${new Date().toLocaleString()}`, 14, 23);

    doc.autoTable({
      head: [['Date', 'Title', 'Category', 'Account / Method', 'Type', 'Amount (INR)']],
      body: filteredData.map((tx) => {
        const bank = getBankById(tx.bank_id);
        const fromBank = tx.type === 'transfer' ? getBankById(tx.from_account_id || tx.bank_id) : null;
        const toBank = tx.type === 'transfer' ? getBankById(tx.to_account_id) : null;
        const accountStr =
          tx.type === 'transfer'
            ? `${fromBank?.shortName || 'From'} -> ${toBank?.shortName || 'To'}`
            : `${bank ? bank.shortName + ' · ' : ''}${tx.payment_method || 'Bank'}`;

        return [
          tx.date || '-',
          tx.purpose || '-',
          tx.type === 'transfer' ? 'Transfer' : tx.category || 'General',
          accountStr,
          (tx.type || 'debit').toUpperCase(),
          `${tx.type === 'credit' ? '+' : tx.type === 'transfer' ? '' : '-'}${Number(tx.amount || 0).toLocaleString('en-IN')}`
        ];
      }),
      startY: 30,
      styles: { fontSize: 8.5 },
      headStyles: { fillColor: [15, 23, 42] },
      didParseCell: (data) => {
        if (data.section === 'body' && data.column.index === 5) {
          const tx = filteredData[data.row.index];
          if (tx.type === 'credit') data.cell.styles.textColor = [5, 150, 105];
          else if (tx.type === 'transfer') data.cell.styles.textColor = [2, 132, 199];
          else data.cell.styles.textColor = [225, 29, 72];
        }
      }
    });

    const slug = `${selectedYear}_${selectedMonth === 'ALL' ? 'all' : Number(selectedMonth) + 1}`;
    doc.save(`CrownLedger_${slug}.pdf`);
  };

  const downloadCSV = () => {
    setMessage('');
    if (filteredData.length === 0) {
      setMessage('No transactions match the selected filters.');
      return;
    }

    const headers = ['Date', 'Time', 'Title', 'Category', 'Account', 'To Account', 'Payment Method', 'Type', 'Amount', 'Note'];
    const rows = filteredData.map((tx) => [
      tx.date || '',
      tx.time || '',
      `"${(tx.purpose || '').replace(/"/g, '""')}"`,
      tx.type === 'transfer' ? 'Transfer' : tx.category || 'General',
      getBankById(tx.from_account_id || tx.bank_id)?.shortName || '',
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
    const slug = `${selectedYear}_${selectedMonth === 'ALL' ? 'all' : Number(selectedMonth) + 1}`;
    link.download = `CrownLedger_${slug}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const totalIn = filteredData.filter((t) => t.type === 'credit').reduce((s, t) => s + Number(t.amount || 0), 0);
  const totalOut = filteredData.filter((t) => t.type === 'debit').reduce((s, t) => s + Number(t.amount || 0), 0);

  return (
    <div className="w-full max-w-[960px] mx-auto px-4 md:px-8 py-7 space-y-6">
      <div>
        <h1 className="text-[24px] font-bold text-slate-900 dark:text-white tracking-tight flex items-center gap-2.5">
          <LuDownload className="w-6 h-6 text-amber-500 dark:text-amber-400" />
          <span>Export Statements</span>
        </h1>
        <p className="text-[13px] text-slate-500 dark:text-slate-400 mt-0.5">
          Filter by year, month, and transaction type to download clean PDF or CSV statements
        </p>
      </div>

      <div className={`${CARD_SURFACE} p-6 space-y-5`}>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="text-[11px] uppercase tracking-wider font-bold text-slate-500 dark:text-slate-400 block mb-1.5">
              Year
            </label>
            <div className="flex items-center h-11 px-3 bg-slate-50 dark:bg-[#090B10] border border-slate-200 dark:border-white/[0.08] rounded-xl">
              <LuCalendar className="w-4 h-4 text-amber-500 mr-2 shrink-0" />
              <select
                value={selectedYear}
                onChange={(e) => setSelectedYear(e.target.value)}
                className="w-full bg-transparent text-[13.5px] font-semibold text-slate-800 dark:text-white outline-none cursor-pointer"
              >
                <option value="ALL" className="bg-white dark:bg-[#11151E]">All Years</option>
                {availableYears.map((y) => (
                  <option key={y} value={String(y)} className="bg-white dark:bg-[#11151E]">{y}</option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="text-[11px] uppercase tracking-wider font-bold text-slate-500 dark:text-slate-400 block mb-1.5">
              Month
            </label>
            <div className="flex items-center h-11 px-3 bg-slate-50 dark:bg-[#090B10] border border-slate-200 dark:border-white/[0.08] rounded-xl">
              <select
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
                className="w-full bg-transparent text-[13.5px] font-semibold text-slate-800 dark:text-white outline-none cursor-pointer"
              >
                {MONTHS.map((m) => (
                  <option key={m.value} value={m.value} className="bg-white dark:bg-[#11151E]">{m.label}</option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="text-[11px] uppercase tracking-wider font-bold text-slate-500 dark:text-slate-400 block mb-1.5">
              Type
            </label>
            <div className="flex items-center h-11 px-3 bg-slate-50 dark:bg-[#090B10] border border-slate-200 dark:border-white/[0.08] rounded-xl">
              <LuFilter className="w-4 h-4 text-slate-400 mr-2 shrink-0" />
              <select
                value={selectedType}
                onChange={(e) => setSelectedType(e.target.value)}
                className="w-full bg-transparent text-[13.5px] font-semibold text-slate-800 dark:text-white outline-none cursor-pointer"
              >
                <option value="ALL" className="bg-white dark:bg-[#11151E]">All Types</option>
                <option value="debit" className="bg-white dark:bg-[#11151E]">Expenses Only</option>
                <option value="credit" className="bg-white dark:bg-[#11151E]">Income Only</option>
                <option value="transfer" className="bg-white dark:bg-[#11151E]">Transfers Only</option>
              </select>
            </div>
          </div>
        </div>

        {/* Live Selection Preview */}
        <div className="grid grid-cols-3 gap-3 p-4 rounded-2xl bg-slate-50 dark:bg-[#090B10] border border-slate-200/70 dark:border-white/[0.06]">
          <div>
            <span className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold">Matching Entries</span>
            <div className="text-[20px] font-bold text-slate-900 dark:text-white font-tabular mt-0.5">{filteredData.length}</div>
          </div>
          <div>
            <span className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold">Inflow</span>
            <div className="text-[20px] font-bold text-emerald-600 dark:text-emerald-400 font-tabular mt-0.5">₹{totalIn.toLocaleString('en-IN')}</div>
          </div>
          <div>
            <span className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold">Outflow</span>
            <div className="text-[20px] font-bold text-rose-600 dark:text-rose-400 font-tabular mt-0.5">₹{totalOut.toLocaleString('en-IN')}</div>
          </div>
        </div>

        {message && (
          <p className="text-[13px] font-medium text-rose-600 dark:text-rose-400">{message}</p>
        )}

        <div className="flex flex-wrap items-center justify-end gap-3 pt-1">
          <button
            type="button"
            onClick={downloadCSV}
            className="h-11 px-5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-white/[0.06] dark:hover:bg-white/[0.12] border border-slate-200 dark:border-white/[0.08] text-slate-800 dark:text-white text-[13.5px] font-bold flex items-center gap-2 cursor-pointer transition-colors"
          >
            <LuFileSpreadsheet className="w-4 h-4 text-emerald-500" />
            <span>Download CSV</span>
          </button>

          <button
            type="button"
            onClick={downloadPDF}
            className="h-11 px-5 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-100 text-white dark:text-slate-950 text-[13.5px] font-bold flex items-center gap-2 shadow-sm cursor-pointer transition-colors"
          >
            <LuFileText className="w-4 h-4" />
            <span>Download PDF ({periodLabel})</span>
          </button>
        </div>
      </div>
    </div>
  );
};

export default Download_Transaction;
