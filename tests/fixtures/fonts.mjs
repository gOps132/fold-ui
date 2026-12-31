/** Small changes to real fonts, and fonts built by hand, for the tests of the font reader. */
import { deflateSync } from "node:zlib";

/** Where a table of a TTF or OTF starts. */
const tableAt = (bytes, tag) => {
  for (let i = 0; i < bytes.readUInt16BE(4); i++) {
    const record = 12 + 16 * i;
    if (bytes.toString("latin1", record, record + 4) === tag) return bytes.readUInt32BE(record + 8);
  }
  throw new Error(`No ${tag} table`);
};

/** The same font, saying in OS/2 that it has this weight, or that it is italic or oblique. */
export function declaring(bytes, { weight, fsSelection }) {
  const made = Buffer.from(bytes);
  const os2 = tableAt(made, "OS/2");
  if (weight !== undefined) made.writeUInt16BE(weight, os2 + 4);
  if (fsSelection !== undefined) made.writeUInt16BE(fsSelection, os2 + 62);
  return made;
}

/** The tables of a TTF, wrapped as WOFF. */
export function asWoff(bytes) {
  const count = bytes.readUInt16BE(4);
  const header = Buffer.alloc(44 + 20 * count);
  header.write("wOFF", 0, "latin1");
  bytes.copy(header, 4, 0, 4);
  header.writeUInt16BE(count, 12);
  const bodies = [];
  let offset = header.length;
  for (let i = 0; i < count; i++) {
    const record = 12 + 16 * i;
    const start = bytes.readUInt32BE(record + 8);
    const table = bytes.subarray(start, start + bytes.readUInt32BE(record + 12));
    const packed = deflateSync(table);
    const body = packed.length < table.length ? packed : table;
    const entry = 44 + 20 * i;
    bytes.copy(header, entry, record, record + 4);
    header.writeUInt32BE(offset, entry + 4);
    header.writeUInt32BE(body.length, entry + 8);
    header.writeUInt32BE(table.length, entry + 12);
    bodies.push(body, Buffer.alloc((4 - (body.length % 4)) % 4));
    offset += body.length + ((4 - (body.length % 4)) % 4);
  }
  return Buffer.concat([header, ...bodies]);
}

/** A TTF of nothing but a character table in format 12, holding `first` to `last`. */
export function format12(first, last) {
  const cmap = Buffer.alloc(12 + 28);
  cmap.writeUInt16BE(1, 2);
  cmap.writeUInt16BE(3, 4);
  cmap.writeUInt16BE(10, 6);
  cmap.writeUInt32BE(12, 8);
  cmap.writeUInt16BE(12, 12);
  cmap.writeUInt32BE(28, 16);
  cmap.writeUInt32BE(1, 24);
  cmap.writeUInt32BE(first, 28);
  cmap.writeUInt32BE(last, 32);
  cmap.writeUInt32BE(1, 36);
  const head = Buffer.alloc(28);
  head.writeUInt32BE(0x00010000, 0);
  head.writeUInt16BE(1, 4);
  head.write("cmap", 12, "latin1");
  head.writeUInt32BE(28, 20);
  head.writeUInt32BE(cmap.length, 24);
  return Buffer.concat([head, cmap]);
}
