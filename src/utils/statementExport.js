import jsPDF from 'jspdf';
import 'jspdf-autotable';
import { getBankById } from './banks';
import { matchesBankAccount, parseTxDate, formatTime12Hour, getCurrentTime12Hour } from './analytics';

export const formatBankDisplayName = (bankObj) => {
  if (!bankObj) return 'All Linked Accounts';
  if (bankObj.name.toLowerCase() === bankObj.shortName.toLowerCase()) {
    return bankObj.name;
  }
  return `${bankObj.name} (${bankObj.shortName})`;
};

export const formatInrPdf = (amount, { signed = false } = {}) => {
  const num = Number(amount || 0);
  const absFormatted = Math.abs(num).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
  if (num < 0) return `-Rs. ${absFormatted}`;
  if (signed && num > 0) return `+Rs. ${absFormatted}`;
  return `Rs. ${absFormatted}`;
};

// Authentic Indian bank statement number formatter (no repeated "Rs." in table cells)
export const formatInrPlain = (amount, { signed = false } = {}) => {
  const num = Number(amount || 0);
  const absFormatted = Math.abs(num).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
  if (num < 0) return `-${absFormatted}`;
  if (signed && num > 0) return `+${absFormatted}`;
  return absFormatted;
};

const getTxDeltaForBank = (tx, selectedBank) => {
  const amt = parseFloat(tx.amount) || 0;
  if (selectedBank === 'ALL') {
    if (tx.type === 'credit') return amt;
    if (tx.type === 'transfer') return 0;
    return -amt;
  }

  if (tx.type === 'transfer') {
    const fromId = tx.from_account_id || tx.bank_id || 'indian_bank';
    const toId = tx.to_account_id || 'cash_wallet';
    if (fromId === selectedBank && toId === selectedBank) return 0;
    if (fromId === selectedBank) return -amt;
    if (toId === selectedBank) return amt;
    return 0;
  }

  const accId = tx.bank_id || 'indian_bank';
  if (accId !== selectedBank) return 0;
  return tx.type === 'credit' ? amt : -amt;
};

const getPeriodStartDate = (selectedYear, selectedMonth) => {
  if (selectedYear === 'ALL') return null;
  const yr = Number(selectedYear);
  if (selectedMonth === 'ALL') {
    return new Date(yr, 0, 1, 0, 0, 0, 0);
  }
  return new Date(yr, Number(selectedMonth), 1, 0, 0, 0, 0);
};

export const buildStatementData = ({
  historyData = [],
  selectedBank = 'ALL',
  selectedYear = 'ALL',
  selectedMonth = 'ALL',
  selectedType = 'ALL',
  accountOffsets = {},
  balanceOffset = 0
}) => {
  // History data comes newest-first from Dashboard/Firebase reverse(); restore chronological order
  const chronological = [...historyData]
    .reverse()
    .map((tx, idx) => ({ ...tx, _seq: idx }))
    .sort((a, b) => {
      const da = a.date ? parseTxDate(a.date).getTime() : 0;
      const db = b.date ? parseTxDate(b.date).getTime() : 0;
      if (da !== db) return da - db;
      return a._seq - b._seq;
    });

  const bankTransactions = chronological.filter((tx) => matchesBankAccount(tx, selectedBank));

  const baseOffset =
    selectedBank === 'ALL'
      ? Object.values(accountOffsets || {}).reduce((s, v) => s + (Number(v) || 0), 0) +
        (Number(balanceOffset) || 0)
      : Number((accountOffsets || {})[selectedBank] || 0);

  const periodStart = getPeriodStartDate(selectedYear, selectedMonth);

  // Opening balance = starting offset + all bank transactions strictly before periodStart
  let openingBalance = baseOffset;
  if (periodStart) {
    bankTransactions.forEach((tx) => {
      if (!tx.date) return;
      const txDate = parseTxDate(tx.date);
      if (txDate < periodStart) {
        openingBalance += getTxDeltaForBank(tx, selectedBank);
      }
    });
  }
  openingBalance = Number(openingBalance.toFixed(2));

  // Filter transactions inside selected year/month/type
  const inPeriod = bankTransactions.filter((tx) => {
    if (selectedYear !== 'ALL') {
      if (!tx.date || parseTxDate(tx.date).getFullYear() !== Number(selectedYear)) return false;
    }
    if (selectedMonth !== 'ALL') {
      if (!tx.date || parseTxDate(tx.date).getMonth() !== Number(selectedMonth)) return false;
    }
    if (selectedType !== 'ALL' && tx.type !== selectedType) return false;
    return true;
  });

  // Compute running balance row by row
  let running = openingBalance;
  let totalDebits = 0;
  let totalCredits = 0;
  let totalTransfers = 0;
  let debitCount = 0;
  let creditCount = 0;
  let transferCount = 0;
  let largestDebit = 0;
  let largestCredit = 0;
  const categoryMap = {};

  const ledgerRows = inPeriod.map((tx) => {
    const amt = Number((parseFloat(tx.amount) || 0).toFixed(2));
    const delta = getTxDeltaForBank(tx, selectedBank);
    running = Number((running + delta).toFixed(2));

    const isTransfer = tx.type === 'transfer';
    const bank = getBankById(tx.bank_id || 'indian_bank');
    const fromBank = isTransfer ? getBankById(tx.from_account_id || tx.bank_id || 'indian_bank') : null;
    const toBank = isTransfer ? getBankById(tx.to_account_id || 'cash_wallet') : null;

    let debit = 0;
    let credit = 0;

    if (isTransfer) {
      totalTransfers = Number((totalTransfers + amt).toFixed(2));
      transferCount += 1;
      // On a single-bank statement, an outgoing transfer is a Debit and incoming transfer is a Credit
      if (selectedBank !== 'ALL') {
        if (delta < 0) {
          debit = amt;
          totalDebits = Number((totalDebits + amt).toFixed(2));
          debitCount += 1;
          if (amt > largestDebit) largestDebit = amt;
        } else if (delta > 0) {
          credit = amt;
          totalCredits = Number((totalCredits + amt).toFixed(2));
          creditCount += 1;
          if (amt > largestCredit) largestCredit = amt;
        }
      }
    } else if (tx.type === 'credit') {
      credit = amt;
      totalCredits = Number((totalCredits + amt).toFixed(2));
      creditCount += 1;
      if (amt > largestCredit) largestCredit = amt;
    } else {
      debit = amt;
      totalDebits = Number((totalDebits + amt).toFixed(2));
      debitCount += 1;
      if (amt > largestDebit) largestDebit = amt;

      const cat = tx.category || 'General';
      if (!categoryMap[cat]) {
        categoryMap[cat] = { category: cat, count: 0, amount: 0 };
      }
      categoryMap[cat].count += 1;
      categoryMap[cat].amount = Number((categoryMap[cat].amount + amt).toFixed(2));
    }

    const accountLabel = isTransfer
      ? `${fromBank?.shortName || 'Account'} → ${toBank?.shortName || 'Account'}`
      : bank?.shortName || 'Indian Bank';

    return {
      id: tx.id,
      date: tx.date || '-',
      time: formatTime12Hour(tx.time || ''),
      particulars: tx.purpose || 'Transaction',
      note: tx.description || '',
      category: isTransfer ? 'Transfer' : tx.category || 'General',
      accountLabel,
      bankObj: isTransfer ? fromBank : bank,
      method: tx.payment_method || (isTransfer ? 'Bank Transfer' : 'Bank'),
      type: tx.type || 'debit',
      isTransfer,
      amount: amt,
      debit,
      credit,
      delta,
      runningBalance: running
    };
  });

  const netMovement = Number((totalCredits - totalDebits).toFixed(2));
  const closingBalance =
    selectedType === 'ALL' ? running : Number((openingBalance + netMovement).toFixed(2));

  // True all-time live balance of this bank (regardless of period filter)
  const liveCurrentBalance = Number(
    (
      baseOffset +
      bankTransactions.reduce((sum, tx) => sum + getTxDeltaForBank(tx, selectedBank), 0)
    ).toFixed(2)
  );

  const totalExpenseOnly = Object.values(categoryMap).reduce((s, c) => s + c.amount, 0);
  const categoryBreakdown = Object.values(categoryMap)
    .sort((a, b) => b.amount - a.amount)
    .map((item) => ({
      ...item,
      sharePct: totalExpenseOnly > 0 ? Number(((item.amount / totalExpenseOnly) * 100).toFixed(1)) : 0
    }));

  const averageDebit = debitCount > 0 ? Number((totalDebits / debitCount).toFixed(2)) : 0;
  const savingsRate =
    totalCredits > 0 ? Number((((totalCredits - totalDebits) / totalCredits) * 100).toFixed(1)) : 0;

  const selectedBankObj = selectedBank !== 'ALL' ? getBankById(selectedBank) : null;
  const bankDisplayName = formatBankDisplayName(selectedBankObj);

  return {
    selectedBank,
    selectedBankObj,
    bankDisplayName,
    openingBalance,
    closingBalance,
    liveCurrentBalance,
    totalCredits,
    totalDebits,
    totalTransfers,
    creditCount,
    debitCount,
    transferCount,
    netMovement,
    averageDebit,
    largestDebit,
    largestCredit,
    savingsRate,
    categoryBreakdown,
    ledgerRows
  };
};

