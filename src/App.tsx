import React, { useMemo, useState } from 'react';
import {
  BarChart3,
  Menu,
  Package,
  Receipt,
  Settings,
  ShoppingCart,
  X,
} from 'lucide-react';
import { A4Invoice } from './components/A4Invoice';
import { HistoryView } from './components/HistoryView';
import { InventoryView } from './components/InventoryView';
import { PosView } from './components/PosView';
import { ReceiptModal } from './components/ReceiptModal';
import { ReportsView } from './components/ReportsView';
import { SettingsView } from './components/SettingsView';
import { ThermalReceipt } from './components/ThermalReceipt';
import { StoreProvider, useStore } from './context/StoreContext';
import type { AppView } from './types';
import { formatINR, getDateKey, toLocalDateKey } from './utils/tax';

const NAV_ITEMS: Array<{
  id: AppView;
  label: string;
  title: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'pos', label: 'Billing POS', title: 'Billing Counter', icon: ShoppingCart },
  { id: 'history', label: 'Bill History', title: 'Invoices & Bill Dates', icon: Receipt },
  { id: 'inventory', label: 'Inventory', title: 'Inventory Management', icon: Package },
  { id: 'reports', label: 'Sales Reports', title: 'Daily Business Analytics', icon: BarChart3 },
  { id: 'settings', label: 'Store Settings', title: 'Store & Printer Settings', icon: Settings },
];

