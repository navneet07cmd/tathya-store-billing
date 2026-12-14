import type {
  Bill,
  BillItem,
  CartItem,
  GstSlab,
  GstSlabBreakdown,
  Product,
  TaxMode,
} from '../types';

export const GST_SLABS: GstSlab[] = [0, 5, 12, 18, 28];

export function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function formatINR(amount: number, showDecimals = true): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: showDecimals ? 2 : 0,
    maximumFractionDigits: showDecimals ? 2 : 0,
  }).format(safe);
}

export function formatNumberIN(amount: number, decimals = 2): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(safe);
}

/**
 * Formats a Date object as YYYY-MM-DDTHH:mm in local time for datetime-local inputs.
 */
export function toLocalDateTimeInput(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  return `${y}-${m}-${d}T${hh}:${mm}`;
}

/**
 * Extracts YYYY-MM-DD date key from a billDate string (YYYY-MM-DDTHH:mm or ISO).
 */
export function getDateKey(billDate: string): string {
  if (!billDate) return toLocalDateKey(new Date());
  if (billDate.length >= 10 && billDate[4] === '-' && billDate[7] === '-') {
    return billDate.slice(0, 10);
  }
  const parsed = new Date(billDate);
  if (Number.isNaN(parsed.getTime())) return toLocalDateKey(new Date());
  return toLocalDateKey(parsed);
}

