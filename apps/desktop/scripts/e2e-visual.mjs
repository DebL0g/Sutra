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

async function assertWebGlAsciiRendered(page, selector) {
  const stats = await page.evaluate((sel) => {
    const canvas = document.querySelector(sel);
    if (!canvas || !(canvas instanceof HTMLCanvasElement)) {
      return { ok: false, reason: 'canvas not found' };
    }
    const gl = canvas.getContext('webgl2');
    if (!gl) {
      return { ok: false, reason: 'webgl2 context missing' };
    }
    const w = canvas.width;
    const h = canvas.height;
    const pixels = new Uint8Array(w * h * 4);
    gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, pixels);

    let inked = 0;
    for (let i = 3; i < pixels.length; i += 16) {
      if (pixels[i] > 32) inked++;
    }
    return { ok: inked > 120, width: w, height: h, inkedSamples: inked };
  }, selector);

  if (!stats.ok) {
    throw new Error(`WebGL2 ASCII canvas check failed for ${selector}: ${JSON.stringify(stats)}`);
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
      args: ['--enable-webgl', '--use-gl=angle', '--enable-unsafe-swiftshader'],
    });

    const context = await browser.newContext({
      viewport: { width: 1180, height: 830 },
      deviceScaleFactor: 2,
    });
    const page = await context.newPage();

    page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(`console.error: ${msg.text()}`);
      if (msg.type() === 'warning') console.warn(`[browser warn] ${msg.text()}`);
    });

    await page.goto(url, { waitUntil: 'networkidle' });

    // 1. Floating Mottled Aizome Wahon Book Cover Only (with thin Yotsume-toji thread & Ezōshi ASCII)
    await page.waitForSelector('h1:has-text("Daily Chronicle")');
    await page.waitForTimeout(650);
    await assertWebGlAsciiRendered(page, '.ezoshi-washi-plate canvas');
    await page.screenshot({ path: path.join(OUT_DIR, '01-cover-wahon-floating.png') });
    console.log('✓ Captured 01-cover-wahon-floating.png');

    // 2. Unclasp & Open -> Sunlit Fukurotoji Spread + Stamped Cute-Edo Feelings directly on Washi!
    await page.click('button[aria-label="Unclasp & Open"]');
    await page.waitForSelector('[aria-label="Left Page: The Day"]', { timeout: 3000 });
    await page.waitForTimeout(650);
    await assertWebGlAsciiRendered(page, '.sumi-art-box canvas');
    await page.screenshot({ path: path.join(OUT_DIR, '02-open-fukurotoji-stamps.png') });
    console.log('✓ Captured 02-open-fukurotoji-stamps.png');

    // 3. Open Painted Wooden Suzuribako Box -> Red Shuniku Dish + 8 Cute-Edo Woodblock Stamps!
    await page.click('button.charm-slip:has-text("Stamps & Feelings")');
    await page.waitForSelector('.wooden-suzuribako');
    // Stamp the adorable Black Cat in Crimson Silk right onto the page!
    await page.click('button[aria-label="Cozy Joy (Silk Neko)"]');
    await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(OUT_DIR, '03-suzuribako-shuniku-stamps.png') });
    console.log('✓ Captured 03-suzuribako-shuniku-stamps.png');

    // 4. Close Suzuribako to inspect the stamped Black Neko + Moon Crane + Camellia + Shiba right on the Washi!
    await page.click('button.lid-close');
    await page.waitForTimeout(250);
    await page.screenshot({ path: path.join(OUT_DIR, '04-washi-stamped-neko.png') });
    console.log('✓ Captured 04-washi-stamped-neko.png');

    // 5. Paper & Living Ink Gallery -> Great Wave in Directional ASCII + Kanji-Wash Cloud Dragon
    await page.click('button.edge-slip:has-text("Paper")');
    await page.click('button.scene-btn:has-text("Great Wave")');
    await page.click('button.ink-mode-btn:has-text("ASCII")');
    await page.waitForTimeout(550);
    await assertWebGlAsciiRendered(page, '.sumi-art-box.gallery canvas');
    await page.screenshot({ path: path.join(OUT_DIR, '05-great-wave-ascii.png') });
    console.log('✓ Captured 05-great-wave-ascii.png');

    // 6. Andon Evening (Warm Candlelit Amber) + Previous Spread (Tea Spirit & Rain Wagasa Stamps + Unfolded Flap)
    await page.click('button.palette-opt:has-text("Andon Evening")');
    await page.click('button.ink-mode-btn:has-text("Braille 8×")');
    await page.click('button.edge-slip:has-text("Spread")');
    await page.click('button[aria-label="Flip to previous spread"]');
    await page.waitForTimeout(700);
    await page.click('button.flap-toggle');
    await page.waitForTimeout(350);
    await assertWebGlAsciiRendered(page, '.sumi-art-box canvas');
    await page.screenshot({ path: path.join(OUT_DIR, '06-andon-tea-rain-stamps.png') });
    console.log('✓ Captured 06-andon-tea-rain-stamps.png');

    // 7. 3D-Perspective Edo Bamboo & Cedar Shodana Bookshelf (with bonsai, lacquer box, stacked & upright Wahon books!)
    await page.click('button.edge-slip:has-text("Shelf")');
    await page.waitForSelector('h1:has-text("SUTRA Library")');
    await page.waitForTimeout(450);
    await page.screenshot({ path: path.join(OUT_DIR, '07-edo-shodana-shelf.png') });
    console.log('✓ Captured 07-edo-shodana-shelf.png');

    if (errors.length > 0) {
      throw new Error(`Console/page errors detected:\n${errors.join('\n')}`);
    }

    console.log('ALL SUTRA V0.3 PLAYWRIGHT WEBGL2 E2E & VISUAL ASSERTIONS PASSED.');
  } finally {
    if (browser) await browser.close();
    previewProc.kill();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
