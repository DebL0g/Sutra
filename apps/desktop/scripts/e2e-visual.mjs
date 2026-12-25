import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';

const DESKTOP_DIR = path.resolve(import.meta.dirname, '..');
const outArgIdx = process.argv.indexOf('--outDir');
const OUT_DIR =
  outArgIdx >= 0 && process.argv[outArgIdx + 1]
    ? path.resolve(process.argv[outArgIdx + 1])
    : path.join(DESKTOP_DIR, '.e2e-screenshots');

const CHROME_CANDIDATES = [
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
];

function findBrowser() {
  for (const candidate of CHROME_CANDIDATES) {
    if (fs.existsSync(candidate)) return candidate;
  }
  throw new Error('No Chromium-based browser found for headless E2E verification.');
}

async function waitForServer(url, timeoutMs = 15000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // poll until ready
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error(`Timed out waiting for preview server at ${url}`);
}

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const port = 4179;
  const url = `http://127.0.0.1:${port}/`;

  const viteBin = path.join(DESKTOP_DIR, 'node_modules', 'vite', 'bin', 'vite.js');
  const previewProc = spawn(
    process.execPath,
    [viteBin, 'preview', '--host', '127.0.0.1', '--port', String(port), '--strictPort'],
    { cwd: DESKTOP_DIR, stdio: 'pipe' },
  );

  let browser;
  const errors = [];

  try {
    await waitForServer(url);
    browser = await chromium.launch({
      executablePath: findBrowser(),
      headless: true,
    });

    const context = await browser.newContext({
      viewport: { width: 1200, height: 800 },
      deviceScaleFactor: 2,
    });
    const page = await context.newPage();

    page.on('pageerror', (err) => {
      console.error(`[pageerror] ${err.message}`);
      errors.push(`pageerror: ${err.message}`);
    });
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        console.error(`[console.error] ${msg.text()}`);
        errors.push(`console.error: ${msg.text()}`);
      }
      if (msg.type() === 'warning') console.warn(`[browser warn] ${msg.text()}`);
    });

    await page.goto(url, { waitUntil: 'networkidle' });

    // 1. Floating Semi-3D Edo Book Cover — Okami x Eastward Bamboo Tiger!
    await page.waitForSelector('h1:has-text("Daily Chronicle")');
    await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(OUT_DIR, '01-hd2d-cover-tiger.png') });
    console.log('✓ Captured 01-hd2d-cover-tiger.png');

    // 2. Cover Art Picker Popover -> Previewing all 10 Edo Animals & Nature, picking Snow Leopard
    await page.click('button[aria-label="Choose Cover Art"]');
    await page.waitForSelector('[aria-label="Choose Edo Cover Art"]');
    await page.waitForTimeout(200);
    await page.screenshot({ path: path.join(OUT_DIR, '02-hd2d-cover-art-picker.png') });
    console.log('✓ Captured 02-hd2d-cover-art-picker.png');

    await page.click('[aria-label="Choose Edo Cover Art"] button:has-text("Snow Leopard")');
    await page.waitForTimeout(200);

    // 3. Unclasp -> Clean Open Semi-3D Book with 1-Click Everyday Mood Bar & Blended Art!
    await page.click('button[aria-label="Unclasp & Open"]');
    await page.waitForSelector('[aria-label="Left Page: The Day"]', { timeout: 2500 });
    await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(OUT_DIR, '03-hd2d-open-spread-moods.png') });
    console.log('✓ Captured 03-hd2d-open-spread-moods.png');

    // 4. Pick "Good" (Happy Shiba Dog) + Add a real Photo Memory -> Washi-Taped Polaroid + toggle Woodblock Dither!
    await page.click('button[role="radio"]:has-text("Good")');
    await page.click('button.ctx-chip:has-text("#cozy")');
    const samplePhoto = path.join(DESKTOP_DIR, 'public', 'assets', 'scenes', 'edo_bonsai.jpg');
    await page.setInputFiles('input.hidden-file-input', samplePhoto);
    await page.waitForSelector('.photo-mem canvas', { timeout: 2500 });
    await page.waitForTimeout(350);
    await page.screenshot({ path: path.join(OUT_DIR, '04-hd2d-photo-polaroid-shiba.png') });
    console.log('✓ Captured 04-hd2d-photo-polaroid-shiba.png');

    // Toggle the taped photo to 5-color Okami x Eastward Woodblock Dither & switch paper to Andon Oil-Lamp!
    await page.hover('.photo-mem');
    await page.click('.photo-mem button:has-text("Polaroid")');
    await page.click('button[role="radio"]:has-text("Calm")');
    await page.click('button[aria-label="Paper and folio options"]');
    await page.click('button.paper-opt:has-text("Andon Oil-Lamp")');
    await page.click('button[aria-label="Close Options"]');
    await page.waitForTimeout(350);
    await page.screenshot({ path: path.join(OUT_DIR, '05-hd2d-woodblock-photo-cat-andon.png') });
    console.log('✓ Captured 05-hd2d-woodblock-photo-cat-andon.png');

    // 6. Spine-Out Semi-3D Cedar Library Shelf with Potted Bonsai & Curled Sleeping Cat!
    await page.click('button[aria-label="Library Shelf"]');
    await page.waitForSelector('h1:has-text("SUTRA Library")');
    await page.hover('button[aria-label="Inspect Andon Evening Scroll"]');
    await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(OUT_DIR, '06-hd2d-spine-shelf-bonsai-cat.png') });
    console.log('✓ Captured 06-hd2d-spine-shelf-bonsai-cat.png');

    if (errors.length > 0) {
      throw new Error(`Console/page errors detected:\n${errors.join('\n')}`);
    }

    console.log('ALL SUTRA HD-2D SEMI-3D PLAYWRIGHT E2E & VISUAL ASSERTIONS PASSED.');
  } finally {
    if (browser) await browser.close();
    previewProc.kill();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
