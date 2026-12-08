// Copies the PDF.js browser worker and runtime assets (wasm image decoders,
// CMaps, standard fonts, ICC profiles) from the installed pdfjs-dist into
// public/pdfjs/, so they always match the installed library version.
// Runs on `npm install` (postinstall). public/pdfjs is generated, not committed.
import { cpSync, mkdirSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';

const require = createRequire(import.meta.url);
const pdfjsRoot = path.dirname(require.resolve('pdfjs-dist/package.json'));
const target = path.resolve('public/pdfjs');

rmSync(target, { recursive: true, force: true });
mkdirSync(target, { recursive: true });

for (const dir of ['cmaps', 'iccs', 'standard_fonts', 'wasm']) {
  cpSync(path.join(pdfjsRoot, dir), path.join(target, dir), { recursive: true });
}
cpSync(path.join(pdfjsRoot, 'build/pdf.worker.min.mjs'), path.join(target, 'pdf.worker.min.mjs'));

console.log(`[pdfjs] assets copied to ${path.relative(process.cwd(), target)}`);
