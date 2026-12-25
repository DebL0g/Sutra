/**
 * Crafts 5 authentic antique Edo Wahon paper & woodblock cover textures
 * from our high-res mulberry & cloth fiber assets using Chromium Canvas2D.
 */
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';

const DESKTOP_DIR = path.resolve(import.meta.dirname, '..');
const MAT_DIR = path.join(DESKTOP_DIR, 'public', 'assets', 'materials');

const CHROME_CANDIDATES = [
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
];

function findBrowser() {
  for (const c of CHROME_CANDIDATES) {
    if (fs.existsSync(c)) return c;
  }
  throw new Error('No Chromium browser found');
}

function readAsDataUrl(filePath) {
  const b64 = fs.readFileSync(filePath).toString('base64');
  return `data:image/jpeg;base64,${b64}`;
}

async function main() {
  const washiUrl = readAsDataUrl(path.join(MAT_DIR, 'washi_kozo.jpg'));
  const aizomeUrl = readAsDataUrl(path.join(MAT_DIR, 'aizome_cloth.jpg'));
  const hempUrl = readAsDataUrl(path.join(MAT_DIR, 'hemp_cover.jpg'));

  const browser = await chromium.launch({
    executablePath: findBrowser(),
    headless: true,
  });

  try {
    const page = await browser.newPage();
    const outputs = await page.evaluate(
      async ({ washiUrl, aizomeUrl, hempUrl }) => {
        function loadImg(src) {
          return new Promise((resolve, reject) => {
            const img = new Image();
            img.onload = () => resolve(img);
            img.onerror = reject;
            img.src = src;
          });
        }

        const [washiImg, aizomeImg, hempImg] = await Promise.all([
          loadImg(washiUrl),
          loadImg(aizomeUrl),
          loadImg(hempUrl),
        ]);

        const SIZE = 1024;
        function makeCanvas() {
          const c = document.createElement('canvas');
          c.width = SIZE;
          c.height = SIZE;
          return c;
        }

        // 1. Bright clean sunlit antique Edo Fukurotoji Washi paper (like refs 3, 4, 7)
        const cWashi = makeCanvas();
        const gW = cWashi.getContext('2d');
        gW.fillStyle = '#f5ede0';
        gW.fillRect(0, 0, SIZE, SIZE);
        gW.globalAlpha = 0.28;
        gW.filter = 'brightness(1.18) contrast(0.92) saturate(0.75)';
        gW.drawImage(washiImg, 0, 0, SIZE, SIZE);
        gW.filter = 'none';
        // Subtle sunome laid bamboo screen horizontal ribs
        gW.globalAlpha = 1;
        gW.strokeStyle = 'rgba(135, 112, 82, 0.045)';
        gW.lineWidth = 1;
        for (let y = 0; y < SIZE; y += 6) {
          gW.beginPath();
          gW.moveTo(0, y + 0.5);
          gW.lineTo(SIZE, y + 0.5);
          gW.stroke();
        }
        // Subtle fine organic kozo fiber wisps
        let seed = 1337;
        const rand = () => {
          seed = (seed * 16807) % 2147483647;
          return (seed - 1) / 2147483646;
        };
        gW.strokeStyle = 'rgba(155, 132, 98, 0.09)';
        for (let i = 0; i < 420; i++) {
          const x = rand() * SIZE;
          const y = rand() * SIZE;
          const len = 8 + rand() * 26;
          const ang = rand() * Math.PI * 2;
          gW.lineWidth = 0.5 + rand() * 0.8;
          gW.beginPath();
          gW.moveTo(x, y);
          gW.quadraticCurveTo(
            x + Math.cos(ang + 0.3) * len * 0.5,
            y + Math.sin(ang + 0.3) * len * 0.5,
            x + Math.cos(ang) * len,
            y + Math.sin(ang) * len,
          );
          gW.stroke();
        }

        // 2. Authentic worn antique mottled dusty Aizome Edo paper-cloth cover (like ref #6!)
        const cAizome = makeCanvas();
        const gA = cAizome.getContext('2d');
        gA.fillStyle = '#2d4b53';
        gA.fillRect(0, 0, SIZE, SIZE);
        gA.globalAlpha = 0.42;
        gA.filter = 'saturate(0.45) contrast(1.12)';
        gA.drawImage(aizomeImg, 0, 0, SIZE, SIZE);
        gA.filter = 'none';
        // Overlay soft cloud-mottled worn paper texture & pale fiber wear
        gA.globalCompositeOperation = 'overlay';
        gA.globalAlpha = 0.35;
        gA.drawImage(washiImg, 0, 0, SIZE, SIZE);
        gA.globalCompositeOperation = 'source-over';
        // Subtle organic indigo dye clouds
        for (let i = 0; i < 38; i++) {
          const cx = rand() * SIZE;
          const cy = rand() * SIZE;
          const rad = 70 + rand() * 180;
          const grad = gA.createRadialGradient(cx, cy, 8, cx, cy, rad);
          const light = i % 2 === 0;
          grad.addColorStop(0, light ? 'rgba(156, 184, 186, 0.12)' : 'rgba(18, 34, 42, 0.16)');
          grad.addColorStop(1, 'rgba(0,0,0,0)');
          gA.fillStyle = grad;
          gA.fillRect(cx - rad, cy - rad, rad * 2, rad * 2);
        }
        // Subtle aged fold creases & pale paper fleck speckles (like ref #6)
        gA.strokeStyle = 'rgba(215, 224, 218, 0.14)';
        gA.lineWidth = 1.2;
        for (let i = 0; i < 180; i++) {
          const x = rand() * SIZE;
          const y = rand() * SIZE;
          const len = 10 + rand() * 44;
          const ang = (rand() - 0.5) * 1.4;
          gA.beginPath();
          gA.moveTo(x, y);
          gA.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
          gA.stroke();
        }

        // 3. Authentic Edo Komon woodblock-patterned antique cream-sage cover (like ref #5!)
        const cKomon = makeCanvas();
        const gK = cKomon.getContext('2d');
        gK.drawImage(cWashi, 0, 0);
        gK.fillStyle = 'rgba(205, 194, 168, 0.35)';
        gK.fillRect(0, 0, SIZE, SIZE);
        // Subtle Edo maru-mon floral roundel woodblock print
        gK.strokeStyle = 'rgba(104, 102, 86, 0.28)';
        gK.fillStyle = 'rgba(116, 112, 92, 0.14)';
        const step = 92;
        for (let row = -1; row < 13; row++) {
          for (let col = -1; col < 13; col++) {
            const cx = col * step + (row % 2 ? step / 2 : 0);
            const cy = row * step;
            gK.lineWidth = 1.6;
            gK.beginPath();
            gK.arc(cx, cy, 31, 0, Math.PI * 2);
            gK.stroke();
            gK.lineWidth = 1;
            gK.beginPath();
            gK.arc(cx, cy, 24, 0, Math.PI * 2);
            gK.stroke();
            for (let p = 0; p < 8; p++) {
              const ang = (p * Math.PI) / 4;
              gK.beginPath();
              gK.ellipse(
                cx + Math.cos(ang) * 13,
                cy + Math.sin(ang) * 13,
                7,
                3.2,
                ang,
                0,
                Math.PI * 2,
              );
              gK.fill();
            }
            gK.beginPath();
            gK.arc(cx, cy, 4.5, 0, Math.PI * 2);
            gK.fill();
          }
        }

        // 4. Muted Edo faded coral-vermilion woodblock cloth with cream seigaiha waves
        const cSakura = makeCanvas();
        const gS = cSakura.getContext('2d');
        gS.fillStyle = '#9c483d';
        gS.fillRect(0, 0, SIZE, SIZE);
        gS.globalAlpha = 0.35;
        gS.globalCompositeOperation = 'multiply';
        gS.drawImage(hempImg, 0, 0, SIZE, SIZE);
        gS.globalCompositeOperation = 'source-over';
        gS.globalAlpha = 0.25;
        gS.drawImage(washiImg, 0, 0, SIZE, SIZE);
        gS.globalAlpha = 1;
        const sx = 88;
        const sy = 44;
        for (let row = -1; row < 26; row++) {
          for (let col = -1; col < 14; col++) {
            const cx = col * sx + (row % 2 ? sx / 2 : 0);
            const cy = row * sy;
            for (const [rad, colr] of [
              [40, 'rgba(246, 228, 200, 0.24)'],
              [30, 'rgba(232, 196, 136, 0.22)'],
              [20, 'rgba(246, 228, 200, 0.22)'],
            ]) {
              gS.strokeStyle = colr;
              gS.lineWidth = 1.8;
              gS.beginPath();
              gS.arc(cx, cy, rad, Math.PI * 1.08, Math.PI * 1.92);
              gS.stroke();
            }
          }
        }

        // 5. Soft Edo temple-moss sage linen cover with delicate pine-fan (matsuba) motif
        const cMoss = makeCanvas();
        const gM = cMoss.getContext('2d');
        gM.fillStyle = '#586a56';
        gM.fillRect(0, 0, SIZE, SIZE);
        gM.globalAlpha = 0.34;
        gM.globalCompositeOperation = 'multiply';
        gM.drawImage(hempImg, 0, 0, SIZE, SIZE);
        gM.globalCompositeOperation = 'source-over';
        gM.globalAlpha = 0.22;
        gM.drawImage(washiImg, 0, 0, SIZE, SIZE);
        gM.globalAlpha = 1;
        gM.strokeStyle = 'rgba(236, 232, 210, 0.24)';
        gM.lineWidth = 1.6;
        const ms = 86;
        for (let row = -1; row < 14; row++) {
          for (let col = -1; col < 14; col++) {
            const cx = col * ms + (row % 2 ? ms / 2 : 0);
            const cy = row * ms;
            for (const ang of [-0.62, -0.31, 0, 0.31, 0.62]) {
              gM.beginPath();
              gM.moveTo(cx, cy + 10);
              gM.lineTo(cx + Math.sin(ang) * 26, cy - Math.cos(ang) * 26);
              gM.stroke();
            }
          }
        }

        return {
          'edo_washi_page.jpg': cWashi.toDataURL('image/jpeg', 0.92),
          'cover_aizome_mottled.jpg': cAizome.toDataURL('image/jpeg', 0.9),
          'cover_komon_cream.jpg': cKomon.toDataURL('image/jpeg', 0.9),
          'cover_sakura_vermilion.jpg': cSakura.toDataURL('image/jpeg', 0.9),
          'cover_moss_hemp.jpg': cMoss.toDataURL('image/jpeg', 0.9),
        };
      },
      { washiUrl, aizomeUrl, hempUrl },
    );

    for (const [name, dataUrl] of Object.entries(outputs)) {
      const b64 = dataUrl.replace(/^data:image\/jpeg;base64,/, '');
      fs.writeFileSync(path.join(MAT_DIR, name), Buffer.from(b64, 'base64'));
      console.log('✓ Crafted', name);
    }
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
