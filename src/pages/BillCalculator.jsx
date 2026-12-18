import React, { useState, useEffect, useMemo, useRef } from 'react';
import { onValue, push, update, remove } from 'firebase/database';
import { userDataRef } from '../utils/userDb';
import { useTheme } from '../contexts/ThemeContext';
import QuickAddModal from '../components/Dashboard/QuickAddModal';
import Swal from 'sweetalert2';
import {
  LuCalculator,
  LuReceipt,
  LuPlus,
  LuTrash2,
  LuPencil,
  LuCopy,
  LuCheck,
  LuX,
  LuSearch,
  LuShoppingBag,
  LuLink2,
  LuCalendar
} from 'react-icons/lu';

const CARD_SURFACE = 'glass-card rounded-3xl';

const getTodayIso = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

const formatDisplayDate = (isoStr) => {
  if (!isoStr) return '—';
  const parts = isoStr.split('-').map(Number);
  if (parts.length !== 3 || !parts[0]) return isoStr;
  return new Date(parts[0], parts[1] - 1, parts[2]).toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  });
};

const formatRupee = (val) => {
  const num = Number(val || 0);
  return `₹${Math.abs(num).toLocaleString('en-IN', {
    minimumFractionDigits: num % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2
  })}`;
};

const createEmptyRow = () => ({
  id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
  name: '',
  qty: '1',
  price: ''
});