export function toLocalDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatDisplayDate(billDate: string): string {
  const key = getDateKey(billDate);
  const [y, m, d] = key.split('-').map(Number);
  if (!y || !m || !d) return billDate;
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatDisplayTime(billDate: string): string {
  const match = billDate.match(/T(\d{2}):(\d{2})/);
  if (!match) return '';
  let hours = Number(match[1]);
  const minutes = match[2];
  const suffix = hours >= 12 ? 'PM' : 'AM';
  hours = hours % 12 || 12;
  return `${String(hours).padStart(2, '0')}:${minutes} ${suffix}`;
}

export function formatDisplayDateTime(billDate: string): string {
  const datePart = formatDisplayDate(billDate);
  const timePart = formatDisplayTime(billDate);
  return timePart ? `${datePart}, ${timePart}` : datePart;
}

export interface CalculatedBillSummary {
  items: BillItem[];
  subtotalGross: number;
  itemDiscountTotal: number;
  billDiscountAmount: number;
  totalDiscount: number;
  taxableTotal: number;
  cgstTotal: number;
  sgstTotal: number;
  totalTax: number;
  rawTotal: number;
  roundOff: number;
  grandTotal: number;
  slabBreakdown: GstSlabBreakdown[];
}

/**
 * Calculates Indian GST (CGST + SGST split) accurately for both GST-Inclusive MRP
 * and GST-Exclusive pricing, factoring item discounts and optional bill-level discount.
 */
export function calculateBillTotals(
  cartItems: CartItem[],
  productsMap: Map<string, Product>,
  taxMode: TaxMode,
  billDiscountPercent: number = 0
): CalculatedBillSummary {
  const safeBillDisc = Math.min(100, Math.max(0, Number(billDiscountPercent) || 0));
  const computedItems: BillItem[] = [];

  let subtotalGross = 0;
  let itemDiscountTotal = 0;
  let billDiscountAmount = 0;
  let taxableTotal = 0;
  let cgstTotal = 0;
  let sgstTotal = 0;
  let rawTotal = 0;

  for (const cartLine of cartItems) {
    const product = productsMap.get(cartLine.productId);
    if (!product || cartLine.quantity <= 0) continue;

    const qty = cartLine.quantity;
    const grossLine = round2(product.price * qty);
    const itemDiscPct = Math.min(100, Math.max(0, Number(cartLine.discountPercent) || 0));
    const itemDiscAmt = round2(grossLine * (itemDiscPct / 100));
    const afterItemDisc = round2(grossLine - itemDiscAmt);
    const lineBillDisc = round2(afterItemDisc * (safeBillDisc / 100));
    const netAmountBeforeOrWithTax = round2(afterItemDisc - lineBillDisc);

    const rate = product.gstRate;
    let taxableValue = 0;
    let totalLineTax = 0;
    let lineTotal = 0;

    if (taxMode === 'inclusive') {
      // Price already includes GST: taxable = net / (1 + rate/100)
      taxableValue = rate === 0 ? netAmountBeforeOrWithTax : round2(netAmountBeforeOrWithTax / (1 + rate / 100));
      totalLineTax = round2(netAmountBeforeOrWithTax - taxableValue);
      lineTotal = netAmountBeforeOrWithTax;
    } else {
      // Price is exclusive of GST: tax = net * (rate/100)
      taxableValue = netAmountBeforeOrWithTax;
      totalLineTax = round2(taxableValue * (rate / 100));
      lineTotal = round2(taxableValue + totalLineTax);
    }

    const cgstAmount = round2(totalLineTax / 2);
    const sgstAmount = round2(totalLineTax - cgstAmount);

    subtotalGross = round2(subtotalGross + grossLine);
    itemDiscountTotal = round2(itemDiscountTotal + itemDiscAmt);
    billDiscountAmount = round2(billDiscountAmount + lineBillDisc);
    taxableTotal = round2(taxableTotal + taxableValue);
    cgstTotal = round2(cgstTotal + cgstAmount);
    sgstTotal = round2(sgstTotal + sgstAmount);
    rawTotal = round2(rawTotal + lineTotal);

    computedItems.push({
      productId: product.id,
      sku: product.sku,
      name: product.name,
      category: product.category,
      hsnCode: product.hsnCode,
      unit: product.unit,
      quantity: qty,
      unitPrice: product.price,
      discountPercent: itemDiscPct,
      discountAmount: round2(itemDiscAmt + lineBillDisc),
      gstRate: rate,
      taxableValue,
      cgstAmount,
      sgstAmount,
      lineTotal,
    });
  }

  const grandTotal = rawTotal;
  const roundOff = 0;
  const totalTax = round2(cgstTotal + sgstTotal);
  const totalDiscount = round2(itemDiscountTotal + billDiscountAmount);

  const slabBreakdown = aggregateSlabsFromItems(computedItems);

  return {
    items: computedItems,
    subtotalGross,
    itemDiscountTotal,
    billDiscountAmount,
    totalDiscount,
    taxableTotal,
    cgstTotal,
    sgstTotal,
    totalTax,
    rawTotal,
    roundOff,
    grandTotal,
    slabBreakdown,
  };
}

export function aggregateSlabsFromItems(items: BillItem[]): GstSlabBreakdown[] {
  const map = new Map<GstSlab, GstSlabBreakdown>();
  for (const item of items) {
    const existing = map.get(item.gstRate);
    if (existing) {
      existing.taxableValue = round2(existing.taxableValue + item.taxableValue);
      existing.cgstAmount = round2(existing.cgstAmount + item.cgstAmount);
      existing.sgstAmount = round2(existing.sgstAmount + item.sgstAmount);
      existing.totalTax = round2(existing.cgstAmount + existing.sgstAmount);
    } else {
      map.set(item.gstRate, {
        gstRate: item.gstRate,
        taxableValue: item.taxableValue,
        cgstAmount: item.cgstAmount,
        sgstAmount: item.sgstAmount,
        totalTax: round2(item.cgstAmount + item.sgstAmount),
      });
    }
  }
  return Array.from(map.values()).sort((a, b) => a.gstRate - b.gstRate);
}

export function aggregateSlabsFromBills(bills: Bill[]): GstSlabBreakdown[] {
  const allItems: BillItem[] = [];
  for (const bill of bills) {
    if (bill.status !== 'completed') continue;
    allItems.push(...bill.items);
  }
  return aggregateSlabsFromItems(allItems);
}
