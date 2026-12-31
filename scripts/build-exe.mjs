// Hasil: dist/kasirin/{kasirin.exe, web/, migrations/}. Folder data/ dan .env di sana tidak pernah disentuh.
import { execFileSync } from 'node:child_process';
import { cpSync, rmSync, writeFileSync } from 'node:fs';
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
