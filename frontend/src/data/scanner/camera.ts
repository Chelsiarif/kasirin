const FORMATS = ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'qr_code'] as const;

export interface Detector { detect(source: CanvasImageSource): Promise<{ rawValue: string }[]> }
type NativeDetector = (new (options: { formats: string[] }) => Detector) & { getSupportedFormats(): Promise<string[]> };

let cached: Promise<Detector> | undefined;

async function build(): Promise<Detector> {
  // BarcodeDetector bawaan (Chrome Android, macOS) paling ringan.
  const Native = (globalThis as { BarcodeDetector?: NativeDetector }).BarcodeDetector;
  if (Native) {
    const supported = await Native.getSupportedFormats().catch(() => [] as string[]);
    if (supported.includes('ean_13')) return new Native({ formats: FORMATS.filter((f) => supported.includes(f)) });
  }
  // Cadangan WASM, dimuat hanya saat dibutuhkan. File .wasm disajikan sendiri (bukan CDN) agar jalan offline.
  const [{ BarcodeDetector, prepareZXingModule }, { default: wasmUrl }] = await Promise.all([
    import('barcode-detector/ponyfill'),
    import('zxing-wasm/reader/zxing_reader.wasm?url'),
  ]);
  prepareZXingModule({ overrides: { locateFile: (path: string, prefix: string) => (path.endsWith('.wasm') ? wasmUrl : prefix + path) } });
  return new BarcodeDetector({ formats: [...FORMATS] });
}

export const createDetector = () => (cached ??= build().catch((e: unknown) => { cached = undefined; throw e; }));

export function cameraError(error: unknown): string {
  if (!window.isSecureContext || !navigator.mediaDevices) return 'Kamera butuh HTTPS atau localhost.';
  const name = (error as DOMException).name;
  if (name === 'NotAllowedError') return 'Izin kamera ditolak. Aktifkan izin kamera di pengaturan browser.';
  if (name === 'NotFoundError') return 'Kamera tidak ditemukan.';
  if (name === 'NotReadableError') return 'Kamera sedang dipakai aplikasi lain.';
  return `Kamera gagal dibuka: ${(error as Error).message}`;
}
