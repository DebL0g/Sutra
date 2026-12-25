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

    // Give the dark twilight backdrop in headless preview so floating transparent book + golden sunbeams read richly!
    await page.addStyleTag({
      content:
        'body { background: radial-gradient(ellipse at 50% 35%, #2b2421 0%, #191417 58%, #110e12 100%) !important; }',
    });

    // 1. Floating Semi-3D Book Cover — Hokusai Great Wave High-Render ASCII + Octopath Parallax!
    await page.waitForSelector('h1:has-text("Daily Chronicle")');
    await page.mouse.move(780, 290);
    await page.waitForTimeout(350);
    await page.screenshot({ path: path.join(OUT_DIR, '01-hd2d-cover-great-wave.png') });
    console.log('✓ Captured 01-hd2d-cover-great-wave.png');

    // 2. 15-Masterpiece High-Render Edo ASCII Cover Picker -> Pick Crimson Spider Lily
    await page.click('button[aria-label="Choose Cover Art"]');
    await page.waitForSelector('[aria-label="Choose Edo Cover Art"]');
    await page.waitForTimeout(240);
    await page.screenshot({ path: path.join(OUT_DIR, '02-hd2d-cover-ascii-picker.png') });
    console.log('✓ Captured 02-hd2d-cover-ascii-picker.png');

    await page.click('[aria-label="Choose Edo Cover Art"] button:has-text("Crimson Spider Lily")');
    await page.waitForTimeout(260);
    await page.screenshot({ path: path.join(OUT_DIR, '02b-hd2d-cover-spider-lily.png') });
    console.log('✓ Captured 02b-hd2d-cover-spider-lily.png');

    // 3. Unclasp -> Open Semi-3D Spread with High-Render Edo ASCII Banner & Eastward Kanji Mood Bar
    await page.click('button[aria-label="Unclasp and open book"]');
    await page.waitForSelector('[aria-label="Left Page: The Day"]', { timeout: 2500 });
    await page.waitForTimeout(320);
    await page.screenshot({ path: path.join(OUT_DIR, '03-hd2d-open-spread-ascii.png') });
    console.log('✓ Captured 03-hd2d-open-spread-ascii.png');

    // 4. Pick "Great" (Red Fuji) + Upload a real photo -> Live Shiori High-Render Colored ASCII right on the page!
    await page.click('button[role="radio"]:has-text("Great")');
    await page.click('button.ctx-chip:has-text("#cozy")');
    const samplePhoto = path.join(DESKTOP_DIR, '.art-sources', 'crimson_cat.jpg');
    const fallbackPhoto = path.join(DESKTOP_DIR, 'public', 'assets', 'edo-ascii', 'great_wave-cover.png');
    await page.setInputFiles('input.hidden-file-input', fs.existsSync(samplePhoto) ? samplePhoto : fallbackPhoto);
    await page.waitForSelector('.photo-memory-card canvas', { timeout: 2500 });
    await page.waitForTimeout(400);
    await page.screenshot({ path: path.join(OUT_DIR, '04-hd2d-photo-high-render-ascii.png') });
    console.log('✓ Captured 04-hd2d-photo-high-render-ascii.png');

    // 5. Switch Photo to Washi Polaroid, pick "Calm" (Window Cat at Asakusa), switch paper to Andon Oil-Lamp & preview Ink Font picker!
    await page.hover('.photo-memory-card');
    await page.click('.photo-memory-card button:has-text("ASCII")');
    await page.click('button[role="radio"]:has-text("Calm")');
    await page.click('button[aria-label="Paper and folio options"]');
    await page.click('button.paper-opt:has-text("Andon Oil-Lamp")');
    await page.waitForTimeout(260);
    await page.screenshot({ path: path.join(OUT_DIR, '05a-hd2d-ink-font-switcher.png') });
    console.log('✓ Captured 05a-hd2d-ink-font-switcher.png');
    await page.click('button.paper-opt:has-text("Sumi Brush")');
    await page.click('button[aria-label="Close Options"]');
    await page.waitForTimeout(380);
    await page.screenshot({ path: path.join(OUT_DIR, '05-hd2d-photo-polaroid-andon.png') });
    console.log('✓ Captured 05-hd2d-photo-polaroid-andon.png');

    // 6. Chigaidana Two-Tier Edo Study Library Shelf — Golden Dusk + Live ASCII Easel
    await page.click('button[aria-label="Open Library Shelf"]');
    await page.waitForSelector('h1:has-text("SUTRA Library")');
    await page.hover('button[aria-label="Select Andon Evening Scroll"]');
    await page.mouse.move(620, 380);
    await page.waitForTimeout(350);
    await page.screenshot({ path: path.join(OUT_DIR, '06-hd2d-chigaidana-shelf-dusk.png') });
    console.log('✓ Captured 06-hd2d-chigaidana-shelf-dusk.png');

    // 7. Toggle Shelf Lighting -> Moonlit Shoji + Glowing Warm Andon Lantern!
    await page.click('button[aria-label="Toggle shelf lighting between Golden Dusk and Moonlit Shoji"]');
    await page.hover('button[aria-label="Select Unsent Letters"]');
    await page.waitForTimeout(350);
    await page.screenshot({ path: path.join(OUT_DIR, '07-hd2d-chigaidana-shelf-moonlit.png') });
    console.log('✓ Captured 07-hd2d-chigaidana-shelf-moonlit.png');

    // 8. Open Encrypted Sync & Vault Lock Modal directly from the Moonlit Shelf
    await page.click('button[aria-label="Open Sync and Vault Lock"]');
    await page.waitForSelector('[aria-label="Encrypted Sync and Vault Lock"]');
    await page.waitForTimeout(240);
    await page.screenshot({ path: path.join(OUT_DIR, '08-hd2d-sync-vault-modal.png') });
    console.log('✓ Captured 08-hd2d-sync-vault-modal.png');

    // 9. Close Sync Modal and open Koyomi Mood Almanac & Time Capsules on Desktop!
    await page.click('button[aria-label="Close Sync Dialog"]');
    await page.click('button[aria-label="Open Koyomi Mood Almanac"]');
    await page.waitForSelector('[aria-label="Koyomi Mood Almanac"]');
    await page.waitForTimeout(240);
    await page.screenshot({ path: path.join(OUT_DIR, '09-hd2d-koyomi-almanac.png') });
    console.log('✓ Captured 09-hd2d-koyomi-almanac.png');

    const toastCount = await page.locator('.error-toast').count();
    if (toastCount > 0) {
      const msg = await page.locator('.error-toast').first().textContent();
      throw new Error(`Unexpected error toast rendered in UI: ${msg}`);
    }

    if (errors.length > 0) {
      throw new Error(`Console/page errors detected:\n${errors.join('\n')}`);
    }

    console.log('ALL SUTRA HD-2D OKAMI x EASTWARD x OCTOPATH PLAYWRIGHT E2E ASSERTIONS PASSED.');
  } finally {
    if (browser) await browser.close();
    previewProc.kill();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
