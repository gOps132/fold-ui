/**
 * Draws words in headless Chromium with a font file, for the save command. The page runs the
 * library's own `drawText`, so a saved word has the outlines the live engine would trace.
 */
import { readFileSync } from "node:fs";
import { createRequire, stripTypeScriptTypes } from "node:module";
import { basename, dirname, join } from "node:path";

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

/** Whether the browser drew all of `text`, laid out as one word, with the font file alone. */
async function ownFontOnly(page, session, font, text) {
  await page.evaluate(
    ([font, text]) => {
      const word = document.createElement("span");
      word.style.font = font;
      word.style.whiteSpace = "pre";
      word.textContent = text;
      document.body.replaceChildren(word);
      // Lay the text out, so the browser has chosen its fonts.
      return new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
    },
    [font, text],
  );
  const { root } = await session.send("DOM.getDocument");
  const { nodeId } = await session.send("DOM.querySelector", { nodeId: root.nodeId, selector: "span" });
  const { fonts } = await session.send("CSS.getPlatformFontsForNode", { nodeId });
  return fonts.every((used) => used.isCustomFont);
}

/**
 * Starts one browser. `library` is the folder of the origami library, and `root` the project whose
 * packages are used. Close it when done.
 */
export async function openDrawer({ root, library }) {
  const require = createRequire(join(root, "package.json"));
  const found = playwright(require);
  const clipper = require.resolve("clipper2-ts");
  const browser = await launch(found);
  try {
    const page = await browser.newPage();
    let failure;
    const serve = (route) => {
      const path = new URL(route.request().url()).pathname.slice(1);
      if (!path) {
        const imports = JSON.stringify({ imports: { "clipper2-ts": `/clipper/${basename(clipper)}` } });
        return route.fulfill({
          contentType: "text/html",
          body: `<!doctype html><meta charset="utf-8"><script type="importmap">${imports}</script><body></body>`,
        });
      }
      const [folder, ...rest] = path.split("/");
      const body =
        folder === "clipper"
          ? readFileSync(join(dirname(clipper), ...rest), "utf8")
          : stripTypeScriptTypes(readFileSync(join(library, `${rest.join("/")}.ts`), "utf8"));
      return route.fulfill({ contentType: "text/javascript", body });
    };
    // A file that cannot be read fails the drawing that asked for it, not the whole process.
    await page.route(`${PAGE}**`, async (route) => {
      try {
        await serve(route);
      } catch (error) {
        failure ??= error;
        await route.fulfill({ status: 500, body: "" });
      }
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
        if (!(await ownFontOnly(page, session, `${style} ${weight} 48px ${family}`, text))) {
          throw new Error(`The browser used another font than ${file} for "${text}". Use a font file that has every character of the text.`);
        }
        failure = undefined;
        const drawing = await page
          .evaluate(
            async (args) => {
              const { drawText } = await import("/library/glyph");
              return drawText(args[0], args[1]);
            },
            [text, { family, weight, style }],
          )
          .catch((error) => {
            throw failure ?? error;
          });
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