const BillCalculator = () => {
  const { theme } = useTheme();
  const [bills, setBills] = useState([]);
  const [linkedBillMap, setLinkedBillMap] = useState({});
  const [isLoaded, setIsLoaded] = useState(false);

  // Calculator builder card state
  const [editingBillId, setEditingBillId] = useState(null);
  const [heading, setHeading] = useState('');
  const [billDate, setBillDate] = useState(() => getTodayIso());
  const [note, setNote] = useState('');
  const [rows, setRows] = useState(() => [createEmptyRow(), createEmptyRow()]);
  const [isSaving, setIsSaving] = useState(false);

  // Saved list search
  const [searchQuery, setSearchQuery] = useState('');

  // QuickAddModal integration ("Save & Log as Transaction")
  const [txModalOpen, setTxModalOpen] = useState(false);
  const [txModalBillId, setTxModalBillId] = useState('');

  const lastRowNameInputRef = useRef(null);

  useEffect(() => {
    const billsRef = userDataRef('bill_breakdowns');
    const unsubBills = onValue(billsRef, (snapshot) => {
      if (snapshot.exists()) {
        const data = snapshot.val();
        const list = Object.keys(data).map((key) => ({
          id: key,
          ...data[key]
        }));
        list.sort((a, b) => String(b.updatedAt || b.createdAt || '').localeCompare(String(a.updatedAt || a.createdAt || '')));
        setBills(list);
      } else {
        setBills([]);
      }
      setIsLoaded(true);
    });

    // Lightweight check for which bills are already linked to a transaction
    const txRef = userDataRef('expense_data_history');
    const unsubTx = onValue(txRef, (snapshot) => {
      const map = {};
      if (snapshot.exists()) {
        const data = snapshot.val();
        Object.entries(data).forEach(([txId, tx]) => {
          if (tx?.bill_breakdown_id) {
            if (!map[tx.bill_breakdown_id]) map[tx.bill_breakdown_id] = [];
            map[tx.bill_breakdown_id].push({
              id: txId,
              purpose: tx.purpose,
              amount: tx.amount,
              date: tx.date
            });
          }
        });
      }
      setLinkedBillMap(map);
    });

    return () => {
      unsubBills();
      unsubTx();
    };
  }, []);

  // Compute live totals for the active calculator rows
  const liveCalc = useMemo(() => {
    let validCount = 0;
    let totalQty = 0;
    let grandTotal = 0;

    const computedRows = rows.map((r) => {
      const q = Math.max(0, Number(r.qty) || 0);
      const p = Math.max(0, Number(r.price) || 0);
      const subtotal = Number((q * p).toFixed(2));
      const hasContent = r.name.trim().length > 0 || p > 0;
      if (hasContent) {
        validCount += 1;
        totalQty += q;
        grandTotal += subtotal;
      }
      return {
        ...r,
        numericQty: q,
        numericPrice: p,
        subtotal
      };
    });

    return {
      computedRows,
      validCount,
      totalQty: Number(totalQty.toFixed(2)),
      grandTotal: Number(grandTotal.toFixed(2))
    };
  }, [rows]);

  const handleRowChange = (rowId, field, value) => {
    setRows((prev) =>
      prev.map((r) => (r.id === rowId ? { ...r, [field]: value } : r))
    );
  };

  const handleAddRow = (shouldFocus = false) => {
    setRows((prev) => [...prev, createEmptyRow()]);
    if (shouldFocus) {
      setTimeout(() => lastRowNameInputRef.current?.focus(), 30);
    }
  };

  const handleRemoveRow = (rowId) => {
    setRows((prev) => (prev.length <= 1 ? [createEmptyRow()] : prev.filter((r) => r.id !== rowId)));
  };

  const resetBuilder = () => {
    setEditingBillId(null);
    setHeading('');
    setBillDate(getTodayIso());
    setNote('');
    setRows([createEmptyRow(), createEmptyRow()]);
  };

  const persistBill = async () => {
    const cleanHeading = heading.trim();
    const cleanedItems = liveCalc.computedRows
      .filter((r) => r.name.trim().length > 0 || r.numericPrice > 0)
      .map((r, idx) => ({
        name: r.name.trim() || `Product ${idx + 1}`,
        qty: r.numericQty || 1,
        price: r.numericPrice,
        subtotal: r.subtotal
      }));

    if (!cleanHeading) {
      Swal.fire({
        title: 'Add a Heading',
        text: 'Enter a store or bill heading (e.g. DMart, Groceries) first.',
        icon: 'warning',
        toast: true,
        position: 'top-end',
        showConfirmButton: false,
        timer: 2400
      });
      return null;
    }

    if (cleanedItems.length === 0) {
      Swal.fire({
        title: 'Add at least one product',
        text: 'Enter a product name and price to save this bill breakdown.',
        icon: 'warning',
        toast: true,
        position: 'top-end',
        showConfirmButton: false,
        timer: 2400
      });
      return null;
    }

    setIsSaving(true);
    const nowIso = new Date().toISOString();
    const payload = {
      heading: cleanHeading,
      date: billDate || getTodayIso(),
      note: note.trim(),
      items: cleanedItems,
      totalQty: liveCalc.totalQty,
      grandTotal: liveCalc.grandTotal,
      updatedAt: nowIso
    };

    try {
      let savedId = editingBillId;
      if (editingBillId) {
        await update(userDataRef(`bill_breakdowns/${editingBillId}`), payload);
      } else {
        payload.createdAt = nowIso;
        const pushedRef = await push(userDataRef('bill_breakdowns'), payload);
        savedId = pushedRef.key;
      }

      Swal.fire({
        title: editingBillId ? 'Bill Updated' : 'Bill Breakdown Saved',
        text: `${cleanHeading} · ${cleanedItems.length} items · ${formatRupee(liveCalc.grandTotal)}`,
        icon: 'success',
        toast: true,
        position: 'top-end',
        showConfirmButton: false,
        timer: 2400
      });

      resetBuilder();
      return savedId;
    } catch (err) {
      console.error('Error saving bill breakdown:', err);
      Swal.fire({
        title: 'Save Failed',
        text: 'Could not save bill breakdown to Firebase.',
        icon: 'error',
        toast: true,
        position: 'top-end',
        showConfirmButton: false,
        timer: 2400
      });
      return null;
    } finally {
      setIsSaving(false);
    }
  };

  const handleSaveOnly = async (e) => {
    e.preventDefault();
    await persistBill();
  };

  const handleSaveAndCreateTx = async () => {
    const savedId = await persistBill();
    if (savedId) {
      setTxModalBillId(savedId);
      setTxModalOpen(true);
    }
  };

  const handleEditBill = (bill) => {
    setEditingBillId(bill.id);
    setHeading(bill.heading || '');
    setBillDate(bill.date || getTodayIso());
    setNote(bill.note || '');
    const loadedRows = Array.isArray(bill.items) && bill.items.length > 0
      ? bill.items.map((it, idx) => ({
          id: `${bill.id}_${idx}_${Date.now()}`,
          name: it.name || '',
          qty: String(it.qty ?? 1),
          price: String(it.price ?? '')
        }))
      : [createEmptyRow()];
    setRows(loadedRows);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleDuplicateBill = (bill) => {
    setEditingBillId(null);
    setHeading(`${bill.heading || 'Bill'} (Copy)`);
    setBillDate(getTodayIso());
    setNote(bill.note || '');
    const loadedRows = Array.isArray(bill.items) && bill.items.length > 0
      ? bill.items.map((it, idx) => ({
          id: `dup_${idx}_${Date.now()}`,
          name: it.name || '',
          qty: String(it.qty ?? 1),
          price: String(it.price ?? '')
        }))
      : [createEmptyRow()];
    setRows(loadedRows);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleDeleteBill = async (bill) => {
    const res = await Swal.fire({
      title: `Delete "${bill.heading}" breakdown?`,
      text: 'This removes the calculator card. Any already saved transaction keeps its own snapshot safely.',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#e11d48',
      cancelButtonColor: '#64748b',
      confirmButtonText: 'Delete'
    });
    if (!res.isConfirmed) return;

    try {
      await remove(userDataRef(`bill_breakdowns/${bill.id}`));
      if (editingBillId === bill.id) resetBuilder();
    } catch (err) {
      console.error('Failed deleting bill breakdown:', err);
    }
  };

  const filteredBills = useMemo(() => {
    if (!searchQuery.trim()) return bills;
    const q = searchQuery.toLowerCase();
    return bills.filter((b) => {
      const hitHeading = (b.heading || '').toLowerCase().includes(q);
      const hitNote = (b.note || '').toLowerCase().includes(q);
      const hitProduct = Array.isArray(b.items) && b.items.some((it) => (it.name || '').toLowerCase().includes(q));
      return hitHeading || hitNote || hitProduct;
    });
  }, [bills, searchQuery]);

  return (
    <div className="w-full max-w-[1320px] mx-auto px-4 md:px-8 py-6 pb-24 md:pb-12 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-[24px] font-bold text-slate-900 dark:text-white tracking-tight">
              Bill Calculator
            </h1>
            <span className="px-2.5 py-0.5 rounded-full glass-subtle text-[11.5px] font-semibold text-amber-700 dark:text-amber-300">
              {bills.length} saved {bills.length === 1 ? 'bill' : 'bills'}
            </span>
          </div>
          <p className="text-[13px] text-slate-500 dark:text-slate-400 mt-0.5">
            Calculate itemized store bills (products, qty &amp; price) and link the breakdown directly to any transaction
          </p>
        </div>

        {editingBillId && (
          <button
            type="button"
            onClick={resetBuilder}
            className="h-9 px-3.5 rounded-full glass-subtle text-[12.5px] font-semibold text-slate-600 dark:text-slate-300 inline-flex items-center gap-1.5 cursor-pointer self-start sm:self-auto"
          >
            <LuX className="w-3.5 h-3.5" />
            <span>Cancel Editing</span>
          </button>
        )}
      </div>

      {/* INTERACTIVE ITEMIZED BILL CALCULATOR CARD */}
      <form onSubmit={handleSaveOnly} className={`${CARD_SURFACE} p-5 sm:p-6 space-y-4`}>
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200/60 dark:border-white/[0.07]">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-600 dark:text-amber-400 flex items-center justify-center">
              <LuCalculator className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-[15.5px] font-bold text-slate-900 dark:text-white leading-tight">
                {editingBillId ? 'Edit Itemized Bill' : 'New Itemized Bill'}
              </h2>
              <p className="text-[11.5px] text-slate-500 dark:text-slate-400">
                Add products with quantity and unit price — totals update live
              </p>
            </div>
          </div>

          <div className="text-right">
            <span className="text-[10.5px] uppercase tracking-wider font-bold text-slate-400 block">
              Live Grand Total
            </span>
            <span className="text-[24px] font-bold font-tabular text-slate-900 dark:text-white leading-none">
              {formatRupee(liveCalc.grandTotal)}
            </span>
          </div>
        </div>

        {/* Heading + Date + Optional Note */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-5">
            <label className="text-[11px] uppercase tracking-wider font-bold text-slate-500 dark:text-slate-400 block mb-1.5">
              Bill Heading / Store Name
            </label>
            <div className="relative">
              <LuShoppingBag className="w-4 h-4 text-amber-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                required
                value={heading}
                onChange={(e) => setHeading(e.target.value)}
                placeholder="e.g. DMart, Kirana, Pharmacy, Vegetables"
                className="w-full h-10 pl-10 pr-3.5 glass-subtle rounded-xl text-[13.5px] font-bold text-slate-900 dark:text-white placeholder:font-normal placeholder:text-slate-400 outline-none focus:border-amber-500"
              />
            </div>
          </div>

          <div className="md:col-span-3">
            <label className="text-[11px] uppercase tracking-wider font-bold text-slate-500 dark:text-slate-400 block mb-1.5">
              Bill Date
            </label>
            <div className="relative flex items-center h-10 px-3 glass-subtle rounded-xl">
              <LuCalendar className="w-3.5 h-3.5 text-amber-500 mr-2 shrink-0" />
              <input
                type="date"
                value={billDate}
                onChange={(e) => setBillDate(e.target.value)}
                style={{ colorScheme: theme }}
                className="w-full bg-transparent text-[12.5px] font-semibold text-slate-900 dark:text-white outline-none cursor-pointer"
              />
            </div>
          </div>

          <div className="md:col-span-4">
            <label className="text-[11px] uppercase tracking-wider font-bold text-slate-500 dark:text-slate-400 block mb-1.5">
              Note (Optional)
            </label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g. Weekly grocery shopping"
              className="w-full h-10 px-3.5 glass-subtle rounded-xl text-[13px] text-slate-900 dark:text-white placeholder:text-slate-400 outline-none focus:border-amber-500"
            />
          </div>
        </div>

        {/* Dynamic Product Rows Table */}
        <div className="space-y-2">
          <div className="hidden sm:grid sm:grid-cols-12 gap-2 px-2 text-[10.5px] uppercase tracking-wider font-bold text-slate-500 dark:text-slate-400">
            <div className="col-span-5">Product Name</div>
            <div className="col-span-2 text-center">Qty</div>
            <div className="col-span-2 text-right">Price (₹)</div>
            <div className="col-span-2 text-right">Line Total</div>
            <div className="col-span-1" />
          </div>

          <div className="space-y-2">
            {liveCalc.computedRows.map((row, index) => {
              const isLast = index === liveCalc.computedRows.length - 1;
              return (
                <div
                  key={row.id}
                  className="grid grid-cols-12 gap-2 items-center p-2 rounded-2xl glass-subtle"
                >
                  {/* Product Name */}
                  <div className="col-span-12 sm:col-span-5 flex items-center gap-2">
                    <span className="text-[11px] font-bold font-tabular text-slate-400 w-5 text-center shrink-0">
                      {index + 1}.
                    </span>
                    <input
                      ref={isLast ? lastRowNameInputRef : null}
                      type="text"
                      value={row.name}
                      onChange={(e) => handleRowChange(row.id, 'name', e.target.value)}
                      placeholder={`Product ${index + 1} (e.g. Milk, Atta, Soap)`}
                      className="w-full h-9 px-3 rounded-xl bg-white/75 dark:bg-[#090C14]/70 border border-slate-200/80 dark:border-white/[0.08] text-[13px] font-medium text-slate-900 dark:text-white placeholder:text-slate-400 outline-none focus:border-amber-500"
                    />
                  </div>

                  {/* Qty */}
                  <div className="col-span-4 sm:col-span-2">
                    <div className="relative">
                      <span className="sm:hidden text-[9.5px] font-bold uppercase text-slate-400 block mb-0.5 pl-1">
                        Qty
                      </span>
                      <input
                        type="number"
                        min="0"
                        step="any"
                        inputMode="decimal"
                        value={row.qty}
                        onChange={(e) => handleRowChange(row.id, 'qty', e.target.value)}
                        placeholder="1"
                        className="w-full h-9 px-2.5 rounded-xl bg-white/75 dark:bg-[#090C14]/70 border border-slate-200/80 dark:border-white/[0.08] text-center text-[13px] font-bold font-tabular text-slate-900 dark:text-white outline-none focus:border-amber-500"
                      />
                    </div>
                  </div>

                  {/* Unit Price */}
                  <div className="col-span-4 sm:col-span-2">
                    <span className="sm:hidden text-[9.5px] font-bold uppercase text-slate-400 block mb-0.5 pl-1">
                      Price (₹)
                    </span>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      inputMode="decimal"
                      value={row.price}
                      onChange={(e) => handleRowChange(row.id, 'price', e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddRow(true);
                        }
                      }}
                      placeholder="0"
                      className="w-full h-9 px-2.5 rounded-xl bg-white/75 dark:bg-[#090C14]/70 border border-slate-200/80 dark:border-white/[0.08] text-right text-[13px] font-bold font-tabular text-slate-900 dark:text-white outline-none focus:border-amber-500"
                    />
                  </div>

                  {/* Line Total */}
                  <div className="col-span-3 sm:col-span-2 text-right pr-1">
                    <span className="sm:hidden text-[9.5px] font-bold uppercase text-slate-400 block mb-0.5">
                      Total
                    </span>
                    <span className="text-[13.5px] font-bold font-tabular text-slate-900 dark:text-white">
                      {formatRupee(row.subtotal)}
                    </span>
                  </div>

                  {/* Remove Row */}
                  <div className="col-span-1 flex justify-end">
                    <button
                      type="button"
                      onClick={() => handleRemoveRow(row.id)}
                      className="w-8 h-8 rounded-full hover:bg-rose-500/15 text-slate-400 hover:text-rose-500 flex items-center justify-center cursor-pointer transition-colors"
                      title="Remove item"
                      aria-label="Remove product row"
                    >
                      <LuX className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => handleAddRow(true)}
            className="h-9 px-3.5 rounded-full glass-subtle hover:border-amber-400/50 text-amber-700 dark:text-amber-300 text-[12.5px] font-bold inline-flex items-center gap-1.5 cursor-pointer transition-all"
          >
            <LuPlus className="w-3.5 h-3.5" />
            <span>Add Product Row</span>
          </button>
        </div>

        {/* Bottom Total + Save Actions */}
        <div className="pt-4 border-t border-slate-200/60 dark:border-white/[0.07] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-4 text-[12.5px] text-slate-600 dark:text-slate-300 font-tabular">
            <span>
              Items: <strong className="text-slate-900 dark:text-white">{liveCalc.validCount}</strong>
            </span>
            <span>
              Total Qty: <strong className="text-slate-900 dark:text-white">{liveCalc.totalQty}</strong>
            </span>
            <span>
              Total: <strong className="text-[16px] text-amber-600 dark:text-amber-400">{formatRupee(liveCalc.grandTotal)}</strong>
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={isSaving}
              onClick={handleSaveAndCreateTx}
              className="h-10 px-4 rounded-full glass-subtle hover:border-emerald-400/50 text-emerald-700 dark:text-emerald-300 text-[12.5px] font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 transition-all"
            >
              <LuLink2 className="w-4 h-4" />
              <span>Save &amp; Add Transaction</span>
            </button>

            <button
              type="submit"
              disabled={isSaving}
              className="h-10 px-5 rounded-full glass-pill-gold hover:brightness-105 text-slate-950 text-[13px] font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 transition-all"
            >
              <LuCheck className="w-4 h-4" />
              <span>{editingBillId ? 'Update Breakdown' : 'Save Breakdown'}</span>
            </button>
          </div>
        </div>
      </form>

      {/* SAVED BILL BREAKDOWNS LIST */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-[17px] font-bold text-slate-900 dark:text-white">
              Saved Bill Breakdowns
            </h2>
            <p className="text-[12.5px] text-slate-500 dark:text-slate-400">
              Select any saved bill inside &ldquo;Add transaction&rdquo; to attach its full product list
            </p>
          </div>

          {bills.length > 0 && (
            <div className="relative w-full sm:w-72">
              <LuSearch className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search store or product name..."
                className="w-full h-10 pl-10 pr-4 glass-subtle rounded-full text-[13px] text-slate-900 dark:text-white placeholder:text-slate-400 outline-none focus:border-amber-500"
              />
            </div>
          )}
        </div>

        {!isLoaded ? (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {[0, 1, 2].map((i) => (
              <div key={i} className={`${CARD_SURFACE} p-5 h-52 skeleton-shimmer`} />
            ))}
          </div>
        ) : filteredBills.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {filteredBills.map((bill) => {
              const items = Array.isArray(bill.items) ? bill.items : [];
              const linkedTxs = linkedBillMap[bill.id] || [];
              const isLinked = linkedTxs.length > 0;

              return (
                <div
                  key={bill.id}
                  className={`${CARD_SURFACE} p-5 flex flex-col justify-between gap-4`}
                >
                  <div className="space-y-3">
                    {/* Card Header */}
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-9 h-9 rounded-xl bg-amber-500/12 border border-amber-500/25 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                          <LuReceipt className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <h3 className="text-[15.5px] font-bold text-slate-900 dark:text-white truncate">
                            {bill.heading}
                          </h3>
                          <div className="text-[11.5px] text-slate-500 dark:text-slate-400">
                            {formatDisplayDate(bill.date)} · {items.length}{' '}
                            {items.length === 1 ? 'item' : 'items'}
                          </div>
                        </div>
                      </div>

                      <span
                        className={`text-[10.5px] font-bold px-2.5 py-0.5 rounded-full shrink-0 border ${
                          isLinked
                            ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-400 border-emerald-500/25'
                            : 'bg-amber-500/12 text-amber-700 dark:text-amber-300 border-amber-500/25'
                        }`}
                      >
                        {isLinked ? `Linked (${linkedTxs.length})` : 'Ready to link'}
                      </span>
                    </div>

                    {bill.note && (
                      <p className="text-[12px] text-slate-500 dark:text-slate-400">{bill.note}</p>
                    )}

                    {/* Itemized Receipt Preview */}
                    <div className="rounded-2xl glass-subtle overflow-hidden">
                      <div className="divide-y divide-slate-200/50 dark:divide-white/[0.06] max-h-44 overflow-y-auto">
                        {items.map((it, idx) => (
                          <div
                            key={idx}
                            className="px-3 py-2 flex items-center justify-between gap-2 text-[12.5px]"
                          >
                            <div className="min-w-0">
                              <span className="font-semibold text-slate-800 dark:text-slate-100 truncate block">
                                {it.name}
                              </span>
                              <span className="text-[11px] text-slate-500 dark:text-slate-400 font-tabular">
                                {it.qty} × {formatRupee(it.price)}
                              </span>
                            </div>
                            <span className="font-bold font-tabular text-slate-900 dark:text-white shrink-0">
                              {formatRupee(it.subtotal)}
                            </span>
                          </div>
                        ))}
                      </div>

                      <div className="px-3 py-2.5 bg-amber-500/[0.08] border-t border-amber-500/20 flex items-center justify-between text-[13px] font-bold">
                        <span className="text-slate-700 dark:text-slate-200">Total</span>
                        <span className="font-tabular text-amber-700 dark:text-amber-300 text-[15px]">
                          {formatRupee(bill.grandTotal)}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Card Actions */}
                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200/60 dark:border-white/[0.06]">
                    <button
                      type="button"
                      onClick={() => {
                        setTxModalBillId(bill.id);
                        setTxModalOpen(true);
                      }}
                      className="h-8 px-3 rounded-full glass-active-amber border text-slate-900 dark:text-amber-300 text-[11.5px] font-bold inline-flex items-center gap-1 cursor-pointer transition-all"
                    >
                      <LuLink2 className="w-3.5 h-3.5" />
                      <span>Use in Tx</span>
                    </button>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleEditBill(bill)}
                        className="w-8 h-8 rounded-full glass-subtle text-slate-600 dark:text-slate-300 hover:text-amber-500 flex items-center justify-center cursor-pointer"
                        title="Edit breakdown"
                      >
                        <LuPencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDuplicateBill(bill)}
                        className="w-8 h-8 rounded-full glass-subtle text-slate-600 dark:text-slate-300 hover:text-sky-500 flex items-center justify-center cursor-pointer"
                        title="Duplicate breakdown"
                      >
                        <LuCopy className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteBill(bill)}
                        className="w-8 h-8 rounded-full glass-subtle text-slate-500 hover:text-rose-500 flex items-center justify-center cursor-pointer"
                        title="Delete breakdown"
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
          <div className={`${CARD_SURFACE} py-12 px-6 text-center`}>
            <LuReceipt className="w-8 h-8 text-amber-500 mx-auto mb-2.5" />
            <p className="text-[14.5px] font-bold text-slate-900 dark:text-white">
              {searchQuery ? 'No matching bills found' : 'No saved bill breakdowns yet'}
            </p>
            <p className="text-[12.5px] text-slate-500 dark:text-slate-400 mt-1">
              Use the calculator above to enter a store name like &ldquo;DMart&rdquo;, add product quantities &amp; prices, and save it to link with your transactions.
            </p>
          </div>
        )}
      </section>

      <QuickAddModal
        isOpen={txModalOpen}
        onClose={() => {
          setTxModalOpen(false);
          setTxModalBillId('');
        }}
        initialBillId={txModalBillId}
      />
    </div>
  );
};

export default BillCalculator;
