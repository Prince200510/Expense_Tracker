import React, { useState, useEffect, useMemo } from 'react';
import { onValue, get } from 'firebase/database';
import { userDataRef, getCurrentUserProfile } from '../utils/userDb';
import { matchesBankAccount, parseTxDate } from '../utils/analytics';
import { exportMonthlyArchivePDF } from '../utils/statementExport';
import { useTheme } from '../contexts/ThemeContext';
import { useBankFilter } from '../contexts/BankFilterContext';
import Swal from 'sweetalert2';
import {
  LuArrowDownLeft,
  LuArrowUpRight,
  LuTrendingUp,
  LuActivity,
  LuDownload,
  LuFileText,
  LuCalendar,
  LuLoader2,
  LuPieChart,
  LuCreditCard,
  LuBarChart3,
  LuSparkles,
  LuFlame,
  LuGauge,
  LuStore,
  LuCalendarDays,
  LuX,
  LuLandmark
} from 'react-icons/lu';

const CARD_SURFACE = 'glass-card rounded-3xl';

const PALETTE = ['#f59e0b', '#10b981', '#6366f1', '#f43f5e', '#38bdf8', '#a855f7'];
const DAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// Smooth Catmull-Rom / cubic Bezier SVG path generator
const buildSmoothPath = (points) => {
  if (!points || points.length === 0) return '';
  if (points.length === 1) return `M ${points[0].x},${points[0].y}`;
  let d = `M ${points[0].x},${points[0].y}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i === 0 ? i : i - 1];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[i + 2 < points.length ? i + 2 : i + 1];

    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = p1.y + (p2.y - p0.y) / 6;
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = p2.y - (p3.y - p1.y) / 6;

    d += ` C ${cp1x.toFixed(2)},${cp1y.toFixed(2)} ${cp2x.toFixed(2)},${cp2y.toFixed(2)} ${p2.x.toFixed(2)},${p2.y.toFixed(2)}`;
  }
  return d;
};

// Mini sparkline SVG helper
const MiniSparkline = ({ values, color }) => {
  const w = 88;
  const h = 28;
  const max = Math.max(...values, 1);
  const pts = values.map((v, i) => ({
    x: values.length > 1 ? (i * w) / (values.length - 1) : w / 2,
    y: h - 3 - (v / max) * (h - 6)
  }));
  const path = buildSmoothPath(pts);
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} className="overflow-visible">
      <path d={path} fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
};

const Reports = () => {
  const { theme } = useTheme();
  const {
    selectedBank,
    setSelectedBank,
    selectedBankObj,
    accountBalances,
    combinedBalance,
    banks
  } = useBankFilter();
  const [transactions, setTransactions] = useState([]);
  const [isLoaded, setIsLoaded] = useState(false);
  const [range, setRange] = useState('6M');
  const [reportMonthValue, setReportMonthValue] = useState(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  });
  const [isGeneratingPdf, setIsGeneratingPdf] = useState(false);

  const [hoveredIdx, setHoveredIdx] = useState(null);
  const [hoveredCumIdx, setHoveredCumIdx] = useState(null);
  const [hoveredCat, setHoveredCat] = useState(null);
  const [hoveredDayCell, setHoveredDayCell] = useState(null);
  const [showInflow, setShowInflow] = useState(true);
  const [showOutflow, setShowOutflow] = useState(true);
  const [channelFilter, setChannelFilter] = useState('debit'); // 'debit' | 'credit' | 'all'
  const [drilldown, setDrilldown] = useState(null); // { title, subtitle, items }

  useEffect(() => {
    const expenseDataRef = userDataRef('expense_data_history');
    const unsubscribe = onValue(expenseDataRef, (snapshot) => {
      if (snapshot.exists()) {
        const data = snapshot.val();
        const expenseList = Object.keys(data).map((key) => ({
          id: key,
          ...data[key]
        }));
        setTransactions(expenseList.reverse());
      } else {
        setTransactions([]);
      }
      setIsLoaded(true);
    });
    return () => unsubscribe();
  }, []);

  const periodTx = useMemo(() => {
    if (range === 'ALL') return transactions;
    const today = new Date();
    today.setHours(23, 59, 59, 999);
    const cutoff = new Date(today);
    if (range === '30D') cutoff.setDate(today.getDate() - 30);
    else if (range === '3M') cutoff.setMonth(today.getMonth() - 3);
    else if (range === '6M') cutoff.setMonth(today.getMonth() - 6);
    else if (range === '1Y') cutoff.setFullYear(today.getFullYear() - 1);

    return transactions.filter((tx) => {
      if (!tx.date) return false;
      const d = parseTxDate(tx.date);
      return d >= cutoff && d <= today;
    });
  }, [transactions, range]);

  const filteredTx = useMemo(() => {
    if (selectedBank === 'ALL') return periodTx;
    return periodTx.filter((tx) => matchesBankAccount(tx, selectedBank));
  }, [periodTx, selectedBank]);

  // Bank-wise breakdown across the active period (for interactive comparison strip)
  const bankBreakdown = useMemo(() => {
    return banks.map((bank) => {
      const bTx = periodTx.filter((tx) => matchesBankAccount(tx, bank.id));
      const inflow = bTx.filter((t) => t.type === 'credit').reduce((s, t) => s + Number(t.amount || 0), 0);
      const outflow = bTx.filter((t) => t.type === 'debit').reduce((s, t) => s + Number(t.amount || 0), 0);
      const bal = Number((accountBalances[bank.id] || 0).toFixed(2));
      return {
        ...bank,
        inflow,
        outflow,
        count: bTx.length,
        balance: bal
      };
    });
  }, [banks, periodTx, accountBalances]);

  const totalInflow = filteredTx.filter((t) => t.type === 'credit').reduce((s, t) => s + Number(t.amount || 0), 0);
  const totalOutflow = filteredTx.filter((t) => t.type === 'debit').reduce((s, t) => s + Number(t.amount || 0), 0);
  const netSavings = totalInflow - totalOutflow;
  const savingsRateNum = totalInflow > 0 ? Math.max(Math.min((netSavings / totalInflow) * 100, 100), 0) : 0;
  const savingsRate = totalInflow > 0 ? ((netSavings / totalInflow) * 100).toFixed(1) : '0.0';
  const burnRate = totalInflow > 0 ? ((totalOutflow / totalInflow) * 100).toFixed(1) : '0.0';

  const daysSpan = range === '30D' ? 30 : range === '3M' ? 90 : range === '6M' ? 180 : range === '1Y' ? 365 : Math.max(filteredTx.length, 30);
  const avgDailySpend = Math.round(totalOutflow / daysSpan);

  const debitTx = filteredTx.filter((t) => t.type === 'debit');
  const largestExpense = debitTx.reduce((max, t) => (Number(t.amount || 0) > max ? Number(t.amount || 0) : max), 0);

  // Time Series Buckets
  const timeSeries = useMemo(() => {
    const today = new Date();
    const buckets = [];

    if (range === '30D') {
      for (let i = 5; i >= 0; i--) {
        const end = new Date(today);
        end.setDate(today.getDate() - i * 5);
        end.setHours(23, 59, 59, 999);
        const start = new Date(end);
        start.setDate(end.getDate() - 4);
        start.setHours(0, 0, 0, 0);
        buckets.push({
          label: `${start.getDate()} ${MONTH_NAMES[start.getMonth()]}`,
          start,
          end,
          inflow: 0,
          outflow: 0
        });
      }
      filteredTx.forEach((tx) => {
        if (!tx.date || tx.type === 'transfer') return;
        const d = parseTxDate(tx.date);
        const b = buckets.find((x) => d >= x.start && d <= x.end);
        if (b) {
          if (tx.type === 'credit') b.inflow += Number(tx.amount || 0);
          else if (tx.type === 'debit') b.outflow += Number(tx.amount || 0);
        }
      });
    } else {
      const monthsCount = range === '3M' ? 3 : range === '6M' ? 6 : 12;
      for (let i = monthsCount - 1; i >= 0; i--) {
        const d = new Date(today.getFullYear(), today.getMonth() - i, 1);
        buckets.push({
          label: MONTH_NAMES[d.getMonth()],
          year: d.getFullYear(),
          month: d.getMonth(),
          inflow: 0,
          outflow: 0
        });
      }
      filteredTx.forEach((tx) => {
        if (!tx.date || tx.type === 'transfer') return;
        const d = parseTxDate(tx.date);
        const b = buckets.find((x) => x.year === d.getFullYear() && x.month === d.getMonth());
        if (b) {
          if (tx.type === 'credit') b.inflow += Number(tx.amount || 0);
          else if (tx.type === 'debit') b.outflow += Number(tx.amount || 0);
        }
      });
    }

    let running = 0;
    return buckets.map((b) => {
      const net = b.inflow - b.outflow;
      running += net;
      return { ...b, net, cumulative: running };
    });
  }, [filteredTx, range]);

  // SVG Geometry
  const chartW = 720;
  const chartH = 220;
  const padX = 36;
  const padTop = 22;
  const padBottom = 26;
  const usableW = chartW - padX * 2;
  const usableH = chartH - padTop - padBottom;
  const baseLineY = padTop + usableH;

  const maxFlow = Math.max(...timeSeries.flatMap((b) => [b.inflow, b.outflow]), 1000);
  const gridMax = Math.ceil(maxFlow / 1000) * 1000;

  const inflowPoints = timeSeries.map((b, i) => ({
    x: padX + (timeSeries.length > 1 ? (i * usableW) / (timeSeries.length - 1) : usableW / 2),
    y: padTop + usableH - (b.inflow / gridMax) * usableH
  }));
  const outflowPoints = timeSeries.map((b, i) => ({
    x: padX + (timeSeries.length > 1 ? (i * usableW) / (timeSeries.length - 1) : usableW / 2),
    y: padTop + usableH - (b.outflow / gridMax) * usableH
  }));

  const inflowLine = buildSmoothPath(inflowPoints);
  const outflowLine = buildSmoothPath(outflowPoints);
  const inflowArea = inflowPoints.length > 0 ? `${inflowLine} L ${inflowPoints[inflowPoints.length - 1].x},${baseLineY} L ${inflowPoints[0].x},${baseLineY} Z` : '';
  const outflowArea = outflowPoints.length > 0 ? `${outflowLine} L ${outflowPoints[outflowPoints.length - 1].x},${baseLineY} L ${outflowPoints[0].x},${baseLineY} Z` : '';

  // Cumulative Net Balance Curve
  const cumVals = timeSeries.map((b) => b.cumulative);
  const cumMin = Math.min(...cumVals, 0);
  const cumMax = Math.max(...cumVals, 1000);
  const cumSpan = Math.max(cumMax - cumMin, 1);

  const cumPoints = timeSeries.map((b, i) => ({
    x: padX + (timeSeries.length > 1 ? (i * usableW) / (timeSeries.length - 1) : usableW / 2),
    y: padTop + usableH - ((b.cumulative - cumMin) / cumSpan) * usableH
  }));
  const cumLine = buildSmoothPath(cumPoints);
  const cumArea = cumPoints.length > 0 ? `${cumLine} L ${cumPoints[cumPoints.length - 1].x},${baseLineY} L ${cumPoints[0].x},${baseLineY} Z` : '';

  // Category Breakdown
  const categoryMap = {};
  debitTx.forEach((tx) => {
    const cat = tx.category || 'General';
    categoryMap[cat] = (categoryMap[cat] || 0) + Number(tx.amount || 0);
  });
  const categoryList = Object.entries(categoryMap).sort((a, b) => b[1] - a[1]);

  let donutOffset = 0;
  const donutSegments = categoryList.slice(0, 6).map(([cat, amt], idx) => {
    const pct = totalOutflow > 0 ? (amt / totalOutflow) * 100 : 0;
    const seg = { cat, amt, pct, offset: -donutOffset, color: PALETTE[idx % PALETTE.length] };
    donutOffset += pct;
    return seg;
  });

  // 12-Week Daily Spending Heatmap (84 days)
  const heatmapData = useMemo(() => {
    const dailyTotals = {};
    transactions.filter((t) => t.type === 'debit').forEach((tx) => {
      if (!tx.date) return;
      const d = parseTxDate(tx.date);
      const key = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
      dailyTotals[key] = (dailyTotals[key] || 0) + Number(tx.amount || 0);
    });

    const today = new Date();
    const cells = [];
    let maxDay = 0;
    for (let i = 83; i >= 0; i--) {
      const d = new Date(today);
      d.setDate(today.getDate() - i);
      const key = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
      const amount = dailyTotals[key] || 0;
      if (amount > maxDay) maxDay = amount;
      cells.push({
        key,
        label: `${d.getDate()} ${MONTH_NAMES[d.getMonth()]} ${d.getFullYear()}`,
        amount
      });
    }
    return { cells, maxDay: Math.max(maxDay, 1) };
  }, [transactions]);

  // Day-of-week Spending Pattern
  const weekdayTotals = [0, 0, 0, 0, 0, 0, 0];
  debitTx.forEach((tx) => {
    if (!tx.date) return;
    const day = parseTxDate(tx.date).getDay();
    weekdayTotals[day] += Number(tx.amount || 0);
  });
  const maxWeekday = Math.max(...weekdayTotals, 100);
  const peakDayIdx = weekdayTotals.indexOf(Math.max(...weekdayTotals));

  // Payment Method Breakdown (with Spending / Income / All toggle)
  const channelTx = filteredTx.filter((tx) => {
    if (channelFilter === 'debit') return tx.type === 'debit';
    if (channelFilter === 'credit') return tx.type === 'credit';
    return true;
  });
  const paymentMap = {};
  channelTx.forEach((tx) => {
    const method = tx.payment_method || 'Other';
    if (!paymentMap[method]) paymentMap[method] = { amount: 0, count: 0 };
    paymentMap[method].amount += Number(tx.amount || 0);
    paymentMap[method].count += 1;
  });
  const totalVolume = Object.values(paymentMap).reduce((s, p) => s + p.amount, 0);
  const paymentList = Object.entries(paymentMap).sort((a, b) => b[1].amount - a[1].amount);

  // Top Merchants Leaderboard
  const merchantMap = {};
  debitTx.forEach((tx) => {
    const name = (tx.purpose || 'General').trim();
    if (!merchantMap[name]) merchantMap[name] = { amount: 0, count: 0 };
    merchantMap[name].amount += Number(tx.amount || 0);
    merchantMap[name].count += 1;
  });
  const topMerchants = Object.entries(merchantMap)
    .sort((a, b) => b[1].amount - a[1].amount)
    .slice(0, 5);
  const maxMerchantAmt = topMerchants.length > 0 ? topMerchants[0][1].amount : 1;

  // Semi-Circle Gauge math (radius 70, circumference half = PI * 70 ≈ 219.91)
  const gaugeRadius = 70;
  const gaugeHalfCirc = Math.PI * gaugeRadius;
  const gaugeFillLen = (savingsRateNum / 100) * gaugeHalfCirc;
  const gaugeColor = savingsRateNum >= 50 ? '#10b981' : savingsRateNum >= 20 ? '#f59e0b' : '#f43f5e';
  const healthLabel = savingsRateNum >= 50 ? 'Excellent' : savingsRateNum >= 20 ? 'Balanced' : totalInflow === 0 ? 'No Data' : 'High Burn';

  const handleExportCSV = () => {
    if (filteredTx.length === 0) return;
    const headers = ['Date', 'Title', 'Category', 'Method', 'Type', 'Amount'];
    const rows = filteredTx.map((tx) => [
      tx.date || '',
      `"${(tx.purpose || '').replace(/"/g, '""')}"`,
      tx.category || 'General',
      tx.payment_method || 'Bank',
      tx.type || 'debit',
      tx.amount || 0
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    const bankSlug = selectedBankObj ? `${selectedBankObj.shortName.replace(/\s+/g, '_')}_` : '';
    link.download = `CrownLedger_Analytics_${bankSlug}${range}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const reportMonthLabel = useMemo(() => {
    const [yStr, mStr] = (reportMonthValue || '').split('-');
    const y = Number(yStr);
    const mIdx = Number(mStr) - 1;
    if (!y || Number.isNaN(mIdx) || mIdx < 0 || mIdx > 11) return 'Monthly Report';
    return `${MONTH_NAMES[mIdx]} ${y}`;
  }, [reportMonthValue]);

  const handleDownloadMonthlyReportPDF = async () => {
    const [yStr, mStr] = (reportMonthValue || '').split('-');
    const year = Number(yStr);
    const monthIndex = Number(mStr) - 1;
    if (!year || Number.isNaN(monthIndex) || monthIndex < 0 || monthIndex > 11) return;

    setIsGeneratingPdf(true);
    try {
      const [settingsSnap, tripsSnap, billsSnap] = await Promise.all([
        get(userDataRef('dashboard_settings')),
        get(userDataRef('trips_plans')),
        get(userDataRef('bill_breakdowns'))
      ]);

      const settings = settingsSnap.exists() ? settingsSnap.val() : {};
      const tripsRaw = tripsSnap.exists() ? tripsSnap.val() : {};
      const billsRaw = billsSnap.exists() ? billsSnap.val() : {};

      exportMonthlyArchivePDF({
        historyData: transactions,
        tripsRaw,
        billsRaw,
        selectedBank,
        year,
        monthIndex,
        accountOffsets: settings.accountOffsets || {},
        balanceOffset: typeof settings.balanceOffset === 'number' ? settings.balanceOffset : 0,
        userProfile: getCurrentUserProfile()
      });

      Swal.fire({
        title: 'Monthly PDF Ready',
        text: `Downloaded complete ${reportMonthLabel} record (Transactions, Trips & Bills)`,
        icon: 'success',
        toast: true,
        position: 'top-end',
        showConfirmButton: false,
        timer: 2800
      });
    } catch (err) {
      console.error('Failed generating monthly archive PDF:', err);
      Swal.fire({
        title: 'PDF Export Error',
        text: 'Could not generate the monthly PDF report. Please try again.',
        icon: 'error',
        toast: true,
        position: 'top-end',
        showConfirmButton: false,
        timer: 2600
      });
    } finally {
      setIsGeneratingPdf(false);
    }
  };

  if (!isLoaded) {
    return (
      <div className="w-full max-w-[1440px] mx-auto px-4 md:px-8 py-6 space-y-6">
        <div className="flex items-center justify-between">
          <div className="space-y-2">
            <div className="h-7 w-40 rounded-lg skeleton-shimmer" />
            <div className="h-4 w-64 rounded skeleton-shimmer" />
          </div>
          <div className="h-10 w-56 rounded-xl skeleton-shimmer" />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className={`${CARD_SURFACE} p-5 h-32 flex flex-col justify-between`}>
              <div className="h-4 w-24 rounded skeleton-shimmer" />
              <div className="h-7 w-32 rounded-lg skeleton-shimmer" />
            </div>
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className={`lg:col-span-8 ${CARD_SURFACE} p-6 h-80`}>
            <div className="h-full w-full rounded-xl skeleton-shimmer" />
          </div>
          <div className={`lg:col-span-4 ${CARD_SURFACE} p-6 h-80`}>
            <div className="h-full w-full rounded-xl skeleton-shimmer" />
          </div>
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className={`lg:col-span-7 ${CARD_SURFACE} p-6 h-64`}>
            <div className="h-full w-full rounded-xl skeleton-shimmer" />
          </div>
          <div className={`lg:col-span-5 ${CARD_SURFACE} p-6 h-64`}>
            <div className="h-full w-full rounded-xl skeleton-shimmer" />
          </div>
        </div>
      </div>
    );
  }

  const activePoint = hoveredIdx !== null ? timeSeries[hoveredIdx] : null;
  const activeCumPoint = hoveredCumIdx !== null ? timeSeries[hoveredCumIdx] : null;
  const gridStroke = theme === 'dark' ? 'rgba(255,255,255,0.06)' : '#e2e8f0';

  const getHeatCellClass = (amt) => {
    if (amt <= 0) return 'bg-slate-100 dark:bg-white/[0.04]';
    const ratio = amt / heatmapData.maxDay;
    if (ratio < 0.25) return 'bg-amber-200 dark:bg-amber-500/25';
    if (ratio < 0.5) return 'bg-amber-300 dark:bg-amber-500/50';
    if (ratio < 0.75) return 'bg-amber-400 dark:bg-amber-400/75';
    return 'bg-amber-500 dark:bg-amber-400';
  };

  return (
    <div className="w-full max-w-[1440px] mx-auto px-4 md:px-8 py-6 space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-[24px] font-bold text-slate-900 dark:text-white tracking-tight">Analytics</h1>
            {selectedBankObj && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-amber-500/15 border border-amber-500/30 text-amber-700 dark:text-amber-300 text-[12px] font-semibold">
                <span className="w-3.5 h-3.5 rounded-full bg-white overflow-hidden shrink-0">
                  <img src={selectedBankObj.icon} alt={selectedBankObj.shortName} className="w-full h-full object-cover" />
                </span>
                <span>{selectedBankObj.shortName}</span>
                <button
                  type="button"
                  onClick={() => setSelectedBank('ALL')}
                  className="hover:text-amber-900 dark:hover:text-white cursor-pointer"
                  aria-label="Show all banks"
                >
                  <LuX className="w-3 h-3" />
                </button>
              </span>
            )}
          </div>
          <p className="text-[13px] text-slate-500 dark:text-slate-400 mt-0.5">
            {selectedBankObj
              ? `Showing ${selectedBankObj.name} cash flow, categories, heatmap, and merchant insights (${range})`
              : 'Interactive cash flow splines, savings health gauge, spending heatmap, and bank-wise insights'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex items-center bg-slate-100 dark:bg-[#11151E] p-1 rounded-xl border border-slate-200/80 dark:border-white/[0.08]">
            {['30D', '3M', '6M', '1Y', 'ALL'].map((tf) => (
              <button
                key={tf}
                type="button"
                onClick={() => {
                  setRange(tf);
                  setHoveredIdx(null);
                  setHoveredCumIdx(null);
                }}
                className={`px-3 py-1.5 rounded-lg text-[12px] font-semibold transition-all cursor-pointer ${
                  range === tf
                    ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-950 shadow-sm'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {tf}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handleExportCSV}
            className="h-10 px-3.5 glass-subtle hover:border-amber-400/40 text-slate-700 dark:text-slate-200 rounded-full text-[13px] font-semibold flex items-center gap-2 cursor-pointer transition-all"
          >
            <LuDownload className="w-4 h-4 text-slate-500 dark:text-slate-400" />
            <span>CSV</span>
          </button>

          {/* Month + Year Picker + Complete Monthly Record PDF Download */}
          <div className="inline-flex items-center gap-1.5 p-1 rounded-full glass-subtle">
            <label className="inline-flex items-center gap-1.5 pl-2.5 pr-1 h-8 cursor-pointer">
              <LuCalendar className="w-3.5 h-3.5 text-amber-500 dark:text-amber-400 shrink-0" />
              <input
                type="month"
                aria-label="Select month and year for PDF report"
                value={reportMonthValue}
                onChange={(e) => {
                  if (e.target.value) setReportMonthValue(e.target.value);
                }}
                style={{ colorScheme: theme }}
                className="bg-transparent text-[12.5px] font-bold text-slate-800 dark:text-slate-100 outline-none cursor-pointer"
              />
            </label>
            <button
              type="button"
              disabled={isGeneratingPdf}
              onClick={handleDownloadMonthlyReportPDF}
              className="h-8 px-3.5 rounded-full glass-pill-gold hover:brightness-105 text-slate-950 text-[12.5px] font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50 transition-all"
              title="Download complete monthly PDF including Transactions, Category Summary, Trips, and Bill Calculator breakdowns"
            >
              {isGeneratingPdf ? (
                <LuLoader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <LuFileText className="w-3.5 h-3.5" />
              )}
              <span>{isGeneratingPdf ? 'Exporting...' : `PDF (${reportMonthLabel})`}</span>
            </button>
          </div>
        </div>
      </div>

      {/* BANK-WISE ANALYTICS COMPARISON STRIP */}
      <section aria-label="Bank-wise analytics" className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-7 gap-2.5">
        <button
          type="button"
          onClick={() => setSelectedBank('ALL')}
          className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
            selectedBank === 'ALL'
              ? 'glass-active-amber border'
              : 'glass-card hover:border-amber-400/40'
          }`}
        >
          <div className="flex items-center justify-between gap-1.5 mb-1.5">
            <span className="w-6 h-6 rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
              <LuLandmark className="w-3.5 h-3.5" />
            </span>
            <span className="text-[10.5px] font-semibold text-slate-400 font-tabular">{periodTx.length} txns</span>
          </div>
          <div className="text-[12.5px] font-bold text-slate-900 dark:text-white truncate">All Banks</div>
          <div className="text-[12px] font-bold font-tabular text-slate-700 dark:text-slate-200 mt-0.5 truncate">
            ₹{combinedBalance.toLocaleString('en-IN')}
          </div>
        </button>

        {bankBreakdown.map((b) => {
          const isSel = selectedBank === b.id;
          return (
            <button
              key={b.id}
              type="button"
              onClick={() => setSelectedBank(isSel ? 'ALL' : b.id)}
              className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                isSel
                  ? 'glass-active-amber border'
                  : 'glass-card hover:border-amber-400/40'
              }`}
            >
              <div className="flex items-center justify-between gap-1.5 mb-1.5">
                <span className="w-6 h-6 rounded-full bg-white border border-slate-200 dark:border-white/15 overflow-hidden shrink-0">
                  <img src={b.icon} alt={b.shortName} className="w-full h-full object-cover" />
                </span>
                <span className="text-[10.5px] font-semibold text-slate-400 font-tabular">{b.count} txns</span>
              </div>
              <div className="text-[12.5px] font-bold text-slate-900 dark:text-white truncate">{b.shortName}</div>
              <div className="flex items-center justify-between gap-1 mt-0.5 text-[11px] font-tabular">
                <span className="font-bold text-slate-700 dark:text-slate-200 truncate">
                  ₹{b.balance.toLocaleString('en-IN')}
                </span>
                {b.outflow > 0 && (
                  <span className="text-rose-500 font-semibold truncate">
                    -₹{b.outflow.toLocaleString('en-IN')}
                  </span>
                )}
              </div>
            </button>
          );
        })}
      </section>

      {/* KPI STRIP WITH MINI SPARKLINES (Click any card to inspect transactions) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5">
        <button
          type="button"
          onClick={() =>
            setDrilldown({
              title: `Total Inflow (${range})`,
              subtitle: `All credit transactions in ${range}`,
              items: filteredTx.filter((t) => t.type === 'credit')
            })
          }
          className={`${CARD_SURFACE} p-5 flex items-center justify-between gap-3 text-left hover:border-emerald-400/50 cursor-pointer`}
        >
          <div>
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
              <LuArrowDownLeft className="w-3.5 h-3.5 text-emerald-500" />
              Total Inflow ({range})
            </span>
            <div className="text-[24px] font-bold text-slate-900 dark:text-white font-tabular mt-1.5">
              ₹{totalInflow.toLocaleString('en-IN')}
            </div>
            <span className="text-[11.5px] text-emerald-600 dark:text-emerald-400 font-medium">
              {filteredTx.filter((t) => t.type === 'credit').length} receipts · click to inspect
            </span>
          </div>
          <MiniSparkline values={timeSeries.map((b) => b.inflow)} color="#10b981" />
        </button>

        <button
          type="button"
          onClick={() =>
            setDrilldown({
              title: `Total Outflow (${range})`,
              subtitle: `All expense transactions in ${range} (transfers excluded)`,
              items: debitTx
            })
          }
          className={`${CARD_SURFACE} p-5 flex items-center justify-between gap-3 text-left hover:border-amber-400/50 cursor-pointer`}
        >
          <div>
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
              <LuArrowUpRight className="w-3.5 h-3.5 text-amber-500" />
              Total Outflow ({range})
            </span>
            <div className="text-[24px] font-bold text-slate-900 dark:text-white font-tabular mt-1.5">
              ₹{totalOutflow.toLocaleString('en-IN')}
            </div>
            <span className="text-[11.5px] text-amber-600 dark:text-amber-400 font-medium">
              {burnRate}% of inflow · click to inspect
            </span>
          </div>
          <MiniSparkline values={timeSeries.map((b) => b.outflow)} color="#f59e0b" />
        </button>

        <button
          type="button"
          onClick={() =>
            setDrilldown({
              title: `Net Savings (${range})`,
              subtitle: `All income & expense entries in ${range}`,
              items: filteredTx.filter((t) => t.type !== 'transfer')
            })
          }
          className={`${CARD_SURFACE} p-5 flex items-center justify-between gap-3 text-left hover:border-indigo-400/50 cursor-pointer`}
        >
          <div>
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
              <LuTrendingUp className="w-3.5 h-3.5 text-indigo-500" />
              Net Savings ({range})
            </span>
            <div className={`text-[24px] font-bold font-tabular mt-1.5 ${netSavings >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
              {netSavings >= 0 ? '+' : '-'}₹{Math.abs(netSavings).toLocaleString('en-IN')}
            </div>
            <span className="text-[11.5px] text-slate-500">{savingsRate}% retention</span>
          </div>
          <MiniSparkline values={timeSeries.map((b) => Math.max(b.cumulative, 0))} color="#6366f1" />
        </button>

        <div className={`${CARD_SURFACE} p-5 flex items-center justify-between gap-3`}>
          <div>
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
              <LuActivity className="w-3.5 h-3.5 text-rose-500" />
              Daily Avg ({range})
            </span>
            <div className="text-[24px] font-bold text-slate-900 dark:text-white font-tabular mt-1.5">
              ₹{avgDailySpend.toLocaleString('en-IN')}
            </div>
            <span className="text-[11.5px] text-slate-500 font-tabular">
              {daysSpan}d span · max ₹{largestExpense.toLocaleString('en-IN')}
            </span>
          </div>
          <div className="w-10 h-10 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-500 flex items-center justify-center shrink-0">
            <LuFlame className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* ROW 1: SMOOTH SPLINE AREA CHART + SAVINGS HEALTH GAUGE */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Smooth Interactive Spline Area Chart */}
        <div className={`lg:col-span-8 ${CARD_SURFACE} p-6 flex flex-col justify-between`}>
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div>
              <h2 className="text-[16px] font-bold text-slate-900 dark:text-white">Cash Flow Spline</h2>
              <p className="text-[12px] text-slate-500 dark:text-slate-400 mt-0.5">
                Toggle series or hover points to inspect period metrics
              </p>
            </div>

            <div className="flex items-center gap-2">
              {activePoint ? (
                <div className="flex items-center gap-3 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-[#090B10] border border-slate-200/80 dark:border-white/[0.08] text-[12px] font-tabular">
                  <span className="font-bold text-slate-900 dark:text-white">{activePoint.label}</span>
                  <span className="text-emerald-600 dark:text-emerald-400 font-semibold">+₹{activePoint.inflow.toLocaleString('en-IN')}</span>
                  <span className="text-amber-600 dark:text-amber-400 font-semibold">-₹{activePoint.outflow.toLocaleString('en-IN')}</span>
                </div>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => setShowInflow((v) => !v)}
                    className={`px-2.5 py-1 rounded-lg text-[11.5px] font-semibold flex items-center gap-1.5 border transition-all cursor-pointer ${
                      showInflow
                        ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-600 dark:text-emerald-400'
                        : 'bg-transparent border-slate-200 dark:border-white/[0.08] text-slate-400 opacity-60'
                    }`}
                  >
                    <span className="w-2 h-2 rounded-full bg-emerald-400" />
                    Income
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowOutflow((v) => !v)}
                    className={`px-2.5 py-1 rounded-lg text-[11.5px] font-semibold flex items-center gap-1.5 border transition-all cursor-pointer ${
                      showOutflow
                        ? 'bg-amber-500/10 border-amber-500/30 text-amber-600 dark:text-amber-400'
                        : 'bg-transparent border-slate-200 dark:border-white/[0.08] text-slate-400 opacity-60'
                    }`}
                  >
                    <span className="w-2 h-2 rounded-full bg-amber-400" />
                    Expenses
                  </button>
                </>
              )}
            </div>
          </div>

          <div className="w-full h-60 relative">
            <svg viewBox={`0 0 ${chartW} ${chartH}`} className="w-full h-full overflow-visible" preserveAspectRatio="none">
              <defs>
                <linearGradient id="analyticsInflowGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#10b981" stopOpacity="0.3" />
                  <stop offset="100%" stopColor="#10b981" stopOpacity="0.0" />
                </linearGradient>
                <linearGradient id="analyticsOutflowGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#f59e0b" stopOpacity="0.28" />
                  <stop offset="100%" stopColor="#f59e0b" stopOpacity="0.0" />
                </linearGradient>
              </defs>

              {[0, 0.5, 1].map((ratio, idx) => {
                const y = padTop + usableH * ratio;
                const val = Math.round(gridMax * (1 - ratio));
                return (
                  <g key={idx}>
                    <line x1={padX} x2={chartW - padX} y1={y} y2={y} stroke={gridStroke} strokeDasharray={ratio === 1 ? '' : '4 4'} />
                    <text x={padX - 6} y={y + 4} textAnchor="end" fontSize="10" fill="#94a3b8" fontFamily="JetBrains Mono">
                      {val >= 1000 ? `${(val / 1000).toFixed(0)}k` : val}
                    </text>
                  </g>
                );
              })}

              {showInflow && inflowArea && <path d={inflowArea} fill="url(#analyticsInflowGrad)" />}
              {showOutflow && outflowArea && <path d={outflowArea} fill="url(#analyticsOutflowGrad)" />}
              {showInflow && inflowLine && <path d={inflowLine} fill="none" stroke="#10b981" strokeWidth="2.5" strokeLinecap="round" />}
              {showOutflow && outflowLine && <path d={outflowLine} fill="none" stroke="#f59e0b" strokeWidth="2.5" strokeLinecap="round" />}

              {timeSeries.map((b, i) => {
                const ptIn = inflowPoints[i];
                const ptOut = outflowPoints[i];
                const isHover = hoveredIdx === i;
                return (
                  <g
                    key={i}
                    onMouseEnter={() => setHoveredIdx(i)}
                    onMouseLeave={() => setHoveredIdx(null)}
                    className="cursor-pointer"
                  >
                    {isHover && (
                      <line x1={ptIn.x} x2={ptIn.x} y1={padTop} y2={baseLineY} stroke="#f59e0b" strokeOpacity="0.45" strokeDasharray="3 3" />
                    )}
                    <rect
                      x={ptIn.x - usableW / (Math.max(timeSeries.length, 2) * 2)}
                      y={padTop}
                      width={usableW / Math.max(timeSeries.length - 1, 1)}
                      height={usableH}
                      fill="transparent"
                    />
                    {showInflow && (
                      <circle cx={ptIn.x} cy={ptIn.y} r={isHover ? 5.5 : 3} fill="#10b981" stroke={theme === 'dark' ? '#11151E' : '#ffffff'} strokeWidth="2" />
                    )}
                    {showOutflow && (
                      <circle cx={ptOut.x} cy={ptOut.y} r={isHover ? 5.5 : 3} fill="#f59e0b" stroke={theme === 'dark' ? '#11151E' : '#ffffff'} strokeWidth="2" />
                    )}
                    <text x={ptIn.x} y={chartH - 6} textAnchor="middle" fontSize="10.5" fill={isHover ? '#f59e0b' : '#94a3b8'} fontWeight={isHover ? '700' : '500'}>
                      {b.label}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        </div>

        {/* Financial Health Semi-Circle Gauge */}
        <div className={`lg:col-span-4 ${CARD_SURFACE} p-6 flex flex-col justify-between`}>
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-[16px] font-bold text-slate-900 dark:text-white">Savings Health</h2>
              <p className="text-[12px] text-slate-500 dark:text-slate-400 mt-0.5">Retention ratio gauge</p>
            </div>
            <LuGauge className="w-5 h-5 text-amber-500 dark:text-amber-400" />
          </div>

          <div className="flex flex-col items-center justify-center my-4">
            <div className="relative w-52 h-32 flex items-end justify-center">
              <svg viewBox="0 0 180 105" className="w-full h-full overflow-visible">
                {/* Background Arc */}
                <path
                  d="M 20 90 A 70 70 0 0 1 160 90"
                  fill="none"
                  stroke={theme === 'dark' ? 'rgba(255,255,255,0.08)' : '#e2e8f0'}
                  strokeWidth="14"
                  strokeLinecap="round"
                />
                {/* Active Progress Arc */}
                <path
                  d="M 20 90 A 70 70 0 0 1 160 90"
                  fill="none"
                  stroke={gaugeColor}
                  strokeWidth="14"
                  strokeLinecap="round"
                  strokeDasharray={`${gaugeFillLen} ${gaugeHalfCirc}`}
                />
              </svg>
              <div className="absolute bottom-2 flex flex-col items-center text-center">
                <span className="text-[28px] font-extrabold text-slate-900 dark:text-white font-tabular leading-none">
                  {savingsRate}%
                </span>
                <span
                  className="text-[11px] font-bold uppercase tracking-wider mt-1.5 px-2.5 py-0.5 rounded-full"
                  style={{ backgroundColor: `${gaugeColor}20`, color: gaugeColor }}
                >
                  {healthLabel}
                </span>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 pt-3 border-t border-slate-100 dark:border-white/[0.06] text-center">
            <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-[#090B10]">
              <span className="text-[10.5px] uppercase tracking-wider text-slate-400 block">Burn Ratio</span>
              <span className="text-[15px] font-bold text-slate-900 dark:text-white font-tabular">{burnRate}%</span>
            </div>
            <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-[#090B10]">
              <span className="text-[10.5px] uppercase tracking-wider text-slate-400 block">Target</span>
              <span className="text-[15px] font-bold text-emerald-600 dark:text-emerald-400 font-tabular">50.0%</span>
            </div>
          </div>
        </div>
      </div>

      {/* ROW 2: 12-WEEK SPENDING ACTIVITY HEATMAP + CUMULATIVE NET BALANCE */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* 12-Week Spending Heatmap */}
        <div className={`lg:col-span-6 ${CARD_SURFACE} p-6 flex flex-col justify-between`}>
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div>
              <h2 className="text-[15.5px] font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <LuCalendarDays className="w-4 h-4 text-amber-500 dark:text-amber-400" />
                <span>12-Week Spending Heatmap</span>
              </h2>
              <p className="text-[12px] text-slate-500 dark:text-slate-400 mt-0.5">Daily spend intensity over the last 84 days</p>
            </div>
            {hoveredDayCell ? (
              <span className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-[#090B10] border border-slate-200 dark:border-white/[0.08] text-[11.5px] font-tabular font-semibold text-slate-800 dark:text-white">
                {hoveredDayCell.label}: ₹{hoveredDayCell.amount.toLocaleString('en-IN')}
              </span>
            ) : (
              <div className="flex items-center gap-1 text-[10.5px] text-slate-400">
                <span>Less</span>
                <span className="w-3 h-3 rounded-sm bg-slate-100 dark:bg-white/[0.04]" />
                <span className="w-3 h-3 rounded-sm bg-amber-200 dark:bg-amber-500/25" />
                <span className="w-3 h-3 rounded-sm bg-amber-300 dark:bg-amber-500/50" />
                <span className="w-3 h-3 rounded-sm bg-amber-500 dark:bg-amber-400" />
                <span>More</span>
              </div>
            )}
          </div>

          <div className="grid grid-cols-12 gap-1.5 my-2">
            {heatmapData.cells.map((cell) => (
              <div
                key={cell.key}
                onMouseEnter={() => setHoveredDayCell(cell)}
                onMouseLeave={() => setHoveredDayCell(null)}
                className={`aspect-square rounded-[5px] transition-transform hover:scale-125 cursor-pointer ${getHeatCellClass(cell.amount)}`}
              />
            ))}
          </div>

          <div className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-white/[0.06] text-[11.5px] text-slate-500">
            <span>84-day rolling window</span>
            <span className="font-tabular">
              Peak day: <strong className="text-slate-900 dark:text-white">₹{Math.round(heatmapData.maxDay === 1 && totalOutflow === 0 ? 0 : heatmapData.maxDay).toLocaleString('en-IN')}</strong>
            </span>
          </div>
        </div>

        {/* Cumulative Net Balance Curve */}
        <div className={`lg:col-span-6 ${CARD_SURFACE} p-6 flex flex-col justify-between`}>
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-[15.5px] font-bold text-slate-900 dark:text-white">Cumulative Wealth Curve</h2>
              <p className="text-[12px] text-slate-500 dark:text-slate-400 mt-0.5">Net balance trajectory over {range}</p>
            </div>
            <span className="px-2.5 py-1 rounded-lg bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 text-[12px] font-bold font-tabular">
              {activeCumPoint
                ? `${activeCumPoint.label}: ₹${activeCumPoint.cumulative.toLocaleString('en-IN')}`
                : `${netSavings >= 0 ? '+' : '-'}₹${Math.abs(netSavings).toLocaleString('en-IN')}`}
            </span>
          </div>

          <div className="w-full h-44">
            <svg viewBox={`0 0 ${chartW} ${chartH}`} className="w-full h-full overflow-visible" preserveAspectRatio="none">
              <defs>
                <linearGradient id="cumBalanceGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#6366f1" stopOpacity="0.34" />
                  <stop offset="100%" stopColor="#6366f1" stopOpacity="0.0" />
                </linearGradient>
              </defs>
              <line x1={padX} x2={chartW - padX} y1={baseLineY} y2={baseLineY} stroke={gridStroke} />
              {cumArea && <path d={cumArea} fill="url(#cumBalanceGrad)" />}
              {cumLine && <path d={cumLine} fill="none" stroke="#6366f1" strokeWidth="2.8" strokeLinecap="round" />}
              {cumPoints.map((pt, i) => {
                const isH = hoveredCumIdx === i;
                return (
                  <g
                    key={i}
                    onMouseEnter={() => setHoveredCumIdx(i)}
                    onMouseLeave={() => setHoveredCumIdx(null)}
                    className="cursor-pointer"
                  >
                    <rect
                      x={pt.x - usableW / (Math.max(timeSeries.length, 2) * 2)}
                      y={padTop}
                      width={usableW / Math.max(timeSeries.length - 1, 1)}
                      height={usableH}
                      fill="transparent"
                    />
                    <circle cx={pt.x} cy={pt.y} r={isH ? 5.5 : 3.5} fill="#6366f1" stroke={theme === 'dark' ? '#11151E' : '#ffffff'} strokeWidth="2" />
                    <text x={pt.x} y={chartH - 6} textAnchor="middle" fontSize="10" fill={isH ? '#6366f1' : '#94a3b8'} fontWeight={isH ? '700' : '500'}>
                      {timeSeries[i].label}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        </div>
      </div>

      {/* ROW 3: CATEGORY MIX + WEEKLY RHYTHM + TOP MERCHANTS + PAYMENT CHANNELS */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Category Mix Donut */}
        <div className={`lg:col-span-4 ${CARD_SURFACE} p-6 flex flex-col justify-between`}>
          <div className="flex items-center justify-between mb-3">
            <div>
              <h2 className="text-[15.5px] font-bold text-slate-900 dark:text-white">Category Mix</h2>
              <p className="text-[12px] text-slate-500 dark:text-slate-400 mt-0.5">Hover slice or category to inspect</p>
            </div>
            <LuPieChart className="w-5 h-5 text-amber-500 dark:text-amber-400" />
          </div>

          {categoryList.length > 0 ? (
            <>
              <div className="flex items-center justify-center my-2">
                <div className="relative w-36 h-36 flex items-center justify-center">
                  <svg className="w-full h-full -rotate-90" viewBox="0 0 36 36">
                    <circle cx="18" cy="18" r="15.915" fill="transparent" stroke={theme === 'dark' ? 'rgba(255,255,255,0.06)' : '#f1f5f9'} strokeWidth="4" />
                    {donutSegments.map((seg) => (
                      <circle
                        key={seg.cat}
                        cx="18"
                        cy="18"
                        r="15.915"
                        fill="transparent"
                        stroke={seg.color}
                        strokeDasharray={`${seg.pct} ${100 - seg.pct}`}
                        strokeDashoffset={seg.offset}
                        strokeWidth={hoveredCat === seg.cat ? '5' : '4'}
                        opacity={hoveredCat && hoveredCat !== seg.cat ? 0.35 : 1}
                        className="transition-all duration-200 cursor-pointer"
                        onMouseEnter={() => setHoveredCat(seg.cat)}
                        onMouseLeave={() => setHoveredCat(null)}
                      />
                    ))}
                  </svg>
                  <div className="absolute flex flex-col items-center text-center pointer-events-none">
                    <span className="text-[10px] uppercase tracking-wider text-slate-400">
                      {hoveredCat ? 'Selected' : 'Top'}
                    </span>
                    <span className="text-[13px] font-bold text-slate-900 dark:text-white truncate max-w-[90px]">
                      {hoveredCat || categoryList[0][0]}
                    </span>
                    <span className="text-[11px] font-bold text-amber-500 font-tabular">
                      {totalOutflow > 0
                        ? (((categoryMap[hoveredCat || categoryList[0][0]] || 0) / totalOutflow) * 100).toFixed(0)
                        : 0}
                      %
                    </span>
                  </div>
                </div>
              </div>

              <div className="space-y-2.5 mt-3">
                {categoryList.slice(0, 4).map(([cat, amt], idx) => {
                  const pct = totalOutflow > 0 ? (amt / totalOutflow) * 100 : 0;
                  return (
                    <div
                      key={cat}
                      onMouseEnter={() => setHoveredCat(cat)}
                      onMouseLeave={() => setHoveredCat(null)}
                      onClick={() =>
                        setDrilldown({
                          title: `${cat} (${range})`,
                          subtitle: `Expense transactions in ${cat}`,
                          items: debitTx.filter((t) => (t.category || 'General') === cat)
                        })
                      }
                      className="space-y-1 cursor-pointer"
                    >
                      <div className="flex items-center justify-between text-[12.5px]">
                        <span className="font-medium text-slate-700 dark:text-slate-300 truncate">{cat}</span>
                        <span className="font-semibold text-slate-900 dark:text-white font-tabular">
                          ₹{amt.toLocaleString('en-IN')} <span className="text-slate-400 font-normal">({pct.toFixed(0)}%)</span>
                        </span>
                      </div>
                      <div className="w-full h-1.5 bg-slate-100 dark:bg-white/[0.06] rounded-full overflow-hidden">
                        <div className="h-full rounded-full" style={{ width: `${pct}%`, backgroundColor: PALETTE[idx % PALETTE.length] }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center py-8 text-center">
              <div className="w-11 h-11 rounded-2xl bg-slate-100 dark:bg-white/[0.04] text-amber-500 flex items-center justify-center mb-2.5">
                <LuSparkles className="w-5 h-5" />
              </div>
              <p className="text-[13.5px] font-semibold text-slate-700 dark:text-slate-200">No expense data yet</p>
            </div>
          )}
        </div>

        {/* Top Merchants Leaderboard */}
        <div className={`lg:col-span-4 ${CARD_SURFACE} p-6 flex flex-col justify-between`}>
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-[15.5px] font-bold text-slate-900 dark:text-white">Top Merchants</h2>
              <p className="text-[12px] text-slate-500 dark:text-slate-400 mt-0.5">Highest outflow destinations</p>
            </div>
            <LuStore className="w-5 h-5 text-slate-400" />
          </div>

          {topMerchants.length > 0 ? (
            <div className="space-y-3.5 my-auto">
              {topMerchants.map(([name, info], idx) => {
                const barPct = (info.amount / maxMerchantAmt) * 100;
                return (
                  <div
                    key={name}
                    onClick={() =>
                      setDrilldown({
                        title: `${name} (${range})`,
                        subtitle: `${info.count} expense ${info.count === 1 ? 'entry' : 'entries'}`,
                        items: debitTx.filter((t) => (t.purpose || 'General').trim() === name)
                      })
                    }
                    className="space-y-1.5 cursor-pointer group"
                  >
                    <div className="flex items-center justify-between text-[13px]">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="w-5 h-5 rounded-md bg-slate-100 dark:bg-white/[0.06] text-[10.5px] font-bold text-slate-500 dark:text-slate-400 flex items-center justify-center shrink-0">
                          {idx + 1}
                        </span>
                        <span className="font-semibold text-slate-800 dark:text-slate-200 truncate">{name}</span>
                      </div>
                      <span className="font-bold text-slate-900 dark:text-white font-tabular shrink-0 ml-2">
                        ₹{info.amount.toLocaleString('en-IN')}
                      </span>
                    </div>
                    <div className="w-full h-1.5 bg-slate-100 dark:bg-white/[0.06] rounded-full overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-amber-500 to-amber-300"
                        style={{ width: `${barPct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="my-auto text-center py-8 text-[12.5px] text-slate-500">
              Top merchants will appear once you log expenses.
            </div>
          )}
        </div>

        {/* Weekly Rhythm + Payment Channels Stacked */}
        <div className="lg:col-span-4 flex flex-col gap-5">
          {/* Day-of-Week Bar Graph */}
          <div className={`${CARD_SURFACE} p-5 flex-1 flex flex-col justify-between`}>
            <div className="flex items-center justify-between mb-3">
              <div>
                <h2 className="text-[14.5px] font-bold text-slate-900 dark:text-white">Weekly Rhythm</h2>
                <p className="text-[11.5px] text-slate-500">
                  Peak: <span className="font-semibold text-amber-600 dark:text-amber-400">{DAY_LABELS[peakDayIdx]}</span>
                </p>
              </div>
              <LuBarChart3 className="w-4 h-4 text-slate-400" />
            </div>

            <div className="h-28 flex items-end justify-between gap-2 pt-2">
              {weekdayTotals.map((amt, idx) => {
                const pct = Math.max((amt / maxWeekday) * 100, amt > 0 ? 12 : 5);
                const isPeak = idx === peakDayIdx && amt > 0;
                return (
                  <div key={DAY_LABELS[idx]} className="flex-1 flex flex-col items-center h-full justify-end gap-1.5 group">
                    <div className="w-full flex-1 flex items-end justify-center">
                      <div
                        title={`${DAY_LABELS[idx]}: ₹${amt.toLocaleString('en-IN')}`}
                        className={`w-full max-w-[22px] rounded-t-md transition-all duration-300 ${
                          isPeak
                            ? 'bg-gradient-to-t from-amber-500 to-amber-300'
                            : amt > 0
                            ? 'bg-slate-300 dark:bg-white/[0.16] group-hover:bg-amber-400/70'
                            : 'bg-slate-100 dark:bg-white/[0.05]'
                        }`}
                        style={{ height: `${pct}%` }}
                      />
                    </div>
                    <span className={`text-[10.5px] font-semibold ${isPeak ? 'text-amber-600 dark:text-amber-400' : 'text-slate-400 dark:text-slate-500'}`}>
                      {DAY_LABELS[idx]}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Payment Channels with Spending / Income / All filter */}
          <div className={`${CARD_SURFACE} p-5 flex-1 flex flex-col justify-between`}>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <h2 className="text-[14.5px] font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                <LuCreditCard className="w-4 h-4 text-slate-400" />
                <span>Payment Channels</span>
              </h2>
              <div className="inline-flex items-center bg-slate-100 dark:bg-[#090B10] p-0.5 rounded-lg border border-slate-200/70 dark:border-white/[0.06] text-[10.5px]">
                {[
                  { id: 'debit', label: 'Spending' },
                  { id: 'credit', label: 'Income' },
                  { id: 'all', label: 'All' }
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setChannelFilter(opt.id)}
                    className={`px-2 py-0.5 rounded-md font-semibold cursor-pointer transition-colors ${
                      channelFilter === opt.id
                        ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-950'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {paymentList.length > 0 ? (
              <div className="space-y-2.5">
                {paymentList.slice(0, 4).map(([method, info], idx) => {
                  const pct = totalVolume > 0 ? (info.amount / totalVolume) * 100 : 0;
                  return (
                    <div
                      key={method}
                      onClick={() =>
                        setDrilldown({
                          title: `${method} (${channelFilter === 'debit' ? 'Spending' : channelFilter === 'credit' ? 'Income' : 'All'} · ${range})`,
                          subtitle: `${info.count} transactions`,
                          items: channelTx.filter((t) => (t.payment_method || 'Other') === method)
                        })
                      }
                      className="space-y-1 cursor-pointer hover:opacity-90"
                    >
                      <div className="flex items-center justify-between text-[12px]">
                        <span className="font-semibold text-slate-700 dark:text-slate-200">{method}</span>
                        <span className="font-tabular text-slate-500">₹{info.amount.toLocaleString('en-IN')} ({pct.toFixed(0)}%)</span>
                      </div>
                      <div className="w-full h-1.5 bg-slate-100 dark:bg-white/[0.06] rounded-full overflow-hidden">
                        <div className="h-full rounded-full" style={{ width: `${pct}%`, backgroundColor: PALETTE[idx % PALETTE.length] }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="text-[12px] text-slate-500 py-3">No channels for this filter.</p>
            )}
          </div>
        </div>
      </div>

      {/* DRILL-DOWN TRANSACTIONS MODAL */}
      {drilldown && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 dark:bg-black/75 backdrop-blur-sm p-4"
          onClick={() => setDrilldown(null)}
        >
          <div
            className="glass-modal w-full max-w-lg rounded-3xl overflow-hidden max-h-[82vh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 border-b border-slate-100 dark:border-white/[0.07] flex items-center justify-between">
              <div>
                <h3 className="text-[15.5px] font-bold text-slate-900 dark:text-white">{drilldown.title}</h3>
                <p className="text-[12px] text-slate-500">{drilldown.subtitle} · {drilldown.items.length} entries</p>
              </div>
              <button
                type="button"
                onClick={() => setDrilldown(null)}
                className="w-8 h-8 rounded-full bg-slate-100 dark:bg-white/[0.06] flex items-center justify-center text-slate-500 cursor-pointer"
              >
                <LuX className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 overflow-y-auto divide-y divide-slate-100 dark:divide-white/[0.05]">
              {drilldown.items.length === 0 ? (
                <p className="py-10 text-center text-[13px] text-slate-500">No matching transactions.</p>
              ) : (
                drilldown.items.map((tx) => {
                  const isCr = tx.type === 'credit';
                  const isTr = tx.type === 'transfer';
                  return (
                    <div key={tx.id} className="py-3 px-2 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-[13.5px] font-semibold text-slate-900 dark:text-white truncate">
                          {tx.purpose || 'Transaction'}
                        </div>
                        <div className="text-[11.5px] text-slate-400">
                          {tx.date} • {tx.category || 'General'} • {tx.payment_method || 'Bank'}
                        </div>
                      </div>
                      <div className={`text-[13.5px] font-bold font-tabular shrink-0 ${isCr ? 'text-emerald-600 dark:text-emerald-400' : isTr ? 'text-sky-600 dark:text-sky-400' : 'text-rose-600 dark:text-rose-400'}`}>
                        {isCr ? '+' : isTr ? '' : '-'}₹{Number(tx.amount || 0).toLocaleString('en-IN')}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Reports;
