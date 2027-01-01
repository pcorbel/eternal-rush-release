/* The patcher's engine, run as a Web Worker by patcher.js: reads the player's ROM, gets the patch from this site,
   applies it (BPS format) and checks the result. The ROM is only read here, in the browser: nothing is sent.
   In: { file, rom, patch, url }. Out: { step, part } while it works, then { done: Blob } or { error, detail }. */
"use strict";

const CRC_TABLE = new Uint32Array(256).map((_, n) => {
  for (let k = 0; k < 8; k++) n = n & 1 ? 0xEDB88320 ^ (n >>> 1) : n >>> 1;
  return n;
});
function crc32(data) {
  let c = 0xFFFFFFFF;
  for (let i = 0, n = data.length; i < n; i++) c = CRC_TABLE[(c ^ data[i]) & 255] ^ (c >>> 8);
  return (~c >>> 0).toString(16).toUpperCase().padStart(8, "0");
}
async function sha1(data) {
  if (!self.crypto || !crypto.subtle) return null;      /* only on https and localhost: the CRC32 still counts */
  const h = new Uint8Array(await crypto.subtle.digest("SHA-1", data));
  return Array.from(h, b => b.toString(16).padStart(2, "0")).join("");
}

class Stop extends Error {
  constructor(code, detail) { super(code); this.code = code; this.detail = detail || ""; }
}
const tell = (step, part) => postMessage({ step, part });
const ascii = (d, at, n) => String.fromCharCode(...d.subarray(at, at + n));

/* Unpacks a stream into a buffer of a known size. */
async function inflate(blob, format, size) {
  const out = new Uint8Array(size);
  const reader = blob.stream().pipeThrough(new DecompressionStream(format)).getReader();
  let at = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (at + value.length > size) throw new Error("longer than expected");
    out.set(value, at);
    at += value.length;
  }
  if (at !== size) throw new Error("shorter than expected");
  return out;
}

/* ---- the ROM ---- */

/* The .gba of a zip: the USA ROM when its checksum is there, else the first one. */
async function fromZip(file, zip, rom) {
  const v = new DataView(zip.buffer, zip.byteOffset, zip.length);
  let end = zip.length - 22;
  while (end >= 0 && v.getUint32(end, true) !== 0x06054B50) end--;
  if (end < 0) throw new Stop("zip-bad");
  const games = [];
  try {
    for (let k = v.getUint16(end + 10, true), at = v.getUint32(end + 16, true); k > 0; k--) {
      if (v.getUint32(at, true) !== 0x02014B50) throw new Stop("zip-bad");
      const nameLen = v.getUint16(at + 28, true);
      const e = {
        locked: v.getUint16(at + 8, true) & 1, method: v.getUint16(at + 10, true), crc: v.getUint32(at + 16, true),
        packed: v.getUint32(at + 20, true), size: v.getUint32(at + 24, true), head: v.getUint32(at + 42, true),
        name: ascii(zip, at + 46, nameLen)
      };
      if (/\.(gba|agb)$/i.test(e.name) && !/(^|\/)(\._|__MACOSX\/)/.test(e.name)) games.push(e);
      at += 46 + nameLen + v.getUint16(at + 30, true) + v.getUint16(at + 32, true);
    }
    const e = games.find(g => g.crc === parseInt(rom.crc32, 16)) || games[0];
    if (!e) throw new Stop("zip-no-game");
    if (e.locked) throw new Stop("zip-locked");
    if (e.size > 64 * 1048576) throw new Stop("not-gba");
    const start = e.head + 30 + v.getUint16(e.head + 26, true) + v.getUint16(e.head + 28, true);
    if (e.method === 0) return zip.slice(start, start + e.size);
    if (e.method !== 8) throw new Stop("zip-bad");
    return await inflate(file.slice(start, start + e.packed), "deflate-raw", e.size);
  } catch (err) {
    throw err instanceof Stop || err instanceof RangeError && /alloc/i.test(err.message) ? err : new Stop("zip-bad");
  }
}

async function readRom(file, rom) {
  if (!file.size) throw new Stop("empty");
  if (file.size > 128 * 1048576) throw new Stop("not-gba");
  let d;
  try { d = new Uint8Array(await file.arrayBuffer()); } catch (err) {
    throw err instanceof RangeError ? err : new Stop("unreadable");
  }
  if (ascii(d, 0, 4) === "PK\x03\x04") d = await fromZip(file, d, rom);
  if (ascii(d, 0, 6) === "7z\xBC\xAF\x27\x1C") throw new Stop("archive", ".7z");
  if (ascii(d, 0, 4) === "Rar!") throw new Stop("archive", ".rar");
  if (d[0] === 0x1F && d[1] === 0x8B) throw new Stop("archive", ".gz");
  if (/^(BPS1|PATCH|UPS1)/.test(ascii(d, 0, 5))) throw new Stop("is-patch");

  let crc = crc32(d);
  /* A good dump with padding after it: its first 8 MB are the game. */
  if (crc !== rom.crc32 && d.length > rom.size && crc32(d.subarray(0, rom.size)) === rom.crc32) {
    d = d.slice(0, rom.size);
    crc = rom.crc32;
  }
  const hash = await sha1(d);
  if (d.length === rom.size && crc === rom.crc32 && (hash === null || hash === rom.sha1)) return d;

  /* The wrong file: say which. A GBA game has 96h at B2h and its game code at ACh; the code's 4th letter is the region. */
  if (d.length < 0xC0 || d[0xB2] !== 0x96) throw new Stop("not-gba");
  const code = ascii(d, 0xAC, 4);
  if (!code.startsWith("AY5")) throw new Stop("other-game", ascii(d, 0xA0, 12).replace(/[^ -~]+/g, " ").trim());
  if (code[3] === "J") throw new Stop("japan");
  if (code[3] !== "E") throw new Stop("europe");
  if (d.length > rom.size) throw new Stop("patched");
  throw new Stop(d.length < rom.size ? "cut" : "changed", crc);
}

