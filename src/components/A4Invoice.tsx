import type { Bill, StoreSettings } from '../types';
import {
  aggregateSlabsFromItems,
  formatDisplayDateTime,
  formatINR,
  formatNumberIN,
} from '../utils/tax';

interface A4InvoiceProps {
  bill: Bill;
  settings: StoreSettings;
}

export function A4Invoice({ bill, settings }: A4InvoiceProps) {
  const slabs = aggregateSlabsFromItems(bill.items);
  const totalQty = bill.items.reduce((sum, item) => sum + item.quantity, 0);

  return (
    <div className="bg-white text-slate-900 w-full max-w-[210mm] mx-auto p-6 sm:p-8 print:p-0 text-[12px] leading-relaxed select-text">
      {/* Header: Store Identity + Invoice Metadata */}
      <div className="flex flex-col sm:flex-row print:flex-row justify-between items-start gap-6 pb-5 border-b border-slate-300">
        <div className="space-y-1 max-w-[60%]">
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-950">
            {settings.storeName}
          </h1>
          {settings.tagline && (
            <p className="text-xs font-medium text-slate-600">{settings.tagline}</p>
          )}
          <p className="text-xs text-slate-700 leading-snug pt-1">
            {settings.address}
          </p>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-1 text-xs font-mono tabular-nums text-slate-800">
            {settings.phone && <span>Phone: {settings.phone}</span>}
            {settings.gstin && (
              <span className="font-bold text-slate-950">
                GSTIN: {settings.gstin}
              </span>
            )}
          </div>
        </div>

        <div className="sm:text-right print:text-right space-y-1 shrink-0">
          <div className="text-sm font-bold tracking-wider uppercase text-slate-900">
            {bill.status === 'voided' ? 'TAX INVOICE (VOIDED)' : 'TAX INVOICE'}
          </div>
          <div className="text-base font-bold font-mono tabular-nums text-slate-950">
            {bill.invoiceNumber}
          </div>
          <div className="text-xs text-slate-700 font-mono tabular-nums">
            Date: {formatDisplayDateTime(bill.billDate)}
          </div>
          <div className="text-xs text-slate-600">
            Payment: <span className="font-semibold text-slate-900">{bill.paymentMethod}</span>
            {' · '}
            <span>{bill.taxMode === 'inclusive' ? 'GST Inclusive' : 'GST Exclusive'}</span>
          </div>
        </div>
      </div>

      {/* Customer Row */}
      <div className="py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
            Billed To
          </span>
          <div className="text-sm font-semibold text-slate-900 mt-0.5">
            {bill.customerName || 'Walk-in Customer'}
            {bill.customerPhone && (
              <span className="font-mono tabular-nums font-normal text-xs text-slate-600 ml-2">
                ({bill.customerPhone})
              </span>
            )}
          </div>
        </div>
        <div className="text-xs text-slate-600 font-mono tabular-nums">
          Total Items: <span className="font-semibold text-slate-900">{totalQty}</span>
        </div>
      </div>

      {/* Itemized GST Table */}
      <div className="mt-5">
        <table className="w-full border-collapse text-left">
          <thead>
            <tr className="border-y border-slate-300 bg-slate-50 text-[11px] font-semibold text-slate-700">
              <th className="py-2 px-2 w-8">#</th>
              <th className="py-2 px-2">Item Description</th>
              <th className="py-2 px-2 whitespace-nowrap">HSN</th>
              <th className="py-2 px-2 text-right whitespace-nowrap">Qty</th>
              <th className="py-2 px-2 text-right whitespace-nowrap">Rate (₹)</th>
              <th className="py-2 px-2 text-right whitespace-nowrap">Disc</th>
              <th className="py-2 px-2 text-right whitespace-nowrap">Taxable (₹)</th>
              <th className="py-2 px-2 text-right whitespace-nowrap">GST %</th>
              <th className="py-2 px-2 text-right whitespace-nowrap">CGST (₹)</th>
              <th className="py-2 px-2 text-right whitespace-nowrap">SGST (₹)</th>
              <th className="py-2 px-2 text-right whitespace-nowrap">Total (₹)</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 text-[11.5px]">
            {bill.items.map((item, idx) => (
              <tr key={`${item.productId}-${idx}`} className="align-top">
                <td className="py-2.5 px-2 font-mono tabular-nums text-slate-500">
                  {idx + 1}
                </td>
                <td className="py-2.5 px-2">
                  <div className="font-medium text-slate-900">{item.name}</div>
                  <div className="text-[10.5px] font-mono text-slate-500">
                    SKU: {item.sku} · {item.unit}
                  </div>
                </td>
                <td className="py-2.5 px-2 font-mono tabular-nums text-slate-700 whitespace-nowrap">
                  {item.hsnCode}
                </td>
                <td className="py-2.5 px-2 text-right font-mono tabular-nums text-slate-900 whitespace-nowrap">
                  {item.quantity}
                </td>
                <td className="py-2.5 px-2 text-right font-mono tabular-nums text-slate-800 whitespace-nowrap">
                  {formatNumberIN(item.unitPrice)}
                </td>
                <td className="py-2.5 px-2 text-right font-mono tabular-nums text-slate-600 whitespace-nowrap">
                  {item.discountPercent > 0 ? `${item.discountPercent}%` : '—'}
                </td>
                <td className="py-2.5 px-2 text-right font-mono tabular-nums text-slate-800 whitespace-nowrap">
                  {formatNumberIN(item.taxableValue)}
                </td>
                <td className="py-2.5 px-2 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                  {item.gstRate}%
                </td>
                <td className="py-2.5 px-2 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                  {formatNumberIN(item.cgstAmount)}
                </td>
                <td className="py-2.5 px-2 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                  {formatNumberIN(item.sgstAmount)}
                </td>
                <td className="py-2.5 px-2 text-right font-mono tabular-nums font-semibold text-slate-950 whitespace-nowrap">
                  {formatNumberIN(item.lineTotal)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Bottom Summary Grid: GST Slab Breakdown + Invoice Totals */}
      <div className="mt-6 pt-5 border-t border-slate-300 grid grid-cols-1 sm:grid-cols-12 print:grid-cols-12 gap-6 items-start">
        {/* Left: GST Slab Breakdown */}
        <div className="sm:col-span-7 print:col-span-7">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-600 mb-2">
            GST Slab Summary
          </div>
          <table className="w-full border-collapse border border-slate-200 text-[11px] font-mono tabular-nums">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <th className="py-1.5 px-2.5 text-left font-semibold">Slab</th>
                <th className="py-1.5 px-2.5 text-right font-semibold">Taxable</th>
                <th className="py-1.5 px-2.5 text-right font-semibold">CGST</th>
                <th className="py-1.5 px-2.5 text-right font-semibold">SGST</th>
                <th className="py-1.5 px-2.5 text-right font-semibold">Total Tax</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {slabs.map((slab) => (
                <tr key={slab.gstRate}>
                  <td className="py-1.5 px-2.5 font-semibold text-slate-900">
                    {slab.gstRate}%
                  </td>
                  <td className="py-1.5 px-2.5 text-right text-slate-700">
                    {formatNumberIN(slab.taxableValue)}
                  </td>
                  <td className="py-1.5 px-2.5 text-right text-slate-700">
                    {formatNumberIN(slab.cgstAmount)}
                  </td>
                  <td className="py-1.5 px-2.5 text-right text-slate-700">
                    {formatNumberIN(slab.sgstAmount)}
                  </td>
                  <td className="py-1.5 px-2.5 text-right font-semibold text-slate-900">
                    {formatNumberIN(slab.totalTax)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Right: Net Totals */}
        <div className="sm:col-span-5 print:col-span-5 space-y-1.5 text-xs">
          <div className="flex justify-between text-slate-600">
            <span>Gross Subtotal</span>
            <span className="font-mono tabular-nums text-slate-900">
              {formatINR(bill.subtotalGross)}
            </span>
          </div>
          {bill.totalDiscount > 0 && (
            <div className="flex justify-between text-slate-700">
              <span>Total Discount</span>
              <span className="font-mono tabular-nums">
                -{formatINR(bill.totalDiscount)}
              </span>
            </div>
          )}
          <div className="flex justify-between text-slate-600">
            <span>Taxable Amount</span>
            <span className="font-mono tabular-nums text-slate-900">
              {formatINR(bill.taxableTotal)}
            </span>
          </div>
          <div className="flex justify-between text-slate-600">
            <span>CGST</span>
            <span className="font-mono tabular-nums text-slate-900">
              {formatINR(bill.cgstTotal)}
            </span>
          </div>
          <div className="flex justify-between text-slate-600">
            <span>SGST</span>
            <span className="font-mono tabular-nums text-slate-900">
              {formatINR(bill.sgstTotal)}
            </span>
          </div>
          <div className="flex justify-between items-baseline pt-2.5 mt-2 border-t border-slate-300">
            <span className="text-sm font-bold text-slate-950">Grand Total</span>
            <span className="text-lg font-bold font-mono tabular-nums text-slate-950">
              {formatINR(bill.grandTotal)}
            </span>
          </div>
        </div>
      </div>

      {/* Footer Note */}
      <div className="mt-8 pt-4 border-t border-slate-200 flex flex-col sm:flex-row print:flex-row items-start sm:items-center justify-between gap-2 text-[11px] text-slate-500">
        <p>{settings.footerNote}</p>
        <span className="font-mono whitespace-nowrap shrink-0">
          Computer-generated GST invoice
        </span>
      </div>
    </div>
  );
}