// Sanitize any string for jsPDF built-in Helvetica (prevents UTF-16 wide character-spacing bug)
const pdfSafeText = (value) => {
  if (value === null || value === undefined) return '';
  return String(value)
    .replace(/\u20B9/g, 'Rs. ')
    .replace(/[\u2013\u2014\u2212]/g, '-')
    .replace(/\u2192/g, ' to ')
    .replace(/\u21B3/g, '-')
    .replace(/[\u00B7\u2022]/g, '|')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\u00A0/g, ' ')
    .replace(/[^\x20-\x7E\n]/g, '')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
};

const formatIndianDate = (dateObj = new Date()) => {
  const dd = String(dateObj.getDate()).padStart(2, '0');
  const mm = String(dateObj.getMonth() + 1).padStart(2, '0');
  const yyyy = dateObj.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
};

const formatIsoToIndianDate = (isoStr) => {
  if (!isoStr || typeof isoStr !== 'string') return '-';
  const parts = isoStr.split('-');
  if (parts.length !== 3) return isoStr;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
};

const toSafeIndianDate = (dateStr) => {
  if (!dateStr) return '-';
  const raw = String(dateStr).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return formatIsoToIndianDate(raw);
  if (/^\d{2}\/\d{2}\/\d{4}$/.test(raw)) return raw;
  const parsed = parseTxDate(raw);
  if (!Number.isNaN(parsed.getTime())) return formatIndianDate(parsed);
  return raw;
};

