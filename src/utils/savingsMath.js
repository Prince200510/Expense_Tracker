export const COMPOUNDING_OPTIONS = [
  { value: 'quarterly', label: 'Quarterly (Standard Bank FD)', periodsPerYear: 4 },
  { value: 'monthly', label: 'Monthly', periodsPerYear: 12 },
  { value: 'half_yearly', label: 'Half-Yearly', periodsPerYear: 2 },
  { value: 'yearly', label: 'Yearly', periodsPerYear: 1 },
  { value: 'simple', label: 'Simple Interest', periodsPerYear: 0 }
];

export const parseIsoDate = (isoStr) => {
  if (!isoStr || typeof isoStr !== 'string') return null;
  const parts = isoStr.split('-');
  if (parts.length !== 3) return null;
  const [y, m, d] = parts.map(Number);
  if (!y || !m || !d) return null;
  return new Date(y, m - 1, d, 0, 0, 0, 0);
};

export const formatDisplayDate = (isoStr) => {
  const dt = parseIsoDate(isoStr);
  if (!dt) return '—';
  return dt.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  });
};

export const toTodayIso = () => {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

export const addMonthsIso = (isoStr, months) => {
  const base = parseIsoDate(isoStr) || new Date();
  const d = new Date(base.getFullYear(), base.getMonth() + months, base.getDate());
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

export const computeInterestValue = (principal, ratePct, days, compounding = 'quarterly') => {
  const P = Math.max(0, Number(principal) || 0);
  const r = Math.max(0, Number(ratePct) || 0);
  const d = Math.max(0, Number(days) || 0);

  if (P === 0 || r === 0 || d === 0) {
    return { amount: Number(P.toFixed(2)), interest: 0 };
  }

  const years = d / 365;
  let finalAmount = P;

  if (compounding === 'simple') {
    finalAmount = P * (1 + (r / 100) * years);
  } else {
    const opt = COMPOUNDING_OPTIONS.find((o) => o.value === compounding);
    const n = opt?.periodsPerYear || 4;
    finalAmount = P * Math.pow(1 + r / (100 * n), n * years);
  }

  const roundedAmount = Number(finalAmount.toFixed(2));
  const roundedInterest = Number((roundedAmount - P).toFixed(2));
  return { amount: roundedAmount, interest: Math.max(0, roundedInterest) };
};

export const formatTenureLabel = (totalDays) => {
  if (!totalDays || totalDays <= 0) return '—';
  const years = Math.floor(totalDays / 365);
  const remAfterYears = totalDays % 365;
  const months = Math.floor(remAfterYears / 30);
  const days = remAfterYears % 30;

  if (years > 0 && months > 0) return `${years}y ${months}m (${totalDays}d)`;
  if (years > 0) return `${years}y (${totalDays}d)`;
  if (months > 0 && days > 0) return `${months}m ${days}d`;
  if (months > 0) return `${months}m (${totalDays}d)`;
  return `${totalDays} days`;
};

export const analyzeSavingsItem = (item) => {
  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
  const MS_PER_DAY = 1000 * 60 * 60 * 24;

  const principal = Math.max(0, Number(item.principal) || 0);
  const targetAmount = Math.max(0, Number(item.targetAmount) || 0);
  const interestRate = Math.max(0, Number(item.interestRate) || 0);
  const compounding = item.compounding || 'quarterly';

  const startDt = parseIsoDate(item.startDate);
  const endDt = parseIsoDate(item.endDate);

  let totalDays = 0;
  let daysElapsed = 0;
  let daysRemaining = 0;
  let progressPct = 0;
  let status = 'active'; // 'upcoming' | 'active' | 'maturing_soon' | 'matured'

  if (startDt && endDt && endDt >= startDt) {
    totalDays = Math.max(1, Math.round((endDt - startDt) / MS_PER_DAY));
    const rawElapsed = Math.round((todayStart - startDt) / MS_PER_DAY);
    const rawRemaining = Math.round((endDt - todayStart) / MS_PER_DAY);

    if (rawElapsed < 0) {
      status = 'upcoming';
      daysElapsed = 0;
      daysRemaining = totalDays;
      progressPct = 0;
    } else if (rawRemaining <= 0) {
      status = 'matured';
      daysElapsed = totalDays;
      daysRemaining = rawRemaining; // 0 or negative (days since maturity)
      progressPct = 100;
    } else {
      daysElapsed = Math.min(totalDays, rawElapsed);
      daysRemaining = rawRemaining;
      progressPct = Number(((daysElapsed / totalDays) * 100).toFixed(1));
      status = daysRemaining <= 30 ? 'maturing_soon' : 'active';
    }
  } else if (startDt) {
    const rawElapsed = Math.max(0, Math.round((todayStart - startDt) / MS_PER_DAY));
    daysElapsed = rawElapsed;
    totalDays = rawElapsed;
    progressPct = targetAmount > 0 ? Math.min(100, Number(((principal / targetAmount) * 100).toFixed(1))) : 0;
  }

  // Maturity calculation (for FD or Saving with end date & interest rate)
  const maturityCalc = computeInterestValue(principal, interestRate, totalDays, compounding);
  const accruedCalc = computeInterestValue(principal, interestRate, daysElapsed, compounding);

  const goalProgressPct =
    item.entryType === 'saving' && targetAmount > 0
      ? Math.min(100, Number(((principal / targetAmount) * 100).toFixed(1)))
      : progressPct;

  const effectiveYieldPct =
    principal > 0 ? Number(((maturityCalc.interest / principal) * 100).toFixed(2)) : 0;

  return {
    ...item,
    principal,
    targetAmount,
    interestRate,
    compounding,
    totalDays,
    daysElapsed,
    daysRemaining,
    progressPct,
    goalProgressPct,
    status,
    tenureLabel: formatTenureLabel(totalDays),
    accruedInterest: accruedCalc.interest,
    currentValue: accruedCalc.amount,
    maturityInterest: maturityCalc.interest,
    maturityValue: maturityCalc.amount,
    effectiveYieldPct
  };
};
