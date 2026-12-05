import React, { useState, useEffect, useMemo } from 'react';
import { onValue, push, update, remove } from 'firebase/database';
import { userDataRef } from '../utils/userDb';
import { BANKS, getBankById } from '../utils/banks';
import {
  COMPOUNDING_OPTIONS,
  analyzeSavingsItem,
  formatDisplayDate,
  toTodayIso,
  addMonthsIso
} from '../utils/savingsMath';
import { useTheme } from '../contexts/ThemeContext';
import Swal from 'sweetalert2';
import {
  LuPiggyBank,
  LuLandmark,
  LuTrendingUp,
  LuCalendar,
  LuClock,
  LuPlus,
  LuPencil,
  LuTrash2,
  LuCheckCircle2,
  LuAlertCircle,
  LuPercent,
  LuSearch,
  LuX,
  LuShieldCheck,
  LuRefreshCw
} from 'react-icons/lu';

const CARD_SURFACE =
  'bg-white dark:bg-[#11151E] rounded-2xl border border-slate-200/80 dark:border-white/[0.08] shadow-sm dark:shadow-none transition-colors duration-200';

const BANK_ONLY_LIST = BANKS.filter((b) => b.kind === 'bank');

const QUICK_TENURES = [
  { label: '3M', months: 3 },
  { label: '6M', months: 6 },
  { label: '1Y', months: 12 },
  { label: '2Y', months: 24 },
  { label: '3Y', months: 36 },
  { label: '5Y', months: 60 }
];

const formatRupee = (val) => {
  const num = Number(val || 0);
  return `₹${Math.abs(num).toLocaleString('en-IN', {
    minimumFractionDigits: num % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2
  })}`;
};

const getStatusBadge = (status, daysRemaining) => {
  if (status === 'matured') {
    return {
      label: daysRemaining === 0 ? 'Matures Today' : `Matured ${Math.abs(daysRemaining)}d ago`,
      className: 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-400 border border-emerald-500/25'
    };
  }
  if (status === 'maturing_soon') {
    return {
      label: `Maturing in ${daysRemaining}d`,
      className: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/35'
    };
  }
  if (status === 'upcoming') {
    return {
      label: 'Scheduled',
      className: 'bg-sky-500/12 text-sky-700 dark:text-sky-400 border border-sky-500/25'
    };
  }
  return {
    label: daysRemaining > 0 ? `${daysRemaining}d left` : 'Active',
    className: 'bg-slate-100 dark:bg-white/[0.06] text-slate-700 dark:text-slate-300 border border-slate-200/80 dark:border-white/[0.08]'
  };
};

