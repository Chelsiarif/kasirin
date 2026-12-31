export const rp = (n: number) => `${n < 0 ? '-' : ''}Rp${Math.abs(n).toLocaleString('id-ID')}`;
export const angka = (n: number) => n.toLocaleString('id-ID');
export const waktu = (ms: number) => new Date(ms).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' });
export const digits = (v: string) => Math.min(Number(v.replace(/\D/g, '')) || 0, 999_999_999_999);
export const uuid = () => crypto.randomUUID();
