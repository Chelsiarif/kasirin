// Model bersama FE & BE. Uang = rupiah bulat, jumlah = bilangan bulat, waktu = epoch ms.
export type Role = 'owner' | 'cashier';
export type PayMethod = 'tunai' | 'qris' | 'transfer' | 'bon';
export const PAY_METHODS: readonly PayMethod[] = ['tunai', 'qris', 'transfer', 'bon'];

export interface PriceTier { minQty: number; price: number }
/** units[0] selalu satuan dasar (factor 1). */
export interface ProductUnit { id: string; name: string; factor: number; price: number; barcode: string; tiers: PriceTier[] }
export interface Product {
  id: string; name: string; sku: string; categoryId: string; cost: number; minStock: number;
  units: ProductUnit[]; updatedAt: number; deleted: boolean;
}
export interface Category { id: string; name: string; updatedAt: number; deleted: boolean }
export interface Customer { id: string; name: string; phone: string; updatedAt: number; deleted: boolean }
export interface StoreSettings { id: 'store'; name: string; address: string; footer: string; updatedAt: number }

export interface SaleItem {
  id: string; productId: string; unitId: string; name: string; unitName: string;
  factor: number; qty: number; price: number; cost: number;
}
export interface Payment { id: string; method: PayMethod; amount: number }
export interface Sale {
  id: string; receiptNo: string; shiftId: string; userId: string; userName: string; customerId: string;
  items: SaleItem[]; discount: number; total: number; payments: Payment[]; tendered: number; change: number; createdAt: number;
}
export interface Void { id: string; saleId: string; shiftId: string; userId: string; reason: string; createdAt: number }

export type MovementKind = 'sale' | 'void' | 'restock' | 'adjust';
/** qty = perubahan dalam satuan dasar (+ masuk, - keluar). */
export interface StockMovement { id: string; productId: string; qty: number; kind: MovementKind; refId: string; note: string; createdAt: number }
/** amount + = pelanggan berutang, - = membayar. */
export interface DebtEntry { id: string; customerId: string; amount: number; method: PayMethod | ''; shiftId: string; refId: string; createdAt: number }
export interface Shift { id: string; userId: string; userName: string; openedAt: number; openingCash: number; closedAt: number; countedCash: number }
export interface CashMovement { id: string; shiftId: string; amount: number; note: string; userId: string; createdAt: number }

export interface Changes {
  products: Product[]; categories: Category[]; customers: Customer[]; settings: StoreSettings[];
  sales: Sale[]; voids: Void[]; movements: StockMovement[]; debts: DebtEntry[]; shifts: Shift[]; cash: CashMovement[];
}
export type Collection = keyof Changes;
export const COLLECTIONS: readonly Collection[] = [
  'products', 'categories', 'customers', 'settings', 'sales', 'voids', 'movements', 'debts', 'shifts', 'cash',
];

/** balances hanya ada pada unduhan awal (cursor 0). */
export type PullResponse = Changes & { cursor: number; hasMore: boolean; balances?: Record<string, number> };

interface OpMap {
  product: Product; category: Category; customer: Customer; settings: StoreSettings;
  sale: Sale; void: Void; stock: StockMovement; debtPayment: DebtEntry; shift: Shift; cash: CashMovement;
}
export type OpType = keyof OpMap;
/** id = idempotency key. */
export type Op = { [K in OpType]: { id: string; type: K; data: OpMap[K] } }[OpType];
export type OpData<K extends OpType> = OpMap[K];
export interface OpResult { id: string; status: 'applied' | 'duplicate' | 'rejected'; error?: string }
export interface PublicUser { id: string; name: string; role: Role; active: boolean }
