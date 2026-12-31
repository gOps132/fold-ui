/**
 * Draws words in headless Chromium with a font file, for the save command. The page runs the
 * library's own `drawText`, so a saved word has the outlines the live engine would trace.
 */
import { readFileSync } from "node:fs";
import { createRequire, stripTypeScriptTypes } from "node:module";
import { dirname, join } from "node:path";

const PAGE = "http://fold.test/";

function playwright(require) {
  for (const name of ["playwright", "playwright-core"]) {
    try {
      return { name, chromium: require(name).chromium };
    } catch (error) {
      if (error.code !== "MODULE_NOT_FOUND") throw error;
    }
  }
  throw new Error(
    'A "text" entry needs Playwright to draw it. Run: npm install -D playwright && npx playwright install chromium',
  );
}

async function launch({ name, chromium }) {
  try {
    return await chromium.launch();
  } catch (error) {
    if (!/Executable doesn't exist|playwright(-core)? install/.test(error.message)) throw error;
    throw new Error(`Chromium for Playwright is not installed. Run: npx ${name} install chromium`);
  }
}

/** Whether one of the fonts of the computer drew any of `graphemes`, or no font did. */
async function missingFrom(page, session, family, graphemes) {
  await page.evaluate(
    ([family, graphemes]) => {
      document.body.replaceChildren(
        ...graphemes.map((grapheme) => {
          const span = document.createElement("span");
          span.style.font = `48px ${family}`;
          span.textContent = grapheme;
          return span;
        }),
      );
      // Lay the text out, so the browser has chosen its fonts.
      return new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
    },
    [family, graphemes],
  );
  const { root } = await session.send("DOM.getDocument");
  const { nodeIds } = await session.send("DOM.querySelectorAll", { nodeId: root.nodeId, selector: "span" });
  for (const [i, nodeId] of nodeIds.entries()) {
    const { fonts } = await session.send("CSS.getPlatformFontsForNode", { nodeId });
    if (fonts.some((font) => !font.isCustomFont)) return graphemes[i];
  }
  // A character no font has is drawn as this font's own "missing" mark, as U+10FFFF always is.
  return page.evaluate(
    ([family, graphemes]) => {
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 200;
      const ctx = canvas.getContext("2d");
      const picture = (text) => {
        ctx.clearRect(0, 0, 200, 200);
        ctx.font = `96px ${family}`;
        ctx.fillText(text, 40, 140);
        return `${ctx.measureText(text).width} ${canvas.toDataURL()}`;
      };
      const missing = picture("\u{10FFFF}");
      return graphemes.find((grapheme) => picture(grapheme) === missing);
    },
    [family, graphemes],
  );
}

/**
 * Starts one browser. `library` is the folder of the origami library, and `root` the project whose
 * packages are used. Close it when done.
 */
export async function openDrawer({ root, library }) {
  const require = createRequire(join(root, "package.json"));
  const found = playwright(require);
  const clipper = dirname(require.resolve("clipper2-ts"));
  const browser = await launch(found);
  try {
    const page = await browser.newPage();
    await page.route(`${PAGE}**`, (route) => {
      const path = new URL(route.request().url()).pathname.slice(1);
      if (!path) {
        const imports = JSON.stringify({ imports: { "clipper2-ts": "/clipper/index.js" } });
        return route.fulfill({
          contentType: "text/html",
          body: `<!doctype html><meta charset="utf-8"><script type="importmap">${imports}</script><body></body>`,
        });
      }
      const [folder, ...rest] = path.split("/");
      const body =
        folder === "clipper"
          ? readFileSync(join(clipper, ...rest), "utf8")
          : stripTypeScriptTypes(readFileSync(join(library, `${rest.join("/")}.ts`), "utf8"));
      return route.fulfill({ contentType: "text/javascript", body });
    });
    await page.goto(PAGE);
    const session = await page.context().newCDPSession(page);
    await session.send("DOM.enable");
    await session.send("CSS.enable");
    let fonts = 0;

    return {
      /** The drawing of `text` in the font these bytes hold, and in no other. */
      async draw({ bytes, file, text, weight, style }) {
        // A name of its own, so no drawing made with another file is remembered for this one.
        const family = `fold-save-${++fonts}`;
        const loaded = await page.evaluate(
          async ([family, data, descriptors]) => {
            try {
              const face = new FontFace(family, Uint8Array.from(atob(data), (c) => c.charCodeAt(0)), descriptors);
              document.fonts.add(await face.load());
              return true;
            } catch {
              return false;
            }
          },
          [family, bytes.toString("base64"), { weight: String(weight), style }],
        );
        if (!loaded) throw new Error(`${file} could not be loaded as a font.`);
        const graphemes = [...new Intl.Segmenter().segment(text)].map((s) => s.segment).filter((s) => s.trim());
        const missing = await missingFrom(page, session, family, [...new Set(graphemes)]);
        if (missing !== undefined) {
          // A code with no picture of its own is named, not printed.
          const shown = /^\p{C}/u.test(missing)
            ? `\\u{${missing.codePointAt(0).toString(16).toUpperCase()}}`
            : missing;
          throw new Error(`${file} has no "${shown}". Use a font file that has every character of the text.`);
        }
        const drawing = await page.evaluate(
          async (args) => {
            const { drawText } = await import("/library/glyph");
            return drawText(args[0], args[1]);
          },
          [text, { family, weight, style }],
        );
        if (!drawing) throw new Error(`There is nothing to draw for "${text}" in ${file}.`);
        return drawing;
      },
      close: () => browser.close(),
    };
  } catch (error) {
    await browser.close();
    throw error;
  }
}