// Shared Corporate Grid PDF Engine (Light white paper, ZERO golden strips/bars, exact uniform 182mm table width)
const renderCleanGridReportPDF = ({
  statement,
  userProfile = {},
  reportTitle = 'Statement of Account',
  periodLabel,
  startDateIndian,
  endDateIndian,
  selectedTypeLabel = 'All Types',
  tripsForPeriod = null, // array or null (null = omit section in simple statement)
  billsForPeriod = null, // array or null
  fileName
}) => {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 14;
  const tableW = pageWidth - marginX * 2; // Exact 182mm across EVERY table

  const now = new Date();
  const downloadedDate = formatIndianDate(now);
  const downloadedTime = getCurrentTime12Hour(now);
  const downloadedStamp = `${downloadedDate}, ${downloadedTime}`;
  const holderName = pdfSafeText(userProfile.fullName || userProfile.username || 'Account Holder');
  const contactLine = pdfSafeText([userProfile.email, userProfile.phone].filter(Boolean).join(' | ')) || '-';
  const safeBankScope = pdfSafeText(statement.bankDisplayName);
  const safePeriodLabel = pdfSafeText(periodLabel);

  // Color palette matching crisp corporate accounting sheet (NO golden strips or vertical lines)
  const HEADER_NAVY = [31, 78, 120]; // #1F4E78 classic financial report blue
  const SUB_HEADER_SLATE = [241, 245, 249]; // #F1F5F9
  const SUB_HEADER_CREAM = [254, 246, 224]; // #FEF6E0 soft warm cream (matches reference)
  const TOTAL_TINT = [235, 242, 250]; // #EBF2FA pale ice-blue totals row
  const GRID_BORDER = [203, 213, 225]; // #CBD5E1 clean hairline grid
  const INK_DARK = [15, 23, 42];
  const INK_MUTED = [71, 85, 105];

  const ensureSpace = (currentY, neededHeight) => {
    if (currentY + neededHeight > pageHeight - 20) {
      doc.addPage();
      return 16;
    }
    return currentY;
  };

  const drawSectionHeading = (label, yPos) => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(INK_DARK[0], INK_DARK[1], INK_DARK[2]);
    doc.text(pdfSafeText(label), marginX, yPos);
    return yPos + 2.5;
  };

  // 1. Clean Light Document Title (Zero top colored strip)
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.setTextColor(HEADER_NAVY[0], HEADER_NAVY[1], HEADER_NAVY[2]);
  doc.text('CrownLedger', marginX, 15);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(INK_MUTED[0], INK_MUTED[1], INK_MUTED[2]);
  doc.text(pdfSafeText(`${reportTitle} | Currency: INR (Rs.)`), marginX, 19.8);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(INK_DARK[0], INK_DARK[1], INK_DARK[2]);
  doc.text(safePeriodLabel, pageWidth - marginX, 15, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(INK_MUTED[0], INK_MUTED[1], INK_MUTED[2]);
  doc.text(pdfSafeText(`Downloaded: ${downloadedStamp}`), pageWidth - marginX, 19.8, { align: 'right' });

  // 2. Top Grid 1: Reporting Period & Scope (Exact 182mm width, pale slate header)
  doc.autoTable({
    head: [['Starting Date', 'Ending Date', 'Bank / Account Scope', 'Downloaded On']],
    body: [[pdfSafeText(startDateIndian), pdfSafeText(endDateIndian), safeBankScope, pdfSafeText(downloadedStamp)]],
    startY: 23.5,
    margin: { left: marginX, right: marginX },
    tableWidth: tableW,
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 8.2,
      cellPadding: { top: 2.6, bottom: 2.6, left: 3, right: 3 },
      textColor: INK_DARK,
      lineColor: GRID_BORDER,
      lineWidth: 0.25,
      halign: 'center',
      valign: 'middle'
    },
    headStyles: {
      fillColor: SUB_HEADER_SLATE,
      textColor: INK_MUTED,
      fontStyle: 'bold',
      fontSize: 7.5
    },
    bodyStyles: {
      fillColor: [255, 255, 255],
      fontStyle: 'bold'
    },
    columnStyles: {
      0: { cellWidth: 34 },
      1: { cellWidth: 34 },
      2: { cellWidth: 62 },
      3: { cellWidth: 52 }
    }
  });

  // 3. Top Grid 2: Account Holder & Financial Summary (Exact 182mm width, pale cream header)
  let nextY = (doc.lastAutoTable?.finalY || 38) + 4.5;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(INK_DARK[0], INK_DARK[1], INK_DARK[2]);
  doc.text('Account & Summary', marginX, nextY);

  doc.autoTable({
    head: [['Account Holder', 'Email / Contact', 'Opening Bal.', 'Total Credits', 'Total Debits', 'Closing Bal.']],
    body: [[
      holderName,
      contactLine,
      formatInrPdf(statement.openingBalance),
      formatInrPdf(statement.totalCredits, { signed: true }),
      statement.totalDebits > 0 ? formatInrPdf(-statement.totalDebits) : formatInrPdf(0),
      formatInrPdf(statement.closingBalance)
    ]],
    startY: nextY + 2,
    margin: { left: marginX, right: marginX },
    tableWidth: tableW,
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 7.7,
      cellPadding: { top: 2.5, bottom: 2.5, left: 2.2, right: 2.2 },
      textColor: INK_DARK,
      lineColor: GRID_BORDER,
      lineWidth: 0.25,
      valign: 'middle'
    },
    headStyles: {
      fillColor: SUB_HEADER_CREAM,
      textColor: INK_DARK,
      fontStyle: 'bold',
      fontSize: 7.3
    },
    bodyStyles: {
      fillColor: [255, 255, 255]
    },
    columnStyles: {
      0: { cellWidth: 30, fontStyle: 'bold' },
      1: { cellWidth: 44, textColor: INK_MUTED, fontSize: 7.2 },
      2: { cellWidth: 27, halign: 'right', fontStyle: 'bold' },
      3: { cellWidth: 27, halign: 'right', fontStyle: 'bold', textColor: [5, 122, 85] },
      4: { cellWidth: 27, halign: 'right', fontStyle: 'bold', textColor: [190, 18, 60] },
      5: { cellWidth: 27, halign: 'right', fontStyle: 'bold' }
    },
    didParseCell: (data) => {
      if (data.section === 'head' && data.column.index >= 2) {
        data.cell.styles.halign = 'right';
      }
    }
  });

  // 4. SECTION 1: EXPENSE & TRANSACTION DETAILS (Exact 182mm width, corporate blue header + grid)
  nextY = ensureSpace((doc.lastAutoTable?.finalY || 60) + 7, 26);
  const txTableStartY = drawSectionHeading(
    `Expense & Transaction Details (${statement.ledgerRows.length} entries | ${selectedTypeLabel})`,
    nextY
  );

  const txBody = [];
  if (statement.openingBalance !== 0) {
    txBody.push([
      pdfSafeText(startDateIndian),
      'Opening Balance Brought Forward',
      'Balance B/F',
      pdfSafeText(statement.selectedBankObj ? statement.selectedBankObj.shortName : 'All'),
      '-',
      '-',
      formatInrPlain(statement.openingBalance)
    ]);
  }

  if (statement.ledgerRows.length > 0) {
    statement.ledgerRows.forEach((row) => {
      const dateAndTime = row.time ? `${toSafeIndianDate(row.date)}\n${row.time}` : toSafeIndianDate(row.date);
      const descText = row.note
        ? `${pdfSafeText(row.particulars)}\n${pdfSafeText(row.note)}`
        : pdfSafeText(row.particulars);
      const catMode = row.isTransfer
        ? 'Transfer'
        : `${pdfSafeText(row.category)}\n${pdfSafeText(row.method)}`;
      txBody.push([
        pdfSafeText(dateAndTime),
        descText,
        catMode,
        pdfSafeText(row.accountLabel),
        row.debit > 0 ? formatInrPlain(row.debit) : '-',
        row.credit > 0 ? formatInrPlain(row.credit) : '-',
        formatInrPlain(row.runningBalance)
      ]);
    });
  } else {
    txBody.push([
      {
        content: pdfSafeText(`No transactions recorded for ${periodLabel}.`),
        colSpan: 7,
        styles: { halign: 'center', fontStyle: 'italic', textColor: INK_MUTED }
      }
    ]);
  }

  doc.autoTable({
    head: [['Date & Time', 'Description / Title', 'Category & Mode', 'Bank', 'Debit (INR)', 'Credit (INR)', 'Balance (INR)']],
    body: txBody,
    foot: [[
      { content: `Totals in INR (${statement.ledgerRows.length} entries)`, colSpan: 4, styles: { halign: 'right' } },
      formatInrPlain(statement.totalDebits),
      formatInrPlain(statement.totalCredits),
      formatInrPlain(statement.closingBalance)
    ]],
    showFoot: 'lastPage',
    startY: txTableStartY,
    margin: { left: marginX, right: marginX, bottom: 18 },
    tableWidth: tableW,
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 7.8,
      cellPadding: { top: 2.5, bottom: 2.5, left: 2.2, right: 2.2 },
      textColor: INK_DARK,
      lineColor: GRID_BORDER,
      lineWidth: 0.22,
      valign: 'middle'
    },
    headStyles: {
      fillColor: HEADER_NAVY,
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 7.5,
      cellPadding: { top: 2.8, bottom: 2.8, left: 2.2, right: 2.2 }
    },
    footStyles: {
      fillColor: TOTAL_TINT,
      textColor: INK_DARK,
      fontStyle: 'bold',
      fontSize: 8,
      lineColor: [148, 163, 184],
      lineWidth: 0.3
    },
    alternateRowStyles: {
      fillColor: [250, 252, 255]
    },
    columnStyles: {
      0: { cellWidth: 24 },
      1: { cellWidth: 43 },
      2: { cellWidth: 31, textColor: INK_MUTED, fontSize: 7.4 },
      3: { cellWidth: 19, fontSize: 7.4 },
      4: { cellWidth: 21, halign: 'right' },
      5: { cellWidth: 21, halign: 'right' },
      6: { cellWidth: 23, halign: 'right', fontStyle: 'bold' }
    },
    didParseCell: (data) => {
      if (data.section === 'head' && [4, 5, 6].includes(data.column.index)) {
        data.cell.styles.halign = 'right';
      }
      if (data.section === 'foot') {
        if (data.column.index === 4) {
          data.cell.styles.halign = 'right';
          data.cell.styles.textColor = [190, 18, 60];
        } else if (data.column.index === 5) {
          data.cell.styles.halign = 'right';
          data.cell.styles.textColor = [5, 122, 85];
        } else if (data.column.index === 6) {
          data.cell.styles.halign = 'right';
        }
      }
      if (data.section === 'body' && statement.ledgerRows.length > 0) {
        const hasOpeningRow = statement.openingBalance !== 0;
        const rowIndex = hasOpeningRow ? data.row.index - 1 : data.row.index;
        if (hasOpeningRow && data.row.index === 0) {
          data.cell.styles.fontStyle = 'italic';
          data.cell.styles.fillColor = [248, 250, 252];
        } else if (rowIndex >= 0) {
          const row = statement.ledgerRows[rowIndex];
          if (data.column.index === 4) {
            if (row?.debit > 0) {
              data.cell.styles.textColor = [190, 18, 60];
              data.cell.styles.fontStyle = 'bold';
            } else {
              data.cell.styles.textColor = [180, 190, 205];
            }
          }
          if (data.column.index === 5) {
            if (row?.credit > 0) {
              data.cell.styles.textColor = [5, 122, 85];
              data.cell.styles.fontStyle = 'bold';
            } else {
              data.cell.styles.textColor = [180, 190, 205];
            }
          }
        }
      }
    }
  });

  // 5. SECTION 2: CATEGORY SUMMARY (Exact 182mm width)
  if (statement.categoryBreakdown.length > 0) {
    nextY = ensureSpace((doc.lastAutoTable?.finalY || 120) + 8, 28);
    const catStartY = drawSectionHeading('Category Summary (Expenses)', nextY);
    const totalCatTx = statement.categoryBreakdown.reduce((s, c) => s + c.count, 0);
    const totalCatAmt = statement.categoryBreakdown.reduce((s, c) => s + c.amount, 0);

    doc.autoTable({
      head: [['Category', 'Entries', 'Total Spent (INR)', 'Avg / Entry (INR)', 'Share (%)']],
      body: statement.categoryBreakdown.map((c) => [
        pdfSafeText(c.category),
        String(c.count),
        formatInrPlain(c.amount),
        formatInrPlain(c.count > 0 ? c.amount / c.count : 0),
        `${c.sharePct}%`
      ]),
      foot: [[
        'Category Totals',
        String(totalCatTx),
        formatInrPdf(totalCatAmt),
        formatInrPdf(totalCatTx > 0 ? totalCatAmt / totalCatTx : 0),
        '100%'
      ]],
      showFoot: 'lastPage',
      startY: catStartY,
      margin: { left: marginX, right: marginX, bottom: 18 },
      tableWidth: tableW,
      theme: 'grid',
      styles: {
        font: 'helvetica',
        fontSize: 7.9,
        cellPadding: { top: 2.4, bottom: 2.4, left: 2.5, right: 2.5 },
        textColor: INK_DARK,
        lineColor: GRID_BORDER,
        lineWidth: 0.22,
        valign: 'middle'
      },
      headStyles: {
        fillColor: HEADER_NAVY,
        textColor: [255, 255, 255],
        fontStyle: 'bold',
        fontSize: 7.6
      },
      footStyles: {
        fillColor: TOTAL_TINT,
        textColor: INK_DARK,
        fontStyle: 'bold',
        fontSize: 8,
        lineColor: [148, 163, 184],
        lineWidth: 0.3
      },
      alternateRowStyles: {
        fillColor: [250, 252, 255]
      },
      columnStyles: {
        0: { cellWidth: 64, fontStyle: 'bold' },
        1: { cellWidth: 22, halign: 'center' },
        2: { cellWidth: 34, halign: 'right', fontStyle: 'bold', textColor: [190, 18, 60] },
        3: { cellWidth: 34, halign: 'right', textColor: INK_MUTED },
        4: { cellWidth: 28, halign: 'right' }
      },
      didParseCell: (data) => {
        if (data.section === 'head' || data.section === 'foot') {
          if (data.column.index === 1) data.cell.styles.halign = 'center';
          if (data.column.index >= 2) data.cell.styles.halign = 'right';
        }
      }
    });
  }

  // 6. SECTION 3: TRIPS & PLANNED EVENTS (Exact 182mm width — included when tripsForPeriod is passed)
  if (Array.isArray(tripsForPeriod)) {
    nextY = ensureSpace((doc.lastAutoTable?.finalY || 140) + 8, 28);
    const tripsStartY = drawSectionHeading(
      `Trips & Planned Events (${tripsForPeriod.length} ${tripsForPeriod.length === 1 ? 'trip' : 'trips'})`,
      nextY
    );

    const tripRows = [];
    let tripsTotalSpend = 0;
    let tripsItemCount = 0;

    if (tripsForPeriod.length > 0) {
      tripsForPeriod.forEach((trip) => {
        const tripDateDisp =
          trip.endDate && trip.endDate !== trip.startDate
            ? `${formatIsoToIndianDate(trip.startDate)} - ${formatIsoToIndianDate(trip.endDate)}`
            : formatIsoToIndianDate(trip.startDate);
        const tripTimeDisp = trip.startTime ? formatTime12Hour(trip.startTime) : '';
        const tripHeaderText = [
          pdfSafeText(trip.title),
          trip.location ? `(${pdfSafeText(trip.location)})` : '',
          `${tripDateDisp}${tripTimeDisp ? ` | ${tripTimeDisp}` : ''}`
        ]
          .filter(Boolean)
          .join('\n');

        if (trip.linkedItems.length > 0) {
          trip.linkedItems.forEach((item, idx) => {
            const bank = getBankById(item.bank_id);
            const wasRenamed =
              item.customTitle.trim().toLowerCase() !== item.originalPurpose.trim().toLowerCase();
            const titleAndNote = [
              pdfSafeText(item.customTitle),
              wasRenamed ? `[Main: ${pdfSafeText(item.originalPurpose)}]` : '',
              pdfSafeText(item.customNote || '')
            ]
              .filter(Boolean)
              .join('\n');
            const dtStr = item.time
              ? `${toSafeIndianDate(item.date)}\n${formatTime12Hour(item.time)}`
              : toSafeIndianDate(item.date);
            const sign = item.type === 'credit' ? '+' : item.type === 'transfer' ? '' : '-';

            if (item.type === 'debit') tripsTotalSpend += item.amount;
            tripsItemCount += 1;

            tripRows.push([
              idx === 0 ? tripHeaderText : `  - ${pdfSafeText(trip.title)}`,
              titleAndNote,
              `${pdfSafeText(item.category)}\n${pdfSafeText(bank?.shortName || 'Bank')} | ${pdfSafeText(item.payment_method)}`,
              pdfSafeText(dtStr),
              item.type.toUpperCase(),
              `${sign}${formatInrPlain(item.amount)}`
            ]);
          });
        } else {
          tripRows.push([
            tripHeaderText,
            pdfSafeText(trip.description || 'No linked transactions yet'),
            '-',
            tripDateDisp,
            'PLAN',
            '0.00'
          ]);
        }
      });
    } else {
      tripRows.push([
        {
          content: pdfSafeText(`No trips or planned events recorded for ${periodLabel}.`),
          colSpan: 6,
          styles: { halign: 'center', fontStyle: 'italic', textColor: INK_MUTED }
        }
      ]);
    }

    doc.autoTable({
      head: [['Trip / Event', 'Item Title & Note', 'Category & Bank', 'Date & Time', 'Type', 'Amount (INR)']],
      body: tripRows,
      foot: [[
        {
          content: `Trips Expense Total (${tripsForPeriod.length} trips | ${tripsItemCount} linked items)`,
          colSpan: 5,
          styles: { halign: 'right' }
        },
        formatInrPdf(tripsTotalSpend)
      ]],
      showFoot: 'lastPage',
      startY: tripsStartY,
      margin: { left: marginX, right: marginX, bottom: 18 },
      tableWidth: tableW,
      theme: 'grid',
      styles: {
        font: 'helvetica',
        fontSize: 7.7,
        cellPadding: { top: 2.4, bottom: 2.4, left: 2.2, right: 2.2 },
        textColor: INK_DARK,
        lineColor: GRID_BORDER,
        lineWidth: 0.22,
        valign: 'middle'
      },
      headStyles: {
        fillColor: HEADER_NAVY,
        textColor: [255, 255, 255],
        fontStyle: 'bold',
        fontSize: 7.6
      },
      footStyles: {
        fillColor: TOTAL_TINT,
        textColor: INK_DARK,
        fontStyle: 'bold',
        fontSize: 8,
        lineColor: [148, 163, 184],
        lineWidth: 0.3
      },
      alternateRowStyles: {
        fillColor: [250, 252, 255]
      },
      columnStyles: {
        0: { cellWidth: 38, fontStyle: 'bold' },
        1: { cellWidth: 46 },
        2: { cellWidth: 34, textColor: INK_MUTED, fontSize: 7.3 },
        3: { cellWidth: 25 },
        4: { cellWidth: 14, halign: 'center', fontSize: 7.2 },
        5: { cellWidth: 25, halign: 'right', fontStyle: 'bold' }
      },
      didParseCell: (data) => {
        if ((data.section === 'head' || data.section === 'foot') && data.column.index === 5) {
          data.cell.styles.halign = 'right';
        }
        if (data.section === 'body' && data.column.index === 5 && typeof data.cell.raw === 'string') {
          if (data.cell.raw.startsWith('-')) data.cell.styles.textColor = [190, 18, 60];
          else if (data.cell.raw.startsWith('+')) data.cell.styles.textColor = [5, 122, 85];
        }
      }
    });
  }

  // 7. SECTION 4: BILL CALCULATOR ITEMIZED BREAKDOWNS (Exact 182mm width)
  if (Array.isArray(billsForPeriod)) {
    nextY = ensureSpace((doc.lastAutoTable?.finalY || 160) + 8, 28);
    const billsStartY = drawSectionHeading(
      `Bill Calculator - Itemized Breakdowns (${billsForPeriod.length} ${billsForPeriod.length === 1 ? 'bill' : 'bills'})`,
      nextY
    );

    const billRows = [];
    let totalBillQty = 0;
    let totalBillAmount = 0;
    let totalProductLines = 0;

    if (billsForPeriod.length > 0) {
      billsForPeriod.forEach((bill) => {
        const items = Array.isArray(bill.items) ? bill.items : [];
        const billHeadingCell = `${pdfSafeText(bill.heading)}\n${toSafeIndianDate(bill.date)}${bill.note ? ` | ${pdfSafeText(bill.note)}` : ''}`;

        items.forEach((it, idx) => {
          const qtyNum = Number(it.qty || 0);
          const priceNum = Number(it.price || 0);
          const subNum = Number(it.subtotal ?? qtyNum * priceNum);
          totalBillQty = Number((totalBillQty + qtyNum).toFixed(2));
          totalBillAmount = Number((totalBillAmount + subNum).toFixed(2));
          totalProductLines += 1;

          billRows.push([
            idx === 0 ? billHeadingCell : `  - ${pdfSafeText(bill.heading)}`,
            pdfSafeText(it.name || `Item ${idx + 1}`),
            String(qtyNum),
            formatInrPlain(priceNum),
            formatInrPlain(subNum)
          ]);
        });
      });
    } else {
      billRows.push([
        {
          content: pdfSafeText(`No Bill Calculator itemized breakdowns recorded for ${periodLabel}.`),
          colSpan: 5,
          styles: { halign: 'center', fontStyle: 'italic', textColor: INK_MUTED }
        }
      ]);
    }

    doc.autoTable({
      head: [['Bill Heading & Date', 'Product Name', 'Qty', 'Unit Price (INR)', 'Line Total (INR)']],
      body: billRows,
      foot: [[
        {
          content: `Itemized Bills Total (${billsForPeriod.length} bills | ${totalProductLines} products)`,
          colSpan: 2,
          styles: { halign: 'right' }
        },
        String(totalBillQty),
        '-',
        formatInrPdf(totalBillAmount)
      ]],
      showFoot: 'lastPage',
      startY: billsStartY,
      margin: { left: marginX, right: marginX, bottom: 18 },
      tableWidth: tableW,
      theme: 'grid',
      styles: {
        font: 'helvetica',
        fontSize: 7.8,
        cellPadding: { top: 2.4, bottom: 2.4, left: 2.5, right: 2.5 },
        textColor: INK_DARK,
        lineColor: GRID_BORDER,
        lineWidth: 0.22,
        valign: 'middle'
      },
      headStyles: {
        fillColor: HEADER_NAVY,
        textColor: [255, 255, 255],
        fontStyle: 'bold',
        fontSize: 7.6
      },
      footStyles: {
        fillColor: TOTAL_TINT,
        textColor: INK_DARK,
        fontStyle: 'bold',
        fontSize: 8,
        lineColor: [148, 163, 184],
        lineWidth: 0.3
      },
      alternateRowStyles: {
        fillColor: [250, 252, 255]
      },
      columnStyles: {
        0: { cellWidth: 46, fontStyle: 'bold' },
        1: { cellWidth: 58 },
        2: { cellWidth: 18, halign: 'center' },
        3: { cellWidth: 28, halign: 'right', textColor: INK_MUTED },
        4: { cellWidth: 32, halign: 'right', fontStyle: 'bold' }
      },
      didParseCell: (data) => {
        if (data.section === 'head' || data.section === 'foot') {
          if (data.column.index === 2) data.cell.styles.halign = 'center';
          if (data.column.index >= 3) data.cell.styles.halign = 'right';
        }
      }
    });
  }

  // 8. Clean Minimal Footer Across Every Page
  const totalPages = doc.internal.getNumberOfPages();
  for (let p = 1; p <= totalPages; p += 1) {
    doc.setPage(p);
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.25);
    doc.line(marginX, pageHeight - 12, pageWidth - marginX, pageHeight - 12);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.4);
    doc.setTextColor(100, 116, 139);
    doc.text(
      pdfSafeText(`CrownLedger | ${statement.bankDisplayName} | ${periodLabel} | Downloaded ${downloadedStamp}`),
      marginX,
      pageHeight - 7.5
    );
    doc.text(`Page ${p} of ${totalPages}`, pageWidth - marginX, pageHeight - 7.5, { align: 'right' });
  }

  doc.save(fileName);
};

