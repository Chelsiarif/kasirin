// Scanner HID (keyboard wedge) dan pintasan kasir, ditangkap global.
import { createWedge } from '../domain/scan.ts';

export interface PosKeys {
  onScan: (code: string) => void;
  onSearch: () => void;
  onPay: () => void;
  onHold: () => void;
  onStep: (delta: number) => void;
}

/** skipFields: halaman lain membiarkan input apa adanya. */
export function listenPos(keys: PosKeys, skipFields = false): () => void {
  const wedge = createWedge();
  let last = 0;
  let field: HTMLInputElement | undefined;
  let before = '';
  let step: ReturnType<typeof setTimeout> | undefined;

  function onkeydown(e: KeyboardEvent) {
    clearTimeout(step);
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    // Di dalam dialog, scanner mengisi field yang fokus (mis. barcode barang baru). Struk boleh ditembus.
    if (document.querySelector('dialog[open]:not(:has([data-scan-through]))')) return;

    const input = e.target instanceof HTMLInputElement ? e.target : undefined;
    if (skipFields && input) return;
    // Ingat isi field sebelum ketikan cepat dimulai, agar bisa dipulihkan bila ternyata scanner.
    if (e.timeStamp - last > 60) { field = input; before = input?.value ?? ''; }
    last = e.timeStamp;

    const code = wedge(e.key, e.timeStamp);
    if (code) {
      e.preventDefault(); // jangan sampai Enter dari scanner menekan tombol yang sedang fokus
      if (field) { field.value = before; field.dispatchEvent(new Event('input', { bubbles: true })); }
      keys.onScan(code);
      return;
    }

    const shortcuts: Record<string, () => void> = { F2: keys.onSearch, F4: keys.onPay, F8: keys.onHold };
    if (shortcuts[e.key]) { e.preventDefault(); shortcuts[e.key](); return; }
    // Ditunda sebentar: '+' atau '-' di dalam barcode tidak boleh mengubah jumlah.
    if (!input && (e.key === '+' || e.key === '-')) step = setTimeout(() => keys.onStep(e.key === '+' ? 1 : -1), 80);
  }

  window.addEventListener('keydown', onkeydown, true);
  return () => window.removeEventListener('keydown', onkeydown, true);
}
