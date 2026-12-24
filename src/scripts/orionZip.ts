/**
 * A small ZIP reader/writer for .halcyon and .hdock files, in the browser.
 *
 * The reader works on a "source" that can hand back any byte range, so a setup file on the
 * server is read with HTTP Range requests: the last few KB (the zip's directory), then only
 * the entries we want (backup.json is a few KB, the wallpaper is the big one). If the server
 * ignores Range, the first response carries the whole file and every later read comes from it.
 */

export interface ZipSource {
  /** Total size in bytes. */
  size: number;
  /** Bytes [start, end). */
  read(start: number, end: number): Promise<Uint8Array>;
}

export interface ZipEntry {
  name: string;
  method: number;
  compSize: number;
  size: number;
  crc: number;
  localOffset: number;
}

export interface OpenZip {
  source: ZipSource;
  entries: Map<string, ZipEntry>;
}

/** A source over bytes already in memory (a dropped File, a fetched Blob). */
export function bytesSource(bytes: Uint8Array): ZipSource {
  return { size: bytes.length, read: async (s, e) => bytes.subarray(s, e) };
}

export async function fileSource(file: Blob): Promise<ZipSource> {
  return bytesSource(new Uint8Array(await file.arrayBuffer()));
}

/**
 * A source over a URL, read in byte ranges. [size] may be passed when the listing already
 * says it, which saves a request. Falls back to one full download when Range isn't honoured.
 */
export async function urlSource(url: string, knownSize?: number): Promise<ZipSource> {
  let whole: Uint8Array | null = null;
  let size = knownSize ?? -1;
  // Ranges already fetched: a read inside one costs nothing.
  const chunks: { start: number; bytes: Uint8Array }[] = [];

  const fetchRange = async (start: number, end: number): Promise<Uint8Array> => {
    if (whole) return whole.subarray(start, end);
    const hit = chunks.find((c) => start >= c.start && end <= c.start + c.bytes.length);
    if (hit) return hit.bytes.subarray(start - hit.start, end - hit.start);
    const res = await fetch(url, { headers: { Range: `bytes=${start}-${end - 1}` } });
    if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
    const buf = new Uint8Array(await res.arrayBuffer());
    if (res.status === 206) {
      const total = Number((res.headers.get('Content-Range') || '').split('/')[1]);
      if (Number.isFinite(total) && total > 0) size = total;
      chunks.push({ start, bytes: buf });
      return buf;
    }
    // 200: the server sent the whole file.
    whole = buf;
    size = buf.length;
    return buf.subarray(start, end);
  };

  if (size < 0) {
    // HEAD for the size. (A suffix range "bytes=-N" would save this request but is not a
    // CORS-safelisted header, so it would cost a preflight instead.)
    const head = await fetch(url, { method: 'HEAD' });
    const len = Number(head.headers.get('Content-Length'));
    if (head.ok && len > 0) {
      size = len;
    } else {
      whole = new Uint8Array(await (await fetch(url)).arrayBuffer());
      size = whole.length;
    }
  }
  return { get size() { return size; }, read: fetchRange };
}

/** Reads the zip's central directory. */
export async function openZip(source: ZipSource): Promise<OpenZip> {
  // The directory sits at the end. Files written by Halcyon have no zip comment, so 4 KB is
  // nearly always enough; a longer comment gets a second, larger read.
  let tailLen = Math.min(source.size, 4096);
  let tail = await source.read(source.size - tailLen, source.size);
  if (findEocd(tail) < 0 && tailLen < source.size) {
    tailLen = Math.min(source.size, 65557);
    tail = await source.read(source.size - tailLen, source.size);
  }
  return parseDirectory(source, tail, source.size - tailLen);
}

function findEocd(tail: Uint8Array): number {
  const tv = new DataView(tail.buffer, tail.byteOffset, tail.byteLength);
  for (let i = tail.length - 22; i >= 0; i--) if (tv.getUint32(i, true) === 0x06054b50) return i;
  return -1;
}

