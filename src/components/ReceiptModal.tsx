import { useEffect, useState } from 'react';
import {
  Ban,
  Calendar,
  Check,
  Copy,
  Download,
  MessageSquare,
  Printer,
  X,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import type { PaperWidth } from '../types';
import {
  buildDigitalReceiptText,
  downloadDigitalReceiptPng,
} from '../utils/digitalReceipt';
import { formatDisplayDateTime, formatINR } from '../utils/tax';
import { A4Invoice } from './A4Invoice';
import { ThermalReceipt } from './ThermalReceipt';

export function ReceiptModal() {
  const {
    activeReceiptBill,
    closeReceiptModal,
    settings,
    printPaperWidth,
    setPrintPaperWidth,
    triggerThermalPrint,
    updateBillDate,
    voidBill,
    pushToast,
  } = useStore();

  const [editingDate, setEditingDate] = useState(false);
  const [dateDraft, setDateDraft] = useState('');
  const [copied, setCopied] = useState(false);
  const [confirmVoid, setConfirmVoid] = useState(false);

  useEffect(() => {
    if (activeReceiptBill) {
      setDateDraft(activeReceiptBill.billDate);
      setEditingDate(false);
      setConfirmVoid(false);
      setCopied(false);
    }
  }, [activeReceiptBill]);

  if (!activeReceiptBill) return null;

  const bill = activeReceiptBill;

  const handleSaveDate = () => {
    if (!dateDraft) return;
    updateBillDate(bill.id, dateDraft);
    setEditingDate(false);
  };

  const handleCopyText = async () => {
    const text = buildDigitalReceiptText(bill, settings);
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      pushToast('Digital receipt copied to clipboard.', 'success');
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      pushToast('Clipboard access blocked. Try downloading the PNG receipt.', 'error');
    }
  };

  const handleDownloadPng = () => {
    downloadDigitalReceiptPng(bill, settings);
    pushToast(`Digital receipt saved (${bill.invoiceNumber}.png).`, 'success');
  };

  const handleVoid = () => {
    voidBill(bill.id);
    setConfirmVoid(false);
  };

  const whatsappHref = (() => {
    const digits = (bill.customerPhone || '').replace(/\D/g, '');
    const phone = digits.length === 10 ? `91${digits}` : digits;
    const text = encodeURIComponent(buildDigitalReceiptText(bill, settings));
    return phone ? `https://wa.me/${phone}?text=${text}` : `https://wa.me/?text=${text}`;
  })();

  const paperOptions: Array<{ value: PaperWidth; label: string }> = [
    { value: '80mm', label: '80mm Roll' },
    { value: '58mm', label: '58mm Roll' },
    { value: 'A4', label: 'A4 Sheet' },
  ];
  const isA4 = printPaperWidth === 'A4';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`Receipt ${bill.invoiceNumber}`}
    >
      <div
        className={`bg-white border border-slate-200 rounded-xl shadow-xl w-full ${
          isA4 ? 'max-w-6xl' : 'max-w-4xl'
        } max-h-[92vh] flex flex-col overflow-hidden transition-all`}
      >
        {/* Modal Header */}
        <div className="flex items-center justify-between gap-4 px-6 py-4 border-b border-slate-200 shrink-0">
          <div className="min-w-0">
            <div className="flex items-center gap-3">
              <h2 className="text-base font-bold text-slate-900 truncate">
                Invoice {bill.invoiceNumber}
              </h2>
              <span
                className={`text-xs font-semibold ${
                  bill.status === 'voided' ? 'text-red-700' : 'text-emerald-700'
                }`}
              >
                {bill.status === 'voided' ? 'Voided · Stock Restored' : 'Completed'}
              </span>
            </div>
            <div className="text-xs text-slate-500 mt-0.5 flex flex-wrap items-center gap-1.5">
              <span>{formatDisplayDateTime(bill.billDate)}</span>
              <span aria-hidden="true">·</span>
              <span>{bill.customerName}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums font-medium text-slate-700">
                {formatINR(bill.grandTotal)}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={closeReceiptModal}
            className="p-2 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors shrink-0"
            aria-label="Close receipt preview"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body Split: Live Bill Preview on Left, Print/Digital/Date Controls on Right */}
        <div className="flex-1 overflow-y-auto grid grid-cols-1 lg:grid-cols-12">
          {/* Left: Live Bill Preview (Thermal Roll or A4 Sheet) */}
          <div
            className={`${
              isA4 ? 'lg:col-span-8' : 'lg:col-span-7'
            } bg-slate-100/90 p-5 sm:p-6 flex flex-col items-center justify-start border-b lg:border-b-0 lg:border-r border-slate-200`}
          >
            <div className="w-full flex flex-wrap items-center justify-between gap-2 mb-4">
              <span className="text-xs font-medium text-slate-600">
                {isA4 ? 'A4 Invoice Preview' : 'Thermal Paper Preview'}
              </span>
              <div className="inline-flex items-center p-1 bg-slate-200/80 rounded-lg gap-1">
                {paperOptions.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setPrintPaperWidth(opt.value)}
                    className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                      printPaperWidth === opt.value
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div
              className={`bg-white border border-slate-300 shadow-sm overflow-x-auto ${
                isA4 ? 'w-full' : 'max-w-full'
              }`}
            >
              {isA4 ? (
                <A4Invoice bill={bill} settings={settings} />
              ) : (
                <ThermalReceipt
                  bill={bill}
                  settings={settings}
                  paperWidth={printPaperWidth}
                />
              )}
            </div>
          </div>

          {/* Right: Actions & Anytime Bill Date Editor */}
          <div
            className={`${
              isA4 ? 'lg:col-span-4' : 'lg:col-span-5'
            } p-6 flex flex-col justify-between gap-6 bg-white`}
          >
            <div className="space-y-6">
              {/* Primary Print Output */}
              <div className="space-y-2.5">
                <h3 className="text-sm font-semibold text-slate-900">
                  {isA4 ? 'A4 Sheet Printer Output' : 'Thermal Printer Output'}
                </h3>
                <p className="text-xs text-slate-500 leading-relaxed">
                  {isA4
                    ? 'Clean minimal A4 GST tax invoice formatted for standard office laser or inkjet printers.'
                    : `Formatted for ${printPaperWidth} thermal rolls with clean monospace columns and GST slab totals.`}
                </p>
                <button
                  type="button"
                  onClick={() => triggerThermalPrint(bill, printPaperWidth)}
                  className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-sm font-medium transition-colors whitespace-nowrap"
                >
                  <Printer className="w-4 h-4" />
                  {isA4 ? 'Print A4 Tax Invoice' : `Print ${printPaperWidth} Thermal Bill`}
                </button>
              </div>

              <div className="border-t border-slate-200 pt-5 space-y-2.5">
                <h3 className="text-sm font-semibold text-slate-900">
                  Digital Receipt
                </h3>
                <div className="grid grid-cols-1 gap-2">
                  <button
                    type="button"
                    onClick={handleDownloadPng}
                    className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-sm font-medium transition-colors whitespace-nowrap"
                  >
                    <Download className="w-4 h-4 text-slate-600" />
                    Download Digital Receipt (PNG)
                  </button>

                  <button
                    type="button"
                    onClick={handleCopyText}
                    className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-sm font-medium transition-colors whitespace-nowrap"
                  >
                    {copied ? (
                      <>
                        <Check className="w-4 h-4 text-emerald-600" />
                        Copied Receipt Text
                      </>
                    ) : (
                      <>
                        <Copy className="w-4 h-4 text-slate-600" />
                        Copy Digital Receipt Text
                      </>
                    )}
                  </button>

                  <a
                    href={whatsappHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-sm font-medium transition-colors whitespace-nowrap"
                  >
                    <MessageSquare className="w-4 h-4 text-emerald-700" />
                    Share via WhatsApp
                  </a>
                </div>
              </div>

              {/* Anytime Bill Date Editor */}
              <div className="border-t border-slate-200 pt-5 space-y-2.5">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-slate-900">
                    Bill Date &amp; Time
                  </h3>
                  {!editingDate && (
                    <button
                      type="button"
                      onClick={() => setEditingDate(true)}
                      className="text-xs font-medium text-[#1D4ED8] hover:underline whitespace-nowrap"
                    >
                      Change Date
                    </button>
                  )}
                </div>

                {editingDate ? (
                  <div className="space-y-2.5">
                    <input
                      type="datetime-local"
                      value={dateDraft}
                      onChange={(e) => setDateDraft(e.target.value)}
                      className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/25 focus:border-[#1D4ED8]"
                    />
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleSaveDate}
                        className="flex-1 px-3 py-2 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-medium transition-colors whitespace-nowrap"
                      >
                        Save New Date
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setDateDraft(bill.billDate);
                          setEditingDate(false);
                        }}
                        className="px-3 py-2 rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50 text-xs font-medium transition-colors whitespace-nowrap"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center gap-2 text-sm font-mono tabular-nums text-slate-700">
                    <Calendar className="w-4 h-4 text-slate-400 shrink-0" />
                    <span>{formatDisplayDateTime(bill.billDate)}</span>
                  </div>
                )}
                <p className="text-xs text-slate-500">
                  Updating the bill date automatically moves this invoice in daily sales reports.
                </p>
              </div>
            </div>

            {/* Void Bill Section */}
            {bill.status === 'completed' && (
              <div className="border-t border-slate-200 pt-4">
                {confirmVoid ? (
                  <div className="space-y-2">
                    <p className="text-xs text-red-700 font-medium">
                      Void this bill and restore all item quantities back to inventory?
                    </p>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleVoid}
                        className="flex-1 px-3 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-medium transition-colors whitespace-nowrap"
                      >
                        Confirm Void &amp; Restore Stock
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmVoid(false)}
                        className="px-3 py-2 rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50 text-xs font-medium transition-colors whitespace-nowrap"
                      >
                        Keep Bill
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmVoid(true)}
                    className="w-full flex items-center justify-center gap-2 px-4 py-2 rounded-lg border border-red-200 text-red-700 hover:bg-red-50 text-xs font-medium transition-colors whitespace-nowrap"
                  >
                    <Ban className="w-3.5 h-3.5" />
                    Void Bill &amp; Restore Stock
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
