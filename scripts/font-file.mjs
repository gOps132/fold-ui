/**
 * Reads what a font file says it holds, for the save command: which characters it has, and which
 * weights and styles. TTF, OTF, WOFF and WOFF2; any other file is refused. The messages follow the
 * name of the file.
 */
import { brotliDecompressSync, inflateSync } from "node:zlib";

/** The names WOFF2 writes as a number, in the order of the numbers. */
const KNOWN = [
  "cmap head hhea hmtx maxp name OS/2 post cvt_ fpgm glyf loca prep CFF_ VORG EBDT EBLC gasp hdmx kern",
  "LTSH PCLT VDMX vhea vmtx BASE GDEF GPOS GSUB EBSC JSTF MATH CBDT CBLC COLR CPAL SVG_ sbix acnt avar",
  "bdat bloc bsln cvar fdsc feat fmtx fvar gvar hsty just lcar mort morx opbd prop trak Zapf Silf Glat",
  "Gloc Feat Sill",
]
  .join(" ")
  .split(" ")
  .map((tag) => tag.replace("_", " "));

function part(bytes, start, length) {
  if (start + length > bytes.length) throw new RangeError("The file ends early.");
  return bytes.subarray(start, start + length);
}

const tag = (bytes, at) => part(bytes, at, 4).toString("latin1");

/** The tables of a TTF or OTF. */
function plain(bytes) {
  const tables = new Map();
  for (let i = 0; i < bytes.readUInt16BE(4); i++) {
    const record = 12 + 16 * i;
    tables.set(tag(bytes, record), () => part(bytes, bytes.readUInt32BE(record + 8), bytes.readUInt32BE(record + 12)));
  }
  return tables;
}

/** The tables of a WOFF, each packed with zlib or not at all. */
function woff(bytes) {
  const tables = new Map();
  for (let i = 0; i < bytes.readUInt16BE(12); i++) {
    const entry = 44 + 20 * i;
    tables.set(tag(bytes, entry), () => {
      const packed = bytes.readUInt32BE(entry + 8);
      const body = part(bytes, bytes.readUInt32BE(entry + 4), packed);
      return packed < bytes.readUInt32BE(entry + 12) ? inflateSync(body) : body;
    });
  }
  return tables;
}

/** The tables of a WOFF2, which are packed together with Brotli. */
function woff2(bytes) {
  if (tag(bytes, 4) === "ttcf") throw new Collection();
  let at = 48;
  const number = () => {
    let value = 0;
    for (let i = 0; i < 5; i++) {
      const byte = bytes.readUInt8(at++);
      value = value * 128 + (byte & 127);
      if (byte < 128) return value;
    }
    throw new RangeError("A number is too long.");
  };
  const entries = [];
  for (let i = 0; i < bytes.readUInt16BE(12); i++) {
    const flags = bytes.readUInt8(at++);
    let name = KNOWN[flags & 63];
    if ((flags & 63) === 63) {
      name = tag(bytes, at);
      at += 4;
    }
    let length = number();
    // Only glyf and loca are transformed as version 0; for them, version 3 is "as it is".
    const version = flags >> 6;
    if (name === "glyf" || name === "loca" ? version !== 3 : version !== 0) length = number();
    entries.push({ name, length });
  }
  const data = brotliDecompressSync(part(bytes, at, bytes.readUInt32BE(20)));
  const tables = new Map();
  let start = 0;
  for (const { name, length } of entries) {
    const from = start;
    tables.set(name, () => part(data, from, length));
    start += length;
  }
  return tables;
}

class Collection extends Error {}

