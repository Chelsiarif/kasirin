import type { Product, ProductUnit } from '@kasirin/shared';

/**
 * Scanner HID "mengetik" sangat cepat lalu Enter/Tab. Fungsi ini membedakannya dari ketikan manusia.
 * shortcut: ambang tetap 60 ms; jadikan pengaturan bila ada scanner Bluetooth yang lebih lambat.
 */
export function createWedge(maxGap = 60, minLength = 4) {
  let buffer = '';
  let last = 0;
  return (key: string, time: number): string | null => {
    if (key === 'Enter' || key === 'Tab') {
      const code = buffer.length >= minLength && time - last <= maxGap * 2 ? buffer : null;
      buffer = '';
      return code;
    }
    if (key.length !== 1) return null; // Shift, dll.
    if (time - last > maxGap) buffer = '';
    buffer += key;
    last = time;
    return null;
  };
}

export interface Match { product: Product; unit: ProductUnit }

/** Cocokkan barcode satuan, atau SKU (satuan dasar). Bisa lebih dari satu bila barcode ganda. */
export function findByCode(products: Product[], code: string): Match[] {
  const out: Match[] = [];
  const lower = code.trim().toLowerCase();
  if (!lower) return out;
  for (const product of products) {
    if (product.deleted) continue;
    const units = product.units.filter((u) => u.barcode.toLowerCase() === lower);
    if (!units.length && product.sku.toLowerCase() === lower) units.push(product.units[0]);
    for (const unit of units) out.push({ product, unit });
  }
  return out;
}

export function searchProducts(products: Product[], query: string): Product[] {
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const live = products.filter((p) => !p.deleted);
  if (!words.length) return live;
  return live.filter((p) => {
    const hay = `${p.name} ${p.sku} ${p.units.map((u) => u.barcode).join(' ')}`.toLowerCase();
    return words.every((w) => hay.includes(w));
  });
}
