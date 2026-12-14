import type { Bill, StoreSettings } from '../types';
import {
  aggregateSlabsFromItems,
  formatDisplayDateTime,
  formatNumberIN,
} from './tax';

/**
 * Generates a crisp plain-text digital receipt ideal for WhatsApp, SMS, or email sharing.
 */
export function buildDigitalReceiptText(bill: Bill, settings: StoreSettings): string {
  const slabs = aggregateSlabsFromItems(bill.items);
  const lines: string[] = [
    `*${settings.storeName.toUpperCase()}*`,
    settings.tagline,
    settings.address,
    `Phone: ${settings.phone}`,
    settings.gstin ? `GSTIN: ${settings.gstin}` : '',
    '--------------------------------',
    `TAX INVOICE: ${bill.invoiceNumber}`,
    `Bill Date: ${formatDisplayDateTime(bill.billDate)}`,
    `Customer: ${bill.customerName || 'Walk-in Customer'}${bill.customerPhone ? ` (${bill.customerPhone})` : ''}`,
    `Payment: ${bill.paymentMethod} | Status: ${bill.status.toUpperCase()}`,
    '--------------------------------',
    'ITEMS:',
  ].filter(Boolean);

  bill.items.forEach((item, idx) => {
    lines.push(
      `${idx + 1}. ${item.name}`,
      `   ${item.quantity} ${item.unit} x Rs.${formatNumberIN(item.unitPrice)} (GST ${item.gstRate}% | HSN ${item.hsnCode}) = Rs.${formatNumberIN(item.lineTotal)}`
    );
  });

  lines.push('--------------------------------');
  lines.push(`Gross Subtotal: Rs.${formatNumberIN(bill.subtotalGross)}`);
  if (bill.totalDiscount > 0) {
    lines.push(`Total Discount: -Rs.${formatNumberIN(bill.totalDiscount)}`);
  }
  lines.push(`Taxable Value:  Rs.${formatNumberIN(bill.taxableTotal)}`);
  lines.push(`CGST Total:     Rs.${formatNumberIN(bill.cgstTotal)}`);
  lines.push(`SGST Total:     Rs.${formatNumberIN(bill.sgstTotal)}`);
  lines.push(`*GRAND TOTAL:   Rs.${formatNumberIN(bill.grandTotal)}*`);
  lines.push('--------------------------------');
  lines.push('GST SLAB SUMMARY:');
  slabs.forEach((s) => {
    lines.push(
      `  ${s.gstRate}% GST: Taxable Rs.${formatNumberIN(s.taxableValue)} | CGST Rs.${formatNumberIN(s.cgstAmount)} | SGST Rs.${formatNumberIN(s.sgstAmount)}`
    );
  });
  lines.push('--------------------------------');
  lines.push(settings.footerNote);

  return lines.join('\n');
}

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.split(' ');
  const result: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) result.push(current);
      current = word;
    }
  }
  if (current) result.push(current);
  return result.length ? result : [''];
}

/**
 * Renders a high-DPI PNG digital receipt on an offscreen HTML5 Canvas and triggers download.
 */
