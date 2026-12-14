import React, { useMemo, useState } from 'react';
import {
  Calendar,
  Minus,
  Plus,
  Printer,
  RotateCcw,
  Search,
  ShoppingBag,
  Trash2,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import type {
  CartItem,
  PaymentMethod,
  Product,
  ProductCategory,
  TaxMode,
} from '../types';
import {
  calculateBillTotals,
  formatINR,
  formatNumberIN,
  toLocalDateTimeInput,
} from '../utils/tax';

const CATEGORIES: Array<'All' | ProductCategory> = [
  'All',
  'Toys',
  'Soft Toys',
  'Educational',
  'Gift Hampers',
  'Home & Decor',
  'Party & Stationery',
];

const PAYMENT_METHODS: PaymentMethod[] = ['Cash', 'UPI', 'Card'];

export function PosView() {
  const { products, settings, createBill, pushToast } = useStore();

  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<'All' | ProductCategory>('All');
  const [cart, setCart] = useState<CartItem[]>([]);
  const [billDate, setBillDate] = useState<string>(() => toLocalDateTimeInput(new Date()));
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('Cash');
  const [taxMode, setTaxMode] = useState<TaxMode>(settings.defaultTaxMode);
  const [billDiscountPercent, setBillDiscountPercent] = useState<number>(0);

  const productsMap = useMemo(
    () => new Map(products.map((p) => [p.id, p])),
    [products]
  );

  const cartQtyById = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of cart) {
      map.set(item.productId, item.quantity);
    }
    return map;
  }, [cart]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (selectedCategory !== 'All' && p.category !== selectedCategory) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.hsnCode.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q)
      );
    });
  }, [products, search, selectedCategory]);

  const billSummary = useMemo(
    () => calculateBillTotals(cart, productsMap, taxMode, billDiscountPercent),
    [cart, productsMap, taxMode, billDiscountPercent]
  );

  const handleAddToCart = (product: Product) => {
    if (product.stock <= 0) {
      pushToast(`"${product.name}" is currently out of stock.`, 'error');
      return;
    }

    setCart((prev) => {
      const existing = prev.find((c) => c.productId === product.id);
      if (existing) {
        if (existing.quantity >= product.stock) {
          pushToast(
            `Maximum available stock (${product.stock} ${product.unit}) reached for "${product.name}".`,
            'error'
          );
          return prev;
        }
        return prev.map((c) =>
          c.productId === product.id ? { ...c, quantity: c.quantity + 1 } : c
        );
      }
      return [...prev, { productId: product.id, quantity: 1, discountPercent: 0 }];
    });
  };

  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'Enter') return;
    const q = search.trim().toLowerCase();
    if (!q) return;
    const exactSku = products.find((p) => p.sku.toLowerCase() === q);
    if (exactSku) {
      handleAddToCart(exactSku);
      setSearch('');
      return;
    }
    if (filteredProducts.length === 1) {
      handleAddToCart(filteredProducts[0]);
      setSearch('');
    }
  };

  const handleUpdateQty = (productId: string, nextQty: number) => {
    const product = productsMap.get(productId);
    if (!product) return;

    if (nextQty <= 0) {
      setCart((prev) => prev.filter((c) => c.productId !== productId));
      return;
    }
    if (nextQty > product.stock) {
      pushToast(`Only ${product.stock} ${product.unit} in stock.`, 'error');
      return;
    }
    setCart((prev) =>
      prev.map((c) => (c.productId === productId ? { ...c, quantity: nextQty } : c))
    );
  };

  const handleUpdateItemDiscount = (productId: string, pct: number) => {
    const clamped = Math.min(100, Math.max(0, Number.isFinite(pct) ? pct : 0));
    setCart((prev) =>
      prev.map((c) =>
        c.productId === productId ? { ...c, discountPercent: clamped } : c
      )
    );
  };

  const handleClearBill = () => {
    setCart([]);
    setCustomerName('');
    setCustomerPhone('');
    setBillDiscountPercent(0);
    setBillDate(toLocalDateTimeInput(new Date()));
  };

  const handleCheckout = () => {
    const created = createBill({
      cartItems: cart,
      billDate,
      customerName,
      customerPhone,
      paymentMethod,
      taxMode,
      billDiscountPercent,
    });
    if (created) {
      handleClearBill();
    }
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
      {/* Left: Catalog & Quick Entry */}
      <section className="xl:col-span-7 space-y-4">
        {/* Search & Filter Toolbar */}
        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={handleSearchKeyDown}
              placeholder="Search toy, gift item, SKU, or scan barcode (Press Enter to quick-add)..."
              className="w-full pl-10 pr-4 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/20 focus:border-[#1D4ED8] transition-colors"
            />
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
            {CATEGORIES.map((cat) => {
              const active = selectedCategory === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-[#0F172A] text-white'
                      : 'bg-slate-100 text-slate-600 hover:text-slate-900 hover:bg-slate-200/70'
                  }`}
                >
                  {cat}
                </button>
              );
            })}
          </div>
        </div>

        {/* Product Grid */}
        {filteredProducts.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-2">
            <p className="text-sm font-semibold text-slate-900">
              No matching gifts or toys found
            </p>
            <p className="text-xs text-slate-500">
              Try a different product name, SKU, or clear the category filter.
            </p>
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setSelectedCategory('All');
              }}
              className="mt-2 inline-flex items-center px-3.5 py-2 rounded-lg border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors"
            >
              Reset Catalog Filter
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {filteredProducts.map((product) => {
              const inCartQty = cartQtyById.get(product.id) || 0;
              const remaining = product.stock - inCartQty;
              const outOfStock = product.stock <= 0;
              const lowStock = !outOfStock && product.stock <= product.lowStockThreshold;

              return (
                <button
                  key={product.id}
                  type="button"
                  disabled={outOfStock}
                  onClick={() => handleAddToCart(product)}
                  className={`text-left bg-white border rounded-xl p-4 flex flex-col justify-between gap-3 transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] ${
                    outOfStock
                      ? 'border-slate-200 opacity-55 cursor-not-allowed'
                      : inCartQty > 0
                      ? 'border-[#1D4ED8] ring-1 ring-[#1D4ED8]/20'
                      : 'border-slate-200 hover:border-slate-300 hover:bg-slate-50/40'
                  }`}
                >
                  <div className="space-y-1.5">
                    <div className="text-xs text-slate-500 flex items-center gap-1.5 truncate">
                      <span className="font-mono">{product.sku}</span>
                      <span aria-hidden="true">·</span>
                      <span>{product.category}</span>
                    </div>
                    <h3 className="text-sm font-semibold text-slate-900 leading-snug line-clamp-2">
                      {product.name}
                    </h3>
                  </div>

                  <div className="space-y-2 pt-2 border-t border-slate-100">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-base font-bold font-mono tabular-nums text-slate-900">
                        {formatINR(product.price, false)}
                      </span>
                      <span className="text-xs font-mono tabular-nums text-slate-500">
                        GST {product.gstRate}% · HSN {product.hsnCode}
                      </span>
                    </div>

                    <div className="flex items-center justify-between text-xs">
                      <span
                        className={`font-medium ${
                          outOfStock
                            ? 'text-red-700'
                            : lowStock
                            ? 'text-amber-700'
                            : 'text-emerald-700'
                        }`}
                      >
                        {outOfStock
                          ? 'Out of Stock'
                          : `${remaining} ${product.unit} left`}
                      </span>
                      {inCartQty > 0 && (
                        <span className="font-mono tabular-nums font-semibold text-[#1D4ED8]">
                          {inCartQty} in bill
                        </span>
                      )}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* Right: Active Billing Register */}
      <aside className="xl:col-span-5 bg-white border border-slate-200 rounded-xl flex flex-col overflow-hidden xl:sticky xl:top-6">
        {/* Register Header + Editable Bill Date */}
        <div className="p-4 border-b border-slate-200 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-slate-900">Active Tax Invoice</h2>
              <p className="text-xs text-slate-500">
                Real-time GST calculation &amp; automatic stock deduction
              </p>
            </div>
            {cart.length > 0 && (
              <button
                type="button"
                onClick={handleClearBill}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-600 hover:text-red-700 hover:bg-red-50 transition-colors whitespace-nowrap shrink-0"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Clear
              </button>
            )}
          </div>

          {/* Editable Bill Date & Time */}
          <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 space-y-1.5">
            <div className="flex items-center justify-between">
              <label
                htmlFor="pos-bill-date"
                className="text-xs font-semibold text-slate-700 flex items-center gap-1.5"
              >
                <Calendar className="w-3.5 h-3.5 text-[#1D4ED8]" />
                Bill Date &amp; Time (Editable Anytime)
              </label>
              <button
                type="button"
                onClick={() => setBillDate(toLocalDateTimeInput(new Date()))}
                className="text-xs font-medium text-[#1D4ED8] hover:underline whitespace-nowrap"
              >
                Set to Now
              </button>
            </div>
            <input
              id="pos-bill-date"
              type="datetime-local"
              value={billDate}
              onChange={(e) => setBillDate(e.target.value)}
              className="w-full px-3 py-1.5 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/20 focus:border-[#1D4ED8]"
            />
          </div>

          {/* Customer Details */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <input
              type="text"
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              placeholder="Customer name (optional)"
              className="px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/20 focus:border-[#1D4ED8]"
            />
            <input
              type="tel"
              value={customerPhone}
              onChange={(e) => setCustomerPhone(e.target.value)}
              placeholder="WhatsApp / Mobile no."
              className="px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/20 focus:border-[#1D4ED8]"
            />
          </div>

          {/* GST Mode Toggle */}
          <div className="flex items-center justify-between gap-2 pt-0.5">
            <span className="text-xs font-medium text-slate-600">Tax Pricing Mode</span>
            <div className="inline-flex p-0.5 bg-slate-100 rounded-lg border border-slate-200">
              <button
                type="button"
                onClick={() => setTaxMode('inclusive')}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  taxMode === 'inclusive'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                GST Inclusive MRP
              </button>
              <button
                type="button"
                onClick={() => setTaxMode('exclusive')}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  taxMode === 'exclusive'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                GST Exclusive
              </button>
            </div>
          </div>
        </div>

        {/* Cart Line Items */}
        <div className="divide-y divide-slate-100 max-h-[300px] overflow-y-auto">
          {billSummary.items.length === 0 ? (
            <div className="py-12 px-6 text-center space-y-2">
              <ShoppingBag className="w-7 h-7 text-slate-300 mx-auto" />
              <p className="text-sm font-medium text-slate-700">No items added yet</p>
              <p className="text-xs text-slate-500">
                Click any toy or gift item on the left, or scan a SKU to start billing.
              </p>
            </div>
          ) : (
            billSummary.items.map((line) => (
              <div key={line.productId} className="px-4 py-3 space-y-2">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-slate-900 leading-snug">
                      {line.name}
                    </div>
                    <div className="text-xs text-slate-500 font-mono tabular-nums mt-0.5">
                      {formatINR(line.unitPrice, false)} · GST {line.gstRate}% · HSN {line.hsnCode}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-sm font-semibold font-mono tabular-nums text-slate-900">
                      {formatINR(line.lineTotal)}
                    </div>
                    <div className="text-[11px] font-mono tabular-nums text-slate-500">
                      Tax {formatINR(line.cgstAmount + line.sgstAmount)}
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2">
                  {/* Qty Stepper */}
                  <div className="inline-flex items-center border border-slate-200 rounded-lg bg-slate-50">
                    <button
                      type="button"
                      onClick={() => handleUpdateQty(line.productId, line.quantity - 1)}
                      className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-200/60 rounded-l-lg transition-colors"
                      aria-label={`Decrease quantity for ${line.name}`}
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <span className="w-9 text-center text-xs font-mono font-semibold tabular-nums text-slate-900">
                      {line.quantity}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleUpdateQty(line.productId, line.quantity + 1)}
                      className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-200/60 rounded-r-lg transition-colors"
                      aria-label={`Increase quantity for ${line.name}`}
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {/* Per-Item Discount + Delete */}
                  <div className="flex items-center gap-2">
                    <label className="flex items-center gap-1 text-xs text-slate-500">
                      <span>Disc%</span>
                      <input
                        type="number"
                        min={0}
                        max={100}
                        step={1}
                        value={line.discountPercent || ''}
                        placeholder="0"
                        onChange={(e) =>
                          handleUpdateItemDiscount(line.productId, Number(e.target.value))
                        }
                        className="w-14 px-2 py-1 text-right text-xs font-mono tabular-nums border border-slate-200 rounded-md focus:outline-none focus:border-[#1D4ED8]"
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() => handleUpdateQty(line.productId, 0)}
                      className="p-1.5 text-slate-400 hover:text-red-600 transition-colors"
                      aria-label={`Remove ${line.name}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Bill Summary & Checkout Controls */}
        <div className="p-4 bg-slate-50 border-t border-slate-200 space-y-4">
          {/* Bill-level Discount */}
          <div className="flex items-center justify-between gap-3">
            <label htmlFor="bill-disc" className="text-xs font-medium text-slate-600">
              Extra Bill Discount (%)
            </label>
            <input
              id="bill-disc"
              type="number"
              min={0}
              max={100}
              step={1}
              value={billDiscountPercent || ''}
              placeholder="0"
              onChange={(e) =>
                setBillDiscountPercent(
                  Math.min(100, Math.max(0, Number(e.target.value) || 0))
                )
              }
              className="w-20 px-2.5 py-1 text-right text-xs font-mono tabular-nums bg-white border border-slate-300 rounded-md focus:outline-none focus:border-[#1D4ED8]"
            />
          </div>

          {/* Numeric Breakdown */}
          <div className="space-y-1.5 text-xs">
            <div className="flex justify-between text-slate-600">
              <span>Gross Subtotal</span>
              <span className="font-mono tabular-nums text-slate-900">
                {formatINR(billSummary.subtotalGross)}
              </span>
            </div>
            {billSummary.totalDiscount > 0 && (
              <div className="flex justify-between text-emerald-700">
                <span>Total Savings</span>
                <span className="font-mono tabular-nums">
                  -{formatINR(billSummary.totalDiscount)}
                </span>
              </div>
            )}
            <div className="flex justify-between text-slate-600">
              <span>Taxable Amount</span>
              <span className="font-mono tabular-nums text-slate-900">
                {formatINR(billSummary.taxableTotal)}
              </span>
            </div>
            <div className="flex justify-between text-slate-600">
              <span>CGST + SGST</span>
              <span className="font-mono tabular-nums text-slate-900">
                {formatINR(billSummary.cgstTotal)} + {formatINR(billSummary.sgstTotal)}
              </span>
            </div>
          </div>

          {/* Slab Micro-Table when items exist */}
          {billSummary.slabBreakdown.length > 0 && (
            <div className="pt-2 border-t border-slate-200 text-[11px] font-mono tabular-nums text-slate-500 space-y-1">
              {billSummary.slabBreakdown.map((slab) => (
                <div key={slab.gstRate} className="flex justify-between">
                  <span>GST {slab.gstRate}% Slab</span>
                  <span>
                    CGST ₹{formatNumberIN(slab.cgstAmount)} · SGST ₹{formatNumberIN(slab.sgstAmount)}
                  </span>
                </div>
              ))}
            </div>
          )}

          {/* Grand Total */}
          <div className="pt-3 border-t border-slate-300 flex items-baseline justify-between">
            <span className="text-sm font-bold text-slate-900">Grand Total</span>
            <span className="text-2xl font-bold font-mono tabular-nums text-[#1D4ED8]">
              {formatINR(billSummary.grandTotal)}
            </span>
          </div>

          {/* Payment Method */}
          <div className="grid grid-cols-3 gap-1.5">
            {PAYMENT_METHODS.map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setPaymentMethod(mode)}
                className={`py-2 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap ${
                  paymentMethod === mode
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                }`}
              >
                {mode}
              </button>
            ))}
          </div>

          {/* Primary Checkout Action */}
          <button
            type="button"
            disabled={cart.length === 0}
            onClick={handleCheckout}
            className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:bg-slate-300 disabled:cursor-not-allowed text-white text-sm font-semibold transition-colors whitespace-nowrap"
          >
            <Printer className="w-4 h-4" />
            Generate Bill &amp; Open Receipt
          </button>
        </div>
      </aside>
    </div>
  );
}
