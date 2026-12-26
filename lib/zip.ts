/**
 * Puts files in a ZIP as they are. PNG files are packed already, so packing
 * them again would save nothing, and storing needs no library.
 */

export type ZipFile = { name: string; bytes: Uint8Array<ArrayBuffer> };

const table = Uint32Array.from({ length: 256 }, (_, index) => {
  let value = index;
  for (let bit = 0; bit < 8; bit++) value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
  return value >>> 0;
});

export function crc32(bytes: Uint8Array): number {
  let sum = 0xffffffff;
  for (const byte of bytes) sum = table[(sum ^ byte) & 0xff] ^ (sum >>> 8);
  return (sum ^ 0xffffffff) >>> 0;
}

/** Windows treats A.png and a.png as one file, so names also differ when case is ignored. */
export function uniqueNames(names: string[], end: string): string[] {
  const taken = new Set<string>();
  return names.map((name) => {
    let found = name;
    for (let copy = 2; taken.has(found.toLowerCase()); copy++) found = `${name}-${copy}`;
    taken.add(found.toLowerCase());
    return found + end;
  });
}

const UTF8 = 0x0800;

export function zip(files: ZipFile[], now = new Date()): Blob {
  const time = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
  const date = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
  const parts: Uint8Array<ArrayBuffer>[] = [];
  const index: Uint8Array<ArrayBuffer>[] = [];
  let offset = 0;

  /** Writes numbers of 2 or 4 bytes, smallest byte first. */
  const record = (fields: [value: number, size: 2 | 4][], name: Uint8Array) => {
    const size = fields.reduce((sum, field) => sum + field[1], 0);
    const bytes = new Uint8Array(size + name.length);
    const view = new DataView(bytes.buffer);
    let at = 0;
    for (const [value, width] of fields) {
      if (width === 2) view.setUint16(at, value, true);
      else view.setUint32(at, value, true);
      at += width;
    }
    bytes.set(name, size);
    return bytes;
  };

  for (const { name: text, bytes } of files) {
    const name = new TextEncoder().encode(text);
    const about: [number, 2 | 4][] = [
      [20, 2], [UTF8, 2], [0, 2], [time, 2], [date, 2], [crc32(bytes), 4], [bytes.length, 4], [bytes.length, 4], [name.length, 2], [0, 2],
    ];
    const head = record([[0x04034b50, 4], ...about], name);
    index.push(record([[0x02014b50, 4], [20, 2], ...about, [0, 2], [0, 2], [0, 2], [0, 4], [offset, 4]], name));
    parts.push(head, bytes);
    offset += head.length + bytes.length;
  }
  const size = index.reduce((sum, entry) => sum + entry.length, 0);
  const end = record(
    [[0x06054b50, 4], [0, 2], [0, 2], [files.length, 2], [files.length, 2], [size, 4], [offset, 4], [0, 2]],
    new Uint8Array(),
  );
  return new Blob([...parts, ...index, end], { type: "application/zip" });
}
