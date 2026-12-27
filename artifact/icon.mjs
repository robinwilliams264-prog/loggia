// Zeichnet die Icon-Dateien neu: node artifact/icon.mjs (braucht Playwright)
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { logoSVG } from '../public/figs.js';
const { chromium } = createRequire(import.meta.url)('playwright'), b = await chromium.launch();
for (const n of [180, 192, 512]) {
  const p = await b.newPage({ viewport: { width: n, height: n } });
  await p.setContent(`<body style="margin:0">${logoSVG(n, 0).replace('<svg ', '<svg style="display:block" ')}`); // Ecken rundet das Handy selbst
  await p.screenshot({ path: fileURLToPath(new URL(`../public/loggia-${n}.png`, import.meta.url)) });
}
await b.close();
