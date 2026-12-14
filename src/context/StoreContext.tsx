import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  createInitialBills,
  DEFAULT_STORE_SETTINGS,
  INITIAL_PRODUCTS,
} from '../data/seedData';
import type {
  Bill,
  CartItem,
  PaperWidth,
  PaymentMethod,
  Product,
  StoreSettings,
  TaxMode,
  ToastMessage,
} from '../types';
import { calculateBillTotals } from '../utils/tax';

const STORAGE_KEYS = {
  products: 'tathya_store_products_v1',
  bills: 'tathya_store_bills_v1',
  settings: 'tathya_store_settings_v1',
  seq: 'tathya_store_invoice_seq_v1',
};

interface CreateBillInput {
  cartItems: CartItem[];
  billDate: string;
  customerName: string;
  customerPhone: string;
  paymentMethod: PaymentMethod;
  taxMode: TaxMode;
  billDiscountPercent: number;
  notes?: string;
}

interface StoreContextValue {
  products: Product[];
  bills: Bill[];
  settings: StoreSettings;
  toasts: ToastMessage[];
  activeReceiptBill: Bill | null;
  printPaperWidth: PaperWidth;
  setPrintPaperWidth: (width: PaperWidth) => void;
  openReceiptModal: (billId: string) => void;
  closeReceiptModal: () => void;
  triggerThermalPrint: (bill: Bill, width: PaperWidth) => void;
  printingBill: Bill | null;
  pushToast: (text: string, type?: ToastMessage['type']) => void;
  dismissToast: (id: string) => void;

  // Billing actions
  createBill: (input: CreateBillInput) => Bill | null;
  updateBillDate: (billId: string, newBillDate: string) => void;
  voidBill: (billId: string) => void;

  // Inventory actions
  addProduct: (product: Omit<Product, 'id'>) => boolean;
  updateProduct: (id: string, updates: Omit<Product, 'id'>) => boolean;
  adjustStock: (id: string, delta: number) => void;
  deleteProduct: (id: string) => void;

  // Settings & backup actions
  updateSettings: (next: StoreSettings) => void;
  exportBackupJson: () => void;
  importBackupJson: (rawJson: string) => boolean;
  resetDemoData: () => void;
}

const StoreContext = createContext<StoreContextValue | null>(null);

