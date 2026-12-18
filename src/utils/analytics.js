export const calculateAnalytics = (transactions) => {
  let totalInflow = 0;
  let totalOutflow = 0;
  let totalTransfers = 0;

  (transactions || []).forEach((tx) => {
    const amount = parseFloat(tx.amount) || 0;
    if (tx.type === 'credit') {
      totalInflow += amount;
    } else if (tx.type === 'transfer') {
      totalTransfers += amount;
    } else {
      totalOutflow += amount;
    }
  });

  const netSurplus = totalInflow - totalOutflow;
  const totalNetWorth = netSurplus;
  const savingsVelocity = totalInflow > 0 ? ((netSurplus / totalInflow) * 100).toFixed(1) : 0;

  return {
    totalInflow,
    totalOutflow,
    totalTransfers,
    netSurplus,
    totalNetWorth,
    savingsVelocity
  };
};

export const calculateAccountBalances = (transactions, accountOffsets = {}) => {
  const balances = {};
  (transactions || []).forEach((tx) => {
    const amount = parseFloat(tx.amount) || 0;
    if (tx.type === 'transfer') {
      const fromId = tx.from_account_id || tx.bank_id || 'indian_bank';
      const toId = tx.to_account_id || 'cash_wallet';
      balances[fromId] = Number(((balances[fromId] || 0) - amount).toFixed(2));
      balances[toId] = Number(((balances[toId] || 0) + amount).toFixed(2));
    } else if (tx.type === 'credit') {
      const accId = tx.bank_id || 'indian_bank';
      balances[accId] = Number(((balances[accId] || 0) + amount).toFixed(2));
    } else {
      const accId = tx.bank_id || 'indian_bank';
      balances[accId] = Number(((balances[accId] || 0) - amount).toFixed(2));
    }
  });

  if (accountOffsets && typeof accountOffsets === 'object') {
    Object.entries(accountOffsets).forEach(([accId, offsetVal]) => {
      const numericOffset = Number(offsetVal) || 0;
      if (numericOffset !== 0 || balances[accId] !== undefined) {
        balances[accId] = Number(((balances[accId] || 0) + numericOffset).toFixed(2));
      }
    });
  }

  return balances;
};

export const matchesBankAccount = (tx, bankId) => {
  if (!bankId || bankId === 'ALL') return true;
  if (tx.type === 'transfer') {
    const fromId = tx.from_account_id || tx.bank_id || 'indian_bank';
    const toId = tx.to_account_id || 'cash_wallet';
    return fromId === bankId || toId === bankId;
  }
  return (tx.bank_id || 'indian_bank') === bankId;
};

export const parseTxDate = (dStr) => {
  if (!dStr) return new Date();
  const currentYear = new Date().getFullYear();

  if (dStr.includes('/')) {
    const [d, m, y] = dStr.split('/');
    return new Date(y || currentYear, m - 1, d);
  }
  if (dStr.includes('-')) {
    const parts = dStr.split('-');
    if (parts[0].length === 4) return new Date(dStr);
    return new Date(parts[2] || currentYear, parts[1] - 1, parts[0]);
  }

  const parsed = new Date(dStr);
  if (!isNaN(parsed) && !dStr.match(/\d{4}/)) {
    parsed.setFullYear(currentYear);
  }
  return parsed;
};

export const toInputDateStr = (dStr) => {
  const d = dStr ? parseTxDate(dStr) : new Date();
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
};

export const fromInputDateStr = (isoStr) => {
  if (!isoStr || !isoStr.includes('-')) {
    return new Date().toLocaleDateString('en-GB');
  }
  const [yyyy, mm, dd] = isoStr.split('-');
  return `${dd}/${mm}/${yyyy}`;
};

export const formatTime12Hour = (timeStr) => {
  if (!timeStr) return '';
  const raw = String(timeStr).trim();
  if (!raw) return '';

  const ampmMatch = raw.match(/^(\d{1,2}):(\d{2})(?::\d{2})?\s*([ap]\.?m\.?)$/i);
  if (ampmMatch) {
    let h = Number(ampmMatch[1]);
    const m = ampmMatch[2];
    const period = ampmMatch[3].replace(/\./g, '').toUpperCase();
    if (h === 0) h = 12;
    if (h > 12) h = h % 12 || 12;
    return `${String(h).padStart(2, '0')}:${m} ${period}`;
  }

  const h24Match = raw.match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/);
  if (h24Match) {
    const h24 = Number(h24Match[1]);
    const m = h24Match[2];
    if (h24 >= 0 && h24 <= 23) {
      const period = h24 >= 12 ? 'PM' : 'AM';
      const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
      return `${String(h12).padStart(2, '0')}:${m} ${period}`;
    }
  }

  return raw;
};

export const getCurrentTime12Hour = (dateObj = new Date()) =>
  dateObj.toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true
  });

export const getReadableDateGroup = (dStr) => {
  if (!dStr) return 'Earlier';
  const txDate = parseTxDate(dStr);
  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const txStart = new Date(txDate.getFullYear(), txDate.getMonth(), txDate.getDate());
  const diffDays = Math.round((todayStart - txStart) / (1000 * 60 * 60 * 24));

  if (diffDays === 0) return 'Today';
  if (diffDays === 1) return 'Yesterday';
  return txDate.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: txDate.getFullYear() === now.getFullYear() ? undefined : 'numeric'
  });
};

export const groupTransactionsByDate = (transactions) => {
  const groups = [];
  const map = new Map();
  (transactions || []).forEach((tx) => {
    const label = getReadableDateGroup(tx.date);
    if (!map.has(label)) {
      const group = { label, items: [] };
      map.set(label, group);
      groups.push(group);
    }
    map.get(label).items.push(tx);
  });
  return groups;
};

export const filterTransactionsByPeriod = (transactions, period) => {
  const today = new Date();
  today.setHours(23, 59, 59, 999);
  let cutoff = new Date(today);

  switch (period) {
    case '7D':
      cutoff.setDate(today.getDate() - 7);
      break;
    case '30D':
      cutoff.setDate(today.getDate() - 30);
      break;
    case '3M':
      cutoff.setMonth(today.getMonth() - 3);
      break;
    case '6M':
      cutoff.setMonth(today.getMonth() - 6);
      break;
    case '1Y':
      cutoff.setFullYear(today.getFullYear() - 1);
      break;
    case 'YTD':
      cutoff = new Date(today.getFullYear(), 0, 1);
      break;
    default:
      cutoff.setMonth(today.getMonth() - 6);
  }

  return transactions.filter((tx) => {
    if (!tx.date) return false;
    const txDate = parseTxDate(tx.date);
    return txDate >= cutoff && txDate <= today;
  });
};
