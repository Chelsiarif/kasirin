// Hasil: dist/kasirin/{kasirin.exe, kasirin.ico, web/, migrations/}. Folder data/ dan .env di sana tidak pernah disentuh.
import { execFileSync } from 'node:child_process';
import { cpSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { build } from 'rolldown';

await build({
  input: 'backend/src/main.ts',
  platform: 'node',
  output: { file: '.cache/exe/main.mjs', format: 'esm', codeSplitting: false },
});
writeFileSync('.cache/exe/sea.json', JSON.stringify({
  main: '.cache/exe/main.mjs',
  mainFormat: 'module',
  output: 'dist/kasirin/kasirin.exe',
  disableExperimentalSEAWarning: true,
}));
rmSync('dist/kasirin/web', { recursive: true, force: true });
cpSync('frontend/dist', 'dist/kasirin/web', { recursive: true });
rmSync('dist/kasirin/migrations', { recursive: true, force: true });
cpSync('backend/src/infrastructure/sqlite/migrations', 'dist/kasirin/migrations', { recursive: true });
execFileSync(process.execPath, ['--build-sea', '.cache/exe/sea.json'], { stdio: 'inherit' });

// Ikon shortcut/installer: berkas .ico boleh membungkus PNG apa adanya.
const png = readFileSync('frontend/public/icon-192.png');
const head = Buffer.alloc(22);
head.writeUInt16LE(1, 2); // jenis: ikon
head.writeUInt16LE(1, 4); // jumlah gambar
head.writeUInt8(192, 6);
head.writeUInt8(192, 7);
head.writeUInt16LE(1, 10);
head.writeUInt16LE(32, 12);
head.writeUInt32LE(png.length, 14);
head.writeUInt32LE(head.length, 18);
writeFileSync('dist/kasirin/kasirin.ico', Buffer.concat([head, png]));
