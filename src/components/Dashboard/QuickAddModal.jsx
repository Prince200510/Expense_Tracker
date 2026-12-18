import React, { useState, useEffect, useMemo } from 'react';
import { onValue, push, update } from 'firebase/database';
import { userDataRef, userStorageKey } from '../../utils/userDb';
import { BANKS, getBankById } from '../../utils/banks';
import {
  calculateAccountBalances,
  toInputDateStr,
  fromInputDateStr,
  formatTime12Hour,
  getCurrentTime12Hour
} from '../../utils/analytics';
import { useTheme } from '../../contexts/ThemeContext';
import ComboboxField from '../ui/ComboboxField';
import Swal from 'sweetalert2';
import {
  LuPlus,
  LuPencil,
  LuX,
  LuArrowUpRight,
  LuArrowDownLeft,
  LuArrowLeftRight,
  LuStore,
  LuTag,
  LuCreditCard,
  LuFileText,
  LuCheck,
  LuCalendar,
  LuArrowRight,
  LuReceipt
} from 'react-icons/lu';

const DEFAULT_CATEGORIES = [
  'General',
  'Food & Dining',
  'Groceries',
  'Transport',
  'Fuel / Petrol',
  'Housing / Rent',
  'Utilities & Bills',
  'Internet / WiFi',
  'Mobile Recharge',
  'Shopping',
  'Entertainment',
  'Health & Medical',
  'Education',
  'Travel',
  'Subscriptions',
  'Personal Care',
  'Gifts & Donations',
  'EMI / Loan',
  'Insurance',
  'Investments',
  'Family / Home',
  'Salary',
  'Freelance / Business',
  'Refund / Cashback',
  'Other'
];

const DEFAULT_PAYMENT_METHODS = [
  'GPay',
  'PhonePe',
  'Paytm',
  'BHIM UPI',
  'Amazon Pay',
  'CRED',
  'ATM',
  'ATM Withdrawal',
  'ATM Deposit',
  'Cash',
  'Debit Card',
  'Credit Card',
  'Net Banking',
  'IMPS / NEFT / RTGS',
  'Bank Transfer',
  'Cheque',
  'Auto Debit'
];