/* ---- the patch ---- */

const CACHE = "eternal-rush-patch";

async function unpack(blob, patch) {
  const first = new Uint8Array(await blob.slice(0, 4).arrayBuffer());
  /* Some servers unpack a .gz on the way: then it is the .bps itself. */
  const bps = ascii(first, 0, 4) === "BPS1" ? new Uint8Array(await blob.arrayBuffer())
    : await inflate(blob, "gzip", patch.bpsSize);
  const hash = await sha1(bps);
  if (bps.length !== patch.bpsSize || (hash !== null && hash !== patch.bpsSha1)) throw new Error("not the patch");
  return bps;
}

async function getPatch(patch, url) {
  let cache = null;
  try {                                                 /* no cache in some private windows: download each time */
    cache = await caches.open(CACHE);
    for (const old of await cache.keys()) if (old.url !== url) await cache.delete(old);
    const kept = await cache.match(url);
    if (kept) {
      tell("download", 1);
      try { return await unpack(await kept.blob(), patch); } catch (err) {
        if (err instanceof RangeError) throw err;
        await cache.delete(url);
      }
    }
  } catch (err) { if (err instanceof RangeError) throw err; }

  let blob;
  tell("download", 0);
  try {
    const answer = await fetch(url, { credentials: "omit" });
    if (!answer.ok) throw new Error("HTTP " + answer.status);
    const reader = answer.body.getReader(), parts = [];
    for (let got = 0, shown = 0; ;) {
      const { done, value } = await reader.read();
      if (done) break;
      parts.push(value);
      got += value.length;
      if (got - shown > 262144) { shown = got; tell("download", Math.min(1, got / patch.bytes)); }
    }
    blob = new Blob(parts);
  } catch (err) { throw new Stop("download", err.message); }
  let bps;
  try { bps = await unpack(blob, patch); } catch (err) {
    throw err instanceof RangeError ? err : new Stop("download", err.message);
  }
  try {
    if (cache) await cache.put(url, new Response(blob));
  } catch (err) { /* no room to keep it: the game is made all the same */ }
  return bps;
}

/* BPS: a list of copies from the ROM, the patch and the output written so far, then the three CRC32. */
function applyBps(src, bps) {
  let at = 4;
  const end = bps.length - 12, foot = new DataView(bps.buffer, bps.byteOffset + end, 12);
  const crcAt = k => foot.getUint32(k, true).toString(16).toUpperCase().padStart(8, "0");
  const number = () => {
    for (let n = 0, shift = 1; ;) {
      if (at >= end) throw new Stop("apply");
      const b = bps[at++];
      n += (b & 127) * shift;
      if (b & 128) return n;
      shift *= 128;
      n += shift;
    }
  };
  const signed = () => { const n = number(); return n % 2 ? -Math.floor(n / 2) : n / 2; };
  if (ascii(bps, 0, 4) !== "BPS1" || number() !== src.length || crcAt(0) !== crc32(src)) throw new Stop("apply");
  const out = new Uint8Array(number());
  const extra = number();                               /* metadata: not used */
  at += extra;
  let pos = 0, srcAt = 0, outAt = 0, shown = 0;
  while (at < end) {
    const word = number(), kind = word % 4, len = Math.floor(word / 4) + 1;
    if (pos + len > out.length) throw new Stop("apply");
    if (kind === 0) {                                   /* the ROM, same place */
      if (pos + len > src.length) throw new Stop("apply");
      out.set(src.subarray(pos, pos + len), pos);
    } else if (kind === 1) {                            /* the patch */
      if (at + len > end) throw new Stop("apply");
      out.set(bps.subarray(at, at + len), pos);
      at += len;
    } else if (kind === 2) {                            /* the ROM, elsewhere */
      srcAt += signed();
      if (srcAt < 0 || srcAt + len > src.length) throw new Stop("apply");
      out.set(src.subarray(srcAt, srcAt + len), pos);
      srcAt += len;
    } else {                                            /* the output; it may read what it is writing */
      outAt += signed();
      if (outAt < 0 || outAt >= pos) throw new Stop("apply");
      if (outAt + len <= pos) out.copyWithin(pos, outAt, outAt + len);
      else for (let k = 0; k < len; k++) out[pos + k] = out[outAt + k];
      outAt += len;
    }
    pos += len;
    if (pos - shown > 1048576) { shown = pos; tell("apply", pos / out.length); }
  }
  if (pos !== out.length) throw new Stop("apply");
  return out;
}

onmessage = async ({ data: { file, rom, patch, url } }) => {
  try {
    tell("read", 0);
    const src = await readRom(file, rom);
    const bps = await getPatch(patch, url);
    tell("apply", 0);
    const game = applyBps(src, bps);
    tell("check", 0);
    const hash = await sha1(game);
    if (game.length !== patch.size || crc32(game) !== patch.crc32 || (hash !== null && hash !== patch.sha1)) throw new Stop("apply");
    postMessage({ done: new Blob([game], { type: "application/octet-stream" }) });
  } catch (err) {
    if (err instanceof Stop) postMessage({ error: err.code, detail: err.detail });
    else postMessage({ error: err instanceof RangeError || /memory|allocation/i.test(err.message) ? "memory" : "unknown", detail: err.message });
  }
};
