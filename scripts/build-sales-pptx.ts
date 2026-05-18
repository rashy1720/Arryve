import puppeteer from 'puppeteer-core';
import * as pptxgenModule from 'pptxgenjs';
import fs from 'fs';
import path from 'path';

/* Build a PPTX of the SALES deck (pitchsales.html) from real screenshots
   of each rendered slide. The deck's print CSS (src/pitch.css @media print)
   forces every .deck-slide to opacity:1 / position:relative / full-viewport,
   so dispatching `beforeprint` renders all slides at once; we then screenshot
   each .deck-slide element at an exact 16:9 box and drop one full-bleed image
   per PPTX slide (13.333in × 7.5in widescreen — same aspect, no distortion).

   Usage: DECK_URL defaults to the running dev server.
     DECK_URL=http://localhost:3001/pitchsales.html npx tsx scripts/build-sales-pptx.ts
*/

const pptxgen: any =
  (pptxgenModule as any).default?.default ??
  (pptxgenModule as any).default ??
  pptxgenModule;

const URL = process.env.DECK_URL ?? 'http://localhost:3001/pitchsales.html';
const CHROME =
  process.env.CHROME_PATH ??
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

/* 16:9 capture box. 1600×900 × dsf2 → 3200×1800 PNG, maps 1:1 onto the
   13.333in×7.5in widescreen PPTX page (also 16:9) with no distortion. */
const VW = 1600;
const VH = 900;
const SHOT_DIR = path.resolve(
  process.cwd(),
  'output',
  process.env.SHOT_SUBDIR ?? 'sales-shots',
);

async function main() {
  fs.mkdirSync(SHOT_DIR, { recursive: true });

  console.log(`Opening ${URL} …`);
  const browser = await puppeteer.launch({
    executablePath: CHROME,
    headless: 'new' as any,
    args: ['--no-sandbox', '--disable-gpu', '--font-render-hinting=none'],
  });
  const page = await browser.newPage();
  await page.setViewport({ width: VW, height: VH, deviceScaleFactor: 2 });

  /* The PMS strip uses remote gstatic favicons; in a headless capture they
     don't resolve and render as blank chips. Abort them so BrandLogo's
     built-in onError fallback paints the clean serif text chips instead. */
  await page.setRequestInterception(true);
  page.on('request', (req) => {
    if (req.url().includes('gstatic.com')) req.abort();
    else req.continue();
  });

  await page.goto(URL, { waitUntil: 'networkidle0', timeout: 60_000 });
  await page.evaluateHandle('document.fonts.ready');

  /* Pin each .deck-slide to an exact 16:9 box so element screenshots are
     uniform. overflow:hidden mirrors the on-screen slide (md:overflow-hidden)
     so any content that doesn't fit is visible as clipping during QA. */
  await page.addStyleTag({
    content: `
      @media print {
        html, body { width: ${VW}px; }
        .deck-slide {
          width: ${VW}px !important;
          height: ${VH}px !important;
          min-height: ${VH}px !important;
          overflow: hidden !important;
        }
      }
    `,
  });

  /* The React deck switches into print mode (renders all slides) on the
     `beforeprint` event; puppeteer won't fire it on its own. */
  await page.emulateMediaType('print');
  await page.evaluate(() => window.dispatchEvent(new Event('beforeprint')));
  await new Promise((r) => setTimeout(r, 2500));

  const slides = await page.$$('.deck-slide');
  console.log(`Found ${slides.length} slides.`);
  if (slides.length === 0) throw new Error('No .deck-slide elements found.');

  const shotPaths: string[] = [];
  for (let i = 0; i < slides.length; i++) {
    const out = path.join(SHOT_DIR, `sales-${String(i + 1).padStart(2, '0')}.png`);
    await slides[i].screenshot({ path: out });
    shotPaths.push(out);
    console.log(`  ✓ slide ${i + 1} → ${path.basename(out)}`);
  }

  await browser.close();

  /* Assemble PPTX: one full-bleed screenshot per widescreen slide. */
  const pres = new pptxgen();
  pres.layout = 'LAYOUT_WIDE'; // 13.333in × 7.5in (16:9)
  pres.title = 'Arryve — Sales pitch';
  pres.author = 'Arryve';
  pres.company = 'Arryve';

  for (const shot of shotPaths) {
    const s = pres.addSlide();
    s.addImage({ path: shot, x: 0, y: 0, w: 13.333, h: 7.5 });
  }

  const outPath = path.resolve(
    process.cwd(),
    process.env.OUT_PPTX ?? 'arryve-sales-pitch.pptx',
  );
  await pres.writeFile({ fileName: outPath });
  console.log(`✓ Wrote ${outPath} (${shotPaths.length} slides)`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