const loadCustomList = (key) => {
  try {
    const raw = localStorage.getItem(key);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

const QuickAddModal = ({
  isOpen,
  onClose,
  editTx,
  initialType,
  defaultBankId = 'indian_bank',
  initialBillId = ''
}) => {
  const { theme } = useTheme();
  const [amount, setAmount] = useState('');
  const [purpose, setPurpose] = useState('');
  const [type, setType] = useState('debit');
  const [category, setCategory] = useState('General');
  const [description, setDescription] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('GPay');
  const [bankId, setBankId] = useState(defaultBankId || 'indian_bank');
  const [fromAccountId, setFromAccountId] = useState(defaultBankId || 'indian_bank');
  const [toAccountId, setToAccountId] = useState(defaultBankId === 'cash_wallet' ? 'indian_bank' : 'cash_wallet');
  const [dateInput, setDateInput] = useState(() => toInputDateStr());
  const [correctionReason, setCorrectionReason] = useState('');
  const [liveTxList, setLiveTxList] = useState([]);
  const [liveAccountOffsets, setLiveAccountOffsets] = useState({});
  const [savedBills, setSavedBills] = useState([]);
  const [selectedBillId, setSelectedBillId] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    const unsubTx = onValue(userDataRef('expense_data_history'), (snap) => {
      if (snap.exists()) {
        const data = snap.val();
        setLiveTxList(Object.keys(data).map((k) => ({ id: k, ...data[k] })));
      } else {
        setLiveTxList([]);
      }
    });
    const unsubSettings = onValue(userDataRef('dashboard_settings'), (snap) => {
      if (snap.exists()) {
        const s = snap.val();
        setLiveAccountOffsets(s.accountOffsets && typeof s.accountOffsets === 'object' ? s.accountOffsets : {});
      } else {
        setLiveAccountOffsets({});
      }
    });
    const unsubBills = onValue(userDataRef('bill_breakdowns'), (snap) => {
      if (snap.exists()) {
        const data = snap.val();
        const list = Object.keys(data).map((k) => ({ id: k, ...data[k] }));
        list.sort((a, b) =>
          String(b.updatedAt || b.createdAt || '').localeCompare(String(a.updatedAt || a.createdAt || ''))
        );
        setSavedBills(list);
      } else {
        setSavedBills([]);
      }
    });
    return () => {
      unsubTx();
      unsubSettings();
      unsubBills();
    };
  }, [isOpen]);

  const selectedBill = useMemo(
    () => savedBills.find((b) => b.id === selectedBillId) || null,
    [savedBills, selectedBillId]
  );

  // Auto-fill when opened via initialBillId from Bill Calculator once savedBills loads
  useEffect(() => {
    if (!isOpen || editTx || !initialBillId || savedBills.length === 0) return;
    const match = savedBills.find((b) => b.id === initialBillId);
    if (match) {
      setSelectedBillId(match.id);
      setAmount((prev) => (prev ? prev : String(match.grandTotal || '')));
      setPurpose((prev) => (prev ? prev : match.heading || ''));
      if (match.date) setDateInput(match.date);
    }
  }, [isOpen, editTx, initialBillId, savedBills]);

  const handleSelectBillBreakdown = (billId) => {
    setSelectedBillId(billId);
    if (!billId) return;
    const bill = savedBills.find((b) => b.id === billId);
    if (!bill) return;
    if (!amount && bill.grandTotal > 0) {
      setAmount(String(bill.grandTotal));
    }
    if (!purpose.trim() && bill.heading) {
      setPurpose(bill.heading);
    }
  };

  const liveAccountBalances = useMemo(
    () => calculateAccountBalances(liveTxList, liveAccountOffsets),
    [liveTxList, liveAccountOffsets]
  );

  const [customCategories, setCustomCategories] = useState(() =>
    loadCustomList(userStorageKey('crownledger_custom_categories'))
  );
  const [customMethods, setCustomMethods] = useState(() =>
    loadCustomList(userStorageKey('crownledger_custom_methods'))
  );

  const categoryOptions = useMemo(
    () => Array.from(new Set([...DEFAULT_CATEGORIES, ...customCategories])),
    [customCategories]
  );

  const paymentMethodOptions = useMemo(
    () => Array.from(new Set([...DEFAULT_PAYMENT_METHODS, ...customMethods])),
    [customMethods]
  );

  const handleCategoryChange = (val) => {
    setCategory(val);
    if (val && !categoryOptions.some((c) => c.toLowerCase() === val.toLowerCase())) {
      const next = [...customCategories, val];
      setCustomCategories(next);
      localStorage.setItem(userStorageKey('crownledger_custom_categories'), JSON.stringify(next));
    }
  };

  const handlePaymentMethodChange = (val) => {
    setPaymentMethod(val);
    if (val && !paymentMethodOptions.some((m) => m.toLowerCase() === val.toLowerCase())) {
      const next = [...customMethods, val];
      setCustomMethods(next);
      localStorage.setItem(userStorageKey('crownledger_custom_methods'), JSON.stringify(next));
    }
  };

  useEffect(() => {
    if (editTx && isOpen) {
      setAmount(editTx.amount || '');
      setPurpose(editTx.purpose || '');
      setType(initialType || editTx.type || 'debit');
      setCategory(editTx.category || 'General');
      setDescription(editTx.description || '');
      setPaymentMethod(editTx.payment_method || 'GPay');
      setBankId(editTx.bank_id || 'indian_bank');
      setFromAccountId(editTx.from_account_id || editTx.bank_id || 'indian_bank');
      setToAccountId(editTx.to_account_id || (editTx.bank_id === 'cash_wallet' ? 'indian_bank' : 'cash_wallet'));
      setDateInput(toInputDateStr(editTx.date));
      setCorrectionReason('');
      setSelectedBillId(editTx.bill_breakdown_id || '');
    } else if (isOpen) {
      const startBank = defaultBankId && defaultBankId !== 'ALL' ? defaultBankId : 'indian_bank';
      setAmount('');
      setPurpose('');
      setType(initialType || 'debit');
      setCategory('General');
      setDescription('');
      setPaymentMethod('GPay');
      setBankId(startBank);
      setFromAccountId(startBank);
      setToAccountId(startBank === 'cash_wallet' ? 'indian_bank' : 'cash_wallet');
      setDateInput(toInputDateStr());
      setCorrectionReason('');
      setSelectedBillId(initialBillId || '');
    }
  }, [editTx, isOpen, initialType, defaultBankId, initialBillId]);

  if (!isOpen) return null;

  const isTransfer = type === 'transfer';

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!amount) return;

    if (isTransfer && fromAccountId === toAccountId) {
      Swal.fire({
        title: 'Choose different accounts',
        text: 'From Account and To Account must be different for a transfer.',
        icon: 'warning',
        toast: true,
        position: 'top-end',
        showConfirmButton: false,
        timer: 2600
      });
      return;
    }

    const fromBank = getBankById(fromAccountId);
    const toBank = getBankById(toAccountId);
    const resolvedPurpose = isTransfer
      ? purpose.trim() || `${fromBank?.shortName || 'Account'} → ${toBank?.shortName || 'Account'}`
      : purpose.trim();

    if (!resolvedPurpose) return;

    const dateObj = new Date();
    const dateStr = fromInputDateStr(dateInput);
    const timeStr = getCurrentTime12Hour(dateObj);

    const linkedBill = !isTransfer && selectedBillId ? selectedBill : null;
    const newTx = {
      amount: String(amount),
      purpose: resolvedPurpose,
      type,
      date: dateStr,
      time: editTx ? formatTime12Hour(editTx.time) || timeStr : timeStr,
      category: isTransfer ? 'Transfer' : category || 'General',
      payment_method: isTransfer ? paymentMethod || 'Bank Transfer' : paymentMethod || 'GPay',
      bank_id: isTransfer ? fromAccountId : bankId,
      from_account_id: isTransfer ? fromAccountId : null,
      to_account_id: isTransfer ? toAccountId : null,
      description: description.trim(),
      bill_breakdown_id: linkedBill ? linkedBill.id : editTx && selectedBillId === editTx.bill_breakdown_id ? editTx.bill_breakdown_id || null : null,
      bill_breakdown_title: linkedBill ? linkedBill.heading : editTx && selectedBillId === editTx.bill_breakdown_id ? editTx.bill_breakdown_title || null : null,
      bill_items: linkedBill ? linkedBill.items || [] : editTx && selectedBillId === editTx.bill_breakdown_id ? editTx.bill_items || null : null,
      bill_total: linkedBill ? Number(linkedBill.grandTotal || 0) : editTx && selectedBillId === editTx.bill_breakdown_id ? editTx.bill_total ?? null : null
    };

    try {
      if (editTx) {
        const existingHistory = Array.isArray(editTx.correction_history) ? editTx.correction_history : [];
        const previousSnapshot = {
          amount: editTx.amount,
          purpose: editTx.purpose,
          type: editTx.type,
          date: editTx.date,
          category: editTx.category,
          payment_method: editTx.payment_method,
          bank_id: editTx.bank_id || null,
          from_account_id: editTx.from_account_id || null,
          to_account_id: editTx.to_account_id || null
        };
        newTx.correction_history = [
          ...existingHistory,
          {
            timestamp: new Date().toISOString(),
            reason: correctionReason.trim() || (isTransfer && editTx.type !== 'transfer' ? 'Marked as transfer' : 'Corrected entry'),
            previous: previousSnapshot
          }
        ];
        const txRef = userDataRef('expense_data_history/' + editTx.id);
        await update(txRef, newTx);
      } else {
        const expenseRef = userDataRef('expense_data_history');
        await push(expenseRef, newTx);
      }

      onClose();

      Swal.fire({
        title: editTx ? 'Correction Saved' : isTransfer ? 'Transfer Recorded' : 'Transaction Saved',
        text: isTransfer
          ? `₹${amount} moved from ${fromBank?.shortName} to ${toBank?.shortName}`
          : `${type === 'credit' ? '+' : '-'}₹${amount} for ${resolvedPurpose}`,
        icon: 'success',
        toast: true,
        position: 'top-end',
        showConfirmButton: false,
        timer: 2600,
        timerProgressBar: true
      });
    } catch (error) {
      console.error('Error saving transaction: ', error);
      Swal.fire({
        title: 'Error',
        text: 'Failed to save transaction',
        icon: 'error',
        toast: true,
        position: 'top-end',
        showConfirmButton: false,
        timer: 2600
      });
    }
  };

  return (
    <div
      className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center bg-black/60 dark:bg-black/75 backdrop-blur-sm sm:p-4"
      onClick={onClose}
    >
      <div
        className="glass-modal w-full max-w-md rounded-t-3xl sm:rounded-3xl flex flex-col max-h-[92dvh] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Compact Sticky Header */}
        <div className="px-5 py-3.5 border-b border-slate-100 dark:border-white/[0.07] flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-amber-500/10 dark:bg-amber-400/15 border border-amber-500/25 dark:border-amber-400/30 text-amber-600 dark:text-amber-400 flex items-center justify-center">
              {editTx ? <LuPencil className="w-4 h-4" /> : <LuPlus className="w-4 h-4" />}
            </div>
            <div>
              <h2 className="text-slate-900 dark:text-white text-[15.5px] font-bold tracking-tight leading-tight">
                {editTx ? 'Correct Transaction' : 'New Transaction'}
              </h2>
              {editTx && (
                <p className="text-[11px] text-slate-400">Original values are preserved in history</p>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 dark:bg-white/[0.06] dark:hover:bg-white/[0.12] text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white flex items-center justify-center transition-colors cursor-pointer"
          >
            <LuX className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Form Body */}
        <form id="quick-add-tx-form" onSubmit={handleSubmit} className="flex-1 overflow-y-auto px-5 py-4 space-y-3.5">
          {/* 3-Way Type Switcher: Expense | Income | Transfer */}
          <div className="grid grid-cols-3 bg-slate-100 dark:bg-[#090B10] rounded-xl p-1 gap-1 border border-slate-200/70 dark:border-white/[0.07]">
            <button
              type="button"
              onClick={() => setType('debit')}
              className={`py-2 text-[12.5px] font-semibold rounded-lg transition-all flex items-center justify-center gap-1 cursor-pointer ${
                type === 'debit'
                  ? 'bg-white dark:bg-rose-500/15 text-rose-600 dark:text-rose-400 border border-slate-200/80 dark:border-rose-500/30 shadow-sm dark:shadow-none'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white border border-transparent'
              }`}
            >
              <LuArrowUpRight className="w-3.5 h-3.5" />
              <span>Expense</span>
            </button>
            <button
              type="button"
              onClick={() => setType('credit')}
              className={`py-2 text-[12.5px] font-semibold rounded-lg transition-all flex items-center justify-center gap-1 cursor-pointer ${
                type === 'credit'
                  ? 'bg-white dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-slate-200/80 dark:border-emerald-500/30 shadow-sm dark:shadow-none'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white border border-transparent'
              }`}
            >
              <LuArrowDownLeft className="w-3.5 h-3.5" />
              <span>Income</span>
            </button>
            <button
              type="button"
              onClick={() => setType('transfer')}
              className={`py-2 text-[12.5px] font-semibold rounded-lg transition-all flex items-center justify-center gap-1 cursor-pointer ${
                type === 'transfer'
                  ? 'bg-white dark:bg-sky-500/15 text-sky-600 dark:text-sky-400 border border-slate-200/80 dark:border-sky-500/30 shadow-sm dark:shadow-none'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white border border-transparent'
              }`}
            >
              <LuArrowLeftRight className="w-3.5 h-3.5" />
              <span>Transfer</span>
            </button>
          </div>

          {/* Compact Amount Input */}
          <div className="relative flex items-center justify-center">
            <span
              className={`absolute left-3 text-2xl font-light ${
                type === 'debit'
                  ? 'text-rose-500 dark:text-rose-400'
                  : type === 'credit'
                  ? 'text-emerald-500 dark:text-emerald-400'
                  : 'text-sky-500 dark:text-sky-400'
              }`}
            >
              ₹
            </span>
            <input
              type="number"
              inputMode="decimal"
              step="any"
              required
              autoFocus
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className={`w-full bg-transparent border-b-2 text-center text-4xl font-bold font-tabular tracking-tight focus:outline-none transition-colors py-1.5 text-slate-900 dark:text-white [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none ${
                type === 'debit'
                  ? 'border-slate-200 dark:border-white/10 focus:border-rose-500 dark:focus:border-rose-400'
                  : type === 'credit'
                  ? 'border-slate-200 dark:border-white/10 focus:border-emerald-500 dark:focus:border-emerald-400'
                  : 'border-slate-200 dark:border-white/10 focus:border-sky-500 dark:focus:border-sky-400'
              }`}
              placeholder="0"
            />
          </div>

          {/* Account Selector: Single Account (Expense/Income) OR From -> To (Transfer) */}
          {isTransfer ? (
            <div className="space-y-2.5 p-3 rounded-2xl bg-sky-500/[0.05] border border-sky-500/20">
              <div className="flex items-center justify-between text-[11px] font-semibold text-sky-600 dark:text-sky-400">
                <span>Internal Transfer (Excluded from spending &amp; budgets)</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto_1fr] items-center gap-2">
                <div>
                  <label className="text-[10.5px] uppercase tracking-wider font-bold text-slate-500 dark:text-slate-400 block mb-1">
                    From Account
                  </label>
                  <select
                    value={fromAccountId}
                    onChange={(e) => setFromAccountId(e.target.value)}
                    className="w-full h-10 px-2.5 bg-white dark:bg-[#090B10] rounded-xl border border-slate-200 dark:border-white/[0.1] text-[12.5px] font-semibold text-slate-900 dark:text-white outline-none"
                  >
                    {BANKS.map((b) => (
                      <option key={b.id} value={b.id} className="bg-white dark:bg-[#11151E]">
                        {b.shortName} (₹{Number((liveAccountBalances[b.id] || 0).toFixed(2)).toLocaleString('en-IN')})
                      </option>
                    ))}
                  </select>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    const prevFrom = fromAccountId;
                    setFromAccountId(toAccountId);
                    setToAccountId(prevFrom);
                  }}
                  className="mt-4 w-8 h-8 rounded-full bg-white dark:bg-[#11151E] border border-slate-200 dark:border-white/[0.1] text-sky-600 dark:text-sky-400 flex items-center justify-center mx-auto hover:scale-105 transition-transform cursor-pointer"
                  title="Swap accounts"
                >
                  <LuArrowRight className="w-4 h-4" />
                </button>

                <div>
                  <label className="text-[10.5px] uppercase tracking-wider font-bold text-slate-500 dark:text-slate-400 block mb-1">
                    To Account
                  </label>
                  <select
                    value={toAccountId}
                    onChange={(e) => setToAccountId(e.target.value)}
                    className="w-full h-10 px-2.5 bg-white dark:bg-[#090B10] rounded-xl border border-slate-200 dark:border-white/[0.1] text-[12.5px] font-semibold text-slate-900 dark:text-white outline-none"
                  >
                    {BANKS.map((b) => (
                      <option key={b.id} value={b.id} className="bg-white dark:bg-[#11151E]">
                        {b.shortName} (₹{Number((liveAccountBalances[b.id] || 0).toFixed(2)).toLocaleString('en-IN')})
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
          ) : (
            <div>
              <div className="flex items-center justify-between mb-1.5 gap-2">
                <label className="text-[11px] uppercase tracking-wider font-bold text-slate-500 dark:text-slate-400">
                  Account / Wallet
                </label>
                {(() => {
                  const selBank = getBankById(bankId);
                  const currentBal = Number((liveAccountBalances[bankId] || 0).toFixed(2));
                  const amtNum = Number(amount) || 0;
                  const nextBal =
                    amtNum > 0 && !editTx
                      ? Number((type === 'credit' ? currentBal + amtNum : currentBal - amtNum).toFixed(2))
                      : null;
                  return (
                    <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 font-tabular truncate">
                      {selBank?.shortName}: ₹{currentBal.toLocaleString('en-IN')}
                      {nextBal !== null && (
                        <span className={type === 'credit' ? 'text-emerald-500 ml-1' : 'text-rose-400 ml-1'}>
                          → ₹{nextBal.toLocaleString('en-IN')}
                        </span>
                      )}
                    </span>
                  );
                })()}
              </div>
              <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
                {BANKS.map((bank) => {
                  const isSelected = bankId === bank.id;
                  const bal = Number((liveAccountBalances[bank.id] || 0).toFixed(2));
                  return (
                    <button
                      key={bank.id}
                      type="button"
                      onClick={() => setBankId(bank.id)}
                      className={`flex flex-col items-center justify-center gap-0.5 py-2 px-1 rounded-xl border transition-all cursor-pointer ${
                        isSelected
                          ? 'bg-amber-500/10 border-amber-500 dark:border-amber-400 shadow-sm'
                          : 'bg-slate-50 dark:bg-[#090B10] border-slate-200 dark:border-white/[0.08] hover:border-slate-300 dark:hover:border-white/[0.18]'
                      }`}
                    >
                      <div className="w-7 h-7 rounded-full bg-white flex items-center justify-center overflow-hidden shadow-sm border border-slate-200/70 dark:border-white/10">
                        <img src={bank.icon} alt={bank.shortName} className="w-full h-full object-cover" />
                      </div>
                      <span
                        className={`text-[10px] font-semibold truncate max-w-full ${
                          isSelected ? 'text-amber-600 dark:text-amber-400' : 'text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {bank.shortName}
                      </span>
                      <span className="text-[9.5px] font-bold font-tabular text-slate-500 dark:text-slate-400 truncate max-w-full">
                        ₹{bal.toLocaleString('en-IN')}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Title & Date Row */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
            <div className="sm:col-span-7">
              <label className="text-[11px] uppercase tracking-wider font-bold text-slate-500 dark:text-slate-400 block mb-1.5">
                {isTransfer ? 'Transfer Label' : 'Title / Merchant'}
              </label>
              <div className="relative">
                <LuStore className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
                <input
                  type="text"
                  required={!isTransfer}
                  value={purpose}
                  onChange={(e) => setPurpose(e.target.value)}
                  className="w-full h-10 pl-9 pr-3 bg-slate-50 dark:bg-[#090B10] rounded-xl border border-slate-200 dark:border-white/[0.08] text-slate-900 dark:text-white text-[13px] font-medium focus:outline-none focus:border-amber-500 dark:focus:border-amber-400/50 transition-colors placeholder:text-slate-400 dark:placeholder:text-slate-600"
                  placeholder={isTransfer ? 'e.g. ATM Withdrawal, CC Bill' : 'e.g. Swiggy, Uber, Salary'}
                />
              </div>
            </div>

            <div className="sm:col-span-5">
              <label className="text-[11px] uppercase tracking-wider font-bold text-slate-500 dark:text-slate-400 block mb-1.5">
                Date
              </label>
              <div className="relative flex items-center h-10 px-3 bg-slate-50 dark:bg-[#090B10] rounded-xl border border-slate-200 dark:border-white/[0.08]">
                <LuCalendar className="w-3.5 h-3.5 text-amber-500 dark:text-amber-400 mr-2 shrink-0" />
                <input
                  type="date"
                  required
                  value={dateInput}
                  onChange={(e) => setDateInput(e.target.value)}
                  style={{ colorScheme: theme }}
                  className="w-full bg-transparent text-[12.5px] font-medium text-slate-900 dark:text-white outline-none cursor-pointer"
                />
              </div>
            </div>
          </div>

          {/* Searchable & Creatable Category + Payment Method */}
          <div className={`grid grid-cols-1 ${isTransfer ? '' : 'sm:grid-cols-2'} gap-3`}>
            {!isTransfer && (
              <ComboboxField
                label="Category"
                value={category}
                onChange={handleCategoryChange}
                options={categoryOptions}
                placeholder="Select category..."
                searchPlaceholder="Search or add category..."
                allowCreate
                icon={LuTag}
              />
            )}

            <ComboboxField
              label={isTransfer ? 'Transfer Mode' : 'Payment Method'}
              value={paymentMethod}
              onChange={handlePaymentMethodChange}
              options={paymentMethodOptions}
              placeholder="Select method..."
              searchPlaceholder="Search or add method..."
              allowCreate
              icon={LuCreditCard}
            />
          </div>

          {/* Link Detailed Bill Breakdown from Bill Calculator */}
          {!isTransfer && savedBills.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label className="text-[11px] uppercase tracking-wider font-bold text-slate-500 dark:text-slate-400">
                  Bill Breakdown (Optional)
                </label>
                {selectedBill && Number(amount || 0) !== Number(selectedBill.grandTotal || 0) && (
                  <button
                    type="button"
                    onClick={() => setAmount(String(selectedBill.grandTotal || 0))}
                    className="text-[11px] font-bold text-amber-600 dark:text-amber-400 hover:underline cursor-pointer"
                  >
                    Use ₹{Number(selectedBill.grandTotal || 0).toLocaleString('en-IN')}
                  </button>
                )}
              </div>

              <div className="relative flex items-center h-10 px-3 bg-slate-50 dark:bg-[#090B10] rounded-xl border border-slate-200 dark:border-white/[0.08]">
                <LuReceipt className="w-4 h-4 text-amber-500 dark:text-amber-400 mr-2 shrink-0" />
                <select
                  aria-label="Select itemized bill breakdown"
                  value={selectedBillId}
                  onChange={(e) => handleSelectBillBreakdown(e.target.value)}
                  className="w-full bg-transparent text-[12.5px] font-semibold text-slate-800 dark:text-white outline-none cursor-pointer"
                >
                  <option value="" className="bg-white dark:bg-[#11151E]">
                    None — no itemized breakdown
                  </option>
                  {savedBills.map((b) => (
                    <option key={b.id} value={b.id} className="bg-white dark:bg-[#11151E]">
                      {b.heading} — {Array.isArray(b.items) ? b.items.length : 0} items · ₹{Number(b.grandTotal || 0).toLocaleString('en-IN')}
                    </option>
                  ))}
                </select>
              </div>

              {selectedBill && Array.isArray(selectedBill.items) && selectedBill.items.length > 0 && (
                <div className="p-2.5 rounded-xl bg-amber-500/[0.07] border border-amber-500/25 space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] font-bold text-amber-700 dark:text-amber-300">
                    <span>{selectedBill.heading} ({selectedBill.items.length} items)</span>
                    <span className="font-tabular">
                      Calc Total: ₹{Number(selectedBill.grandTotal || 0).toLocaleString('en-IN')}
                    </span>
                  </div>
                  <div className="space-y-0.5 max-h-24 overflow-y-auto text-[11.5px]">
                    {selectedBill.items.map((it, idx) => (
                      <div key={idx} className="flex items-center justify-between text-slate-700 dark:text-slate-300">
                        <span className="truncate pr-2">
                          {it.name} <span className="text-slate-400">({it.qty} × ₹{it.price})</span>
                        </span>
                        <span className="font-semibold font-tabular shrink-0">
                          ₹{Number(it.subtotal || 0).toLocaleString('en-IN')}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Optional Note or Correction Reason */}
          <div className="space-y-2.5 pb-1">
            <div className="relative">
              <LuFileText className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full h-10 pl-9 pr-3 bg-slate-50 dark:bg-[#090B10] rounded-xl border border-slate-200 dark:border-white/[0.08] text-slate-900 dark:text-white text-[13px] focus:outline-none focus:border-amber-500 dark:focus:border-amber-400/50 transition-colors placeholder:text-slate-400 dark:placeholder:text-slate-600"
                placeholder="Optional note..."
              />
            </div>

            {editTx && (
              <input
                type="text"
                value={correctionReason}
                onChange={(e) => setCorrectionReason(e.target.value)}
                className="w-full h-9 px-3 bg-amber-500/[0.06] rounded-xl border border-amber-500/25 text-slate-900 dark:text-white text-[12px] focus:outline-none placeholder:text-slate-400"
                placeholder="Reason for correction (optional, saved in audit trail)..."
              />
            )}
          </div>
        </form>

        {/* Sticky Footer Actions */}
        <div className="px-5 py-3.5 border-t border-slate-100 dark:border-white/[0.07] bg-slate-50/70 dark:bg-white/[0.02] flex items-center justify-end gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 h-10 rounded-xl text-[13px] font-semibold text-slate-500 dark:text-slate-400 hover:bg-slate-200/60 dark:hover:bg-white/[0.06] transition-colors cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            form="quick-add-tx-form"
            className={`px-5 h-10 rounded-xl text-[13px] font-bold active:scale-[0.98] transition-all flex items-center gap-2 cursor-pointer ${
              type === 'credit'
                ? 'bg-emerald-600 hover:bg-emerald-500 dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white dark:text-slate-950'
                : type === 'transfer'
                ? 'bg-sky-600 hover:bg-sky-500 dark:bg-sky-400 text-white dark:text-slate-950'
                : 'bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-100 text-white dark:text-slate-950'
            }`}
          >
            <LuCheck className="w-4 h-4" />
            <span>{editTx ? 'Save Correction' : isTransfer ? 'Record Transfer' : 'Save Transaction'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};

export default QuickAddModal;
