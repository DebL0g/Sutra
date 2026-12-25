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
      viewport: { width: 1240, height: 820 },
      deviceScaleFactor: 2,
    });
    const page = await context.newPage();

    page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(`console.error: ${msg.text()}`);
      if (msg.type() === 'warning') console.warn(`[browser warn] ${msg.text()}`);
    });

    await page.goto(url, { waitUntil: 'networkidle' });

    // 1. Antique Aizome Cloth Cover on Cedar Desk with Ezōshi Washi ASCII Plate
    await page.waitForSelector('h1:has-text("Daily Chronicle")');
    await page.waitForTimeout(700);
    await assertWebGlAsciiRendered(page, '.ezoshi-washi-plate canvas');
    await page.screenshot({ path: path.join(OUT_DIR, '01-cover-antique-cloth.png') });
    console.log('✓ Captured 01-cover-antique-cloth.png');

    // 2. Unclasp & Open -> Pure Kozo Washi Spread + Stitched Inner Spine + Suzuribako Rail
    await page.click('button[aria-label="Unclasp & Open"]');
    await page.waitForSelector('[aria-label="Left Page: The Day"]', { timeout: 3000 });
    await page.waitForTimeout(700);
    await assertWebGlAsciiRendered(page, '.sumi-art-window canvas');
    await page.screenshot({ path: path.join(OUT_DIR, '02-open-kozo-plum-braille.png') });
    console.log('✓ Captured 02-open-kozo-plum-braille.png');

    // 3. Open Suzuribako Heart / Emotion Inkstone Workbench
    await page.click('button.charm-btn:has-text("Emotions")');
    await page.waitForSelector('.workbench-tray');
    await page.waitForTimeout(250);
    await page.screenshot({ path: path.join(OUT_DIR, '03-workbench-emotions.png') });
    console.log('✓ Captured 03-workbench-emotions.png');

    // 4. Open Insert Studio (Photo -> ASCII / Fusen / Voice / Brush)
    await page.click('button.charm-btn:has-text("Photo")');
    await page.waitForTimeout(250);
    await page.screenshot({ path: path.join(OUT_DIR, '04-workbench-insert.png') });
    console.log('✓ Captured 04-workbench-insert.png');
    await page.click('button.tray-close');

    // 5. Switch to Paper/Gallery -> Great Wave in Directional Calligraphic ASCII
    await page.click('button.edge-slip:has-text("Paper")');
    await page.click('button.scene-opt:has-text("Great Wave")');
    await page.click('button.mode-pill:has-text("ASCII")');
    await page.waitForTimeout(600);
    await assertWebGlAsciiRendered(page, '.sumi-art-window.gallery canvas');
    await page.screenshot({ path: path.join(OUT_DIR, '05-great-wave-ascii.png') });
    console.log('✓ Captured 05-great-wave-ascii.png');

    // 6. Song Dynasty Cloud Dragon in SUTRA Kanji-Wash Mode on Smoked Temple Sutra parchment
    await page.click('button.palette-card:has-text("Smoked Temple Sutra")');
    await page.click('button.scene-opt:has-text("Cloud Dragon")');
    await page.click('button.mode-pill:has-text("漢字 Wash")');
    await page.waitForTimeout(600);
    await assertWebGlAsciiRendered(page, '.sumi-art-window.gallery canvas');
    await page.screenshot({ path: path.join(OUT_DIR, '06-cloud-dragon-kanji.png') });
    console.log('✓ Captured 06-cloud-dragon-kanji.png');

    // 7. Andon Evening (Candlelit Amber Antique Paper) + Crane & Pine + Unfolded Secret Flap
    await page.click('button.palette-card:has-text("Andon Evening")');
    await page.click('button.mode-pill:has-text("Braille 8×")');
    await page.click('button.edge-slip:has-text("Spread")');
    await page.click('button[aria-label="Flip to previous spread"]');
    await page.waitForTimeout(750);
    await page.click('button.flap-toggle');
    await page.waitForTimeout(450);
    await assertWebGlAsciiRendered(page, '.sumi-art-window canvas');
    await page.screenshot({ path: path.join(OUT_DIR, '07-andon-crane-flap.png') });
    console.log('✓ Captured 07-andon-crane-flap.png');

    // 8. Cedar Wooden Library Shelf with Real Photographed Antique Cloth Covers
    await page.click('button.edge-slip:has-text("Shelf")');
    await page.waitForSelector('h1:has-text("SUTRA Library")');
    await page.waitForTimeout(400);
    await page.screenshot({ path: path.join(OUT_DIR, '08-cedar-library.png') });
    console.log('✓ Captured 08-cedar-library.png');

    if (errors.length > 0) {
      throw new Error(`Console/page errors detected:\n${errors.join('\n')}`);
    }

    console.log('ALL SUTRA V0.2 PLAYWRIGHT WEBGL2 E2E & VISUAL ASSERTIONS PASSED.');
  } finally {
    if (browser) await browser.close();
    previewProc.kill();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
