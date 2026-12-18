import React, { useState, useEffect, useMemo } from 'react';
import { onValue, push, update, remove } from 'firebase/database';
import { userDataRef } from '../utils/userDb';
import { parseTxDate, formatTime12Hour } from '../utils/analytics';
import { getBankById } from '../utils/banks';
import { useTheme } from '../contexts/ThemeContext';
import Swal from 'sweetalert2';
import {
  LuCompass,
  LuMapPin,
  LuLayoutGrid,
  LuList,
  LuCalendar,
  LuClock,
  LuPlus,
  LuPencil,
  LuTrash2,
  LuSearch,
  LuX,
  LuCheck,
  LuArrowLeft,
  LuReceipt,
  LuLink2,
  LuTag,
  LuWallet,
  LuCheckCircle2,
  LuArrowUpRight,
  LuArrowDownLeft,
  LuArrowLeftRight
} from 'react-icons/lu';

const CARD_SURFACE = 'glass-card rounded-3xl';

const getTodayIso = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

const getCurrentTime24 = () => {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

const formatIsoDisplayDate = (isoStr) => {
  if (!isoStr) return '—';
  const parts = isoStr.split('-').map(Number);
  if (parts.length !== 3 || !parts[0]) return isoStr;
  const dt = new Date(parts[0], parts[1] - 1, parts[2]);
  return dt.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
};

const formatTime12 = (time24) => {
  if (!time24 || !time24.includes(':')) return time24 || '';
  const [hStr, mStr] = time24.split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (Number.isNaN(h) || Number.isNaN(m)) return time24;
  const suffix = h >= 12 ? 'PM' : 'AM';
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  return `${String(hour12).padStart(2, '0')}:${String(m).padStart(2, '0')} ${suffix}`;
};

const formatRupee = (val) => {
  const num = Number(val || 0);
  return `₹${Math.abs(num).toLocaleString('en-IN', {
    minimumFractionDigits: num % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2
  })}`;
};

const parseIsoToDate = (isoStr) => {
  if (!isoStr) return null;
  const [y, m, d] = isoStr.split('-').map(Number);
  if (!y || !m || !d) return null;
  return new Date(y, m - 1, d, 0, 0, 0, 0);
};

const TripsPlans = () => {
  const { theme } = useTheme();
  const [trips, setTrips] = useState([]);
  const [mainTransactions, setMainTransactions] = useState([]);
  const [isLoaded, setIsLoaded] = useState(false);

  // View & filter state
  const [viewMode, setViewMode] = useState('card'); // 'card' | 'list'
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTripId, setSelectedTripId] = useState(null);

  // Create / Edit Trip Modal
  const [isTripModalOpen, setIsTripModalOpen] = useState(false);
  const [editingTrip, setEditingTrip] = useState(null);
  const [tripTitle, setTripTitle] = useState('');
  const [tripLocation, setTripLocation] = useState('');
  const [tripDescription, setTripDescription] = useState('');
  const [tripDate, setTripDate] = useState(() => getTodayIso());
  const [tripEndDate, setTripEndDate] = useState('');
  const [tripTime, setTripTime] = useState(() => getCurrentTime24());
  const [tripBudget, setTripBudget] = useState('');
  const [isSavingTrip, setIsSavingTrip] = useState(false);

  // Link / Copy Main Transactions Picker Modal
  const [isPickerOpen, setIsPickerOpen] = useState(false);
  const [pickerSearch, setPickerSearch] = useState('');
  const [pickerFilter, setPickerFilter] = useState('ALL'); // 'ALL' | 'TRIP_DATES' | 'debit' | 'credit'
  const [pickedDrafts, setPickedDrafts] = useState({}); // { [txId]: { customTitle, customNote } }
  const [isLinking, setIsLinking] = useState(false);

  // Rename / Edit single linked item modal
  const [editingItem, setEditingItem] = useState(null);
  const [editItemTitle, setEditItemTitle] = useState('');
  const [editItemNote, setEditItemNote] = useState('');

  useEffect(() => {
    const tripsRef = userDataRef('trips_plans');
    const unsubTrips = onValue(tripsRef, (snapshot) => {
      if (snapshot.exists()) {
        const data = snapshot.val();
        const list = Object.keys(data).map((key) => ({
          id: key,
          ...data[key]
        }));
        // Sort newest trip date first, then createdAt desc
        list.sort((a, b) => {
          const da = parseIsoToDate(a.startDate)?.getTime() || 0;
          const db = parseIsoToDate(b.startDate)?.getTime() || 0;
          if (db !== da) return db - da;
          return String(b.createdAt || '').localeCompare(String(a.createdAt || ''));
        });
        setTrips(list);
      } else {
        setTrips([]);
      }
      setIsLoaded(true);
    });

    const txRef = userDataRef('expense_data_history');
    const unsubTx = onValue(txRef, (snapshot) => {
      if (snapshot.exists()) {
        const data = snapshot.val();
        const list = Object.keys(data).map((key) => ({
          id: key,
          ...data[key]
        }));
        setMainTransactions(list.reverse());
      } else {
        setMainTransactions([]);
      }
    });

    return () => {
      unsubTrips();
      unsubTx();
    };
  }, []);

  // Build lookup of main transactions by id so copied items stay fresh if needed
  const mainTxById = useMemo(() => {
    const map = {};
    mainTransactions.forEach((tx) => {
      map[tx.id] = tx;
    });
    return map;
  }, [mainTransactions]);

  // Enrich each trip with computed totals, linked items list, bank icons, categories
  const enrichedTrips = useMemo(() => {
    return trips.map((trip) => {
      const rawItemsObj = trip.items && typeof trip.items === 'object' ? trip.items : {};
      const linkedItems = Object.entries(rawItemsObj)
        .map(([itemKey, item]) => {
          const liveSource = item.sourceTxId ? mainTxById[item.sourceTxId] : null;
          const amount = Number(liveSource?.amount ?? item.amount ?? 0);
          const type = liveSource?.type || item.type || 'debit';
          const date = liveSource?.date || item.date || '';
          const time = formatTime12Hour(liveSource?.time || item.time || '');
          const category = liveSource?.category || item.category || 'General';
          const bank_id = liveSource?.bank_id || item.bank_id || 'indian_bank';
          const payment_method = liveSource?.payment_method || item.payment_method || 'Bank';
          const originalPurpose = liveSource?.purpose || item.originalPurpose || 'Transaction';
          const customTitle = (item.customTitle || '').trim() || originalPurpose;
          const customNote = item.customNote ?? liveSource?.description ?? '';

          return {
            itemKey,
            sourceTxId: item.sourceTxId || null,
            amount,
            type,
            date,
            time,
            category,
            bank_id,
            payment_method,
            originalPurpose,
            customTitle,
            customNote,
            addedAt: item.addedAt || ''
          };
        })
        .sort((a, b) => {
          const da = a.date ? parseTxDate(a.date).getTime() : 0;
          const db = b.date ? parseTxDate(b.date).getTime() : 0;
          if (db !== da) return db - da;
          return String(b.addedAt || '').localeCompare(String(a.addedAt || ''));
        });

      const totalSpent = linkedItems
        .filter((i) => i.type === 'debit')
        .reduce((sum, i) => sum + i.amount, 0);
      const totalCredits = linkedItems
        .filter((i) => i.type === 'credit')
        .reduce((sum, i) => sum + i.amount, 0);
      const netCost = Number((totalSpent - totalCredits).toFixed(2));
      const budget = Number(trip.budget || 0);
      const budgetPct = budget > 0 ? Math.min(100, Number(((totalSpent / budget) * 100).toFixed(1))) : 0;

      const bankIds = Array.from(new Set(linkedItems.map((i) => i.bank_id).filter(Boolean)));
      const catMap = {};
      linkedItems
        .filter((i) => i.type === 'debit')
        .forEach((i) => {
          const c = i.category || 'General';
          catMap[c] = (catMap[c] || 0) + i.amount;
        });
      const categories = Object.entries(catMap)
        .sort((a, b) => b[1] - a[1])
        .map(([cat, amt]) => ({
          category: cat,
          amount: Number(amt.toFixed(2)),
          pct: totalSpent > 0 ? Number(((amt / totalSpent) * 100).toFixed(0)) : 0
        }));

      const todayStart = new Date();
      todayStart.setHours(0, 0, 0, 0);
      const startDt = parseIsoToDate(trip.startDate);
      const endDt = parseIsoToDate(trip.endDate || trip.startDate);
      let timeTag = 'Past';
      if (startDt && startDt > todayStart) timeTag = 'Upcoming';
      else if (endDt && endDt >= todayStart) timeTag = 'Ongoing';

      return {
        ...trip,
        linkedItems,
        totalSpent: Number(totalSpent.toFixed(2)),
        totalCredits: Number(totalCredits.toFixed(2)),
        netCost,
        budget,
        budgetPct,
        bankIds,
        categories,
        timeTag
      };
    });
  }, [trips, mainTxById]);

  const activeTrip = useMemo(
    () => enrichedTrips.find((t) => t.id === selectedTripId) || null,
    [enrichedTrips, selectedTripId]
  );

  const filteredTrips = useMemo(() => {
    if (!searchQuery.trim()) return enrichedTrips;
    const q = searchQuery.toLowerCase();
    return enrichedTrips.filter(
      (t) =>
        (t.title && t.title.toLowerCase().includes(q)) ||
        (t.location && t.location.toLowerCase().includes(q)) ||
        (t.description && t.description.toLowerCase().includes(q)) ||
        t.linkedItems.some(
          (item) =>
            item.customTitle.toLowerCase().includes(q) ||
            item.originalPurpose.toLowerCase().includes(q)
        )
    );
  }, [enrichedTrips, searchQuery]);

  const overallStats = useMemo(() => {
    const totalTrips = enrichedTrips.length;
    const totalLinkedCount = enrichedTrips.reduce((s, t) => s + t.linkedItems.length, 0);
    const totalTrackedSpend = enrichedTrips.reduce((s, t) => s + t.totalSpent, 0);
    return {
      totalTrips,
      totalLinkedCount,
      totalTrackedSpend: Number(totalTrackedSpend.toFixed(2))
    };
  }, [enrichedTrips]);

  // Open Create / Edit Trip Modal (auto-detects current date & time for new trip)
  const openCreateTripModal = () => {
    setEditingTrip(null);
    setTripTitle('');
    setTripLocation('');
    setTripDescription('');
    setTripDate(getTodayIso());
    setTripEndDate('');
    setTripTime(getCurrentTime24());
    setTripBudget('');
    setIsTripModalOpen(true);
  };

  const openEditTripModal = (trip, e) => {
    if (e) e.stopPropagation();
    setEditingTrip(trip);
    setTripTitle(trip.title || '');
    setTripLocation(trip.location || '');
    setTripDescription(trip.description || '');
    setTripDate(trip.startDate || getTodayIso());
    setTripEndDate(trip.endDate || '');
    setTripTime(trip.startTime || getCurrentTime24());
    setTripBudget(trip.budget ? String(trip.budget) : '');
    setIsTripModalOpen(true);
  };

  const handleSaveTrip = async (e) => {
    e.preventDefault();
    if (!tripTitle.trim() || !tripDate) return;

    if (tripEndDate && tripEndDate < tripDate) {
      Swal.fire({
        title: 'Invalid Date Range',
        text: 'End date must be on or after the start date.',
        icon: 'warning',
        toast: true,
        position: 'top-end',
        showConfirmButton: false,
        timer: 2400
      });
      return;
    }

    setIsSavingTrip(true);
    const payload = {
      title: tripTitle.trim(),
      location: tripLocation.trim(),
      description: tripDescription.trim(),
      startDate: tripDate,
      endDate: tripEndDate || '',
      startTime: tripTime || getCurrentTime24(),
      budget: tripBudget !== '' ? Math.max(0, Number(tripBudget) || 0) : 0,
      updatedAt: new Date().toISOString()
    };

    try {
      if (editingTrip) {
        await update(userDataRef(`trips_plans/${editingTrip.id}`), payload);
        Swal.fire({
          title: 'Trip Updated',
          text: payload.title,
          icon: 'success',
          toast: true,
          position: 'top-end',
          showConfirmButton: false,
          timer: 2200
        });
      } else {
        payload.createdAt = new Date().toISOString();
        const createdRef = await push(userDataRef('trips_plans'), payload);
        if (createdRef?.key) {
          setSelectedTripId(createdRef.key);
        }
        Swal.fire({
          title: 'Trip Created',
          text: 'Now select transactions from your main expenses to attach them.',
          icon: 'success',
          toast: true,
          position: 'top-end',
          showConfirmButton: false,
          timer: 2600
        });
      }
      setIsTripModalOpen(false);
    } catch (err) {
      console.error('Failed saving trip:', err);
      Swal.fire({
        title: 'Error',
        text: 'Could not save trip to Firebase.',
        icon: 'error',
        toast: true,
        position: 'top-end',
        showConfirmButton: false,
        timer: 2400
      });
    } finally {
      setIsSavingTrip(false);
    }
  };

  const handleDeleteTrip = async (trip, e) => {
    if (e) e.stopPropagation();
    const res = await Swal.fire({
      title: `Delete "${trip.title}"?`,
      text: 'This removes the trip folder only. Your original transactions in the main expense ledger remain untouched.',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#e11d48',
      cancelButtonColor: '#64748b',
      confirmButtonText: 'Delete Trip'
    });
    if (!res.isConfirmed) return;

    try {
      await remove(userDataRef(`trips_plans/${trip.id}`));
      if (selectedTripId === trip.id) setSelectedTripId(null);
      Swal.fire({
        title: 'Trip Deleted',
        text: 'Main expense transactions were kept safe.',
        icon: 'success',
        toast: true,
        position: 'top-end',
        showConfirmButton: false,
        timer: 2200
      });
    } catch (err) {
      console.error('Failed deleting trip:', err);
    }
  };

  // --- Transaction Picker (Copy / Link from main expense_data_history) ---
  const openPickerModal = () => {
    setPickerSearch('');
    setPickerFilter('ALL');
    setPickedDrafts({});
    setIsPickerOpen(true);
  };

  const alreadyLinkedTxIds = useMemo(() => {
    if (!activeTrip) return new Set();
    return new Set(activeTrip.linkedItems.map((i) => i.sourceTxId).filter(Boolean));
  }, [activeTrip]);

  const pickerTransactions = useMemo(() => {
    return mainTransactions.filter((tx) => {
      if (pickerFilter === 'debit' && tx.type !== 'debit') return false;
      if (pickerFilter === 'credit' && tx.type !== 'credit') return false;
      if (pickerFilter === 'TRIP_DATES' && activeTrip?.startDate) {
        if (!tx.date) return false;
        const txDt = parseTxDate(tx.date);
        const startDt = parseIsoToDate(activeTrip.startDate);
        const endDt = parseIsoToDate(activeTrip.endDate || activeTrip.startDate);
        if (endDt) endDt.setHours(23, 59, 59, 999);
        if (startDt && endDt && (txDt < startDt || txDt > endDt)) return false;
      }
      if (pickerSearch.trim()) {
        const q = pickerSearch.toLowerCase();
        const bank = getBankById(tx.bank_id);
        const hit =
          (tx.purpose && tx.purpose.toLowerCase().includes(q)) ||
          (tx.category && tx.category.toLowerCase().includes(q)) ||
          (tx.description && tx.description.toLowerCase().includes(q)) ||
          (tx.date && tx.date.toLowerCase().includes(q)) ||
          (tx.payment_method && tx.payment_method.toLowerCase().includes(q)) ||
          (bank && bank.shortName.toLowerCase().includes(q));
        if (!hit) return false;
      }
      return true;
    });
  }, [mainTransactions, pickerFilter, pickerSearch, activeTrip]);

  const togglePickTx = (tx) => {
    if (alreadyLinkedTxIds.has(tx.id)) return;
    setPickedDrafts((prev) => {
      const next = { ...prev };
      if (next[tx.id]) {
        delete next[tx.id];
      } else {
        next[tx.id] = {
          customTitle: tx.purpose || '',
          customNote: tx.description || ''
        };
      }
      return next;
    });
  };

  const pickedIds = Object.keys(pickedDrafts);
  const pickedTotalAmount = useMemo(() => {
    return pickedIds.reduce((sum, id) => {
      const tx = mainTxById[id];
      return sum + (tx ? Number(tx.amount || 0) : 0);
    }, 0);
  }, [pickedIds, mainTxById]);

  const handleConfirmLinkTransactions = async () => {
    if (!activeTrip || pickedIds.length === 0) return;
    setIsLinking(true);
    try {
      const updates = {};
      const nowIso = new Date().toISOString();

      pickedIds.forEach((txId) => {
        const tx = mainTxById[txId];
        if (!tx) return;
        const draft = pickedDrafts[txId] || {};
        updates[`items/${txId}`] = {
          sourceTxId: tx.id,
          amount: Number(tx.amount || 0),
          type: tx.type || 'debit',
          date: tx.date || '',
          time: formatTime12Hour(tx.time || ''),
          category: tx.category || 'General',
          bank_id: tx.bank_id || 'indian_bank',
          payment_method: tx.payment_method || 'Bank',
          originalPurpose: tx.purpose || 'Transaction',
          customTitle: (draft.customTitle || '').trim() || tx.purpose || 'Transaction',
          customNote: (draft.customNote || '').trim(),
          addedAt: nowIso
        };
      });
      updates.updatedAt = nowIso;

      await update(userDataRef(`trips_plans/${activeTrip.id}`), updates);
      setIsPickerOpen(false);
      Swal.fire({
        title: `${pickedIds.length} ${pickedIds.length === 1 ? 'Transaction' : 'Transactions'} Added`,
        text: `Copied into "${activeTrip.title}" with your custom titles`,
        icon: 'success',
        toast: true,
        position: 'top-end',
        showConfirmButton: false,
        timer: 2400
      });
    } catch (err) {
      console.error('Failed linking transactions to trip:', err);
      Swal.fire({
        title: 'Error',
        text: 'Could not add selected transactions to trip.',
        icon: 'error',
        toast: true,
        position: 'top-end',
        showConfirmButton: false,
        timer: 2400
      });
    } finally {
      setIsLinking(false);
    }
  };

  // --- Rename / Edit Custom Title & Note on a Linked Item ---
  const openEditLinkedItem = (item) => {
    setEditingItem(item);
    setEditItemTitle(item.customTitle || item.originalPurpose || '');
    setEditItemNote(item.customNote || '');
  };

  const handleSaveLinkedItemEdit = async (e) => {
    e.preventDefault();
    if (!activeTrip || !editingItem || !editItemTitle.trim()) return;
    try {
      await update(userDataRef(`trips_plans/${activeTrip.id}/items/${editingItem.itemKey}`), {
        customTitle: editItemTitle.trim(),
        customNote: editItemNote.trim()
      });
      setEditingItem(null);
      Swal.fire({
        title: 'Title Updated',
        text: 'Updated inside this trip (main ledger unchanged)',
        icon: 'success',
        toast: true,
        position: 'top-end',
        showConfirmButton: false,
        timer: 2000
      });
    } catch (err) {
      console.error('Failed renaming trip item:', err);
    }
  };

  const handleRemoveLinkedItem = async (item) => {
    if (!activeTrip) return;
    const res = await Swal.fire({
      title: `Remove "${item.customTitle}" from trip?`,
      text: 'This only unlinks it from this trip. Your original main expense stays safe.',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#e11d48',
      cancelButtonColor: '#64748b',
      confirmButtonText: 'Remove'
    });
    if (!res.isConfirmed) return;

    try {
      await remove(userDataRef(`trips_plans/${activeTrip.id}/items/${item.itemKey}`));
    } catch (err) {
      console.error('Failed removing linked item:', err);
    }
  };

  if (!isLoaded) {
    return (
      <div className="w-full max-w-[1360px] mx-auto px-4 md:px-8 py-6 space-y-6">
        <div className="h-9 w-56 rounded-xl skeleton-shimmer" />
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {[0, 1, 2].map((i) => (
            <div key={i} className={`${CARD_SURFACE} p-5 h-28 skeleton-shimmer`} />
          ))}
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[0, 1, 2].map((i) => (
            <div key={i} className={`${CARD_SURFACE} p-5 h-44 skeleton-shimmer`} />
          ))}
        </div>
      </div>
    );
  }

  // =========================================================================
  // DETAIL VIEW WHEN A TRIP CARD / ROW IS OPENED
  // =========================================================================
  if (activeTrip) {
    const dateRangeStr = activeTrip.endDate && activeTrip.endDate !== activeTrip.startDate
      ? `${formatIsoDisplayDate(activeTrip.startDate)} – ${formatIsoDisplayDate(activeTrip.endDate)}`
      : formatIsoDisplayDate(activeTrip.startDate);

    return (
      <div className="w-full max-w-[1280px] mx-auto px-4 md:px-8 py-6 pb-24 md:pb-12 space-y-5">
        {/* Back + Actions Header */}
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5 min-w-0">
            <button
              type="button"
              onClick={() => setSelectedTripId(null)}
              className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-slate-500 dark:text-slate-400 hover:text-amber-600 dark:hover:text-amber-400 cursor-pointer transition-colors"
            >
              <LuArrowLeft className="w-3.5 h-3.5" />
              <span>All Trips &amp; Plans</span>
            </button>

            <div className="flex items-center gap-2.5 flex-wrap">
              <h1 className="text-[24px] font-bold text-slate-900 dark:text-white tracking-tight">
                {activeTrip.title}
              </h1>
              {activeTrip.location && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full glass-subtle text-[11.5px] font-semibold text-slate-700 dark:text-slate-200">
                  <LuMapPin className="w-3 h-3 text-amber-500" />
                  <span>{activeTrip.location}</span>
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-3 text-[12.5px] text-slate-500 dark:text-slate-400">
              <span className="inline-flex items-center gap-1.5 font-medium">
                <LuCalendar className="w-3.5 h-3.5 text-amber-500" />
                <span>{dateRangeStr}</span>
              </span>
              {activeTrip.startTime && (
                <span className="inline-flex items-center gap-1.5 font-medium">
                  <LuClock className="w-3.5 h-3.5 text-amber-500" />
                  <span>{formatTime12(activeTrip.startTime)}</span>
                </span>
              )}
            </div>

            {activeTrip.description && (
              <p className="text-[13.5px] text-slate-600 dark:text-slate-300 max-w-2xl pt-0.5">
                {activeTrip.description}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={(e) => openEditTripModal(activeTrip, e)}
              className="h-10 px-3.5 rounded-full glass-subtle hover:border-amber-400/40 text-slate-700 dark:text-slate-200 text-[12.5px] font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-all"
            >
              <LuPencil className="w-3.5 h-3.5" />
              <span>Edit Trip</span>
            </button>
            <button
              type="button"
              onClick={(e) => handleDeleteTrip(activeTrip, e)}
              className="w-10 h-10 rounded-full glass-subtle hover:border-rose-400/50 text-slate-500 hover:text-rose-500 flex items-center justify-center cursor-pointer transition-all"
              title="Delete trip"
            >
              <LuTrash2 className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={openPickerModal}
              className="h-10 px-4 rounded-full glass-pill-gold hover:brightness-105 text-slate-950 text-[13px] font-bold inline-flex items-center gap-2 active:scale-[0.98] cursor-pointer transition-all"
            >
              <LuLink2 className="w-4 h-4" />
              <span>Select Transactions</span>
            </button>
          </div>
        </div>

        {/* Trip Summary KPIs */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className={`${CARD_SURFACE} p-4 sm:p-5`}>
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Trip Expenses
            </span>
            <div className="text-[24px] font-bold text-rose-600 dark:text-rose-400 font-tabular mt-1">
              {formatRupee(activeTrip.totalSpent)}
            </div>
            <span className="text-[11.5px] text-slate-500 dark:text-slate-400">
              {activeTrip.linkedItems.filter((i) => i.type === 'debit').length} expenses linked
            </span>
          </div>

          <div className={`${CARD_SURFACE} p-4 sm:p-5`}>
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Splits / Credits
            </span>
            <div className="text-[24px] font-bold text-emerald-600 dark:text-emerald-400 font-tabular mt-1">
              +{formatRupee(activeTrip.totalCredits)}
            </div>
            <span className="text-[11.5px] text-slate-500 dark:text-slate-400">
              Reimbursements or refunds
            </span>
          </div>

          <div className={`${CARD_SURFACE} p-4 sm:p-5`}>
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Net Trip Cost
            </span>
            <div className="text-[24px] font-bold text-slate-900 dark:text-white font-tabular mt-1">
              {formatRupee(activeTrip.netCost)}
            </div>
            <span className="text-[11.5px] text-slate-500 dark:text-slate-400">
              Expenses minus credits
            </span>
          </div>

          <div className={`${CARD_SURFACE} p-4 sm:p-5`}>
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              {activeTrip.budget > 0 ? 'Planned Budget' : 'Total Entries'}
            </span>
            {activeTrip.budget > 0 ? (
              <>
                <div className="text-[24px] font-bold text-amber-600 dark:text-amber-400 font-tabular mt-1">
                  {formatRupee(activeTrip.budget)}
                </div>
                <div className="w-full h-1.5 bg-slate-200/80 dark:bg-white/[0.08] rounded-full overflow-hidden mt-2">
                  <div
                    className={`h-full rounded-full ${
                      activeTrip.totalSpent > activeTrip.budget ? 'bg-rose-500' : 'bg-amber-500 dark:bg-amber-400'
                    }`}
                    style={{ width: `${activeTrip.budgetPct}%` }}
                  />
                </div>
              </>
            ) : (
              <>
                <div className="text-[24px] font-bold text-slate-900 dark:text-white font-tabular mt-1">
                  {activeTrip.linkedItems.length}
                </div>
                <span className="text-[11.5px] text-slate-500 dark:text-slate-400">
                  Copied from main ledger
                </span>
              </>
            )}
          </div>
        </div>

        {/* Category Breakdown Strip (if expenses exist) */}
        {activeTrip.categories.length > 0 && (
          <div className={`${CARD_SURFACE} p-4 flex flex-wrap items-center gap-2.5`}>
            <span className="text-[11.5px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mr-1">
              Breakdown:
            </span>
            {activeTrip.categories.map((cat) => (
              <span
                key={cat.category}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full glass-subtle text-[12px]"
              >
                <LuTag className="w-3 h-3 text-amber-500" />
                <span className="font-semibold text-slate-800 dark:text-slate-200">{cat.category}</span>
                <span className="font-bold font-tabular text-slate-900 dark:text-white">
                  {formatRupee(cat.amount)}
                </span>
                <span className="text-[11px] text-slate-500 dark:text-slate-400">({cat.pct}%)</span>
              </span>
            ))}
          </div>
        )}

        {/* Linked Transactions List */}
        <section className={`${CARD_SURFACE} p-5 space-y-4`}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-[16px] font-bold text-slate-900 dark:text-white">
                Trip Transactions ({activeTrip.linkedItems.length})
              </h2>
              <p className="text-[12px] text-slate-500 dark:text-slate-400">
                Copied from your main expenses · Rename any title here without altering your main transaction history
              </p>
            </div>
            <button
              type="button"
              onClick={openPickerModal}
              className="h-9 px-3.5 rounded-full glass-subtle hover:border-amber-400/50 text-amber-700 dark:text-amber-300 text-[12.5px] font-bold inline-flex items-center gap-1.5 cursor-pointer transition-all"
            >
              <LuPlus className="w-3.5 h-3.5" />
              <span>Add from main expenses</span>
            </button>
          </div>

          {activeTrip.linkedItems.length > 0 ? (
            <div className="divide-y divide-slate-200/60 dark:divide-white/[0.06]">
              {activeTrip.linkedItems.map((item) => {
                const bank = getBankById(item.bank_id);
                const isCredit = item.type === 'credit';
                const isTransfer = item.type === 'transfer';
                const wasRenamed =
                  item.customTitle.trim().toLowerCase() !== item.originalPurpose.trim().toLowerCase();

                return (
                  <div
                    key={item.itemKey}
                    className="py-3.5 flex items-start sm:items-center justify-between gap-3 group"
                  >
                    <div className="flex items-start sm:items-center gap-3 min-w-0">
                      {bank ? (
                        <span className="w-9 h-9 rounded-full bg-white border border-slate-200 dark:border-white/15 overflow-hidden shrink-0 shadow-sm mt-0.5 sm:mt-0">
                          <img src={bank.icon} alt={bank.shortName} className="w-full h-full object-cover" />
                        </span>
                      ) : (
                        <span className="w-9 h-9 rounded-full glass-subtle flex items-center justify-center shrink-0">
                          <LuReceipt className="w-4 h-4 text-amber-500" />
                        </span>
                      )}

                      <div className="min-w-0 space-y-0.5">
                        <div className="text-[14.5px] font-bold text-slate-900 dark:text-white leading-snug break-words">
                          {item.customTitle}
                        </div>

                        {item.customNote && (
                          <div className="text-[12.5px] text-slate-600 dark:text-slate-300 break-words">
                            {item.customNote}
                          </div>
                        )}

                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11.5px] text-slate-500 dark:text-slate-400">
                          <span>{item.category}</span>
                          <span>·</span>
                          <span>{item.payment_method}</span>
                          {bank && (
                            <>
                              <span>·</span>
                              <span>{bank.shortName}</span>
                            </>
                          )}
                          {item.date && (
                            <>
                              <span>·</span>
                              <span className="font-tabular">
                                {item.date}
                                {item.time ? `, ${item.time}` : ''}
                              </span>
                            </>
                          )}
                          {wasRenamed && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-700 dark:text-amber-300 text-[10.5px] font-semibold">
                              Main ledger: &ldquo;{item.originalPurpose}&rdquo;
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <div className="text-right mr-1">
                        <div
                          className={`text-[15px] font-bold font-tabular whitespace-nowrap ${
                            isCredit
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : isTransfer
                              ? 'text-sky-600 dark:text-sky-400'
                              : 'text-rose-600 dark:text-rose-400'
                          }`}
                        >
                          {isCredit ? '+' : isTransfer ? '' : '-'}
                          {formatRupee(item.amount)}
                        </div>
                        <div className="text-[10.5px] text-slate-400 uppercase font-semibold">
                          {isCredit ? 'Credit' : isTransfer ? 'Transfer' : 'Expense'}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => openEditLinkedItem(item)}
                        className="w-8 h-8 rounded-full glass-subtle hover:border-amber-400/50 text-slate-600 dark:text-slate-300 hover:text-amber-600 dark:hover:text-amber-400 flex items-center justify-center cursor-pointer transition-colors"
                        title="Rename title or edit note for this trip"
                        aria-label="Edit trip transaction title"
                      >
                        <LuPencil className="w-3.5 h-3.5" />
                      </button>

                      <button
                        type="button"
                        onClick={() => handleRemoveLinkedItem(item)}
                        className="w-8 h-8 rounded-full glass-subtle hover:border-rose-400/50 text-slate-500 hover:text-rose-500 flex items-center justify-center cursor-pointer transition-colors"
                        title="Unlink from this trip (keeps main expense safe)"
                        aria-label="Remove from trip"
                      >
                        <LuTrash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="py-12 text-center">
              <div className="w-12 h-12 rounded-2xl bg-amber-500/12 text-amber-500 flex items-center justify-center mx-auto mb-3">
                <LuLink2 className="w-6 h-6" />
              </div>
              <p className="text-[15px] font-bold text-slate-900 dark:text-white">
                No transactions linked to &ldquo;{activeTrip.title}&rdquo; yet
              </p>
              <p className="text-[12.5px] text-slate-500 dark:text-slate-400 mt-1 max-w-md mx-auto">
                Click below to pick transactions from your main expense history and give each one a proper trip title &amp; note.
              </p>
              <button
                type="button"
                onClick={openPickerModal}
                className="mt-4 h-10 px-5 rounded-full glass-pill-gold text-slate-950 text-[13px] font-bold inline-flex items-center gap-2 cursor-pointer"
              >
                <LuPlus className="w-4 h-4" />
                <span>Select Transactions</span>
              </button>
            </div>
          )}
        </section>

        {/* Modals inside detail view */}
        {renderTripFormModal()}
        {renderPickerModal()}
        {renderEditItemModal()}
      </div>
    );
  }

  // --- Shared Modal Render Helpers ---
  function renderTripFormModal() {
    if (!isTripModalOpen) return null;
    return (
      <div
        className="fixed inset-0 z-[115] flex items-end sm:items-center justify-center bg-black/60 dark:bg-black/75 backdrop-blur-sm sm:p-4"
        onClick={() => setIsTripModalOpen(false)}
      >
        <div
          className="glass-modal w-full max-w-md rounded-t-3xl sm:rounded-3xl flex flex-col max-h-[92dvh] overflow-hidden"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="px-5 py-4 border-b border-slate-200/60 dark:border-white/[0.08] flex items-center justify-between shrink-0">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-600 dark:text-amber-400 flex items-center justify-center">
                <LuCompass className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-[15.5px] font-bold text-slate-900 dark:text-white leading-tight">
                  {editingTrip ? 'Edit Trip / Plan' : 'New Trip or Planned Event'}
                </h2>
                <p className="text-[11.5px] text-slate-500 dark:text-slate-400">
                  Date &amp; time auto-detected · Pick any past date anytime
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setIsTripModalOpen(false)}
              className="w-8 h-8 rounded-full glass-subtle text-slate-500 dark:text-slate-300 flex items-center justify-center cursor-pointer"
            >
              <LuX className="w-4 h-4" />
            </button>
          </div>

          <form id="trip-plan-form" onSubmit={handleSaveTrip} className="flex-1 overflow-y-auto px-5 py-4 space-y-3.5">
            <div>
              <label className="text-[11px] uppercase tracking-wider font-bold text-slate-500 dark:text-slate-400 block mb-1.5">
                Trip / Event Title
              </label>
              <input
                type="text"
                required
                autoFocus
                value={tripTitle}
                onChange={(e) => setTripTitle(e.target.value)}
                placeholder="e.g. Village Trip, Goa Weekend, Family Function"
                className="w-full h-10 px-3.5 glass-subtle rounded-xl text-[13.5px] font-semibold text-slate-900 dark:text-white outline-none focus:border-amber-500"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-[11px] uppercase tracking-wider font-bold text-slate-500 dark:text-slate-400 block mb-1.5">
                  Place / Tag (Optional)
                </label>
                <div className="relative">
                  <LuMapPin className="w-3.5 h-3.5 text-amber-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={tripLocation}
                    onChange={(e) => setTripLocation(e.target.value)}
                    placeholder="e.g. Village, Pune"
                    className="w-full h-10 pl-8 pr-3 glass-subtle rounded-xl text-[13px] text-slate-900 dark:text-white outline-none focus:border-amber-500"
                  />
                </div>
              </div>

              <div>
                <label className="text-[11px] uppercase tracking-wider font-bold text-slate-500 dark:text-slate-400 block mb-1.5">
                  Planned Budget (₹)
                </label>
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={tripBudget}
                  onChange={(e) => setTripBudget(e.target.value)}
                  placeholder="Optional"
                  className="w-full h-10 px-3 glass-subtle rounded-xl text-[13px] font-bold font-tabular text-slate-900 dark:text-white outline-none focus:border-amber-500"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div>
                <label className="text-[11px] uppercase tracking-wider font-bold text-slate-500 dark:text-slate-400 block mb-1.5">
                  Date (Past OK)
                </label>
                <input
                  type="date"
                  required
                  value={tripDate}
                  onChange={(e) => setTripDate(e.target.value)}
                  style={{ colorScheme: theme }}
                  className="w-full h-10 px-2.5 glass-subtle rounded-xl text-[12.5px] font-semibold text-slate-900 dark:text-white outline-none focus:border-amber-500"
                />
              </div>

              <div>
                <label className="text-[11px] uppercase tracking-wider font-bold text-slate-500 dark:text-slate-400 block mb-1.5">
                  End Date
                </label>
                <input
                  type="date"
                  value={tripEndDate}
                  onChange={(e) => setTripEndDate(e.target.value)}
                  style={{ colorScheme: theme }}
                  className="w-full h-10 px-2.5 glass-subtle rounded-xl text-[12.5px] font-semibold text-slate-900 dark:text-white outline-none focus:border-amber-500"
                />
              </div>

              <div>
                <label className="text-[11px] uppercase tracking-wider font-bold text-slate-500 dark:text-slate-400 block mb-1.5">
                  Time (Auto)
                </label>
                <input
                  type="time"
                  value={tripTime}
                  onChange={(e) => setTripTime(e.target.value)}
                  style={{ colorScheme: theme }}
                  className="w-full h-10 px-2.5 glass-subtle rounded-xl text-[12.5px] font-semibold text-slate-900 dark:text-white outline-none focus:border-amber-500"
                />
              </div>
            </div>

            <div>
              <label className="text-[11px] uppercase tracking-wider font-bold text-slate-500 dark:text-slate-400 block mb-1.5">
                Description
              </label>
              <textarea
                rows={3}
                value={tripDescription}
                onChange={(e) => setTripDescription(e.target.value)}
                placeholder="Notes about this trip, who joined, travel details..."
                className="w-full p-3 glass-subtle rounded-xl text-[13px] text-slate-900 dark:text-white outline-none focus:border-amber-500 resize-none"
              />
            </div>
          </form>

          <div className="px-5 py-3.5 border-t border-slate-200/60 dark:border-white/[0.08] flex items-center justify-end gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setIsTripModalOpen(false)}
              className="h-10 px-4 rounded-full text-[13px] font-semibold text-slate-500 dark:text-slate-300 hover:bg-slate-200/50 dark:hover:bg-white/[0.06] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="trip-plan-form"
              disabled={isSavingTrip}
              className="h-10 px-5 rounded-full glass-pill-gold text-slate-950 text-[13px] font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <LuCheck className="w-4 h-4" />
              <span>{editingTrip ? 'Save Changes' : 'Create Trip'}</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  function renderPickerModal() {
    if (!isPickerOpen || !activeTrip) return null;
    return (
      <div
        className="fixed inset-0 z-[120] flex items-end sm:items-center justify-center bg-black/60 dark:bg-black/75 backdrop-blur-sm sm:p-4"
        onClick={() => setIsPickerOpen(false)}
      >
        <div
          className="glass-modal w-full max-w-2xl rounded-t-3xl sm:rounded-3xl flex flex-col max-h-[90dvh] overflow-hidden"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header */}
          <div className="px-5 py-4 border-b border-slate-200/60 dark:border-white/[0.08] flex items-center justify-between shrink-0">
            <div>
              <h2 className="text-[16px] font-bold text-slate-900 dark:text-white">
                Select Main Transactions for &ldquo;{activeTrip.title}&rdquo;
              </h2>
              <p className="text-[12px] text-slate-500 dark:text-slate-400">
                Pick any current or past transactions and customize their title &amp; description for this trip
              </p>
            </div>
            <button
              type="button"
              onClick={() => setIsPickerOpen(false)}
              className="w-8 h-8 rounded-full glass-subtle text-slate-500 dark:text-slate-300 flex items-center justify-center cursor-pointer"
            >
              <LuX className="w-4 h-4" />
            </button>
          </div>

          {/* Search & Quick Filter Bar */}
          <div className="px-5 py-3 border-b border-slate-200/50 dark:border-white/[0.06] space-y-2.5 shrink-0">
            <div className="relative">
              <LuSearch className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={pickerSearch}
                onChange={(e) => setPickerSearch(e.target.value)}
                placeholder="Search by merchant, date, bank, category, or note..."
                className="w-full h-10 pl-10 pr-4 glass-subtle rounded-full text-[13px] text-slate-900 dark:text-white placeholder:text-slate-400 outline-none focus:border-amber-500"
              />
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
              {[
                { id: 'ALL', label: 'All Past Transactions' },
                { id: 'TRIP_DATES', label: 'Match Trip Dates' },
                { id: 'debit', label: 'Expenses Only' },
                { id: 'credit', label: 'Credits / Splits' }
              ].map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setPickerFilter(f.id)}
                  className={`h-8 px-3 rounded-full text-[12px] font-semibold border transition-all cursor-pointer shrink-0 ${
                    pickerFilter === f.id
                      ? 'glass-active-amber text-slate-900 dark:text-amber-300'
                      : 'glass-subtle text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {/* Scrollable Transaction Picker List */}
          <div className="flex-1 overflow-y-auto px-5 py-3 space-y-2">
            {pickerTransactions.length > 0 ? (
              pickerTransactions.map((tx) => {
                const isAlreadyLinked = alreadyLinkedTxIds.has(tx.id);
                const draft = pickedDrafts[tx.id];
                const isSelected = Boolean(draft);
                const bank = getBankById(tx.bank_id);
                const isCredit = tx.type === 'credit';
                const isTransfer = tx.type === 'transfer';

                return (
                  <div
                    key={tx.id}
                    className={`rounded-2xl border p-3 transition-all ${
                      isAlreadyLinked
                        ? 'opacity-55 glass-subtle'
                        : isSelected
                        ? 'glass-active-amber'
                        : 'glass-subtle hover:border-amber-400/40'
                    }`}
                  >
                    <button
                      type="button"
                      disabled={isAlreadyLinked}
                      onClick={() => togglePickTx(tx)}
                      className="w-full flex items-center justify-between gap-3 text-left cursor-pointer disabled:cursor-not-allowed"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                            isAlreadyLinked
                              ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-500'
                              : isSelected
                              ? 'bg-amber-500 border-amber-500 text-slate-950'
                              : 'border-slate-300 dark:border-white/25'
                          }`}
                        >
                          {(isSelected || isAlreadyLinked) && <LuCheck className="w-3.5 h-3.5" />}
                        </span>

                        {bank && (
                          <span className="w-7 h-7 rounded-full bg-white border border-slate-200 dark:border-white/15 overflow-hidden shrink-0">
                            <img src={bank.icon} alt={bank.shortName} className="w-full h-full object-cover" />
                          </span>
                        )}

                        <div className="min-w-0">
                          <div className="text-[13.5px] font-bold text-slate-900 dark:text-white truncate">
                            {tx.purpose || 'Transaction'}
                          </div>
                          <div className="text-[11.5px] text-slate-500 dark:text-slate-400 truncate">
                            {tx.date} · {tx.category || 'General'} · {tx.payment_method || 'Bank'}
                            {bank ? ` · ${bank.shortName}` : ''}
                          </div>
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <div
                          className={`text-[14px] font-bold font-tabular ${
                            isCredit
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : isTransfer
                              ? 'text-sky-600 dark:text-sky-400'
                              : 'text-rose-600 dark:text-rose-400'
                          }`}
                        >
                          {isCredit ? '+' : isTransfer ? '' : '-'}
                          {formatRupee(tx.amount)}
                        </div>
                        {isAlreadyLinked && (
                          <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400">
                            Already added
                          </span>
                        )}
                      </div>
                    </button>

                    {/* Custom Title & Description inputs when checked! */}
                    {isSelected && (
                      <div className="mt-3 pt-2.5 border-t border-amber-500/25 grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <div>
                          <label className="text-[10px] uppercase tracking-wider font-bold text-amber-700 dark:text-amber-300 block mb-1">
                            Title inside &ldquo;{activeTrip.title}&rdquo;
                          </label>
                          <input
                            type="text"
                            value={draft.customTitle}
                            onChange={(e) =>
                              setPickedDrafts((prev) => ({
                                ...prev,
                                [tx.id]: { ...prev[tx.id], customTitle: e.target.value }
                              }))
                            }
                            placeholder="Rename for this trip (e.g. Train ticket)"
                            className="w-full h-9 px-3 rounded-xl bg-white/80 dark:bg-[#090C14]/80 border border-amber-500/35 text-[12.5px] font-semibold text-slate-900 dark:text-white outline-none focus:border-amber-500"
                          />
                        </div>
                        <div>
                          <label className="text-[10px] uppercase tracking-wider font-bold text-slate-500 dark:text-slate-400 block mb-1">
                            Description / Note (Optional)
                          </label>
                          <input
                            type="text"
                            value={draft.customNote}
                            onChange={(e) =>
                              setPickedDrafts((prev) => ({
                                ...prev,
                                [tx.id]: { ...prev[tx.id], customNote: e.target.value }
                              }))
                            }
                            placeholder="Optional detail for this trip..."
                            className="w-full h-9 px-3 rounded-xl bg-white/80 dark:bg-[#090C14]/80 border border-slate-200 dark:border-white/[0.12] text-[12.5px] text-slate-900 dark:text-white outline-none focus:border-amber-500"
                          />
                        </div>
                      </div>
                    )}
                  </div>
                );
              })
            ) : (
              <div className="py-12 text-center text-[13px] text-slate-500 dark:text-slate-400">
                No matching transactions found. Try switching to &ldquo;All Past Transactions&rdquo;.
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="px-5 py-3.5 border-t border-slate-200/60 dark:border-white/[0.08] flex flex-wrap items-center justify-between gap-3 shrink-0">
            <div className="text-[12.5px] text-slate-600 dark:text-slate-300 font-tabular">
              <strong>{pickedIds.length}</strong> selected
              {pickedIds.length > 0 && ` · Total ${formatRupee(pickedTotalAmount)}`}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setIsPickerOpen(false)}
                className="h-9 px-4 rounded-full text-[13px] font-semibold text-slate-500 dark:text-slate-300 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={pickedIds.length === 0 || isLinking}
                onClick={handleConfirmLinkTransactions}
                className="h-9 px-5 rounded-full glass-pill-gold text-slate-950 text-[13px] font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
              >
                <LuCheckCircle2 className="w-4 h-4" />
                <span>
                  {isLinking
                    ? 'Adding...'
                    : `Add ${pickedIds.length || ''} to Trip`}
                </span>
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  function renderEditItemModal() {
    if (!editingItem) return null;
    return (
      <div
        className="fixed inset-0 z-[125] flex items-center justify-center bg-black/60 dark:bg-black/75 backdrop-blur-sm p-4"
        onClick={() => setEditingItem(null)}
      >
        <div
          className="glass-modal w-full max-w-sm rounded-3xl overflow-hidden"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="px-5 py-4 border-b border-slate-200/60 dark:border-white/[0.08] flex items-center justify-between">
            <div>
              <h3 className="text-[15px] font-bold text-slate-900 dark:text-white">
                Rename Trip Expense
              </h3>
              <p className="text-[11.5px] text-slate-500 dark:text-slate-400">
                Main ledger title: &ldquo;{editingItem.originalPurpose}&rdquo;
              </p>
            </div>
            <button
              type="button"
              onClick={() => setEditingItem(null)}
              className="w-8 h-8 rounded-full glass-subtle flex items-center justify-center text-slate-500 cursor-pointer"
            >
              <LuX className="w-4 h-4" />
            </button>
          </div>

          <form onSubmit={handleSaveLinkedItemEdit} className="p-5 space-y-3.5">
            <div>
              <label className="text-[11px] uppercase tracking-wider font-bold text-slate-500 dark:text-slate-400 block mb-1.5">
                Custom Title for This Trip
              </label>
              <input
                type="text"
                required
                autoFocus
                value={editItemTitle}
                onChange={(e) => setEditItemTitle(e.target.value)}
                className="w-full h-10 px-3 glass-subtle rounded-xl text-[13.5px] font-semibold text-slate-900 dark:text-white outline-none focus:border-amber-500"
              />
            </div>

            <div>
              <label className="text-[11px] uppercase tracking-wider font-bold text-slate-500 dark:text-slate-400 block mb-1.5">
                Description / Note
              </label>
              <textarea
                rows={2}
                value={editItemNote}
                onChange={(e) => setEditItemNote(e.target.value)}
                placeholder="Optional note..."
                className="w-full p-3 glass-subtle rounded-xl text-[13px] text-slate-900 dark:text-white outline-none focus:border-amber-500 resize-none"
              />
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setEditingItem(null)}
                className="h-9 px-4 rounded-full text-[13px] font-semibold text-slate-500 dark:text-slate-300 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="h-9 px-5 rounded-full glass-pill-gold text-slate-950 text-[13px] font-bold cursor-pointer"
              >
                Save Title
              </button>
            </div>
          </form>
        </div>
      </div>
    );
  }

  // =========================================================================
  // MAIN TRIPS & PLANS OVERVIEW (CARD VIEW + LIST VIEW)
  // =========================================================================
  return (
    <div className="w-full max-w-[1360px] mx-auto px-4 md:px-8 py-6 pb-24 md:pb-12 space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-[24px] font-bold text-slate-900 dark:text-white tracking-tight">
              Trips &amp; Plans
            </h1>
            <span className="px-2.5 py-0.5 rounded-full glass-subtle text-[11.5px] font-semibold text-amber-700 dark:text-amber-300">
              {overallStats.totalTrips} {overallStats.totalTrips === 1 ? 'Trip' : 'Trips'}
            </span>
          </div>
          <p className="text-[13px] text-slate-500 dark:text-slate-400 mt-0.5">
            Group main expenses into trips or events with custom titles, dates, and auto-detected time
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Card View / List View Switcher */}
          <div className="inline-flex items-center p-1 rounded-full glass-subtle">
            <button
              type="button"
              onClick={() => setViewMode('card')}
              className={`h-8 px-3.5 rounded-full text-[12px] font-bold inline-flex items-center gap-1.5 transition-all cursor-pointer ${
                viewMode === 'card'
                  ? 'glass-active-amber border text-slate-900 dark:text-amber-300'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <LuLayoutGrid className="w-3.5 h-3.5" />
              <span>Cards</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`h-8 px-3.5 rounded-full text-[12px] font-bold inline-flex items-center gap-1.5 transition-all cursor-pointer ${
                viewMode === 'list'
                  ? 'glass-active-amber border text-slate-900 dark:text-amber-300'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <LuList className="w-3.5 h-3.5" />
              <span>List</span>
            </button>
          </div>

          <button
            type="button"
            onClick={openCreateTripModal}
            className="h-10 px-4 rounded-full glass-pill-gold hover:brightness-105 text-slate-950 text-[13px] font-bold inline-flex items-center gap-2 active:scale-[0.98] cursor-pointer transition-all"
          >
            <LuPlus className="w-4 h-4" />
            <span>New Trip / Plan</span>
          </button>
        </div>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className={`${CARD_SURFACE} p-5 flex items-center justify-between`}>
          <div>
            <span className="text-[11.5px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Total Trips &amp; Plans
            </span>
            <div className="text-[24px] font-bold text-slate-900 dark:text-white font-tabular mt-1">
              {overallStats.totalTrips}
            </div>
          </div>
          <div className="w-10 h-10 rounded-2xl bg-amber-500/12 text-amber-600 dark:text-amber-400 flex items-center justify-center">
            <LuCompass className="w-5 h-5" />
          </div>
        </div>

        <div className={`${CARD_SURFACE} p-5 flex items-center justify-between`}>
          <div>
            <span className="text-[11.5px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Total Trip Spend
            </span>
            <div className="text-[24px] font-bold text-rose-600 dark:text-rose-400 font-tabular mt-1">
              {formatRupee(overallStats.totalTrackedSpend)}
            </div>
          </div>
          <div className="w-10 h-10 rounded-2xl bg-rose-500/12 text-rose-600 dark:text-rose-400 flex items-center justify-center">
            <LuWallet className="w-5 h-5" />
          </div>
        </div>

        <div className={`${CARD_SURFACE} p-5 flex items-center justify-between`}>
          <div>
            <span className="text-[11.5px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Linked Expenses
            </span>
            <div className="text-[24px] font-bold text-slate-900 dark:text-white font-tabular mt-1">
              {overallStats.totalLinkedCount}
            </div>
          </div>
          <div className="w-10 h-10 rounded-2xl bg-sky-500/12 text-sky-600 dark:text-sky-400 flex items-center justify-center">
            <LuLink2 className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Search Bar */}
      {enrichedTrips.length > 0 && (
        <div className="relative max-w-md">
          <LuSearch className="w-4 h-4 absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search trips, places, or linked expense titles..."
            className="w-full h-10 pl-10 pr-4 glass-subtle rounded-full text-[13px] text-slate-900 dark:text-white placeholder:text-slate-400 outline-none focus:border-amber-500"
          />
        </div>
      )}

      {/* Trips Content: Card View OR List View */}
      {filteredTrips.length > 0 ? (
        viewMode === 'card' ? (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {filteredTrips.map((trip) => {
              const dateRange =
                trip.endDate && trip.endDate !== trip.startDate
                  ? `${formatIsoDisplayDate(trip.startDate)} – ${formatIsoDisplayDate(trip.endDate)}`
                  : formatIsoDisplayDate(trip.startDate);

              return (
                <div
                  key={trip.id}
                  onClick={() => setSelectedTripId(trip.id)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') setSelectedTripId(trip.id);
                  }}
                  className={`${CARD_SURFACE} p-5 flex flex-col justify-between gap-4 cursor-pointer hover:border-amber-400/50 transition-all group text-left`}
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-10 h-10 rounded-2xl bg-amber-500/12 border border-amber-500/25 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                          <LuCompass className="w-5 h-5" />
                        </div>
                        <div className="min-w-0">
                          <h2 className="text-[16px] font-bold text-slate-900 dark:text-white truncate group-hover:text-amber-600 dark:group-hover:text-amber-400 transition-colors">
                            {trip.title}
                          </h2>
                          <div className="flex items-center gap-2 text-[11.5px] text-slate-500 dark:text-slate-400 mt-0.5">
                            <span className="inline-flex items-center gap-1">
                              <LuCalendar className="w-3 h-3 text-amber-500" />
                              {dateRange}
                            </span>
                            {trip.startTime && (
                              <span className="inline-flex items-center gap-1">
                                <LuClock className="w-3 h-3" />
                                {formatTime12(trip.startTime)}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={(e) => openEditTripModal(trip, e)}
                          className="w-7 h-7 rounded-full glass-subtle text-slate-500 hover:text-amber-500 flex items-center justify-center cursor-pointer"
                          title="Edit trip"
                        >
                          <LuPencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => handleDeleteTrip(trip, e)}
                          className="w-7 h-7 rounded-full glass-subtle text-slate-500 hover:text-rose-500 flex items-center justify-center cursor-pointer"
                          title="Delete trip"
                        >
                          <LuTrash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {trip.description && (
                      <p className="text-[12.5px] text-slate-600 dark:text-slate-300 line-clamp-2 leading-relaxed">
                        {trip.description}
                      </p>
                    )}

                    {/* Spend & Entries Strip */}
                    <div className="p-3 rounded-2xl glass-subtle flex items-center justify-between gap-2">
                      <div>
                        <span className="text-[10.5px] uppercase tracking-wider font-semibold text-slate-400 block">
                          Total Spent
                        </span>
                        <span className="text-[18px] font-bold font-tabular text-rose-600 dark:text-rose-400">
                          {formatRupee(trip.totalSpent)}
                        </span>
                      </div>
                      <div className="text-right">
                        <span className="text-[10.5px] uppercase tracking-wider font-semibold text-slate-400 block">
                          Expenses
                        </span>
                        <span className="text-[14px] font-bold font-tabular text-slate-900 dark:text-white">
                          {trip.linkedItems.length} {trip.linkedItems.length === 1 ? 'item' : 'items'}
                        </span>
                      </div>
                    </div>

                    {trip.budget > 0 && (
                      <div className="space-y-1">
                        <div className="flex justify-between text-[11px] font-tabular text-slate-500 dark:text-slate-400">
                          <span>Budget: {formatRupee(trip.budget)}</span>
                          <span>{trip.budgetPct}% used</span>
                        </div>
                        <div className="w-full h-1.5 bg-slate-200/80 dark:bg-white/[0.08] rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full ${
                              trip.totalSpent > trip.budget ? 'bg-rose-500' : 'bg-amber-500 dark:bg-amber-400'
                            }`}
                            style={{ width: `${trip.budgetPct}%` }}
                          />
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Card Footer: Location & Banks Used */}
                  <div className="pt-2 border-t border-slate-200/60 dark:border-white/[0.06] flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      {trip.location ? (
                        <span className="inline-flex items-center gap-1 text-[11.5px] font-medium text-slate-500 dark:text-slate-400 truncate">
                          <LuMapPin className="w-3 h-3 text-amber-500 shrink-0" />
                          <span className="truncate">{trip.location}</span>
                        </span>
                      ) : (
                        <span className="text-[11.5px] text-amber-600 dark:text-amber-400 font-semibold">
                          Open trip details →
                        </span>
                      )}
                    </div>

                    {trip.bankIds.length > 0 && (
                      <div className="flex items-center -space-x-1.5 shrink-0">
                        {trip.bankIds.slice(0, 4).map((bId) => {
                          const bank = getBankById(bId);
                          if (!bank) return null;
                          return (
                            <span
                              key={bId}
                              className="w-5 h-5 rounded-full bg-white border border-slate-200 dark:border-slate-800 overflow-hidden"
                              title={bank.shortName}
                            >
                              <img src={bank.icon} alt={bank.shortName} className="w-full h-full object-cover" />
                            </span>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          /* LIST VIEW */
          <div className={`${CARD_SURFACE} overflow-hidden divide-y divide-slate-200/60 dark:divide-white/[0.06]`}>
            {filteredTrips.map((trip) => {
              const dateRange =
                trip.endDate && trip.endDate !== trip.startDate
                  ? `${formatIsoDisplayDate(trip.startDate)} – ${formatIsoDisplayDate(trip.endDate)}`
                  : formatIsoDisplayDate(trip.startDate);

              return (
                <div
                  key={trip.id}
                  onClick={() => setSelectedTripId(trip.id)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') setSelectedTripId(trip.id);
                  }}
                  className="px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-white/40 dark:hover:bg-white/[0.03] transition-colors cursor-pointer group"
                >
                  <div className="flex items-start sm:items-center gap-3.5 min-w-0">
                    <div className="w-10 h-10 rounded-2xl bg-amber-500/12 border border-amber-500/25 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                      <LuCompass className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="text-[15px] font-bold text-slate-900 dark:text-white group-hover:text-amber-600 dark:group-hover:text-amber-400 transition-colors">
                          {trip.title}
                        </h3>
                        {trip.location && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full glass-subtle text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                            <LuMapPin className="w-2.5 h-2.5 text-amber-500" />
                            {trip.location}
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[12px] text-slate-500 dark:text-slate-400 mt-0.5">
                        <span className="inline-flex items-center gap-1">
                          <LuCalendar className="w-3 h-3 text-amber-500" />
                          {dateRange}
                        </span>
                        {trip.startTime && (
                          <span className="inline-flex items-center gap-1">
                            <LuClock className="w-3 h-3" />
                            {formatTime12(trip.startTime)}
                          </span>
                        )}
                        {trip.description && (
                          <span className="truncate max-w-md">· {trip.description}</span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-4 shrink-0 pl-13 sm:pl-0">
                    <div className="text-left sm:text-right">
                      <div className="text-[16px] font-bold font-tabular text-rose-600 dark:text-rose-400">
                        {formatRupee(trip.totalSpent)}
                      </div>
                      <div className="text-[11.5px] text-slate-500 dark:text-slate-400 font-tabular">
                        {trip.linkedItems.length} {trip.linkedItems.length === 1 ? 'expense' : 'expenses'}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={(e) => openEditTripModal(trip, e)}
                        className="w-8 h-8 rounded-full glass-subtle text-slate-500 hover:text-amber-500 flex items-center justify-center cursor-pointer"
                        title="Edit trip"
                      >
                        <LuPencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => handleDeleteTrip(trip, e)}
                        className="w-8 h-8 rounded-full glass-subtle text-slate-500 hover:text-rose-500 flex items-center justify-center cursor-pointer"
                        title="Delete trip"
                      >
                        <LuTrash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )
      ) : (
        <div className={`${CARD_SURFACE} py-16 px-6 text-center`}>
          <div className="w-14 h-14 rounded-2xl bg-amber-500/12 text-amber-500 flex items-center justify-center mx-auto mb-3.5">
            <LuCompass className="w-7 h-7" />
          </div>
          <h2 className="text-[17px] font-bold text-slate-900 dark:text-white">
            {searchQuery ? 'No matching trips found' : 'Create your first Trip or Planned Event'}
          </h2>
          <p className="text-[13px] text-slate-500 dark:text-slate-400 mt-1.5 max-w-md mx-auto">
            Going to your village, a weekend trip, or an event? Create a trip (today or any past date), then select existing expenses from your main ledger and give each one a proper trip title.
          </p>
          <button
            type="button"
            onClick={openCreateTripModal}
            className="mt-5 h-10 px-5 rounded-full glass-pill-gold text-slate-950 text-[13px] font-bold inline-flex items-center gap-2 cursor-pointer"
          >
            <LuPlus className="w-4 h-4" />
            <span>Create Trip / Plan</span>
          </button>
        </div>
      )}

      {renderTripFormModal()}
    </div>
  );
};

export default TripsPlans;
