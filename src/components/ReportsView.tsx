import { useMemo, useState } from 'react';
import { Download } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import type { PaymentMethod } from '../types';
import { downloadCsvFile } from '../utils/digitalReceipt';
import {
  aggregateSlabsFromBills,
  formatDisplayDate,
  formatINR,
  formatNumberIN,
  getDateKey,
  round2,
  toLocalDateKey,
} from '../utils/tax';

type RangePreset = 'today' | 'yesterday' | '7d' | '30d' | 'all' | 'custom';

function offsetDateKey(daysAgo: number): string {
  const dt = new Date();
  dt.setDate(dt.getDate() - daysAgo);
  return toLocalDateKey(dt);
}

export function ReportsView() {
  const { bills, pushToast } = useStore();

  const [preset, setPreset] = useState<RangePreset>('7d');
  const [customStart, setCustomStart] = useState<string>(() => offsetDateKey(6));
  const [customEnd, setCustomEnd] = useState<string>(() => offsetDateKey(0));
  const [hoveredDay, setHoveredDay] = useState<string | null>(null);

  const { startKey, endKey } = useMemo(() => {
    const today = offsetDateKey(0);
    if (preset === 'today') return { startKey: today, endKey: today };
    if (preset === 'yesterday') {
      const y = offsetDateKey(1);
      return { startKey: y, endKey: y };
    }
    if (preset === '7d') return { startKey: offsetDateKey(6), endKey: today };
    if (preset === '30d') return { startKey: offsetDateKey(29), endKey: today };
    if (preset === 'custom') {
      const s = customStart || today;
      const e = customEnd || today;
      return s <= e ? { startKey: s, endKey: e } : { startKey: e, endKey: s };
    }
    return { startKey: '', endKey: '' };
  }, [preset, customStart, customEnd]);

  const activeBills = useMemo(() => {
    return bills.filter((bill) => {
      if (bill.status !== 'completed') return false;
      if (preset === 'all') return true;
      const key = getDateKey(bill.billDate);
      return key >= startKey && key <= endKey;
    });
  }, [bills, preset, startKey, endKey]);

  const kpis = useMemo(() => {
    let revenue = 0;
    let totalTax = 0;
    let totalCgst = 0;
    let totalSgst = 0;
    let totalDiscount = 0;
    let itemsSold = 0;

    for (const bill of activeBills) {
      revenue = round2(revenue + bill.grandTotal);
      totalTax = round2(totalTax + bill.totalTax);
      totalCgst = round2(totalCgst + bill.cgstTotal);
      totalSgst = round2(totalSgst + bill.sgstTotal);
      totalDiscount = round2(totalDiscount + bill.totalDiscount);
      itemsSold += bill.items.reduce((sum, i) => sum + i.quantity, 0);
    }

    const billCount = activeBills.length;
    const avgBill = billCount > 0 ? round2(revenue / billCount) : 0;

    return {
      revenue,
      totalTax,
      totalCgst,
      totalSgst,
      totalDiscount,
      itemsSold,
      billCount,
      avgBill,
    };
  }, [activeBills]);

  // Daily breakdown series
  const dailySeries = useMemo(() => {
    const map = new Map<
      string,
      { dateKey: string; revenue: number; tax: number; bills: number; items: number }
    >();

    // Populate empty days for 7d or short custom ranges so trend continuity is clear
    if (preset === '7d') {
      for (let i = 6; i >= 0; i--) {
        const key = offsetDateKey(i);
        map.set(key, { dateKey: key, revenue: 0, tax: 0, bills: 0, items: 0 });
      }
    }

    for (const bill of activeBills) {
      const key = getDateKey(bill.billDate);
      const existing = map.get(key) || {
        dateKey: key,
        revenue: 0,
        tax: 0,
        bills: 0,
        items: 0,
      };
      existing.revenue = round2(existing.revenue + bill.grandTotal);
      existing.tax = round2(existing.tax + bill.totalTax);
      existing.bills += 1;
      existing.items += bill.items.reduce((s, i) => s + i.quantity, 0);
      map.set(key, existing);
    }

    return Array.from(map.values()).sort((a, b) => a.dateKey.localeCompare(b.dateKey));
  }, [activeBills, preset]);

  const maxDayRevenue = useMemo(
    () => Math.max(100, ...dailySeries.map((d) => d.revenue)),
    [dailySeries]
  );

  // GST Slab summary
  const gstSlabs = useMemo(() => aggregateSlabsFromBills(activeBills), [activeBills]);

  // Payment breakdown
  const paymentBreakdown = useMemo(() => {
    const modes: PaymentMethod[] = ['Cash', 'UPI', 'Card'];
    return modes.map((mode) => {
      const matching = activeBills.filter((b) => b.paymentMethod === mode);
      const amount = round2(matching.reduce((s, b) => s + b.grandTotal, 0));
      const share = kpis.revenue > 0 ? Math.round((amount / kpis.revenue) * 100) : 0;
      return { mode, count: matching.length, amount, share };
    });
  }, [activeBills, kpis.revenue]);

  // Top-selling products
  const topProducts = useMemo(() => {
    const map = new Map<
      string,
      { name: string; sku: string; category: string; qty: number; revenue: number }
    >();
    for (const bill of activeBills) {
      for (const item of bill.items) {
        const key = item.productId;
        const existing = map.get(key);
        if (existing) {
          existing.qty += item.quantity;
          existing.revenue = round2(existing.revenue + item.lineTotal);
        } else {
          map.set(key, {
            name: item.name,
            sku: item.sku,
            category: item.category,
            qty: item.quantity,
            revenue: item.lineTotal,
          });
        }
      }
    }
    return Array.from(map.values())
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 8);
  }, [activeBills]);

  const handleExportDailyCsv = () => {
    const headers = [
      'Date',
      'Completed Bills',
      'Items Sold',
      'Total GST (INR)',
      'Net Sales (INR)',
    ];
    const rows = dailySeries.map((d) => [
      d.dateKey,
      d.bills,
      d.items,
      d.tax,
      d.revenue,
    ]);
    downloadCsvFile(
      `tathya-store-daily-sales-${preset}.csv`,
      headers,
      rows
    );
    pushToast('Daily sales report exported to CSV.', 'success');
  };

  const handleExportGstCsv = () => {
    const headers = [
      'GST Slab (%)',
      'Taxable Value (INR)',
      'CGST (INR)',
      'SGST (INR)',
      'Total GST (INR)',
    ];
    const rows = gstSlabs.map((s) => [
      `${s.gstRate}%`,
      s.taxableValue,
      s.cgstAmount,
      s.sgstAmount,
      s.totalTax,
    ]);
    downloadCsvFile(
      `tathya-store-gst-summary-${preset}.csv`,
      headers,
      rows
    );
    pushToast('GST slab summary exported to CSV.', 'success');
  };

  const activeHoverData = dailySeries.find((d) => d.dateKey === hoveredDay) || null;

  return (
    <div className="space-y-5">
      {/* Range Selector & Export Controls */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex flex-wrap p-1 bg-slate-100 rounded-lg gap-1">
            {(
              [
                { key: 'today', label: 'Today' },
                { key: 'yesterday', label: 'Yesterday' },
                { key: '7d', label: 'Last 7 Days' },
                { key: '30d', label: 'Last 30 Days' },
                { key: 'all', label: 'All Time' },
                { key: 'custom', label: 'Custom Range' },
              ] as const
            ).map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => setPreset(item.key)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  preset === item.key
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          {preset === 'custom' && (
            <div className="flex items-center gap-2">
              <input
                type="date"
                value={customStart}
                onChange={(e) => setCustomStart(e.target.value)}
                aria-label="Start date"
                className="px-2.5 py-1.5 text-xs font-mono tabular-nums border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-[#1D4ED8]"
              />
              <span className="text-xs text-slate-400">to</span>
              <input
                type="date"
                value={customEnd}
                onChange={(e) => setCustomEnd(e.target.value)}
                aria-label="End date"
                className="px-2.5 py-1.5 text-xs font-mono tabular-nums border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-[#1D4ED8]"
              />
            </div>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleExportGstCsv}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 transition-colors whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            GST CSV
          </button>
          <button
            type="button"
            onClick={handleExportDailyCsv}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-semibold transition-colors whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Sales CSV
          </button>
        </div>
      </div>

      {/* 4-Column KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs font-medium text-slate-500">Total Revenue</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">
            {formatINR(kpis.revenue)}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            {kpis.itemsSold} items billed
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs font-medium text-slate-500">Completed Bills</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">
            {kpis.billCount}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            Excludes voided invoices
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs font-medium text-slate-500">Total GST Collected</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-[#1D4ED8] mt-1">
            {formatINR(kpis.totalTax)}
          </div>
          <div className="text-xs font-mono tabular-nums text-slate-500 mt-1">
            CGST {formatINR(kpis.totalCgst, false)} · SGST {formatINR(kpis.totalSgst, false)}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs font-medium text-slate-500">Average Bill Value</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">
            {formatINR(kpis.avgBill)}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            Discounts given: {formatINR(kpis.totalDiscount, false)}
          </div>
        </div>
      </div>

      {/* Main Analytics Grid: Daily Revenue Chart + Payment Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Daily Revenue Bar Chart */}
        <section className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-5">
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Daily Revenue &amp; GST Trend
              </h2>
              <p className="text-xs text-slate-500">
                Grouped by invoice Bill Date (recalculates live when bill dates are edited)
              </p>
            </div>
            {activeHoverData ? (
              <div className="text-xs font-mono tabular-nums text-slate-700 bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5">
                <span className="font-semibold text-slate-900">
                  {formatDisplayDate(activeHoverData.dateKey)}
                </span>
                {' · '}
                {formatINR(activeHoverData.revenue)} ({activeHoverData.bills} bills · GST{' '}
                {formatINR(activeHoverData.tax)})
              </div>
            ) : (
              <div className="text-xs text-slate-500">Hover any bar for daily breakdown</div>
            )}
          </div>

          {dailySeries.length === 0 ? (
            <div className="h-56 flex items-center justify-center text-xs text-slate-500">
              No completed bills recorded in this date range.
            </div>
          ) : (
            <div className="w-full overflow-x-auto">
              <div className="min-w-[460px] h-60 flex items-end gap-2 pt-6 pb-2 border-b border-slate-200">
                {dailySeries.map((day) => {
                  const pct = Math.max(
                    day.revenue > 0 ? 6 : 1,
                    Math.round((day.revenue / maxDayRevenue) * 100)
                  );
                  const taxPct =
                    day.revenue > 0
                      ? Math.min(100, Math.round((day.tax / day.revenue) * 100))
                      : 0;
                  const isHovered = hoveredDay === day.dateKey;

                  return (
                    <div
                      key={day.dateKey}
                      onMouseEnter={() => setHoveredDay(day.dateKey)}
                      onMouseLeave={() => setHoveredDay(null)}
                      className="flex-1 flex flex-col items-center h-full justify-end group cursor-pointer"
                    >
                      <div className="text-[11px] font-mono tabular-nums text-slate-600 mb-1.5 opacity-90">
                        {day.revenue > 0 ? `₹${formatNumberIN(day.revenue, 0)}` : '—'}
                      </div>
                      <div className="w-full max-w-[46px] flex-1 flex items-end justify-center">
                        <div
                          style={{ height: `${pct}%` }}
                          className={`w-full rounded-t-md relative overflow-hidden transition-colors ${
                            day.revenue === 0
                              ? 'bg-slate-200'
                              : isHovered
                              ? 'bg-[#1E40AF]'
                              : 'bg-[#1D4ED8]'
                          }`}
                        >
                          {day.tax > 0 && (
                            <div
                              style={{ height: `${taxPct}%` }}
                              className="absolute bottom-0 inset-x-0 bg-sky-300/60"
                              title={`GST Portion: ${formatINR(day.tax)}`}
                            />
                          )}
                        </div>
                      </div>
                      <div className="text-[11px] font-mono tabular-nums text-slate-500 mt-2 whitespace-nowrap">
                        {day.dateKey.slice(5)}
                      </div>
                    </div>
                  );
                })}
              </div>
              <div className="flex items-center gap-4 mt-3 text-xs text-slate-500">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-xs bg-[#1D4ED8]" />
                  Net Sales Revenue
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-xs bg-sky-300" />
                  GST Tax Component
                </span>
              </div>
            </div>
          )}
        </section>

        {/* Payment Method Breakdown */}
        <section className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div>
            <h2 className="text-sm font-bold text-slate-900">Payment Mode Split</h2>
            <p className="text-xs text-slate-500">
              Counter collection by settlement method
            </p>
          </div>

          <div className="space-y-4 pt-1">
            {paymentBreakdown.map((item) => (
              <div key={item.mode} className="space-y-1.5">
                <div className="flex items-baseline justify-between text-xs">
                  <span className="font-semibold text-slate-800">
                    {item.mode}{' '}
                    <span className="font-normal text-slate-500">
                      ({item.count} {item.count === 1 ? 'bill' : 'bills'})
                    </span>
                  </span>
                  <span className="font-mono tabular-nums font-semibold text-slate-900">
                    {formatINR(item.amount)} · {item.share}%
                  </span>
                </div>
                <div className="h-2 w-full bg-slate-100 rounded-full overflow-hidden">
                  <div
                    style={{ width: `${item.share}%` }}
                    className={`h-full rounded-full ${
                      item.mode === 'UPI'
                        ? 'bg-[#1D4ED8]'
                        : item.mode === 'Cash'
                        ? 'bg-emerald-600'
                        : 'bg-slate-700'
                    }`}
                  />
                </div>
              </div>
            ))}
          </div>

          <div className="pt-4 border-t border-slate-200 text-xs text-slate-500 space-y-1">
            <div className="flex justify-between">
              <span>Net Collected</span>
              <span className="font-mono tabular-nums font-semibold text-slate-900">
                {formatINR(kpis.revenue)}
              </span>
            </div>
            <div className="flex justify-between">
              <span>Total Discounts Applied</span>
              <span className="font-mono tabular-nums text-slate-700">
                {formatINR(kpis.totalDiscount)}
              </span>
            </div>
          </div>
        </section>
      </div>

      {/* GST Tax Summary & Top-Selling Products */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* GST Slab Filing Table */}
        <section className="lg:col-span-6 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200">
            <h2 className="text-sm font-bold text-slate-900">GST Tax Summary by Slab</h2>
            <p className="text-xs text-slate-500">
              Ready-to-reconcile CGST and SGST totals across tax rates
            </p>
          </div>
          {gstSlabs.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              No taxable sales recorded in this period.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold text-slate-600">
                    <th className="py-2.5 px-4">GST Slab</th>
                    <th className="py-2.5 px-4 text-right">Taxable Value</th>
                    <th className="py-2.5 px-4 text-right">CGST</th>
                    <th className="py-2.5 px-4 text-right">SGST</th>
                    <th className="py-2.5 px-4 text-right">Total Tax</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs font-mono tabular-nums">
                  {gstSlabs.map((slab) => (
                    <tr key={slab.gstRate}>
                      <td className="py-2.5 px-4 font-semibold text-slate-900">
                        {slab.gstRate}% GST
                      </td>
                      <td className="py-2.5 px-4 text-right text-slate-700">
                        {formatINR(slab.taxableValue)}
                      </td>
                      <td className="py-2.5 px-4 text-right text-slate-700">
                        {formatINR(slab.cgstAmount)}
                      </td>
                      <td className="py-2.5 px-4 text-right text-slate-700">
                        {formatINR(slab.sgstAmount)}
                      </td>
                      <td className="py-2.5 px-4 text-right font-semibold text-slate-900">
                        {formatINR(slab.totalTax)}
                      </td>
                    </tr>
                  ))}
                  <tr className="bg-slate-50 font-bold text-slate-900 border-t border-slate-200">
                    <td className="py-3 px-4">Total</td>
                    <td className="py-3 px-4 text-right">
                      {formatINR(
                        gstSlabs.reduce((s, x) => round2(s + x.taxableValue), 0)
                      )}
                    </td>
                    <td className="py-3 px-4 text-right">{formatINR(kpis.totalCgst)}</td>
                    <td className="py-3 px-4 text-right">{formatINR(kpis.totalSgst)}</td>
                    <td className="py-3 px-4 text-right text-[#1D4ED8]">
                      {formatINR(kpis.totalTax)}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Top Selling Items */}
        <section className="lg:col-span-6 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200">
            <h2 className="text-sm font-bold text-slate-900">
              Top-Selling Gifts &amp; Toys
            </h2>
            <p className="text-xs text-slate-500">
              Ranked by net revenue in the selected date range
            </p>
          </div>
          {topProducts.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              No product sales recorded in this period.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold text-slate-600">
                    <th className="py-2.5 px-4">Item</th>
                    <th className="py-2.5 px-4 text-right whitespace-nowrap">Qty Sold</th>
                    <th className="py-2.5 px-4 text-right whitespace-nowrap">Revenue</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {topProducts.map((prod) => (
                    <tr key={prod.sku}>
                      <td className="py-2.5 px-4">
                        <div className="font-medium text-slate-900">{prod.name}</div>
                        <div className="text-[11px] text-slate-500">
                          <span className="font-mono">{prod.sku}</span> · {prod.category}
                        </div>
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums font-medium text-slate-700">
                        {prod.qty}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold text-slate-900">
                        {formatINR(prod.revenue)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      {/* Day-by-Day Sales Ledger */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h2 className="text-sm font-bold text-slate-900">Daily Business Ledger</h2>
          <p className="text-xs text-slate-500">
            Day-wise sales, items sold, and GST totals for accounting reconciliation
          </p>
        </div>
        {dailySeries.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">
            No daily records available for this selection.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold text-slate-600">
                  <th className="py-2.5 px-4">Business Date</th>
                  <th className="py-2.5 px-4 text-right">Bills</th>
                  <th className="py-2.5 px-4 text-right">Items Sold</th>
                  <th className="py-2.5 px-4 text-right">GST Collected</th>
                  <th className="py-2.5 px-4 text-right">Net Revenue</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs font-mono tabular-nums">
                {[...dailySeries].reverse().map((day) => (
                  <tr key={day.dateKey} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-4 font-sans font-medium text-slate-900">
                      {formatDisplayDate(day.dateKey)}
                    </td>
                    <td className="py-2.5 px-4 text-right text-slate-700">{day.bills}</td>
                    <td className="py-2.5 px-4 text-right text-slate-700">{day.items}</td>
                    <td className="py-2.5 px-4 text-right text-slate-700">
                      {formatINR(day.tax)}
                    </td>
                    <td className="py-2.5 px-4 text-right font-semibold text-slate-900">
                      {formatINR(day.revenue)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
