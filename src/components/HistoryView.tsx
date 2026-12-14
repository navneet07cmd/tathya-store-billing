import { useMemo, useState } from 'react';
import {
  Ban,
  Calendar,
  Check,
  Download,
  Printer,
  Search,
  X,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import type { BillStatus } from '../types';
import { downloadDigitalReceiptPng } from '../utils/digitalReceipt';
import {
  formatDisplayDateTime,
  formatINR,
  getDateKey,
} from '../utils/tax';

export function HistoryView() {
  const {
    bills,
    settings,
    openReceiptModal,
    updateBillDate,
    voidBill,
    pushToast,
  } = useStore();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | BillStatus>('all');
  const [dateFilter, setDateFilter] = useState('');
  const [editingBillId, setEditingBillId] = useState<string | null>(null);
  const [dateDraft, setDateDraft] = useState('');
  const [confirmVoidId, setConfirmVoidId] = useState<string | null>(null);

  const filteredBills = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...bills]
      .filter((bill) => {
        if (statusFilter !== 'all' && bill.status !== statusFilter) return false;
        if (dateFilter && getDateKey(bill.billDate) !== dateFilter) return false;
        if (!q) return true;
        return (
          bill.invoiceNumber.toLowerCase().includes(q) ||
          bill.customerName.toLowerCase().includes(q) ||
          bill.customerPhone.toLowerCase().includes(q) ||
          bill.items.some((item) => item.name.toLowerCase().includes(q))
        );
      })
      .sort((a, b) => b.billDate.localeCompare(a.billDate));
  }, [bills, search, statusFilter, dateFilter]);

  const startEditDate = (billId: string, currentDate: string) => {
    setEditingBillId(billId);
    setDateDraft(currentDate);
    setConfirmVoidId(null);
  };

  const saveEditDate = (billId: string) => {
    if (!dateDraft) return;
    updateBillDate(billId, dateDraft);
    setEditingBillId(null);
  };

  const totalShownRevenue = useMemo(
    () =>
      filteredBills
        .filter((b) => b.status === 'completed')
        .reduce((sum, b) => sum + b.grandTotal, 0),
    [filteredBills]
  );

  return (
    <div className="space-y-4">
      {/* Filter Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 flex-1">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search invoice #, customer, phone, or item..."
              className="w-full pl-10 pr-4 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/20 focus:border-[#1D4ED8]"
            />
          </div>

          <div className="flex items-center gap-2">
            <input
              type="date"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              aria-label="Filter by bill date"
              className="px-3 py-2 text-sm font-mono tabular-nums bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:border-[#1D4ED8]"
            />
            {dateFilter && (
              <button
                type="button"
                onClick={() => setDateFilter('')}
                className="text-xs font-medium text-slate-600 hover:text-slate-900 whitespace-nowrap"
              >
                All Dates
              </button>
            )}
          </div>
        </div>

        <div className="flex items-center justify-between lg:justify-end gap-4">
          <div className="inline-flex p-1 bg-slate-100 rounded-lg gap-1">
            {(['all', 'completed', 'voided'] as const).map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => setStatusFilter(status)}
                className={`px-3 py-1 text-xs font-medium rounded-md capitalize transition-colors whitespace-nowrap shrink-0 ${
                  statusFilter === status
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {status}
              </button>
            ))}
          </div>

          <div className="text-xs text-slate-500 hidden sm:block whitespace-nowrap">
            <span>{filteredBills.length} bills</span>
            <span className="mx-1.5" aria-hidden="true">·</span>
            <span className="font-mono tabular-nums font-semibold text-slate-900">
              {formatINR(totalShownRevenue)}
            </span>
          </div>
        </div>
      </div>

      {/* Invoices Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {filteredBills.length === 0 ? (
          <div className="p-12 text-center space-y-2">
            <p className="text-sm font-semibold text-slate-900">No invoices match your filter</p>
            <p className="text-xs text-slate-500">
              Bills generated from the POS counter will appear here with editable dates and thermal reprint support.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4 whitespace-nowrap">Invoice No.</th>
                  <th className="py-3 px-4 whitespace-nowrap">Bill Date &amp; Time</th>
                  <th className="py-3 px-4">Customer &amp; Items</th>
                  <th className="py-3 px-4 whitespace-nowrap">Mode</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">GST</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">Total (INR)</th>
                  <th className="py-3 px-4 whitespace-nowrap">Status</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredBills.map((bill) => {
                  const isEditingThisDate = editingBillId === bill.id;
                  const isConfirmingVoid = confirmVoidId === bill.id;

                  return (
                    <tr
                      key={bill.id}
                      className="hover:bg-slate-50/70 transition-colors"
                    >
                      <td className="py-3 px-4 font-mono tabular-nums font-semibold text-slate-900 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => openReceiptModal(bill.id)}
                          className="text-[#1D4ED8] hover:underline"
                        >
                          {bill.invoiceNumber}
                        </button>
                      </td>

                      {/* Inline Anytime Bill Date Cell */}
                      <td className="py-3 px-4 whitespace-nowrap">
                        {isEditingThisDate ? (
                          <div className="flex items-center gap-1.5">
                            <input
                              type="datetime-local"
                              value={dateDraft}
                              onChange={(e) => setDateDraft(e.target.value)}
                              className="px-2 py-1 text-xs font-mono tabular-nums border border-[#1D4ED8] rounded-md bg-white focus:outline-none"
                            />
                            <button
                              type="button"
                              onClick={() => saveEditDate(bill.id)}
                              className="p-1.5 rounded-md bg-[#1D4ED8] text-white hover:bg-[#1E40AF]"
                              aria-label="Save new bill date"
                            >
                              <Check className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingBillId(null)}
                              className="p-1.5 rounded-md border border-slate-300 text-slate-600 hover:bg-slate-100"
                              aria-label="Cancel date edit"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : (
                          <div className="flex items-center gap-2">
                            <span className="font-mono tabular-nums text-xs text-slate-700">
                              {formatDisplayDateTime(bill.billDate)}
                            </span>
                            <button
                              type="button"
                              onClick={() => startEditDate(bill.id, bill.billDate)}
                              className="inline-flex items-center gap-1 text-xs font-medium text-[#1D4ED8] hover:underline whitespace-nowrap"
                              title="Change bill date anytime"
                            >
                              <Calendar className="w-3 h-3" />
                              Edit
                            </button>
                          </div>
                        )}
                      </td>

                      <td className="py-3 px-4 min-w-[200px]">
                        <div className="font-medium text-slate-900 truncate max-w-[260px]">
                          {bill.customerName}
                        </div>
                        <div className="text-xs text-slate-500 truncate max-w-[260px]">
                          {bill.items.reduce((s, i) => s + i.quantity, 0)} items
                          {bill.customerPhone ? ` · ${bill.customerPhone}` : ''}
                        </div>
                      </td>

                      <td className="py-3 px-4 text-xs text-slate-600 whitespace-nowrap">
                        {bill.paymentMethod}
                      </td>

                      <td className="py-3 px-4 text-right font-mono tabular-nums text-xs text-slate-600 whitespace-nowrap">
                        {formatINR(bill.totalTax)}
                      </td>

                      <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-slate-900 whitespace-nowrap">
                        {formatINR(bill.grandTotal)}
                      </td>

                      <td className="py-3 px-4 whitespace-nowrap">
                        <span
                          className={`text-xs font-semibold ${
                            bill.status === 'voided'
                              ? 'text-red-700'
                              : 'text-emerald-700'
                          }`}
                        >
                          {bill.status === 'voided' ? 'Voided' : 'Completed'}
                        </span>
                      </td>

                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        {isConfirmingVoid ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                voidBill(bill.id);
                                setConfirmVoidId(null);
                              }}
                              className="px-2.5 py-1 rounded-md bg-red-600 text-white text-xs font-medium hover:bg-red-700"
                            >
                              Confirm Void
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmVoidId(null)}
                              className="px-2 py-1 rounded-md border border-slate-300 text-slate-600 text-xs hover:bg-slate-100"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openReceiptModal(bill.id)}
                              className="p-2 rounded-lg text-slate-600 hover:text-[#1D4ED8] hover:bg-slate-100 transition-colors"
                              title="Preview & Print Thermal Receipt"
                              aria-label={`Print receipt ${bill.invoiceNumber}`}
                            >
                              <Printer className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                downloadDigitalReceiptPng(bill, settings);
                                pushToast(`Saved ${bill.invoiceNumber}.png`, 'success');
                              }}
                              className="p-2 rounded-lg text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-colors"
                              title="Download Digital Receipt PNG"
                              aria-label={`Download digital receipt ${bill.invoiceNumber}`}
                            >
                              <Download className="w-4 h-4" />
                            </button>
                            {bill.status === 'completed' && (
                              <button
                                type="button"
                                onClick={() => setConfirmVoidId(bill.id)}
                                className="p-2 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors"
                                title="Void bill and restore stock"
                                aria-label={`Void ${bill.invoiceNumber}`}
                              >
                                <Ban className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