export function downloadDigitalReceiptPng(bill: Bill, settings: StoreSettings): void {
  const scale = 2;
  const width = 560;
  const padX = 36;
  const contentWidth = width - padX * 2;
  const slabs = aggregateSlabsFromItems(bill.items);

  // Measure height dynamically first
  const probeCanvas = document.createElement('canvas');
  const pCtx = probeCanvas.getContext('2d');
  if (!pCtx) return;

  pCtx.font = '500 13px "DM Sans", system-ui, sans-serif';
  const addressLines = wrapCanvasText(pCtx, settings.address, contentWidth);
  const footerLines = wrapCanvasText(pCtx, settings.footerNote, contentWidth);

  let itemRowsHeight = 0;
  pCtx.font = '600 13px "DM Sans", system-ui, sans-serif';
  const wrappedItemNames = bill.items.map((item) => {
    const lines = wrapCanvasText(pCtx, item.name, 265);
    itemRowsHeight += lines.length * 18 + 26;
    return lines;
  });

  const height =
    255 +
    addressLines.length * 18 +
    itemRowsHeight +
    185 +
    slabs.length * 22 +
    footerLines.length * 18 +
    65;

  const canvas = document.createElement('canvas');
  canvas.width = width * scale;
  canvas.height = height * scale;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.scale(scale, scale);

  // Crisp paper background
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);

  // Subtle top brand accent bar
  ctx.fillStyle = '#1D4ED8';
  ctx.fillRect(0, 0, width, 6);

  // Outer hairline border
  ctx.strokeStyle = '#E2E8F0';
  ctx.lineWidth = 1;
  ctx.strokeRect(0.5, 0.5, width - 1, height - 1);

  let y = 42;

  // Store Header
  ctx.fillStyle = '#0F172A';
  ctx.font = '700 24px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(settings.storeName, width / 2, y);
  y += 22;

  ctx.fillStyle = '#475569';
  ctx.font = '500 13px "DM Sans", system-ui, sans-serif';
  ctx.fillText(settings.tagline, width / 2, y);
  y += 20;

  for (const line of addressLines) {
    ctx.fillText(line, width / 2, y);
    y += 18;
  }

  ctx.font = '500 12px "JetBrains Mono", monospace';
  const contactLine = [
    settings.phone ? `Tel: ${settings.phone}` : '',
    settings.gstin ? `GSTIN: ${settings.gstin}` : '',
  ]
    .filter(Boolean)
    .join('  |  ');
  ctx.fillText(contactLine, width / 2, y + 2);
  y += 26;

  // Divider
  const drawDivider = (dashed = false) => {
    ctx.save();
    ctx.beginPath();
    if (dashed) ctx.setLineDash([4, 4]);
    ctx.strokeStyle = '#CBD5E1';
    ctx.lineWidth = 1;
    ctx.moveTo(padX, y);
    ctx.lineTo(width - padX, y);
    ctx.stroke();
    ctx.restore();
    y += 20;
  };

  drawDivider();

  // Invoice Title & Meta
  ctx.textAlign = 'left';
  ctx.fillStyle = '#0F172A';
  ctx.font = '700 14px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(
    bill.status === 'voided' ? 'TAX INVOICE (VOIDED)' : 'DIGITAL TAX INVOICE',
    padX,
    y
  );

  ctx.textAlign = 'right';
  ctx.font = '600 13px "JetBrains Mono", monospace';
  ctx.fillStyle = '#1D4ED8';
  ctx.fillText(bill.invoiceNumber, width - padX, y);
  y += 24;

  // Meta rows
  ctx.textAlign = 'left';
  ctx.fillStyle = '#475569';
  ctx.font = '500 12px "DM Sans", system-ui, sans-serif';
  ctx.fillText(`Bill Date: ${formatDisplayDateTime(bill.billDate)}`, padX, y);
  ctx.textAlign = 'right';
  ctx.fillText(`Mode: ${bill.paymentMethod}`, width - padX, y);
  y += 19;

  ctx.textAlign = 'left';
  const custText = `Customer: ${bill.customerName || 'Walk-in Customer'}${
    bill.customerPhone ? ` · ${bill.customerPhone}` : ''
  }`;
  ctx.fillText(custText, padX, y);
  ctx.textAlign = 'right';
  ctx.fillText(
    `Tax: ${bill.taxMode === 'inclusive' ? 'GST Incl.' : 'GST Excl.'}`,
    width - padX,
    y
  );
  y += 20;

  drawDivider();

  // Table header
  ctx.fillStyle = '#64748B';
  ctx.font = '600 11px "DM Sans", system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('ITEM & HSN / GST', padX, y);
  ctx.textAlign = 'right';
  ctx.fillText('QTY', padX + 325, y);
  ctx.fillText('RATE', padX + 405, y);
  ctx.fillText('AMOUNT', width - padX, y);
  y += 12;

  drawDivider(true);

  // Items
  bill.items.forEach((item, index) => {
    const nameLines = wrappedItemNames[index];
    ctx.textAlign = 'left';
    ctx.fillStyle = '#0F172A';
    ctx.font = '600 13px "DM Sans", system-ui, sans-serif';
    nameLines.forEach((nl, i) => {
      ctx.fillText(nl, padX, y + i * 18);
    });

    ctx.textAlign = 'right';
    ctx.font = '500 12px "JetBrains Mono", monospace';
    ctx.fillStyle = '#0F172A';
    ctx.fillText(`${item.quantity}`, padX + 325, y);
    ctx.fillText(formatNumberIN(item.unitPrice), padX + 405, y);
    ctx.font = '600 12px "JetBrains Mono", monospace';
    ctx.fillText(formatNumberIN(item.lineTotal), width - padX, y);

    y += nameLines.length * 18;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#64748B';
    ctx.font = '400 11px "JetBrains Mono", monospace';
    const metaParts = [
      `HSN ${item.hsnCode}`,
      `GST ${item.gstRate}%`,
      item.discountPercent > 0 ? `Disc ${item.discountPercent}%` : '',
    ]
      .filter(Boolean)
      .join(' · ');
    ctx.fillText(metaParts, padX, y);
    y += 24;
  });

  drawDivider();

  // Totals summary
  const drawSummaryRow = (label: string, value: string, bold = false, accent = false) => {
    ctx.textAlign = 'left';
    ctx.fillStyle = bold ? '#0F172A' : '#475569';
    ctx.font = bold
      ? '700 15px "Plus Jakarta Sans", system-ui, sans-serif'
      : '500 12.5px "DM Sans", system-ui, sans-serif';
    ctx.fillText(label, padX, y);

    ctx.textAlign = 'right';
    ctx.fillStyle = accent ? '#1D4ED8' : '#0F172A';
    ctx.font = bold
      ? '700 16px "JetBrains Mono", monospace'
      : '500 12.5px "JetBrains Mono", monospace';
    ctx.fillText(value, width - padX, y);
    y += bold ? 26 : 20;
  };

  drawSummaryRow('Gross Subtotal', `Rs. ${formatNumberIN(bill.subtotalGross)}`);
  if (bill.totalDiscount > 0) {
    drawSummaryRow('Total Discount', `- Rs. ${formatNumberIN(bill.totalDiscount)}`);
  }
  drawSummaryRow('Taxable Value', `Rs. ${formatNumberIN(bill.taxableTotal)}`);
  drawSummaryRow('CGST', `Rs. ${formatNumberIN(bill.cgstTotal)}`);
  drawSummaryRow('SGST', `Rs. ${formatNumberIN(bill.sgstTotal)}`);

  y += 4;
  ctx.fillStyle = '#F8FAFC';
  ctx.fillRect(padX - 10, y - 19, contentWidth + 20, 34);
  ctx.strokeStyle = '#E2E8F0';
  ctx.strokeRect(padX - 10, y - 19, contentWidth + 20, 34);
  drawSummaryRow('Grand Total (INR)', `Rs. ${formatNumberIN(bill.grandTotal)}`, true, true);
  y += 10;

  // GST Slab Table
  ctx.textAlign = 'left';
  ctx.fillStyle = '#475569';
  ctx.font = '600 11px "DM Sans", system-ui, sans-serif';
  ctx.fillText('GST BREAKDOWN', padX, y);
  ctx.textAlign = 'right';
  ctx.fillText('TAXABLE', padX + 240, y);
  ctx.fillText('CGST', padX + 335, y);
  ctx.fillText('SGST', padX + 415, y);
  ctx.fillText('TAX', width - padX, y);
  y += 16;

  ctx.font = '400 11px "JetBrains Mono", monospace';
  slabs.forEach((slab) => {
    ctx.textAlign = 'left';
    ctx.fillStyle = '#0F172A';
    ctx.fillText(`GST ${slab.gstRate}%`, padX, y);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#334155';
    ctx.fillText(formatNumberIN(slab.taxableValue), padX + 240, y);
    ctx.fillText(formatNumberIN(slab.cgstAmount), padX + 335, y);
    ctx.fillText(formatNumberIN(slab.sgstAmount), padX + 415, y);
    ctx.fillText(formatNumberIN(slab.totalTax), width - padX, y);
    y += 19;
  });

  y += 8;
  drawDivider(true);

  // Footer
  ctx.textAlign = 'center';
  ctx.fillStyle = '#475569';
  ctx.font = '500 12px "DM Sans", system-ui, sans-serif';
  for (const fLine of footerLines) {
    ctx.fillText(fLine, width / 2, y);
    y += 18;
  }

  ctx.fillStyle = '#94A3B8';
  ctx.font = '400 10.5px "JetBrains Mono", monospace';
  ctx.fillText('Computer-generated digital receipt', width / 2, y + 6);

  // Trigger download
  const url = canvas.toDataURL('image/png');
  const link = document.createElement('a');
  link.href = url;
  link.download = `TathyaStore_${bill.invoiceNumber}.png`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

/**
 * RFC-4180 compliant CSV download utility.
 */
export function downloadCsvFile(
  filename: string,
  headers: string[],
  rows: Array<Array<string | number>>
): void {
  const escapeCell = (val: string | number): string => {
    const str = String(val ?? '');
    if (/[",\n\r]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const csvContent = [
    headers.map(escapeCell).join(','),
    ...rows.map((row) => row.map(escapeCell).join(',')),
  ].join('\r\n');

  const blob = new Blob(['\uFEFF' + csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