const SavingsFD = () => {
  const { theme } = useTheme();
  const [items, setItems] = useState([]);
  const [isLoaded, setIsLoaded] = useState(false);

  // Local-only filters (completely independent of global header/Analytics/Budgets)
  const [activeTab, setActiveTab] = useState('ALL'); // 'ALL' | 'fd' | 'saving' | 'maturing_soon' | 'matured'
  const [bankFilter, setBankFilter] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  // Modal state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [entryType, setEntryType] = useState('fd'); // 'fd' | 'saving'
  const [bankId, setBankId] = useState('sbi');
  const [customBankName, setCustomBankName] = useState('');
  const [title, setTitle] = useState('');
  const [principal, setPrincipal] = useState('');
  const [targetAmount, setTargetAmount] = useState('');
  const [interestRate, setInterestRate] = useState('7.0');
  const [compounding, setCompounding] = useState('quarterly');
  const [startDate, setStartDate] = useState(() => toTodayIso());
  const [endDate, setEndDate] = useState(() => addMonthsIso(toTodayIso(), 12));
  const [accountNumber, setAccountNumber] = useState('');
  const [notes, setNotes] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  // Strictly isolated Firebase node: users_data/{username}/savings_fd
  useEffect(() => {
    const savingsRef = userDataRef('savings_fd');
    const unsubscribe = onValue(savingsRef, (snapshot) => {
      if (snapshot.exists()) {
        const data = snapshot.val();
        const list = Object.keys(data).map((key) => ({
          id: key,
          ...data[key]
        }));
        setItems(list.reverse());
      } else {
        setItems([]);
      }
      setIsLoaded(true);
    });
    return () => unsubscribe();
  }, []);

  const analyzedItems = useMemo(() => items.map((item) => analyzeSavingsItem(item)), [items]);

  // Portfolio-level independent analysis
  const portfolioStats = useMemo(() => {
    let fdPrincipal = 0;
    let fdMaturity = 0;
    let fdAccrued = 0;
    let fdCount = 0;

    let savingPrincipal = 0;
    let savingMaturity = 0;
    let savingAccrued = 0;
    let savingTargetTotal = 0;
    let savingCount = 0;

    let maturingSoonCount = 0;
    let maturedCount = 0;
    let activeCount = 0;

    analyzedItems.forEach((it) => {
      if (it.entryType === 'saving') {
        savingCount += 1;
        savingPrincipal += it.principal;
        savingMaturity += it.maturityValue;
        savingAccrued += it.currentValue;
        savingTargetTotal += it.targetAmount > 0 ? it.targetAmount : it.principal;
      } else {
        fdCount += 1;
        fdPrincipal += it.principal;
        fdMaturity += it.maturityValue;
        fdAccrued += it.currentValue;
      }

      if (it.status === 'matured') maturedCount += 1;
      else if (it.status === 'maturing_soon') maturingSoonCount += 1;
      else activeCount += 1;
    });

    const totalPrincipal = Number((fdPrincipal + savingPrincipal).toFixed(2));
    const totalMaturity = Number((fdMaturity + savingMaturity).toFixed(2));
    const totalCurrentValue = Number((fdAccrued + savingAccrued).toFixed(2));
    const totalExpectedInterest = Number((totalMaturity - totalPrincipal).toFixed(2));
    const totalAccruedInterest = Number((totalCurrentValue - totalPrincipal).toFixed(2));

    // Soonest upcoming maturity (active or maturing_soon with valid endDate)
    const upcomingMaturities = analyzedItems
      .filter((it) => it.endDate && (it.status === 'active' || it.status === 'maturing_soon'))
      .sort((a, b) => a.daysRemaining - b.daysRemaining);

    const nextMaturity = upcomingMaturities.length > 0 ? upcomingMaturities[0] : null;

    // Bank-wise independent breakdown
    const bankMap = {};
    BANK_ONLY_LIST.forEach((b) => {
      bankMap[b.id] = {
        id: b.id,
        shortName: b.shortName,
        name: b.name,
        icon: b.icon,
        fdPrincipal: 0,
        savingPrincipal: 0,
        totalPrincipal: 0,
        totalMaturity: 0,
        count: 0
      };
    });

    analyzedItems.forEach((it) => {
      const key = it.bankId && bankMap[it.bankId] ? it.bankId : 'other';
      if (!bankMap[key]) {
        bankMap[key] = {
          id: 'other',
          shortName: 'Other Banks',
          name: 'Other Banks',
          icon: null,
          fdPrincipal: 0,
          savingPrincipal: 0,
          totalPrincipal: 0,
          totalMaturity: 0,
          count: 0
        };
      }
      if (it.entryType === 'saving') bankMap[key].savingPrincipal += it.principal;
      else bankMap[key].fdPrincipal += it.principal;
      bankMap[key].totalPrincipal += it.principal;
      bankMap[key].totalMaturity += it.maturityValue;
      bankMap[key].count += 1;
    });

    const bankBreakdown = Object.values(bankMap).filter(
      (b) => b.id !== 'other' || b.count > 0
    );

    // Maturity timeline sorted by endDate (closest first)
    const timelineItems = analyzedItems
      .filter((it) => Boolean(it.endDate))
      .sort((a, b) => {
        if (a.status === 'matured' && b.status !== 'matured') return 1;
        if (b.status === 'matured' && a.status !== 'matured') return -1;
        return a.daysRemaining - b.daysRemaining;
      });

    return {
      fdPrincipal: Number(fdPrincipal.toFixed(2)),
      fdMaturity: Number(fdMaturity.toFixed(2)),
      fdInterest: Number((fdMaturity - fdPrincipal).toFixed(2)),
      fdCount,
      savingPrincipal: Number(savingPrincipal.toFixed(2)),
      savingMaturity: Number(savingMaturity.toFixed(2)),
      savingInterest: Number((savingMaturity - savingPrincipal).toFixed(2)),
      savingTargetTotal: Number(savingTargetTotal.toFixed(2)),
      savingCount,
      totalPrincipal,
      totalMaturity,
      totalCurrentValue,
      totalExpectedInterest,
      totalAccruedInterest,
      maturingSoonCount,
      maturedCount,
      activeCount,
      nextMaturity,
      bankBreakdown,
      timelineItems
    };
  }, [analyzedItems]);

  const filteredItems = useMemo(() => {
    return analyzedItems.filter((it) => {
      if (activeTab === 'fd' && it.entryType !== 'fd') return false;
      if (activeTab === 'saving' && it.entryType !== 'saving') return false;
      if (activeTab === 'maturing_soon' && it.status !== 'maturing_soon') return false;
      if (activeTab === 'matured' && it.status !== 'matured') return false;

      if (bankFilter !== 'ALL') {
        const itemBank = it.bankId || 'other';
        if (itemBank !== bankFilter) return false;
      }

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const bank = getBankById(it.bankId);
        const matches =
          (it.title && it.title.toLowerCase().includes(q)) ||
          (it.customBankName && it.customBankName.toLowerCase().includes(q)) ||
          (bank && (bank.shortName.toLowerCase().includes(q) || bank.name.toLowerCase().includes(q))) ||
          (it.accountNumber && it.accountNumber.toLowerCase().includes(q)) ||
          (it.notes && it.notes.toLowerCase().includes(q));
        if (!matches) return false;
      }

      return true;
    });
  }, [analyzedItems, activeTab, bankFilter, searchQuery]);

  // Live preview inside the Add / Edit modal
  const modalPreview = useMemo(
    () =>
      analyzeSavingsItem({
        entryType,
        principal: Number(principal) || 0,
        targetAmount: Number(targetAmount) || 0,
        interestRate: Number(interestRate) || 0,
        compounding,
        startDate,
        endDate
      }),
    [entryType, principal, targetAmount, interestRate, compounding, startDate, endDate]
  );

  const openAddModal = (defaultType = 'fd') => {
    const todayIso = toTodayIso();
    setEditingItem(null);
    setEntryType(defaultType);
    setBankId(bankFilter !== 'ALL' && bankFilter !== 'other' ? bankFilter : 'sbi');
    setCustomBankName('');
    setTitle('');
    setPrincipal('');
    setTargetAmount('');
    setInterestRate(defaultType === 'fd' ? '7.0' : '4.0');
    setCompounding('quarterly');
    setStartDate(todayIso);
    setEndDate(addMonthsIso(todayIso, 12));
    setAccountNumber('');
    setNotes('');
    setIsModalOpen(true);
  };

  const openEditModal = (item) => {
    setEditingItem(item);
    setEntryType(item.entryType || 'fd');
    setBankId(item.bankId || 'sbi');
    setCustomBankName(item.customBankName || '');
    setTitle(item.title || '');
    setPrincipal(String(item.principal ?? ''));
    setTargetAmount(item.targetAmount ? String(item.targetAmount) : '');
    setInterestRate(String(item.interestRate ?? '0'));
    setCompounding(item.compounding || 'quarterly');
    setStartDate(item.startDate || toTodayIso());
    setEndDate(item.endDate || '');
    setAccountNumber(item.accountNumber || '');
    setNotes(item.notes || '');
    setIsModalOpen(true);
  };

  const handleSaveEntry = async (e) => {
    e.preventDefault();
    const numericPrincipal = Number(principal);
    if (!title.trim() || Number.isNaN(numericPrincipal) || numericPrincipal <= 0) return;

    if (startDate && endDate && endDate < startDate) {
      Swal.fire({
        title: 'Invalid Date Range',
        text: 'Maturity / End date must be on or after the Start date.',
        icon: 'warning',
        toast: true,
        position: 'top-end',
        showConfirmButton: false,
        timer: 2600
      });
      return;
    }

    setIsSaving(true);
    const payload = {
      entryType,
      bankId,
      customBankName: bankId === 'other' ? customBankName.trim() || 'Other Bank' : '',
      title: title.trim(),
      principal: numericPrincipal,
      targetAmount: entryType === 'saving' && targetAmount !== '' ? Math.max(0, Number(targetAmount) || 0) : 0,
      interestRate: Math.max(0, Number(interestRate) || 0),
      compounding,
      startDate,
      endDate,
      accountNumber: accountNumber.trim(),
      notes: notes.trim(),
      updatedAt: new Date().toISOString()
    };

    try {
      if (editingItem) {
        await update(userDataRef(`savings_fd/${editingItem.id}`), payload);
      } else {
        payload.createdAt = new Date().toISOString();
        await push(userDataRef('savings_fd'), payload);
      }
      setIsModalOpen(false);
      Swal.fire({
        title: editingItem
          ? 'Updated Successfully'
          : entryType === 'fd'
          ? 'Fixed Deposit Added'
          : 'Savings Plan Added',
        text: `${payload.title} · ${formatRupee(payload.principal)}`,
        icon: 'success',
        toast: true,
        position: 'top-end',
        showConfirmButton: false,
        timer: 2400
      });
    } catch (err) {
      console.error('Failed saving Savings/FD entry:', err);
      Swal.fire({
        title: 'Error',
        text: 'Could not save record to Firebase.',
        icon: 'error',
        toast: true,
        position: 'top-end',
        showConfirmButton: false,
        timer: 2500
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleQuickAddDeposit = async (item) => {
    const { value: addAmt } = await Swal.fire({
      title: `Add to ${item.title}`,
      text: `Current saved: ${formatRupee(item.principal)}`,
      input: 'number',
      inputPlaceholder: 'Enter amount (₹)',
      inputAttributes: { min: '1', step: 'any' },
      showCancelButton: true,
      confirmButtonColor: '#f59e0b',
      confirmButtonText: 'Add Amount'
    });
    const num = Number(addAmt);
    if (!num || num <= 0) return;

    const nextPrincipal = Number((item.principal + num).toFixed(2));
    try {
      await update(userDataRef(`savings_fd/${item.id}`), {
        principal: nextPrincipal,
        updatedAt: new Date().toISOString()
      });
      Swal.fire({
        title: 'Savings Updated',
        text: `Added ${formatRupee(num)} · New total: ${formatRupee(nextPrincipal)}`,
        icon: 'success',
        toast: true,
        position: 'top-end',
        showConfirmButton: false,
        timer: 2400
      });
    } catch (err) {
      console.error('Failed updating savings deposit:', err);
    }
  };

  const handleDeleteEntry = async (item) => {
    const res = await Swal.fire({
      title: `Delete "${item.title}"?`,
      text: 'This removes only this Savings/FD entry. Your regular transactions are never affected.',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#e11d48',
      cancelButtonColor: '#64748b',
      confirmButtonText: 'Delete'
    });
    if (!res.isConfirmed) return;

    try {
      await remove(userDataRef(`savings_fd/${item.id}`));
      Swal.fire({
        title: 'Removed',
        text: `${item.title} has been deleted.`,
        icon: 'success',
        toast: true,
        position: 'top-end',
        showConfirmButton: false,
        timer: 2000
      });
    } catch (err) {
      console.error('Failed deleting Savings/FD entry:', err);
    }
  };

  if (!isLoaded) {
    return (
      <div className="w-full max-w-[1400px] mx-auto px-4 md:px-8 py-6 space-y-6">
        <div className="h-9 w-56 rounded-xl skeleton-shimmer" />
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className={`${CARD_SURFACE} p-5 h-32 skeleton-shimmer`} />
          ))}
        </div>
        <div className={`${CARD_SURFACE} p-6 h-64 skeleton-shimmer`} />
      </div>
    );
  }

  return (
    <div className="w-full max-w-[1400px] mx-auto px-4 md:px-8 py-6 pb-24 md:pb-12 space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-[24px] font-bold text-slate-900 dark:text-white tracking-tight">
              Savings &amp; Fixed Deposits
            </h1>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-amber-500/10 border border-amber-500/25 text-amber-700 dark:text-amber-300 text-[11.5px] font-semibold">
              <LuShieldCheck className="w-3.5 h-3.5" />
              <span>Independent Vault</span>
            </span>
          </div>
          <p className="text-[13px] text-slate-500 dark:text-slate-400 mt-0.5">
            Track each bank&apos;s FDs &amp; savings with maturity timelines and interest analysis — kept separate from daily expenses &amp; analytics
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => openAddModal('saving')}
            className="h-10 px-4 rounded-xl bg-white dark:bg-[#11151E] hover:bg-slate-50 dark:hover:bg-white/[0.06] border border-slate-200 dark:border-white/[0.1] text-slate-800 dark:text-slate-100 text-[13px] font-bold inline-flex items-center gap-2 shadow-sm dark:shadow-none cursor-pointer transition-all"
          >
            <LuPiggyBank className="w-4 h-4 text-emerald-500" />
            <span>Add Savings</span>
          </button>

          <button
            type="button"
            onClick={() => openAddModal('fd')}
            className="h-10 px-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-[13px] font-bold inline-flex items-center gap-2 shadow-[0_6px_20px_rgba(245,158,11,0.22)] active:scale-[0.98] cursor-pointer transition-all"
          >
            <LuPlus className="w-4 h-4" />
            <span>Add Fixed Deposit</span>
          </button>
        </div>
      </div>

      {/* 4 Independent KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className={`${CARD_SURFACE} p-5 flex flex-col justify-between gap-2`}>
          <div className="flex items-center justify-between">
            <span className="text-[11.5px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Total Deposited
            </span>
            <div className="w-8 h-8 rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center">
              <LuLandmark className="w-4 h-4" />
            </div>
          </div>
          <div className="text-[26px] font-bold text-slate-900 dark:text-white font-tabular leading-tight">
            {formatRupee(portfolioStats.totalPrincipal)}
          </div>
          <div className="text-[12px] text-slate-500 dark:text-slate-400 font-tabular">
            FD: {formatRupee(portfolioStats.fdPrincipal)} ({portfolioStats.fdCount}) · Savings: {formatRupee(portfolioStats.savingPrincipal)} ({portfolioStats.savingCount})
          </div>
        </div>

        <div className={`${CARD_SURFACE} p-5 flex flex-col justify-between gap-2`}>
          <div className="flex items-center justify-between">
            <span className="text-[11.5px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Projected Maturity Value
            </span>
            <div className="w-8 h-8 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
              <LuTrendingUp className="w-4 h-4" />
            </div>
          </div>
          <div className="text-[26px] font-bold text-emerald-600 dark:text-emerald-400 font-tabular leading-tight">
            {formatRupee(portfolioStats.totalMaturity)}
          </div>
          <div className="text-[12px] text-slate-500 dark:text-slate-400 font-tabular">
            Est. interest gain: <span className="font-semibold text-emerald-600 dark:text-emerald-400">+{formatRupee(portfolioStats.totalExpectedInterest)}</span>
          </div>
        </div>

        <div className={`${CARD_SURFACE} p-5 flex flex-col justify-between gap-2`}>
          <div className="flex items-center justify-between">
            <span className="text-[11.5px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Estimated Value Today
            </span>
            <div className="w-8 h-8 rounded-xl bg-sky-500/10 text-sky-600 dark:text-sky-400 flex items-center justify-center">
              <LuPiggyBank className="w-4 h-4" />
            </div>
          </div>
          <div className="text-[26px] font-bold text-slate-900 dark:text-white font-tabular leading-tight">
            {formatRupee(portfolioStats.totalCurrentValue)}
          </div>
          <div className="text-[12px] text-slate-500 dark:text-slate-400 font-tabular">
            Accrued so far: <span className="font-semibold text-sky-600 dark:text-sky-400">+{formatRupee(portfolioStats.totalAccruedInterest)}</span>
          </div>
        </div>

        <div className={`${CARD_SURFACE} p-5 flex flex-col justify-between gap-2`}>
          <div className="flex items-center justify-between">
            <span className="text-[11.5px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Next Maturity
            </span>
            <div className="w-8 h-8 rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center">
              <LuClock className="w-4 h-4" />
            </div>
          </div>
          {portfolioStats.nextMaturity ? (
            <>
              <div className="text-[20px] font-bold text-slate-900 dark:text-white font-tabular leading-tight truncate">
                {formatDisplayDate(portfolioStats.nextMaturity.endDate)}
              </div>
              <div className="text-[12px] text-slate-500 dark:text-slate-400 truncate">
                <span className="font-semibold text-amber-600 dark:text-amber-400">
                  In {portfolioStats.nextMaturity.daysRemaining}d
                </span>{' '}
                · {portfolioStats.nextMaturity.title} ({formatRupee(portfolioStats.nextMaturity.maturityValue)})
              </div>
            </>
          ) : (
            <>
              <div className="text-[20px] font-bold text-slate-400 dark:text-slate-500 leading-tight">
                No Active Maturities
              </div>
              <div className="text-[12px] text-slate-500 dark:text-slate-400">
                Add an FD or savings plan with end date
              </div>
            </>
          )}
        </div>
      </div>

      {/* Self-Contained Analysis Section (Bank-Wise Split + Maturity Timeline) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left: Bank-Wise Allocation Analysis */}
        <section className={`lg:col-span-5 ${CARD_SURFACE} p-5 space-y-4`}>
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-[15.5px] font-bold text-slate-900 dark:text-white">
                Bank-Wise FD &amp; Savings
              </h2>
              <p className="text-[12px] text-slate-500 dark:text-slate-400">
                Click any bank to filter your deposits below
              </p>
            </div>
            {bankFilter !== 'ALL' && (
              <button
                type="button"
                onClick={() => setBankFilter('ALL')}
                className="text-[12px] font-semibold text-amber-600 dark:text-amber-400 hover:underline cursor-pointer"
              >
                Show all
              </button>
            )}
          </div>

          <div className="space-y-2.5">
            {portfolioStats.bankBreakdown.map((b) => {
              const sharePct =
                portfolioStats.totalPrincipal > 0
                  ? (b.totalPrincipal / portfolioStats.totalPrincipal) * 100
                  : 0;
              const isSelected = bankFilter === b.id;
              return (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => setBankFilter(isSelected ? 'ALL' : b.id)}
                  className={`w-full p-3 rounded-xl border text-left transition-all cursor-pointer ${
                    isSelected
                      ? 'bg-amber-500/10 border-amber-500/50 dark:border-amber-400/50'
                      : 'bg-slate-50/70 dark:bg-[#0B0E15] border-slate-200/70 dark:border-white/[0.06] hover:border-slate-300 dark:hover:border-white/[0.15]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <div className="flex items-center gap-2.5 min-w-0">
                      {b.icon ? (
                        <span className="w-7 h-7 rounded-full bg-white border border-slate-200 dark:border-white/15 overflow-hidden shrink-0">
                          <img src={b.icon} alt={b.shortName} className="w-full h-full object-cover" />
                        </span>
                      ) : (
                        <span className="w-7 h-7 rounded-full bg-slate-200 dark:bg-white/10 text-slate-600 dark:text-slate-300 flex items-center justify-center shrink-0">
                          <LuLandmark className="w-3.5 h-3.5" />
                        </span>
                      )}
                      <div className="min-w-0">
                        <div className="text-[13.5px] font-bold text-slate-900 dark:text-white truncate">
                          {b.shortName}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 font-tabular">
                          {b.count} {b.count === 1 ? 'deposit' : 'deposits'} · Maturity {formatRupee(b.totalMaturity)}
                        </div>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <div className="text-[14px] font-bold font-tabular text-slate-900 dark:text-white">
                        {formatRupee(b.totalPrincipal)}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 font-tabular">
                        {sharePct.toFixed(0)}% share
                      </div>
                    </div>
                  </div>

                  <div className="w-full h-1.5 bg-slate-200/80 dark:bg-white/[0.07] rounded-full overflow-hidden">
                    <div
                      className="h-full rounded-full bg-amber-500 dark:bg-amber-400 transition-all duration-300"
                      style={{ width: `${Math.min(100, sharePct)}%` }}
                    />
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Right: Maturity Schedule & Lifecycle Analysis */}
        <section className={`lg:col-span-7 ${CARD_SURFACE} p-5 flex flex-col justify-between gap-4`}>
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <div>
                <h2 className="text-[15.5px] font-bold text-slate-900 dark:text-white">
                  Maturity Timeline &amp; Analysis
                </h2>
                <p className="text-[12px] text-slate-500 dark:text-slate-400">
                  Progress from start date to maturity / target end date
                </p>
              </div>
              <div className="flex items-center gap-2 text-[11.5px] font-semibold">
                <span className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-white/[0.05] text-slate-700 dark:text-slate-300">
                  Active: {portfolioStats.activeCount}
                </span>
                <span className="px-2.5 py-1 rounded-lg bg-amber-500/12 text-amber-700 dark:text-amber-300">
                  ≤30d: {portfolioStats.maturingSoonCount}
                </span>
                <span className="px-2.5 py-1 rounded-lg bg-emerald-500/12 text-emerald-700 dark:text-emerald-400">
                  Matured: {portfolioStats.maturedCount}
                </span>
              </div>
            </div>

            {portfolioStats.timelineItems.length > 0 ? (
              <div className="space-y-3 max-h-[300px] overflow-y-auto pr-1">
                {portfolioStats.timelineItems.slice(0, 6).map((it) => {
                  const bank = getBankById(it.bankId);
                  const badge = getStatusBadge(it.status, it.daysRemaining);
                  return (
                    <div
                      key={it.id}
                      className="p-3.5 rounded-xl bg-slate-50/70 dark:bg-[#0B0E15] border border-slate-200/70 dark:border-white/[0.06] space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          {bank ? (
                            <span className="w-5 h-5 rounded-full bg-white border border-slate-200 dark:border-white/15 overflow-hidden shrink-0">
                              <img src={bank.icon} alt={bank.shortName} className="w-full h-full object-cover" />
                            </span>
                          ) : (
                            <LuLandmark className="w-4 h-4 text-slate-400 shrink-0" />
                          )}
                          <span className="text-[13px] font-bold text-slate-900 dark:text-white truncate">
                            {it.title}
                          </span>
                          <span
                            className={`text-[10.5px] font-bold px-2 py-0.5 rounded-full shrink-0 ${
                              it.entryType === 'saving'
                                ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                                : 'bg-amber-500/10 text-amber-600 dark:text-amber-400'
                            }`}
                          >
                            {it.entryType === 'saving' ? 'Saving' : 'FD'}
                          </span>
                        </div>
                        <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full shrink-0 ${badge.className}`}>
                          {badge.label}
                        </span>
                      </div>

                      <div className="w-full h-2 bg-slate-200/80 dark:bg-white/[0.07] rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-500 ${
                            it.status === 'matured'
                              ? 'bg-emerald-500'
                              : it.status === 'maturing_soon'
                              ? 'bg-amber-500'
                              : it.entryType === 'saving'
                              ? 'bg-emerald-400'
                              : 'bg-amber-400'
                          }`}
                          style={{ width: `${Math.min(100, it.progressPct)}%` }}
                        />
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11.5px] text-slate-500 dark:text-slate-400 font-tabular">
                        <span>
                          {formatDisplayDate(it.startDate)} →{' '}
                          <strong className="text-slate-800 dark:text-slate-200">
                            {formatDisplayDate(it.endDate)}
                          </strong>{' '}
                          ({it.progressPct}%)
                        </span>
                        <span>
                          {formatRupee(it.principal)} →{' '}
                          <strong className="text-emerald-600 dark:text-emerald-400">
                            {formatRupee(it.maturityValue)}
                          </strong>{' '}
                          {it.interestRate > 0 ? `@ ${it.interestRate}%` : ''}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="py-12 text-center">
                <LuCalendar className="w-7 h-7 text-slate-400 mx-auto mb-2" />
                <p className="text-[13.5px] font-semibold text-slate-700 dark:text-slate-200">
                  No maturity timeline entries yet
                </p>
                <p className="text-[12px] text-slate-500 dark:text-slate-400 mt-1">
                  Add your first Fixed Deposit or Savings goal with a start and end date to see live maturity tracking here.
                </p>
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Filter Toolbar + All Deposits List */}
      <section className={`${CARD_SURFACE} p-5 space-y-4`}>
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          {/* Type & Status Tabs */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
            {[
              { id: 'ALL', label: `All (${analyzedItems.length})` },
              { id: 'fd', label: `Fixed Deposits (${portfolioStats.fdCount})` },
              { id: 'saving', label: `Savings (${portfolioStats.savingCount})` },
              { id: 'maturing_soon', label: `Maturing ≤30d (${portfolioStats.maturingSoonCount})` },
              { id: 'matured', label: `Matured (${portfolioStats.maturedCount})` }
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`h-9 px-3.5 rounded-xl text-[12.5px] font-semibold transition-all cursor-pointer shrink-0 ${
                  activeTab === tab.id
                    ? 'bg-slate-900 dark:bg-amber-400 text-white dark:text-slate-950 shadow-sm'
                    : 'bg-slate-100/80 dark:bg-[#0B0E15] text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-white/[0.06]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Search + Bank Select */}
          <div className="flex items-center gap-2">
            <div className="relative flex-1 md:w-56">
              <LuSearch className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search FD, bank, receipt..."
                className="w-full h-9 pl-9 pr-3 bg-slate-50 dark:bg-[#0B0E15] border border-slate-200 dark:border-white/[0.08] rounded-xl text-[12.5px] text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-amber-500"
              />
            </div>

            <select
              aria-label="Filter deposits by bank"
              value={bankFilter}
              onChange={(e) => setBankFilter(e.target.value)}
              className="h-9 px-3 bg-slate-50 dark:bg-[#0B0E15] border border-slate-200 dark:border-white/[0.08] rounded-xl text-[12.5px] font-semibold text-slate-700 dark:text-slate-200 outline-none cursor-pointer"
            >
              <option value="ALL" className="bg-white dark:bg-[#11151E]">All Banks</option>
              {BANK_ONLY_LIST.map((b) => (
                <option key={b.id} value={b.id} className="bg-white dark:bg-[#11151E]">{b.shortName}</option>
              ))}
              <option value="other" className="bg-white dark:bg-[#11151E]">Other Banks</option>
            </select>
          </div>
        </div>

        {/* Cards Grid */}
        {filteredItems.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 pt-1">
            {filteredItems.map((it) => {
              const bank = getBankById(it.bankId);
              const bankLabel = bank ? bank.shortName : it.customBankName || 'Other Bank';
              const badge = getStatusBadge(it.status, it.daysRemaining);
              const isSavingEntry = it.entryType === 'saving';

              return (
                <div
                  key={it.id}
                  className="p-4 rounded-2xl bg-slate-50/70 dark:bg-[#0B0E15] border border-slate-200/80 dark:border-white/[0.08] flex flex-col justify-between gap-4 hover:border-amber-500/40 transition-colors"
                >
                  {/* Card Top */}
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        {bank ? (
                          <span className="w-9 h-9 rounded-full bg-white border border-slate-200 dark:border-white/15 overflow-hidden shrink-0 shadow-sm">
                            <img src={bank.icon} alt={bank.shortName} className="w-full h-full object-cover" />
                          </span>
                        ) : (
                          <span className="w-9 h-9 rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                            <LuLandmark className="w-4 h-4" />
                          </span>
                        )}
                        <div className="min-w-0">
                          <h3 className="text-[14.5px] font-bold text-slate-900 dark:text-white truncate">
                            {it.title}
                          </h3>
                          <div className="flex items-center gap-1.5 text-[11.5px] text-slate-500 dark:text-slate-400">
                            <span className="font-semibold text-slate-700 dark:text-slate-300">{bankLabel}</span>
                            <span>·</span>
                            <span className={isSavingEntry ? 'text-emerald-600 dark:text-emerald-400 font-semibold' : 'text-amber-600 dark:text-amber-400 font-semibold'}>
                              {isSavingEntry ? 'Savings' : 'Fixed Deposit'}
                            </span>
                          </div>
                        </div>
                      </div>

                      <span className={`text-[10.5px] font-bold px-2.5 py-0.5 rounded-full shrink-0 ${badge.className}`}>
                        {badge.label}
                      </span>
                    </div>

                    {/* Key Figures Grid */}
                    <div className="grid grid-cols-3 gap-2 p-3 rounded-xl bg-white dark:bg-[#11151E] border border-slate-200/70 dark:border-white/[0.06]">
                      <div>
                        <span className="text-[10px] uppercase tracking-wider font-semibold text-slate-400 block">
                          {isSavingEntry ? 'Saved' : 'Principal'}
                        </span>
                        <span className="text-[13.5px] font-bold font-tabular text-slate-900 dark:text-white">
                          {formatRupee(it.principal)}
                        </span>
                      </div>
                      <div>
                        <span className="text-[10px] uppercase tracking-wider font-semibold text-slate-400 block">
                          Rate
                        </span>
                        <span className="text-[13.5px] font-bold font-tabular text-amber-600 dark:text-amber-400">
                          {it.interestRate > 0 ? `${it.interestRate}%` : '—'}
                        </span>
                      </div>
                      <div className="text-right">
                        <span className="text-[10px] uppercase tracking-wider font-semibold text-slate-400 block">
                          {isSavingEntry && it.targetAmount > 0 && it.interestRate === 0 ? 'Target' : 'Maturity'}
                        </span>
                        <span className="text-[13.5px] font-bold font-tabular text-emerald-600 dark:text-emerald-400">
                          {formatRupee(
                            isSavingEntry && it.targetAmount > 0 && it.interestRate === 0
                              ? it.targetAmount
                              : it.maturityValue
                          )}
                        </span>
                      </div>
                    </div>

                    {/* Dates & Progress Bar */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-[11.5px] text-slate-500 dark:text-slate-400 font-tabular">
                        <span>Start: {formatDisplayDate(it.startDate)}</span>
                        <span>End: <strong className="text-slate-700 dark:text-slate-200">{formatDisplayDate(it.endDate)}</strong></span>
                      </div>

                      <div className="w-full h-1.5 bg-slate-200/80 dark:bg-white/[0.08] rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full ${
                            it.status === 'matured'
                              ? 'bg-emerald-500'
                              : isSavingEntry
                              ? 'bg-emerald-400'
                              : 'bg-amber-400'
                          }`}
                          style={{
                            width: `${Math.min(100, isSavingEntry && it.targetAmount > 0 ? it.goalProgressPct : it.progressPct)}%`
                          }}
                        />
                      </div>

                      <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 font-tabular">
                        <span>Tenure: {it.tenureLabel}</span>
                        {it.maturityInterest > 0 ? (
                          <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                            +{formatRupee(it.maturityInterest)} interest
                          </span>
                        ) : isSavingEntry && it.targetAmount > 0 ? (
                          <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                            {it.goalProgressPct}% of {formatRupee(it.targetAmount)}
                          </span>
                        ) : null}
                      </div>
                    </div>

                    {(it.accountNumber || it.notes) && (
                      <div className="text-[11.5px] text-slate-500 dark:text-slate-400 pt-1 border-t border-slate-200/60 dark:border-white/[0.05] space-y-0.5">
                        {it.accountNumber && (
                          <div className="font-mono text-[11px]">A/C / Receipt: {it.accountNumber}</div>
                        )}
                        {it.notes && <div className="truncate">{it.notes}</div>}
                      </div>
                    )}
                  </div>

                  {/* Card Actions */}
                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200/70 dark:border-white/[0.06]">
                    <div>
                      {isSavingEntry && (
                        <button
                          type="button"
                          onClick={() => handleQuickAddDeposit(it)}
                          className="h-8 px-2.5 rounded-lg bg-emerald-500/10 hover:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 text-[11.5px] font-bold inline-flex items-center gap-1 cursor-pointer transition-colors"
                        >
                          <LuPlus className="w-3.5 h-3.5" />
                          <span>Top up</span>
                        </button>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openEditModal(it)}
                        className="h-8 px-2.5 rounded-lg bg-white dark:bg-[#11151E] border border-slate-200 dark:border-white/[0.1] hover:border-amber-400/50 text-slate-700 dark:text-slate-200 text-[11.5px] font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors"
                      >
                        <LuPencil className="w-3 h-3" />
                        <span>Edit</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteEntry(it)}
                        className="w-8 h-8 rounded-lg bg-white dark:bg-[#11151E] border border-slate-200 dark:border-white/[0.1] hover:border-rose-400/50 text-slate-500 hover:text-rose-600 dark:hover:text-rose-400 flex items-center justify-center cursor-pointer transition-colors"
                        title="Delete"
                        aria-label="Delete deposit"
                      >
                        <LuTrash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="py-14 text-center">
            <div className="w-12 h-12 rounded-2xl bg-amber-500/10 text-amber-500 flex items-center justify-center mx-auto mb-3">
              <LuPiggyBank className="w-6 h-6" />
            </div>
            <p className="text-[15px] font-bold text-slate-900 dark:text-white">
              No Fixed Deposits or Savings found
            </p>
            <p className="text-[13px] text-slate-500 dark:text-slate-400 mt-1 max-w-md mx-auto">
              Add your SBI, Indian Bank, IPPB, or DOP Fixed Deposits and Savings goals here. Everything stays completely separate from daily spending &amp; analytics.
            </p>
            <div className="flex items-center justify-center gap-2.5 mt-4">
              <button
                type="button"
                onClick={() => openAddModal('fd')}
                className="h-9 px-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-[12.5px] font-bold cursor-pointer"
              >
                Add Fixed Deposit
              </button>
              <button
                type="button"
                onClick={() => openAddModal('saving')}
                className="h-9 px-4 rounded-xl bg-slate-100 dark:bg-white/[0.06] text-slate-800 dark:text-slate-200 text-[12.5px] font-bold cursor-pointer"
              >
                Add Savings
              </button>
            </div>
          </div>
        )}
      </section>

      {/* ADD / EDIT FD & SAVINGS MODAL */}
      {isModalOpen && (
        <div
          className="fixed inset-0 z-[110] flex items-end sm:items-center justify-center bg-black/60 dark:bg-black/75 backdrop-blur-sm sm:p-4"
          onClick={() => setIsModalOpen(false)}
        >
          <div
            className="bg-white dark:bg-[#11151E] w-full max-w-lg rounded-t-3xl sm:rounded-3xl shadow-2xl flex flex-col max-h-[92dvh] overflow-hidden border border-slate-200 dark:border-white/[0.1]"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="px-5 py-4 border-b border-slate-100 dark:border-white/[0.07] flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-amber-500/10 border border-amber-500/25 text-amber-600 dark:text-amber-400 flex items-center justify-center">
                  {entryType === 'saving' ? <LuPiggyBank className="w-4 h-4" /> : <LuLandmark className="w-4 h-4" />}
                </div>
                <div>
                  <h2 className="text-[15.5px] font-bold text-slate-900 dark:text-white leading-tight">
                    {editingItem
                      ? `Edit ${entryType === 'saving' ? 'Savings' : 'Fixed Deposit'}`
                      : `Add ${entryType === 'saving' ? 'Savings Plan' : 'Fixed Deposit'}`}
                  </h2>
                  <p className="text-[11.5px] text-slate-500 dark:text-slate-400">
                    Stored independently · Does not alter daily expenses or analytics
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 dark:bg-white/[0.06] dark:hover:bg-white/[0.12] text-slate-500 dark:text-slate-300 flex items-center justify-center cursor-pointer"
              >
                <LuX className="w-4 h-4" />
              </button>
            </div>

            {/* Scrollable Body */}
            <form id="savings-fd-form" onSubmit={handleSaveEntry} className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
              {/* Type Toggle: FD vs Savings */}
              <div className="grid grid-cols-2 bg-slate-100 dark:bg-[#090B10] p-1 rounded-xl border border-slate-200/70 dark:border-white/[0.07] gap-1">
                <button
                  type="button"
                  onClick={() => {
                    setEntryType('fd');
                    if (!editingItem && interestRate === '4.0') setInterestRate('7.0');
                  }}
                  className={`py-2 rounded-lg text-[12.5px] font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
                    entryType === 'fd'
                      ? 'bg-white dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-slate-200 dark:border-amber-400/30 shadow-sm dark:shadow-none'
                      : 'text-slate-500 dark:text-slate-400 border border-transparent'
                  }`}
                >
                  <LuLandmark className="w-3.5 h-3.5" />
                  <span>Fixed Deposit (FD)</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEntryType('saving');
                    if (!editingItem && interestRate === '7.0') setInterestRate('4.0');
                  }}
                  className={`py-2 rounded-lg text-[12.5px] font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
                    entryType === 'saving'
                      ? 'bg-white dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-slate-200 dark:border-emerald-400/30 shadow-sm dark:shadow-none'
                      : 'text-slate-500 dark:text-slate-400 border border-transparent'
                  }`}
                >
                  <LuPiggyBank className="w-3.5 h-3.5" />
                  <span>Savings</span>
                </button>
              </div>

              {/* Bank Picker */}
              <div>
                <label className="text-[11px] uppercase tracking-wider font-bold text-slate-500 dark:text-slate-400 block mb-1.5">
                  Bank Institution
                </label>
                <div className="grid grid-cols-5 gap-1.5">
                  {BANK_ONLY_LIST.map((b) => {
                    const isSel = bankId === b.id;
                    return (
                      <button
                        key={b.id}
                        type="button"
                        onClick={() => setBankId(b.id)}
                        className={`flex flex-col items-center gap-1 py-2 px-1 rounded-xl border transition-all cursor-pointer ${
                          isSel
                            ? 'bg-amber-500/10 border-amber-500 dark:border-amber-400'
                            : 'bg-slate-50 dark:bg-[#090B10] border-slate-200 dark:border-white/[0.08]'
                        }`}
                      >
                        <span className="w-7 h-7 rounded-full bg-white overflow-hidden border border-slate-200/80 dark:border-white/10">
                          <img src={b.icon} alt={b.shortName} className="w-full h-full object-cover" />
                        </span>
                        <span className={`text-[10px] font-semibold truncate max-w-full ${isSel ? 'text-amber-600 dark:text-amber-400' : 'text-slate-600 dark:text-slate-300'}`}>
                          {b.shortName}
                        </span>
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    onClick={() => setBankId('other')}
                    className={`flex flex-col items-center justify-center gap-1 py-2 px-1 rounded-xl border transition-all cursor-pointer ${
                      bankId === 'other'
                        ? 'bg-amber-500/10 border-amber-500 dark:border-amber-400'
                        : 'bg-slate-50 dark:bg-[#090B10] border-slate-200 dark:border-white/[0.08]'
                    }`}
                  >
                    <span className="w-7 h-7 rounded-full bg-slate-200 dark:bg-white/10 text-slate-600 dark:text-slate-300 flex items-center justify-center">
                      <LuLandmark className="w-3.5 h-3.5" />
                    </span>
                    <span className={`text-[10px] font-semibold ${bankId === 'other' ? 'text-amber-600 dark:text-amber-400' : 'text-slate-600 dark:text-slate-300'}`}>
                      Other
                    </span>
                  </button>
                </div>

                {bankId === 'other' && (
                  <input
                    type="text"
                    required
                    value={customBankName}
                    onChange={(e) => setCustomBankName(e.target.value)}
                    placeholder="Enter bank name (e.g. HDFC, ICICI, Axis)"
                    className="mt-2 w-full h-10 px-3 bg-slate-50 dark:bg-[#090B10] rounded-xl border border-slate-200 dark:border-white/[0.09] text-[13px] text-slate-900 dark:text-white outline-none focus:border-amber-500"
                  />
                )}
              </div>

              {/* Title */}
              <div>
                <label className="text-[11px] uppercase tracking-wider font-bold text-slate-500 dark:text-slate-400 block mb-1.5">
                  {entryType === 'fd' ? 'FD Name / Purpose' : 'Savings Goal / Name'}
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder={entryType === 'fd' ? 'e.g. SBI 1-Year FD, Post Office TD' : 'e.g. Emergency Fund, IPPB Saving'}
                  className="w-full h-10 px-3 bg-slate-50 dark:bg-[#090B10] rounded-xl border border-slate-200 dark:border-white/[0.09] text-[13px] font-medium text-slate-900 dark:text-white outline-none focus:border-amber-500"
                />
              </div>

              {/* Principal + Interest Rate + Optional Target */}
              <div className={`grid grid-cols-1 ${entryType === 'saving' ? 'sm:grid-cols-3' : 'sm:grid-cols-2'} gap-3`}>
                <div>
                  <label className="text-[11px] uppercase tracking-wider font-bold text-slate-500 dark:text-slate-400 block mb-1.5">
                    {entryType === 'fd' ? 'Principal (₹)' : 'Deposited (₹)'}
                  </label>
                  <input
                    type="number"
                    min="1"
                    step="any"
                    required
                    value={principal}
                    onChange={(e) => setPrincipal(e.target.value)}
                    placeholder="50000"
                    className="w-full h-10 px-3 bg-slate-50 dark:bg-[#090B10] rounded-xl border border-slate-200 dark:border-white/[0.09] text-[13.5px] font-bold font-tabular text-slate-900 dark:text-white outline-none focus:border-amber-500"
                  />
                </div>

                <div>
                  <label className="text-[11px] uppercase tracking-wider font-bold text-slate-500 dark:text-slate-400 block mb-1.5">
                    Interest (% p.a.)
                  </label>
                  <div className="relative">
                    <input
                      type="number"
                      min="0"
                      max="50"
                      step="0.05"
                      value={interestRate}
                      onChange={(e) => setInterestRate(e.target.value)}
                      placeholder="7.1"
                      className="w-full h-10 pl-3 pr-8 bg-slate-50 dark:bg-[#090B10] rounded-xl border border-slate-200 dark:border-white/[0.09] text-[13.5px] font-bold font-tabular text-slate-900 dark:text-white outline-none focus:border-amber-500"
                    />
                    <LuPercent className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
                </div>

                {entryType === 'saving' && (
                  <div>
                    <label className="text-[11px] uppercase tracking-wider font-bold text-slate-500 dark:text-slate-400 block mb-1.5">
                      Target Goal (₹)
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      value={targetAmount}
                      onChange={(e) => setTargetAmount(e.target.value)}
                      placeholder="Optional"
                      className="w-full h-10 px-3 bg-slate-50 dark:bg-[#090B10] rounded-xl border border-slate-200 dark:border-white/[0.09] text-[13.5px] font-bold font-tabular text-slate-900 dark:text-white outline-none focus:border-amber-500"
                    />
                  </div>
                )}
              </div>

              {/* Start Date & End / Maturity Date + Quick Tenure Chips */}
              <div className="space-y-2">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-[11px] uppercase tracking-wider font-bold text-slate-500 dark:text-slate-400 block mb-1.5">
                      Start Date
                    </label>
                    <input
                      type="date"
                      required
                      value={startDate}
                      onChange={(e) => setStartDate(e.target.value)}
                      style={{ colorScheme: theme }}
                      className="w-full h-10 px-3 bg-slate-50 dark:bg-[#090B10] rounded-xl border border-slate-200 dark:border-white/[0.09] text-[13px] font-medium text-slate-900 dark:text-white outline-none focus:border-amber-500"
                    />
                  </div>

                  <div>
                    <label className="text-[11px] uppercase tracking-wider font-bold text-slate-500 dark:text-slate-400 block mb-1.5">
                      {entryType === 'fd' ? 'Maturity / End Date' : 'Target / End Date'}
                    </label>
                    <input
                      type="date"
                      required={entryType === 'fd'}
                      value={endDate}
                      onChange={(e) => setEndDate(e.target.value)}
                      style={{ colorScheme: theme }}
                      className="w-full h-10 px-3 bg-slate-50 dark:bg-[#090B10] rounded-xl border border-slate-200 dark:border-white/[0.09] text-[13px] font-medium text-slate-900 dark:text-white outline-none focus:border-amber-500"
                    />
                  </div>
                </div>

                {/* Quick Tenure Presets */}
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-[11px] font-semibold text-slate-400 mr-1">Quick tenure:</span>
                  {QUICK_TENURES.map((t) => (
                    <button
                      key={t.label}
                      type="button"
                      onClick={() => setEndDate(addMonthsIso(startDate || toTodayIso(), t.months))}
                      className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-amber-500/15 dark:bg-white/[0.06] dark:hover:bg-amber-400/15 text-slate-700 dark:text-slate-200 hover:text-amber-700 dark:hover:text-amber-300 text-[11px] font-bold cursor-pointer transition-colors"
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Compounding + Receipt/Account No */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] uppercase tracking-wider font-bold text-slate-500 dark:text-slate-400 block mb-1.5">
                    Compounding
                  </label>
                  <select
                    value={compounding}
                    onChange={(e) => setCompounding(e.target.value)}
                    className="w-full h-10 px-3 bg-slate-50 dark:bg-[#090B10] rounded-xl border border-slate-200 dark:border-white/[0.09] text-[12.5px] font-semibold text-slate-900 dark:text-white outline-none cursor-pointer"
                  >
                    {COMPOUNDING_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value} className="bg-white dark:bg-[#11151E]">
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-[11px] uppercase tracking-wider font-bold text-slate-500 dark:text-slate-400 block mb-1.5">
                    FD / Receipt No. (Optional)
                  </label>
                  <input
                    type="text"
                    value={accountNumber}
                    onChange={(e) => setAccountNumber(e.target.value)}
                    placeholder="e.g. FD-902184"
                    className="w-full h-10 px-3 bg-slate-50 dark:bg-[#090B10] rounded-xl border border-slate-200 dark:border-white/[0.09] text-[13px] text-slate-900 dark:text-white outline-none focus:border-amber-500"
                  />
                </div>
              </div>

              {/* Notes */}
              <div>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Optional note (e.g. Auto-renewal enabled, Nominee added)..."
                  className="w-full h-10 px-3 bg-slate-50 dark:bg-[#090B10] rounded-xl border border-slate-200 dark:border-white/[0.09] text-[12.5px] text-slate-900 dark:text-white outline-none focus:border-amber-500"
                />
              </div>

              {/* Live Calculated Maturity Preview */}
              {modalPreview.principal > 0 && modalPreview.totalDays > 0 && (
                <div className="p-3.5 rounded-2xl bg-amber-500/[0.08] border border-amber-500/25 space-y-1.5">
                  <div className="flex items-center justify-between text-[11.5px] font-semibold text-slate-600 dark:text-slate-300">
                    <span>Estimated Maturity Analysis</span>
                    <span className="font-tabular">{modalPreview.tenureLabel}</span>
                  </div>
                  <div className="flex items-baseline justify-between gap-2">
                    <div>
                      <span className="text-[20px] font-bold font-tabular text-slate-900 dark:text-white">
                        {formatRupee(modalPreview.maturityValue)}
                      </span>
                      <span className="ml-2 text-[12px] font-bold text-emerald-600 dark:text-emerald-400 font-tabular">
                        +{formatRupee(modalPreview.maturityInterest)} ({modalPreview.effectiveYieldPct}%)
                      </span>
                    </div>
                    <span className="text-[11.5px] text-slate-500 dark:text-slate-400">
                      Matures {formatDisplayDate(endDate)}
                    </span>
                  </div>
                </div>
              )}
            </form>

            {/* Footer */}
            <div className="px-5 py-3.5 border-t border-slate-100 dark:border-white/[0.07] bg-slate-50/70 dark:bg-white/[0.02] flex items-center justify-end gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="h-10 px-4 rounded-xl text-[13px] font-semibold text-slate-500 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-white/[0.06] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                form="savings-fd-form"
                disabled={isSaving}
                className="h-10 px-5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-[13px] font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {isSaving ? <LuRefreshCw className="w-4 h-4 animate-spin" /> : <LuCheckCircle2 className="w-4 h-4" />}
                <span>{editingItem ? 'Save Changes' : entryType === 'fd' ? 'Save FD' : 'Save Savings'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default SavingsFD;