export const exportStatementPDF = ({
  statement,
  userProfile = {},
  periodLabel,
  selectedTypeLabel = 'All Types',
  fileSlug
}) => {
  const firstRowDate =
    statement.ledgerRows.length > 0 ? toSafeIndianDate(statement.ledgerRows[0].date) : '-';
  const lastRowDate =
    statement.ledgerRows.length > 0
      ? toSafeIndianDate(statement.ledgerRows[statement.ledgerRows.length - 1].date)
      : '-';

  renderCleanGridReportPDF({
    statement,
    userProfile,
    reportTitle: 'Account Statement',
    periodLabel,
    startDateIndian: firstRowDate,
    endDateIndian: lastRowDate,
    selectedTypeLabel,
    tripsForPeriod: null,
    billsForPeriod: null,
    fileName: `CrownLedger_${fileSlug}.pdf`
  });
};

export const exportMonthlyArchivePDF = ({
  historyData = [],
  tripsRaw = {},
  billsRaw = {},
  selectedBank = 'ALL',
  year,
  monthIndex, // 0..11
  accountOffsets = {},
  balanceOffset = 0,
  userProfile = {}
}) => {
  const FULL_MONTHS = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
  ];

  const statement = buildStatementData({
    historyData,
    selectedBank,
    selectedYear: String(year),
    selectedMonth: String(monthIndex),
    selectedType: 'ALL',
    accountOffsets,
    balanceOffset
  });

  const periodStartObj = new Date(year, monthIndex, 1, 0, 0, 0, 0);
  const periodEndObj = new Date(year, monthIndex + 1, 0, 23, 59, 59, 999);
  const startDateIndian = formatIndianDate(periodStartObj);
  const endDateIndian = formatIndianDate(periodEndObj);
  const periodLabel = `${FULL_MONTHS[monthIndex]} ${year}`;

  // Build main tx map so trips resolve live amounts/categories cleanly
  const mainTxById = {};
  (historyData || []).forEach((tx) => {
    if (tx?.id) mainTxById[tx.id] = tx;
  });

  // Filter Trips occurring in the selected month & year
  const tripsList = Object.entries(tripsRaw || {})
    .map(([id, trip]) => {
      const rawItems = trip?.items && typeof trip.items === 'object' ? trip.items : {};
      const linkedItems = Object.entries(rawItems).map(([itemKey, item]) => {
        const live = item.sourceTxId ? mainTxById[item.sourceTxId] : null;
        return {
          itemKey,
          amount: Number(live?.amount ?? item.amount ?? 0),
          type: live?.type || item.type || 'debit',
          date: live?.date || item.date || '',
          time: live?.time || item.time || '',
          category: live?.category || item.category || 'General',
          bank_id: live?.bank_id || item.bank_id || 'indian_bank',
          payment_method: live?.payment_method || item.payment_method || 'Bank',
          originalPurpose: live?.purpose || item.originalPurpose || 'Transaction',
          customTitle: (item.customTitle || '').trim() || live?.purpose || item.originalPurpose || 'Transaction',
          customNote: item.customNote ?? live?.description ?? ''
        };
      });

      const startDt = trip.startDate ? parseTxDate(trip.startDate) : null;
      const endDt = trip.endDate ? parseTxDate(trip.endDate) : startDt;
      const overlapsMonth =
        startDt && endDt && startDt <= periodEndObj && endDt >= periodStartObj;
      const hasItemInMonth = linkedItems.some((it) => {
        if (!it.date) return false;
        const d = parseTxDate(it.date);
        return d.getFullYear() === year && d.getMonth() === monthIndex;
      });

      if (!overlapsMonth && !hasItemInMonth) return null;

      // Also respect bank filter if a single bank is selected
      const scopedItems =
        selectedBank === 'ALL'
          ? linkedItems
          : linkedItems.filter((it) => (it.bank_id || 'indian_bank') === selectedBank);

      return {
        id,
        ...trip,
        linkedItems: scopedItems
      };
    })
    .filter(Boolean);

  // Collect Bill Calculator itemized breakdowns in this month (from bill_breakdowns + attached tx snapshots)
  const billsById = new Map();
  Object.entries(billsRaw || {}).forEach(([id, bill]) => {
    if (!bill) return;
    const bDate = bill.date ? parseTxDate(bill.date) : null;
    if (bDate && bDate.getFullYear() === year && bDate.getMonth() === monthIndex) {
      billsById.set(id, {
        id,
        heading: bill.heading || 'Itemized Bill',
        date: bill.date || startDateIndian,
        note: bill.note || '',
        items: Array.isArray(bill.items) ? bill.items : [],
        grandTotal: Number(bill.grandTotal || 0)
      });
    }
  });

  // Also include any bill_items attached to transactions in this month that weren't in billsRaw
  (historyData || []).forEach((tx) => {
    if (!tx?.date || !Array.isArray(tx.bill_items) || tx.bill_items.length === 0) return;
    if (!matchesBankAccount(tx, selectedBank)) return;
    const d = parseTxDate(tx.date);
    if (d.getFullYear() !== year || d.getMonth() !== monthIndex) return;
    const key = tx.bill_breakdown_id || `tx_${tx.id}`;
    if (!billsById.has(key)) {
      billsById.set(key, {
        id: key,
        heading: tx.bill_breakdown_title || tx.purpose || 'Itemized Bill',
        date: tx.date,
        note: tx.description || '',
        items: tx.bill_items,
        grandTotal: Number(tx.bill_total ?? tx.amount ?? 0)
      });
    }
  });

  const billsList = Array.from(billsById.values());
  const bankSlug = statement.selectedBankObj
    ? `${statement.selectedBankObj.shortName.replace(/\s+/g, '_')}_`
    : 'All_Banks_';
  const monthSlug = `${FULL_MONTHS[monthIndex]}_${year}`;

  renderCleanGridReportPDF({
    statement,
    userProfile,
    reportTitle: 'Complete Monthly Financial Record (Transactions, Trips & Bills)',
    periodLabel,
    startDateIndian,
    endDateIndian,
    selectedTypeLabel: 'All Types',
    tripsForPeriod: tripsList,
    billsForPeriod: billsList,
    fileName: `CrownLedger_Monthly_Report_${bankSlug}${monthSlug}.pdf`
  });
};