function loadFromStorage<T>(key: string, fallback: () => T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback();
    return JSON.parse(raw) as T;
  } catch {
    return fallback();
  }
}

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [products, setProducts] = useState<Product[]>(() =>
    loadFromStorage<Product[]>(STORAGE_KEYS.products, () => INITIAL_PRODUCTS)
  );

  const [bills, setBills] = useState<Bill[]>(() =>
    loadFromStorage<Bill[]>(STORAGE_KEYS.bills, () => createInitialBills(INITIAL_PRODUCTS))
  );

  const [settings, setSettings] = useState<StoreSettings>(() => {
    const stored = loadFromStorage<StoreSettings>(
      STORAGE_KEYS.settings,
      () => DEFAULT_STORE_SETTINGS
    );
    const migrated: StoreSettings = {
      ...DEFAULT_STORE_SETTINGS,
      ...stored,
    };
    if (!stored.gstin || stored.gstin === '10AABCT4829K1Z5') {
      migrated.gstin = DEFAULT_STORE_SETTINGS.gstin;
    }
    if (
      !stored.address ||
      stored.address === 'Shop No. 14, Main Market Road, Station Chowk'
    ) {
      migrated.address = DEFAULT_STORE_SETTINGS.address;
    }
    return migrated;
  });

  const [invoiceSeq, setInvoiceSeq] = useState<number>(() =>
    loadFromStorage<number>(STORAGE_KEYS.seq, () => 1009)
  );

  const [activeReceiptBillId, setActiveReceiptBillId] = useState<string | null>(null);
  const [printingBill, setPrintingBill] = useState<Bill | null>(null);
  const [printPaperWidth, setPrintPaperWidth] = useState<PaperWidth>(settings.defaultPaperWidth);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  // Persist to localStorage automatically
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.products, JSON.stringify(products));
    } catch {
      // ignore storage quota errors
    }
  }, [products]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.bills, JSON.stringify(bills));
    } catch {
      // ignore
    }
  }, [bills]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.settings, JSON.stringify(settings));
    } catch {
      // ignore
    }
  }, [settings]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.seq, JSON.stringify(invoiceSeq));
    } catch {
      // ignore
    }
  }, [invoiceSeq]);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback((text: string, type: ToastMessage['type'] = 'success') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev.slice(-3), { id, text, type }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3400);
  }, []);

  const activeReceiptBill = useMemo(() => {
    if (!activeReceiptBillId) return null;
    return bills.find((b) => b.id === activeReceiptBillId) || null;
  }, [activeReceiptBillId, bills]);

  const openReceiptModal = useCallback(
    (billId: string) => {
      setPrintPaperWidth(settings.defaultPaperWidth);
      setActiveReceiptBillId(billId);
    },
    [settings.defaultPaperWidth]
  );

  const closeReceiptModal = useCallback(() => {
    setActiveReceiptBillId(null);
  }, []);

  const triggerThermalPrint = useCallback((bill: Bill, width: PaperWidth) => {
    setPrintingBill(bill);
    setPrintPaperWidth(width);
    document.body.classList.remove(
      'print-paper-80mm',
      'print-paper-58mm',
      'print-paper-a4'
    );
    const paperClass =
      width === '58mm'
        ? 'print-paper-58mm'
        : width === 'A4'
        ? 'print-paper-a4'
        : 'print-paper-80mm';
    document.body.classList.add(paperClass);

    // Allow React to flush the print DOM before invoking print dialog
    window.requestAnimationFrame(() => {
      window.setTimeout(() => {
        window.print();
      }, 60);
    });
  }, []);

  const createBill = useCallback(
    (input: CreateBillInput): Bill | null => {
      if (input.cartItems.length === 0) {
        pushToast('Add at least one item before generating a bill.', 'error');
        return null;
      }

      const productMap = new Map(products.map((p) => [p.id, p]));

      // Validate live stock
      for (const line of input.cartItems) {
        const prod = productMap.get(line.productId);
        if (!prod) {
          pushToast('An item in the cart no longer exists in inventory.', 'error');
          return null;
        }
        if (line.quantity > prod.stock) {
          pushToast(
            `Only ${prod.stock} ${prod.unit} available for "${prod.name}".`,
            'error'
          );
          return null;
        }
      }

      const summary = calculateBillTotals(
        input.cartItems,
        productMap,
        input.taxMode,
        input.billDiscountPercent
      );

      if (summary.items.length === 0) {
        pushToast('No valid billable items found.', 'error');
        return null;
      }

      const billYear = input.billDate?.slice(0, 4) || String(new Date().getFullYear());
      const prefix = (settings.invoicePrefix || 'TS').trim().toUpperCase();
      const invoiceNumber = `${prefix}-${billYear}-${invoiceSeq}`;

      const newBill: Bill = {
        id: `bill-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        invoiceNumber,
        billDate: input.billDate,
        createdAt: new Date().toISOString(),
        customerName: input.customerName.trim() || 'Walk-in Customer',
        customerPhone: input.customerPhone.trim(),
        items: summary.items,
        taxMode: input.taxMode,
        billDiscountPercent: input.billDiscountPercent,
        subtotalGross: summary.subtotalGross,
        itemDiscountTotal: summary.itemDiscountTotal,
        billDiscountAmount: summary.billDiscountAmount,
        totalDiscount: summary.totalDiscount,
        taxableTotal: summary.taxableTotal,
        cgstTotal: summary.cgstTotal,
        sgstTotal: summary.sgstTotal,
        totalTax: summary.totalTax,
        roundOff: summary.roundOff,
        grandTotal: summary.grandTotal,
        paymentMethod: input.paymentMethod,
        status: 'completed',
        notes: input.notes?.trim() || undefined,
      };

      // Atomically deduct stock
      const qtyById = new Map<string, number>();
      for (const line of input.cartItems) {
        qtyById.set(line.productId, (qtyById.get(line.productId) || 0) + line.quantity);
      }

      setProducts((prev) =>
        prev.map((p) => {
          const sold = qtyById.get(p.id);
          if (!sold) return p;
          return { ...p, stock: Math.max(0, p.stock - sold) };
        })
      );

      setBills((prev) => [newBill, ...prev]);
      setInvoiceSeq((prev) => prev + 1);
      setPrintPaperWidth(settings.defaultPaperWidth);
      setActiveReceiptBillId(newBill.id);
      pushToast(`Invoice ${invoiceNumber} created and stock updated.`, 'success');

      return newBill;
    },
    [invoiceSeq, products, pushToast, settings.defaultPaperWidth, settings.invoicePrefix]
  );

  const updateBillDate = useCallback(
    (billId: string, newBillDate: string) => {
      if (!newBillDate) return;
      setBills((prev) =>
        prev.map((bill) =>
          bill.id === billId
            ? { ...bill, billDate: newBillDate, updatedAt: new Date().toISOString() }
            : bill
        )
      );
      pushToast('Bill date updated. Sales reports recalculated.', 'success');
    },
    [pushToast]
  );

  const voidBill = useCallback(
    (billId: string) => {
      const target = bills.find((b) => b.id === billId);
      if (!target || target.status === 'voided') return;

      // Restore inventory quantities
      const restoreMap = new Map<string, number>();
      for (const item of target.items) {
        restoreMap.set(item.productId, (restoreMap.get(item.productId) || 0) + item.quantity);
      }

      setProducts((prev) =>
        prev.map((p) => {
          const restored = restoreMap.get(p.id);
          if (!restored) return p;
          return { ...p, stock: p.stock + restored };
        })
      );

      setBills((prev) =>
        prev.map((b) =>
          b.id === billId
            ? { ...b, status: 'voided', updatedAt: new Date().toISOString() }
            : b
        )
      );

      pushToast(`Bill ${target.invoiceNumber} voided and stock restored.`, 'info');
    },
    [bills, pushToast]
  );

  const addProduct = useCallback(
    (product: Omit<Product, 'id'>): boolean => {
      const normalizedSku = product.sku.trim().toUpperCase();
      if (!normalizedSku || !product.name.trim()) {
        pushToast('Product name and SKU are required.', 'error');
        return false;
      }
      if (products.some((p) => p.sku.toUpperCase() === normalizedSku)) {
        pushToast(`SKU "${normalizedSku}" already exists in inventory.`, 'error');
        return false;
      }
      const created: Product = {
        ...product,
        id: `prod-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        sku: normalizedSku,
        name: product.name.trim(),
        hsnCode: product.hsnCode.trim() || '9503',
      };
      setProducts((prev) => [created, ...prev]);
      pushToast(`Added "${created.name}" to inventory.`, 'success');
      return true;
    },
    [products, pushToast]
  );

  const updateProduct = useCallback(
    (id: string, updates: Omit<Product, 'id'>): boolean => {
      const normalizedSku = updates.sku.trim().toUpperCase();
      if (!normalizedSku || !updates.name.trim()) {
        pushToast('Product name and SKU are required.', 'error');
        return false;
      }
      if (products.some((p) => p.id !== id && p.sku.toUpperCase() === normalizedSku)) {
        pushToast(`SKU "${normalizedSku}" belongs to another item.`, 'error');
        return false;
      }
      setProducts((prev) =>
        prev.map((p) =>
          p.id === id
            ? {
                ...updates,
                id,
                sku: normalizedSku,
                name: updates.name.trim(),
                hsnCode: updates.hsnCode.trim() || '9503',
              }
            : p
        )
      );
      pushToast(`Updated "${updates.name.trim()}".`, 'success');
      return true;
    },
    [products, pushToast]
  );

  const adjustStock = useCallback(
    (id: string, delta: number) => {
      setProducts((prev) =>
        prev.map((p) =>
          p.id === id ? { ...p, stock: Math.max(0, p.stock + delta) } : p
        )
      );
    },
    []
  );

  const deleteProduct = useCallback(
    (id: string) => {
      const target = products.find((p) => p.id === id);
      setProducts((prev) => prev.filter((p) => p.id !== id));
      if (target) {
        pushToast(`Removed "${target.name}" from catalog.`, 'info');
      }
    },
    [products, pushToast]
  );

  const updateSettings = useCallback(
    (next: StoreSettings) => {
      setSettings(next);
      setPrintPaperWidth(next.defaultPaperWidth);
      pushToast('Store settings saved.', 'success');
    },
    [pushToast]
  );

  const exportBackupJson = useCallback(() => {
    const payload = {
      app: 'Tathya Store Billing',
      exportedAt: new Date().toISOString(),
      version: 1,
      settings,
      invoiceSeq,
      products,
      bills,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    const stamp = new Date().toISOString().slice(0, 10);
    link.download = `tathya-store-backup-${stamp}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    pushToast('Full store backup downloaded as JSON.', 'success');
  }, [bills, invoiceSeq, products, pushToast, settings]);

  const importBackupJson = useCallback(
    (rawJson: string): boolean => {
      try {
        const parsed = JSON.parse(rawJson);
        if (!Array.isArray(parsed.products) || !Array.isArray(parsed.bills)) {
          pushToast('Invalid backup file format.', 'error');
          return false;
        }
        setProducts(parsed.products);
        setBills(parsed.bills);
        if (parsed.settings && typeof parsed.settings === 'object') {
          setSettings({ ...DEFAULT_STORE_SETTINGS, ...parsed.settings });
        }
        if (typeof parsed.invoiceSeq === 'number' && parsed.invoiceSeq > 0) {
          setInvoiceSeq(parsed.invoiceSeq);
        }
        pushToast(
          `Restored ${parsed.products.length} products and ${parsed.bills.length} bills.`,
          'success'
        );
        return true;
      } catch {
        pushToast('Could not parse JSON backup file.', 'error');
        return false;
      }
    },
    [pushToast]
  );

  const resetDemoData = useCallback(() => {
    const freshBills = createInitialBills(INITIAL_PRODUCTS);
    setProducts(INITIAL_PRODUCTS);
    setBills(freshBills);
    setSettings(DEFAULT_STORE_SETTINGS);
    setInvoiceSeq(1009);
    setActiveReceiptBillId(null);
    pushToast('Demo catalog and sample bills restored.', 'info');
  }, [pushToast]);

  const value: StoreContextValue = {
    products,
    bills,
    settings,
    toasts,
    activeReceiptBill,
    printPaperWidth,
    setPrintPaperWidth,
    openReceiptModal,
    closeReceiptModal,
    triggerThermalPrint,
    printingBill,
    pushToast,
    dismissToast,
    createBill,
    updateBillDate,
    voidBill,
    addProduct,
    updateProduct,
    adjustStock,
    deleteProduct,
    updateSettings,
    exportBackupJson,
    importBackupJson,
    resetDemoData,
  };

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore(): StoreContextValue {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore must be used inside StoreProvider');
  return ctx;
}
