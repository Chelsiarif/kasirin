/** Awal hari (waktu lokal) untuk `daysAgo` hari yang lalu. */
export function startOfDay(ms: number, daysAgo = 0): number {
  const d = new Date(ms);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - daysAgo);
  return d.getTime();
}

export const dayLabel = (ms: number) => {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/** CSV untuk spreadsheet. Teks berawalan = + - @ diberi kutip agar tidak dieksekusi sebagai rumus. */
export function toCsv(rows: (string | number)[][]): string {
  const cell = (v: string | number) => {
    let s = String(v);
    if (typeof v === 'string' && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
    return `"${s.replaceAll('"', '""')}"`;
  };
  return rows.map((r) => r.map(cell).join(',')).join('\r\n');
}

/** Kode internal EAN-13 berawalan 2 (khusus pemakaian dalam toko) untuk barang tanpa barcode. */
export function internalEan13(random: () => number = Math.random): string {
  const body = `2${Array.from({ length: 11 }, () => Math.floor(random() * 10)).join('')}`;
  const sum = [...body].reduce((s, d, i) => s + Number(d) * (i % 2 ? 3 : 1), 0);
  return body + ((10 - (sum % 10)) % 10);
}
