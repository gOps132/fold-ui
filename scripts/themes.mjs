// Writes app/theme.css from lib/themes.ts and prints each theme's weakest contrast.
// Run with `pnpm themes`. A * marks a colour derived because the book colour failed.
import { writeFileSync } from "node:fs";
import { THEMES, themeCss, tokens } from "../lib/themes.ts";

writeFileSync(new URL("../app/theme.css", import.meta.url), themeCss());

for (const theme of THEMES) {
  const worst = {};
  for (const row of tokens(theme).report) {
    if (!worst[row.token] || row.ratio < worst[row.token].ratio) worst[row.token] = row;
  }
  const rows = Object.values(worst).map((r) => `${r.token} ${r.ratio.toFixed(2)}${r.derived ? "*" : ""}`);
  console.log(`${theme.id} ${theme.name}: ${rows.join("  ")}`);
}
