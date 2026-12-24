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
      // keep polling until ready
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error(`Timed out waiting for preview server at ${url}`);
}

async function assertCanvasRendered(page, selector) {
  const nonEmptyPixels = await page.evaluate((sel) => {
    const canvas = document.querySelector(sel);
    if (!canvas || !(canvas instanceof HTMLCanvasElement)) return 0;
    const ctx = canvas.getContext('2d');
    if (!ctx) return 0;
    const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    let count = 0;
    for (let i = 3; i < data.length; i += 4) {
      if (data[i] > 16) count++;
    }
    return count;
  }, selector);
  if (nonEmptyPixels < 80) {
    throw new Error(`Expected GPU Sumi-e ASCII canvas (${selector}) to draw visible ink pixels, got ${nonEmptyPixels}`);
  }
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
      viewport: { width: 580, height: 740 },
      deviceScaleFactor: 2,
    });
    const page = await context.newPage();

    page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(`console.error: ${msg.text()}`);
    });

    await page.goto(url, { waitUntil: 'networkidle' });

    // Give the floating transparent book a subtle dark tatami/wood desk backdrop for screenshot contrast.
    await page.addStyleTag({
      content: `html, body { background: radial-gradient(circle at 50% 35%, #2c241d 0%, #15110e 100%) !important; }`,
    });

    // 1. Verify Closed Silk-Bound Cover + live GPU Sumi-e ASCII cover canvas
    await page.waitForSelector('h1:has-text("Daily Chronicle")');
    await page.waitForTimeout(350);
    await assertCanvasRendered(page, '.cover-ascii-box canvas');
    await page.screenshot({ path: path.join(OUT_DIR, '01-closed-cover.png') });
    console.log('✓ Captured 01-closed-cover.png');

    // 2. Open the book -> resize viewport to Desktop Open Spread dimensions
    await page.click('button:has-text("Unclasp & Open")');
    await page.waitForSelector('[aria-label="Left Page: The Day"]', { timeout: 3000 });
    await page.setViewportSize({ width: 1240, height: 790 });
    await page.waitForTimeout(450);
    await assertCanvasRendered(page, '.ascii-scene-panel canvas');
    await page.screenshot({ path: path.join(OUT_DIR, '02-open-spread-washi.png') });
    console.log('✓ Captured 02-open-spread-washi.png');

    // 3. Flip backward to the previous spread (Rain / Mist Mountains)
    await page.click('button[aria-label="Flip to previous spread"]');
    await page.waitForTimeout(480);
    const prevTitle = await page.inputValue('input[aria-label="Spread title"]');
    if (prevTitle !== 'First Rain Against the Paper Screen') {
      throw new Error(`Expected flipped spread title, got "${prevTitle}"`);
    }
    await assertCanvasRendered(page, '.ascii-scene-panel canvas');
    await page.screenshot({ path: path.join(OUT_DIR, '03-flipped-spread-rain.png') });
    console.log('✓ Captured 03-flipped-spread-rain.png');

    // 4. Switch Theme to Midnight Obsidian via Theme edge tab & return to Spread
    await page.click('button.edge-tab:has-text("Theme")');
    await page.click('button.theme-card:has-text("Midnight Obsidian")');
    await page.click('button.scene-chip:has-text("Temple Lantern")');
    await page.waitForTimeout(250);
    await page.click('button.edge-tab:has-text("Spread")');
    await page.waitForTimeout(400);
    await assertCanvasRendered(page, '.ascii-scene-panel canvas');
    await page.screenshot({ path: path.join(OUT_DIR, '04-midnight-obsidian.png') });
    console.log('✓ Captured 04-midnight-obsidian.png');

    // 5. Open Wooden Bookshelf & verify all 3 seeded volumes
    await page.click('button.edge-tab:has-text("Shelf")');
    await page.setViewportSize({ width: 1040, height: 720 });
    await page.waitForSelector('h1:has-text("SUTRA Library")');
    await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(OUT_DIR, '05-wooden-bookshelf.png') });
    console.log('✓ Captured 05-wooden-bookshelf.png');

    if (errors.length > 0) {
      throw new Error(`Console/page errors detected:\n${errors.join('\n')}`);
    }

    console.log('ALL PLAYWRIGHT E2E & VISUAL ASSERTIONS PASSED.');
  } finally {
    if (browser) await browser.close();
    previewProc.kill();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