export const exportStatementExcel = async ({
  statement,
  userProfile = {},
  periodLabel,
  selectedTypeLabel = 'All Types',
  fileSlug
}) => {
  const ExcelJSModule = await import('exceljs');
  const ExcelJS = ExcelJSModule.default || ExcelJSModule;

  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'CrownLedger';
  workbook.created = new Date();

  const holderName = userProfile.fullName || userProfile.username || 'Account Holder';
  const generatedStr = new Date().toLocaleString('en-IN');

  // =========================================================================
  // SHEET 1: ACCOUNT STATEMENT (Header + Table + Live Formulas + Summary)
  // =========================================================================
  const ws = workbook.addWorksheet('Account Statement', {
    views: [{ state: 'frozen', ySplit: 8 }],
    pageSetup: { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 }
  });

  ws.columns = [
    { key: 'sr', width: 7 },
    { key: 'date', width: 13 },
    { key: 'time', width: 11 },
    { key: 'particulars', width: 30 },
    { key: 'category', width: 18 },
    { key: 'account', width: 20 },
    { key: 'method', width: 16 },
    { key: 'type', width: 11 },
    { key: 'debit', width: 16 },
    { key: 'credit', width: 16 },
    { key: 'balance', width: 18 },
    { key: 'note', width: 26 }
  ];

  // Row 1: Main Title Banner
  ws.mergeCells('A1:L1');
  const titleCell = ws.getCell('A1');
  titleCell.value = `CROWNLEDGER — ACCOUNT STATEMENT (${statement.bankDisplayName.toUpperCase()})`;
  titleCell.font = { name: 'Calibri', size: 14, bold: true, color: { argb: 'FFFFFFFF' } };
  titleCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F172A' } };
  titleCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  ws.getRow(1).height = 30;

  // Row 2: Gold Accent Thin Stripe
  ws.mergeCells('A2:L2');
  ws.getCell('A2').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFC28A28' } };
  ws.getRow(2).height = 4;

  // Rows 3–5: Structured Account & Period Header Block
  const metaStyleLabel = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF475569' } };
  const metaStyleValue = { name: 'Calibri', size: 10, bold: false, color: { argb: 'FF0F172A' } };

  ws.getCell('A3').value = 'Account Holder:';
  ws.getCell('A3').font = metaStyleLabel;
  ws.mergeCells('B3:E3');
  ws.getCell('B3').value = holderName;
  ws.getCell('B3').font = { ...metaStyleValue, bold: true };

  ws.getCell('G3').value = 'Statement Period:';
  ws.getCell('G3').font = metaStyleLabel;
  ws.mergeCells('H3:L3');
  ws.getCell('H3').value = periodLabel;
  ws.getCell('H3').font = { ...metaStyleValue, bold: true };

  ws.getCell('A4').value = 'Bank / Account:';
  ws.getCell('A4').font = metaStyleLabel;
  ws.mergeCells('B4:E4');
  ws.getCell('B4').value = statement.bankDisplayName;
  ws.getCell('B4').font = metaStyleValue;

  ws.getCell('G4').value = 'Filter Scope:';
  ws.getCell('G4').font = metaStyleLabel;
  ws.mergeCells('H4:L4');
  ws.getCell('H4').value = selectedTypeLabel;
  ws.getCell('H4').font = metaStyleValue;

  ws.getCell('A5').value = 'Contact / Email:';
  ws.getCell('A5').font = metaStyleLabel;
  ws.mergeCells('B5:E5');
  ws.getCell('B5').value = [userProfile.email, userProfile.phone].filter(Boolean).join(' · ') || '—';
  ws.getCell('B5').font = metaStyleValue;

  ws.getCell('G5').value = 'Generated On:';
  ws.getCell('G5').font = metaStyleLabel;
  ws.mergeCells('H5:L5');
  ws.getCell('H5').value = `${generatedStr} (Currency: INR)`;
  ws.getCell('H5').font = metaStyleValue;

  for (let r = 3; r <= 5; r += 1) {
    ws.getRow(r).height = 19;
    for (let c = 1; c <= 12; c += 1) {
      ws.getRow(r).getCell(c).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } };
    }
  }

  // Row 6: Opening Balance reference cell (so formulas dynamically reference K6!)
  ws.mergeCells('A6:J6');
  ws.getCell('A6').value = 'Opening Balance Brought Forward (INR)';
  ws.getCell('A6').font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF334155' } };
  ws.getCell('A6').alignment = { vertical: 'middle', horizontal: 'right' };

  const openingCell = ws.getCell('K6');
  openingCell.value = statement.openingBalance;
  openingCell.numFmt = '₹#,##0.00;-"₹"#,##0.00;"₹"0.00';
  openingCell.font = { name: 'Calibri', size: 10.5, bold: true, color: { argb: 'FF0F172A' } };
  openingCell.alignment = { vertical: 'middle', horizontal: 'right' };
  ws.getRow(6).height = 22;
  for (let c = 1; c <= 12; c += 1) {
    const cell = ws.getRow(6).getCell(c);
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F9' } };
    cell.border = {
      top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } }
    };
  }

  // Row 7: Spacer
  ws.getRow(7).height = 8;

  // Row 8: Ledger Table Header
  const headerRow = ws.getRow(8);
  headerRow.values = [
    'Sr.',
    'Date',
    'Time',
    'Particulars / Merchant',
    'Category',
    'Bank / Account',
    'Payment Mode',
    'Type',
    'Debit (Dr)',
    'Credit (Cr)',
    'Running Balance',
    'Notes'
  ];
  headerRow.height = 24;
  headerRow.eachCell((cell, colNumber) => {
    cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E293B' } };
    cell.alignment = {
      vertical: 'middle',
      horizontal: colNumber >= 9 && colNumber <= 11 ? 'right' : colNumber === 1 || colNumber === 8 ? 'center' : 'left'
    };
    cell.border = {
      bottom: { style: 'medium', color: { argb: 'FFC28A28' } }
    };
  });

  const INR_FMT = '₹#,##0.00;-"₹"#,##0.00;"-"';
  const BAL_FMT = '₹#,##0.00;-"₹"#,##0.00;"₹"0.00';

  const firstDataRow = 9;
  statement.ledgerRows.forEach((row, index) => {
    const rowNum = firstDataRow + index;
    const prevBalanceCell = index === 0 ? 'K6' : `K${rowNum - 1}`;
    const excelRow = ws.getRow(rowNum);

    excelRow.values = [
      index + 1,
      row.date,
      row.time || '—',
      row.particulars,
      row.category,
      row.accountLabel,
      row.method,
      row.type.toUpperCase(),
      row.debit > 0 ? row.debit : 0,
      row.credit > 0 ? row.credit : 0,
      { formula: `${prevBalanceCell}+J${rowNum}-I${rowNum}`, result: row.runningBalance },
      row.note || ''
    ];
    excelRow.height = 20;

    const bgColor = index % 2 === 1 ? 'FFF8FAFC' : 'FFFFFFFF';
    excelRow.eachCell((cell, colNumber) => {
      cell.font = { name: 'Calibri', size: 10, color: { argb: 'FF1E293B' } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bgColor } };
      cell.border = {
        bottom: { style: 'hair', color: { argb: 'FFE2E8F0' } }
      };

      if (colNumber === 1 || colNumber === 8) {
        cell.alignment = { vertical: 'middle', horizontal: 'center' };
      } else if (colNumber === 9) {
        cell.numFmt = INR_FMT;
        cell.alignment = { vertical: 'middle', horizontal: 'right' };
        if (row.debit > 0) {
          cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFBE123C' } };
        } else {
          cell.font = { name: 'Calibri', size: 10, color: { argb: 'FFCBD5E1' } };
        }
      } else if (colNumber === 10) {
        cell.numFmt = INR_FMT;
        cell.alignment = { vertical: 'middle', horizontal: 'right' };
        if (row.credit > 0) {
          cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF047857' } };
        } else {
          cell.font = { name: 'Calibri', size: 10, color: { argb: 'FFCBD5E1' } };
        }
      } else if (colNumber === 11) {
        cell.numFmt = BAL_FMT;
        cell.alignment = { vertical: 'middle', horizontal: 'right' };
        cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF0F172A' } };
      } else {
        cell.alignment = { vertical: 'middle', horizontal: 'left' };
      }
    });
  });

  const lastDataRow = firstDataRow + statement.ledgerRows.length - 1;
  const totalsRowNum = lastDataRow + 1;

  // Accounting Totals Row (LIVE EXCEL FORMULAS!)
  const totalsRow = ws.getRow(totalsRowNum);
  ws.mergeCells(`A${totalsRowNum}:H${totalsRowNum}`);
  totalsRow.getCell('A').value = `TOTALS (${statement.ledgerRows.length} Transactions)`;
  totalsRow.getCell('A').alignment = { vertical: 'middle', horizontal: 'right' };
  totalsRow.getCell('I').value = {
    formula: `SUM(I${firstDataRow}:I${lastDataRow})`,
    result: statement.totalDebits
  };
  totalsRow.getCell('J').value = {
    formula: `SUM(J${firstDataRow}:J${lastDataRow})`,
    result: statement.totalCredits
  };
  totalsRow.getCell('K').value = {
    formula: `K6+J${totalsRowNum}-I${totalsRowNum}`,
    result: statement.closingBalance
  };
  totalsRow.height = 24;

  for (let c = 1; c <= 12; c += 1) {
    const cell = totalsRow.getCell(c);
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F9' } };
    cell.font = { name: 'Calibri', size: 10.5, bold: true, color: { argb: 'FF0F172A' } };
    cell.border = {
      top: { style: 'thin', color: { argb: 'FF64748B' } },
      bottom: { style: 'double', color: { argb: 'FF0F172A' } }
    };
  }
  totalsRow.getCell('I').numFmt = BAL_FMT;
  totalsRow.getCell('I').alignment = { vertical: 'middle', horizontal: 'right' };
  totalsRow.getCell('I').font = { name: 'Calibri', size: 10.5, bold: true, color: { argb: 'FFBE123C' } };

  totalsRow.getCell('J').numFmt = BAL_FMT;
  totalsRow.getCell('J').alignment = { vertical: 'middle', horizontal: 'right' };
  totalsRow.getCell('J').font = { name: 'Calibri', size: 10.5, bold: true, color: { argb: 'FF047857' } };

  totalsRow.getCell('K').numFmt = BAL_FMT;
  totalsRow.getCell('K').alignment = { vertical: 'middle', horizontal: 'right' };

  // =========================================================================
  // PRE-DONE FINANCIAL SUMMARY & CALCULATIONS BLOCK (LIVE EXCEL FORMULAS)
  // =========================================================================
  const calcStart = totalsRowNum + 2;
  ws.mergeCells(`D${calcStart}:F${calcStart}`);
  const calcTitle = ws.getCell(`D${calcStart}`);
  calcTitle.value = 'FINANCIAL SUMMARY & PRE-BUILT CALCULATIONS';
  calcTitle.font = { name: 'Calibri', size: 10.5, bold: true, color: { argb: 'FFFFFFFF' } };
  calcTitle.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F172A' } };
  calcTitle.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  ws.getRow(calcStart).height = 23;

  ws.mergeCells(`H${calcStart}:K${calcStart}`);
  const statTitle = ws.getCell(`H${calcStart}`);
  statTitle.value = 'TRANSACTION ANALYTICS';
  statTitle.font = { name: 'Calibri', size: 10.5, bold: true, color: { argb: 'FFFFFFFF' } };
  statTitle.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E293B' } };
  statTitle.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };

  const leftCalcs = [
    ['Opening Balance', { formula: 'K6', result: statement.openingBalance }, BAL_FMT, 'FF334155'],
    ['Total Credits (Inflow)', { formula: `J${totalsRowNum}`, result: statement.totalCredits }, BAL_FMT, 'FF047857'],
    ['Total Debits (Outflow)', { formula: `I${totalsRowNum}`, result: statement.totalDebits }, BAL_FMT, 'FFBE123C'],
    [
      'Net Period Movement (Cr - Dr)',
      { formula: `J${totalsRowNum}-I${totalsRowNum}`, result: statement.netMovement },
      '+₹#,##0.00;-₹#,##0.00;₹0.00',
      statement.netMovement >= 0 ? 'FF047857' : 'FFBE123C'
    ],
    [
      'Closing Balance',
      { formula: `K${totalsRowNum}`, result: statement.closingBalance },
      BAL_FMT,
      'FF0F172A'
    ]
  ];

  const rightCalcs = [
    [
      'Total Transactions',
      { formula: `COUNTA(D${firstDataRow}:D${lastDataRow})`, result: statement.ledgerRows.length },
      '#,##0',
      'FF0F172A'
    ],
    [
      'Average Debit Expense',
      {
        formula: `IF(COUNTIF(I${firstDataRow}:I${lastDataRow},">0")>0,AVERAGEIF(I${firstDataRow}:I${lastDataRow},">0"),0)`,
        result: statement.averageDebit
      },
      BAL_FMT,
      'FFBE123C'
    ],
    [
      'Highest Single Debit',
      { formula: `MAX(I${firstDataRow}:I${lastDataRow})`, result: statement.largestDebit },
      BAL_FMT,
      'FFBE123C'
    ],
    [
      'Highest Single Credit',
      { formula: `MAX(J${firstDataRow}:J${lastDataRow})`, result: statement.largestCredit },
      BAL_FMT,
      'FF047857'
    ],
    [
      'Savings Rate (%)',
      {
        formula: `IF(J${totalsRowNum}>0,(J${totalsRowNum}-I${totalsRowNum})/J${totalsRowNum},0)`,
        result: statement.savingsRate / 100
      },
      '0.0%',
      'FFB45309'
    ]
  ];

  leftCalcs.forEach(([lbl, val, fmt, colorArgb], idx) => {
    const rNum = calcStart + 1 + idx;
    ws.getRow(rNum).height = 20;
    ws.mergeCells(`D${rNum}:E${rNum}`);
    const lblCell = ws.getCell(`D${rNum}`);
    lblCell.value = lbl;
    lblCell.font = { name: 'Calibri', size: 10, bold: idx === 4, color: { argb: 'FF334155' } };

    const valCell = ws.getCell(`F${rNum}`);
    valCell.value = val;
    valCell.numFmt = fmt;
    valCell.alignment = { vertical: 'middle', horizontal: 'right' };
    valCell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: colorArgb } };

    const bg = idx === 4 ? 'FFFEF3C7' : idx % 2 === 0 ? 'FFF8FAFC' : 'FFFFFFFF';
    ['D', 'E', 'F'].forEach((col) => {
      const c = ws.getCell(`${col}${rNum}`);
      c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bg } };
      c.border = {
        bottom: { style: idx === 4 ? 'medium' : 'hair', color: { argb: idx === 4 ? 'FFC28A28' : 'FFE2E8F0' } }
      };
    });
  });

  rightCalcs.forEach(([lbl, val, fmt, colorArgb], idx) => {
    const rNum = calcStart + 1 + idx;
    ws.mergeCells(`H${rNum}:J${rNum}`);
    const lblCell = ws.getCell(`H${rNum}`);
    lblCell.value = lbl;
    lblCell.font = { name: 'Calibri', size: 10, bold: idx === 4, color: { argb: 'FF334155' } };

    const valCell = ws.getCell(`K${rNum}`);
    valCell.value = val;
    valCell.numFmt = fmt;
    valCell.alignment = { vertical: 'middle', horizontal: 'right' };
    valCell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: colorArgb } };

    const bg = idx % 2 === 0 ? 'FFF8FAFC' : 'FFFFFFFF';
    ['H', 'I', 'J', 'K'].forEach((col) => {
      const c = ws.getCell(`${col}${rNum}`);
      c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bg } };
      c.border = {
        bottom: { style: 'hair', color: { argb: 'FFE2E8F0' } }
      };
    });
  });

  // =========================================================================
  // SHEET 2: CATEGORY SUMMARY (Pre-built Spend Breakdown with Formulas)
  // =========================================================================
  const catWs = workbook.addWorksheet('Category Summary');
  catWs.columns = [
    { key: 'sr', width: 8 },
    { key: 'category', width: 28 },
    { key: 'count', width: 16 },
    { key: 'amount', width: 20 },
    { key: 'share', width: 16 }
  ];

  catWs.mergeCells('A1:E1');
  const catTitle = catWs.getCell('A1');
  catTitle.value = `CATEGORY SPENDING SUMMARY — ${statement.bankDisplayName.toUpperCase()}`;
  catTitle.font = { name: 'Calibri', size: 13, bold: true, color: { argb: 'FFFFFFFF' } };
  catTitle.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F172A' } };
  catTitle.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  catWs.getRow(1).height = 28;

  catWs.mergeCells('A2:E2');
  catWs.getCell('A2').value = `Account Holder: ${holderName}   |   Period: ${periodLabel}`;
  catWs.getCell('A2').font = { name: 'Calibri', size: 10, color: { argb: 'FF475569' } };
  catWs.getCell('A2').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } };
  catWs.getRow(2).height = 20;

  const catHeader = catWs.getRow(4);
  catHeader.values = ['Sr.', 'Category', 'Transactions', 'Total Spent (INR)', 'Share (%)'];
  catHeader.height = 22;
  catHeader.eachCell((cell, colNumber) => {
    cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E293B' } };
    cell.alignment = {
      vertical: 'middle',
      horizontal: colNumber >= 3 ? 'right' : colNumber === 1 ? 'center' : 'left'
    };
  });

  if (statement.categoryBreakdown.length > 0) {
    const firstCatRow = 5;
    const totalCatRow = firstCatRow + statement.categoryBreakdown.length;

    statement.categoryBreakdown.forEach((cat, idx) => {
      const rNum = firstCatRow + idx;
      const r = catWs.getRow(rNum);
      r.values = [
        idx + 1,
        cat.category,
        cat.count,
        cat.amount,
        { formula: `IF($D$${totalCatRow}>0,D${rNum}/$D$${totalCatRow},0)`, result: cat.sharePct / 100 }
      ];
      r.height = 20;
      r.getCell(1).alignment = { horizontal: 'center', vertical: 'middle' };
      r.getCell(3).alignment = { horizontal: 'right', vertical: 'middle' };
      r.getCell(4).numFmt = BAL_FMT;
      r.getCell(4).alignment = { horizontal: 'right', vertical: 'middle' };
      r.getCell(4).font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFBE123C' } };
      r.getCell(5).numFmt = '0.0%';
      r.getCell(5).alignment = { horizontal: 'right', vertical: 'middle' };
      r.eachCell((cell) => {
        cell.border = { bottom: { style: 'hair', color: { argb: 'FFE2E8F0' } } };
      });
    });

    const sumRow = catWs.getRow(totalCatRow);
    const totalCatCount = statement.categoryBreakdown.reduce((s, c) => s + c.count, 0);
    const totalCatSpend = statement.categoryBreakdown.reduce((s, c) => s + c.amount, 0);
    sumRow.values = [
      '',
      'TOTAL EXPENSES',
      { formula: `SUM(C${firstCatRow}:C${totalCatRow - 1})`, result: totalCatCount },
      { formula: `SUM(D${firstCatRow}:D${totalCatRow - 1})`, result: totalCatSpend },
      { formula: `SUM(E${firstCatRow}:E${totalCatRow - 1})`, result: 1 }
    ];
    sumRow.height = 23;
    sumRow.eachCell((cell, colNumber) => {
      cell.font = { name: 'Calibri', size: 10.5, bold: true, color: { argb: 'FF0F172A' } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F9' } };
      cell.border = {
        top: { style: 'thin', color: { argb: 'FF64748B' } },
        bottom: { style: 'double', color: { argb: 'FF0F172A' } }
      };
      if (colNumber >= 3) cell.alignment = { horizontal: 'right', vertical: 'middle' };
    });
    sumRow.getCell(4).numFmt = BAL_FMT;
    sumRow.getCell(5).numFmt = '0.0%';
  } else {
    catWs.mergeCells('A5:E5');
    catWs.getCell('A5').value = 'No debit expense entries in the selected statement period.';
    catWs.getCell('A5').font = { name: 'Calibri', size: 10, italic: true, color: { argb: 'FF64748B' } };
  }

  // Trigger browser download
  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `CrownLedger_${fileSlug}.xlsx`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};