/** Whether a Unicode character table of format 4 or 12 maps a code point to a glyph. */
function characters(cmap) {
  const found = {};
  for (let i = 0; i < cmap.readUInt16BE(2); i++) {
    const record = 4 + 8 * i;
    const platform = cmap.readUInt16BE(record);
    const encoding = cmap.readUInt16BE(record + 2);
    if (platform !== 0 && !(platform === 3 && (encoding === 1 || encoding === 10))) continue;
    const offset = cmap.readUInt32BE(record + 4);
    found[cmap.readUInt16BE(offset)] ??= offset;
  }

  if (found[12] !== undefined) {
    const table = cmap.subarray(found[12]);
    const groups = part(table, 16, 12 * table.readUInt32BE(12));
    return (code) => {
      for (let at = 0; at < groups.length; at += 12) {
        const first = groups.readUInt32BE(at);
        if (code >= first && code <= groups.readUInt32BE(at + 4)) return groups.readUInt32BE(at + 8) + code - first !== 0;
      }
      return false;
    };
  }

  if (found[4] === undefined) throw new RangeError("No Unicode character table.");
  const table = cmap.subarray(found[4]);
  const count = table.readUInt16BE(6) / 2;
  part(table, 0, 16 + 8 * count);
  return (code) => {
    for (let i = 0; i < count; i++) {
      if (code > table.readUInt16BE(14 + 2 * i)) continue;
      const first = table.readUInt16BE(16 + 2 * count + 2 * i);
      if (code < first) return false;
      const delta = table.readUInt16BE(16 + 4 * count + 2 * i);
      const at = 16 + 6 * count + 2 * i;
      const offset = table.readUInt16BE(at);
      if (!offset) return ((code + delta) & 0xffff) !== 0;
      const place = at + offset + 2 * (code - first);
      if (place + 2 > table.length) return false;
      const glyph = table.readUInt16BE(place);
      return glyph !== 0 && ((glyph + delta) & 0xffff) !== 0;
    }
    return false;
  };
}

/** The ranges of a variable font, by the name of the axis. */
function axesOf(fvar) {
  const axes = {};
  if (!fvar) return axes;
  const start = fvar.readUInt16BE(4);
  const size = fvar.readUInt16BE(10);
  for (let i = 0; i < fvar.readUInt16BE(8); i++) {
    const at = start + size * i;
    axes[tag(fvar, at)] = [fvar.readInt32BE(at + 4) / 65536, fvar.readInt32BE(at + 12) / 65536];
  }
  return axes;
}

/**
 * The font these bytes hold: `has(codePoint)`, the `weight` and `italic` it declares, and the
 * `axes` of a variable font.
 */
export function readFont(bytes) {
  try {
    const kind = tag(bytes, 0);
    if (kind === "ttcf") throw new Collection();
    const open = { "\0\x01\0\0": plain, OTTO: plain, true: plain, wOFF: woff, wOF2: woff2 }[kind];
    if (!open) throw new TypeError("is not a TTF, OTF, WOFF or WOFF2 font.");
    const tables = open(bytes);
    const os2 = tables.get("OS/2")?.();
    return {
      has: characters(tables.get("cmap")()),
      weight: os2 ? os2.readUInt16BE(4) : 400,
      // fsSelection: bit 0 is italic, bit 9 oblique.
      italic: os2 ? (os2.readUInt16BE(62) & 0x201) !== 0 : false,
      axes: axesOf(tables.get("fvar")?.()),
    };
  } catch (error) {
    if (error instanceof Collection) throw new Error("is a font collection. Give a file that holds one font.");
    if (error instanceof TypeError && error.message.startsWith("is not")) throw error;
    throw new Error("could not be read: it has no character table that can be read, or it is damaged.");
  }
}

/** The first character of `text` that the font does not have, or nothing. */
export function lacking(font, text) {
  const all = (chars) => [...chars].every((c) => font.has(c.codePointAt(0)));
  const short = (chars) => [...chars].find((c) => !(all(c) || all(c.normalize("NFC")) || all(c.normalize("NFD"))));
  for (const { segment } of new Intl.Segmenter().segment(text)) {
    // Spaces and characters that are not shown need no glyph.
    const shown = segment.replace(/[\s\p{Default_Ignorable_Code_Point}]/gu, "");
    if (short(shown) === undefined) continue;
    const missing = short(shown.normalize("NFC"));
    if (missing !== undefined) return missing;
  }
}

/** Why a browser would have to fake this weight or style from the font, or nothing if it need not. */
export function faked(font, weight, style) {
  const asked = { normal: 400, bold: 700 }[weight] ?? Number(weight);
  const { wght, ital, slnt } = font.axes;
  if (wght) {
    const [low, high] = wght;
    if (asked < low || asked > high) {
      return `has weights ${low} to ${high} and ${weight} was asked. Use a file that has that weight, such as the bold file.`;
    }
  } else if (asked >= 600 && font.weight < 600) {
    // The rule of a browser: it thickens a lighter face only for 600 and up.
    return `has weight ${font.weight} and ${weight} was asked. Use the bold file of the font.`;
  }
  if (/^(italic|oblique)/.test(style) && !font.italic && !ital && !slnt) {
    return `is not italic and "${style}" was asked. Use the italic file of the font.`;
  }
}
