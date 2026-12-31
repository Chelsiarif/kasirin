import { subtotalOf, unitPrice } from '@kasirin/shared';
import type { PayMethod, Product, Sale, SaleItem } from '@kasirin/shared';

export interface CartLine { productId: string; unitId: string; qty: number }

export function addLine(cart: CartLine[], productId: string, unitId: string, qty = 1): CartLine[] {
  const found = cart.find((l) => l.productId === productId && l.unitId === unitId);
  return found ? setQty(cart, productId, unitId, found.qty + qty) : [...cart, { productId, unitId, qty }];
}

export function setQty(cart: CartLine[], productId: string, unitId: string, qty: number): CartLine[] {
  const same = (l: CartLine) => l.productId === productId && l.unitId === unitId;
  if (!(qty > 0)) return cart.filter((l) => !same(l));
  return cart.map((l) => (same(l) ? { ...l, qty: Math.min(Math.floor(qty), 1_000_000) } : l));
}

export type PricedLine = Omit<SaleItem, 'id'>;

/** Harga dihitung dari data barang terkini, termasuk grosir. Baris yang barangnya hilang dibuang. */
export function priceCart(cart: CartLine[], products: Map<string, Product>): { lines: PricedLine[]; subtotal: number } {
  const lines: PricedLine[] = [];
  for (const l of cart) {
    const product = products.get(l.productId);
    const unit = product?.units.find((u) => u.id === l.unitId);
    if (!product || !unit || product.deleted) continue;
    lines.push({
      productId: product.id, unitId: unit.id, name: product.name, unitName: unit.name, factor: unit.factor,
      qty: l.qty, price: unitPrice(unit, l.qty), cost: product.cost * unit.factor,
    });
  }
  return { lines, subtotal: subtotalOf(lines) };
}

export interface Tender { method: PayMethod; cash: number; customerId: string }

/**
 * Susun pembayaran. Tunai kurang dari total + pelanggan dipilih = sisanya jadi bon.
 * Mengembalikan pesan kesalahan (string) bila belum bisa dibayar.
 */
export function settle(total: number, t: Tender, newId: () => string): Pick<Sale, 'payments' | 'tendered' | 'change'> | string {
  const pay = (method: PayMethod, amount: number) => ({ id: newId(), method, amount });
  if (t.method === 'bon') {
    return t.customerId ? { payments: [pay('bon', total)], tendered: 0, change: 0 } : 'Pilih pelanggan untuk bon';
  }
  if (t.method !== 'tunai') return { payments: [pay(t.method, total)], tendered: 0, change: 0 };
  if (t.cash >= total) return { payments: [pay('tunai', total)], tendered: t.cash, change: t.cash - total };
  if (!t.customerId) return 'Uang kurang. Pilih pelanggan bila sisanya dijadikan bon';
  const payments = [pay('bon', total - t.cash)];
  if (t.cash > 0) payments.unshift(pay('tunai', t.cash));
  return { payments, tendered: t.cash, change: 0 };
}

/** Saran nominal uang diterima: uang pas lalu pembulatan ke pecahan yang lazim. */
export function cashSuggestions(total: number): number[] {
  const out = new Set([total]);
  for (const note of [5_000, 10_000, 20_000, 50_000, 100_000]) out.add(Math.ceil(total / note) * note);
  return [...out].sort((a, b) => a - b).slice(0, 5);
}
