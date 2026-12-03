import React, { useState, useEffect } from 'react';
import { ref, push, update } from "firebase/database";
import { database } from '../../services/firebase';
import { BANKS } from '../../utils/banks';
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
  LuChevronDown,
  LuCheck
} from 'react-icons/lu';

const QuickAddModal = ({ isOpen, onClose, editTx }) => {
  const [amount, setAmount] = useState('');
  const [purpose, setPurpose] = useState('');
  const [type, setType] = useState('debit');
  const [category, setCategory] = useState('');
  const [description, setDescription] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('GPay');
  const [bankId, setBankId] = useState('sbi');

  useEffect(() => {
    if (editTx && isOpen) {
      setAmount(editTx.amount || '');
      setPurpose(editTx.purpose || '');
      setType(editTx.type || 'debit');
      setCategory(editTx.category || '');
      setDescription(editTx.description || '');
      setPaymentMethod(editTx.payment_method || 'GPay');
      setBankId(editTx.bank_id || 'sbi');
    } else if (isOpen) {
      setAmount('');
      setPurpose('');
      setType('debit');
      setCategory('');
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
      purpose,
      type,
      date: editTx ? editTx.date : dateStr,
      time: editTx ? editTx.time : timeStr,
      category: category || 'General',
      payment_method: paymentMethod,
      bank_id: bankId,
      description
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
      setCategory('');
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
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 dark:bg-black/75 backdrop-blur-sm p-4">
      <div className="bg-white dark:bg-[#11151E] w-full max-w-lg rounded-3xl shadow-2xl flex flex-col overflow-hidden border border-slate-200 dark:border-white/[0.1]">
        {/* Header */}
        <div className="px-6 py-5 border-b border-slate-100 dark:border-white/[0.07] flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500/10 dark:bg-amber-400/15 border border-amber-500/25 dark:border-amber-400/30 text-amber-600 dark:text-amber-400 flex items-center justify-center">
              {editTx ? <LuPencil className="w-[18px] h-[18px]" /> : <LuPlus className="w-5 h-5" />}
            </div>
            <div>
              <h2 className="text-slate-900 dark:text-white text-[17px] font-bold tracking-tight">
                {editTx ? 'Edit Transaction' : 'New Transaction'}
              </h2>
              <p className="text-slate-500 dark:text-slate-400 text-[12px] mt-0.5">Record an expense or income entry</p>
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

        <form onSubmit={handleSubmit} className="p-6 flex flex-col gap-5">
          {/* Type Switcher */}
          <div className="flex bg-slate-100 dark:bg-[#090B10] rounded-2xl p-1 gap-1 border border-slate-200/70 dark:border-white/[0.07]">
            <button
              type="button"
              onClick={() => setType('debit')}
              className={`flex-1 py-2.5 text-[13.5px] font-semibold rounded-xl transition-all flex items-center justify-center gap-2 cursor-pointer ${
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
              className={`flex-1 py-2.5 text-[13.5px] font-semibold rounded-xl transition-all flex items-center justify-center gap-2 cursor-pointer ${
                type === 'credit'
                  ? 'bg-white dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-slate-200/80 dark:border-emerald-500/30 shadow-sm dark:shadow-none'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white border border-transparent'
              }`}
            >
              <LuArrowDownLeft className="w-4 h-4" />
              <span>Income</span>
            </button>
          </div>

          {/* Amount Input */}
          <div className="relative flex items-center justify-center py-2">
            <span className={`absolute left-2 text-3xl font-light ${type === 'debit' ? 'text-rose-500 dark:text-rose-400' : 'text-emerald-500 dark:text-emerald-400'}`}>
              ₹
            </span>
            <input
              type="number"
              step="any"
              required
              autoFocus
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className={`w-full bg-transparent border-b-2 text-center text-5xl font-bold font-tabular tracking-tight focus:outline-none transition-colors pb-2 text-slate-900 dark:text-white ${
                type === 'debit' ? 'border-slate-200 dark:border-white/10 focus:border-rose-500 dark:focus:border-rose-400' : 'border-slate-200 dark:border-white/10 focus:border-emerald-500 dark:focus:border-emerald-400'
              }`}
              placeholder="0"
            />
          </div>

          {/* Bank Account Selector */}
          <div>
            <label className="text-[11px] uppercase tracking-wider font-bold text-slate-500 dark:text-slate-400 block mb-2">
              Bank Account
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {BANKS.map((bank) => {
                const isSelected = bankId === bank.id;
                return (
                  <button
                    key={bank.id}
                    type="button"
                    onClick={() => setBankId(bank.id)}
                    className={`flex flex-col items-center justify-center gap-1.5 p-2.5 rounded-xl border transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-amber-500/10 border-amber-500 dark:border-amber-400 shadow-sm'
                        : 'bg-slate-50 dark:bg-[#090B10] border-slate-200 dark:border-white/[0.08] hover:border-slate-300 dark:hover:border-white/[0.18]'
                    }`}
                  >
                    <div className="w-9 h-9 rounded-full bg-white flex items-center justify-center overflow-hidden shadow-sm border border-slate-200/70 dark:border-white/10">
                      <img src={bank.icon} alt={bank.shortName} className="w-full h-full object-cover" />
                    </div>
                    <span className={`text-[11.5px] font-semibold truncate max-w-full ${isSelected ? 'text-amber-600 dark:text-amber-400' : 'text-slate-700 dark:text-slate-300'}`}>
                      {bank.shortName}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Fields */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="sm:col-span-2">
              <label className="text-[11px] uppercase tracking-wider font-bold text-slate-500 dark:text-slate-400 block mb-1.5">
                Title / Merchant
              </label>
              <div className="relative">
                <LuStore className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
                <input
                  type="text"
                  required
                  value={purpose}
                  onChange={(e) => setPurpose(e.target.value)}
                  className="w-full h-11 pl-10 pr-4 bg-slate-50 dark:bg-[#090B10] rounded-xl border border-slate-200 dark:border-white/[0.08] text-slate-900 dark:text-white text-[13.5px] font-medium focus:outline-none focus:border-amber-500 dark:focus:border-amber-400/50 transition-colors placeholder:text-slate-400 dark:placeholder:text-slate-600"
                  placeholder="e.g. Swiggy, Uber, Salary"
                />
              </div>
            </div>

            <div>
              <label className="text-[11px] uppercase tracking-wider font-bold text-slate-500 dark:text-slate-400 block mb-1.5">
                Category
              </label>
              <div className="relative">
                <LuTag className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full h-11 pl-10 pr-8 bg-slate-50 dark:bg-[#090B10] rounded-xl border border-slate-200 dark:border-white/[0.08] text-slate-900 dark:text-white text-[13.5px] font-medium focus:outline-none focus:border-amber-500 dark:focus:border-amber-400/50 appearance-none"
                >
                  <option value="">General</option>
                  <option value="Food">Food &amp; Dining</option>
                  <option value="Housing">Housing</option>
                  <option value="Transport">Transport</option>
                  <option value="Entertainment">Entertainment</option>
                  <option value="Salary">Salary / Income</option>
                </select>
                <LuChevronDown className="w-4 h-4 absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500 pointer-events-none" />
              </div>
            </div>

            <div>
              <label className="text-[11px] uppercase tracking-wider font-bold text-slate-500 dark:text-slate-400 block mb-1.5">
                Payment Method
              </label>
              <div className="relative">
                <LuCreditCard className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
                <select
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value)}
                  className="w-full h-11 pl-10 pr-8 bg-slate-50 dark:bg-[#090B10] rounded-xl border border-slate-200 dark:border-white/[0.08] text-slate-900 dark:text-white text-[13.5px] font-medium focus:outline-none focus:border-amber-500 dark:focus:border-amber-400/50 appearance-none"
                >
                  <option value="GPay">GPay</option>
                  <option value="PhonePe">PhonePe</option>
                  <option value="Cash">Cash</option>
                  <option value="Credit Card">Credit Card</option>
                  <option value="Debit Card">Debit Card</option>
                  <option value="Bank Transfer">Bank Transfer</option>
                </select>
                <LuChevronDown className="w-4 h-4 absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500 pointer-events-none" />
              </div>
            </div>

            <div className="sm:col-span-2">
              <div className="relative">
                <LuFileText className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
                <input
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full h-11 pl-10 pr-4 bg-slate-50 dark:bg-[#090B10] rounded-xl border border-slate-200 dark:border-white/[0.08] text-slate-900 dark:text-white text-[13.5px] focus:outline-none focus:border-amber-500 dark:focus:border-amber-400/50 transition-colors placeholder:text-slate-400 dark:placeholder:text-slate-600"
                  placeholder="Optional note..."
                />
              </div>
            </div>
          </div>

          {/* Actions */}
          <div className="flex justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 h-11 rounded-xl text-[13.5px] font-semibold text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-white/[0.06] transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className={`px-6 h-11 rounded-xl text-[13.5px] font-bold active:scale-[0.98] transition-all flex items-center gap-2 cursor-pointer ${
                type === 'debit'
                  ? 'bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-100 text-white dark:text-slate-950'
                  : 'bg-emerald-600 hover:bg-emerald-500 dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white dark:text-slate-950'
              }`}
            >
              <LuCheck className="w-4 h-4" />
              <span>{editTx ? 'Update' : 'Save Transaction'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default QuickAddModal;
