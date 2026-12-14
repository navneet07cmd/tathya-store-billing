export type GstSlab = 0 | 5 | 12 | 18 | 28;

export type ProductCategory =
  | 'Toys'
  | 'Soft Toys'
  | 'Educational'
  | 'Gift Hampers'
  | 'Home & Decor'
  | 'Party & Stationery';

export type ProductUnit = 'pcs' | 'set' | 'box' | 'pack';

export type PaymentMethod = 'Cash' | 'UPI' | 'Card';

export type PaperWidth = '80mm' | '58mm' | 'A4';

export type TaxMode = 'inclusive' | 'exclusive';

export type BillStatus = 'completed' | 'voided';

export type AppView = 'pos' | 'history' | 'inventory' | 'reports' | 'settings';

export interface Product {
  id: string;
  sku: string;
  name: string;
  category: ProductCategory;
  hsnCode: string;
  price: number; // INR
  gstRate: GstSlab;
  stock: number;
  lowStockThreshold: number;
  unit: ProductUnit;
}

export interface CartItem {
  productId: string;
  quantity: number;
  discountPercent: number; // 0 to 100
}

export interface BillItem {
  productId: string;
  sku: string;
  name: string;
  category: ProductCategory;
  hsnCode: string;
  unit: ProductUnit;
  quantity: number;
  unitPrice: number;
  discountPercent: number;
  discountAmount: number;
  gstRate: GstSlab;
  taxableValue: number;
  cgstAmount: number;
  sgstAmount: number;
  lineTotal: number;
}

export interface GstSlabBreakdown {
  gstRate: GstSlab;
  taxableValue: number;
  cgstAmount: number;
  sgstAmount: number;
  totalTax: number;
}

export interface Bill {
  id: string;
  invoiceNumber: string;
  billDate: string; // Editable ISO local datetime string YYYY-MM-DDTHH:mm
  createdAt: string; // Original creation ISO timestamp
  updatedAt?: string;
  customerName: string;
  customerPhone: string;
  items: BillItem[];
  taxMode: TaxMode;
  billDiscountPercent: number;
  subtotalGross: number; // Sum of qty * unitPrice
  itemDiscountTotal: number;
  billDiscountAmount: number;
  totalDiscount: number;
  taxableTotal: number;
  cgstTotal: number;
  sgstTotal: number;
  totalTax: number;
  roundOff: number;
  grandTotal: number;
  paymentMethod: PaymentMethod;
  status: BillStatus;
  notes?: string;
}

export interface StoreSettings {
  storeName: string;
  tagline: string;
  address: string;
  phone: string;
  gstin: string;
  invoicePrefix: string;
  defaultPaperWidth: PaperWidth;
  defaultTaxMode: TaxMode;
  footerNote: string;
}

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info';
  text: string;
}
