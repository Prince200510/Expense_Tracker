import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  LuCrown,
  LuPencil,
  LuArrowDownLeft,
  LuArrowUpRight,
  LuArrowLeftRight,
  LuChevronRight,
  LuSlidersHorizontal,
  LuShoppingBag,
  LuWallet,
  LuTarget,
  LuX,
  LuCalendar,
  LuReceipt
} from 'react-icons/lu';
import { calculateAnalytics, calculateAccountBalances, parseTxDate } from '../../utils/analytics';
import { BANKS, getBankById } from '../../utils/banks';
import { useTheme } from '../../contexts/ThemeContext';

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
  onResetBalance,
  onSyncBalance,
  onUpdateBudgetCap
}) => {
  const { theme } = useTheme();
  const [isBalanceModalOpen, setIsBalanceModalOpen] = useState(false);
  const [balanceInput, setBalanceInput] = useState('');
  const [isBudgetModalOpen, setIsBudgetModalOpen] = useState(false);
  const [budgetInput, setBudgetInput] = useState('');

  const today = new Date();
  const activeDate = selectedDate || today;

  const allTimeAnalytics = calculateAnalytics(allTransactions || []);
  const accountBalances = calculateAccountBalances(allTransactions || []);
  const activeAccounts = BANKS.filter((b) => typeof accountBalances[b.id] === 'number' && accountBalances[b.id] !== 0);
  const currentMonthTransactions = (allTransactions || []).filter((tx) => {
    if (!tx.date) return false;
    const txDate = parseTxDate(tx.date);
    return txDate.getMonth() === activeDate.getMonth() && txDate.getFullYear() === activeDate.getFullYear();
  });

  const currentMonthAnalytics = calculateAnalytics(currentMonthTransactions);

  const rawBalance = allTimeAnalytics?.totalNetWorth || 0;
  const effectiveBalance = Number((rawBalance + (balanceOffset || 0)).toFixed(2));
  const surplusNum = effectiveBalance === 0 ? 0 : effectiveBalance;
  const inflowNum = currentMonthAnalytics?.totalInflow || 0;
  const outflowNum = currentMonthAnalytics?.totalOutflow || 0;
  const activeBudgetCap = Number(budgetCap) || 0;
  const remainingBudget = activeBudgetCap - outflowNum;
  const spentPct = activeBudgetCap > 0 ? Math.min(Math.max((outflowNum / activeBudgetCap) * 100, 0), 100) : 0;

  const balance = surplusNum.toLocaleString('en-IN');
  const income = inflowNum.toLocaleString('en-IN');
  const expenses = outflowNum.toLocaleString('en-IN');

  let runningBalance = surplusNum;
  const transactionsWithBalance = (transactions || []).map((tx) => {
    const balanceAtTime = runningBalance;
    const isIncome = tx.type === 'credit';
    const isTransfer = tx.type === 'transfer';
    const amount = Number(tx.amount || 0);
    if (!isTransfer) {
      if (isIncome) {
        runningBalance -= amount;
      } else {
        runningBalance += amount;
      }
    }
    return { ...tx, balanceAtTime };
  });

  const cycleTimeFilter = () => {
    const filters = ['7D', '30D', '3M', '6M', '1Y', 'YTD'];
    const currentIndex = filters.indexOf(timeFilter || '6M');
    const nextIndex = (currentIndex + 1) % filters.length;
    if (setTimeFilter) setTimeFilter(filters[nextIndex]);
  };

  const openBalanceModal = () => {
    setBalanceInput(String(surplusNum));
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
      {/* Month & Period Row */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 px-3 h-9 rounded-xl bg-white dark:bg-[#11151E] border border-slate-200/90 dark:border-white/[0.08] shadow-sm dark:shadow-none">
          <LuCalendar className="w-3.5 h-3.5 text-amber-500 dark:text-amber-400" />
          <input
            type="month"
            className="bg-transparent text-slate-700 dark:text-slate-200 text-[12.5px] font-medium outline-none cursor-pointer"
            style={{ colorScheme: theme }}
            value={`${activeDate.getFullYear()}-${String(activeDate.getMonth() + 1).padStart(2, '0')}`}
            onChange={(e) => {
              if (e.target.value) {
                const [year, month] = e.target.value.split('-');
                setSelectedDate(new Date(year, month - 1, 1));
              }
            }}
          />
        </div>

        <button
          type="button"
          onClick={cycleTimeFilter}
          className="flex items-center gap-1.5 px-3.5 h-9 rounded-xl bg-white dark:bg-[#11151E] border border-slate-200/90 dark:border-white/[0.08] text-slate-700 dark:text-slate-200 text-[12.5px] font-semibold shadow-sm dark:shadow-none active:scale-95 transition-transform"
        >
          <LuSlidersHorizontal className="w-3.5 h-3.5 text-amber-500 dark:text-amber-400" />
          <span>{timeFilter || '6M'}</span>
        </button>
      </div>

      {/* Balance Card */}
      <div className="relative overflow-hidden rounded-2xl bg-white dark:bg-[#11151E] border border-amber-400/40 dark:border-amber-400/20 shadow-sm dark:shadow-none p-5">
        <div className="absolute -right-10 -top-10 w-36 h-36 bg-amber-400/[0.08] rounded-full blur-2xl pointer-events-none" />
        <div className="relative z-10 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-amber-500/10 dark:bg-amber-400/15 border border-amber-500/25 dark:border-amber-400/25 text-amber-600 dark:text-amber-400 flex items-center justify-center">
              <LuCrown className="w-4 h-4" />
            </div>
            <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Total Balance</span>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={openBalanceModal}
              className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/[0.08] text-slate-600 dark:text-slate-200 flex items-center justify-center"
              title="Edit Total Balance"
            >
              <LuPencil className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="relative z-10 mt-4 text-[34px] font-bold text-slate-900 dark:text-white tracking-tight font-tabular leading-none">
          ₹{balance}
        </div>
      </div>

      {/* Active Accounts Strip */}
      {activeAccounts.length > 0 && (
        <div className="flex items-center gap-2 overflow-x-auto pb-0.5">
          {activeAccounts.map((acc) => {
            const bal = accountBalances[acc.id] || 0;
            return (
              <div
                key={acc.id}
                className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-white dark:bg-[#11151E] border border-slate-200/80 dark:border-white/[0.07] shrink-0"
              >
                <span className="w-5 h-5 rounded-full bg-white overflow-hidden shrink-0">
                  <img src={acc.icon} alt={acc.shortName} className="w-full h-full object-cover" />
                </span>
                <span className="text-[11.5px] font-semibold text-slate-500 dark:text-slate-400">{acc.shortName}</span>
                <span className={`text-[12.5px] font-bold font-tabular ${bal >= 0 ? 'text-slate-900 dark:text-white' : 'text-rose-600 dark:text-rose-400'}`}>
                  ₹{bal.toLocaleString('en-IN')}
                </span>
              </div>
            );
          })}
        </div>
      )}

      {/* Income / Expenses */}
      <div className="grid grid-cols-2 gap-3">
        <div className="p-4 rounded-2xl bg-white dark:bg-[#11151E] border border-slate-200/80 dark:border-white/[0.07] shadow-sm dark:shadow-none">
          <div className="flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400 mb-2">
            <LuArrowDownLeft className="w-4 h-4" />
            <span className="text-[11.5px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">Income</span>
          </div>
          <div className="text-slate-900 dark:text-white font-bold text-[20px] font-tabular">₹{income}</div>
        </div>

        <div className="p-4 rounded-2xl bg-white dark:bg-[#11151E] border border-slate-200/80 dark:border-white/[0.07] shadow-sm dark:shadow-none">
          <div className="flex items-center gap-1.5 text-rose-600 dark:text-rose-400 mb-2">
            <LuArrowUpRight className="w-4 h-4" />
            <span className="text-[11.5px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">Expenses</span>
          </div>
          <div className="text-slate-900 dark:text-white font-bold text-[20px] font-tabular">₹{expenses}</div>
        </div>
      </div>

      {/* Remaining Budget Card */}
      <div className="p-4 rounded-2xl bg-white dark:bg-[#11151E] border border-slate-200/80 dark:border-white/[0.07] shadow-sm dark:shadow-none">
        <div className="flex items-center justify-between mb-2.5">
          <div>
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 block">Budget Left</span>
            <div className="flex items-baseline gap-2 mt-0.5">
              <span className={`font-bold text-[20px] font-tabular ${remainingBudget >= 0 ? 'text-slate-900 dark:text-white' : 'text-rose-600 dark:text-rose-400'}`}>
                ₹{remainingBudget.toLocaleString('en-IN')}
              </span>
              <span className="text-[12px] text-slate-400 dark:text-slate-500 font-tabular">of ₹{activeBudgetCap.toLocaleString('en-IN')}</span>
            </div>
          </div>
          <button
            type="button"
            onClick={openBudgetModal}
            className="inline-flex items-center gap-1 px-3 h-8 rounded-lg bg-slate-100 dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/[0.08] text-slate-700 dark:text-slate-200 text-[12px] font-semibold"
          >
            <LuPencil className="w-3 h-3 text-amber-500 dark:text-amber-400" />
            <span>Edit</span>
          </button>
        </div>
        <div className="w-full h-1.5 bg-slate-100 dark:bg-white/[0.07] rounded-full overflow-hidden">
          <div
            className={`h-full rounded-full ${spentPct > 90 ? 'bg-rose-500' : spentPct > 70 ? 'bg-amber-400' : 'bg-gradient-to-r from-amber-400 to-emerald-400'}`}
            style={{ width: `${spentPct}%` }}
          />
        </div>
      </div>

      {/* Recent Activity */}
      <div className="pt-1 space-y-3">
        <div className="flex items-center justify-between px-1">
          <h3 className="text-slate-900 dark:text-white font-bold text-[15px]">Recent Activity</h3>
          <Link to="/expense/transactions" className="text-[12.5px] font-semibold text-amber-600 dark:text-amber-400 flex items-center gap-0.5">
            <span>View All</span>
            <LuChevronRight className="w-4 h-4" />
          </Link>
        </div>

        <div className="space-y-2.5">
          {transactionsWithBalance.length > 0 ? (
            transactionsWithBalance.slice(0, 6).map((tx) => {
              const isIncome = tx.type === 'credit';
              const isTransfer = tx.type === 'transfer';
              const bank = getBankById(tx.bank_id);
              const fromBank = isTransfer ? getBankById(tx.from_account_id || tx.bank_id) : null;
              const toBank = isTransfer ? getBankById(tx.to_account_id) : null;
              return (
                <div
                  key={tx.id}
                  className="flex items-center justify-between p-3.5 bg-white dark:bg-[#11151E] rounded-2xl border border-slate-200/80 dark:border-white/[0.07] shadow-sm dark:shadow-none"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border ${
                        isIncome
                          ? 'bg-emerald-50 dark:bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-200/70 dark:border-emerald-500/20'
                          : isTransfer
                          ? 'bg-sky-50 dark:bg-sky-500/10 text-sky-600 dark:text-sky-400 border-sky-200/70 dark:border-sky-500/20'
                          : 'bg-slate-100 dark:bg-white/[0.04] text-slate-600 dark:text-slate-300 border-slate-200/70 dark:border-white/[0.08]'
                      }`}
                    >
                      {isIncome ? <LuWallet className="w-[17px] h-[17px]" /> : isTransfer ? <LuArrowLeftRight className="w-[17px] h-[17px]" /> : <LuShoppingBag className="w-[17px] h-[17px]" />}
                    </div>
                    <div className="min-w-0">
                      <div className="text-slate-900 dark:text-white font-semibold text-[14px] truncate">
                        {tx.purpose || tx.description || 'Transaction'}
                      </div>
                      <div className="flex items-center gap-1.5 text-slate-400 dark:text-slate-500 text-[12px] truncate mt-0.5">
                        {isTransfer ? (
                          <span className="truncate text-sky-600 dark:text-sky-400">
                            {fromBank?.shortName || 'From'} → {toBank?.shortName || 'To'} • {tx.date}
                          </span>
                        ) : (
                          <>
                            {bank && (
                              <span className="w-4 h-4 rounded-full bg-white border border-slate-200/70 dark:border-white/10 flex items-center justify-center shrink-0 overflow-hidden">
                                <img src={bank.icon} alt={bank.shortName} className="w-full h-full object-cover" />
                              </span>
                            )}
                            <span className="truncate">
                              {bank ? `${bank.shortName} • ` : ''}{tx.payment_method || 'Transfer'} • {tx.date}
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="text-right shrink-0 ml-2">
                    <div className={`font-bold text-[14px] font-tabular ${isIncome ? 'text-emerald-600 dark:text-emerald-400' : isTransfer ? 'text-sky-600 dark:text-sky-400' : 'text-rose-600 dark:text-rose-400'}`}>
                      {isIncome ? '+' : isTransfer ? '' : '-'}₹{Number(tx.amount || 0).toLocaleString('en-IN')}
                    </div>
                    <div className="text-[11px] text-slate-400 dark:text-slate-500 font-tabular">
                      Bal ₹{Number(tx.balanceAtTime || 0).toLocaleString('en-IN')}
                    </div>
                  </div>
                </div>
              );
            })
          ) : (
            <div className="py-10 px-6 text-center bg-white dark:bg-[#11151E] rounded-2xl border border-slate-200/80 dark:border-white/[0.07]">
              <div className="w-11 h-11 rounded-2xl bg-slate-100 dark:bg-white/[0.04] border border-slate-200/70 dark:border-white/[0.07] text-slate-400 dark:text-slate-500 flex items-center justify-center mx-auto mb-2.5">
                <LuReceipt className="w-5 h-5" />
              </div>
              <p className="text-[14px] font-semibold text-slate-800 dark:text-slate-200">No activity yet</p>
              <p className="text-[12px] text-slate-500 mt-1">Tap the + button below to add your first transaction.</p>
            </div>
          )}
        </div>
      </div>

      {/* EDIT BALANCE MODAL */}
      {isBalanceModalOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 dark:bg-black/75 backdrop-blur-sm p-4">
          <div className="bg-white dark:bg-[#11151E] w-full max-w-sm rounded-3xl shadow-2xl overflow-hidden border border-slate-200 dark:border-white/[0.1]">
            <div className="px-5 py-4 border-b border-slate-100 dark:border-white/[0.07] flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-amber-500/10 dark:bg-amber-400/15 text-amber-600 dark:text-amber-400 flex items-center justify-center">
                  <LuWallet className="w-4 h-4" />
                </div>
                <h3 className="text-slate-900 dark:text-white text-[15px] font-bold">Edit Total Balance</h3>
              </div>
              <button type="button" onClick={() => setIsBalanceModalOpen(false)} className="w-8 h-8 rounded-full bg-slate-100 dark:bg-white/[0.06] flex items-center justify-center text-slate-500 dark:text-slate-400">
                <LuX className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleBalanceSubmit} className="p-5 space-y-4">
              <div>
                <label className="text-[11px] uppercase font-bold text-slate-500 dark:text-slate-400 block mb-1.5">Balance (₹)</label>
                <input
                  type="number"
                  step="any"
                  required
                  autoFocus
                  value={balanceInput}
                  onChange={(e) => setBalanceInput(e.target.value)}
                  className="w-full h-11 px-3.5 bg-slate-50 dark:bg-[#090B10] rounded-xl border border-slate-200 dark:border-white/[0.1] text-slate-900 dark:text-white font-bold font-tabular focus:outline-none focus:border-amber-500 dark:focus:border-amber-400/60"
                />
              </div>
              <div className="flex items-center justify-between gap-2 pt-1">
                <div className="flex items-center gap-2">
                  {balanceOffset !== 0 && (
                    <button
                      type="button"
                      onClick={async () => {
                        if (onSyncBalance) await onSyncBalance();
                        setIsBalanceModalOpen(false);
                      }}
                      className="px-2.5 h-9 rounded-xl bg-slate-100 dark:bg-white/[0.06] text-slate-700 dark:text-slate-300 text-[12px] font-semibold"
                    >
                      Sync
                    </button>
                  )}
                </div>
                <button type="submit" className="px-5 h-9 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-950 text-[13px] font-bold">
                  Save
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* EDIT BUDGET MODAL */}
      {isBudgetModalOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 dark:bg-black/75 backdrop-blur-sm p-4">
          <div className="bg-white dark:bg-[#11151E] w-full max-w-sm rounded-3xl shadow-2xl overflow-hidden border border-slate-200 dark:border-white/[0.1]">
            <div className="px-5 py-4 border-b border-slate-100 dark:border-white/[0.07] flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-amber-500/10 dark:bg-amber-400/15 text-amber-600 dark:text-amber-400 flex items-center justify-center">
                  <LuTarget className="w-4 h-4" />
                </div>
                <h3 className="text-slate-900 dark:text-white text-[15px] font-bold">Edit Monthly Budget</h3>
              </div>
              <button type="button" onClick={() => setIsBudgetModalOpen(false)} className="w-8 h-8 rounded-full bg-slate-100 dark:bg-white/[0.06] flex items-center justify-center text-slate-500 dark:text-slate-400">
                <LuX className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleBudgetSubmit} className="p-5 space-y-4">
              <div>
                <label className="text-[11px] uppercase font-bold text-slate-500 dark:text-slate-400 block mb-1.5">Monthly Cap (₹)</label>
                <input
                  type="number"
                  min="0"
                  step="any"
                  required
                  autoFocus
                  value={budgetInput}
                  onChange={(e) => setBudgetInput(e.target.value)}
                  className="w-full h-11 px-3.5 bg-slate-50 dark:bg-[#090B10] rounded-xl border border-slate-200 dark:border-white/[0.1] text-slate-900 dark:text-white font-bold font-tabular focus:outline-none focus:border-amber-500 dark:focus:border-amber-400/60"
                />
              </div>
              <div className="flex items-center justify-end gap-2 pt-1">
                <button type="button" onClick={() => setIsBudgetModalOpen(false)} className="px-3.5 h-9 rounded-xl text-slate-500 dark:text-slate-400 text-[13px] font-semibold">
                  Cancel
                </button>
                <button type="submit" className="px-5 h-9 rounded-xl bg-amber-500 dark:bg-amber-400 text-slate-950 text-[13px] font-bold">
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
