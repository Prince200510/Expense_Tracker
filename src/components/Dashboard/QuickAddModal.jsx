import React, { useState, useEffect, useMemo } from 'react';
import { ref, push, update } from 'firebase/database';
import { database } from '../../services/firebase';
import { BANKS } from '../../utils/banks';
import ComboboxField from '../ui/ComboboxField';
import Swal from 'sweetalert2';
import {
  LuPlus,
  LuPencil,
  LuX,
  LuArrowUpRight,
  LuArrowDownLeft,
  LuStore,
  LuTag,
  LuCreditCard,
  LuFileText,
  LuCheck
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

const QuickAddModal = ({ isOpen, onClose, editTx }) => {
  const [amount, setAmount] = useState('');
  const [purpose, setPurpose] = useState('');
  const [type, setType] = useState('debit');
  const [category, setCategory] = useState('General');
  const [description, setDescription] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('GPay');
  const [bankId, setBankId] = useState('sbi');

  const [customCategories, setCustomCategories] = useState(() =>
    loadCustomList('crownledger_custom_categories')
  );
  const [customMethods, setCustomMethods] = useState(() =>
    loadCustomList('crownledger_custom_methods')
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
    if (
      val &&
      !categoryOptions.some((c) => c.toLowerCase() === val.toLowerCase())
    ) {
      const next = [...customCategories, val];
      setCustomCategories(next);
      localStorage.setItem('crownledger_custom_categories', JSON.stringify(next));
    }
  };

  const handlePaymentMethodChange = (val) => {
    setPaymentMethod(val);
    if (
      val &&
      !paymentMethodOptions.some((m) => m.toLowerCase() === val.toLowerCase())
    ) {
      const next = [...customMethods, val];
      setCustomMethods(next);
      localStorage.setItem('crownledger_custom_methods', JSON.stringify(next));
    }
  };

  useEffect(() => {
    if (editTx && isOpen) {
      setAmount(editTx.amount || '');
      setPurpose(editTx.purpose || '');
      setType(editTx.type || 'debit');
      setCategory(editTx.category || 'General');
      setDescription(editTx.description || '');
      setPaymentMethod(editTx.payment_method || 'GPay');
      setBankId(editTx.bank_id || 'sbi');
    } else if (isOpen) {
      setAmount('');
      setPurpose('');
      setType('debit');
      setCategory('General');
      setDescription('');
      setPaymentMethod('GPay');
      setBankId('sbi');
    }
  }, [editTx, isOpen]);

  if (!isOpen) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!amount || !purpose) return;

    const dateObj = new Date();
    const dateStr = dateObj.toLocaleDateString('en-GB');
    const timeStr = dateObj.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

    const newTx = {
      amount,
      purpose: purpose.trim(),
      type,
      date: editTx ? editTx.date : dateStr,
      time: editTx ? editTx.time : timeStr,
      category: category || 'General',
      payment_method: paymentMethod || 'GPay',
      bank_id: bankId,
      description: description.trim()
    };

    try {
      if (editTx) {
        const txRef = ref(database, 'expense_data_history/' + editTx.id);
        await update(txRef, newTx);
      } else {
        const expenseRef = ref(database, 'expense_data_history');
        await push(expenseRef, newTx);
      }

      setAmount('');
      setPurpose('');
      setType('debit');
      setCategory('General');
      setDescription('');
      setPaymentMethod('GPay');
      setBankId('sbi');
      onClose();

      Swal.fire({
        title: editTx ? 'Transaction Updated' : 'Transaction Saved',
        text: `${type === 'credit' ? '+' : '-'}₹${amount} for ${purpose}`,
        icon: 'success',
        toast: true,
        position: 'top-end',
        showConfirmButton: false,
        timer: 2600,
        timerProgressBar: true
      });
    } catch (error) {
      console.error('Error adding transaction: ', error);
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
        className="bg-white dark:bg-[#11151E] w-full max-w-md rounded-t-3xl sm:rounded-3xl shadow-2xl flex flex-col max-h-[92dvh] overflow-hidden border border-slate-200 dark:border-white/[0.1]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Compact Sticky Header */}
        <div className="px-5 py-3.5 border-b border-slate-100 dark:border-white/[0.07] flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-amber-500/10 dark:bg-amber-400/15 border border-amber-500/25 dark:border-amber-400/30 text-amber-600 dark:text-amber-400 flex items-center justify-center">
              {editTx ? <LuPencil className="w-4 h-4" /> : <LuPlus className="w-4 h-4" />}
            </div>
            <h2 className="text-slate-900 dark:text-white text-[15.5px] font-bold tracking-tight">
              {editTx ? 'Edit Transaction' : 'New Transaction'}
            </h2>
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
          {/* Type Switcher */}
          <div className="flex bg-slate-100 dark:bg-[#090B10] rounded-xl p-1 gap-1 border border-slate-200/70 dark:border-white/[0.07]">
            <button
              type="button"
              onClick={() => setType('debit')}
              className={`flex-1 py-2 text-[13px] font-semibold rounded-lg transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                type === 'debit'
                  ? 'bg-white dark:bg-rose-500/15 text-rose-600 dark:text-rose-400 border border-slate-200/80 dark:border-rose-500/30 shadow-sm dark:shadow-none'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white border border-transparent'
              }`}
            >
              <LuArrowUpRight className="w-4 h-4" />
              <span>Expense</span>
            </button>
            <button
              type="button"
              onClick={() => setType('credit')}
              className={`flex-1 py-2 text-[13px] font-semibold rounded-lg transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                type === 'credit'
                  ? 'bg-white dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-slate-200/80 dark:border-emerald-500/30 shadow-sm dark:shadow-none'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white border border-transparent'
              }`}
            >
              <LuArrowDownLeft className="w-4 h-4" />
              <span>Income</span>
            </button>
          </div>

          {/* Compact Amount Input */}
          <div className="relative flex items-center justify-center">
            <span className={`absolute left-3 text-2xl font-light ${type === 'debit' ? 'text-rose-500 dark:text-rose-400' : 'text-emerald-500 dark:text-emerald-400'}`}>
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
                  : 'border-slate-200 dark:border-white/10 focus:border-emerald-500 dark:focus:border-emerald-400'
              }`}
              placeholder="0"
            />
          </div>

          {/* Single-Row Compact Bank Account Selector */}
          <div>
            <label className="text-[11px] uppercase tracking-wider font-bold text-slate-500 dark:text-slate-400 block mb-1.5">
              Bank Account
            </label>
            <div className="grid grid-cols-4 gap-2">
              {BANKS.map((bank) => {
                const isSelected = bankId === bank.id;
                return (
                  <button
                    key={bank.id}
                    type="button"
                    onClick={() => setBankId(bank.id)}
                    className={`flex flex-col items-center justify-center gap-1 py-2 px-1 rounded-xl border transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-amber-500/10 border-amber-500 dark:border-amber-400 shadow-sm'
                        : 'bg-slate-50 dark:bg-[#090B10] border-slate-200 dark:border-white/[0.08] hover:border-slate-300 dark:hover:border-white/[0.18]'
                    }`}
                  >
                    <div className="w-8 h-8 rounded-full bg-white flex items-center justify-center overflow-hidden shadow-sm border border-slate-200/70 dark:border-white/10">
                      <img src={bank.icon} alt={bank.shortName} className="w-full h-full object-cover" />
                    </div>
                    <span className={`text-[10.5px] font-semibold truncate max-w-full ${isSelected ? 'text-amber-600 dark:text-amber-400' : 'text-slate-700 dark:text-slate-300'}`}>
                      {bank.shortName}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Title / Merchant */}
          <div>
            <label className="text-[11px] uppercase tracking-wider font-bold text-slate-500 dark:text-slate-400 block mb-1.5">
              Title / Merchant
            </label>
            <div className="relative">
              <LuStore className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
              <input
                type="text"
                required
                value={purpose}
                onChange={(e) => setPurpose(e.target.value)}
                className="w-full h-10 pl-9 pr-3 bg-slate-50 dark:bg-[#090B10] rounded-xl border border-slate-200 dark:border-white/[0.08] text-slate-900 dark:text-white text-[13px] font-medium focus:outline-none focus:border-amber-500 dark:focus:border-amber-400/50 transition-colors placeholder:text-slate-400 dark:placeholder:text-slate-600"
                placeholder="e.g. Swiggy, ATM, Uber, Salary"
              />
            </div>
          </div>

          {/* Searchable & Creatable Category + Payment Method */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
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

            <ComboboxField
              label="Payment Method"
              value={paymentMethod}
              onChange={handlePaymentMethodChange}
              options={paymentMethodOptions}
              placeholder="Select method..."
              searchPlaceholder="Search or add method..."
              allowCreate
              icon={LuCreditCard}
            />
          </div>

          {/* Optional Note */}
          <div className="relative pb-1">
            <LuFileText className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full h-10 pl-9 pr-3 bg-slate-50 dark:bg-[#090B10] rounded-xl border border-slate-200 dark:border-white/[0.08] text-slate-900 dark:text-white text-[13px] focus:outline-none focus:border-amber-500 dark:focus:border-amber-400/50 transition-colors placeholder:text-slate-400 dark:placeholder:text-slate-600"
              placeholder="Optional note..."
            />
          </div>
        </form>

        {/* Sticky Footer Actions (always reachable on mobile!) */}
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
              type === 'debit'
                ? 'bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-100 text-white dark:text-slate-950'
                : 'bg-emerald-600 hover:bg-emerald-500 dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white dark:text-slate-950'
            }`}
          >
            <LuCheck className="w-4 h-4" />
            <span>{editTx ? 'Update' : 'Save Transaction'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};

export default QuickAddModal;