async function parseDirectory(source: ZipSource, tail: Uint8Array, tailStart: number): Promise<OpenZip> {
  const tv = new DataView(tail.buffer, tail.byteOffset, tail.byteLength);
  const eocd = findEocd(tail);
  if (eocd < 0) throw new Error('Not a setup file (no ZIP directory found)');

  const count = tv.getUint16(eocd + 10, true);
  const cdSize = tv.getUint32(eocd + 12, true);
  const cdOffset = tv.getUint32(eocd + 16, true);
  const cd = cdOffset >= tailStart
    ? tail.subarray(cdOffset - tailStart, cdOffset - tailStart + cdSize)
    : await source.read(cdOffset, cdOffset + cdSize);
  const v = new DataView(cd.buffer, cd.byteOffset, cd.byteLength);
  const dec = new TextDecoder();
  const entries = new Map<string, ZipEntry>();
  let p = 0;
  for (let i = 0; i < count && p + 46 <= cd.length; i++) {
    if (v.getUint32(p, true) !== 0x02014b50) break;
    const nameLen = v.getUint16(p + 28, true);
    const extraLen = v.getUint16(p + 30, true);
    const commentLen = v.getUint16(p + 32, true);
    const name = dec.decode(cd.subarray(p + 46, p + 46 + nameLen));
    if (!name.endsWith('/')) {
      entries.set(name, {
        name,
        method: v.getUint16(p + 10, true),
        crc: v.getUint32(p + 16, true),
        compSize: v.getUint32(p + 20, true),
        size: v.getUint32(p + 24, true),
        localOffset: v.getUint32(p + 42, true),
      });
    }
    p += 46 + nameLen + extraLen + commentLen;
  }
  return { source, entries };
}

async function inflateRaw(bytes: Uint8Array): Promise<Uint8Array> {
  const ab = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
  const stream = new Blob([ab]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/** The bytes of one entry, inflated if it was deflated. One range read in the usual case. */
export async function readEntry(zip: OpenZip, entry: ZipEntry): Promise<Uint8Array> {
  const guessExtra = 64;
  const headLen = 30 + entry.name.length * 3 + guessExtra;
  let chunk = await zip.source.read(entry.localOffset, Math.min(zip.source.size, entry.localOffset + headLen + entry.compSize));
  const v = new DataView(chunk.buffer, chunk.byteOffset, chunk.byteLength);
  if (v.getUint32(0, true) !== 0x04034b50) throw new Error(`Damaged entry ${entry.name}`);
  const start = 30 + v.getUint16(26, true) + v.getUint16(28, true);
  if (start + entry.compSize > chunk.length) {
    chunk = await zip.source.read(entry.localOffset + start, entry.localOffset + start + entry.compSize);
  } else {
    chunk = chunk.subarray(start, start + entry.compSize);
  }
  if (entry.method === 0) return chunk;
  if (entry.method === 8) return inflateRaw(chunk);
  throw new Error(`Unsupported ZIP method ${entry.method} in ${entry.name}`);
}

/** What an image really is, from its first bytes (the app keeps the old .png name for WebP). */
export function sniffImageMime(b: Uint8Array): string {
  if (b.length >= 12 && b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 &&
      b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50) return 'image/webp';
  if (b.length >= 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return 'image/png';
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (b.length >= 12 && b[4] === 0x66 && b[5] === 0x74 && b[6] === 0x79 && b[7] === 0x70) return 'image/avif';
  return 'application/octet-stream';
}

// ── Writing ──────────────────────────────────────────────────────────────────

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

export function crc32(buf: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/**
 * A ZIP with every entry STORED (no compression), readable by java.util.zip. Setup files are
 * mostly an already-compressed image plus a few KB of JSON, so deflate would gain little.
 */
export function writeStoredZip(files: { name: string; bytes: Uint8Array }[]): Blob {
  const enc = new TextEncoder();
  const parts: BlobPart[] = [];
  const central: Uint8Array[] = [];
  let offset = 0;
  for (const f of files) {
    const name = enc.encode(f.name);
    const crc = crc32(f.bytes);
    const lh = new DataView(new ArrayBuffer(30));
    lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true); lh.setUint16(8, 0, true);
    lh.setUint32(14, crc, true); lh.setUint32(18, f.bytes.length, true); lh.setUint32(22, f.bytes.length, true);
    lh.setUint16(26, name.length, true);
    parts.push(lh.buffer, name as BlobPart, f.bytes as BlobPart);
    const ch = new DataView(new ArrayBuffer(46));
    ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true); ch.setUint16(8, 0x0800, true);
    ch.setUint32(16, crc, true); ch.setUint32(20, f.bytes.length, true); ch.setUint32(24, f.bytes.length, true);
    ch.setUint16(28, name.length, true); ch.setUint32(42, offset, true);
    central.push(new Uint8Array(ch.buffer), name);
    offset += 30 + name.length + f.bytes.length;
  }
  const cdSize = central.reduce((n, b) => n + b.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true);
  end.setUint32(12, cdSize, true); end.setUint32(16, offset, true);
  return new Blob([...parts, ...(central as BlobPart[]), end.buffer], { type: 'application/octet-stream' });
}
