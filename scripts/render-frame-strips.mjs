// Render labeled contact-sheet frame strips of fold-mode chains on /playground/editor.
//   BASE_URL=http://localhost:3180 OUT=docs/origami-chain PREFIX=after node scripts/render-frame-strips.mjs
import { mkdirSync } from "node:fs";
import { chromium } from "playwright";

const BASE = process.env.BASE_URL ?? "http://localhost:3180";
const OUT = process.env.OUT ?? "docs/origami-chain";
const PREFIX = process.env.PREFIX ?? "strip";
mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
const page = await context.newPage();

await page.goto(`${BASE}/playground/editor`, { waitUntil: "networkidle" });
await page.getByRole("button", { name: "Sequence", exact: true }).click();
await page.waitForTimeout(350);

// Helper: set exact chain targets in /playground/editor via UI controls.
async function setChain(spec) {
  await page.getByRole("button", { name: "Reset sequence", exact: true }).click();
  await page.waitForTimeout(200);
  // Default chain is [0: Square, 1: Apple, 2: Letter A, 3: Heart, 4: Strip].
  // Remove down to 2 items, add desired items, then remove leftover defaults.
  // Faster: remove last 3 items -> [Square, Apple], then add desired items and remove unneeded leading ones.
  for (let i = 0; i < 3; i++) {
    const removes = page.locator('[data-slot=chain-list] button[aria-label^="Remove"]');
    const count = await removes.count();
    await removes.nth(count - 1).click();
    await page.waitForTimeout(80);
  }
  // Now chain has [Square, Apple] (2 items). Append our target spec.
  for (const item of spec) {
    if (item.startsWith("TEXT:")) {
      const txt = item.slice(5);
      await page.locator("#chain-letter").fill(txt);
      await page.getByRole("button", { name: "Add text", exact: true }).click();
    } else {
      await page.getByRole("button", { name: `+ ${item}`, exact: true }).click();
    }
    await page.waitForTimeout(100);
  }
  // Remove the 2 initial leftover items [Square, Apple] at index 0.
  for (let i = 0; i < 2; i++) {
    await page.locator('[data-slot=chain-list] button[aria-label^="Remove"]').first().click();
    await page.waitForTimeout(80);
  }
  await page.waitForTimeout(250);
}

async function captureStrip(name, targets, progressList, cols = 6) {
  await setChain(targets);
  const slider = page.locator("section[aria-label=Preview] input[type=range]");
  const frames = [];

  for (const p of progressList) {
    await slider.evaluate((el, v) => {
      el.value = String(v);
      el.dispatchEvent(new Event("input", { bubbles: true }));
    }, p);
    await page.waitForTimeout(80);
    const dataUrl = await page.evaluate(() => {
      const c = document.querySelector("section[aria-label=Preview] canvas");
      return c.toDataURL("image/png");
    });
    frames.push({ p, dataUrl });
  }

  // Stitch frames into a crisp labeled contact sheet using an offscreen canvas in Chromium.
  const sheetPage = await context.newPage();
  const cellW = 240;
  const cellH = 220;
  const labelH = 26;
  const rows = Math.ceil(frames.length / cols);
  const pad = 10;
  const W = cols * (cellW + pad) + pad;
  const H = rows * (cellH + labelH + pad) + pad + 34;

  await sheetPage.setViewportSize({ width: W, height: H });
  await sheetPage.setContent(`
    <html><body style="margin:0;background:#ede0c4;font-family:system-ui,-apple-system,sans-serif;">
      <canvas id="out" width="${W}" height="${H}"></canvas>
    </body></html>
  `);
  await sheetPage.evaluate(
    async ({ title, frames, cols, cellW, cellH, labelH, pad }) => {
      const c = document.getElementById("out");
      const ctx = c.getContext("2d");
      ctx.fillStyle = "#e8dac0";
      ctx.fillRect(0, 0, c.width, c.height);
      ctx.fillStyle = "#111314";
      ctx.font = "600 15px system-ui, -apple-system, sans-serif";
      ctx.fillText(title, pad, 24);

      for (let i = 0; i < frames.length; i++) {
        const col = i % cols;
        const row = Math.floor(i / cols);
        const x = pad + col * (cellW + pad);
        const y = 34 + pad + row * (cellH + labelH + pad);
        ctx.fillStyle = "#f4ebd7";
        ctx.fillRect(x, y, cellW, cellH + labelH);
        ctx.strokeStyle = "#bfb197";
        ctx.strokeRect(x + 0.5, y + 0.5, cellW - 1, cellH + labelH - 1);

        const img = new Image();
        await new Promise((res, rej) => {
          img.onload = res;
          img.onerror = rej;
          img.src = frames[i].dataUrl;
        });
        // Preserve aspect ratio centered in cell.
        const scale = Math.min(cellW / img.width, cellH / img.height);
        const dw = img.width * scale;
        const dh = img.height * scale;
        ctx.drawImage(img, x + (cellW - dw) / 2, y + (cellH - dh) / 2, dw, dh);

        ctx.fillStyle = "#111314";
        ctx.font = "500 12px ui-monospace, SFMono-Regular, monospace";
        ctx.fillText(`t = ${frames[i].p.toFixed(1)}`, x + 8, y + cellH + 17);
      }
    },
    { title: `${PREFIX}: ${name} (fold mode)`, frames, cols, cellW, cellH, labelH, pad },
  );

  const outPath = `${OUT}/${PREFIX}-${name}.png`;
  await sheetPage.locator("#out").screenshot({ path: outPath });
  await sheetPage.close();
  console.log("wrote", outPath);
}

const p01 = Array.from({ length: 11 }, (_, i) => +(i / 10).toFixed(1));
const p02 = Array.from({ length: 21 }, (_, i) => +(i / 10).toFixed(1));

await page.getByLabel("Keep the drawing's colours").check();
await page.waitForTimeout(200);

await captureStrip("square-to-apple", ["Square", "Apple"], p01, 6);
await captureStrip("square-to-letter-a", ["Square", "TEXT:A"], p01, 6);
await captureStrip("square-to-donut", ["Square", "Ring"], p01, 6);
await captureStrip("apple-to-letter-to-square", ["Apple", "TEXT:A", "Square"], p02, 7);

await browser.close();
