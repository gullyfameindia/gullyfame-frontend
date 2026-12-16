/**
 * Reads what the export needs from a TrueType/OpenType file: the names and weight libass matches
 * the font by, and the size factor between a React Native fontSize and a libass \fs.
 */
export interface TtfInfo {
  /** Family name (name ID 1): what \fn must say. */
  family: string;
  /** usWeightClass (100..900): what \b must say for libass to pick this file without faux bold. */
  weight: number;
  italic: boolean;
  /**
   * RN sizes fonts by the em; libass by usWinAscent + usWinDescent.
   * libass \fs = RN fontSize * sizeFactor.
   */
  sizeFactor: number;
}

const B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
const LOOKUP = new Uint8Array(128);
for (let i = 0; i < B64.length; i++) LOOKUP[B64.charCodeAt(i)] = i;

export function base64ToBytes(b64: string): Uint8Array {
  const clean = b64.replace(/[^A-Za-z0-9+/]/g, "");
  const out = new Uint8Array(Math.floor((clean.length * 3) / 4));
  let o = 0;
  for (let i = 0; i < clean.length; i += 4) {
    const n =
      (LOOKUP[clean.charCodeAt(i)] << 18) |
      (LOOKUP[clean.charCodeAt(i + 1)] << 12) |
      (LOOKUP[clean.charCodeAt(i + 2) || 65] << 6) |
      LOOKUP[clean.charCodeAt(i + 3) || 65];
    out[o++] = (n >> 16) & 255;
    if (i + 2 < clean.length) out[o++] = (n >> 8) & 255;
    if (i + 3 < clean.length) out[o++] = n & 255;
  }
  return out.subarray(0, o);
}

export function readTtfInfo(bytes: Uint8Array): TtfInfo {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const u16 = (p: number) => view.getUint16(p);
  const tables: Record<string, number> = {};
  const count = u16(4);
  for (let i = 0; i < count; i++) {
    const rec = 12 + i * 16;
    const tag = String.fromCharCode(bytes[rec], bytes[rec + 1], bytes[rec + 2], bytes[rec + 3]);
    tables[tag] = view.getUint32(rec + 8);
  }
  const head = tables.head;
  const os2 = tables["OS/2"];
  const name = tables.name;
  if (head === undefined || os2 === undefined || name === undefined) throw new Error("Not a usable font file");

  const unitsPerEm = u16(head + 18);
  const weight = u16(os2 + 4);
  const fsSelection = u16(os2 + 62);
  const winAscent = u16(os2 + 74);
  const winDescent = u16(os2 + 76);

  // Name ID 1, preferring the Windows Unicode record (UTF-16BE), the one libass reads.
  let family = "";
  const nameCount = u16(name + 2);
  const strings = name + u16(name + 4);
  for (let i = 0; i < nameCount; i++) {
    const rec = name + 6 + i * 12;
    const platform = u16(rec);
    if (u16(rec + 6) !== 1) continue;
    const len = u16(rec + 8);
    const off = strings + u16(rec + 10);
    if (platform === 3 || platform === 0) {
      let s = "";
      for (let j = 0; j + 1 < len; j += 2) s += String.fromCharCode(u16(off + j));
      family = s;
      break;
    }
    if (!family) family = String.fromCharCode(...bytes.subarray(off, off + len));
  }

  return {
    family,
    weight,
    italic: (fsSelection & 1) === 1,
    sizeFactor: (winAscent + winDescent) / unitsPerEm,
  };
}
