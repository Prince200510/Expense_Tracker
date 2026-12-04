import React, { useState, useEffect, useMemo } from 'react';
import { BANKS } from '../../utils/banks';
import { LuWallet, LuX, LuRotateCcw, LuCheck } from 'react-icons/lu';

const AccountBalancesModal = ({
  isOpen,
  onClose,
  accountBalances = {},
  rawAccountBalances = {},
  hasCustomOffsets = false,
  focusBankId = null,
  onSave,
  onSyncAll
}) => {
  const [inputs, setInputs] = useState({});

  useEffect(() => {
    if (!isOpen) return;
    const initial = {};
    BANKS.forEach((b) => {
      const val = Number(accountBalances[b.id] || 0);
      initial[b.id] = String(val);
    });
    setInputs(initial);
  }, [isOpen, accountBalances]);

  const combinedTotal = useMemo(() => {
    return BANKS.reduce((sum, b) => {
      const n = Number(inputs[b.id]);
      return sum + (Number.isNaN(n) ? 0 : n);
    }, 0);
  }, [inputs]);

  if (!isOpen) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (onSave) {
      await onSave(inputs);
    }
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-[120] flex items-end sm:items-center justify-center bg-black/60 dark:bg-black/75 backdrop-blur-sm sm:p-4"
      onClick={onClose}
    >
      <div
        className="bg-white dark:bg-[#11151E] w-full max-w-md rounded-t-3xl sm:rounded-3xl shadow-2xl flex flex-col max-h-[90dvh] overflow-hidden border border-slate-200 dark:border-white/[0.1]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-100 dark:border-white/[0.07] flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-amber-500/10 dark:bg-amber-400/15 border border-amber-500/25 dark:border-amber-400/30 text-amber-600 dark:text-amber-400 flex items-center justify-center">
              <LuWallet className="w-[18px] h-[18px]" />
            </div>
            <div>
              <h3 className="text-[15.5px] font-bold text-slate-900 dark:text-white leading-tight">
                Manage Bank Balances
              </h3>
              <p className="text-[12px] text-slate-500 dark:text-slate-400 mt-0.5">
                Set each account&apos;s real balance · transactions stay intact
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 dark:bg-white/[0.06] dark:hover:bg-white/[0.12] text-slate-500 dark:text-slate-300 flex items-center justify-center cursor-pointer transition-colors"
            aria-label="Close"
          >
            <LuX className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Bank List */}
        <form id="account-balances-form" onSubmit={handleSubmit} className="flex-1 overflow-y-auto px-5 py-4 space-y-2.5">
          {BANKS.map((bank) => {
            const rawVal = Number(rawAccountBalances[bank.id] || 0);
            const isHighlighted = focusBankId && focusBankId === bank.id;
            return (
              <div
                key={bank.id}
                className={`p-3 rounded-2xl border flex items-center justify-between gap-3 transition-colors ${
                  isHighlighted
                    ? 'bg-amber-500/[0.07] border-amber-500/40 dark:border-amber-400/40'
                    : 'bg-slate-50/80 dark:bg-[#0B0E15] border-slate-200/70 dark:border-white/[0.07]'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="w-8 h-8 rounded-full bg-white border border-slate-200 dark:border-white/10 overflow-hidden shrink-0 flex items-center justify-center shadow-sm">
                    <img src={bank.icon} alt={bank.shortName} className="w-full h-full object-cover" />
                  </span>
                  <div className="min-w-0">
                    <div className="text-[13.5px] font-semibold text-slate-900 dark:text-white truncate">
                      {bank.shortName}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 font-tabular">
                      From txns: ₹{rawVal.toLocaleString('en-IN')}
                    </div>
                  </div>
                </div>

                <div className="relative w-32 shrink-0">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-[13px] font-semibold text-slate-400 dark:text-slate-500 pointer-events-none">
                    ₹
                  </span>
                  <input
                    type="number"
                    step="any"
                    autoFocus={Boolean(isHighlighted)}
                    value={inputs[bank.id] ?? ''}
                    onChange={(e) =>
                      setInputs((prev) => ({
                        ...prev,
                        [bank.id]: e.target.value
                      }))
                    }
                    className="w-full h-10 pl-7 pr-2.5 bg-white dark:bg-[#11151E] rounded-xl border border-slate-200 dark:border-white/[0.12] text-right text-[14px] font-bold font-tabular text-slate-900 dark:text-white focus:outline-none focus:border-amber-500 dark:focus:border-amber-400"
                    placeholder="0"
                  />
                </div>
              </div>
            );
          })}

          {/* Live Combined Total Preview */}
          <div className="mt-2 px-3.5 py-2.5 rounded-xl bg-amber-500/[0.08] border border-amber-500/20 flex items-center justify-between">
            <span className="text-[12.5px] font-semibold text-slate-700 dark:text-slate-200">
              Total across all accounts
            </span>
            <span className="text-[15.5px] font-bold font-tabular text-slate-900 dark:text-white">
              ₹{Number(combinedTotal.toFixed(2)).toLocaleString('en-IN')}
            </span>
          </div>
        </form>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-slate-100 dark:border-white/[0.07] bg-slate-50/70 dark:bg-white/[0.02] flex items-center justify-between gap-2 shrink-0">
          <div>
            {hasCustomOffsets && onSyncAll && (
              <button
                type="button"
                onClick={async () => {
                  await onSyncAll();
                  onClose();
                }}
                className="h-9 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-white/[0.06] dark:hover:bg-white/[0.12] text-slate-700 dark:text-slate-200 text-[12px] font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                title="Reset opening offsets and calculate strictly from transactions"
              >
                <LuRotateCcw className="w-3.5 h-3.5" />
                <span>Sync all</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="h-9 px-3.5 rounded-xl text-[13px] font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-white/[0.06] cursor-pointer transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="account-balances-form"
              className="h-9 px-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-[13px] font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <LuCheck className="w-4 h-4" />
              <span>Save balances</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default AccountBalancesModal;
