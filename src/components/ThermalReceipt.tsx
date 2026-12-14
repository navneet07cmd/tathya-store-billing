import type { Bill, PaperWidth, StoreSettings } from '../types';
import {
  aggregateSlabsFromItems,
  formatDisplayDateTime,
  formatNumberIN,
} from '../utils/tax';

interface ThermalReceiptProps {
  bill: Bill;
  settings: StoreSettings;
  paperWidth: PaperWidth;
}

export function ThermalReceipt({ bill, settings, paperWidth }: ThermalReceiptProps) {
  const is58 = paperWidth === '58mm';
  const slabs = aggregateSlabsFromItems(bill.items);

  return (
    <div
      className={`bg-white text-black font-mono tabular-nums mx-auto select-text ${
        is58 ? 'w-[58mm] px-2 py-2.5 text-[10px] leading-[1.35]' : 'w-[80mm] px-3.5 py-3.5 text-[11px] leading-[1.4]'
      }`}
    >
      {/* Store Header */}
      <div className="text-center pb-2 border-b border-dashed border-black/60">
        <div className={`font-bold tracking-tight uppercase ${is58 ? 'text-[13px]' : 'text-[15px]'}`}>
          {settings.storeName}
        </div>
        {settings.tagline && (
          <div className="text-[9.5px] mt-0.5">{settings.tagline}</div>
        )}
        <div className="mt-1 whitespace-pre-wrap break-words">{settings.address}</div>
        {settings.phone && <div className="mt-0.5">Ph: {settings.phone}</div>}
        {settings.gstin && (
          <div className="mt-0.5 font-semibold">GSTIN: {settings.gstin}</div>
        )}
      </div>

      {/* Invoice Metadata */}
      <div className="py-2 border-b border-dashed border-black/60 space-y-0.5">
        <div className="text-center font-bold tracking-wide">
          {bill.status === 'voided' ? 'TAX INVOICE (VOIDED)' : 'TAX INVOICE'}
        </div>
        <div className="flex justify-between gap-2 pt-1">
          <span>Bill No:</span>
          <span className="font-semibold text-right">{bill.invoiceNumber}</span>
        </div>
        <div className="flex justify-between gap-2">
          <span>Date:</span>
          <span className="text-right">{formatDisplayDateTime(bill.billDate)}</span>
        </div>
        <div className="flex justify-between gap-2">
          <span>Cust:</span>
          <span className="text-right truncate max-w-[65%]">
            {bill.customerName || 'Walk-in Customer'}
          </span>
        </div>
        {bill.customerPhone && (
          <div className="flex justify-between gap-2">
            <span>Mob:</span>
            <span className="text-right">{bill.customerPhone}</span>
          </div>
        )}
        <div className="flex justify-between gap-2">
          <span>Mode:</span>
          <span className="text-right">
            {bill.paymentMethod} ({bill.taxMode === 'inclusive' ? 'GST Incl.' : 'GST Excl.'})
          </span>
        </div>
      </div>

      {/* Line Items Header */}
      <div className="py-1.5 border-b border-dashed border-black/60 font-bold flex justify-between gap-1">
        <span className="flex-1">ITEM</span>
        <span className="w-7 text-right">QTY</span>
        {!is58 && <span className="w-14 text-right">RATE</span>}
        <span className={is58 ? 'w-14 text-right' : 'w-16 text-right'}>AMT</span>
      </div>

      {/* Line Items */}
      <div className="py-1.5 border-b border-dashed border-black/60 space-y-1.5">
        {bill.items.map((item, idx) => (
          <div key={`${item.productId}-${idx}`}>
            <div className="flex justify-between gap-1 items-start">
              <span className="flex-1 font-medium break-words pr-1">{item.name}</span>
              <span className="w-7 text-right shrink-0">{item.quantity}</span>
              {!is58 && (
                <span className="w-14 text-right shrink-0">
                  {formatNumberIN(item.unitPrice)}
                </span>
              )}
              <span className={`${is58 ? 'w-14' : 'w-16'} text-right font-semibold shrink-0`}>
                {formatNumberIN(item.lineTotal)}
              </span>
            </div>
            <div className="text-[9px] text-black/80 flex justify-between gap-1">
              <span>
                HSN {item.hsnCode} · GST {item.gstRate}%
                {is58 ? ` @${formatNumberIN(item.unitPrice, 0)}` : ''}
              </span>
              {item.discountPercent > 0 && <span>-{item.discountPercent}%</span>}
            </div>
          </div>
        ))}
      </div>

      {/* Totals */}
      <div className="py-2 border-b border-dashed border-black/60 space-y-0.5">
        <div className="flex justify-between">
          <span>Items: {bill.items.reduce((s, i) => s + i.quantity, 0)}</span>
          <span>Gross: {formatNumberIN(bill.subtotalGross)}</span>
        </div>
        {bill.totalDiscount > 0 && (
          <div className="flex justify-between">
            <span>Discount</span>
            <span>-{formatNumberIN(bill.totalDiscount)}</span>
          </div>
        )}
        <div className="flex justify-between">
          <span>Taxable Amt</span>
          <span>{formatNumberIN(bill.taxableTotal)}</span>
        </div>
        <div className="flex justify-between">
          <span>CGST</span>
          <span>{formatNumberIN(bill.cgstTotal)}</span>
        </div>
        <div className="flex justify-between">
          <span>SGST</span>
          <span>{formatNumberIN(bill.sgstTotal)}</span>
        </div>
        <div
          className={`flex justify-between font-bold pt-1.5 mt-1 border-t border-black/50 ${
            is58 ? 'text-[12px]' : 'text-[14px]'
          }`}
        >
          <span>NET TOTAL</span>
          <span>Rs.{formatNumberIN(bill.grandTotal)}</span>
        </div>
      </div>

      {/* GST Slab Summary */}
      <div className="py-2 border-b border-dashed border-black/60">
        <div className="font-bold text-[9.5px] mb-1">GST SUMMARY</div>
        <div className="flex justify-between text-[9px] font-semibold pb-0.5">
          <span className="w-10">SLAB</span>
          <span className="flex-1 text-right">TAXABLE</span>
          <span className="w-12 text-right">CGST</span>
          <span className="w-12 text-right">SGST</span>
        </div>
        {slabs.map((slab) => (
          <div key={slab.gstRate} className="flex justify-between text-[9px]">
            <span className="w-10">{slab.gstRate}%</span>
            <span className="flex-1 text-right">{formatNumberIN(slab.taxableValue)}</span>
            <span className="w-12 text-right">{formatNumberIN(slab.cgstAmount)}</span>
            <span className="w-12 text-right">{formatNumberIN(slab.sgstAmount)}</span>
          </div>
        ))}
      </div>

      {/* Footer */}
      <div className="pt-2.5 text-center space-y-1">
        <div className="text-[9.5px] leading-snug">{settings.footerNote}</div>
        <div className="text-[8.5px] tracking-wider pt-1">*** COMPUTER GENERATED BILL ***</div>
      </div>
    </div>
  );
}
