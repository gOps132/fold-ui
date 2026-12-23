import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { cacheLife } from "next/cache";

/** Cached so the guides are written into the build and never read from disk on a request. */
async function guide() {
  "use cache";
  cacheLife("max");
  const [sdk, foundation] = await Promise.all([
    readFile(join(process.cwd(), "docs/origami-sdk.md"), "utf8"),
    readFile(join(process.cwd(), "docs/fold-foundation.md"), "utf8"),
  ]);
  return `${sdk.trimEnd()}\n\n---\n\n${foundation}`;
}

/** The styling guide, at the address where agents look for one. */
export async function GET() {
  return new Response(await guide(), { headers: { "Content-Type": "text/plain; charset=utf-8" } });
}