function WorkspaceShell() {
  const {
    products,
    bills,
    settings,
    toasts,
    dismissToast,
    printingBill,
    printPaperWidth,
  } = useStore();

  const [activeView, setActiveView] = useState<AppView>('pos');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const todayKey = toLocalDateKey(new Date());

  const todayStats = useMemo(() => {
    const todayBills = bills.filter(
      (b) => b.status === 'completed' && getDateKey(b.billDate) === todayKey
    );
    const revenue = todayBills.reduce((sum, b) => sum + b.grandTotal, 0);
    const lowStockCount = products.filter(
      (p) => p.stock <= p.lowStockThreshold
    ).length;
    return {
      todayCount: todayBills.length,
      todayRevenue: revenue,
      lowStockCount,
    };
  }, [bills, products, todayKey]);

  const currentNav = NAV_ITEMS.find((n) => n.id === activeView) || NAV_ITEMS[0];

  const handleNavClick = (view: AppView) => {
    setActiveView(view);
    setMobileNavOpen(false);
  };

  return (
    <>
      <div id="app-shell-root" className="min-h-screen flex bg-[#F8FAFC] text-[#0F172A]">
        {/* Mobile Sidebar Backdrop */}
        {mobileNavOpen && (
          <div
            className="fixed inset-0 z-40 bg-slate-950/40 lg:hidden"
            onClick={() => setMobileNavOpen(false)}
          />
        )}

        {/* Fixed 240px Left Sidebar */}
        <aside
          className={`fixed lg:sticky top-0 left-0 z-40 h-screen w-[240px] shrink-0 bg-white border-r border-slate-200 flex flex-col justify-between transition-transform duration-200 lg:translate-x-0 ${
            mobileNavOpen ? 'translate-x-0' : '-translate-x-full'
          }`}
        >
          <div>
            {/* Brand Wordmark */}
            <div className="h-14 px-5 flex items-center justify-between border-b border-slate-200">
              <button
                type="button"
                onClick={() => handleNavClick('pos')}
                className="text-base font-extrabold tracking-tight text-slate-900 whitespace-nowrap truncate text-left"
              >
                {settings.storeName}
              </button>
              <button
                type="button"
                onClick={() => setMobileNavOpen(false)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 lg:hidden"
                aria-label="Close navigation"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Navigation List */}
            <nav className="p-3 space-y-1" aria-label="Primary Workspace">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeView === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleNavClick(item.id)}
                    className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-[#1D4ED8]/10 text-[#1D4ED8] font-semibold'
                        : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/80'
                    }`}
                  >
                    <span className="flex items-center gap-3 min-w-0">
                      <Icon
                        className={`w-4 h-4 shrink-0 ${
                          active ? 'text-[#1D4ED8]' : 'text-slate-400'
                        }`}
                      />
                      <span className="truncate">{item.label}</span>
                    </span>
                    {item.id === 'inventory' && todayStats.lowStockCount > 0 && (
                      <span className="text-xs font-mono tabular-nums font-semibold text-amber-700">
                        {todayStats.lowStockCount}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
          </div>

          {/* Quiet Store Today Summary */}
          <div className="p-4 border-t border-slate-200 space-y-2.5 text-xs">
            <div className="font-semibold text-slate-800">Today&apos;s Counter</div>
            <div className="flex items-center justify-between text-slate-600">
              <span>Sales</span>
              <span className="font-mono tabular-nums font-semibold text-slate-900">
                {formatINR(todayStats.todayRevenue, false)}
              </span>
            </div>
            <div className="flex items-center justify-between text-slate-600">
              <span>Bills</span>
              <span className="font-mono tabular-nums text-slate-900">
                {todayStats.todayCount}
              </span>
            </div>
            <div className="flex items-center justify-between text-slate-600">
              <span>Print Format</span>
              <span className="font-mono tabular-nums text-slate-900">
                {settings.defaultPaperWidth}
              </span>
            </div>
          </div>
        </aside>

        {/* Main Workspace Area */}
        <div className="flex-1 min-w-0 flex flex-col">
          {/* Clean Top Bar */}
          <header className="h-14 sticky top-0 z-30 bg-white/95 backdrop-blur-xs border-b border-slate-200 px-4 lg:px-6 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileNavOpen(true)}
                className="p-2 -ml-2 rounded-lg text-slate-600 hover:bg-slate-100 lg:hidden"
                aria-label="Open menu"
              >
                <Menu className="w-5 h-5" />
              </button>
              <div className="flex items-center gap-2 text-sm min-w-0">
                <span className="text-slate-400 hidden sm:inline whitespace-nowrap">
                  {settings.storeName}
                </span>
                <span className="text-slate-300 hidden sm:inline" aria-hidden="true">
                  /
                </span>
                <h1 className="font-bold text-slate-900 truncate">
                  {currentNav.title}
                </h1>
              </div>
            </div>

            <div className="flex items-center gap-3 shrink-0">
              {activeView !== 'pos' ? (
                <button
                  type="button"
                  onClick={() => handleNavClick('pos')}
                  className="px-4 py-2 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
                >
                  New Bill
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => handleNavClick('reports')}
                  className="px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
                >
                  Daily Reports
                </button>
              )}
            </div>
          </header>

          {/* Active Workspace Content */}
          <main className="flex-1 p-4 lg:p-6 max-w-[1440px] w-full mx-auto">
            {activeView === 'pos' && <PosView />}
            {activeView === 'history' && <HistoryView />}
            {activeView === 'inventory' && <InventoryView />}
            {activeView === 'reports' && <ReportsView />}
            {activeView === 'settings' && <SettingsView />}
          </main>
        </div>

        {/* Receipt Preview & Digital Export Modal */}
        <ReceiptModal />

        {/* Toast Notifications */}
        {toasts.length > 0 && (
          <div
            className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm"
            aria-live="polite"
          >
            {toasts.map((toast) => (
              <div
                key={toast.id}
                className={`flex items-center justify-between gap-3 px-4 py-3 rounded-lg border shadow-md text-xs font-medium bg-white ${
                  toast.type === 'error'
                    ? 'border-red-300 text-red-800'
                    : toast.type === 'info'
                    ? 'border-slate-300 text-slate-800'
                    : 'border-emerald-300 text-emerald-900'
                }`}
              >
                <span>{toast.text}</span>
                <button
                  type="button"
                  onClick={() => dismissToast(toast.id)}
                  className="text-slate-400 hover:text-slate-700 shrink-0"
                  aria-label="Dismiss notification"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Dedicated Print Root (visible ONLY under @media print) */}
      <div id="thermal-print-root">
        {printingBill &&
          (printPaperWidth === 'A4' ? (
            <A4Invoice bill={printingBill} settings={settings} />
          ) : (
            <ThermalReceipt
              bill={printingBill}
              settings={settings}
              paperWidth={printPaperWidth}
            />
          ))}
      </div>
    </>
  );
}

export default function App() {
  return (
    <StoreProvider>
      <WorkspaceShell />
    </StoreProvider>
  );
}
