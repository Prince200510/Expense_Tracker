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
    minimumFractionDigits: num % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2
  });
  if (num < 0) return `-Rs. ${absFormatted}`;
  if (signed && num > 0) return `+Rs. ${absFormatted}`;
  return `Rs. ${absFormatted}`;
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

// Draw a crisp geometric CrownLedger mark in PDF vector coordinates
const drawCrownMark = (doc, x, y) => {
  doc.setDrawColor(180, 125, 24);
  doc.setFillColor(180, 125, 24);
  doc.setLineWidth(0.45);
  // Crown polygon lines
  doc.lines(
    [
      [1.2, -4.2],
      [2.1, 2.0],
      [1.7, -3.2],
      [1.7, 3.2],
      [2.1, -2.0],
      [1.2, 4.2],
      [-10.0, 0]
    ],
    x,
    y + 5.2,
    [1, 1],
    'FD',
    true
  );
  // Base bar
  doc.roundedRect(x + 0.5, y + 6.0, 9.0, 1.0, 0.4, 0.4, 'F');
};

export const exportStatementPDF = ({
  statement,
  userProfile = {},
  periodLabel,
  selectedTypeLabel = 'All Types',
  fileSlug
}) => {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 14;
  const contentWidth = pageWidth - marginX * 2;

  const holderName = userProfile.fullName || userProfile.username || 'Account Holder';
  const generatedDate = new Date().toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  });
  const generatedTime = getCurrentTime12Hour(new Date());
  const refCode = `CL-${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}-${
    statement.selectedBankObj ? statement.selectedBankObj.id.slice(0, 4).toUpperCase() : 'ALL'
  }`;

  // 1. Subtle architectural burnished-gold top edge rule (editorial, NOT dark AI slab)
  doc.setFillColor(186, 130, 28);
  doc.rect(0, 0, pageWidth, 1.6, 'F');

  // 2. Clean White Letterhead Header
  drawCrownMark(doc, marginX, 9.5);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17);
  doc.setTextColor(15, 23, 42);
  doc.text('CrownLedger', marginX + 13, 14.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  doc.setTextColor(100, 116, 139);
  doc.text('PRIVATE ACCOUNT STATEMENT', marginX + 13, 19);

  // Right-aligned statement reference metadata
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text('STATEMENT OF ACCOUNT', pageWidth - marginX, 13.5, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(71, 85, 105);
  doc.text(`Ref: ${refCode}   |   Currency: INR`, pageWidth - marginX, 18.5, { align: 'right' });
  doc.text(`Generated: ${generatedDate}, ${generatedTime}`, pageWidth - marginX, 22.8, { align: 'right' });

  // Clean divider below letterhead
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.35);
  doc.line(marginX, 26.5, pageWidth - marginX, 26.5);

  // 3. Two-Column Account Details (Left) & Accounting Balance Summary (Right)
  const infoY = 32;
  const colGap = 8;
  const leftW = contentWidth * 0.48;
  const rightX = marginX + leftW + colGap;
  const rightW = contentWidth - leftW - colGap;

  // Left Column: Account Details
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(148, 163, 184);
  doc.text('ACCOUNT DETAILS', marginX, infoY);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(15, 23, 42);
  doc.text(statement.bankDisplayName, marginX, infoY + 6.5);

  const detailRows = [
    ['Account Holder', holderName],
    ['Statement Period', periodLabel],
    ['Transaction Filter', selectedTypeLabel]
  ];
  if (userProfile.email) detailRows.push(['Email', userProfile.email]);
  if (userProfile.phone) detailRows.push(['Contact', userProfile.phone]);

  let dy = infoY + 12.5;
  detailRows.forEach(([lbl, val]) => {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.2);
    doc.setTextColor(100, 116, 139);
    doc.text(lbl, marginX, dy);

    doc.setFont('helvetica', 'bold');
    doc.setTextColor(30, 41, 59);
    doc.text(String(val), marginX + 32, dy);
    dy += 5.2;
  });

  // Right Column: Tabular Accounting Balance Summary (clean lined ledger box)
  const summaryBoxH = 38.5;
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.25);
  doc.rect(rightX, infoY - 3, rightW, summaryBoxH, 'FD');

  // Thin gold left accent border on summary ledger
  doc.setFillColor(186, 130, 28);
  doc.rect(rightX, infoY - 3, 1.1, summaryBoxH, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text('ACCOUNTING SUMMARY', rightX + 4.5, infoY + 1.5);

  const summaryItems = [
    {
      label: 'Opening Balance',
      val: formatInrPdf(statement.openingBalance),
      color: [51, 65, 85]
    },
    {
      label: `Total Credits (${statement.creditCount})`,
      val: formatInrPdf(statement.totalCredits, { signed: true }),
      color: [5, 122, 85]
    },
    {
      label: `Total Debits (${statement.debitCount})`,
      val: statement.totalDebits > 0 ? `-Rs. ${statement.totalDebits.toLocaleString('en-IN')}` : 'Rs. 0',
      color: [190, 18, 60]
    },
    {
      label: 'Net Period Movement',
      val: formatInrPdf(statement.netMovement, { signed: true }),
      color: statement.netMovement >= 0 ? [5, 122, 85] : [190, 18, 60]
    }
  ];

  let sy = infoY + 7.5;
  summaryItems.forEach((item) => {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.2);
    doc.setTextColor(71, 85, 105);
    doc.text(item.label, rightX + 4.5, sy);

    doc.setFont('helvetica', 'bold');
    doc.setTextColor(item.color[0], item.color[1], item.color[2]);
    doc.text(item.val, rightX + rightW - 4, sy, { align: 'right' });
    sy += 5.3;
  });

  // Hairline rule before Closing Balance
  doc.setDrawColor(203, 213, 225);
  doc.line(rightX + 4.5, sy - 2.2, rightX + rightW - 4, sy - 2.2);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.2);
  doc.setTextColor(15, 23, 42);
  doc.text('Closing Balance', rightX + 4.5, sy + 2.8);
  doc.text(formatInrPdf(statement.closingBalance), rightX + rightW - 4, sy + 2.8, { align: 'right' });

  // 4. Ledger Table Section Heading
  const tableTitleY = Math.max(dy, infoY + summaryBoxH) + 5;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(15, 23, 42);
  doc.text(`TRANSACTION LEDGER (${statement.ledgerRows.length} ENTRIES)`, marginX, tableTitleY);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  doc.setTextColor(100, 116, 139);
  doc.text('Chronological order · All amounts in INR', pageWidth - marginX, tableTitleY, { align: 'right' });

  // Build table body (include Opening Balance line if non-zero)
  const tableBody = [];
  if (statement.openingBalance !== 0) {
    tableBody.push([
      { content: '—', styles: { textColor: [148, 163, 184] } },
      { content: 'Opening Balance Brought Forward', styles: { fontStyle: 'italic', textColor: [71, 85, 105] } },
      { content: 'Balance B/F', styles: { textColor: [148, 163, 184] } },
      { content: '', styles: { halign: 'right' } },
      { content: '', styles: { halign: 'right' } },
      {
        content: formatInrPdf(statement.openingBalance),
        styles: { halign: 'right', fontStyle: 'bold', textColor: [51, 65, 85] }
      }
    ]);
  }

  statement.ledgerRows.forEach((row) => {
    const particularsText = row.note ? `${row.particulars}\n${row.note}` : row.particulars;
    const catModeText = row.isTransfer
      ? `Transfer · ${row.accountLabel}`
      : `${row.category} · ${row.method}${statement.selectedBank === 'ALL' ? ` (${row.accountLabel})` : ''}`;

    tableBody.push([
      row.date,
      particularsText,
      catModeText,
      row.debit > 0 ? formatInrPdf(row.debit) : '—',
      row.credit > 0 ? formatInrPdf(row.credit) : '—',
      formatInrPdf(row.runningBalance)
    ]);
  });

  doc.autoTable({
    head: [['Date', 'Particulars', 'Category & Mode', 'Debit (Dr)', 'Credit (Cr)', 'Balance']],
    body: tableBody,
    foot: [[
      '',
      `TOTALS (${statement.ledgerRows.length} entries)`,
      '',
      statement.totalDebits > 0 ? formatInrPdf(statement.totalDebits) : 'Rs. 0',
      statement.totalCredits > 0 ? formatInrPdf(statement.totalCredits) : 'Rs. 0',
      formatInrPdf(statement.closingBalance)
    ]],
    showFoot: 'lastPage',
    startY: tableTitleY + 3,
    margin: { left: marginX, right: marginX, bottom: 20 },
    theme: 'plain',
    styles: {
      font: 'helvetica',
      fontSize: 8.2,
      cellPadding: { top: 3.2, bottom: 3.2, left: 2.5, right: 2.5 },
      textColor: [30, 41, 59],
      lineColor: [226, 232, 240],
      lineWidth: { bottom: 0.2, top: 0, left: 0, right: 0 },
      valign: 'middle'
    },
    headStyles: {
      fillColor: [15, 23, 42],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 8,
      cellPadding: { top: 3.4, bottom: 3.4, left: 2.5, right: 2.5 }
    },
    footStyles: {
      fillColor: [241, 245, 249],
      textColor: [15, 23, 42],
      fontStyle: 'bold',
      fontSize: 8.4,
      lineColor: [148, 163, 184],
      lineWidth: { top: 0.45, bottom: 0.6, left: 0, right: 0 },
      cellPadding: { top: 3.6, bottom: 3.6, left: 2.5, right: 2.5 }
    },
    alternateRowStyles: {
      fillColor: [250, 251, 253]
    },
    columnStyles: {
      0: { cellWidth: 21 },
      1: { cellWidth: 48 },
      2: { cellWidth: 44, textColor: [71, 85, 105], fontSize: 7.7 },
      3: { cellWidth: 23, halign: 'right' },
      4: { cellWidth: 23, halign: 'right' },
      5: { cellWidth: 23, halign: 'right', fontStyle: 'bold' }
    },
    didParseCell: (data) => {
      if (data.section === 'head' && [3, 4, 5].includes(data.column.index)) {
        data.cell.styles.halign = 'right';
      }
      if (data.section === 'foot') {
        if (data.column.index === 3) {
          data.cell.styles.halign = 'right';
          data.cell.styles.textColor = [190, 18, 60];
        } else if (data.column.index === 4) {
          data.cell.styles.halign = 'right';
          data.cell.styles.textColor = [5, 122, 85];
        } else if (data.column.index === 5) {
          data.cell.styles.halign = 'right';
        }
      }
      if (data.section === 'body') {
        const hasOpeningRow = statement.openingBalance !== 0;
        const rowIndex = hasOpeningRow ? data.row.index - 1 : data.row.index;
        if (rowIndex >= 0) {
          const row = statement.ledgerRows[rowIndex];
          if (data.column.index === 3 && row?.debit > 0) {
            data.cell.styles.textColor = [190, 18, 60];
            data.cell.styles.fontStyle = 'bold';
          }
          if (data.column.index === 4 && row?.credit > 0) {
            data.cell.styles.textColor = [5, 122, 85];
            data.cell.styles.fontStyle = 'bold';
          }
          if (data.column.index === 3 && (!row || row.debit === 0)) {
            data.cell.styles.textColor = [203, 213, 225];
          }
          if (data.column.index === 4 && (!row || row.credit === 0)) {
            data.cell.styles.textColor = [203, 213, 225];
          }
        }
      }
    }
  });

  // 5. Category Breakdown & Period Statistics Footer Block
  let finalY = (doc.lastAutoTable?.finalY || 140) + 10;
  if (statement.categoryBreakdown.length > 0 || statement.ledgerRows.length > 0) {
    if (finalY > pageHeight - 58) {
      doc.addPage();
      finalY = 20;
    }

    const splitW = (contentWidth - 8) / 2;

    // Left mini-table: Top Spending Categories
    if (statement.categoryBreakdown.length > 0) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(15, 23, 42);
      doc.text('EXPENSE BREAKDOWN BY CATEGORY', marginX, finalY);

      doc.autoTable({
        head: [['Category', 'Txns', 'Amount', 'Share']],
        body: statement.categoryBreakdown.slice(0, 6).map((c) => [
          c.category,
          String(c.count),
          formatInrPdf(c.amount),
          `${c.sharePct}%`
        ]),
        startY: finalY + 2.5,
        margin: { left: marginX, right: pageWidth - marginX - splitW },
        tableWidth: splitW,
        theme: 'plain',
        styles: {
          fontSize: 7.8,
          cellPadding: 2.2,
          textColor: [30, 41, 59],
          lineColor: [226, 232, 240],
          lineWidth: { bottom: 0.15, top: 0, left: 0, right: 0 }
        },
        headStyles: {
          fillColor: [241, 245, 249],
          textColor: [71, 85, 105],
          fontStyle: 'bold',
          fontSize: 7.4
        },
        columnStyles: {
          1: { halign: 'center', cellWidth: 12 },
          2: { halign: 'right', fontStyle: 'bold', cellWidth: 24 },
          3: { halign: 'right', cellWidth: 14, textColor: [100, 116, 139] }
        }
      });
    }

    // Right mini-table: Pre-calculated Financial Metrics
    const rightColX = marginX + splitW + 8;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(15, 23, 42);
    doc.text('KEY STATEMENT METRICS', rightColX, finalY);

    doc.autoTable({
      head: [['Metric', 'Value']],
      body: [
        ['Total Entries', `${statement.ledgerRows.length} transactions`],
        ['Average Expense', formatInrPdf(statement.averageDebit)],
        ['Largest Debit', formatInrPdf(statement.largestDebit)],
        ['Largest Credit', formatInrPdf(statement.largestCredit)],
        ['Savings Rate', `${statement.savingsRate}%`]
      ],
      startY: finalY + 2.5,
      margin: { left: rightColX, right: marginX },
      tableWidth: splitW,
      theme: 'plain',
      styles: {
        fontSize: 7.8,
        cellPadding: 2.2,
        textColor: [30, 41, 59],
        lineColor: [226, 232, 240],
        lineWidth: { bottom: 0.15, top: 0, left: 0, right: 0 }
      },
      headStyles: {
        fillColor: [241, 245, 249],
        textColor: [71, 85, 105],
        fontStyle: 'bold',
        fontSize: 7.4
      },
      columnStyles: {
        0: { textColor: [71, 85, 105] },
        1: { halign: 'right', fontStyle: 'bold', textColor: [15, 23, 42] }
      }
    });
  }

  // 6. Clean Page Footers across all pages
  const totalPages = doc.internal.getNumberOfPages();
  for (let p = 1; p <= totalPages; p += 1) {
    doc.setPage(p);
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.25);
    doc.line(marginX, pageHeight - 13, pageWidth - marginX, pageHeight - 13);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(148, 163, 184);
    doc.text(
      `CrownLedger · ${statement.bankDisplayName} · Computer-generated statement (no signature required)`,
      marginX,
      pageHeight - 8
    );
    doc.text(`Page ${p} of ${totalPages}`, pageWidth - marginX, pageHeight - 8, { align: 'right' });
  }

  doc.save(`CrownLedger_${fileSlug}.pdf`);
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
