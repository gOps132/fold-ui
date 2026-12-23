import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { cacheLife } from "next/cache";

/** Cached so the guide is written into the build and never read from disk on a request. */
async function guide() {
  "use cache";
  cacheLife("max");
  return readFile(join(process.cwd(), "docs/origami-sdk.md"), "utf8");
}

/** The styling guide, at the address where agents look for one. */
export async function GET() {
  return new Response(await guide(), { headers: { "Content-Type": "text/plain; charset=utf-8" } });
}
